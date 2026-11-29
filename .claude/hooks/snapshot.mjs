#!/usr/bin/env node
// Snapshot of the shared checkout (task AU, docs/PROCESS.md "Recovery").
//   node .claude/hooks/snapshot.mjs [--repo <dir>] [--reason <text>] [--keep 30] [--max-mb 25] [--quiet]
// Stores the shared checkout's tracked and untracked files (not ignored ones) as a commit under
// refs/snapshots/<UTC time>-<pid>, with HEAD as its parent. It builds the commit with a temporary index (a copy of the
// real one), so the real index and the working tree are never touched. Untracked files over --max-mb are skipped and
// listed. It keeps the newest --keep snapshots and deletes older ones. No snapshot is made when the files equal HEAD or
// the newest snapshot. --repo is any folder of the repository (a task worktree too): the snapshot is always of the
// main checkout. Runs at session start (.claude/settings.json) and before each merge (/next-task step 5).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
const keep = Math.max(1, Number(opt('--keep', 30)));
const maxBytes = Number(opt('--max-mb', 25)) * 1024 * 1024;
const reason = opt('--reason', 'manual');
const quiet = args.includes('--quiet');
const start = path.resolve(opt('--repo', process.env.CLAUDE_PROJECT_DIR || process.cwd()));

const IDENT = { GIT_AUTHOR_NAME: 'au-snapshot', GIT_AUTHOR_EMAIL: 'au-snapshot@localhost', GIT_COMMITTER_NAME: 'au-snapshot', GIT_COMMITTER_EMAIL: 'au-snapshot@localhost' };
function git(cwd, argv, env = {}, allowFail = false) {
  const r = spawnSync('git', argv, { cwd, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', ...env }, encoding: 'utf8', maxBuffer: 512 << 20 });
  if (r.status !== 0 && !allowFail) throw new Error(`git ${argv.join(' ')}: ${(r.stderr || '').trim()}`);
  return r.status === 0 ? r.stdout : null;
}
const say = (s) => { if (!quiet || /skipped|failed/.test(s)) console.log(s); };

const tmp = [];
try {
  const common = (git(start, ['rev-parse', '--path-format=absolute', '--git-common-dir'], {}, true) ?? '').trim();
  if (!common || path.basename(common) !== '.git') { say(`snapshot: ${start} is not in a checkout with a .git folder; none made`); process.exit(0); }
  const main = path.dirname(common);
  const idx = path.join(os.tmpdir(), `au-snapshot-${process.pid}-${Date.now()}.index`);
  tmp.push(idx);
  if (fs.existsSync(path.join(common, 'index'))) fs.copyFileSync(path.join(common, 'index'), idx);
  const env = { GIT_INDEX_FILE: idx };

  git(main, ['add', '-u'], env);
  const untracked = (git(main, ['ls-files', '--others', '--exclude-standard', '-z'], env) ?? '').split('\0').filter(Boolean);
  const take = [], skipped = [];
  for (const f of untracked) {
    let size = 0;
    try { size = fs.lstatSync(path.join(main, f)).size; } catch { continue; }
    if (size > maxBytes) skipped.push(`${f} (${(size / 1048576).toFixed(1)} MB)`); else take.push(f);
  }
  if (take.length) {
    const list = path.join(os.tmpdir(), `au-snapshot-${process.pid}-${Date.now()}.list`);
    tmp.push(list);
    fs.writeFileSync(list, take.join('\0'));
    git(main, ['add', '--pathspec-from-file', list, '--pathspec-file-nul'], env);
  }
  const tree = git(main, ['write-tree'], env).trim();
  const head = (git(main, ['rev-parse', '-q', '--verify', 'HEAD'], {}, true) ?? '').trim();
  const headTree = head ? git(main, ['rev-parse', `${head}^{tree}`]).trim() : '';
  const refs = (git(main, ['for-each-ref', '--sort=refname', '--format=%(refname)', 'refs/snapshots/']) ?? '').split('\n').filter(Boolean);
  const last = refs[refs.length - 1];
  const lastTree = last ? (git(main, ['rev-parse', `${last}^{tree}`], {}, true) ?? '').trim() : '';
  const skipLine = skipped.length ? `skipped (over ${maxBytes / 1048576} MB): ${skipped.join(', ')}` : 'skipped: none';

  if (tree === headTree || tree === lastTree) {
    say(`snapshot: none needed (the shared checkout's files equal ${tree === headTree ? 'HEAD' : last}); ${skipLine}`);
  } else {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('.', '-');
    const ref = `refs/snapshots/${stamp}-${process.pid}`;
    const changed = head ? (git(main, ['diff-tree', '-r', '--name-only', headTree, tree]) ?? '').split('\n').filter(Boolean).length : 0;
    const msg = `snapshot ${stamp} (${reason})\n\nof ${main}\nhead ${head || '(none)'}\n${changed} paths differ from HEAD; ${take.length} untracked files included\n${skipLine}\n`;
    const commit = git(main, ['commit-tree', tree, ...(head ? ['-p', head] : []), '-m', msg], IDENT).trim();
    git(main, ['update-ref', ref, commit]);
    refs.push(ref);
    say(`snapshot: ${ref} (${reason}): ${changed} paths differ from HEAD, ${take.length} untracked files included; ${skipLine}`);
  }
  for (const r of refs.slice(0, Math.max(0, refs.length - keep))) git(main, ['update-ref', '-d', r]);
} catch (e) {
  console.log(`snapshot failed: ${e?.message ?? e}`);
} finally {
  for (const f of tmp) { try { fs.rmSync(f, { force: true }); fs.rmSync(`${f}.lock`, { force: true }); } catch { /* gone */ } }
}
