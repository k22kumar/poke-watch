// The gate runner (task GR, docs/tasks/GR.md): runs a profile's gates in parallel processes at a lower priority, capped
// by the CPU count less four, browser gates one at a time; then the perf gates alone, one at a time, so their timings
// stay clean.
//   npx tsx scripts/gates.ts --profile <base|movement|nav|world|render|hazards|full>[,<another>...] [--jobs N] [--no-ref]
//                            [--base <commit>] [--python <path>] [--list] [--fresh] [--again] [--both-plays]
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
// Reuse (task QM6, D75; the rule: scripts/lib/reuse.ts): the runner first looks in this checkout's .gates/ for a recorded run
// that holds every gate of the profile, with identical inputs (the tree without docs/, Node, the platform, the packages,
// Playwright, no variable that changes a gate). When there is one, nothing runs: the runner writes the usual summary for this commit,
// names the fresh run, and the table says "reused". Otherwise it says why, and runs.
//   --fresh        run everything, whatever is recorded, but for a standing verdict (below)
//   --both-plays   play the whole merge check from the disk too (range-3d), not its short form; the runner asks for it by itself
//                  when the branch changes how the page is built or loaded, or when it cannot tell (`bothPlays`)
// Over the budget (task QM6; scripts/lib/speedretry.ts): a speed check over its budget is read three more times at the end, alone: this
// version, main's, this version. The result is a confirmed regression (fail), a pass after a retry, or inconclusive (fail).
// A confirmed regression or an inconclusive result stands for these files (`earlierResults`, from the run log): no run of a profile
// with that check starts, `--fresh` neither, so nobody gets a pass by running until one reading is good.
//   --again        read only the profile's inconclusive speed checks on these files again; at most twice (AGAIN_LIMIT), whatever profile names them
//   --list         print the profile's commands, one per line, and exit
// Flag-off references (a gate's `reference`): the gate's flag-off command, run once per base commit in a clean snapshot of
// that commit (.gates/ref/<commit>/tree, git archive plus a link to node_modules), cached under .gates/ref/<commit>/; the
// gate's run is compared with it as a diagnostic, never a pass or a fail.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { balanceNotice } from './lib/balancenotice';
import { AGAIN_LIMIT, GATES, PROFILE_NAMES, limitOf, type GateDef, type ProfileName } from './lib/gateprofiles';
import {
  BUILD_COPIES, COMPARES, KEEP_BUILDS, browserMissing, buildsToPrune, defaultJobs, judge, checkSummary, fill, git, limitWorkers, parseProfiles, planProfiles,
  profileSlice, refPaths, schedule, shellLine, snapshot, summarize, venvPython, isDisturbed, repeats, type Ctx, type GateResult, type Job, type Reading, type RefResult, type Summary,
} from './lib/gaterun';
import { parseRunLog } from './lib/loadstats.mjs';
import { LIMITS, REPEAT, disturbance, startWatch } from './lib/machineload.mjs';
import { bothPlays, branchChanges, earlierResults, findReuse, inputsDiffer, recorded, reusedSummary } from './lib/reuse';
import { cpuNote, inputsKey, installed, machineState, recordPath, recordText, runInputs, runLogPath, treeHashes, type RunLine } from './lib/runcost';
import { buildInto, mainVersion, readAgain, readingLine, readingOf } from './lib/speedretry';

