#!/usr/bin/env node
// The merge lock (task AU, docs/PROCESS.md "Merge and push"): merges and docs commits on main run one at a time.
//   node .claude/hooks/lock.mjs take --who "<task id>, <what>"   exit 0 taken; 2 held by another; 3 held for over 30 min
//   node .claude/hooks/lock.mjs release --who "<same text>"      exit 0 released (or not held); 2 held by another
//   node .claude/hooks/lock.mjs status                           prints the holder, or "free"
// The lock is the folder au-merge.lock in the repository's common git folder, so every worktree sees the same one.
// A lock older than 30 minutes is reported, never broken: the owner decides.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [cmd = 'status', ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
const who = opt('--who') ?? 'unnamed session';
const cwd = path.resolve(opt('--repo') ?? process.cwd());
const STALE_MIN = 30;

const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd, encoding: 'utf8' });
if (r.status !== 0) { console.log(`lock: ${cwd} is not in a git repository`); process.exit(1); }
const dir = path.join(r.stdout.trim(), 'au-merge.lock'), info = path.join(dir, 'holder.json');
const holder = () => { try { return JSON.parse(fs.readFileSync(info, 'utf8')); } catch { return { who: '(unreadable)', at: fs.statSync(dir).mtime.toISOString() }; } };
const age = (h) => Math.round((Date.now() - Date.parse(h.at)) / 60000);
const line = (h) => `held by "${h.who}" since ${h.at} (${age(h)} min)`;

if (cmd === 'take') {
  try {
    fs.mkdirSync(dir);
    fs.writeFileSync(info, JSON.stringify({ who, at: new Date().toISOString(), pid: process.pid }) + '\n');
    console.log(`lock: taken by "${who}"`);
    process.exit(0);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    const h = holder();
    if (age(h) > STALE_MIN) { console.log(`lock: STALE, ${line(h)}. Report it to the owner; do not break it. Folder: ${dir}`); process.exit(3); }
    console.log(`lock: ${line(h)}; wait and try again`);
    process.exit(2);
  }
} else if (cmd === 'release') {
  if (!fs.existsSync(dir)) { console.log('lock: not held'); process.exit(0); }
  const h = holder();
  if (h.who !== who) { console.log(`lock: ${line(h)}; not yours ("${who}"), not released`); process.exit(2); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`lock: released by "${who}"`);
} else if (cmd === 'status') {
  console.log(fs.existsSync(dir) ? `lock: ${line(holder())}${age(holder()) > STALE_MIN ? ' (STALE)' : ''}` : 'lock: free');
} else {
  console.log('usage: node .claude/hooks/lock.mjs take|release|status [--who <text>] [--repo <dir>]');
  process.exit(1);
}
