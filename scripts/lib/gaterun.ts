// The gate runner's core (task GR, docs/tasks/GR.md): the judges that read a gate's result, the scheduler that runs a
// profile's gates in parallel processes (perf-sim alone at the end), the flag-off references cached per main commit, and
// the JSON summary with its schema check. scripts/gates.ts is the command line; scripts/lib/gateprofiles.ts the data.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DISTURBED_EXIT, REPEAT } from './machineload.mjs';
import { MARK, startStop, watchRunner } from './proctree.mjs';
import { canMeasure, NO_COST, takeCost, timed, type Cost, type RunContext } from './runcost';
import { GATES, PROFILES, type CompareName, type GateDef, type JudgeName, type ProfileName, type ReferenceDef } from './gateprofiles';

export type Status = 'pass' | 'fail' | 'disturbed' | 'skipped' | 'not built yet';
export const STATUSES: Status[] = ['pass', 'fail', 'disturbed', 'skipped', 'not built yet'];

export interface Verdict { ok: boolean; note: string }

// ---------------------------------------------------------------- judges

const lastMatch = (out: string, src: string) => { const all = [...out.matchAll(new RegExp(src, 'gm'))]; return all.length ? all[all.length - 1][0].trim() : null; };
const notes = (out: string, srcs: string[] = []) => srcs.map((s) => lastMatch(out, s)).filter((s): s is string => !!s).join('; ');

/** What a judge may know beyond the gate's own output (task AU): the number of scenarios recorded in
 *  tests/fixtures/replays.json, which `checksum.ts all` must print one row for each. */
export interface JudgeContext { scenarios?: number }

/** Read a gate's result from its exit code and output. Each judge only reads what the gate prints; none changes it. */
export const JUDGES: Record<JudgeName, (code: number | null, out: string, g: GateDef, ctx?: JudgeContext) => Verdict> = {
  /** the gate's exit code decides */
  exit: (code, out, g) => ({ ok: code === 0, note: notes(out, g.note) }),
  /** a node:test run: its exit code, and the counts it prints at the end (spec ℹ or TAP #) */
  nodeTest: (code, out) => {
    const n = (k: string) => { const m = lastMatch(out, `^(?:ℹ|#) ${k} \\d+$`); return m ? Number(m.split(' ')[2]) : null; };
    const tests = n('tests'), pass = n('pass'), fail = n('fail'), todo = n('todo'), skip = n('skipped'), cancelled = n('cancelled');
    const note = tests === null ? 'no test counts printed' : `${tests} tests, ${pass} pass, ${fail} fail${todo ? `, ${todo} todo` : ''}${skip ? `, ${skip} skipped` : ''}${cancelled ? `, ${cancelled} cancelled` : ''}`;
    return { ok: code === 0 && tests !== null && tests > 0 && fail === 0 && !cancelled, note };
  },
  /** checksum.ts exits 0 whatever it prints: every scenario line must say "(as recorded)", and (AU) given the recorded
   *  count, there must be one line per recorded scenario, so a scenario that silently stops printing fails */
  checksum: (code, out, _g, ctx) => {
    const rows = [...out.matchAll(/^(\S+)\s.* end=\S+ (\(as recorded\)|MOVED|\(not recorded\))$/gm)];
    const same = rows.filter((r) => r[2] === '(as recorded)').length, other = rows.filter((r) => r[2] !== '(as recorded)');
    const short = ctx?.scenarios !== undefined && rows.length !== ctx.scenarios;
    return { ok: code === 0 && rows.length > 0 && !other.length && !short, note: `${same} of ${rows.length} as recorded${other.length ? `; ${other.map((r) => `${r[1]} ${r[2]}`).join(', ')}` : ''}${short ? `; ${rows.length} rows for ${ctx!.scenarios} recorded scenarios` : ''}` };
  },
  /** navhash.ts --check exits 1 on a moved hash; the note counts its rows */
  navhash: (code, out) => {
    const rows = [...out.matchAll(/^HASH (\S+)\s+\S+ (.*?)  polygons/gm)], same = rows.filter((r) => r[2] === '(as recorded)').length;
    return { ok: code === 0 && rows.length > 0, note: `${same} of ${rows.length} as recorded${same < rows.length ? `; ${rows.filter((r) => r[2] !== '(as recorded)').map((r) => `${r[1]} ${r[2]}`).join(', ')}` : ''}` };
  },
  /** habplay.ts sets no exit code: every run must complete, and there must be runs (`all --raid` alone runs none) */
  habplay: (code, out) => {
    const m = lastMatch(out, '^\\d+/\\d+ spawn → objective → retreat runs completed.*$');
    const [ok, total] = m ? m.split(' ')[0].split('/').map(Number) : [0, 0];
    return { ok: code === 0 && total > 0 && ok === total, note: m ?? 'no summary line printed' };
  },
  /** a check that prints one "ok" or "FAIL" line per case and exits 1 on a failure (three-signal.mjs) */
  okLines: (code, out, g) => {
    const ok = (out.match(/^ok\s/gm) ?? []).length, bad = (out.match(/^FAIL\s/gm) ?? []).length;
    return { ok: code === 0 && ok + bad > 0 && bad === 0, note: [`${ok} of ${ok + bad} ok`, notes(out, g.note)].filter(Boolean).join('; ') };
  },
};

