// When a recorded gate result stands for another run (task QM6, D75; docs/PROCESS.md "Gates"). The rule is here once:
// scripts/gates.ts asks it before it runs a profile, and scripts/prereview.ts asks it again about the branch head, with
// inputs that it works out itself. It reads summaries and logs of this checkout's .gates/ and changes nothing.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';
import { GATES, PAGE_FILES, type GateDef, type ProfileName } from './gateprofiles';
import { checkSummary, git, judge, planProfile, summarize, type GateResult, type Summary } from './gaterun';
import { recordText, type RunInputs, type RunLine } from './runcost';

/** What a run asks for: its gates, its inputs, and whether both plays must be complete. */
export interface Ask { ids: string[]; inputs: RunInputs; bothPlays: boolean }

/** The first input that differs between a recorded run and this one, or that nobody knows. */
export function inputsDiffer(then: RunInputs, now: RunInputs): string | null {
  if (now.env.length) return `${now.env.join(', ')} is set, which changes a gate`;
  if (then.env.length) return `it ran with ${then.env.join(', ')} set`;
  if (!now.treeNoDocs || !now.packages) return `this checkout's ${now.treeNoDocs ? 'list of installed packages' : 'tree'} could not be read`;
  if (then.treeNoDocs !== now.treeNoDocs) return 'the files outside docs/ differ';
  if (then.node !== now.node) return `Node was ${then.node}, now ${now.node}`;
  if (then.platform !== now.platform) return `the platform was ${then.platform}, now ${now.platform}`;
  if (then.packages !== now.packages) return 'the installed packages differ';
  for (const k of ['node', 'python'] as const) if (then.playwright[k] !== now.playwright[k]) return `the Playwright of ${k === 'node' ? 'Node' : 'Python'} was ${then.playwright[k]}, now ${now.playwright[k]}`;
  return null;
}

/** Does a gate's log support its status? The gate's own judge reads it again. Returns what is wrong, or null. */
export function evidence(root: string, g: GateResult): string | null {
  const def = GATES[g.id];
  if (!def) return `${g.id}: no such gate`;
  if (g.status !== 'pass') return `${g.id}: ${g.status}`;
  const log = g.log && path.join(root, g.log);
  if (!log || !fs.existsSync(log)) return `${g.id}: its log is gone`;
  const out = fs.readFileSync(log, 'utf8'), v = judge(def, g.exit, out, root);
  if (!v.ok) return `${g.id}: its log does not support a pass (${recordText(v.note, root) || `exit ${g.exit}`})`;
  if (!g.note.includes(recordText(v.note || `exit ${g.exit}`, root))) return `${g.id}: its log says "${recordText(v.note, root)}", the summary says "${g.note}"`;
  if (def.short && !new RegExp(`^form: ${g.form}$`, 'm').test(out)) return `${g.id}: its log does not say that the ${g.form} form ran`;
  return null;
}

/** Why a recorded run does not stand for this one, or null when it does. `at` counts the conditions it met, and `failed`
 *  says that a gate failed on the very same inputs. */
export function whyNot(root: string, s: Summary, ask: Ask): { why: string; at: number; failed?: boolean } | null {
  const c = s.context, by = new Map(s.gates.map((g) => [g.id, g]));
  if (s.reused) return { at: 0, why: 'it is itself a reused result' };
  if (!c?.inputs || !c.end) return { at: 1, why: 'it does not hold its inputs (an older runner wrote it)' };
  if (s.dirty || c.end.dirty) return { at: 2, why: `the checkout had uncommitted changes at its ${s.dirty ? 'start' : 'end'}` };
  if (c.end.commit !== s.commit) return { at: 2, why: `the commit changed during the run (${s.commit}, then ${c.end.commit})` };
  const differ = inputsDiffer(c.inputs, ask.inputs);
  if (differ) return { at: 3, why: differ };
  const bad = ask.ids.filter((id) => by.get(id)?.status === 'fail');
  if (bad.length) return { at: 6, failed: true, why: `failed there: ${bad.map((id) => (by.get(id)!.verdict ? `${id} (${by.get(id)!.verdict})` : id)).join(', ')}` };
  const missing = ask.ids.filter((id) => !by.has(id));
  if (missing.length) return { at: 4, why: `it did not hold ${missing.join(', ')}` };
  for (const id of ask.ids) {
    const g = by.get(id)!, def = GATES[id];
    if (def?.notBuilt && g.status === 'not built yet') continue;
    if (def?.short && ask.bothPlays && g.form !== 'complete') return { at: 5, why: `${id} ran in its short form, and this run needs the complete one` };
    const e = evidence(root, g);
    if (e) return { at: 6, why: e };
  }
  return null;
}

/** The recorded summaries of a checkout, newest first; `file` is relative to it. */
export function recorded(root: string): { file: string; s: Summary }[] {
  const dir = path.join(root, '.gates');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => {
    try { const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as Summary; return checkSummary(s).length ? [] : [{ file: path.join('.gates', f), s }]; } catch { return []; }
  }).sort((a, b) => (a.s.startedAt < b.s.startedAt ? 1 : -1));
}

/** The recorded run that stands for this one, or why none does. The newest one that fits is taken, or `prefer` when it fits
 *  too. A failure on the same inputs ends the search: an older pass does not hide it. */
