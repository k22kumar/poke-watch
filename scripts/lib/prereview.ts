// The pre-review check's logic (task LE, D56; docs/PROCESS.md "Review"): the checks of a task review that a script can
// make, as functions over text that scripts/prereview.ts reads from git and the files. Nothing here runs a command, and
// only claimedPaths reads a file (docs/OWNER_PATHS, through the hook's own helpers), so tests/prereview.test.ts covers
// every rule.
//
// Why: the audit of 2026-12-17 (docs/LOOP_AUDIT.md) found that a review passed first time for 6 of 45 tasks, and that
// reviewers reran the 21-minute `full` profile 23 times because a gate that is not built yet left the recorded result
// `complete: false`. A script finds these before a review round is spent on them.
//
// The checks fail closed: where the brief's words could be read two ways, the check fails and a person decides.
import { RUNNER_FILES } from './gateprofiles';
import type { Summary } from './gaterun';

/** one line of the check's output: `fail` stops the review; `note` is for the reviewer to read */
export interface Finding { level: 'ok' | 'note' | 'fail'; check: string; text: string }

/** The rule for reusing a recorded gate result (docs/PROCESS.md "Gates"; LE scope 2): the summary is for the branch
 *  head and the profile asked for, the checkout was clean, it ran gates, no gate failed or was skipped, and every gate
 *  that is "not built yet" is one the brief allows. `complete` keeps its meaning (every gate passed); it no longer
 *  decides the reuse by itself. */
export function reuseOf(s: Pick<Summary, 'commit' | 'dirty' | 'ok' | 'counts' | 'gates' | 'profile'>, head: string, allowed: string[], profile?: string): { reusable: boolean; why: string } {
  if (s.commit.length < 7 || head.length < 7 || !(head.startsWith(s.commit) || s.commit.startsWith(head))) return { reusable: false, why: `the result is for "${s.commit}", the head is ${head}` };
  if (profile !== undefined && s.profile !== profile) return { reusable: false, why: `the result is for the profile ${s.profile}, the brief names ${profile}` };
  if (!s.gates.length) return { reusable: false, why: 'the result holds no gate' };
  if (s.dirty) return { reusable: false, why: 'the result was taken on a checkout with uncommitted changes' };
  if (s.counts.fail) return { reusable: false, why: `${s.counts.fail} gate(s) failed` };
  const disturbed = s.gates.filter((g) => g.status === 'disturbed').map((g) => g.id);
  if (disturbed.length) return { reusable: false, why: `disturbed: ${disturbed.join(', ')} (other programs were busy, so there is no verdict: run the profile again later, or with a longer --wait)` };
  if (!s.ok) return { reusable: false, why: 'the result is not ok' };
  const skipped = s.gates.filter((g) => g.status === 'skipped').map((g) => g.id);
  if (skipped.length) return { reusable: false, why: `skipped: ${skipped.join(', ')} (a skipped gate is never allowed: it has to run)` };
  const missing = s.gates.filter((g) => g.status === 'not built yet').map((g) => g.id);
  const refused = missing.filter((id) => !allowed.includes(id));
  if (refused.length) return { reusable: false, why: `not built yet and not allowed by the brief: ${refused.join(', ')}` };
  return { reusable: true, why: missing.length ? `every gate passed except ${missing.join(', ')} (not built yet, allowed by the brief)` : 'every gate passed' };
}

/** The gates a brief allows to be "not built yet": a gate id counts when a line of the brief names it beside "not built
 *  yet" (`allows holdplay to be "not built yet"`). A gate named anywhere else in the brief is not allowed by that. */
export function allowedNotBuilt(brief: string, gateIds: string[]): string[] {
  const lines = brief.split('\n');
  const near = lines.map((l, i) => [lines[i - 1] ?? '', l, lines[i + 1] ?? ''].join(' '));
  return gateIds.filter((id) => {
    const word = new RegExp(`(^|[^\\w-])${id.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}([^\\w-]|$)`);
    return lines.some((l, i) => word.test(l) && /not built yet/i.test(near[i]));
  });
}

