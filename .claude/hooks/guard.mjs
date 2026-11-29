#!/usr/bin/env node
// The PreToolUse guard (task AU, docs/PROCESS.md "Guards"). Claude Code pipes the tool call in as JSON on stdin; this
// prints a permission decision, or nothing to let the call go on through the normal permission rules.
//   Bash:  refuses the git commands of the stop list, everywhere or only in the shared checkout (the main checkout,
//          whose `.git` is a folder; a task worktree's `.git` is a file); asks before any git push; asks before a
//          command removes, moves or overwrites a path in docs/OWNER_PATHS or a guard file.
//   Edit, Write, MultiEdit, NotebookEdit: ask before a change to a path in docs/OWNER_PATHS, a guard file
//          (.claude/settings.json, .claude/hooks/, docs/OWNER_PATHS), or the "Owner's work" section of docs/PROCESS.md.
// It reads commands as a shell would, as far as a small parser can: quotes, `;` `&&` `||` `|`, `$( )`, backticks,
// subshells, here-documents (their text is data), `cd`, `git -C`, `env`, `bash -c` and `eval`. What it cannot see
// (a command inside a script file, an unusual spelling) is listed in docs/PROCESS.md; the written rules still apply.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { claimOf, repoOf } from './lib.mjs';

// ---------------------------------------------------------------- the shell reader

/** Split a command line into simple commands: { words, writes } (writes: the targets of `>` and `>>`). */
export function parseShell(src) {
  const segs = [];
  let i = 0;
  const heredocs = [];

  function skipHeredocBodies() {
    // at a newline: each pending here-document's body runs to its delimiter line
    while (heredocs.length) {
      const { delim, strip } = heredocs.shift();
      for (;;) {
        if (i >= src.length) return;
        let e = src.indexOf('\n', i);
        if (e < 0) e = src.length;
        const line = src.slice(i, e);
        i = e + 1;
        if ((strip ? line.replace(/^\t+/, '') : line) === delim) break;
      }
    }
  }

  function readDelimiter() {
    while (src[i] === ' ' || src[i] === '\t') i++;
    let d = '';
    while (i < src.length && !/[\s;&|()<>]/.test(src[i])) {
      const c = src[i];
      if (c === "'" || c === '"') { const e = src.indexOf(c, i + 1); d += src.slice(i + 1, e < 0 ? src.length : e); i = e < 0 ? src.length : e + 1; }
      else if (c === '\\') { d += src[i + 1] ?? ''; i += 2; }
      else { d += c; i++; }
    }
    return d;
  }

  /** read until the matching `)` (inner: true) or the end; push the simple commands found */
  function parse(inner) {
    let words = [], writes = [], cur = null, target = null; // target: 'write' | 'skip' for the next word
    const pushWord = () => {
      if (cur === null) return;
      if (target === 'write') writes.push(cur);
      else if (target !== 'skip') words.push(cur);
      target = null;
      cur = null;
    };
    const endSeg = () => { pushWord(); if (words.length || writes.length) segs.push({ words, writes }); words = []; writes = []; };
    while (i < src.length) {
      const c = src[i];
      if (c === "'") { const e = src.indexOf("'", i + 1); cur = (cur ?? '') + src.slice(i + 1, e < 0 ? src.length : e); i = e < 0 ? src.length : e + 1; continue; }
      if (c === '"') {
        i++;
        cur = cur ?? '';
        while (i < src.length && src[i] !== '"') {
          const d = src[i];
          if (d === '\\' && i + 1 < src.length) { cur += src[i + 1]; i += 2; continue; }
          if (d === '$' && src[i + 1] === '(') { i += 2; parse(true); cur += '$(…)'; continue; }
          if (d === '`') { const e = src.indexOf('`', i + 1); const body = src.slice(i + 1, e < 0 ? src.length : e); segs.push(...parseShell(body)); i = e < 0 ? src.length : e + 1; cur += '`…`'; continue; }
          cur += d;
          i++;
        }
        i++;
        continue;
      }
      if (c === '\\') { if (src[i + 1] === '\n') { i += 2; continue; } cur = (cur ?? '') + (src[i + 1] ?? ''); i += 2; continue; }
      if (c === '#' && cur === null) { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '$' && src[i + 1] === '{') { const e = src.indexOf('}', i); cur = (cur ?? '') + src.slice(i, e < 0 ? src.length : e + 1); i = e < 0 ? src.length : e + 1; continue; }
      if (c === '$' && src[i + 1] === '(') { endSeg(); i += 2; parse(true); continue; }
      if (c === '`') { endSeg(); const e = src.indexOf('`', i + 1); segs.push(...parseShell(src.slice(i + 1, e < 0 ? src.length : e))); i = e < 0 ? src.length : e + 1; continue; }
      if (c === '(') { endSeg(); i++; parse(true); continue; }
      if (c === ')') { endSeg(); i++; if (inner) return; continue; }
      if (c === '\n') { endSeg(); i++; skipHeredocBodies(); continue; }
      if ((c === '{' && cur === null && /\s/.test(src[i + 1] ?? ' ')) || (c === '}' && cur === null)) { endSeg(); i++; continue; }
      if (c === ';' || c === '&' || c === '|') {
        if (c === '&' && src[i + 1] === '>') { pushWord(); i += 2; if (src[i] === '>') i++; target = 'write'; continue; }
        endSeg(); i++; continue;
      }
      if (c === '>' || c === '<') {
        if (cur !== null && /^\d+$/.test(cur)) cur = null; // a file-descriptor number (2>)
        pushWord();
        if (c === '<' && src[i + 1] === '<' && src[i + 2] === '<') { i += 3; target = 'skip'; continue; }
        if (c === '<' && src[i + 1] === '<') { i += 2; let strip = false; if (src[i] === '-') { strip = true; i++; } heredocs.push({ delim: readDelimiter(), strip }); continue; }
        if (c === '<') { i++; target = 'skip'; continue; }
        i++;
        if (src[i] === '>' || src[i] === '|') i++;
        if (src[i] === '&') { i++; while (/\d|-/.test(src[i] ?? '')) i++; continue; } // >&2: no file
        target = 'write';
        continue;
      }
      if (c === ' ' || c === '\t') { pushWord(); i++; continue; }
      cur = (cur ?? '') + c;
      i++;
    }
    endSeg();
  }

  parse(false);
  return segs;
}