/** The scenarios recorded in tests/fixtures/replays.json (task AU). */
export function recordedScenarios(root: string): number {
  return Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'tests', 'fixtures', 'replays.json'), 'utf8')).scenarios).length;
}

/** Judge a gate as the runner does: its judge, with the context it needs read from the checkout at `root`. */
export function judge(g: GateDef, code: number | null, out: string, root: string): Verdict {
  return JUDGES[g.judge ?? 'exit'](code, out, g, g.judge === 'checksum' ? { scenarios: recordedScenarios(root) } : {});
}

// ---------------------------------------------------------------- reference comparisons (diagnostics only)

interface TrapRec { map: string; seed: number; species: string; tick: number; tile: [number, number] }
interface TrapFile { setting: { physics: string; nav: string; maps: string; seeds: number; seconds: number; first: number }; trapped: TrapRec[] }

/** perf-sim's min-of-N tick line: p95 and p99 (ms) */
export function perfLine(out: string): { p95: number; p99: number } | null {
  const m = lastMatch(out, '^min of \\d+: .*$') ?? lastMatch(out, '^p50 .*$');
  if (!m) return null;
  const p95 = /p95 ([\d.]+)/.exec(m), p99 = /p99 ([\d.]+)/.exec(m);
  return p95 && p99 ? { p95: Number(p95[1]), p99: Number(p99[1]) } : null;
}

/** Compare a gate's run with its reference. `run` and `ref` are the gate's and the reference's results: the files they
 *  wrote (stuckwatch --save) or their logs. Returns one line; never decides a pass. */
export const COMPARES: Record<CompareName, (run: string, ref: string) => string> = {
  /** stuckwatch's --compare identity (map, seed, species, window tick, tile), run against the physics-off reference */
  stuckwatchTraps: (run, ref) => {
    const A = JSON.parse(run) as TrapFile, B = JSON.parse(ref) as TrapFile, a = A.setting, b = B.setting;
    if (a.nav !== b.nav || a.maps !== b.maps || a.seeds !== b.seeds || a.seconds !== b.seconds || a.first !== b.first) return `not comparable: run ${JSON.stringify(a)}, reference ${JSON.stringify(b)}`;
    const id = (t: TrapRec) => `${t.map} seed ${t.seed} ${t.species} tick ${t.tick} tile ${t.tile[0]},${t.tile[1]}`;
    const have = new Set(B.trapped.map(id)), here = new Set(A.trapped.map(id));
    const fresh = A.trapped.filter((t) => !have.has(id(t))), gone = B.trapped.filter((t) => !here.has(id(t)));
    return `TRAPPED by identity against physics ${b.physics}, nav ${b.nav}: ${A.trapped.length - fresh.length} matched, ${fresh.length} new, ${gone.length} gone${fresh.length ? ` (new: ${fresh.map(id).join('; ')})` : ''}`;
  },
  perfSim: (run, ref) => {
    const a = perfLine(run), b = perfLine(ref);
    return a && b ? `p95 ${a.p95.toFixed(3)} / p99 ${a.p99.toFixed(3)} ms against the flags-off reference ${b.p95.toFixed(3)} / ${b.p99.toFixed(3)} ms` : 'no percentiles to compare';
  },
};

// ---------------------------------------------------------------- the summary

export interface GateResult {
  id: string; status: Status; what: string; cmd: string; script: string | null;
  exit: number | null; wallSec: number | null; note: string; log: string | null;
  /** user plus sys of every process the gate started, and its largest process's peak (QM2); null: not measured. A
   *  summary written before QM2 has neither field */
  cpuSec?: number | null; peakMemMB?: number | null;
  /** the disturbed tries of a speed check before this result, oldest first (QM7); absent when there was none */
  earlier?: Attempt[];
  /** which form ran, for a gate that has a short one (QM6) */
  form?: 'short' | 'complete';
  /** a speed check that was over its budget: every reading, oldest first, what they say together, and how often
   *  `--again` repeated them (QM6, scripts/lib/speedretry.ts) */
  readings?: Reading[]; verdict?: SpeedVerdict; repeated?: number;
}
export type SpeedVerdict = 'confirmed regression' | 'pass after a retry' | 'inconclusive';
/** one reading of a speed check: the version it read, its numbers (ms), and what the check said. The first one is the
 *  gate's own run */
