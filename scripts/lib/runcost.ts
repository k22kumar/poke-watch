// What a gate run costs and what it ran on (task QM2, D63; docs/LOAD_AUDIT.md finding 10): the CPU time and peak memory
// of a gate and every process it starts, the tree hashes, the installed versions, the energy mode and the thermal
// pressure, and the run log that outlives a worktree. scripts/lib/gaterun.ts runs the gates; scripts/gates.ts writes the
// summary. Nothing here decides a verdict: a reading the platform cannot give is null.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RUN_LOG } from './loadstats.mjs';
import type { MachineState } from './machineload.mjs';

// ---------------------------------------------------------------- the CPU reading

/** What a command and the processes it started cost. `peakMemMB` is the largest single process, not their sum. */
export interface Cost { cpuSec: number | null; peakMemMB: number | null }
export const NO_COST: Cost = { cpuSec: null, peakMemMB: null };

const TIME = '/usr/bin/time';
/** macOS only: its `time -l` prints the peak memory in bytes, and `-o` keeps the reading out of the command's output. */
export const canMeasure = () => process.platform === 'darwin' && fs.existsSync(TIME);

/** The command under `time`, which writes its reading to `file`. `time` says "command terminated abnormally" on its own
 *  stderr when a signal ends the command. That line must not enter the gate's log, so the command gets its stderr from
 *  file descriptor 3, and the caller sends the stderr of `time` nowhere. `time` ends with the command's exit code or
 *  signal. */
export const timed = (argv: string[], file: string) => [TIME, '-l', '-o', file, '/bin/sh', '-c', 'exec "$@" 2>&3 3>&-', 'sh', ...argv];

/** Read what `time -l` wrote. */
export function parseTime(text: string): Cost {
  const cpu = /([\d.]+) user\s+([\d.]+) sys/.exec(text), mem = /(\d+)\s+maximum resident set size/.exec(text);
  return {
    cpuSec: cpu ? Math.round((Number(cpu[1]) + Number(cpu[2])) * 100) / 100 : null,
    peakMemMB: mem ? Math.round(Number(mem[1]) / 1048576) : null,
  };
}

/** Read and remove the reading of one command; no reading is null, never an error. */
export function takeCost(file: string): Cost {
  try { const text = fs.readFileSync(file, 'utf8'); fs.rmSync(file, { force: true }); return parseTime(text); } catch { return NO_COST; }
}

// ---------------------------------------------------------------- what the run ran on

export { machineState, parseEnergyMode, parsePressure, type EnergyMode, type MachineState } from './machineload.mjs'; // QM7: the speed checks read them too
export interface RunContext {
  /** the commit's tree, and the same tree without docs/ (docs/OWNER_PATHS stays: the guard and its tests read it) */
  tree: string | null; treeNoDocs: string | null;
  node: string;
  /** the installed version of each direct dependency (null: not installed) */
  packages: Record<string, string | null>;
  playwright: { node: string | null; python: string | null };
  machine: { start: MachineState; end: MachineState };
  /** QM6: what decides a gate's result (`runInputs`), and the checkout at the end of the run; absent in an older summary */
  inputs?: RunInputs;
  end?: { commit: string; dirty: boolean };
}
/** Everything that can change a gate's result (task QM6, D75). A recorded result stands for another run only when all of
 *  these are the same (scripts/lib/reuse.ts). */
export interface RunInputs {
  treeNoDocs: string | null; node: string; platform: string;
  /** the hash of npm's own list of what is installed (null: no list). Playwright is not in it: `--no-save` */
  packages: string | null;
  playwright: { node: string | null; python: string | null };
  /** the names of the environment variables that are set and change a gate */
  env: string[];
}

/** The environment variables that change what a gate does or how its programs run. tests/reuse.test.ts finds every variable
 *  that the code reads, and wants it here or in its own list of harmless ones. */
export const GATE_ENV = /^(?:PERF_RULES|MESHWALK_\w+|STUCK_\w+|CARDCLIP_\w+|NODE_OPTIONS|NODE_ENV|TSX_\w+|ESBUILD_\w+|PLAYWRIGHT_\w+|PYTHON(?:PATH|HOME))$/;
export const gateEnv = (env: NodeJS.ProcessEnv = process.env) => Object.keys(env).filter((k) => GATE_ENV.test(k)).sort();

export function runInputs(root: string, python: string, treeNoDocs: string | null, env: NodeJS.ProcessEnv = process.env): RunInputs {
  let packages: string | null = null;
  try { packages = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'node_modules', '.package-lock.json'))).digest('hex').slice(0, 16); } catch { /* no list */ }
  return {
    treeNoDocs, node: process.version, platform: `${process.platform} ${process.arch} ${os.release()}`, packages,
    playwright: { node: versionOf(root, 'playwright'), python: pythonPlaywright(python) }, env: gateEnv(env),
  };
}
/** One name for a set of inputs, for the run log. */
export const inputsKey = (i: RunInputs) => crypto.createHash('sha256').update(JSON.stringify([i.treeNoDocs, i.node, i.platform, i.packages, i.playwright.node, i.playwright.python, i.env])).digest('hex').slice(0, 16);

/** A commit's tree hash (HEAD's by default), and the hash of that tree without docs/ but with docs/OWNER_PATHS. The second is a real git tree,
 *  written with a temporary index, so the checkout's own index and files are untouched. */