// ---------------------------------------------------------------- reading one simple command

const WRAPPERS = new Set(['command', 'exec', 'nohup', 'time', 'builtin', 'noglob']);

/** Drop assignments and wrappers (`X=1`, `env -i`, `sudo -u x`, `nice -n 5`, `xargs -0`); return the real command. */
export function unwrap(words) {
  let w = [...words];
  for (;;) {
    while (w.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0])) w.shift();
    if (!w.length) return w;
    const h = path.basename(w[0]);
    if (WRAPPERS.has(h)) { w.shift(); continue; }
    if (h === 'env') { w.shift(); while (w.length && (w[0].startsWith('-') || w[0].includes('='))) { const o = w.shift(); if (o === '-u' || o === '-C' || o === '-S') w.shift(); } continue; }
    if (h === 'sudo' || h === 'nice' || h === 'timeout' || h === 'caffeinate') {
      w.shift();
      while (w.length && w[0].startsWith('-')) { const o = w.shift(); if (/^-[ungCtDwsi]$/.test(o) && w.length) w.shift(); }
      if (h === 'timeout' && w.length && /^\d/.test(w[0])) w.shift();
      continue;
    }
    if (h === 'xargs') { w.shift(); while (w.length && w[0].startsWith('-')) { const o = w.shift(); if (/^-[nILPdEsa]$/.test(o) && w.length) w.shift(); } continue; }
    return w;
  }
}

/** Does a short-option cluster (`-fd`, `-am`) hold `letter` before any letter that takes a value? */
const cluster = (a, letter, valued = '') => {
  if (!/^-[A-Za-z]+$/.test(a)) return false;
  for (const ch of a.slice(1)) { if (ch === letter) return true; if (valued.includes(ch)) return false; }
  return false;
};

