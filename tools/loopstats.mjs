// The task loop's cost, measured (task LE, D56; docs/LOOP_AUDIT.md): reads the Claude Code session files of this
// repository on this machine and prints how large sessions grow, how many review rounds a task takes, and what the
// reviewers rerun. Its load section (task QM2; docs/LOAD_AUDIT.md) prints the heavy commands per week from the session
// files, and the repeats from the gate runner's log in the shared git folder. Read-only; nothing leaves the machine. No
// browser.
//   node tools/loopstats.mjs [--since <ISO time>] [--until <ISO time>] [--projects <dir>] [--json]
// --since / --until  count only API calls and reviews inside the window (to compare before and after a change, or to
//                    reproduce a recorded audit)
// --projects <dir>   where Claude Code keeps its session files (default: ~/.claude/projects)
// --json             print the numbers as JSON
// It reads the sessions of the main checkout and of its sibling worktrees (poke-watch, poke-watch-<task>).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawnSync } from 'node:child_process';
import { RUN_LOG, heavyByWeek, heavyScan, parseRunLog, repeats, reuseReport } from '../scripts/lib/loadstats.mjs';

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const since = opt('--since') ?? '', until = opt('--until') ?? '9999';
const projects = opt('--projects') ?? path.join(os.homedir(), '.claude', 'projects');
const inWindow = (t) => !!t && t >= since && t <= until;

// the main checkout: the folder that holds the common .git (a worktree's own folder is a sibling of it)
const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: import.meta.dirname, encoding: 'utf8' }).stdout.trim();
const slug = path.dirname(common).replace(/[^A-Za-z0-9]/g, '-');
const dirs = fs.existsSync(projects) ? fs.readdirSync(projects).filter((d) => d === slug || d.startsWith(`${slug}-`)).map((d) => path.join(projects, d)) : [];
if (!dirs.length) { console.error(`loopstats: no session folder for ${slug} under ${projects}`); process.exit(1); }

const BINS = [['under 100k', 100e3], ['100k to 200k', 200e3], ['200k to 400k', 400e3], ['400k to 700k', 700e3], ['over 700k', Infinity]];
const R = {
  window: { since: since || null, until: until === '9999' ? null : until },
  sessions: [], hist: BINS.map(([label]) => ({ label, calls: 0, tokens: 0 })), reviews: [],
  bash: { calls: 0, resultChars: 0, commandChars: 0, longCommandChars: 0 }, readResultChars: 0, gateRuns: {},
};

/** every record of a session file, skipping the bulky request copies */
async function* records(file) {
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line || line.startsWith('{"type":"api-request-blob"') || line.startsWith('{"type":"data-flow-records"')) continue;
    try { yield JSON.parse(line); } catch { /* a line cut by a crash */ }
  }
}
/** the heavy commands of every session and subagent (scripts/lib/loadstats.mjs has the rules) */
const heavy = [];
const keep = (scan) => heavy.push(...scan.runs().filter((r) => inWindow(r.start)));
const profileOf = (cmd) => (String(cmd).match(/gates\.ts[^|;&]*--profile[ =](\w+)/) ?? [])[1];

