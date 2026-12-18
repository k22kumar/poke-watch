// The pre-review check's logic (task LE, D56; docs/PROCESS.md "Review"): the checks of a task review that a script can
// make, as pure functions over text that scripts/prereview.ts reads from git and the files. Nothing here runs a
// command or reads a file, so tests/prereview.test.ts covers every rule.
//
// Why: the audit of 2026-12-17 (docs/LOOP_AUDIT.md) found that a review passed first time for 6 of 45 tasks, and that
// reviewers reran the 21-minute `full` profile 23 times because a gate that is not built yet left the recorded result
// `complete: false`. A script finds these before a review round is spent on them.
import type { Summary } from './gaterun';

/** one line of the check's output: `fail` stops the review; `note` is for the reviewer to read */
export interface Finding { level: 'ok' | 'note' | 'fail'; check: string; text: string }

/** The rule for reusing a recorded gate result (docs/PROCESS.md "Gates"; LE scope 2): the summary is for the branch
 *  head, the checkout was clean, no gate failed or was skipped, and every gate that is "not built yet" is one the brief
 *  allows. `complete` keeps its meaning (every gate passed); it no longer decides the reuse by itself. */
export function reuseOf(s: Pick<Summary, 'commit' | 'dirty' | 'ok' | 'counts' | 'gates' | 'profile'>, head: string, allowed: string[]): { reusable: boolean; why: string } {
  if (!head.startsWith(s.commit) && !s.commit.startsWith(head)) return { reusable: false, why: `the result is for ${s.commit}, the head is ${head}` };
  if (s.dirty) return { reusable: false, why: 'the result was taken on a checkout with uncommitted changes' };
  if (!s.ok) return { reusable: false, why: `${s.counts.fail} gate(s) failed` };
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

/** The gate profile a brief names: the first profile name inside backticks in its "Gate profile" part. */
export function profileOf(brief: string, profiles: string[]): string | null {
  const at = brief.search(/gate profile/i);
  if (at < 0) return null;
  for (const m of brief.slice(at).matchAll(/`([\w-]+)`/g)) if (profiles.includes(m[1])) return m[1];
  return null;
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

/** F-numbers a ROADMAP text defines (the same form as newFNumbers). */
export function definedFNumbers(roadmap: string): Set<number> {
  return new Set(newFNumbers(roadmap.split('\n')));
}

/** `git diff --numstat` rows for tests/: the files that lost lines. A test change that only adds is free; one that
 *  removes lines needs the brief to name the assertions (docs/PROCESS.md "Tests"), which the reviewer reads. */
export function testsWithRemovals(numstat: string): { file: string; added: number; removed: number }[] {
  return numstat.split('\n').map((l) => l.split('\t')).filter((c) => c.length === 3 && c[2].startsWith('tests/'))
    .map(([a, r, file]) => ({ file, added: Number(a) || 0, removed: Number(r) || 0 })).filter((x) => x.removed > 0);
}

/** A deleted file is named in the brief when the brief holds its path or its file name. */
export function deletedNotNamed(deleted: string[], brief: string): string[] {
  return deleted.filter((f) => !brief.includes(f) && !brief.includes(f.split('/').pop()!));
}

/** The facts a report quotes, taken from the gate summary so that no number is copied by hand. */
export function gateFacts(s: Pick<Summary, 'profile' | 'commit' | 'wallSec' | 'gates' | 'counts'>, benchmarks: string[] = []): string[] {
  const w = Math.max(...s.gates.map((g) => g.id.length));
  const rows = s.gates.map((g) => `${g.id.padEnd(w)}  ${(g.status === 'pass' && benchmarks.includes(g.id) ? 'reported' : g.status).padEnd(13)} ${(g.wallSec === null ? '-' : g.wallSec.toFixed(1)).padStart(7)}  ${g.note}`);
  return [`profile ${s.profile} at ${s.commit}: ${s.counts.pass} pass, ${s.counts.fail} fail, ${s.counts.skipped} skipped, ${s.counts['not built yet']} not built yet; wall ${s.wallSec.toFixed(1)} s`, ...rows];
}

/** The check's exit: 1 when any finding fails. */
export const failed = (f: Finding[]) => f.some((x) => x.level === 'fail');