/** git's own options before the subcommand; returns the checkout it acts on and the rest */
export function readGit(words, cwd) {
  let dir = cwd, gitDir = null, k = 1;
  while (k < words.length && words[k].startsWith('-')) {
    const o = words[k];
    if (o === '-C') { dir = path.resolve(dir, words[k + 1] ?? '.'); k += 2; continue; }
    if (o === '--work-tree' || o === '--git-dir') { const v = path.resolve(dir, words[k + 1] ?? '.'); if (o === '--work-tree') dir = v; else gitDir = v; k += 2; continue; }
    if (o.startsWith('--work-tree=')) { dir = path.resolve(dir, o.slice(12)); k++; continue; }
    if (o.startsWith('--git-dir=')) { gitDir = path.resolve(dir, o.slice(10)); k++; continue; }
    if (o === '-c' || o === '--namespace' || o === '--exec-path' || o === '--config-env') { k += 2; continue; }
    k++;
  }
  let shared;
  if (gitDir) shared = !/[\\/]\.git[\\/]worktrees[\\/]/.test(gitDir + path.sep) && path.basename(gitDir) === '.git';
  else shared = repoOf(dir)?.shared ?? false;
  return { dir, shared, sub: words[k] ?? '', args: words.slice(k + 1) };
}

/** The rules for one git command: [] or a list of { decision, why } */
export function gitRules({ sub, args, shared }) {
  const out = [];
  const has = (...names) => args.some((a) => names.includes(a));
  const deny = (why) => out.push({ decision: 'deny', why });
  const ask = (why) => out.push({ decision: 'ask', why });
  const here = shared ? 'in the shared checkout' : '';
  switch (sub) {
    case 'clean':
      deny('git clean deletes untracked files, which may be the owner\'s (refused everywhere; docs/PROCESS.md "Owner\'s work")');
      break;
    case 'push': {
      const force = has('--force', '--force-with-lease', '--force-if-includes', '--mirror') || args.some((a) => a.startsWith('--force-with-lease=') || cluster(a, 'f', 'o'))
        || args.filter((a) => !a.startsWith('-')).slice(1).some((a) => a.startsWith('+'));
      if (force) deny('a forced push is refused everywhere (docs/PROCESS.md "Merge and push")');
      else ask('every push asks the owner: pushing main deploys the live site (D17)');
      break;
    }
    case 'worktree':
      if (args[0] === 'prune') deny('git worktree prune can drop another session\'s worktree (refused everywhere)');
      if (args[0] === 'remove' && args.some((a) => a === '--force' || cluster(a, 'f'))) deny('git worktree remove --force discards a worktree\'s changes (refused everywhere; remove a worktree only when its git status is empty)');
      break;
    case 'stash':
      if (args[0] === 'drop' || args[0] === 'clear') deny('git stash drop and clear destroy stashed work (refused everywhere)');
      else if (shared && !['list', 'show'].includes(args[0])) deny('git stash moves working files away (refused in the shared checkout)');
      break;
    case 'branch': {
      const del = has('-d', '--delete') || args.some((a) => cluster(a, 'd')), force = has('-f', '--force') || args.some((a) => cluster(a, 'f'));
      if (has('-D') || args.some((a) => cluster(a, 'D')) || (del && force)) deny('git branch -D deletes an unmerged branch (refused everywhere; use git branch -d, or tag archive/<id> first)');
      break;
    }
    case 'update-ref':
      if (args.some((a) => a.startsWith('refs/snapshots/'))) deny('the snapshots under refs/snapshots/ are written and pruned only by .claude/hooks/snapshot.mjs');
      break;
    case 'tag':
      if ((has('-d', '--delete', '-f', '--force') || args.some((a) => cluster(a, 'd') || cluster(a, 'f'))) && args.some((a) => a.startsWith('archive/'))) deny('archive/<id> tags are the record of dropped work; they are never moved or deleted');
      break;
    case 'reset':
      if (shared && has('--hard', '--merge', '--keep')) deny(`git reset --hard rewrites working files ${here} (refused; work in your task worktree)`);
      break;
    case 'checkout':
    case 'switch':
      if (shared && args.length) deny(`git ${sub} rewrites working files or switches the branch ${here} (refused; never switch branches there, and use your task worktree)`);
      break;
    case 'restore': {
      const staged = has('--staged') || args.some((a) => cluster(a, 'S', 's')), tree = has('--worktree') || args.some((a) => cluster(a, 'W', 's'));
      if (shared && (!staged || tree)) deny(`git restore of working files ${here} is refused (git restore --staged alone is allowed)`);
      break;
    }
    case 'add':
      if (shared && (has('-A', '--all', '-u', '--update', '--no-ignore-removal') || args.some((a) => cluster(a, 'A') || cluster(a, 'u') || ['.', './', ':/', ':(top)', '*'].includes(a) || (!a.startsWith('-') && a.includes('*')))))
        deny(`git add -A, -u, . or a wildcard ${here} could commit the owner's files: add each path by name (docs/PROCESS.md "Owner's work")`);
      break;
    case 'commit':
      if (shared && (has('--all') || args.some((a) => cluster(a, 'a', 'mFcCt')))) deny(`git commit -a ${here} could commit the owner's files: add each path by name (docs/PROCESS.md "Owner's work")`);
      break;
    case 'rebase':
      if (shared) deny(`git rebase ${here} rewrites main and its working files (refused; rebase a task branch in its worktree)`);
      break;
    default:
  }
  return out;
}

