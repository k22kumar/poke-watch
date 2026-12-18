// The pre-review check (task LE, D56; docs/PROCESS.md "Review"): what a script can check of a finished task branch,
// before a review round is spent on it. The conductor runs it before it asks for a review and after record fixes; the
// reviewer runs it first. It reads git and files, and changes nothing.
//   npx tsx scripts/prereview.ts <task id> [--profile <name>] [--base <commit>] [--brief <path>]
// Run it in the task's worktree. It prints one line per check (ok, note or FAIL), then the facts a report quotes (the
// gate table, the scenario count), and exits 1 when a check fails. A note is for the reviewer to read.
// The rules are in scripts/lib/prereview.ts (tests: tests/prereview.test.ts).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { GATES, PROFILE_NAMES } from './lib/gateprofiles';
import { checkSummary, type Summary } from './lib/gaterun';
import {
  allowedNotBuilt, definedFNumbers, deletedNotNamed, failed, gateFacts, newFNumbers, profileOf, reuseOf, rowState,
  testsWithRemovals, type Finding,
} from './lib/prereview';

const argv = process.argv.slice(2);
const opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const id = argv.find((a, i) => !a.startsWith('--') && !(argv[i - 1] ?? '').startsWith('--'));
if (!id) { console.error('usage: npx tsx scripts/prereview.ts <task id> [--profile <name>] [--base <commit>] [--brief <path>]'); process.exit(2); }

const git = (cwd: string, ...args: string[]) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); return { ok: r.status === 0, out: (r.stdout ?? '').trimEnd() }; };
const root = git(process.cwd(), 'rev-parse', '--show-toplevel').out;
if (!root) { console.error('prereview: not in a git checkout'); process.exit(2); }
const g = (...args: string[]) => git(root, ...args);
const lines = (s: string) => s.split('\n').filter(Boolean);

const out: Finding[] = [];
const say = (level: Finding['level'], check: string, text: string) => out.push({ level, check, text });

const head = g('rev-parse', '--short=12', 'HEAD').out;
const branch = g('rev-parse', '--abbrev-ref', 'HEAD').out;
const base = opt('--base') ?? g('merge-base', 'main', 'HEAD').out;

// ---- the branch holds main's tip (a review of a branch that main has moved past finds only "rebase first")
if (branch === 'main') say('fail', 'branch', 'this is main: run the check in the task\'s worktree');
else if (g('merge-base', '--is-ancestor', 'main', 'HEAD').ok) say('ok', 'branch', `${branch} at ${head} holds main (${g('rev-parse', '--short=12', 'main').out})`);
else say('fail', 'branch', `main has moved (${g('rev-list', '--count', 'HEAD..main').out} commit(s) not in ${branch}): rebase onto main and rerun the gates before the review`);

// ---- a clean worktree: the reviewed commit is what merges
const status = g('status', '--porcelain').out;
if (status) say('fail', 'clean', `uncommitted changes: ${lines(status).slice(0, 6).map((l) => l.slice(3)).join(', ')}${lines(status).length > 6 ? ', …' : ''}`);
else say('ok', 'clean', 'no uncommitted changes');

// ---- the brief (the task that completes a brief deletes it, so the base commit's copy also counts)
const briefPath = opt('--brief') ?? `docs/tasks/${id}.md`;
const briefFile = path.resolve(root, briefPath);
const brief = fs.existsSync(briefFile) ? fs.readFileSync(briefFile, 'utf8') : (g('show', `${base}:${briefPath}`).ok ? g('show', `${base}:${briefPath}`).out : '');
if (!brief) say('fail', 'brief', `${briefPath} is not in the worktree or at ${base.slice(0, 12)}`);

// ---- the gate result for the head commit, by the reuse rule
const profile = opt('--profile') ?? profileOf(brief, PROFILE_NAMES);
let summary: Summary | null = null;
if (!profile || !(PROFILE_NAMES as string[]).includes(profile)) say('fail', 'gates', 'no gate profile: the brief names none in its "Gate profile" part (or pass --profile)');
else {
  const file = path.join(root, '.gates', `${head}-${profile}.json`);
  if (!fs.existsSync(file)) say('fail', 'gates', `no result for the head: run npx tsx scripts/gates.ts --profile ${profile} on ${head}`);
  else {
    const s = JSON.parse(fs.readFileSync(file, 'utf8')) as Summary;
    const bad = checkSummary(s);
    if (bad.length) say('fail', 'gates', `${path.relative(root, file)} breaks the summary's schema: ${bad[0]}`);
    else {
      summary = s;
      const r = reuseOf(s, head, allowedNotBuilt(brief, Object.keys(GATES)));
      say(r.reusable ? 'ok' : 'fail', 'gates', `${path.relative(root, file)}: ${r.reusable ? 'reusable' : 'not reusable'}, ${r.why}`);
    }
  }
}