/** the part names of a brief in the numbered form of docs/tasks/README.md (`10. **Gate profile**: …`) */
const PART_NAMES = 'Type|Written|Assumes|Goal|Scope|Out of scope|Records to read|Open questions|Gate profile|Stop conditions|F-number note';
const PART_START = new RegExp(`^(?:##\\s+(.+?)\\s*$|\\s*\\d+\\.\\s*\\*\\*(${PART_NAMES})\\*\\*)`, 'i');

/** A brief's parts: each `## ` heading, or a numbered part name of docs/tasks/README.md, opens one; deeper headings and
 *  the numbered items of a Scope stay inside their part. Text before the first part has the title ''. */
export function briefParts(brief: string): { title: string; text: string }[] {
  const parts: { title: string; text: string }[] = [{ title: '', text: '' }];
  for (const line of brief.split('\n')) {
    const m = line.match(PART_START);
    if (m) parts.push({ title: (m[1] ?? m[2]).toLowerCase(), text: '' });
    parts[parts.length - 1].text += `${line}\n`;
  }
  return parts;
}

/** The gate profile a brief names: the first profile name inside backticks in its "Gate profile" part, and the other
 *  profile names of that part (a brief may ask for a second run: the reviewer reads what each is for). A profile name
 *  anywhere else in the brief is not read. */
export function profilesNamed(brief: string, profiles: string[]): string[] {
  const part = briefParts(brief).find((p) => p.title.startsWith('gate profile'));
  if (!part) return [];
  const seen: string[] = [];
  for (const m of part.text.matchAll(/`([\w-]+)`/g)) if (profiles.includes(m[1]) && !seen.includes(m[1])) seen.push(m[1]);
  return seen;
}
export const profileOf = (brief: string, profiles: string[]): string | null => profilesNamed(brief, profiles)[0] ?? null;

/** A brief asks for both complete plays when its "Gate profile" part names `--both-plays` (QM6). */
export const bothPlaysAsked = (brief: string) => briefParts(brief).some((p) => p.title.startsWith('gate profile') && p.text.includes('--both-plays'));

/** A branch that changes the runner, the reuse rule or a gate's own check: a note, because its reviewer runs `base` fresh
 *  (docs/PROCESS.md "Gates"; QM6). `own`: the files that make up each gate's check. */
export function runnerFindings(changed: string[], own: Map<string, string[]>): Finding[] {
  const hit = [...new Set([...changed.filter((f) => RUNNER_FILES.includes(f)), ...[...own.values()].flat().filter((f) => changed.includes(f)), ...changed.filter((f) => f.startsWith('tests/browser/'))])].sort();
  return hit.length ? [{ level: 'note', check: 'runner', text: `the branch changes the runner, the reuse rule or a gate: the reviewer runs npx tsx scripts/gates.ts --profile base --fresh (${hit.join(', ')})` }] : [];
}

/** The task's row in the ROADMAP's task tables and whether its status is an end state (docs/PROCESS.md "Row states":
 *  done, or ready to play for an experiment). */
export function rowState(roadmap: string, id: string): { found: boolean; status: string; end: boolean } {
  const esc = id.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
  const row = roadmap.split('\n').find((l) => new RegExp(`^\\|\\s*${esc}\\s*\\|`).test(l));
  if (!row) return { found: false, status: '', end: false };
  const status = (row.split('|')[3] ?? '').trim();
  return { found: true, status, end: /^\**(done|ready to play)\b/i.test(status) };
}

/** F-numbers that a diff of docs/ROADMAP.md defines: an added line that opens a row with `**F<n>` (the log's form). */
export function newFNumbers(addedLines: string[]): number[] {
  const out = new Set<number>();
  for (const l of addedLines) for (const m of l.matchAll(/^\s*[-*]?\s*\*\*F(\d+)\b/g)) out.add(Number(m[1]));
  return [...out].sort((a, b) => a - b);
}