const argv = process.argv.slice(2);
const opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const profiles = parseProfiles(opt('--profile'));
if (!profiles) {
  console.error(`usage: npx tsx scripts/gates.ts --profile <${PROFILE_NAMES.join('|')}>[,<another>...] [--jobs N] [--wait <minutes>] [--no-ref] [--base <commit>] [--python <path>] [--list] [--fresh] [--again] [--both-plays]`);
  process.exit(2);
}
const again = argv.includes('--again'), fresh = argv.includes('--fresh');
if (again && fresh) { console.error('--again reads only the inconclusive speed checks again: give it without --fresh'); process.exit(2); }
const waitMin = Number(opt('--wait') ?? REPEAT.waitMin);
if (!(waitMin >= 0)) { console.error('--wait needs a number of minutes'); process.exit(2); }
const profile = profiles.join('+');
const root = path.resolve(import.meta.dirname, '..');
const cap = Math.max(1, Number(opt('--jobs') ?? defaultJobs(os.availableParallelism())));
const head = git(root, 'rev-parse', '--short=12', 'HEAD') ?? 'nocommit';
const isDirty = () => (git(root, 'status', '--porcelain') ?? '?') !== '';
const dirty = isDirty();
const name = `${head}${dirty ? '-dirty' : ''}-${profile}`;
const runDir = path.join(root, '.gates', name);
const gitDir = git(root, 'rev-parse', '--path-format=absolute', '--git-common-dir'), sharedCheckout = gitDir ? path.dirname(gitDir) : null;
const ctx: Ctx = { root, run: runDir, build: path.join(runDir, 'build'), python: opt('--python') ?? process.env.GATES_PYTHON ?? venvPython(root, sharedCheckout) };
const plan = planProfiles(profiles);
// the same command as a record holds it: every path relative to the repository
const recordedCtx: Ctx = { root: '.', run: path.relative(root, runDir), build: path.relative(root, ctx.build), python: recordPath(ctx.python, root) };
// which form a gate with a short one runs in (QM6)
const changes = branchChanges(root), plays = bothPlays(changes, argv.includes('--both-plays'));
const formOf = (g: GateDef) => (g.short ? (plays.need ? 'complete' as const : 'short' as const) : undefined);
const runOf = (g: GateDef) => (formOf(g) === 'short' ? [...g.run, ...g.short!.args] : g.run);
const sized = (g: GateDef) => { const { est = 60, slots = 1 } = formOf(g) === 'short' ? g.short! : g; return { est, slots }; };
const envOf = new Map<string, Record<string, string>>();
const cmdOf = (g: GateDef) => [...Object.entries(envOf.get(g.id) ?? {}).map(([k, v]) => `${k}=${v}`), shellLine(fill(runOf(g), recordedCtx))].join(' ');

if (argv.includes('--list')) {
  for (const g of plan) console.log(`${g.id.padEnd(18)} ${g.notBuilt ? `(not built yet: ${g.notBuilt}) ` : ''}${g.alone ? '(alone) ' : ''}${shellLine(fill(runOf(g), ctx))}`);
  process.exit(0);
}

const t0 = performance.now(), startedAt = new Date().toISOString();
const trees = treeHashes(root), inputs = runInputs(root, ctx.python, trees.treeNoDocs);
const mainBase = opt('--base') ? git(root, 'rev-parse', '--short=12', opt('--base')!) : (changes?.base.slice(0, 12) ?? null);

