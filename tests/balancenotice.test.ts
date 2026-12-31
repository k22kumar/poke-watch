// The notice of the balance rules that are on (task DA1; scripts/lib/balancenotice.ts): it names every active rule of the
// committed file with its changes, and it never throws. Fixtures only: content/balance.txt is the owner's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { activeRuleLines, BALANCE_FILE, balanceNotice, NO_RULE } from '../scripts/lib/balancenotice';

const TRIAL = 'reload: now\nrule: Stamina trial   # a note\n  when: who is player\n  dash count = 3\n  dash recharge = 10 # slow\n';

test('the notice names each active rule with its selection and its changes', () => {
  assert.deepEqual(activeRuleLines(''), [NO_RULE]);
  assert.deepEqual(activeRuleLines('# rule: x\n#   run speed + 5%\nrule: y\n  off\n  run speed + 1\n'), [NO_RULE]);
  assert.deepEqual(activeRuleLines(`${TRIAL}\nrule: b\n  off\n  run speed + 1\nrule: c\n  on\n  run speed + 5%\nrule: typo\n  run sped + 1\n`),
    ['"Stamina trial": when: who is player; dash count = 3; dash recharge = 10', '"c": run speed + 5%']);
});

test('the notice reads the committed file, says when the folder\'s file differs, and never throws', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'balancenotice-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.match(balanceNotice(dir).join('\n'), /could not be read/, 'no git');
  const git = (...a: string[]) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  const file = path.join(dir, BALANCE_FILE);
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, 'reload: now\n');
  git('init', '-q'); git('add', BALANCE_FILE); git('commit', '-qm', 'none');
  assert.equal(balanceNotice(dir).length, 1);
  assert.match(balanceNotice(dir)[0], new RegExp(`: ${NO_RULE}$`));
  // a trial that is not committed does not count as on in the commit
  fs.writeFileSync(file, TRIAL);
  const [on, differs] = balanceNotice(dir);
  assert.match(on, new RegExp(`: ${NO_RULE}$`));
  assert.match(differs, /not committed.*"Stamina trial".*dash count = 3; dash recharge = 10/);
  git('commit', '-qam', 'trial');
  assert.equal(balanceNotice(dir).length, 1);
  assert.match(balanceNotice(dir)[0], /"Stamina trial".*dash count = 3; dash recharge = 10/);
  fs.rmSync(file);
  assert.match(balanceNotice(dir)[1], /not in this folder/);
});
