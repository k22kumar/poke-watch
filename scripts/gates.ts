// The gate runner (task GR, docs/tasks/GR.md): runs a profile's gates in parallel processes at a lower priority, capped
// by the CPU count less four, browser gates one at a time; then the perf gates alone, one at a time, so their timings
// stay clean.
//   npx tsx scripts/gates.ts --profile <base|movement|nav|world|render|hazards|full>[,<another>...] [--jobs N] [--no-ref]
//                            [--base <commit>] [--python <path>] [--list]
// Prints a table and writes the JSON summary .gates/<commit>-<profile>.json (schema: scripts/lib/gaterun.ts checkSummary;
// <commit> is HEAD's short hash, with "-dirty" when the checkout has changes), each gate's log under
// .gates/<commit>-<profile>/logs/. Several profiles (`--profile movement,render`, task CX) run the union of their gates
// once each (the base gates once), with the logs under .gates/<commit>-movement+render/logs/, and write one summary per
// profile: each holds its own gates and the run's wall time. At the end the run removes the copies of the build of
// every finished run but the newest four (KEEP_BUILDS, BUILD_COPIES); summaries and logs stay. Exits 1 when a gate failed. A gate whose script a later task writes is listed "not built
// yet"; a browser gate with no browser to drive is "skipped": neither is a pass (the summary's `complete` is false).
// The gates and profiles are data: scripts/lib/gateprofiles.ts.
// Each gate's result also holds its CPU-seconds and its largest process's peak memory, and the summary holds what the run
// ran on (`context`: tree hashes, versions, energy mode, thermal pressure; task QM2, scripts/lib/runcost.ts). Every run
// adds one line to gate-runs.jsonl in the shared git folder, which outlives the worktree (`node tools/loopstats.mjs`
// reads it). Paths in both are relative to the repository. A note says when the `test` gate's CPU time passes the median
// of the last recorded runs by 20 %. The table ends with the balance rules that are on in the commit (task DA1,
// scripts/lib/balancenotice.ts). None of this decides a verdict.
//   --jobs N       CPU slots for the parallel phase (default: os.availableParallelism() - 4, at least 1: four cores stay
//                  free). The parallel phase runs under `nice -n 10`; the alone phase at normal priority. Browser gates
//                  run one at a time.
//   --wait N       minutes to wait for a quiet machine when a speed check was disturbed (default 30; 0: do not repeat it)
//   --no-ref       skip the flag-off references
//   --base <c>     the main commit the references are taken on (default: git merge-base HEAD main)
//   --python <p>   the Python of tests/browser/*.py (default: $GATES_PYTHON, else .venv/bin/python, else the shared
//                  checkout's .venv/bin/python)
// Slots (task QM4): a gate takes about its slots in cores, and the queue starts the longest path first. `npm test` starts
// its own processes, cores minus one, unless another path of the run is longer than the tests: then it starts as many as
// it has slots. A gate over its time limit is stopped and fails. An interrupt, a termination or a hang-up signal stops
// every gate with all it started (scripts/lib/proctree.mjs); the run then writes no summary and exits with 128 plus the
// signal's number.
// Disturbed (task QM7, D76): a speed check (`speed` in the gates' data) that sees other programs busy gives no verdict.
// The runner lets the other gates finish, waits for a quiet machine and runs that check again, alone, until it gets a verdict or
// `--wait` is over. A check that is still disturbed then is not a pass and not a fail; the run is not ok and exits with 1.
// The summary keeps the disturbed tries (`earlier`), each with its own log.
//   --list         print the profile's commands, one per line, and exit
// Flag-off references (a gate's `reference`): the gate's flag-off command, run once per base commit in a clean snapshot of
// that commit (.gates/ref/<commit>/tree, git archive plus a link to node_modules), cached under .gates/ref/<commit>/; the
// gate's run is compared with it as a diagnostic, never a pass or a fail.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { balanceNotice } from './lib/balancenotice';
import { GATES, PROFILE_NAMES, limitOf, type GateDef, type ProfileName } from './lib/gateprofiles';
import {
  BUILD_COPIES, COMPARES, KEEP_BUILDS, browserMissing, buildsToPrune, defaultJobs, judge, checkSummary, fill, git, limitWorkers, parseProfiles, planProfiles,
  profileSlice, refPaths, schedule, shellLine, snapshot, summarize, venvPython, isDisturbed, repeats, type Ctx, type GateResult, type Job, type RefResult, type Summary,
} from './lib/gaterun';
import { parseRunLog } from './lib/loadstats.mjs';
import { LIMITS, REPEAT, disturbance, startWatch } from './lib/machineload.mjs';
import { cpuNote, installed, machineState, recordPath, recordText, runLogPath, treeHashes, type RunLine } from './lib/runcost';