// ---- the end of every run: the table, the balance rules, the verdict
const FAIL_WORDS = 'GATES FAIL', DISTURBED_WORDS = 'GATES DISTURBED (no gate failed; a speed check has no verdict: run the profile again later, or with a longer --wait)';
function table(gates: GateResult[], word: (g: GateResult) => string) {
  const w = Math.max(...gates.map((g) => g.id.length));
  console.log(`\n${'gate'.padEnd(w)}  ${'status'.padEnd(13)} ${'wall s'.padStart(7)} ${'cpu s'.padStart(7)}  note`);
  for (const g of gates) console.log(`${g.id.padEnd(w)}  ${word(g).padEnd(13)} ${(g.wallSec === null ? '-' : g.wallSec.toFixed(1)).padStart(7)} ${(g.cpuSec == null ? '-' : g.cpuSec.toFixed(1)).padStart(7)}  ${g.form ? `${g.form} form; ` : ''}${g.note}`);
  for (const g of gates) for (const [i, a] of (g.earlier ?? []).entries()) console.log(`try ${i + 1} of ${g.id}: ${a.note}`);
  for (const g of gates) for (const [i, r] of (g.readings ?? []).entries()) console.log(`reading ${i + 1} of ${g.id}: ${readingLine(r)}`);
}
const statusWord = (g: GateResult) => (g.status === 'pass' && GATES[g.id]?.benchmark ? 'reported' : g.verdict === 'inconclusive' ? 'inconclusive' : g.status);
/** DA1: a committed rule goes live with the next push; an uncommitted one in the shared checkout is named too (QM6) */
const notice = () => { for (const l of balanceNotice(root, head, sharedCheckout)) console.log(l); };
const nextStep = (gates: GateResult[]) => {
  const open = gates.filter((g) => g.verdict === 'inconclusive');
  if (!open.length) return;
  const left = AGAIN_LIMIT - Math.max(...open.map((g) => g.repeated ?? 0));
  console.log(left > 0 ? `inconclusive: ${open.map((g) => g.id).join(', ')}. Read them again with --again (${left} of ${AGAIN_LIMIT} left)` : `inconclusive after ${AGAIN_LIMIT} repeats: ${open.map((g) => g.id).join(', ')}. Stop, and give the owner the readings above`);
};
/** a line of the run log (QM2): a log that cannot be read or written is said, and never fails the run */
function log(line: Pick<RunLine, 'ok' | 'wallSec' | 'gates'> & Partial<RunLine>, note: (past: RunLine[]) => string | null = () => null): string | null {
  try {
    const file = runLogPath(root);
    if (!file) throw new Error('no git folder');
    const said = note(fs.existsSync(file) ? parseRunLog(fs.readFileSync(file, 'utf8')) : []);
    fs.appendFileSync(file, JSON.stringify({ at: startedAt, checkout: path.basename(root), commit: head, dirty, ...trees, inputs: inputsKey(inputs), profile, jobs: cap, ...line } satisfies RunLine) + '\n');
    return said;
  } catch (e) { return `the run log was not written: ${recordText((e as Error).message, root)}`; }
}
const logged = (g: GateResult): RunLine['gates'][string] => ({
  status: g.status, wallSec: g.wallSec, cpuSec: g.cpuSec ?? null, ...(g.form ? { form: g.form } : {}), ...(g.verdict ? { verdict: g.verdict } : {}), ...(g.repeated ? { repeated: g.repeated } : {}),
  ...(g.readings ? { readings: g.readings.map((r) => ({ version: r.version, result: r.result, numbers: r.numbers })) } : {}),
});
const seconds = () => Math.round((performance.now() - t0) / 100) / 10;

// ---- a disturbed check is repeated on a quiet machine (QM7); a speed check over its budget is read again (QM6)
const gateOf = (key: string): GateDef | undefined => GATES[key.split('.')[0]]; // a later reading's key is `<gate>.read<n>`
const results = new Map<string, GateResult>();
const clock = () => new Date().toTimeString().slice(0, 8);
const rel = (p: string) => path.relative(root, p);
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
/** the three later readings of a speed check, and its result with all of them */
async function retried(r: GateResult, before: Reading[], c: Ctx): Promise<GateResult> {
  const g = GATES[r.id], logs = path.join(c.run, 'logs');
  const main = await mainVersion(root, mainBase, g, c, dirty);
  if (typeof main === 'string') console.log(`${clock()}  reading       ${g.id}: no reading of main (${main})`);
  const a = await readAgain({ g, before, mine: { argv: fill(g.run, c), cwd: root, commit: head }, main, logs, cap, rel, results, repeat, say: (l) => console.log(`${clock()}  ${l}`) });
  const last = a.readings.at(-1)!, pass = a.verdict === 'pass after a retry', sum = (k: 'wallSec' | 'cpuSec') => Math.round(10 * a.readings.reduce((n, x) => n + (x[k] ?? 0), 0)) / 10;
  return {
    ...r, status: pass ? 'pass' : 'fail', exit: pass ? 0 : a.readings[0].result === 'over' ? 1 : r.exit, log: pass ? last.log : a.readings[0].log, wallSec: sum('wallSec'), cpuSec: sum('cpuSec'),
    note: `${a.why}${pass ? `; ${recordText(judge(g, 0, a.out, root).note, root)}` : ''}`, readings: a.readings, verdict: a.verdict,
  };
}

