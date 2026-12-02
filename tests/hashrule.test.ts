// scripts/hashrule.ts on merge commits, in a throwaway repository. A merge brings a side branch's golden records, which
// that branch's own commits already justified: the merge itself owes no `gameplayHash:` line for them. The rule compared
// a merge with its first parent only and failed main's merge of G1a (ad56e46, CI run 46922553228). A merge that writes a
// golden neither parent holds (a hand-resolved fixture) still owes the line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FIX = 'tests/fixtures/worldhashes.json';
const rec = (hash: string) => ({ gameplayHash: hash, modelVersion: 3, worldVersion: 2, requirementsHash: null });

function repo() {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pw-hashrule-')));
  const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, encoding: 'utf8' }).trim();
  const write = (golden: Record<string, unknown>) => { fs.mkdirSync(path.join(dir, path.dirname(FIX)), { recursive: true }); fs.writeFileSync(path.join(dir, FIX), JSON.stringify(golden, null, 2)); git('add', '-A'); };
  git('init', '-q', '-b', 'main');
  write({}); git('commit', '-q', '-m', 'base');
  const base = git('rev-parse', 'HEAD');
  // the side branch records a map with its reason; main moves on meanwhile, so the merge is a real two-parent commit
  git('checkout', '-q', '-b', 'side');
  write({ range: rec('aaaa') }); git('commit', '-q', '-m', 'record range\n\ngameplayHash: first record of the range');
  git('checkout', '-q', 'main');
  fs.writeFileSync(path.join(dir, 'other.txt'), 'x'); git('add', '-A'); git('commit', '-q', '-m', 'unrelated');
  const rule = () => spawnSync(process.execPath, ['--import', 'tsx', 'scripts/hashrule.ts', base, 'HEAD'], { encoding: 'utf8', env: { ...process.env, GIT_DIR: path.join(dir, '.git'), GIT_WORK_TREE: dir } });
  return { dir, git, write, rule };
}

test('hashrule: a merge that only brings a side branch\'s justified records passes', () => {
  const R = repo();
  try {
    R.git('merge', '-q', '--no-ff', 'side', '-m', 'Merge side');
    const r = R.rule();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok {3}\w{7} +recorded range/);
    assert.doesNotMatch(r.stdout, /FAIL/);
  } finally { fs.rmSync(R.dir, { recursive: true, force: true }); }
});

test('hashrule: a merge that writes a golden neither parent holds still owes the reason line', () => {
  const R = repo();
  try {
    R.git('merge', '-q', '--no-ff', '--no-commit', 'side');
    R.write({ range: rec('bbbb') });
    R.git('commit', '-q', '-m', 'Merge side, fixture resolved by hand');
    const r = R.rule();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    // the side branch holds range at another hash, so the merge moved it: it owes the reason line and a version bump
    assert.match(r.stdout, /FAIL \w{7} +moved range: no "gameplayHash: <reason>" line: no version bump/);
  } finally { fs.rmSync(R.dir, { recursive: true, force: true }); }
});