const argv = process.argv.slice(2);
const opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const profiles = parseProfiles(opt('--profile'));
if (!profiles) {
  console.error(`usage: npx tsx scripts/gates.ts --profile <${PROFILE_NAMES.join('|')}>[,<another>...] [--jobs N] [--wait <minutes>] [--no-ref] [--base <commit>] [--python <path>] [--list]`);
  process.exit(2);
}
const waitMin = Number(opt('--wait') ?? REPEAT.waitMin);
if (!(waitMin >= 0)) { console.error('--wait needs a number of minutes'); process.exit(2); }
const profile = profiles.join('+');
const root = path.resolve(import.meta.dirname, '..');
const cap = Math.max(1, Number(opt('--jobs') ?? defaultJobs(os.availableParallelism())));
const head = git(root, 'rev-parse', '--short=12', 'HEAD') ?? 'nocommit';
const dirty = (git(root, 'status', '--porcelain') ?? '') !== '';
const name = `${head}${dirty ? '-dirty' : ''}-${profile}`;
const runDir = path.join(root, '.gates', name);
const gitDir = git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir'), sharedCheckout = gitDir ? path.dirname(gitDir) : null;
const ctx: Ctx = { root, run: runDir, build: path.join(runDir, 'build'), python: opt('--python') ?? process.env.GATES_PYTHON ?? venvPython(root, sharedCheckout) };
const plan = planProfiles(profiles);
// the same command as a record holds it: every path relative to the repository
const recorded: Ctx = { root: '.', run: path.relative(root, runDir), build: path.relative(root, ctx.build), python: recordPath(ctx.python, root) };
const envOf = new Map<string, Record<string, string>>();
const cmdOf = (g: GateDef) => [...Object.entries(envOf.get(g.id) ?? {}).map(([k, v]) => `${k}=${v}`), shellLine(fill(g.run, recorded))].join(' ');

if (argv.includes('--list')) {
  for (const g of plan) console.log(`${g.id.padEnd(18)} ${g.notBuilt ? `(not built yet: ${g.notBuilt}) ` : ''}${g.alone ? '(alone) ' : ''}${shellLine(fill(g.run, ctx))}`);
  process.exit(0);
}

const t0 = performance.now(), startedAt = new Date().toISOString();
fs.rmSync(runDir, { recursive: true, force: true });
fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true });
fs.writeFileSync(path.join(runDir, 'runner'), `${process.pid}\n`); // a run whose runner is gone is not going any more (the pruning below)
const trees = treeHashes(root), machineStart = machineState();
const rel = (p: string) => path.relative(root, p);
const clock = () => new Date().toTimeString().slice(0, 8);

// ---- the references this profile needs, and whether each is cached
const noRef = argv.includes('--no-ref');
const base = noRef ? null : (opt('--base') ? git(root, 'rev-parse', '--short=12', opt('--base')!) : (() => { const m = git(root, 'merge-base', 'HEAD', 'main'); return m ? m.slice(0, 12) : null; })());
const refs: RefResult[] = [];
const refJobs: Job[] = [];
let tree: string | null = null;
for (const g of plan) {
  const r = g.reference;
  if (!r || g.notBuilt) continue;
  if (!base) { refs.push({ id: r.id, gate: g.id, commit: '', cached: false, status: 'skipped', note: noRef ? '--no-ref' : 'no merge base with main', result: null, log: null }); continue; }
  const P = refPaths(root, base, r);
  if (fs.existsSync(P.meta)) { refs.push({ id: r.id, gate: g.id, commit: base, cached: true, status: 'ok', note: 'cached', result: rel(P.result), log: rel(P.log) }); continue; }
  tree ??= snapshot(root, base);
  if (!tree) { refs.push({ id: r.id, gate: g.id, commit: base, cached: false, status: 'failed', note: `could not snapshot ${base}`, result: null, log: null }); continue; }
  refs.push({ id: r.id, gate: g.id, commit: base, cached: false, status: 'skipped', note: 'not run', result: rel(P.result), log: rel(P.log) });
  refJobs.push({ key: `ref:${r.id}`, argv: fill(r.run, { ...ctx, root: tree }, P.result), cwd: tree, log: P.log, slots: g.slots ?? 1, alone: !!r.alone, est: g.est ?? 60, after: [], limitSec: limitOf(g) });
}