export function findReuse(root: string, ask: Ask, prefer?: string): { file: string; s: Summary } | { why: string } {
  let best = { at: -1, why: 'no run is recorded in this checkout' }, found: { file: string; s: Summary } | null = null;
  for (const r of recorded(root)) {
    const no = whyNot(root, r.s, ask);
    if (!no) { if (!found || r.file === prefer) found = r; continue; }
    if (no.failed && !found) return { why: `the run of ${r.s.commit} (${r.s.profile}) had the same inputs: ${no.why}` };
    if (no.at > best.at) best = { at: no.at, why: `the closest recorded run, ${r.s.commit} (${r.s.profile}): ${no.why}` };
  }
  return found ?? { why: best.why };
}

/** A failure or a verdict in the run log. `passed`: that gate passed on the same inputs at the same time or later. */
export interface Earlier { id: string; status: string; passed: boolean; line: RunLine }

/** What the run log says about these gates on the very same inputs (`key`, inputsKey), in any checkout. `open`: the newest verdict of a
 *  speed check that was read again, when it is a confirmed regression or inconclusive. Only other files or an `--again` that ends as
 *  a pass clears it; a later plain pass does not. `seen`: the newest failure or verdict of each other gate that has one. */
export function earlierResults(log: RunLine[], key: string, ids: string[]): Record<'open' | 'seen', Earlier[]> {
  const lines = log.filter((l) => l.inputs === key && !l.dirty && !l.reused), open: Earlier[] = [], seen: Earlier[] = [];
  for (const id of ids) {
    const all = lines.filter((l) => l.gates[id]), verdict = all.filter((l) => l.gates[id].verdict).at(-1), last = all.filter((l) => l.gates[id].verdict || l.gates[id].status === 'fail').at(-1);
    const at = (line: RunLine): Earlier => ({ id, status: line.gates[id].verdict ?? 'fail', passed: all.slice(all.indexOf(line)).some((l) => l.gates[id].status === 'pass'), line });
    if (verdict && verdict.gates[id].status === 'fail') open.push(at(verdict)); else if (last) seen.push(at(last));
  }
  return { open, seen };
}

/** The summary of a run that reuses `from`: the profile's own gates, with the fresh run's results and logs. */
export function reusedSummary(from: { file: string; s: Summary }, profile: ProfileName, head: { commit: string; base: string | null; startedAt: string; tree: string | null; wallSec: number }): Summary {
  const s = from.s, ids = planProfile(profile).map((g) => g.id);
  return summarize({
    profile, commit: head.commit, dirty: false, base: head.base, startedAt: head.startedAt, wallSec: head.wallSec, jobs: s.jobs,
    context: { ...s.context!, tree: head.tree, end: { commit: head.commit, dirty: false } },
    reused: { commit: s.commit, profile: s.profile, startedAt: s.startedAt, file: from.file },
  }, ids.map((id) => s.gates.find((g) => g.id === id)!));
}

// ---------------------------------------------------------------- which plays are complete

const listed = (list: string[], f: string) => list.some((p) => (p.endsWith('/') ? f.startsWith(p) : p === f));

/** The paths that this checkout changed since it left main, uncommitted ones too; null when nobody can tell. */
export function branchChanges(root: string, main = 'main'): { base: string; files: string[] } | null {
  const base = git(root, 'merge-base', 'HEAD', main);
  if (!base) return null;
  const lines = (...a: string[]) => { const r = spawnSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 }); return r.status === 0 ? r.stdout.split('\0').filter(Boolean) : null; };
  const tracked = lines('diff', '--name-only', '--no-renames', '-z', base), extra = lines('ls-files', '--others', '--exclude-standard', '-z');
  return tracked && extra ? { base, files: [...tracked, ...extra] } : null;
}

/** Must both plays of the merge check be complete, and why (D75 item 5)? */
export function bothPlays(changes: { files: string[] } | null, asked = false): { need: boolean; why: string } {
  if (asked) return { need: true, why: '--both-plays' };
  if (!changes) return { need: true, why: 'the runner cannot tell what the branch changed' };
  if (!changes.files.length) return { need: true, why: 'the branch changed nothing since main, so nobody can tell what is new' };
  const hit = changes.files.filter((f) => listed(PAGE_FILES, f));
  return hit.length ? { need: true, why: `the branch changes how the page is built, loaded or checked: ${hit.slice(0, 3).join(', ')}${hit.length > 3 ? ', ...' : ''}` } : { need: false, why: 'no file that decides how the page loads changed' };
}

// ---------------------------------------------------------------- the files of a gate

/** Every file of the repository that these scripts import, themselves included, relative to `root` (esbuild's own list). */
export async function importsOf(root: string, entries: string[]): Promise<string[]> {
  const r = await esbuild.build({ entryPoints: entries, absWorkingDir: root, bundle: true, write: false, metafile: true, platform: 'node', format: 'esm', packages: 'external', outdir: 'out', logLevel: 'silent', loader: { '.mp3': 'empty', '.wasm': 'empty', '.css': 'empty' } });
  return Object.keys(r.metafile.inputs).filter((f) => !f.includes('node_modules/')).sort();
}

/** The files that make up a check, not what it measures: its script and what that imports outside src/. */
export const checkFiles = async (root: string, g: Pick<GateDef, 'script'>) => (await importsOf(root, [g.script!])).filter((f) => !f.startsWith('src/'));