// ---- the owner's paths and the guards (the hook's own matcher, so the rule is written once)
const changed = lines(g('diff', '--name-only', `${base}..HEAD`).out);
const lib = await import(pathToFileURL(path.join(root, '.claude', 'hooks', 'lib.mjs')).href) as {
  ownerPatterns: (repo: string) => unknown; matchPath: (patterns: unknown, rel: string, isDir?: boolean) => unknown; GUARD_PATTERNS: unknown;
};
const named = (f: string) => brief.includes(f);
const owner = changed.filter((f) => lib.matchPath(lib.ownerPatterns(root), f));
const guards = changed.filter((f) => lib.matchPath(lib.GUARD_PATTERNS, f));
const section = (text: string) => { const m = text.match(/^## Owner's work\n[\s\S]*?(?=^## )/m); return m ? m[0] : ''; };
const procBase = g('show', `${base}:docs/PROCESS.md`).out, procHead = g('show', 'HEAD:docs/PROCESS.md').out;
if (section(procBase) !== section(procHead)) guards.push('docs/PROCESS.md "Owner\'s work"');
for (const f of owner) say(named(f) ? 'note' : 'fail', 'owner', `${f} is one of the owner's paths (docs/OWNER_PATHS)${named(f) ? '; the brief names it' : ': it needs the owner\'s approval, recorded'}`);
for (const f of guards) say(named(f) ? 'note' : 'fail', 'guards', `${f} is a guard${named(f) ? '; the brief names it' : ': only the owner\'s instruction changes it'}`);
if (!owner.length && !guards.length) say('ok', 'owner', `none of the ${changed.length} changed paths is the owner's or a guard`);

// ---- deleted files, test lines removed, baselines moved
const deleted = lines(g('diff', '--diff-filter=D', '--name-only', `${base}..HEAD`).out).filter((f) => f !== briefPath);
const unnamed = deletedNotNamed(deleted, brief);
if (unnamed.length) say('fail', 'deleted', `deleted and not named in the brief: ${unnamed.join(', ')}`);
else say('ok', 'deleted', deleted.length ? `${deleted.length} deleted file(s), each named in the brief` : 'no file deleted');
const lost = testsWithRemovals(g('diff', '--numstat', `${base}..HEAD`, '--', 'tests/').out);
if (lost.length) say('note', 'tests', `test files that lost lines (the brief must name the assertions): ${lost.map((x) => `${x.file} (-${x.removed})`).join(', ')}`);
else say('ok', 'tests', 'tests/ changes only add lines');
for (const f of changed.filter((p) => /^tests\/fixtures\/[^/]+\.json$/.test(p))) {
  say('note', 'baseline', `${f} changed in: ${lines(g('log', '--format=%h %s', `${base}..HEAD`, '--', f).out).join(' | ')}`);
}

// ---- the ROADMAP row is in its end state on the reviewed commit, so the commit that is reviewed is the one that merges
const roadmap = g('show', 'HEAD:docs/ROADMAP.md').out;
const row = rowState(roadmap, id);
if (!row.found) say('fail', 'row', `docs/ROADMAP.md has no task row for ${id}`);
else say(row.end ? 'ok' : 'fail', 'row', `the ${id} row says "${row.status.slice(0, 60)}"${row.end ? '' : ': set it to done (or ready to play) before the review'}`);

// ---- new F-numbers are free on main and in the other worktrees (their files, so uncommitted rows count too)
const added = lines(g('diff', '-U0', `${base}..HEAD`, '--', 'docs/ROADMAP.md').out).filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1));
const mine = newFNumbers(added);
if (mine.length) {
  const onMain = definedFNumbers(g('show', 'main:docs/ROADMAP.md').out);
  const clash: string[] = mine.filter((n) => onMain.has(n)).map((n) => `F${n} is on main`);
  const trees = lines(g('worktree', 'list', '--porcelain').out).filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9)).filter((d) => path.resolve(d) !== path.resolve(root));
  for (const d of trees) {
    const f = path.join(d, 'docs', 'ROADMAP.md');
    if (!fs.existsSync(f)) continue;
    const theirs = definedFNumbers(fs.readFileSync(f, 'utf8'));
    for (const n of mine) if (theirs.has(n) && !onMain.has(n)) clash.push(`F${n} is in ${path.basename(d)}`);
  }
  if (clash.length) say('fail', 'f-numbers', `${clash.join('; ')}: take the next free numbers`);
  else say('ok', 'f-numbers', `new F${mine[0]}${mine.length > 1 ? ` to F${mine[mine.length - 1]}` : ''}: free on main and in ${trees.length} other worktree(s)`);
} else say('ok', 'f-numbers', 'no new F-number');

// ---- print
const tag = { ok: 'ok  ', note: 'note', fail: 'FAIL' };
for (const f of out) console.log(`${tag[f.level]} ${f.check.padEnd(9)} ${f.text}`);
console.log('\nfacts for the report (copy them, do not retype them):');
if (summary) for (const l of gateFacts(summary, Object.values(GATES).filter((x) => x.benchmark).map((x) => x.id))) console.log(`  ${l}`);
const replays = path.join(root, 'tests', 'fixtures', 'replays.json');
if (fs.existsSync(replays)) console.log(`  replay scenarios recorded: ${Object.keys((JSON.parse(fs.readFileSync(replays, 'utf8')) as { scenarios: object }).scenarios).length}`);
console.log(`  commits ${base.slice(0, 12)}..${head}: ${g('rev-list', '--count', `${base}..HEAD`).out}; files changed: ${changed.length}`);
const n = out.filter((f) => f.level === 'fail').length;
console.log(failed(out) ? `\nPRE-REVIEW FAIL (${n}): fix these before the review` : '\nPRE-REVIEW PASS');
process.exitCode = failed(out) ? 1 : 0;