// ---- the gates
const results = new Map<string, GateResult>();
const missing = new Map<string, string>();
for (const g of plan) {
  const row = { id: g.id, what: g.what, cmd: cmdOf(g), script: g.script ?? null, exit: null, wallSec: null, cpuSec: null, peakMemMB: null, log: null };
  if (g.notBuilt) { results.set(g.id, { ...row, status: 'not built yet', note: g.notBuilt }); continue; }
  // a script that should exist and does not is a failure (tests/gates.test.ts catches it first)
  if (g.script && !fs.existsSync(path.join(root, g.script))) { results.set(g.id, { ...row, status: 'fail', note: `${g.script} does not exist` }); continue; }
  if (g.browser) {
    const why = browserMissing(g.browser, root, ctx.python);
    if (why) { results.set(g.id, { ...row, status: 'skipped', note: recordText(`no browser: ${why}`, root) }); continue; }
  }
}
const gateJobs: Job[] = plan.filter((g) => !results.has(g.id)).map((g) => ({
  key: g.id, argv: fill(g.run, ctx), cwd: root, log: path.join(runDir, 'logs', `${g.id}.log`), slots: g.slots ?? 1, alone: !!g.alone, est: g.est ?? 60,
  after: g.needs ?? [], group: g.browser ? 'browser' : undefined, limitSec: limitOf(g),
}));
// alone order: the references first (they warm nothing the gate reads: separate processes), then the gates in profile order
const jobs = [...refJobs, ...gateJobs];
const alone = jobs.filter((j) => j.alone).map((j) => j.key);
const limits = plan.flatMap((g) => { const n = g.limited ? limitWorkers(jobs, g.id, g.limited, cap) : null; return n === null ? [] : [`${g.id} runs with ${n} workers: another path of this run is longer`]; });
for (const j of gateJobs) if (j.env) envOf.set(j.key, j.env);

console.log(`gates: profile ${profile} at ${head}${dirty ? ' (dirty)' : ''}, ${plan.length} gates, ${cap} CPU slots${refJobs.length ? `, ${refJobs.length} reference run(s) on ${base}` : ''}${alone.length ? `; alone at the end: ${alone.join(', ')}` : ''}`);
for (const l of limits) console.log(l);
for (const [id, r] of results) console.log(`${clock()}  ${r.status.padEnd(13)} ${id}: ${r.note}`);