const FILE_TOOLS = { rm: 'all', unlink: 'all', rmdir: 'all', mv: 'all', truncate: 'all', shred: 'all', cp: 'last', install: 'last', ln: 'last', tee: 'all', dd: 'of' };

/** The paths a command removes, moves or overwrites: [{ path, dir }] */
export function writtenPaths(words, writes, cwd) {
  const out = writes.map((w) => ({ path: path.resolve(cwd, w), dir: false }));
  const h = path.basename(words[0] ?? '');
  const ops = words.slice(1).filter((a) => !a.startsWith('-'));
  const rec = words.slice(1).some((a) => /^-[A-Za-z]*[rR]/.test(a) || a === '--recursive');
  if (h === 'git' && words.length > 1) {
    const g = readGit(words, cwd);
    if (g.sub === 'rm' || g.sub === 'mv') for (const a of g.args.filter((x) => !x.startsWith('-'))) out.push({ path: path.resolve(g.dir, a), dir: true });
    return out;
  }
  if (h === 'sed' && words.some((a) => /^-[A-Za-z]*i/.test(a) || a.startsWith('--in-place'))) {
    const files = words.slice(1).filter((a) => !a.startsWith('-'));
    const hasE = words.some((a) => a === '-e' || a === '-f');
    for (const f of files.slice(hasE ? 0 : 1)) out.push({ path: path.resolve(cwd, f), dir: false });
    return out;
  }
  const mode = FILE_TOOLS[h];
  if (!mode) return out;
  if (mode === 'all') for (const a of ops) out.push({ path: path.resolve(cwd, a), dir: h === 'rm' ? rec || h === 'rmdir' : h === 'mv' || h === 'rmdir' });
  if (mode === 'last' && ops.length > 1) out.push({ path: path.resolve(cwd, ops[ops.length - 1]), dir: rec });
  if (h === 'mv' && ops.length > 1) out.push({ path: path.resolve(cwd, ops[ops.length - 1]), dir: false });
  if (mode === 'of') for (const a of words) if (a.startsWith('of=')) out.push({ path: path.resolve(cwd, a.slice(3)), dir: false });
  return out;
}

const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);

