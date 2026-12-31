// What the machine was asked to do (task QM2; docs/LOAD_AUDIT.md "How to measure again"): the rules that find a heavy
// command in a Claude Code session file, and the repeats in the gate runner's log. Pure functions: tools/loopstats.mjs
// reads the files and prints, scripts/lib/runcost.ts writes the log. Tests: tests/runcost.test.ts.

/** The run log's name inside the shared git folder: one JSON line per gate run (scripts/lib/runcost.ts RunLine). */
export const RUN_LOG = 'gate-runs.jsonl';

/** The log's runs, oldest first; a line cut by a crash is dropped. */
export function parseRunLog(text) {
  const runs = [];
  for (const line of text.split('\n')) { if (!line) continue; try { runs.push(JSON.parse(line)); } catch { /* a cut line */ } }
  return runs;
}

/** A command's shell segments: heredoc bodies dropped, quoted text blanked to Q, comments dropped, split at ; & | ( )
 *  and newlines. */
export function segments(cmd) {
  const lines = String(cmd).replace(/\\\n/g, ' ').split('\n'), kept = [];
  for (let i = 0; i < lines.length; i++) {
    kept.push(lines[i]);
    for (const m of lines[i].matchAll(/<<-?\s*(['"]?)(\w+)\1/g)) { while (++i < lines.length && lines[i].trim() !== m[2]); }
  }
  let out = '', quote = '';
  const text = kept.join('\n');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\' && quote === '"') i++; else if (c === quote) quote = ''; continue; }
    if (c === '\\') { i++; out += 'Q'; } else if (c === '"' || c === "'") { quote = c; out += 'Q'; } else if (c === '#' && /^$|\s$/.test(out)) { while (i + 1 < text.length && text[i + 1] !== '\n') i++; } else out += c;
  }
  // a redirection such as 2>&1 or &> is not a separator
  return out.replace(/\d*>&\d*|&>/g, ' ').split(/[;&|()\n]+/).map((s) => s.trim()).filter(Boolean);
}

/** The commands that only name the text (a search, a print, a wait), never run it. */
const TALK = /^(?:e?grep|rg|git|gh|echo|printf|cat|head|tail|sed|awk|ls|wc|less|open|ps|pgrep|pkill|kill|while|until|sleep|test|\[)(?:\s|$)/;

/** The heavy commands a Bash command runs: 'gates' (scripts/gates.ts without --list) and 'suite' (npm test, npm run
 *  check, or tsx --test with tests/*.test.ts), one entry per shell segment. */
export function heavyRuns(cmd) {
  const found = [];
  for (const raw of segments(cmd)) {
    const s = raw.replace(/^(?:(?:do|then|else|if|!|\{|time|nohup|env|command|exec|\w+=\S*)\s+)+/, '');
    if (TALK.test(s)) continue;
    if (/\btsx\b.*\bscripts\/gates\.ts(?:\s|$)/.test(s)) { if (!/\s--list\b/.test(s)) found.push('gates'); } else if (/\bnpm\s+(?:test|t|run\s+(?:test|check))(?:\s|$)/.test(s) || /\btsx\b.*\s--test\b.*\btests\/\*\.test\.ts/.test(s)) found.push('suite');
  }
  return found;
}

/** The Monday of a time's week, as a date, in the machine's time zone (the audit's weeks). */
export function weekOf(iso) {
  const d = new Date(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Collects the heavy commands of one session file, record by record: `add(record)` for each, then `runs()`. A command
 *  runs from its call to its result; one in the background runs to its end notice. A command with no end is counted with
 *  no time. */
export function heavyScan(by) {
  const open = new Map(), done = [];
  const close = (id, at) => { const r = open.get(id); if (r) { open.delete(id); done.push({ ...r, end: at }); } };
  return {
    add(j) {
      const c = j.message?.content;
      if (j.type === 'assistant' && Array.isArray(c)) for (const x of c) {
        if (x.type !== 'tool_use' || x.name !== 'Bash' || !j.timestamp || open.has(x.id)) continue;
        const kinds = heavyRuns(x.input?.command ?? '');
        if (kinds.length) open.set(x.id, { by, start: j.timestamp, kind: kinds.includes('gates') ? 'gates' : 'suite', gates: kinds.filter((k) => k === 'gates').length, suites: kinds.filter((k) => k === 'suite').length });
      }
      if (!open.size) return;
      if (j.type === 'user' && Array.isArray(c)) for (const x of c) {
        if (x.type !== 'tool_result' || !open.has(x.tool_use_id)) continue;
        const text = typeof x.content === 'string' ? x.content : (x.content ?? []).map((p) => p.text ?? '').join('');
        if (!j.toolUseResult?.backgroundTaskId && !/running in (?:the )?background with ID/.test(text)) close(x.tool_use_id, j.timestamp);
      }
      // the end notice of a background command: a queued message, or the message itself
      const notice = typeof j.content === 'string' ? j.content : typeof c === 'string' ? c : typeof j.attachment?.prompt === 'string' ? j.attachment.prompt : '';
      if (notice.includes('<task-notification>') && notice.includes('<status>')) for (const m of notice.matchAll(/<tool-use-id>([^<]+)<\/tool-use-id>/g)) close(m[1], j.timestamp);
    },
    runs: () => [...done, ...[...open.values()].map((r) => ({ ...r, end: null }))],
  };
}

/** Heavy commands per week: the runs of each kind, their hours, the reviewers' share, and the hours in which two or more
 *  ran at once. */
export function heavyByWeek(runs) {
  const weeks = new Map(), hours = (r) => (r.end ? Math.max(0, new Date(r.end) - new Date(r.start)) / 3.6e6 : 0);
  const of = (iso) => { const w = weekOf(iso); if (!weeks.has(w)) weeks.set(w, { week: w, gateRuns: 0, gateHours: 0, suiteRuns: 0, suiteHours: 0, reviewerGateRuns: 0, reviewerGateHours: 0, noEnd: 0, busyHours: 0, overlapHours: 0 }); return weeks.get(w); };
  const edges = [];
  for (const r of runs) {
    const w = of(r.start), h = hours(r);
    w.gateRuns += r.gates; w.suiteRuns += r.suites;
    if (r.kind === 'gates') { w.gateHours += h; if (r.by === 'task-reviewer') { w.reviewerGateRuns += r.gates; w.reviewerGateHours += h; } } else w.suiteHours += h;
    if (r.end) edges.push([+new Date(r.start), 1], [+new Date(r.end), -1]); else w.noEnd++;
  }
  edges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let n = 0, last = 0;
  for (const [t, d] of edges) { if (n > 0) { const w = of(new Date(last).toISOString()), h = (t - last) / 3.6e6; w.busyHours += h; if (n > 1) w.overlapHours += h; } n += d; last = t; }
  const round = (x) => (typeof x === 'number' ? Math.round(x * 10) / 10 : x);
  return [...weeks.values()].sort((a, b) => (a.week < b.week ? -1 : 1)).map((w) => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, round(v)])));
}

/** The repeats in the run log. Each clean run is compared with the earlier clean runs of its profile, and counts once,
 *  under the closest match: the same commit, else the same tree (a merge), else the same tree but for docs/. */
export function repeats(log) {
  const kinds = { sameCommit: ['commit'], sameTree: ['tree'], sameButDocs: ['treeNoDocs'] };
  const out = Object.fromEntries(Object.keys(kinds).map((k) => [k, { runs: 0, wallSec: 0, cpuSec: 0 }]));
  const seen = new Set();
  let clean = 0;
  for (const r of log) {
    if (r.dirty || r.reused) continue; // a reused run ran nothing (QM6)
    clean++;
    const key = (k) => (r[k] ? `${k} ${r.profile} ${r[k]}` : null);
    const kind = Object.keys(kinds).find((k) => seen.has(key(kinds[k][0])));
    if (kind) { const o = out[kind]; o.runs++; o.wallSec += r.wallSec; o.cpuSec += Object.values(r.gates ?? {}).reduce((n, g) => n + (g.cpuSec ?? 0), 0); }
    for (const [k] of Object.values(kinds)) if (key(k)) seen.add(key(k));
  }
  for (const o of Object.values(out)) { o.wallSec = Math.round(o.wallSec); o.cpuSec = Math.round(o.cpuSec); }
  return { runs: log.length, clean, ...out };
}

/** What the reuse of results did (QM6): how many runs were reused, and each gate that passed and failed on identical inputs. The
 *  second shows a check that fails now and then, or an input that the rule does not see. */
export function reuseReport(log) {
  const seen = new Map();
  for (const r of log) {
    if (r.dirty || r.reused || !r.inputs) continue;
    for (const [id, g] of Object.entries(r.gates ?? {})) {
      if (g.status !== 'pass' && g.status !== 'fail') continue;
      const key = `${id} ${g.form ?? ''} ${r.inputs}`, o = seen.get(key) ?? { gate: id, inputs: r.inputs, pass: 0, fail: 0 };
      o[g.status]++; seen.set(key, o);
    }
  }
  return { reused: log.filter((r) => r.reused).length, both: [...seen.values()].filter((o) => o.pass && o.fail) };
}