/** The F-numbers a branch adds: rows its added lines open, less the rows its removed lines open. A changed row (an
 *  F-row the task closes: its opening line is a removed and an added line) is not new; a second row that takes a number
 *  the base already uses is new, so the check still reports it (CX). */
export function addedFNumbers(addedLines: string[], removedLines: string[]): number[] {
  const changed = new Set(newFNumbers(removedLines));
  return newFNumbers(addedLines).filter((n) => !changed.has(n));
}

/** F-numbers a ROADMAP text defines (the same form as newFNumbers). */
export function definedFNumbers(roadmap: string): Set<number> {
  return new Set(newFNumbers(roadmap.split('\n')));
}

/** `git diff --name-status` rows: the paths a branch changed and the paths it removed. Run git with `--no-renames`, so a
 *  moved file is a deletion and an addition; a rename row (`R071 old new`), if git prints one anyway, is read the same
 *  way, so a file moved out of the owner's paths or out of the hooks' folder never escapes (D23 names "moves").
 *  It reads git's `-z` form (fields ended by NUL, names never quoted) and the line form (tab-separated). The script
 *  uses `-z`: in the line form git quotes a name with a non-ASCII character, and a quoted name matches no pattern. */
export function parseNameStatus(text: string): { changed: string[]; deleted: string[] } {
  const changed = new Set<string>(), deleted = new Set<string>();
  const row = (st: string, a: string, b?: string) => {
    if (!st || !a) return;
    changed.add(a);
    if (st[0] === 'D') deleted.add(a);
    if (st[0] === 'R' && b) { deleted.add(a); changed.add(b); }
    if (st[0] === 'C' && b) changed.add(b);
  };
  if (text.includes('\0')) {
    const f = text.split('\0');
    for (let i = 0; i + 1 < f.length;) { const two = /^[RC]/.test(f[i]); row(f[i], f[i + 1], two ? f[i + 2] : undefined); i += two ? 3 : 2; }
  } else for (const l of text.split('\n')) { const [st, a, b] = l.split('\t'); row(st, a, b); }
  return { changed: [...changed], deleted: [...deleted] };
}

/** the helpers of .claude/hooks/lib.mjs that the owner check calls: the hook's own matcher, so the rule is written once */
export interface GuardLib {
  repoOf: (p: string) => { root: string; main: string | null } | null;
  ownerPatterns: (repo: { root: string; main: string | null }) => unknown[];
  matchPath: (patterns: unknown[], rel: string, isDir?: boolean) => unknown;
  GUARD_PATTERNS: unknown[];
}

/** The owner's paths and the guard files among the changed paths, by the hook's matcher and the checkout's
 *  docs/OWNER_PATHS (and the shared checkout's). `patterns` is the count of owner patterns it read: zero means the
 *  check could not run, and the script fails on it (review round 2: the first form passed the hook a path where it
 *  takes the checkout, read no pattern, and never matched anything). */
export function claimedPaths(lib: GuardLib, root: string, changed: string[]): { owner: string[]; guards: string[]; patterns: number } {
  const repo = lib.repoOf(root);
  const own = repo ? lib.ownerPatterns(repo) : [];
  return { owner: changed.filter((f) => !!lib.matchPath(own, f)), guards: changed.filter((f) => !!lib.matchPath(lib.GUARD_PATTERNS, f)), patterns: own.length };
}

/** The owner's paths and the guard files in a diff. Each one fails the check whatever the brief's text says: a brief
 *  names such files to keep them (its "Out of scope"), as often as to change them. When the brief is the owner's
 *  instruction to change one, the conductor passes the path (`--owner-approved`); the line is then a note, and the
 *  reviewer checks the recorded approval. */