export interface Reading {
  version: 'this' | 'main'; commit: string; result: 'within' | 'over' | 'disturbed' | 'none';
  numbers: Record<string, number>; machine: string; thermalPressure: number | null; wallSec: number; cpuSec: number | null; log: string;
}
/** a try of a speed check that gave no verdict: other programs disturbed it (QM7) */
export interface Attempt { note: string; wallSec: number; log: string }
export interface RefResult { id: string; gate: string; commit: string; cached: boolean; status: 'ok' | 'failed' | 'skipped'; note: string; result: string | null; log: string | null }
export interface Summary {
  schema: 'gates/1';
  profile: string; commit: string; dirty: boolean; base: string | null;
  startedAt: string; wallSec: number; jobs: number;
  /** what the run ran on (QM2; absent in an older summary) */
  context?: RunContext;
  /** the fresh run whose results these are (QM6); absent in the summary of a fresh run. `file` is its summary */
  reused?: { commit: string; profile: string; startedAt: string; file: string };
  ok: boolean; complete: boolean;
  /** `disturbed` is there only when a gate ended so (QM7) */
  counts: Record<Exclude<Status, 'disturbed'>, number> & { disturbed?: number };
  gates: GateResult[];
  references: RefResult[];
  diagnostics: { gate: string; reference: string; text: string }[];
}

export function summarize(head: Omit<Summary, 'schema' | 'ok' | 'complete' | 'counts' | 'gates' | 'references' | 'diagnostics'>, gates: GateResult[], references: RefResult[] = [], diagnostics: Summary['diagnostics'] = []): Summary {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, gates.filter((g) => g.status === s).length])) as Record<Status, number> & Summary['counts'];
  if (!counts.disturbed) delete (counts as Summary['counts']).disturbed;
  return { schema: 'gates/1', ...head, ok: counts.fail === 0 && !counts.disturbed, complete: counts.pass === gates.length, counts, gates, references, diagnostics };
}

