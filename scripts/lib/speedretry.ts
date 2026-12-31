// A speed check that is over its budget (task QM6, D75 item 3; docs/tasks/QM6.md scope 4). One slow reading says little, and
// one good reading after it says little too. So the runner reads the check three more times, alone: this version, main's
// version, this version. `decide` holds the table of what the readings say together. A pass after a retry never says that the
// machine was the cause: nobody knows. scripts/gates.ts calls this after every other gate; a reading that other programs
// disturb is repeated as any other (QM7, scripts/lib/machineload.mjs).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { GATES, limitOf, type GateDef } from './gateprofiles';
import { fill, isDisturbed, repeats, schedule, snapshot, type Ctx, type GateResult, type Reading, type SpeedVerdict } from './gaterun';
import { checkFiles } from './reuse';
import { treeHashes } from './runcost';

type Speed = Pick<GateDef, 'id' | 'speed' | 'retry'>;

/** The numbers that a check judged, from its output; null when one is missing. */
export function numbersIn(g: Speed, out: string): Record<string, number> | null {
  const all = Object.entries(g.retry!.numbers).map(([k, src]) => { const m = [...out.matchAll(new RegExp(src, 'gm'))].at(-1); return [k, m ? Number(m[1]) : NaN] as const; });
  return all.every(([, v]) => Number.isFinite(v)) ? Object.fromEntries(all) : null;
}

/** What one reading of a check says. `none`: no reading, so an ordinary failure. The check gave no number, or it measured the
 *  wrong thing: `gpu-release` then prints its number without the `machine:` line (a wrong scene or resolution). */
export function readingOf(g: Speed, exit: number | null, out: string, of: Pick<Reading, 'version' | 'commit' | 'wallSec' | 'cpuSec' | 'log'>): Reading {
  const numbers = numbersIn(g, out), load = /^machine: (.*)$/m.exec(out), machine = load?.[1] ?? 'not read', hot = /thermal pressure (\d+)/.exec(machine);
  const result = isDisturbed(g, exit) ? 'disturbed' : numbers && exit === 0 ? 'within' : numbers && load && new RegExp(g.retry!.over, 'm').test(out) ? 'over' : 'none';
  return { ...of, result, numbers: numbers ?? {}, machine, thermalPressure: hot ? Number(hot[1]) : null };
}

/** The table: the two later readings of this version, main's reading (or why there is none to compare), and the margin. */
export function decide(later: [Reading, Reading], main: Reading | string, margin: Record<string, number>): { verdict: SpeedVerdict; why: string } {
  const [a, b] = later, both = (r: Reading['result']) => a.result === r && b.result === r;
  const inconclusive = (why: string) => ({ verdict: 'inconclusive' as const, why: `inconclusive: ${why}` });
  if (typeof main === 'string') return inconclusive(`no reading of main to compare with (${main})`);
  if (main.result !== 'within') return inconclusive(`main's own reading is ${main.result === 'over' ? 'over the budget too' : main.result === 'disturbed' ? 'disturbed' : 'missing'}`);
  if (both('over')) return { verdict: 'confirmed regression', why: 'confirmed regression: this version is over the budget again, twice, and main is within it' };
  if (!both('within')) return inconclusive(`the later readings of this version are ${a.result} and ${b.result}`);
  const slow = Object.keys(margin).filter((k) => later.some((r) => r.numbers[k] > main.numbers[k] + margin[k]));
  if (slow.length) return inconclusive(`within the budget, but slower than main by more than ${slow.map((k) => `${margin[k]} ms (${k})`).join(', ')}`);
  return { verdict: 'pass after a retry', why: 'pass after a retry: the first reading was over the budget, cause not established' };
}

/** One reading as a line of the table. */
export const readingLine = (r: Reading) => `${r.version === 'main' ? `main (${r.commit})` : 'this version'}: ${Object.entries(r.numbers).map(([k, v]) => `${k} ${v.toFixed(2)} ms`).join(', ') || 'no number'}, ${r.result}; ${r.machine}`;

/** A version of the check that can run: its command and where. */
export interface Version { argv: string[]; cwd: string; commit: string }

/** Main's version of a check: a clean snapshot of the base commit, with its own build when the check opens the page. Or why its
 *  reading would not compare: the branch changes the check, its command or the packages, or there is no other version. */