export function ownerFindings(owner: string[], guards: string[], approved: string[]): Finding[] {
  const one = (f: string, check: string, what: string, need: string): Finding => (approved.includes(f)
    ? { level: 'note', check, text: `${f} is ${what}; passed as approved by the owner: the reviewer checks the recorded approval` }
    : { level: 'fail', check, text: `${f} is ${what}: ${need}` });
  return [
    ...owner.map((f) => one(f, 'owner', 'one of the owner\'s paths (docs/OWNER_PATHS)', 'it needs the owner\'s approval for that file, recorded')),
    ...guards.map((f) => one(f, 'guards', 'a guard', 'only the owner\'s instruction changes it')),
  ];
}

/** `git diff --numstat` rows for tests/: the files that lost lines. A test change that only adds is free; one that
 *  removes lines needs the brief to name the assertions (docs/PROCESS.md "Tests"), which the reviewer reads. */
export function testsWithRemovals(numstat: string): { file: string; added: number; removed: number }[] {
  return numstat.split('\n').map((l) => l.split('\t')).filter((c) => c.length === 3 && c[2].startsWith('tests/'))
    .map(([a, r, file]) => ({ file, added: Number(a) || 0, removed: Number(r) || 0 })).filter((x) => x.removed > 0);
}

/** The parts of a brief that can name a file to delete: every part except "Out of scope", "Stop conditions", "Records
 *  to read" and the task's own "Record", which name files to keep, to read or that were touched. */
export function namingText(brief: string): string {
  return briefParts(brief).filter((p) => !/^(out of scope|stop condition|records to read|record\b)/.test(p.title)).map((p) => p.text).join('');
}

/** A deleted file is named in the brief when a naming part holds its path, or its file name standing alone (not as the
 *  end of another path: `tools/README.md` does not name the root `README.md`). */
export function deletedNotNamed(deleted: string[], brief: string): string[] {
  const text = namingText(brief);
  const esc = (s: string) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
  const stands = (s: string) => new RegExp(`(^|[^\\w./-])${esc(s)}([^\\w/-]|$)`, 'm').test(text);
  return deleted.filter((f) => !stands(f) && !stands(f.split('/').pop()!));
}

/** The value of `--deleted-named` that covers a deleted file: the file's path, a folder ending in `/` that holds it, or
 *  a pattern with `*` (one path part) or `**` (any depth). */
export function coveredBy(file: string, passed: string[]): string | null {
  const esc = (s: string) => s.replace(/[-/\\^$+?.()|[\]{}]/g, '\\$&');
  for (const v of passed) {
    if (v === file || (v.endsWith('/') && file.startsWith(v))) return v;
    if (v.includes('*') && new RegExp(`^${esc(v).replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`).test(file)) return v;
  }
  return null;
}

/** The deleted-file check. A deleted (or moved) file passes in two ways, and both are notes that list each file for
 *  the reviewer: a naming part of the brief holds its path or name; or the conductor passed it with `--deleted-named`,
 *  for a brief that names files by a folder, a pattern, a path's tail or a name without its extension, and for a test
 *  retired under D8 that the Record names (the X1b briefs name files in all these ways). A deleted file that nothing
 *  names and no value covers fails. */
export function deletedFindings(deleted: string[], brief: string, passed: string[]): Finding[] {
  const unnamed = deletedNotNamed(deleted, brief);
  const byBrief = deleted.filter((f) => !unnamed.includes(f));
  const byOption = unnamed.filter((f) => coveredBy(f, passed));
  const none = unnamed.filter((f) => !coveredBy(f, passed));
  const out: Finding[] = [];
  if (none.length) out.push({ level: 'fail', check: 'deleted', text: `deleted or moved, named by no naming part of the brief and passed with no --deleted-named: ${none.join(', ')}` });
  if (byBrief.length) out.push({ level: 'note', check: 'deleted', text: `deleted or moved, and named in the brief (the reviewer reads where): ${byBrief.join(', ')}` });
  if (byOption.length) out.push({ level: 'note', check: 'deleted', text: `deleted or moved, passed as named by the brief or retired under D8 (the reviewer reads where): ${byOption.join(', ')}` });
  if (!deleted.length) out.push({ level: 'ok', check: 'deleted', text: 'no file deleted or moved' });
  return out;
}