/** The summary's schema, checked field by field. Returns the problems (none: valid). */
export function checkSummary(s: unknown): string[] {
  const bad: string[] = [];
  const o = s as Record<string, unknown>;
  if (!o || typeof o !== 'object') return ['not an object'];
  const want = (obj: Record<string, unknown>, where: string, k: string, t: 'string' | 'number' | 'boolean' | 'array' | 'object', nullable = false) => {
    const v = obj[k];
    if (v === null && nullable) return;
    const ok = t === 'array' ? Array.isArray(v) : t === 'object' ? !!v && typeof v === 'object' && !Array.isArray(v) : typeof v === t;
    if (!ok) bad.push(`${where}${k}: want ${t}${nullable ? ' or null' : ''}, got ${JSON.stringify(v)}`);
  };
  if (o.schema !== 'gates/1') bad.push(`schema: want "gates/1", got ${JSON.stringify(o.schema)}`);
  for (const k of ['profile', 'commit', 'startedAt']) want(o, '', k, 'string');
  want(o, '', 'base', 'string', true);
  for (const k of ['wallSec', 'jobs']) want(o, '', k, 'number');
  for (const k of ['dirty', 'ok', 'complete']) want(o, '', k, 'boolean');
  if (o.context !== undefined) want(o, '', 'context', 'object');
  if (o.reused !== undefined) {
    want(o, '', 'reused', 'object');
    if (o.reused && typeof o.reused === 'object') for (const k of ['commit', 'profile', 'startedAt', 'file']) want(o.reused as Record<string, unknown>, 'reused.', k, 'string');
  }
  want(o, '', 'counts', 'object'); want(o, '', 'gates', 'array'); want(o, '', 'references', 'array'); want(o, '', 'diagnostics', 'array');
  if (bad.length) return bad;
  const gates = o.gates as Record<string, unknown>[], counts = o.counts as Record<string, unknown>;
  for (const st of STATUSES) if (typeof counts[st] !== 'number' && !(st === 'disturbed' && counts[st] === undefined)) bad.push(`counts.${st}: want number`);
  for (const k of Object.keys(counts)) if (!STATUSES.includes(k as Status)) bad.push(`counts.${k}: not a status`);
  gates.forEach((g, i) => {
    const w = `gates[${i}].`;
    for (const k of ['id', 'what', 'cmd', 'note']) want(g, w, k, 'string');
    for (const k of ['script', 'log']) want(g, w, k, 'string', true);
    for (const k of ['exit', 'wallSec']) want(g, w, k, 'number', true);
    for (const k of ['cpuSec', 'peakMemMB']) if (g[k] !== undefined) want(g, w, k, 'number', true);
    if (!STATUSES.includes(g.status as Status)) bad.push(`${w}status: ${JSON.stringify(g.status)} is not one of ${STATUSES.join(', ')}`);
    if (g.status === 'pass' && g.exit !== 0) bad.push(`${w}status pass with exit ${g.exit}`);
    if ((g.status === 'disturbed') !== (!!GATES[g.id as string] && isDisturbed(GATES[g.id as string], g.exit as number | null))) bad.push(`${w}status ${g.status} with exit ${g.exit}: a speed check that exits with ${DISTURBED_EXIT} is disturbed, and nothing else is`);
    if (g.earlier !== undefined) {
      want(g, w, 'earlier', 'array');
      if (Array.isArray(g.earlier)) g.earlier.forEach((a: Record<string, unknown>, k) => { for (const f of ['note', 'log']) want(a, `${w}earlier[${k}].`, f, 'string'); want(a, `${w}earlier[${k}].`, 'wallSec', 'number'); });
    }
    if (g.form !== undefined && g.form !== 'short' && g.form !== 'complete') bad.push(`${w}form: ${JSON.stringify(g.form)}`);
    if (g.verdict !== undefined) {
      if ((g.verdict === 'pass after a retry') !== (g.status === 'pass')) bad.push(`${w}verdict ${JSON.stringify(g.verdict)} with status ${g.status}`);
      if (!Array.isArray(g.readings) || !g.readings.length) bad.push(`${w}verdict without its readings`);
    }
    if ((g.status === 'skipped' || g.status === 'not built yet') && g.exit !== null) bad.push(`${w}status ${g.status} but it ran (exit ${g.exit})`);
  });
  for (const st of STATUSES) if (gates.filter((g) => g.status === st).length !== (counts[st] ?? 0)) bad.push(`counts.${st} does not match the gates`);
  if (o.ok !== (counts.fail === 0 && !counts.disturbed)) bad.push('ok: must be true exactly when no gate failed or was disturbed');
  if (o.complete !== (counts.pass === gates.length)) bad.push('complete: must be true exactly when every gate passed');
  (o.references as Record<string, unknown>[]).forEach((r, i) => {
    const w = `references[${i}].`;
    for (const k of ['id', 'gate', 'commit', 'note']) want(r, w, k, 'string');
    want(r, w, 'cached', 'boolean');
    for (const k of ['result', 'log']) want(r, w, k, 'string', true);
    if (!['ok', 'failed', 'skipped'].includes(r.status as string)) bad.push(`${w}status: ${JSON.stringify(r.status)}`);
  });
  (o.diagnostics as Record<string, unknown>[]).forEach((d, i) => { for (const k of ['gate', 'reference', 'text']) want(d, `diagnostics[${i}].`, k, 'string'); });
  return bad;
}

// ---------------------------------------------------------------- planning

/** A profile's gates with their needs pulled in, in profile order (a need before the gate that needs it). */
export function planProfile(profile: ProfileName): GateDef[] {
  const out: GateDef[] = [], seen = new Set<string>();
  const add = (id: string) => {
    if (seen.has(id)) return;
    const g = GATES[id];
    if (!g) throw new Error(`profile ${profile}: no gate ${id}`);
    seen.add(id);
    for (const n of g.needs ?? []) add(n);
    out.push(g);
  };
  for (const id of PROFILES[profile]) add(id);
  return out;
}

/** The profiles of one run (CX): `--profile movement,render` runs the union of their gates once each, so the four base
 *  gates run once, and writes one summary per profile. Returns null for an unknown name or an empty list. */
export function parseProfiles(arg: string | undefined): ProfileName[] | null {
  if (!arg) return null;
  const names = [...new Set(arg.split(',').map((s) => s.trim()).filter(Boolean))];
  if (!names.length || names.some((n) => !(n in PROFILES))) return null;
  return names as ProfileName[];
}