async function mainSession(file) {
  const s = { calls: 0, cacheRead: 0, cacheWrite: 0, input: 0, output: 0, peak: 0, first: 0, start: '', reviewers: 0 };
  const seen = new Set(), tools = new Map(), scan = heavyScan('conductor');
  for await (const j of records(file)) {
    scan.add(j);
    if (j.type === 'assistant' && j.message) {
      if (!inWindow(j.timestamp)) continue;
      for (const c of j.message.content ?? []) {
        if (c.type !== 'tool_use' || tools.has(c.id)) continue;
        tools.set(c.id, c.name);
        if (c.name === 'Agent' && c.input?.subagent_type === 'task-reviewer') s.reviewers++;
        if (c.name === 'Bash') {
          const cmd = String(c.input?.command ?? '');
          R.bash.calls++; R.bash.commandChars += cmd.length;
          if (cmd.length > 1500 || /<<\s*['"]?\w+/.test(cmd)) R.bash.longCommandChars += cmd.length;
          const p = profileOf(cmd); if (p) R.gateRuns[p] = (R.gateRuns[p] ?? 0) + 1;
        }
      }
      const u = j.message.usage, id = j.message.id ?? j.uuid;
      if (!u || seen.has(id)) continue;
      seen.add(id);
      const ctx = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
      s.calls++; s.input += u.input_tokens ?? 0; s.cacheWrite += u.cache_creation_input_tokens ?? 0; s.cacheRead += u.cache_read_input_tokens ?? 0; s.output += u.output_tokens ?? 0;
      s.peak = Math.max(s.peak, ctx); s.first ||= ctx; s.start ||= j.timestamp;
      const b = R.hist[BINS.findIndex(([, top]) => ctx < top)]; b.calls++; b.tokens += ctx;
    } else if (j.type === 'user' && Array.isArray(j.message?.content) && inWindow(j.timestamp)) {
      for (const c of j.message.content) {
        if (c.type !== 'tool_result') continue;
        const len = typeof c.content === 'string' ? c.content.length : (c.content ?? []).reduce((n, p) => n + (p.type === 'text' ? (p.text ?? '').length : 0), 0);
        if (tools.get(c.tool_use_id) === 'Bash') R.bash.resultChars += len;
        if (tools.get(c.tool_use_id) === 'Read') R.readResultChars += len;
      }
    }
  }
  keep(scan);
  if (s.calls) R.sessions.push(s);
}

/** one reviewer: its verdict (the "Verdict:" line of its report, else the first of ACCEPT, FIX or OWNER that opens a
 *  line), the gate profiles it ran, and where its report points */
async function review(file, parent) {
  let start = '', end = '', report = '', last = '', calls = new Set(), cacheRead = 0;
  const gates = new Set(), scan = heavyScan('task-reviewer');
  for await (const j of records(file)) {
    scan.add(j);
    // a review starts at its first user or assistant record: the attachments before it are the conductor's messages,
    // copied in with the conductor's own times
    if (j.timestamp && (j.type === 'user' || j.type === 'assistant')) { start ||= j.timestamp; end = j.timestamp; }
    if (j.type !== 'assistant') continue;
    if (j.message?.usage && !calls.has(j.message.id)) cacheRead += j.message.usage.cache_read_input_tokens ?? 0;
    calls.add(j.message?.id);
    for (const c of j.message?.content ?? []) {
      if (c.type === 'text' && c.text.trim()) last = c.text;
      if (c.type === 'tool_use' && c.name === 'SubagentHandback') report = String(c.input?.message ?? '');
      if (c.type === 'tool_use' && c.name === 'Bash') { const p = profileOf(c.input?.command); if (p) gates.add(p); }
    }
  }
  keep(scan);
  if (!inWindow(start)) return;
  const text = report || last;
  const m = text.match(/Verdict:?\**\s*:?\s*\**\s*(ACCEPT|FIX|OWNER)/i) ?? text.match(/^\W*(ACCEPT|FIX|OWNER)\b/m);
  const refs = {};
  for (const x of text.matchAll(/((?:docs|src|tests|scripts|tools|\.claude)\/[\w./-]+|CLAUDE\.md|README\.md)/g)) { const d = x[1].split('/')[0]; refs[d] = (refs[d] ?? 0) + 1; }
  R.reviews.push({ parent, start, minutes: (new Date(end) - new Date(start)) / 60000, calls: calls.size, cacheRead, verdict: m ? m[1].toUpperCase() : 'none', gates: [...gates], refs, names: /holdplay|complete: ?false|not built yet/i.test(text) });
}

for (const dir of dirs) for (const f of fs.readdirSync(dir)) {
  const p = path.join(dir, f);
  if (f.endsWith('.jsonl')) await mainSession(p);
  const sub = path.join(p, 'subagents');
  if (!f.endsWith('.jsonl') && fs.existsSync(sub)) for (const g of fs.readdirSync(sub).filter((x) => x.endsWith('.meta.json'))) {
    let meta = {}; try { meta = JSON.parse(fs.readFileSync(path.join(sub, g), 'utf8')); } catch { /* no meta */ }
    const t = path.join(sub, g.replace('.meta.json', '.jsonl'));
    if (!fs.existsSync(t)) continue;
    if (meta.agentType === 'task-reviewer') await review(t, f);
    else { const scan = heavyScan('subagent'); for await (const j of records(t)) scan.add(j); keep(scan); }
  }
}

// ---- the numbers
const sum = (xs, k) => xs.reduce((n, x) => n + x[k], 0);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const S = R.sessions, tokens = sum(R.hist, 'tokens'), calls = sum(R.hist, 'calls');
const task = S.filter((s) => s.reviewers > 0);
const byTask = new Map();
for (const r of R.reviews.sort((a, b) => (a.start < b.start ? -1 : 1))) byTask.set(r.parent, [...(byTask.get(r.parent) ?? []), r]);
const rounds = [...byTask.values()];
const roundTable = [];
for (const rs of rounds) rs.forEach((r, i) => { const o = (roundTable[i] ??= { round: i + 1, reviews: 0, ACCEPT: 0, FIX: 0, OWNER: 0, none: 0 }); o.reviews++; o[r.verdict]++; });
const refs = {}; for (const r of R.reviews.filter((x) => x.verdict === 'FIX')) for (const [d, n] of Object.entries(r.refs)) refs[d] = (refs[d] ?? 0) + n;
const refTotal = Object.values(refs).reduce((a, b) => a + b, 0), recordRefs = (refs.docs ?? 0) + (refs['CLAUDE.md'] ?? 0) + (refs['README.md'] ?? 0);
const reviewerGates = {}; for (const r of R.reviews) for (const p of r.gates) reviewerGates[p] = (reviewerGates[p] ?? 0) + 1;
const fullReruns = R.reviews.filter((r) => r.gates.includes('full'));
// the gate runner's log: every run of every worktree since QM2, inside the same window
const logFile = path.join(common, RUN_LOG);
const log = fs.existsSync(logFile) ? parseRunLog(fs.readFileSync(logFile, 'utf8')).filter((r) => inWindow(r.at)) : [];
const load = { weeks: heavyByWeek(heavy), repeats: repeats(log), reuse: reuseReport(log) };
const result = {
  load,
  window: R.window, sessionFolders: dirs.length,
  sessions: { count: S.length, apiCalls: calls, cacheReadTokens: sum(S, 'cacheRead'), cacheWriteTokens: sum(S, 'cacheWrite'), outputTokens: sum(S, 'output'), medianPeakContext: median(S.map((s) => s.peak)), medianFirstCallContext: median(S.map((s) => s.first)), maxPeakContext: Math.max(0, ...S.map((s) => s.peak)) },
  taskSessions: { count: task.length, medianCalls: median(task.map((s) => s.calls)), medianPeakContext: median(task.map((s) => s.peak)), shareOfCacheRead: pct(sum(task, 'cacheRead'), sum(S, 'cacheRead')) },
  contextAtEachCall: R.hist.map((b) => ({ ...b, callShare: pct(b.calls, calls), tokenShare: pct(b.tokens, tokens) })),
  shell: { ...R.bash, readResultChars: R.readResultChars, gateRunsByConductors: R.gateRuns },
  reviews: {
    count: R.reviews.length, tasks: rounds.length, roundsPerTask: rounds.length ? Math.round((100 * R.reviews.length) / rounds.length) / 100 : 0,
    byRound: roundTable, lastVerdictNotAccept: rounds.filter((rs) => rs[rs.length - 1].verdict !== 'ACCEPT').length,
    cacheReadTokens: sum(R.reviews, 'cacheRead'), shareOfAllCacheRead: pct(sum(R.reviews, 'cacheRead'), sum(R.reviews, 'cacheRead') + sum(S, 'cacheRead')),
    hours: Math.round(sum(R.reviews, 'minutes') / 6) / 10, medianMinutes: Math.round(median(R.reviews.map((r) => r.minutes)) * 10) / 10,
    fixReportFileRefs: { ...refs, total: refTotal, recordShare: pct(recordRefs, refTotal), srcShare: pct(refs.src ?? 0, refTotal) },
    gateProfilesRunByReviewers: reviewerGates,
    fullProfileReruns: { count: fullReruns.length, namingANotBuiltGate: fullReruns.filter((r) => r.names).length, hours: Math.round(sum(fullReruns, 'minutes') / 6) / 10 },
  },
};
if (argv.includes('--json')) { console.log(JSON.stringify(result, null, 1)); process.exit(0); }

const M = (n) => `${(n / 1e6).toFixed(1)}M`, k = (n) => `${Math.round(n / 1000)}k`;
const s = result.sessions, t = result.taskSessions, v = result.reviews;
console.log(`loopstats: ${dirs.length} session folder(s)${R.window.since ? `, since ${R.window.since}` : ''}${R.window.until ? `, until ${R.window.until}` : ''}`);
console.log(`\nsessions ${s.count}; API calls ${s.apiCalls}; tokens: cache read ${M(s.cacheReadTokens)}, cache write ${M(s.cacheWriteTokens)}, output ${M(s.outputTokens)}`);
console.log(`context: first call median ${k(s.medianFirstCallContext)}, peak median ${k(s.medianPeakContext)}, largest ${k(s.maxPeakContext)}`);
console.log(`task sessions (with a reviewer): ${t.count}; median ${t.medianCalls} calls, peak ${k(t.medianPeakContext)}; ${t.shareOfCacheRead}% of all cache-read tokens`);
console.log('\ncontext held at each API call   calls        tokens read');
for (const b of result.contextAtEachCall) console.log(`  ${b.label.padEnd(14)} ${String(b.calls).padStart(8)} ${String(b.callShare).padStart(3)}%   ${M(b.tokens).padStart(9)} ${String(b.tokenShare).padStart(3)}%`);
console.log(`\nshell: ${R.bash.calls} commands; results ${M(R.bash.resultChars)} chars, commands ${M(R.bash.commandChars)} chars (long or heredoc ${M(R.bash.longCommandChars)}); Read results ${M(R.readResultChars)} chars`);
console.log(`gate profiles run by conductors: ${Object.entries(R.gateRuns).map(([p, n]) => `${p} ${n}`).join(', ') || 'none'}`);
console.log(`\nreviews ${v.count} for ${v.tasks} tasks: ${v.roundsPerTask} rounds a task; ${v.hours} h in all, median ${v.medianMinutes} min; ${v.lastVerdictNotAccept} task(s) whose last review was not ACCEPT; the reviewers read ${M(v.cacheReadTokens)} cached tokens, ${v.shareOfAllCacheRead}% of all`);
for (const r of v.byRound) console.log(`  round ${r.round}: ${r.reviews} reviews; ACCEPT ${r.ACCEPT}, FIX ${r.FIX}, OWNER ${r.OWNER}${r.none ? `, no verdict read ${r.none}` : ''}`);
console.log(`file references in FIX reports: ${Object.entries(refs).sort((a, b) => b[1] - a[1]).map(([d, n]) => `${d} ${n}`).join(', ') || 'none'}; records ${v.fixReportFileRefs.recordShare}%, src ${v.fixReportFileRefs.srcShare}%`);
console.log(`gate profiles run by reviewers: ${Object.entries(reviewerGates).map(([p, n]) => `${p} ${n}`).join(', ') || 'none'}`);
console.log(`reviewers that reran full: ${v.fullProfileReruns.count} (${v.fullProfileReruns.namingANotBuiltGate} name a not-built gate or "complete: false"), ${v.fullProfileReruns.hours} h`);
console.log('\nload: heavy commands per week (from Monday), every session and subagent');
console.log('  week         gate runs      h   by reviewers      h   suite runs      h   any running h   two or more h   no end');
for (const w of load.weeks) console.log(`  ${w.week} ${String(w.gateRuns).padStart(11)} ${w.gateHours.toFixed(1).padStart(6)} ${String(w.reviewerGateRuns).padStart(14)} ${w.reviewerGateHours.toFixed(1).padStart(6)} ${String(w.suiteRuns).padStart(12)} ${w.suiteHours.toFixed(1).padStart(6)} ${w.busyHours.toFixed(1).padStart(15)} ${w.overlapHours.toFixed(1).padStart(15)} ${String(w.noEnd).padStart(8)}`);
const rep = load.repeats;
if (!rep.runs) console.log('repeats: the gate runner has recorded no run yet');
else {
  console.log(`repeats in the gate runner's log: ${rep.runs} runs, ${rep.clean} of them on a clean checkout; each repeat of a profile counts once`);
  for (const [k, what] of [['sameCommit', 'the same commit'], ['sameTree', 'the same tree, another commit'], ['sameButDocs', 'the same tree but for docs/']]) console.log(`  ${what.padEnd(32)} ${String(rep[k].runs).padStart(4)} runs, ${Math.round(rep[k].wallSec / 60)} min, ${rep[k].cpuSec} CPU-seconds`);
  console.log(`reused runs (nothing ran): ${load.reuse.reused}`);
  console.log(`gates with a pass and a fail on identical inputs: ${load.reuse.both.map((o) => `${o.gate} (${o.pass} pass, ${o.fail} fail; inputs ${o.inputs})`).join(', ') || 'none'}`);
}