const gateOf = (key: string): GateDef | undefined => GATES[key];
const repeat = repeats(results, {
  waitSec: waitMin * 60,
  busy: async (open) => {
    const w = startWatch({ cores: true, gpu: true });
    await new Promise((r) => setTimeout(r, REPEAT.sec * 1000));
    const lap = w.lap(), state = machineState();
    return new Map(open.map((j) => [j.key, disturbance([lap], LIMITS[gateOf(j.key)!.speed!], [state])]));
  },
  say: (j, why) => console.log(`${clock()}  waiting       ${j.key} for a quiet machine: ${why}`),
});
await schedule(jobs, cap, {
  stop: (s, all) => console.log(`\n${clock()}  stopped by ${s}: ${all ? 'every gate and what it started has ended' : 'a process of a gate may be left, look for it'}; no summary written`),
  start: (j) => console.log(`${clock()}  ${(repeat.earlier(j.key) ? 'again' : 'start').padEnd(13)} ${j.key}`),
  again: repeat.again,
  skip: (j) => {
    const g = gateOf(j.key);
    const bad = j.after.find((k) => results.get(k)?.status !== 'pass');
    if (!g || !bad) return false;
    results.set(g.id, { id: g.id, what: g.what, cmd: cmdOf(g), script: g.script ?? null, exit: null, wallSec: null, cpuSec: null, peakMemMB: null, log: null, status: 'skipped', note: `needs ${bad}, which did not pass` });
    console.log(`${clock()}  skipped       ${g.id}: needs ${bad}`);
    return true;
  },
  end: (j) => {
    const d = j.done!, out = fs.readFileSync(j.log, 'utf8');
    if (j.key.startsWith('ref:')) {
      const r = refs.find((x) => `ref:${x.id}` === j.key)!;
      const def = plan.find((g) => g.reference?.id === r.id)!.reference!, P = refPaths(root, base!, def);
      const ok = d.exit === 0 && !d.overLimit && fs.existsSync(P.result);
      r.status = ok ? 'ok' : 'failed'; r.note = ok ? `ran ${d.wallSec.toFixed(0)} s` : `exit ${d.exit}${d.signal ? ` (${d.signal})` : ''}`;
      if (ok) fs.writeFileSync(P.meta, JSON.stringify({ id: r.id, commit: base, cmd: shellLine(j.argv), exit: d.exit, wallSec: d.wallSec, at: new Date().toISOString() }, null, 1) + '\n');
      console.log(`${clock()}  ${ok ? 'reference' : 'ref failed'}     ${r.id} on ${base} (${d.wallSec.toFixed(0)} s)`);
      return;
    }
    const g = gateOf(j.key)!;
    const read = judge(g, d.exit, out, root), v = { ok: read.ok && !d.overLimit, note: read.note };
    const held = isDisturbed(g, d.exit);
    const said = recordText((held ? /^disturbed: .*$/m.exec(out)?.[0] : v.note) || `exit ${d.exit}`, root);
    const left = d.mayBeLeft ? ' (a process of it may be left)' : '';
    const note = d.overLimit ? `stopped at its time limit of ${j.limitSec} s${left}; ${said}` : d.signal ? `killed by ${d.signal}${left}; ${said}` : said;
    results.set(g.id, { id: g.id, what: g.what, cmd: cmdOf(g), script: g.script ?? null, exit: d.exit, wallSec: Math.round(d.wallSec * 10) / 10, cpuSec: d.cpuSec, peakMemMB: d.peakMemMB, log: rel(j.log), status: held ? 'disturbed' : v.ok ? 'pass' : 'fail', note, ...(repeat.earlier(g.id) ? { earlier: repeat.earlier(g.id) } : {}) });
    // a benchmark (D49) is reported, never judged on its numbers: its status is pass when it ran to the end
    console.log(`${clock()}  ${(held ? 'disturbed' : v.ok ? (g.benchmark ? 'reported' : 'pass') : 'FAIL').padEnd(13)} ${g.id} (${d.wallSec.toFixed(1)} s) ${note}`);
  },
});

// ---- diagnostics against the references
const diagnostics: Summary['diagnostics'] = [];
for (const r of refs) {
  const g = GATES[r.gate], res = results.get(r.gate);
  if (r.status !== 'ok' || !res?.log || !g.reference) continue;
  const P = refPaths(root, r.commit, g.reference);
  const mine = g.reference.writesOut ? path.join(runDir, `${g.id}.json`) : path.join(root, res.log);
  if (!fs.existsSync(mine)) { diagnostics.push({ gate: g.id, reference: r.id, text: `no result to compare (${rel(mine)})` }); continue; }
  let text: string;
  try { text = COMPARES[g.reference.compare](fs.readFileSync(mine, 'utf8'), fs.readFileSync(P.result, 'utf8')); } catch (e) { text = recordText(`compare failed: ${(e as Error).message}`, root); }
  diagnostics.push({ gate: g.id, reference: `${r.id}@${r.commit}`, text });
}

const gates = plan.map((g) => results.get(g.id)!);
const wallSec = Math.round((performance.now() - t0) / 100) / 10;
const context = { ...trees, ...installed(root, ctx.python), machine: { start: machineStart, end: machineState() } };
const facts = { commit: head, dirty, base, startedAt, wallSec, jobs: cap, context };
const summary = summarize({ profile, ...facts }, gates, refs, diagnostics);
// one summary per profile, named as a run of that profile alone, so the reuse rule and the pre-review check find it
const files: string[] = [];
for (const p of profiles) {
  const part = profiles.length === 1 ? summary : (() => { const sl = profileSlice(p as ProfileName, gates, refs, diagnostics); return summarize({ profile: p, ...facts }, sl.gates, sl.refs, sl.diagnostics); })();
  const problems = checkSummary(part);
  if (problems.length) throw new Error(`gates: the summary breaks its own schema: ${problems.join('; ')}`);
  const f = path.join(root, '.gates', `${head}${dirty ? '-dirty' : ''}-${p}.json`);
  fs.writeFileSync(f, JSON.stringify(part, null, 1) + '\n');
  files.push(rel(f));
}
fs.writeFileSync(path.join(runDir, 'finished'), new Date().toISOString() + '\n');