/** The gates of several profiles, each once, in the order of the profiles (a need before the gate that needs it). */
export function planProfiles(profiles: ProfileName[]): GateDef[] {
  const out: GateDef[] = [], seen = new Set<string>();
  for (const p of profiles) for (const g of planProfile(p)) if (!seen.has(g.id)) { seen.add(g.id); out.push(g); }
  return out;
}

/** One profile's part of a run of several: its gates, and the references and diagnostics of those gates. */
export function profileSlice<T extends { gate: string }, U extends { gate: string }>(profile: ProfileName, gates: GateResult[], refs: T[], diagnostics: U[]) {
  const ids = new Set(planProfile(profile).map((g) => g.id));
  return { gates: gates.filter((g) => ids.has(g.id)), refs: refs.filter((r) => ids.has(r.gate)), diagnostics: diagnostics.filter((d) => ids.has(d.gate)) };
}

/** How many runs keep their build under .gates/ (CX: `.gates/` held 1.4 GB of builds, about 28 MB a run). */
export const KEEP_BUILDS = 4;

/** The copies of the build that a run folder holds: its own, and the site gate's staged one (QM4: no run removed it). */
export const BUILD_COPIES = ['build', path.join('site-3d', 'site')];

/** The run folders whose copies of the build go (CX): every finished run past the newest `keep`, by the build's time. A run
 *  that was stopped counts as finished (QM4). A run still going has no mark yet and keeps its build. Summaries and logs
 *  always stay. */
export function buildsToPrune(runs: { dir: string; mtimeMs: number; finished: boolean }[], keep = KEEP_BUILDS): string[] {
  return [...runs].sort((a, b) => b.mtimeMs - a.mtimeMs).slice(keep).filter((r) => r.finished).map((r) => r.dir);
}