export async function mainVersion(root: string, base: string | null, g: GateDef, ctx: Ctx, dirty: boolean): Promise<Version | string> {
  if (!base) return 'no merge base with main';
  const here = treeHashes(root).treeNoDocs, there = treeHashes(root, base).treeNoDocs;
  if (!there) return 'main\'s tree could not be read';
  if (!dirty && here === there) return 'this version has the same code as main';
  const tree = snapshot(root, base);
  if (!tree) return `no snapshot of ${base}`;
  const same = (f: string) => { try { return fs.readFileSync(path.join(root, f)).equals(fs.readFileSync(path.join(tree, f))); } catch { return false; } };
  const changed = [...await checkFiles(root, g), 'package-lock.json'].find((f) => !same(f));
  if (changed) return `the branch changes ${changed === 'package-lock.json' ? 'the packages' : `the check itself: ${changed}`}`;
  const theirs = (await import(pathToFileURL(path.join(tree, 'scripts/lib/gateprofiles.ts')).href) as { GATES: typeof GATES }).GATES[g.id];
  if (JSON.stringify(theirs?.run) !== JSON.stringify(g.run)) return 'the branch changes the check\'s command';
  const build = path.join(path.dirname(tree), 'build');
  if (g.needs?.includes('build') && !fs.existsSync(path.join(build, 'done'))) {
    if (!buildInto(tree, build)) return 'main\'s version did not build';
    fs.writeFileSync(path.join(build, 'done'), '');
  }
  return { argv: fill(g.run, { ...ctx, root: tree, build }), cwd: tree, commit: base };
}

/** The production build of the checkout or snapshot at `cwd`, written into `out`. */
export const buildInto = (cwd: string, out: string) => spawnSync(process.execPath, ['scripts/build.mjs', '--out', out], { cwd, stdio: 'ignore' }).status === 0;

/** Read a check three more times, one at a time: this version, main's, this version. `before` holds the readings so far.
 *  Returns every reading, the last one's exit code and output, and what they say. */
export async function readAgain(o: {
  g: Speed & Pick<GateDef, 'est' | 'limit'>; before: Reading[]; mine: Version; main: Version | string; logs: string; cap: number;
  rel(log: string): string; results: Map<string, GateResult>; repeat: ReturnType<typeof repeats>; say?(line: string): void;
}): Promise<{ readings: Reading[]; verdict: SpeedVerdict; why: string; out: string }> {
  const readings = [...o.before];
  let out = '';
  const take = async (version: Reading['version'], v: Version): Promise<Reading> => {
    const key = `${o.g.id}.read${readings.length + 1}${version === 'main' ? '-main' : ''}`;
    await schedule([{ key, argv: v.argv, cwd: v.cwd, log: path.join(o.logs, `${key}.log`), slots: 1, alone: true, est: o.g.est ?? 60, after: [], limitSec: limitOf(o.g) }], o.cap, {
      skip: () => false, again: o.repeat.again,
      start: (j) => o.say?.(`reading       ${o.g.id}, ${version === 'main' ? `main's version (${v.commit})` : 'this version'}${o.repeat.earlier(j.key) ? ', again' : ''}`),
      end: (j) => {
        const d = j.done!; out = fs.readFileSync(j.log, 'utf8');
        const r = readingOf(o.g, d.overLimit ? null : d.exit, out, { version, commit: v.commit, wallSec: Math.round(d.wallSec * 10) / 10, cpuSec: d.cpuSec, log: o.rel(j.log) });
        readings.push(r);
        // `repeat` reads this map to see which reading was disturbed; the key is no gate's, so no summary holds it
        o.results.set(j.key, { id: j.key, status: r.result === 'disturbed' ? 'disturbed' : r.result === 'within' ? 'pass' : 'fail', what: '', cmd: '', script: null, exit: d.exit, wallSec: r.wallSec, note: readingLine(r), log: r.log });
        o.say?.(`              ${readingLine(r)}`);
      },
    });
    return readings.at(-1)!;
  };
  const a = await take('this', o.mine), m = typeof o.main === 'string' ? o.main : await take('main', o.main), b = await take('this', o.mine);
  return { readings, out, ...decide([a, b], m, o.g.retry!.margin) };
}
