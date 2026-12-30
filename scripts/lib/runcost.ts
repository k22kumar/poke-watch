// What a gate run costs and what it ran on (task QM2, D63; docs/LOAD_AUDIT.md finding 10): the CPU time and peak memory
// of a gate and every process it starts, the tree hashes, the installed versions, the energy mode and the thermal
// pressure, and the run log that outlives a worktree. scripts/lib/gaterun.ts runs the gates; scripts/gates.ts writes the
// summary. Nothing here decides a verdict: a reading the platform cannot give is null.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RUN_LOG } from './loadstats.mjs';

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

export type EnergyMode = 'automatic' | 'low' | 'high';
/** `thermalPressure`: 0 is nominal, any other value means that macOS reports thermal pressure. */
export interface MachineState { energyMode: EnergyMode | null; thermalPressure: number | null }
export interface RunContext {
  /** the commit's tree, and the same tree without docs/ (docs/OWNER_PATHS stays: the guard and its tests read it) */
  tree: string | null; treeNoDocs: string | null;
  node: string;
  /** the installed version of each direct dependency (null: not installed) */
  packages: Record<string, string | null>;
  playwright: { node: string | null; python: string | null };
  machine: { start: MachineState; end: MachineState };
}

/** `pmset -g` prints the settings in use on the present power source. */
export function parseEnergyMode(text: string): EnergyMode | null {
  const m = /^\s*powermode\s+(\d)\s*$/m.exec(text);
  return m ? (['automatic', 'low', 'high'] as const)[Number(m[1])] ?? null : null;
}
export function parsePressure(text: string): number | null {
  const m = /thermalpressurelevel\s+(\d+)/.exec(text);
  return m ? Number(m[1]) : null;
}
const read = (cmd: string, ...args: string[]) => { const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000 }); return r.status === 0 ? r.stdout : ''; };
export function machineState(): MachineState {
  if (process.platform !== 'darwin') return { energyMode: null, thermalPressure: null };
  return { energyMode: parseEnergyMode(read('pmset', '-g')), thermalPressure: parsePressure(read('notifyutil', '-g', 'com.apple.system.thermalpressurelevel')) };
}

/** HEAD's tree hash, and the hash of that tree without docs/ but with docs/OWNER_PATHS. The second is a real git tree,
 *  written with a temporary index, so the checkout's own index and files are untouched. */
export function treeHashes(root: string): { tree: string | null; treeNoDocs: string | null } {
  const index = path.join(os.tmpdir(), `gates-tree-${process.pid}-${Date.now()}.index`);
  const git = (args: string[], input?: string) => {
    const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', input, maxBuffer: 64 << 20, env: { ...process.env, GIT_INDEX_FILE: index } });
    return r.status === 0 ? r.stdout : null;
  };
  try {
    const tree = git(['rev-parse', '--verify', '-q', 'HEAD^{tree}'])?.trim() || null;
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
  gates: Record<string, { status: string; wallSec: number | null; cpuSec: number | null }>;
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
  const past = log.map((r) => r.gates?.test).filter((g) => g?.status === 'pass' && typeof g.cpuSec === 'number').slice(-CPU_NOTE.runs).map((g) => g.cpuSec as number).sort((a, b) => a - b);
  if (past.length < CPU_NOTE.least) return null;
  const mid = past.length >> 1, median = past.length % 2 ? past[mid] : (past[mid - 1] + past[mid]) / 2;
  if (cpuSec <= median * (1 + CPU_NOTE.rise)) return null;
  return `the test gate took ${cpuSec.toFixed(0)} CPU-seconds, ${Math.round(100 * (cpuSec / median - 1))} % over the median ${median.toFixed(0)} of the last ${past.length} recorded runs`;
}
