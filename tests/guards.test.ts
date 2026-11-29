// The guards of task AU (docs/PROCESS.md "Guards"): the PreToolUse hook (.claude/hooks/guard.mjs) with the permission
// rules of .claude/settings.json, the snapshot (.claude/hooks/snapshot.mjs) and the merge lock (.claude/hooks/lock.mjs).
// Everything runs in throwaway repositories under the OS temp folder; the real checkout is never touched.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const HOOKS = path.join(root, '.claude', 'hooks');
const ENV = { ...process.env, GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@localhost', GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@localhost', GIT_OPTIONAL_LOCKS: '0' };

function git(cwd: string, ...argv: string[]): string {
  const r = spawnSync('git', argv, { cwd, env: ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${argv.join(' ')}: ${r.stderr}`);
  return r.stdout;
}
const write = (f: string, s: string) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
function newRepo(dir: string, files: Record<string, string>) {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  for (const [f, s] of Object.entries(files)) write(path.join(dir, f), s);
  git(dir, 'add', '--', ...Object.keys(files));
  git(dir, 'commit', '-q', '-m', 'start');
}

let tmp = '', main = '', wt = '';
before(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'au-guards-')));
  main = path.join(tmp, 'main');
  wt = path.join(tmp, 'wt');
  newRepo(main, {
    'a.txt': 'a\n',
    'secret.txt': 'the owner\'s\n',
    'owner/song.wav': 'riff\n',
    'docs/OWNER_PATHS': '# test list\n/owner/\n/secret.txt\n',
    'docs/PROCESS.md': '# Process\n\n## Rules\nrule one\n\n## Owner\'s work\nmine, ask first\n\n### Check-in\nsteps\n\n## Recovery\nsnapshots\n',
  });
  git(main, 'worktree', 'add', '-q', wt, '-b', 'task');
  // a line the owner's check-in added on main after the worktree was made (uncommitted there)
  fs.appendFileSync(path.join(main, 'docs', 'OWNER_PATHS'), '/late.txt\n');
});
after(() => { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); });

// ---------------------------------------------------------------- the hook and the rules

type Decision = 'deny' | 'ask' | 'none';
function hook(input: unknown): { decision: Decision; reason: string } {
  const r = spawnSync(process.execPath, [path.join(HOOKS, 'guard.mjs')], { input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8' });
  assert.equal(r.status, 0, `the hook exits 0: ${r.stderr}`);
  if (!r.stdout.trim()) return { decision: 'none', reason: '' };
  const o = JSON.parse(r.stdout).hookSpecificOutput;
  assert.equal(o.hookEventName, 'PreToolUse');
  return { decision: o.permissionDecision, reason: o.permissionDecisionReason };
}

// The permission rules, matched as Claude Code matches `Bash(<prefix> *)` and `Bash(<command>)` on each part of a
// compound command. An approximation for this table: it splits on && || ; | only.
const settings = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'settings.json'), 'utf8'));
function ruleHit(rules: string[], command: string): boolean {
  const parts = command.split(/\s*(?:&&|\|\||;|\|)\s*/).map((s) => s.trim());
  return rules.some((r) => {
    const m = /^Bash\((.*)\)$/.exec(r);
    if (!m) return false;
    const p = m[1];
    return parts.some((s) => (p.endsWith(' *') ? s === p.slice(0, -2) || s.startsWith(p.slice(0, -1)) : s === p));
  });
}
function judged(command: string, cwd: string): { decision: Decision; reason: string } {
  const h = hook({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd });
  if (h.decision === 'deny' || ruleHit(settings.permissions.deny, command)) return { decision: 'deny', reason: h.reason || 'a deny rule' };
  if (h.decision === 'ask' || ruleHit(settings.permissions.ask, command)) return { decision: 'ask', reason: h.reason || 'an ask rule' };
  return h;
}
const fill = (c: string) => c.replaceAll('{main}', main).replaceAll('{wt}', wt);

const DENY_EVERYWHERE = [
  'git clean', 'git clean -fd', 'git clean -n', 'git -C {main} clean -fdx', 'cd {main} && git clean -f', 'bash -c "git clean -fd"',
  'env FOO=1 git clean -f', 'echo `git clean -n`', 'ls; git -c core.x=y clean -f', 'echo "$(git clean -f)"', 'sudo git clean -f',
  'git push --force origin main', 'git push -f', 'git push origin main -f', 'git push -uf origin x', 'git push origin +main',
  'git push --force-with-lease', 'git push --force-with-lease=main:abc origin main', 'git -C {main} push --mirror',
  'git worktree remove --force ../x', 'git worktree remove -f ../x', 'git worktree prune', 'git worktree prune -n',
  'git stash drop', 'git stash drop stash@{1}', 'git stash clear',
  'git branch -D x', 'git branch -Df x', 'git branch -d -f x', 'git branch --delete --force x',
  'git update-ref -d refs/snapshots/20261128T000000-000Z-1', 'git tag -d archive/G9',
];
const DENY_IN_SHARED = [
  'git reset --hard', 'git reset --hard HEAD~1', 'git reset --merge',
  'git checkout -- a.txt', 'git checkout .', 'git checkout main', 'git checkout -b x', 'git switch task',
  'git restore a.txt', 'git restore --worktree --staged a.txt', 'git restore -W a.txt',
  'git stash', 'git stash push -m wip', 'git stash pop',
  'git add -A', 'git add .', 'git add --all', 'git add -u', "git add '*.md'",
  'git commit -am "x"', 'git commit -a -m x', 'git commit --all -m x', 'git rebase main',
];
const PASS = [
  'git status', 'git status --porcelain --ignored', 'git log --oneline -5', 'git diff main...HEAD', 'git log --grep="reset --hard"',
  'echo "git clean -fd"', "grep -n 'git push --force' notes.md", 'git branch -d done', 'git worktree list',
  'git worktree add ../wt2 -b t2 main', 'git worktree remove ../wt2', 'git stash list', 'git stash show', 'git restore --staged a.txt',
  'git add docs/a.md', 'git commit -m "docs: x"', 'git merge --no-ff feat/x', 'git merge --abort', 'git reset HEAD a.txt',
  'git reset --soft HEAD~1', 'npm run check', 'npx tsx scripts/gates.ts --profile base', 'git fetch', 'git tag archive/G9 feat/g9',
  'cat secret.txt', 'git show refs/snapshots/x:a.txt > /dev/null', 'git show refs/snapshots/x:a.txt > b.txt', 'rm -f build.log',
  'git commit -m "$(cat <<\'EOF\'\nfeat(au): refuse git reset --hard and git clean -fd (the "guards")\n\nMore ) text.\nEOF\n)"',
  'cat > notes.md <<EOF\ngit stash drop\nrm -rf owner\nEOF',
  'git -C {wt} status && git -C {main} log -1',
];
const ASK = [
  'git push', 'git push origin main', 'git push -u origin chore/x', 'git -C {main} push origin main', 'cd {main} && git push',
  'rm owner/song.wav', 'rm -rf owner', 'mv secret.txt other.txt', 'echo hi > secret.txt', 'cp a.txt secret.txt',
  "sed -i '' 's/a/b/' secret.txt", 'git rm secret.txt', 'echo x >> docs/OWNER_PATHS', 'rm -rf .claude/hooks', 'rm -rf .',
];

test('guards: refused everywhere, in the shared checkout and in a task worktree', () => {
  for (const c of DENY_EVERYWHERE) for (const cwd of [main, wt]) assert.equal(judged(fill(c), cwd).decision, 'deny', `${c} (in ${cwd === main ? 'shared' : 'worktree'})`);
  // the hook refuses each on its own; the prefix rules are a second layer
  for (const c of DENY_EVERYWHERE) assert.equal(hook({ tool_name: 'Bash', tool_input: { command: fill(c) }, cwd: wt }).decision, 'deny', `hook alone: ${c}`);
});

test('guards: refused in the shared checkout only; allowed in a task worktree', () => {
  for (const c of DENY_IN_SHARED) {
    assert.equal(judged(fill(c), main).decision, 'deny', `${c} (shared)`);
    assert.equal(judged(fill(c), wt).decision, 'none', `${c} (worktree)`);
  }
  // the target checkout counts, not the session's folder
  assert.equal(judged(fill('git -C {main} reset --hard'), wt).decision, 'deny');
  assert.equal(judged(fill('cd {main} && git checkout -- a.txt'), wt).decision, 'deny');
  assert.equal(judged(fill('git -C {wt} reset --hard'), main).decision, 'none');
  assert.equal(judged(fill('cd {wt} && git stash'), main).decision, 'none');
});

test('guards: everyday commands pass in both places', () => {
  for (const c of PASS) for (const cwd of [main, wt]) assert.equal(judged(fill(c), cwd).decision, 'none', `${c} (in ${cwd === main ? 'shared' : 'worktree'})`);
});

test('guards: every push asks the owner, and so does touching the owner\'s or a guard\'s files from the shell', () => {
  for (const c of ASK) for (const cwd of [main, wt]) assert.equal(judged(fill(c), cwd).decision, 'ask', `${c} (in ${cwd === main ? 'shared' : 'worktree'})`);
  assert.match(judged('rm owner/song.wav', main).reason, /owner\/song\.wav is the owner's/);
  assert.match(judged('git push origin main', main).reason, /asks the owner/);
});

test('guards: the settings hold the rules, the hooks and the worktree base', () => {
  assert.deepEqual(settings.worktree, { baseRef: 'head' });
  assert.ok(settings.permissions.ask.includes('Bash(git push *)'));
  const pre = settings.hooks.PreToolUse.flatMap((h: { matcher: string; hooks: { command: string }[] }) => h.hooks.map((x) => `${h.matcher} ${x.command}`)).join('\n');
  for (const t of ['Bash', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit']) assert.match(pre, new RegExp(`(^|\\|| )${t}(\\||\\s)`), `${t} runs the guard`);
  assert.match(pre, /\.claude\/hooks\/guard\.mjs/);
  assert.match(JSON.stringify(settings.hooks.SessionStart), /\.claude\/hooks\/snapshot\.mjs/);
  // the owner's own settings are kept
  assert.ok(settings.enabledPlugins && settings.extraKnownMarketplaces);
});

test('guards: an Edit or Write to the owner\'s paths, a guard file or the "Owner\'s work" section asks, naming the file', () => {
  const file = (tool: string, tool_input: Record<string, unknown>) => hook({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input, cwd: main });
  const edit = (f: string, o = 'a', n = 'b') => file('Edit', { file_path: f, old_string: o, new_string: n });
  assert.equal(edit(path.join(main, 'owner/song.wav')).decision, 'ask');
  assert.match(edit(path.join(main, 'owner/song.wav')).reason, /owner\/song\.wav/);
  assert.equal(file('Write', { file_path: path.join(wt, 'secret.txt'), content: 'x' }).decision, 'ask');
  assert.equal(edit(path.join(wt, 'late.txt')).decision, 'ask', 'the shared checkout\'s newer list counts in a worktree');
  assert.equal(file('NotebookEdit', { notebook_path: path.join(main, 'owner/n.ipynb'), new_source: 'x' }).decision, 'ask');
  for (const g of ['.claude/settings.json', '.claude/hooks/guard.mjs', 'docs/OWNER_PATHS']) {
    assert.equal(file('Write', { file_path: path.join(wt, g), content: '{}' }).decision, 'ask', g);
    assert.match(file('Write', { file_path: path.join(main, g), content: '{}' }).reason, /guard file/, g);
  }
  assert.equal(edit(path.join(main, 'a.txt')).decision, 'none');
  assert.equal(edit(path.join(main, 'owner.txt')).decision, 'none', '/owner/ claims the folder, not a file named like it');
  assert.equal(edit(path.join(tmp, 'outside.txt')).decision, 'none');
  const proc = path.join(main, 'docs/PROCESS.md'), text = fs.readFileSync(proc, 'utf8');
  assert.equal(edit(proc, 'rule one', 'rule two').decision, 'none');
  assert.equal(edit(proc, 'snapshots', 'archive tags').decision, 'none', 'the section after it');
  assert.equal(edit(proc, 'mine, ask first', 'handed over').decision, 'ask');
  assert.equal(edit(proc, 'steps', 'other steps').decision, 'ask', 'a ### subsection belongs to the section');
  assert.match(edit(proc, 'mine, ask first', 'x').reason, /Owner's work/);
  assert.equal(file('Write', { file_path: proc, content: text.replace('rule one', 'rule 1') }).decision, 'none');
  assert.equal(file('Write', { file_path: proc, content: '# Process\n' }).decision, 'ask');
  assert.equal(file('MultiEdit', { file_path: proc, edits: [{ old_string: 'rule one', new_string: 'r' }, { old_string: 'steps', new_string: 's' }] }).decision, 'ask');
});

test('guards: a call the hook cannot read asks when it names git, and passes otherwise', () => {
  assert.equal(hook('{not json git push').decision, 'ask');
  assert.equal(hook('{not json').decision, 'none');
  assert.equal(hook({ tool_name: 'Read', tool_input: { file_path: path.join(main, 'secret.txt') }, cwd: main }).decision, 'none');
});

// ---------------------------------------------------------------- the snapshot

const snapshot = (repo: string, ...extra: string[]) => {
  const r = spawnSync(process.execPath, [path.join(HOOKS, 'snapshot.mjs'), '--repo', repo, '--reason', 'test', ...extra], { encoding: 'utf8', env: ENV });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
const snaps = (repo: string) => git(repo, 'for-each-ref', '--sort=refname', '--format=%(refname)', 'refs/snapshots/').split('\n').filter(Boolean);
const sha = (f: string) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const status = (repo: string) => git(repo, 'status', '--porcelain=v2', '--untracked-files=all', '--ignored');

test('snapshot: stores tracked and untracked files without touching the index or the working tree; a deleted file comes back', () => {
  const repo = path.join(tmp, 'snap');
  newRepo(repo, { 'a.txt': 'a\n', 'b.txt': 'b\n', '.gitignore': 'ignored.txt\n' });
  write(path.join(repo, 'a.txt'), 'a changed\n');
  fs.rmSync(path.join(repo, 'b.txt'));
  write(path.join(repo, 'c.txt'), 'staged\n');
  git(repo, 'add', 'c.txt');
  write(path.join(repo, 'u.txt'), 'untracked, the owner\'s\n');
  write(path.join(repo, 'notes/deep.md'), 'deep\n');
  write(path.join(repo, 'big.bin'), 'x'.repeat(4096));
  write(path.join(repo, 'ignored.txt'), 'ignored\n');
  const before = status(repo), index = sha(path.join(repo, '.git', 'index'));
  const out = snapshot(repo, '--max-mb', '0.001');
  assert.equal(sha(path.join(repo, '.git', 'index')), index, 'the real index is untouched');
  assert.equal(status(repo), before, 'git status is identical');
  assert.match(out, /refs\/snapshots\//);
  assert.match(out, /skipped \(over [\d.e-]+ MB\): big\.bin \(0\.0 MB\)/);
  const [ref] = snaps(repo);
  assert.ok(ref);
  const files = git(repo, 'ls-tree', '-r', '--name-only', ref).split('\n').filter(Boolean).sort();
  assert.deepEqual(files, ['.gitignore', 'a.txt', 'c.txt', 'notes/deep.md', 'u.txt']);
  assert.equal(git(repo, 'show', `${ref}:a.txt`), 'a changed\n');
  assert.equal(git(repo, 'rev-parse', `${ref}^`).trim(), git(repo, 'rev-parse', 'HEAD').trim(), 'its parent is HEAD');
  // recovery: a deleted untracked file comes back from the snapshot
  fs.rmSync(path.join(repo, 'u.txt'));
  fs.writeFileSync(path.join(repo, 'u.txt'), git(repo, 'show', `${ref}:u.txt`));
  assert.equal(fs.readFileSync(path.join(repo, 'u.txt'), 'utf8'), 'untracked, the owner\'s\n');
  assert.equal(status(repo), before);
  // nothing changed: no second snapshot
  assert.match(snapshot(repo, '--max-mb', '0.001'), /none needed/);
  assert.equal(snaps(repo).length, 1);
  // the newest --keep stay
  for (let k = 0; k < 3; k++) { write(path.join(repo, 'u.txt'), `edit ${k}\n`); snapshot(repo, '--keep', '2'); }
  assert.equal(snaps(repo).length, 2);
  assert.equal(git(repo, 'show', `${snaps(repo)[1]}:u.txt`), 'edit 2\n');
});

test('snapshot: from a task worktree it snapshots the shared checkout', () => {
  write(path.join(main, 'from-main.txt'), 'shared\n');
  const out = snapshot(wt);
  const [ref] = snaps(main);
  assert.ok(ref, out);
  assert.equal(git(main, 'show', `${ref}:from-main.txt`), 'shared\n');
  assert.match(git(main, 'log', '-1', '--format=%B', ref), new RegExp(`of ${main.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  fs.rmSync(path.join(main, 'from-main.txt'));
});

// ---------------------------------------------------------------- the merge lock

test('merge lock: one holder at a time; a lock older than 30 minutes is reported, never broken', () => {
  const lock = (...a: string[]) => spawnSync(process.execPath, [path.join(HOOKS, 'lock.mjs'), ...a, '--repo', wt], { encoding: 'utf8' });
  assert.equal(lock('status').stdout.trim(), 'lock: free');
  assert.equal(lock('take', '--who', 'G1a merge').status, 0);
  const again = lock('take', '--who', 'DL docs');
  assert.equal(again.status, 2);
  assert.match(again.stdout, /held by "G1a merge"/);
  assert.equal(lock('release', '--who', 'DL docs').status, 2, 'only the holder releases');
  assert.equal(lock('release', '--who', 'G1a merge').status, 0);
  assert.equal(lock('take', '--who', 'old').status, 0);
  const info = path.join(main, '.git', 'au-merge.lock', 'holder.json');
  fs.writeFileSync(info, JSON.stringify({ who: 'old', at: new Date(Date.now() - 31 * 60000).toISOString() }));
  const stale = lock('take', '--who', 'new');
  assert.equal(stale.status, 3);
  assert.match(stale.stdout, /STALE.*do not break it/);
  assert.ok(fs.existsSync(info), 'a stale lock stays');
  assert.match(lock('status').stdout, /STALE/);
  assert.equal(lock('release', '--who', 'old').status, 0);
});