/** The script's arguments. An option given without a value fails: `--reviewed` followed by nothing (an empty shell
 *  variable) once skipped the very check the option asks for. */
export const ONE_VALUE = ['--profile', '--base', '--brief', '--reviewed'], MANY_VALUES = ['--owner-approved', '--deleted-named'];
export function parseArgs(argv: string[]): { id: string | null; one: Record<string, string>; many: Record<string, string[]>; errors: string[] } {
  const one: Record<string, string> = {}, many: Record<string, string[]> = Object.fromEntries(MANY_VALUES.map((k) => [k, [] as string[]]));
  const ids: string[] = [], errors: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { ids.push(a); continue; }
    if (!ONE_VALUE.includes(a) && !MANY_VALUES.includes(a)) { errors.push(`unknown option ${a}`); continue; }
    const v = argv[i + 1];
    if (v === undefined || v === '' || v.startsWith('--')) { errors.push(`${a} needs a value`); continue; }
    i++;
    if (MANY_VALUES.includes(a)) many[a].push(v);
    else if (a in one) errors.push(`${a} is given twice`);
    else one[a] = v;
  }
  if (ids.length !== 1 || !ids[0]) errors.push(ids.length ? `one task id, not ${ids.length}: ${ids.join(' ')}` : 'no task id');
  return { id: ids.length === 1 && ids[0] ? ids[0] : null, one, many, errors };
}

/** A record fix after an ACCEPT changes records only (docs/PROCESS.md "Review"): the paths changed since the reviewed
 *  commit that are not records. A record is a file under docs/ (except the owner's path list) or a Markdown file. */
export function nonRecordPaths(paths: string[]): string[] {
  return paths.filter((f) => f === 'docs/OWNER_PATHS' || !(f.startsWith('docs/') || f.endsWith('.md')));
}

/** The non-record paths whose patch differs between the reviewed commit and the head (F315, task CX). Each map holds a
 *  path's patch id (`git patch-id --stable` of the branch's own diff of that path, from its merge base with `main`), or
 *  '' where the branch does not change it. A clean rebase keeps every patch id, so it passes; a changed code patch, a
 *  path the review did not see, or a dropped one fails. */
export function changedPatches(reviewed: Record<string, string>, head: Record<string, string>): string[] {
  return [...new Set([...Object.keys(reviewed), ...Object.keys(head)])].filter((f) => (reviewed[f] ?? '') !== (head[f] ?? '')).sort();
}

/** The facts a report quotes, taken from the gate summary so that no number is copied by hand. */
export function gateFacts(s: Pick<Summary, 'profile' | 'commit' | 'wallSec' | 'gates' | 'counts'>, benchmarks: string[] = []): string[] {
  const w = Math.max(...s.gates.map((g) => g.id.length));
  const rows = s.gates.map((g) => `${g.id.padEnd(w)}  ${(g.status === 'pass' && benchmarks.includes(g.id) ? 'reported' : g.status).padEnd(13)} ${(g.wallSec === null ? '-' : g.wallSec.toFixed(1)).padStart(7)}  ${g.note}`);
  return [`profile ${s.profile} at ${s.commit}: ${s.counts.pass} pass, ${s.counts.fail} fail, ${s.counts.skipped} skipped, ${s.counts['not built yet']} not built yet${s.counts.disturbed ? `, ${s.counts.disturbed} disturbed` : ''}; wall ${s.wallSec.toFixed(1)} s`, ...rows];
}

/** The check's exit: 1 when any finding fails. */
export const failed = (f: Finding[]) => f.some((x) => x.level === 'fail');