// ---- the run log (QM2): a log that cannot be read or written is said, and never fails the run
let costNote: string | null = null;
try {
  const file = runLogPath(root);
  if (!file) throw new Error('no git folder');
  const past = fs.existsSync(file) ? parseRunLog(fs.readFileSync(file, 'utf8')) : [];
  costNote = cpuNote(results.get('test')?.cpuSec, past);
  const line: RunLine = {
    at: startedAt, checkout: path.basename(root), commit: head, dirty, ...trees, profile, jobs: cap, ok: summary.ok, wallSec,
    gates: Object.fromEntries(gates.map((g) => [g.id, { status: g.status, wallSec: g.wallSec, cpuSec: g.cpuSec ?? null }])),
  };
  fs.appendFileSync(file, JSON.stringify(line) + '\n');
} catch (e) { costNote = `the run log was not written: ${recordText((e as Error).message, root)}`; }

// ---- keep the builds of the newest runs only (CX); summaries and logs stay
const gone = (dir: string) => {
  let pid: number;
  try { pid = Number(fs.readFileSync(path.join(dir, 'runner'), 'utf8')); } catch { return false; }
  try { process.kill(pid, 0); return false; } catch (e) { return (e as NodeJS.ErrnoException).code === 'ESRCH'; }
};
const gatesDir = path.join(root, '.gates');
const runs = fs.readdirSync(gatesDir, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'ref')
  .flatMap((d) => {
    const dir = path.join(gatesDir, d.name), copy = BUILD_COPIES.map((b) => path.join(dir, b)).find((b) => fs.existsSync(b));
    return !copy ? [] : { dir, mtimeMs: fs.statSync(copy).mtimeMs, finished: fs.existsSync(path.join(dir, 'finished')) || fs.existsSync(`${dir}.json`) || gone(dir) };
  });
const pruned = buildsToPrune(runs, KEEP_BUILDS);
for (const dir of pruned) for (const b of BUILD_COPIES) fs.rmSync(path.join(dir, b), { recursive: true, force: true });

// ---- the table
const w = Math.max(...gates.map((g) => g.id.length));
console.log(`\n${'gate'.padEnd(w)}  ${'status'.padEnd(13)} ${'wall s'.padStart(7)} ${'cpu s'.padStart(7)}  note`);
for (const g of gates) console.log(`${g.id.padEnd(w)}  ${(g.status === 'pass' && GATES[g.id]?.benchmark ? 'reported' : g.status).padEnd(13)} ${(g.wallSec === null ? '-' : g.wallSec.toFixed(1)).padStart(7)} ${(g.cpuSec == null ? '-' : g.cpuSec.toFixed(1)).padStart(7)}  ${g.note}`);
for (const g of gates) for (const [i, a] of (g.earlier ?? []).entries()) console.log(`try ${i + 1} of ${g.id}: ${a.note}`);
for (const r of refs) console.log(`reference ${r.id}${r.commit ? ` @ ${r.commit}` : ''}: ${r.status} (${r.note})`);
for (const d of diagnostics) console.log(`diagnostic ${d.gate}: ${d.text}`);
const c = summary.counts;
console.log(`\n${c.pass} pass, ${c.fail} fail, ${c.skipped} skipped, ${c['not built yet']} not built yet${c.disturbed ? `, ${c.disturbed} disturbed` : ''}; wall ${summary.wallSec.toFixed(1)} s; summary ${files.join(', ')}`);
if (costNote) console.log(`note: ${costNote}`);
for (const l of balanceNotice(root, head)) console.log(l); // DA1: a committed rule goes live with the next push
if (pruned.length) console.log(`removed the builds of ${pruned.length} older run(s) under .gates/ (the newest ${KEEP_BUILDS} keep theirs)`);
console.log(summary.ok ? (summary.complete ? 'GATES PASS' : 'GATES PASS, INCOMPLETE (skipped or not built yet: not passes)')
  : c.fail ? 'GATES FAIL' : 'GATES DISTURBED (no gate failed; a speed check has no verdict: run the profile again later, or with a longer --wait)');
process.exitCode = summary.ok ? 0 : 1;
