// Which balance rules are on (task DA1; docs/BALANCE_RULES.md "A rule in the file ships"). A committed rule of
// content/balance.txt is part of the game: a push makes it live. The build, the gate runner and the pre-review check
// print this notice, so that nobody ships a trial without reading its name. It informs only: it never throws, and no
// exit code depends on it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { activeRules } from '../../src/rules/balance';
import { parseRules } from '../../src/rules/balancefile';

export const BALANCE_FILE = 'content/balance.txt';
export const NO_RULE = 'no balance rule is on';

/** The active rules of a balance file, one line each: the name, then its lines as the file has them (the selection and
 *  the changes, without the notes). With none, one line says so. */
export function activeRuleLines(text: string): string[] {
  const { rules } = parseRules(text).set, lines = text.split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim());
  const out = activeRules({ rules, reload: 'now' }).map((r) => {
    let end = r.line;
    while (end < lines.length && !/^rule\b/i.test(lines[end])) end++;
    return `"${r.name}": ${lines.slice(r.line, end).filter((l) => l && !/^(on|off|reload\b.*)$/i.test(l)).join('; ')}`;
  });
  return out.length ? out : [NO_RULE];
}

/** The notice for `commit` of the checkout at `root`: the committed file's active rules, and a line when the file in the
 *  folder is not the committed one. `shared`: the shared checkout. When the gates run in a task's worktree, its file is read
 *  there too, so an uncommitted rule is still named (QM6). */
export function balanceNotice(root: string, commit = 'HEAD', shared: string | null = null): string[] {
  try {
    const git = (...args: string[]) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    const shown = git('show', `${commit}:${BALANCE_FILE}`);
    if (shown.status !== 0) return [`balance rules: ${BALANCE_FILE} could not be read at ${commit}`];
    const name = git('rev-parse', '--short=12', commit).stdout.trim();
    const say = (l: string[]) => l.join(' | ');
    const out = [`balance rules on in ${name}: ${say(activeRuleLines(shown.stdout))}`];
    const file = path.join(root, BALANCE_FILE), here = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (here === null) out.push(`  ${BALANCE_FILE} is not in this folder`);
    else if (here !== shown.stdout) out.push(`  not committed: ${BALANCE_FILE} in this folder differs. On in it: ${say(activeRuleLines(here))}`);
    if (shared && path.resolve(shared) !== path.resolve(root)) {
      const committed = spawnSync('git', ['show', `HEAD:${BALANCE_FILE}`], { cwd: shared, encoding: 'utf8' }), at = path.join(shared, BALANCE_FILE);
      const there = fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : null;
      if (there === null) out.push(`  ${BALANCE_FILE} is not in the shared checkout`);
      else if (committed.status !== 0 || there !== committed.stdout) out.push(`  not committed: ${BALANCE_FILE} in the shared checkout differs. On in it: ${say(activeRuleLines(there))}`);
    }
    return out;
  } catch (e) {
    return [`balance rules: the notice could not be made (${(e as Error).message})`];
  }
}