// ---- what the run log says about these files (QM6): it is one for all checkouts and profiles, and no run overwrites it
const earlier = () => { const f = runLogPath(root); return earlierResults(f && !dirty && fs.existsSync(f) ? parseRunLog(fs.readFileSync(f, 'utf8')) : [], inputsKey(inputs), plan.map((g) => g.id)); };

// ---- --again: the inconclusive speed checks on these files, and nothing else. A run of several profiles wrote one summary for each:
// every summary that holds the check gets the new readings, and the run log counts the repeats
if (again) {
  const stop = (why: string): never => { console.error(`--again: ${why}`); process.exit(2); };
  if (dirty) stop('the checkout has uncommitted changes');
  const open = earlier().open.filter((x) => x.status === 'inconclusive');
  if (!open.length) stop(`no speed check of ${profile} is inconclusive on these files`);
  const held = recorded(root).filter(({ s }) => !s.reused && !s.dirty && s.context?.inputs && s.context.end && !s.context.end.dirty && s.context.end.commit === s.commit && !inputsDiffer(s.context.inputs, inputs));
  const work = open.map((x) => {
    const holders = held.filter(({ s }) => s.gates.some((g) => g.id === x.id && g.verdict === 'inconclusive'));
    if (!holders.length) stop(`the readings of ${x.id} are in the checkout ${x.line.checkout}: ask there`);
    return { holders, gate: holders[0].s.gates.find((g) => g.id === x.id)!, spent: x.line.gates[x.id].repeated ?? 0 };
  });
  const files = new Map(work.flatMap((w) => w.holders).map((h) => [h.file, h])), spent = work.some((w) => w.spent >= AGAIN_LIMIT);
  if (!spent) {
    const done: GateResult[] = [];
    for (const { gate: g, spent: n } of work) {
      const run = path.dirname(path.dirname(path.join(root, g.log!))), c: Ctx = { ...ctx, run, build: path.join(run, 'build') };
      if (GATES[g.id].needs?.includes('build') && !fs.existsSync(path.join(c.build, 'index.html')) && !buildInto(root, c.build)) { console.error('--again: the build failed'); process.exit(1); }
      done.push({ ...await retried(g, g.readings!, c), repeated: n + 1 });
    }
    for (const h of files.values()) {
      const { gates: old, schema: _s, ok: _o, complete: _c, counts: _n, references, diagnostics, ...facts } = h.s;
      h.s = summarize(facts, old.map((g) => done.find((d) => d.id === g.id) ?? g), references, diagnostics);
      const problems = checkSummary(h.s);
      if (problems.length) throw new Error(`gates: the summary breaks its own schema: ${problems.join('; ')}`);
      fs.writeFileSync(path.join(root, h.file), JSON.stringify(h.s, null, 1) + '\n');
    }
    const said = log({ ok: done.every((g) => g.status === 'pass'), wallSec: seconds(), gates: Object.fromEntries(done.map((g) => [g.id, logged({ ...g, readings: g.readings!.slice(work.find((w) => w.gate.id === g.id)!.gate.readings!.length) })])) });
    if (said) console.log(`note: ${said}`);
  }
  const gates = [...new Map([...files.values()].flatMap((h) => h.s.gates).map((g) => [g.id, g])).values()], ok = gates.every((g) => g.status !== 'fail' && g.status !== 'disturbed');
  table(gates, statusWord);
  nextStep(gates);
  // only the check was read: when a recorded run now stands for the profile, the plain command says so without a run
  console.log(ok ? `read again: ${work.map((w) => w.gate.id).join(', ')}, nothing else ran. Now give the command without --again` : FAIL_WORDS);
  process.exit(ok ? 0 : 1);
}