/** Every decision for a Bash command line run from `cwd`. */
export function judgeCommand(command, cwd, depth = 0) {
  const out = [];
  if (depth > 4) return out;
  let dir = cwd;
  for (const seg of parseShell(command)) {
    const words = unwrap(seg.words);
    const h = path.basename(words[0] ?? '');
    for (const w of writtenPaths(words, seg.writes, dir)) {
      const c = claimOf(w.path, w.dir);
      if (c) out.push({ decision: 'ask', why: c.kind === 'guard' ? `${c.rel} is a guard file (${c.pattern}); a change to it is the owner's to approve (docs/PROCESS.md stop list)` : `${c.rel} is the owner's (${c.pattern}); removing, moving or overwriting it needs the owner's approval for this file (D23)` });
    }
    if (!words.length) continue;
    if (h === 'cd' || h === 'pushd') { const t = words.find((a, k) => k > 0 && !a.startsWith('-')); dir = t === undefined ? os.homedir() : path.resolve(dir, t.replace(/^~(?=\/|$)/, os.homedir())); continue; }
    if (SHELLS.has(h)) { const k = words.findIndex((a, n) => n > 0 && /^-[A-Za-z]*c$/.test(a)); if (k > 0 && words[k + 1] !== undefined) out.push(...judgeCommand(words[k + 1], dir, depth + 1)); continue; }
    if (h === 'eval') { out.push(...judgeCommand(words.slice(1).join(' '), dir, depth + 1)); continue; }
    if (h === 'git') out.push(...gitRules(readGit(words, dir)));
  }
  return out;
}

/** The "Owner's work" section of docs/PROCESS.md: from its heading to the next `## ` heading. */
export const ownerSection = (text) => { const m = /^## Owner's work[^\n]*\n[\s\S]*?(?=^## |(?![\s\S]))/m.exec(text ?? ''); return m ? m[0] : ''; };

/** Every decision for a file tool's call. */
export function judgeFile(tool, input) {
  const file = input.file_path ?? input.notebook_path;
  if (!file) return [];
  const out = [];
  const c = claimOf(file, false);
  if (c) out.push({ decision: 'ask', why: c.kind === 'guard' ? `${c.rel} is a guard file; a change to it is the owner's to approve (docs/PROCESS.md stop list)` : `${c.rel} is the owner's (${c.pattern}); a change needs the owner's approval for this file (D23)` });
  const repo = repoOf(file);
  if (repo && path.relative(repo.root, path.resolve(file)).split(path.sep).join('/') === 'docs/PROCESS.md') {
    let before = '';
    try { before = fs.readFileSync(file, 'utf8'); } catch { before = ''; }
    let after = before;
    const apply = (old, neu, all) => { if (old === undefined) return; after = all ? after.split(old).join(neu ?? '') : after.replace(old, () => neu ?? ''); };
    if (tool === 'Write') after = input.content ?? '';
    else if (tool === 'Edit') apply(input.old_string, input.new_string, input.replace_all);
    else if (tool === 'MultiEdit') for (const e of input.edits ?? []) apply(e.old_string, e.new_string, e.replace_all);
    if (ownerSection(before) !== ownerSection(after)) out.push({ decision: 'ask', why: 'this changes the "Owner\'s work" section of docs/PROCESS.md, which is the owner\'s to approve (docs/PROCESS.md stop list)' });
  }
  return out;
}

/** The hook's answer for one tool call: { decision, reason } or null (no opinion). */
export function decide(input) {
  const tool = input.tool_name, ti = input.tool_input ?? {};
  let all = [];
  if (tool === 'Bash' && typeof ti.command === 'string') all = judgeCommand(ti.command, input.cwd ?? process.cwd());
  else if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) all = judgeFile(tool, ti);
  const pick = (d) => [...new Set(all.filter((x) => x.decision === d).map((x) => x.why))];
  if (pick('deny').length) return { decision: 'deny', reason: `Refused by the AU guard: ${pick('deny').join('; ')}.` };
  if (pick('ask').length) return { decision: 'ask', reason: `AU guard: ${pick('ask').join('; ')}.` };
  return null;
}

// ---------------------------------------------------------------- the hook

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('guard.mjs')) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => { raw += d; });
  process.stdin.on('end', () => {
    let input = {};
    try {
      input = JSON.parse(raw || '{}');
      const r = decide(input);
      if (r) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: r.decision, permissionDecisionReason: r.reason } }) + '\n');
    } catch (e) {
      // fail towards asking for anything that names git; let the rest through
      process.stderr.write(`AU guard error: ${e?.stack ?? e}\n`);
      if (/\bgit\b/.test(JSON.stringify(input.tool_input ?? raw))) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `AU guard could not read this call (${e?.message ?? e}); asking instead.` } }) + '\n');
    }
  });
}