export function treeHashes(root: string, commit = 'HEAD'): { tree: string | null; treeNoDocs: string | null } {
  const index = path.join(os.tmpdir(), `gates-tree-${process.pid}-${Date.now()}.index`);
  const git = (args: string[], input?: string) => {
    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', input, maxBuffer: 64 << 20, env: { ...process.env, GIT_INDEX_FILE: index } });
    return r.status === 0 ? r.stdout : null;
  };
  try {
    const tree = git(['rev-parse', '--verify', '-q', `${commit}^{tree}`])?.trim() || null;
    const list = tree && git(['ls-tree', '-r', '-z', '--full-tree', tree]);
    if (!list) return { tree, treeNoDocs: null };
    const kept = list.split('\0').filter((l) => { const p = l.slice(l.indexOf('\t') + 1); return l && (!p.startsWith('docs/') || p === 'docs/OWNER_PATHS'); });
    const ok = git(['update-index', '-z', '--index-info'], kept.map((l) => l + '\0').join('')) !== null;
    return { tree, treeNoDocs: ok ? git(['write-tree'])?.trim() || null : null };
  } finally { for (const f of [index, `${index}.lock`]) fs.rmSync(f, { force: true }); }
}

const versionOf = (root: string, pkg: string): string | null => {
  try { return (JSON.parse(fs.readFileSync(path.join(root, 'node_modules', pkg, 'package.json'), 'utf8')) as { version?: string }).version ?? null; } catch { return null; }
};
/** The Playwright package beside a venv's Python, read from its folder name. */
function pythonPlaywright(python: string): string | null {
  try {
    const lib = path.join(path.dirname(path.dirname(python)), 'lib');
    for (const d of fs.readdirSync(lib)) for (const f of fs.readdirSync(path.join(lib, d, 'site-packages'))) {
      const m = /^playwright-(.+)\.dist-info$/.exec(f);
      if (m) return m[1];
    }
  } catch { /* no venv there */ }
  return null;
}
export function installed(root: string, python: string): Pick<RunContext, 'node' | 'packages' | 'playwright'> {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { dependencies?: object; devDependencies?: object };
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).sort();
  return {
    node: process.version, packages: Object.fromEntries(names.map((n) => [n, versionOf(root, n)])),
    playwright: { node: versionOf(root, 'playwright'), python: pythonPlaywright(python) },
  };
}

// ---------------------------------------------------------------- paths (D63: no absolute path in a record)

/** A path as a record holds it: relative to the repository, or to the folder that holds it (a sibling checkout's
 *  .venv). A path anywhere else keeps its last part only, because its folders can name the account; a home folder itself
 *  keeps nothing. */
export function recordPath(p: string, root: string): string {
  const abs = path.resolve(root, p), rel = path.relative(root, abs);
  if (!rel) return '.';
  const up = rel.split(path.sep).filter((s) => s === '..').length;
  if (up <= 1 && !path.isAbsolute(rel) && rel !== '..') return rel;
  return /^\/(?:Users|home)(?:\/[^/]+)?$/.test(abs) ? '(outside)' : `(outside)/${path.basename(abs)}`;
}
/** The same for the paths inside a line of text (a gate's note). */
export const recordText = (text: string, root: string) =>
  text.replaceAll('file:///', '/').replaceAll(root + path.sep, '').replace(/(?<![\w./)-])\/(?:Users|home|root|private|tmp|var|opt|usr|Volumes|Library|Applications)\/[^\s'"`,;()]*[^\s'"`,;:.()]/g, (p) => recordPath(p, root));

// ---------------------------------------------------------------- the run log

export interface RunLine {
  at: string; checkout: string; commit: string; dirty: boolean; tree: string | null; treeNoDocs: string | null;
  profile: string; jobs: number; ok: boolean; wallSec: number;
  /** QM6: the inputs' name (inputsKey), and the commit whose fresh run this one reused */
  inputs?: string; reused?: string;
  /** `form`: short or complete, for a gate that has both; `readings`: every reading of a speed check that was read again,
   *  and `repeated`: how often `--again` has done so for these inputs (QM6) */
  gates: Record<string, { status: string; wallSec: number | null; cpuSec: number | null; form?: string; verdict?: string; repeated?: number; readings?: { version: string; result: string; numbers: Record<string, number> }[] }>;
}

/** The log in the git folder that every worktree shares, so it outlives the worktree. Null outside a checkout. */
export function runLogPath(root: string): string | null {
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? path.join(r.stdout.trim(), RUN_LOG) : null;
}

/** How many recorded runs the `test` gate's CPU time is compared with, the fewest that make a comparison, and the rise
 *  that earns a note. */
export const CPU_NOTE = { runs: 10, least: 3, rise: 0.2 };

/** A line when the `test` gate's CPU time passes the median of the last recorded passes by 20 %, else null. A note: it
 *  never changes a verdict. */
export function cpuNote(cpuSec: number | null | undefined, log: RunLine[]): string | null {
  if (cpuSec == null) return null;
  const past = log.filter((r) => !r.reused).map((r) => r.gates?.test).filter((g) => g?.status === 'pass' && typeof g.cpuSec === 'number').slice(-CPU_NOTE.runs).map((g) => g.cpuSec as number).sort((a, b) => a - b);
  if (past.length < CPU_NOTE.least) return null;
  const mid = past.length >> 1, median = past.length % 2 ? past[mid] : (past[mid - 1] + past[mid]) / 2;
  if (cpuSec <= median * (1 + CPU_NOTE.rise)) return null;
  return `the test gate took ${cpuSec.toFixed(0)} CPU-seconds, ${Math.round(100 * (cpuSec / median - 1))} % over the median ${median.toFixed(0)} of the last ${past.length} recorded runs`;
}