// ---- a speed check whose verdict still stands for these files: no other run gets it a pass (QM6, D75)
const { open: standing, seen } = earlier();
for (const { id, status, line } of standing) {
  const g = line.gates[id], left = AGAIN_LIMIT - (g.repeated ?? 0);
  console.log(`${status}: ${id}, on the same files, in the run of ${line.commit} (${line.profile}, checkout ${line.checkout}); readings there: ${g.readings?.map((r) => `${r.version === 'main' ? 'main ' : ''}${Object.entries(r.numbers).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')} ms ${r.result}`).join('; ') ?? 'not kept'}`);
  console.log(`  Nothing ran. ${status !== 'inconclusive' ? 'Fix the code: the same files get no other verdict' : left > 0 ? `Read it again in that checkout: the same command with --again (${left} of ${AGAIN_LIMIT} left)` : `It was repeated ${AGAIN_LIMIT} times: stop, and give the owner the readings`}`);
}
if (standing.length) { console.log(FAIL_WORDS); process.exit(1); }

// ---- a recorded run with identical inputs stands for this one (QM6, D75)
if (!fresh) {
  const failed = seen.find((x) => !x.passed); // the newest result of a gate on these files, perhaps of another checkout or profile
  const asks = profiles.map((p) => {
    const prefer = path.join('.gates', `${head}-${p}.json`);
    return { p, prefer, hit: dirty ? { why: 'the checkout has uncommitted changes' } : failed ? { why: `the run of ${failed.line.commit} (${failed.line.profile}) had the same inputs: failed there: ${failed.id}` } : findReuse(root, { ids: planProfiles([p]).map((g) => g.id), inputs, bothPlays: plays.need }, prefer) };
  });
  const no = asks.flatMap((a) => ('why' in a.hit ? [`${profiles.length > 1 ? `${a.p}: ` : ''}${a.hit.why}`] : []));
  if (no.length) console.log(`not reused: ${no.join('; ')}`);
  else {
    let ok = true, complete = true;
    for (const { p, prefer, hit } of asks) if ('s' in hit) {
      const same = hit.file === prefer, s = same ? hit.s : reusedSummary(hit, p, { commit: head, base: mainBase, startedAt, tree: trees.tree, wallSec: seconds() });
      const problems = checkSummary(s);
      if (problems.length) throw new Error(`gates: the summary breaks its own schema: ${problems.join('; ')}`);
      if (!same) fs.writeFileSync(path.join(root, prefer), JSON.stringify(s, null, 1) + '\n');
      table(s.gates, (g) => (g.status === 'pass' ? 'reused' : g.status));
      console.log(`\n${p} at ${head}: reused, nothing ran. The fresh run: ${hit.s.commit} (${hit.s.profile}), ${hit.s.startedAt}, ${hit.s.wallSec.toFixed(1)} s, with identical inputs; summary ${prefer}`);
      ok &&= s.ok; complete &&= s.complete;
    }
    const said = log({ ok, wallSec: seconds(), reused: (asks[0].hit as { s: Summary }).s.commit, gates: Object.fromEntries(planProfiles(profiles).map((g) => [g.id, { status: g.notBuilt ? 'not built yet' : 'reused', wallSec: null, cpuSec: null }])) });
    if (said) console.log(`note: ${said}`);
    notice();
    console.log(complete ? 'GATES PASS (reused; --fresh runs them again)' : 'GATES PASS, INCOMPLETE (reused; skipped or not built yet: not passes)');
    process.exit(ok ? 0 : 1);
  }
}
if (plan.some((g) => g.short)) console.log(`${plan.filter((g) => g.short).map((g) => `${g.id} runs in its ${formOf(g)} form`).join('; ')}: ${plays.why}`);

fs.rmSync(runDir, { recursive: true, force: true });
fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true });
fs.writeFileSync(path.join(runDir, 'runner'), `${process.pid}\n`); // a run whose runner is gone is not going any more (the pruning below)
const machineStart = machineState();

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
  key: g.id, argv: fill(runOf(g), ctx), cwd: root, log: path.join(runDir, 'logs', `${g.id}.log`), alone: !!g.alone, ...sized(g),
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
    results.set(g.id, { id: g.id, what: g.what, cmd: cmdOf(g), script: g.script ?? null, exit: d.exit, wallSec: Math.round(d.wallSec * 10) / 10, cpuSec: d.cpuSec, peakMemMB: d.peakMemMB, log: rel(j.log), status: held ? 'disturbed' : v.ok ? 'pass' : 'fail', note, ...(g.short ? { form: formOf(g) } : {}), ...(repeat.earlier(g.id) ? { earlier: repeat.earlier(g.id) } : {}) });
    // a benchmark (D49) is reported, never judged on its numbers: its status is pass when it ran to the end
    console.log(`${clock()}  ${(held ? 'disturbed' : v.ok ? (g.benchmark ? 'reported' : 'pass') : 'FAIL').padEnd(13)} ${g.id} (${d.wallSec.toFixed(1)} s) ${note}`);
  },
});