export interface Ctx { root: string; run: string; build: string; python: string }
export const fill = (argv: string[], c: Ctx, out = '') => argv.map((a) => a.replace(/\{(root|run|build|python|out)\}/g, (_, k: string) => (k === 'out' ? out : c[k as keyof Ctx])));
export const shellLine = (argv: string[]) => argv.map((a) => (/^[\w./:=@%+,-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`)).join(' ');

// ---------------------------------------------------------------- browsers

/** The Python of the browser checks when none is named: the checkout's `.venv`, else the shared checkout's (QM4: a task's
 *  worktree has no `.venv`, and its Python gates were skipped). `shared` is the folder that holds the shared git folder. */
export function venvPython(root: string, shared: string | null, exists: (p: string) => boolean = fs.existsSync): string {
  const at = (dir: string) => path.join(dir, '.venv', 'bin', 'python');
  return !exists(at(root)) && shared && exists(at(shared)) ? at(shared) : at(root);
}

/** The Playwright version both sides install (CX): the Node tools (`npm i --no-save playwright@<this>`) and the Python
 *  checks (tests/browser/requirements.txt), so both drive the same Chromium build. tests/gates.test.ts keeps them equal. */
export const PLAYWRIGHT = '1.65.0';

/** Can this checkout drive a browser for a gate? Returns why not, or null. */
export function browserMissing(kind: 'node' | 'python', root: string, python: string): string | null {
  if (kind === 'node') {
    let pw: string;
    try { pw = createRequire(path.join(root, 'package.json')).resolve('playwright'); } catch { return `the Node playwright package is not installed (npm i --no-save playwright@${PLAYWRIGHT})`; }
    const r = spawnSync(process.execPath, ['-e', `const p=require(${JSON.stringify(pw)});process.stdout.write(p.chromium.executablePath())`], { encoding: 'utf8' });
    if (r.status !== 0 || !r.stdout || !fs.existsSync(r.stdout)) return 'playwright\'s Chromium is not downloaded (npx playwright install chromium)';
    return null;
  }
  if (!fs.existsSync(python)) return `no Python at ${python} (tools/README.md "Python checks"; or --python <path>)`;
  const r = spawnSync(python, ['-I', '-c', 'import playwright.sync_api'], { encoding: 'utf8' });
  if (r.status !== 0) return `${python} has no playwright package (tests/browser/requirements.txt)`;
  return null;
}

// ---------------------------------------------------------------- running

export interface Job {
  key: string; argv: string[]; cwd: string; log: string; slots: number; alone: boolean; est: number;
  after: string[];
  /** jobs with the same group never run at the same time (browser gates: ROADMAP F140) */
  group?: string;
  /** added to the environment of the gate */
  env?: Record<string, string>;
  /** the gate is stopped and fails after this many seconds (QM4) */
  limitSec?: number;
  /** `overLimit`: the runner stopped it at its time limit; `mayBeLeft`: it was stopped, by the runner
   *  or by a signal, without proof that all it started has ended */
  done?: { exit: number | null; wallSec: number; signal: string | null; overLimit?: boolean; mayBeLeft?: boolean } & Cost;
}

/** the niceness of the parallel phase's processes (POSIX `nice`; inherited by the processes they start) */
export const NICE = 10;
/** CPU slots the runner leaves free by default for the owner's own work */
export const FREE_CORES = 4;
/** the default --jobs: every core but FREE_CORES, at least 1 */
export const defaultJobs = (cores: number) => Math.max(1, cores - FREE_CORES);

/** The length of the path that starts with each job of the parallel phase (s): its own estimate, plus the longest path that
 *  waits on it (QM4). The jobs of a group run one at a time, longest first, so each one waits on the one before it. */
export function pathLengths(jobs: Job[]): Map<string, number> {
  const par = jobs.filter((j) => !j.alone), next = new Map<string, string[]>(), out = new Map<string, number>();
  const waits = (on: string, key: string) => next.set(on, [...(next.get(on) ?? []), key]);
  for (const j of par) for (const k of j.after) waits(k, j.key);
  for (const g of new Set(par.flatMap((j) => j.group ?? []))) par.filter((j) => j.group === g).sort((a, b) => b.est - a.est).forEach((j, i, all) => { if (i) waits(all[i - 1].key, j.key); });
  const byKey = new Map(par.map((j) => [j.key, j]));
  const length = (key: string): number => {
    const known = out.get(key);
    if (known !== undefined) return known;
    out.set(key, 0); // a cycle would be a mistake in the data: it ends here instead of never
    const n = (byKey.get(key)?.est ?? 0) + Math.max(0, ...(next.get(key) ?? []).map(length));
    out.set(key, n);
    return n;
  };
  for (const j of par) length(j.key);
  return out;
}

/** Hold a gate that starts its own workers (`npm test`) to its slots, when another path of the run is longer than the gate
 *  takes at that number (QM4). Otherwise the gate is the run's longest path and stays as fast as it is (D64). Returns the
 *  number of workers, or null. */
export function limitWorkers(jobs: Job[], key: string, limited: NonNullable<GateDef['limited']>, cap: number): number | null {
  const j = jobs.find((x) => x.key === key);
  if (!j) return null;
  const workers = Math.min(j.slots, cap), est = limited.est * (j.slots / workers);
  const lengths = pathLengths(jobs.filter((x) => x !== j));
  if (Math.max(0, ...lengths.values()) < est) return null;
  j.est = est;
  j.env = { ...j.env, [limited.env]: String(workers) };
  return workers;
}

const children = new Set<ReturnType<typeof spawn>>();
/** the mark that this run's gates carry in their environment; each adds its key (proctree.mjs) */
const RUN_MARK = `${process.pid}-${Date.now()}:`;
/** Stop gates and all they started, in a process that outlives this one; `mark` finds what has lost its parent. Resolves
 *  to false when something may be left. A measured gate's own process is its `time`: it gets no termination
 *  signal, so it ends with the gate and writes its reading. */
const stopGates = (procs: ReturnType<typeof spawn>[], mark: string) => {
  const pids = procs.flatMap((c) => (c.pid !== undefined && c.exitCode === null && c.signalCode === null ? c.pid : [])); // an ended one's number may be another's
  if (process.platform === 'win32') { for (const c of procs) c.kill('SIGTERM'); return Promise.resolve(false); }
  return startStop(pids, { spare: canMeasure() ? pids : [], mark });
};

/** The signals that stop a run, and the exit code of each (128 plus its number). */
export const STOP_SIGNALS = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 } as const;
export type StopSignal = keyof typeof STOP_SIGNALS;

/** how often a gate's time is counted against its limit (ms) */
const LIMIT_TICK = 500;

function runOne(j: Job): Promise<NonNullable<Job['done']>> {
  return new Promise((resolve) => {
    fs.mkdirSync(path.dirname(j.log), { recursive: true });
    const fd = fs.openSync(j.log, 'w');
    const t0 = performance.now(), mark = `${RUN_MARK}${j.key};`;
    // the parallel phase runs at a lower priority (nice 10), so the machine stays responsive while it runs; the alone
    // phase (perf-sim) keeps normal priority, so its timings stay comparable
    const cmd = j.alone || process.platform === 'win32' ? j.argv : ['nice', '-n', String(NICE), ...j.argv];
    // the CPU reading goes to a file of its own, never to the gate's log (runcost.ts `timed`)
    const reading = canMeasure() ? `${j.log}.time` : null, run = reading ? timed(cmd, reading) : cmd;
    const c = spawn(run[0], run.slice(1), { cwd: j.cwd, stdio: reading ? ['ignore', fd, 'ignore', fd] : ['ignore', fd, fd], env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', ...j.env, [MARK]: mark } });
    children.add(c);
    // the time limit: a step counts for two ticks at most, so the hours of a sleeping laptop are not the gate's
    let used = 0, last = t0, stopped: Promise<boolean> | null = null;
    const watch = j.limitSec === undefined ? undefined : setInterval(() => {
      const now = performance.now();
      used += Math.min(now - last, 2 * LIMIT_TICK); last = now;
      if (used <= j.limitSec! * 1000 || stopped) return;
      stopped = stopGates([c], mark);
      void stopped.then(() => c.kill('SIGKILL')); // no effect on a process that has ended; else the run would wait for ever
    }, LIMIT_TICK);
    const end = async (exit: number | null, signal: string | null) => {
      clearInterval(watch);
      // the gate's own process can end before the last of what it started. A signal to the whole process group ends `time`,
      // and a gate that ignores the signal goes on
      const allEnded = await (stopped ?? (signal ? stopGates([], mark) : true));
      children.delete(c); fs.closeSync(fd);
      resolve({ exit, signal, wallSec: (performance.now() - t0) / 1000, ...(stopped ? { overLimit: true } : {}), ...(allEnded ? {} : { mayBeLeft: true }), ...(reading ? takeCost(reading) : NO_COST) });
    };
    c.on('error', (e) => { fs.appendFileSync(j.log, `\n[gates] could not start: ${e.message}\n`); void end(127, null); });
    c.on('exit', (code, signal) => void end(code, signal));
  });
}

/** Run the jobs: the parallel ones within `cap` CPU slots, the longest path first (`pathLengths`), each when what it waits
 *  on has finished (a job whose wait failed is dropped and reported through `skip`) and no job of its group runs; then the
 *  alone ones one at a time, in order. Then the job that `again` gives runs once more, alone, until it gives none (QM7:
 *  a disturbed speed check; `again` waits for a quiet machine first). A job that is next but does not fit yet keeps its slots free: a shorter one does not
 *  take them. A stop signal ends every gate and all it started, calls `stop`, and exits. When the
 *  runner itself is killed, its watcher stops them (proctree.mjs). */
export async function schedule(jobs: Job[], cap: number, hooks: { start?(j: Job): void; end?(j: Job): void; skip(j: Job): boolean; again?(jobs: Job[]): Promise<Job | null>; stop?(s: StopSignal, allEnded: boolean): void }) {
  let stopping = false;
  const onSignal = (s: StopSignal) => {
    if (stopping) return;
    stopping = true;
    void stopGates([...children], RUN_MARK).then((all) => { try { hooks.stop?.(s, all); } finally { process.exit(STOP_SIGNALS[s]); } });
  };
  const signals = Object.keys(STOP_SIGNALS) as StopSignal[];
  for (const s of signals) process.on(s, onSignal);
  const unwatch = process.platform === 'win32' ? () => {} : watchRunner(RUN_MARK);
  /** a gate that ends because the run is being stopped is no result: the run waits for the exit */
  const run = async (j: Job) => { const d = await runOne(j); if (stopping) await new Promise(() => {}); j.done = d; };
  const byKey = new Map(jobs.map((j) => [j.key, j]));
  const length = pathLengths(jobs);
  const waiting = jobs.filter((j) => !j.alone).sort((a, b) => length.get(b.key)! - length.get(a.key)!);
  const running = new Set<Job>();
  let used = 0;
  await new Promise<void>((resolve) => {
    const pump = () => {
      if (stopping) return;
      let held = 0;
      const heldFor = new Set<string>();
      const hold = (j: Job, slots: number) => { if (j.group) heldFor.add(j.group); held += slots; };
      for (let i = 0; i < waiting.length; i++) {
        const j = waiting[i], slots = Math.min(j.slots, cap);
        if (j.group && (heldFor.has(j.group) || [...running].some((r) => r.group === j.group))) continue;
        const open = j.after.filter((k) => byKey.has(k) && !byKey.get(k)!.done);
        if (open.length) { if (open.every((k) => running.has(byKey.get(k)!))) hold(j, slots); continue; }
        if (hooks.skip(j)) { waiting.splice(i--, 1); continue; }
        if (used + held + slots > cap && running.size) { hold(j, slots); continue; }
        waiting.splice(i--, 1); running.add(j); used += slots; hooks.start?.(j);
        void run(j).then(() => { running.delete(j); used -= slots; hooks.end?.(j); pump(); });
      }
      if (!waiting.length && !running.size) resolve();
    };
    pump();
  });
  for (const j of jobs.filter((x) => x.alone)) {
    if (hooks.skip(j)) continue;
    hooks.start?.(j); await run(j); hooks.end?.(j);
  }
  for (let j = await hooks.again?.(jobs); j; j = await hooks.again!(jobs)) { j.alone = true; hooks.start?.(j); await run(j); hooks.end?.(j); }
  for (const s of signals) process.off(s, onSignal);
  unwatch();
}

// ---------------------------------------------------------------- a disturbed speed check (QM7)

/** A speed check that exits with DISTURBED_EXIT gave no verdict. The same code from any other gate is a failure. */
export const isDisturbed = (g: Pick<GateDef, 'speed'>, exit: number | null) => !!g.speed && exit === DISTURBED_EXIT;

/** Picks the disturbed job to run again, for `schedule`'s `again`: it reads the machine until it is quiet for one of them,
 *  or until `waitSec` have passed since the first call. Then it gives null, and what is disturbed stays so. The jobs wait
 *  together, because a load that disturbs one check can leave another alone. `busy` takes one reading and says, for each
 *  job, what disturbs it (null: nothing). */
export function whenQuiet(o: {
  disturbed(j: Job): boolean; waitSec: number; busy(jobs: Job[]): Promise<Map<string, string | null>>;
  say?(j: Job, why: string): void; now?(): number;
}): (jobs: Job[]) => Promise<Job | null> {
  const now = o.now ?? (() => performance.now());
  let until: number | null = null;
  return async (jobs) => {
    const open = jobs.filter((j) => o.disturbed(j)), quiet = new Map<string, number>(), told = new Set<string>();
    if (!open.length) return null;
    until ??= now() + o.waitSec * 1000;
    while (now() < until) {
      const why = await o.busy(open);
      for (const j of open) {
        const w = why.get(j.key) ?? null;
        quiet.set(j.key, w === null ? (quiet.get(j.key) ?? 0) + 1 : 0);
        if (w !== null && !told.has(j.key)) { told.add(j.key); o.say?.(j, w); }
        if (quiet.get(j.key)! >= REPEAT.readings) return j;
      }
    }
    return null;
  };
}

/** The repeats of a run's disturbed speed checks: `again` for `schedule`, and `earlier`, the disturbed tries of a gate before
 *  the one that ends now. Each try keeps its log: `<gate>.log`, `<gate>.try2.log`, ... `results` is the run's own map. */
export function repeats(results: Map<string, GateResult>, o: Omit<Parameters<typeof whenQuiet>[0], 'disturbed'>) {
  const tries = new Map<string, Attempt[]>();
  const pick = whenQuiet({ ...o, disturbed: (j) => results.get(j.key)?.status === 'disturbed' });
  return {
    earlier: (key: string) => tries.get(key),
    again: async (jobs: Job[]) => {
      const j = await pick(jobs);
      if (!j) return null;
      const r = results.get(j.key)!, all = [...(tries.get(j.key) ?? []), { note: r.note, wallSec: r.wallSec!, log: r.log! }];
      tries.set(j.key, all);
      j.log = path.join(path.dirname(j.log), `${j.key}.try${all.length + 1}.log`);
      return j;
    },
  };
}

// ---------------------------------------------------------------- references

export const git = (root: string, ...args: string[]) => {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};

/** The reference's cache: .gates/ref/<commit>/<id>.{json|log} and a meta file written last (its presence = complete). */
export function refPaths(root: string, commit: string, r: ReferenceDef) {
  const dir = path.join(root, '.gates', 'ref', commit);
  return { dir, tree: path.join(dir, 'tree'), result: path.join(dir, `${r.id}${r.writesOut ? '.json' : '.log'}`), log: path.join(dir, `${r.id}.log`), meta: path.join(dir, `${r.id}.meta.json`) };
}

/** A clean snapshot of `commit` to run references in (git archive: no worktree is registered), with the checkout's
 *  node_modules linked in. */
export function snapshot(root: string, commit: string): string | null {
  const dir = path.join(root, '.gates', 'ref', commit, 'tree');
  if (fs.existsSync(path.join(dir, '.gates-snapshot'))) return dir;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const r = spawnSync('sh', ['-c', `git -C "$1" archive "$2" | tar -x -C "$3"`, 'sh', root, commit, dir], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(dir, 'node_modules'));
  fs.writeFileSync(path.join(dir, '.gates-snapshot'), commit + '\n');
  return dir;
}
