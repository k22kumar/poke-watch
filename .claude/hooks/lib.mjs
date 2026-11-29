// Shared helpers of the guards (task AU, docs/PROCESS.md "Guards"): which checkout a path is in, and the owner's
// paths (docs/OWNER_PATHS, gitignore syntax). Plain Node, no dependencies, no git process: the hook must stay fast.
import fs from 'node:fs';
import path from 'node:path';

/**
 * The checkout that holds `p`: walk up to the first `.git` entry.
 * A `.git` folder is a main checkout (the shared checkout); a `.git` file is a linked worktree, whose
 * `gitdir: <main>/.git/worktrees/<name>` line names the main checkout.
 * @returns {{ root: string, shared: boolean, main: string | null } | null}
 */
export function repoOf(p) {
  let d = path.resolve(p);
  while (!fs.existsSync(d)) { const up = path.dirname(d); if (up === d) return null; d = up; }
  try { if (!fs.statSync(d).isDirectory()) d = path.dirname(d); } catch { return null; }
  for (;;) {
    const g = path.join(d, '.git');
    let st = null;
    try { st = fs.statSync(g); } catch { st = null; }
    if (st?.isDirectory()) return { root: d, shared: true, main: d };
    if (st?.isFile()) {
      const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(g, 'utf8'));
      const gitdir = m ? path.resolve(d, m[1].trim()) : '';
      const mark = `${path.sep}.git${path.sep}worktrees${path.sep}`, i = gitdir.lastIndexOf(mark);
      return { root: d, shared: false, main: i >= 0 ? gitdir.slice(0, i) : null };
    }
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
}

const esc = (c) => c.replace(/[.+^${}()|\\]/g, '\\$&');

/**
 * Compile gitignore-syntax lines: `#` comments, `!` negation, a trailing `/` for folders only, a `/` anywhere but the
 * end anchors the pattern at the checkout's root, `*`, `?`, `[...]` and `**`.
 * @returns {{ src: string, neg: boolean, dirOnly: boolean, re: RegExp, prefix: string | null }[]}
 */
export function compilePatterns(text, from = '') {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/(?<!\\)\s+$/, '');
    if (!line || line.startsWith('#')) continue;
    let neg = false;
    if (line.startsWith('!')) { neg = true; line = line.slice(1); }
    if (line.startsWith('\\')) line = line.slice(1);
    let dirOnly = false;
    if (line.endsWith('/')) { dirOnly = true; line = line.slice(0, -1); }
    const anchored = line.includes('/');
    if (line.startsWith('/')) line = line.slice(1);
    if (!line) continue;
    let re = '';
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '*' && line[i + 1] === '*') {
        if (line[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } else { re += '.*'; i += 1; }
      } else if (c === '*') re += '[^/]*';
      else if (c === '?') re += '[^/]';
      else if (c === '[') {
        const j = line.indexOf(']', i + 1);
        if (j > i) { re += `[${line.slice(i + 1, j).replace(/^!/, '^').replace(/\\/g, '\\\\')}]`; i = j; } else re += '\\[';
      } else if (c === '\\' && i + 1 < line.length) re += esc(line[++i]);
      else re += esc(c);
    }
    const lit = line.split(/[*?[]/)[0];
    out.push({ src: from ? `${from}: ${raw.trim()}` : raw.trim(), neg, dirOnly, re: new RegExp(`^${anchored ? '' : '(?:.*/)?'}${re}$`), prefix: anchored ? lit.replace(/\/$/, '') : null });
  }
  return out;
}

/**
 * The pattern that claims `rel` (a path relative to the checkout's root, `/`-separated), or null. As in git, the last
 * matching line wins, and a folder that matches claims everything under it.
 */
export function matchPath(patterns, rel, isDir = false) {
  const parts = rel.split('/').filter(Boolean);
  for (let k = 1; k <= parts.length; k++) {
    const cand = parts.slice(0, k).join('/'), dir = k < parts.length || isDir;
    let hit = null;
    for (const p of patterns) if ((!p.dirOnly || dir) && p.re.test(cand)) hit = p.neg ? null : p;
    if (hit) return hit;
  }
  return null;
}

/** A folder `rel` that holds a claimed path (for `rm -r <folder>`): an anchored pattern whose fixed start lies inside it. */
export function holdsClaimed(patterns, rel) {
  const r = rel.replace(/\/+$/, '');
  if (!r || r === '.') return patterns.find((p) => !p.neg) ?? null;
  return patterns.find((p) => !p.neg && p.prefix && p.prefix.startsWith(`${r}/`)) ?? null;
}

/** Paths the guards protect in every checkout, whatever docs/OWNER_PATHS says (docs/PROCESS.md stop list). */
export const GUARD_PATTERNS = compilePatterns(['/.claude/settings.json', '/.claude/hooks/', '/docs/OWNER_PATHS'].join('\n'), 'a guard file');

/** The owner's paths for a checkout: its own docs/OWNER_PATHS and the shared checkout's (the newer list after a check-in). */
export function ownerPatterns(repo) {
  const files = [...new Set([repo.root, repo.main].filter(Boolean).map((r) => path.join(r, 'docs', 'OWNER_PATHS')))];
  return files.flatMap((f) => { try { return compilePatterns(fs.readFileSync(f, 'utf8'), 'docs/OWNER_PATHS'); } catch { return []; } });
}

/**
 * Why a write to `file` needs the owner: { kind: 'owner' | 'guard', rel, pattern } or null.
 * `dir` true: the path is a folder that a command removes or moves whole.
 */
export function claimOf(file, dir = false) {
  const repo = repoOf(file);
  if (!repo) return null;
  const rel = path.relative(repo.root, path.resolve(file)).split(path.sep).join('/');
  if (rel.startsWith('..') || (!rel && !dir)) return null;
  const guard = matchPath(GUARD_PATTERNS, rel, dir) ?? (dir ? holdsClaimed(GUARD_PATTERNS, rel) : null);
  if (guard) return { kind: 'guard', rel, pattern: guard.src };
  const own = ownerPatterns(repo);
  const hit = matchPath(own, rel, dir) ?? (dir ? holdsClaimed(own, rel) : null);
  return hit ? { kind: 'owner', rel, pattern: hit.src } : null;
}