// ---- a speed check over its budget: three more readings, alone, after every other gate (QM6)
for (const g of plan.filter((x) => x.retry && results.get(x.id)?.status === 'fail' && results.get(x.id)!.log)) {
  const r = results.get(g.id)!, first = readingOf(g, r.exit, fs.readFileSync(path.join(root, r.log!), 'utf8'), { version: 'this', commit: head, wallSec: r.wallSec!, cpuSec: r.cpuSec ?? null, log: r.log! });
  if (first.result !== 'over') continue; // it failed in another way: an ordinary failure
  console.log(`${clock()}  over          ${g.id}: ${readingLine(first)}`);
  const v = await retried(r, [first], ctx);
  results.set(g.id, v);
  console.log(`${clock()}  ${statusWord(v).padEnd(13)} ${g.id}: ${v.note}`);
}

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
const wallSec = seconds();
const context = { ...trees, ...installed(root, ctx.python), machine: { start: machineStart, end: machineState() }, inputs, end: { commit: git(root, 'rev-parse', '--short=12', 'HEAD') ?? 'nocommit', dirty: isDirty() } };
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

// ---- the run log (QM2)
const costNote = log({ ok: summary.ok, wallSec, gates: Object.fromEntries(gates.map((g) => [g.id, logged(g)])) }, (past) => cpuNote(results.get('test')?.cpuSec, past));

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
table(gates, statusWord);
for (const r of refs) console.log(`reference ${r.id}${r.commit ? ` @ ${r.commit}` : ''}: ${r.status} (${r.note})`);
for (const d of diagnostics) console.log(`diagnostic ${d.gate}: ${d.text}`);
const c = summary.counts;
console.log(`\n${c.pass} pass, ${c.fail} fail, ${c.skipped} skipped, ${c['not built yet']} not built yet${c.disturbed ? `, ${c.disturbed} disturbed` : ''}; wall ${summary.wallSec.toFixed(1)} s; summary ${files.join(', ')}`);
if (costNote) console.log(`note: ${costNote}`);
nextStep(gates);
notice();
if (pruned.length) console.log(`removed the builds of ${pruned.length} older run(s) under .gates/ (the newest ${KEEP_BUILDS} keep theirs)`);
console.log(summary.ok ? (summary.complete ? 'GATES PASS' : 'GATES PASS, INCOMPLETE (skipped or not built yet: not passes)')
  : c.fail ? FAIL_WORDS : DISTURBED_WORDS);
process.exitCode = summary.ok ? 0 : 1;
