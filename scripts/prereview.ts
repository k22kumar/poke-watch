// The pre-review check (task LE, D56; docs/PROCESS.md "Review"): what a script can check of a finished task branch,
// before a review round is spent on it. The conductor runs it before it asks for a review and after record fixes; the
// reviewer runs it first. It reads git and files, and changes nothing.
//   npx tsx scripts/prereview.ts <task id> [--profile <name>] [--base <commit>] [--brief <path>]
//                                [--owner-approved <path>]... [--deleted-named <path|folder/|pattern>]...
//                                [--reviewed <commit>]
// Run it in the task's worktree. It prints one line per check (ok, note or FAIL), then the facts a report quotes (the
// gate table, the scenario count, the balance rules that are on), and exits 1 when a check fails. A note is for the reviewer to read.
//   --owner-approved <path>  the brief is the owner's instruction to change this owner's path or guard file: the line
//                            becomes a note, and the reviewer checks the recorded approval (repeat for more paths)
//   --deleted-named <value>  a deleted or moved file that the brief names by a folder, a pattern, a path's tail or a
//                            name without its extension, or a test retired under D8 that the Record names: the file's
//                            path, a folder ending in /, or a pattern with * or **. The line becomes a note that lists
//                            each file, and the reviewer reads where the brief names it (repeat for more)
//   --reviewed <commit>      after an ACCEPT with record items: fail when a path that is not a record (a file under
//                            docs/, or a Markdown file) carries another patch than at that commit. The patches are the
//                            branch's own (from its merge base with main), so a clean rebase passes (F315)
// The recorded gate result (task QM6, D75): the check works out the head's inputs itself, asks the reuse rule about the run
// that holds the results (the fresh one, when the head's summary reuses it), and judges every gate's log again. So a line
// "evidence ok" means that the result is complete, valid and applicable, and nobody has to run `base` again for that.
// An option without a value is an error (exit 2): it never skips its check.
// The rules are in scripts/lib/prereview.ts (tests: tests/prereview.test.ts).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { balanceNotice } from './lib/balancenotice';
import { GATES, PROFILE_NAMES, type ProfileName } from './lib/gateprofiles';
import { checkSummary, planProfile, venvPython, type Summary } from './lib/gaterun';
import { parseRunLog } from './lib/loadstats.mjs';
import { bothPlays, branchChanges, checkFiles, earlierResults, whyNot } from './lib/reuse';
import { inputsKey, runInputs, runLogPath, treeHashes } from './lib/runcost';
import {
  addedFNumbers, allowedNotBuilt, changedPatches, claimedPaths, definedFNumbers, deletedFindings, failed, gateFacts, nonRecordPaths,
  ownerFindings, parseArgs, parseNameStatus, profilesNamed, bothPlaysAsked, reuseOf, rowState, runnerFindings, testsWithRemovals, type Finding, type GuardLib,
} from './lib/prereview';

const args = parseArgs(process.argv.slice(2));
if (args.errors.length || !args.id) {
  for (const e of args.errors) console.error(`prereview: ${e}`);
  console.error('usage: npx tsx scripts/prereview.ts <task id> [--profile <name>] [--base <commit>] [--brief <path>] [--owner-approved <path>]... [--deleted-named <path|folder/|pattern>]... [--reviewed <commit>]');
  process.exit(2);
}
const id = args.id;
const opt = (k: string): string | undefined => args.one[k];
const all = (k: string): string[] => args.many[k] ?? [];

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
const named = profilesNamed(brief, PROFILE_NAMES);
const profile = opt('--profile') ?? named[0] ?? null;
let summary: Summary | null = null;
if (!profile || !(PROFILE_NAMES as string[]).includes(profile)) say('fail', 'gates', 'no gate profile: the brief names none in its "Gate profile" part (or pass --profile)');
else {
  const others = named.filter((p) => p !== profile);
  if (others.length) say('note', 'gates', `the brief's "Gate profile" part also names ${others.join(', ')}: this check reads ${profile} only; run it again with --profile for a second profile the brief asks for`);
  const file = path.join(root, '.gates', `${head}-${profile}.json`);
  if (!fs.existsSync(file)) say('fail', 'gates', `no result for the head: run npx tsx scripts/gates.ts --profile ${profile} on ${head}`);
  else {
    const s = JSON.parse(fs.readFileSync(file, 'utf8')) as Summary;
    const bad = checkSummary(s);
    if (bad.length) say('fail', 'gates', `${path.relative(root, file)} breaks the summary's schema: ${bad[0]}`);
    else {
      summary = s;
      const r = reuseOf(s, head, allowedNotBuilt(brief, Object.keys(GATES)), profile);
      say(r.reusable ? 'ok' : 'fail', 'gates', `${path.relative(root, file)}: ${r.reusable ? 'reusable' : 'not reusable'}, ${r.why}`);
      // complete, valid, applicable: read again here, not taken from the runner (QM6)
      const ids = planProfile(profile as ProfileName).map((x) => x.id);
      const src = s.reused ? path.join(root, s.reused.file) : file;
      const source = src === file ? s : fs.existsSync(src) ? JSON.parse(fs.readFileSync(src, 'utf8')) as Summary : null;
      const shared = g('rev-parse', '--path-format=absolute', '--git-common-dir').out;
      const python = process.env.GATES_PYTHON ?? venvPython(root, shared ? path.dirname(shared) : null);
      const plays = bothPlays(branchChanges(root), bothPlaysAsked(brief));
      const inputs = runInputs(root, python, treeHashes(root).treeNoDocs);
      const why = !source ? `the fresh run's summary ${s.reused!.file} is gone` : checkSummary(source)[0]
        ?? ids.filter((x) => s.gates.find((y) => y.id === x)?.status !== source.gates.find((y) => y.id === x)?.status).map((x) => `${x}: the summary and the fresh run differ`)[0]
        ?? whyNot(root, source, { ids, inputs, bothPlays: plays.need })?.why;
      const run = s.reused ? `reused from ${s.reused.commit} (${s.reused.profile})` : 'a fresh run';
      if (why) say('fail', 'evidence', `${run}: ${why}. Run npx tsx scripts/gates.ts --profile ${profile}`);
      else say('ok', 'evidence', `${run}: all ${ids.length} gates of ${profile} are there, each log supports its status, the inputs are the head's; ${s.gates.filter((x) => x.form).map((x) => `${x.id} in its ${x.form} form (${plays.why})`).join(', ') || 'no gate with two forms'}`);
      for (const x of s.gates.filter((y) => y.verdict)) say('note', 'speed', `${x.id}: ${x.note}`);
      // what other runs said about the same files: a pass that came after a failure does not hide it (QM6)
      const log = runLogPath(root), past = earlierResults(log && fs.existsSync(log) ? parseRunLog(fs.readFileSync(log, 'utf8')) : [], inputsKey(inputs), ids);
      const where = (x: typeof past.open[number]) => `${x.id}: ${x.status} in the run of ${x.line.commit} (${x.line.profile}), on the same files`;
      for (const x of past.open) say('fail', 'earlier', `${where(x)}; nothing merges on it (docs/PROCESS.md "Gates")`);
      for (const x of past.seen) {
        if (!x.passed) say('fail', 'earlier', `${where(x)}, and it has not passed since. Find the cause, then run npx tsx scripts/gates.ts --profile ${profile}`);
        else if (!s.gates.find((y) => y.id === x.id)?.verdict) say('note', 'earlier', `${where(x)}; it passed ${x.status === 'fail' ? 'in a later run. The report says why it failed' : 'then: the report quotes the readings'}`);
      }
    }
  }
}

// ---- the owner's paths and the guards (the hook's own matcher, so the rule is written once)
// --no-renames: a moved file is a deletion and an addition, so its old path is checked too; -z: names are never quoted
const diff = parseNameStatus(g('diff', '--name-status', '--no-renames', '-z', `${base}..HEAD`).out);
const changed = diff.changed;
const lib = await import(pathToFileURL(path.join(root, '.claude', 'hooks', 'lib.mjs')).href) as GuardLib;
const claimed = claimedPaths(lib, root, changed);
const owner = claimed.owner, guards = claimed.guards;
if (!claimed.patterns) say('fail', 'owner', 'read no owner pattern from docs/OWNER_PATHS: the owner check could not run');
const section = (text: string) => { const m = text.match(/^## Owner's work\n[\s\S]*?(?=^## )/m); return m ? m[0] : ''; };
const procBase = g('show', `${base}:docs/PROCESS.md`).out, procHead = g('show', 'HEAD:docs/PROCESS.md').out;
if (section(procBase) !== section(procHead)) guards.push('docs/PROCESS.md "Owner\'s work"');
out.push(...ownerFindings(owner, guards, all('--owner-approved')));
if (claimed.patterns && !owner.length && !guards.length) say('ok', 'owner', `none of the ${changed.length} changed paths is the owner's (${claimed.patterns} patterns) or a guard`);

// ---- a change to the runner or to a gate's own check: its recorded result is the change's own word (QM6)
const own = new Map(await Promise.all(Object.values(GATES).filter((x) => !x.notBuilt && /\.(ts|mjs)$/.test(x.script ?? '') && fs.existsSync(path.join(root, x.script!))).map(async (x) => [x.id, await checkFiles(root, x)] as const)));
out.push(...runnerFindings(changed, own));

// ---- deleted files, test lines removed, baselines moved
out.push(...deletedFindings(diff.deleted.filter((f) => f !== briefPath), brief, all('--deleted-named')));
const lost = testsWithRemovals(g('diff', '--numstat', `${base}..HEAD`, '--', 'tests/').out);
if (lost.length) say('note', 'tests', `test files that lost lines (the brief must name the assertions): ${lost.map((x) => `${x.file} (-${x.removed})`).join(', ')}`);
else say('ok', 'tests', 'tests/ changes only add lines');
for (const f of changed.filter((p) => /^tests\/fixtures\/[^/]+\.json$/.test(p))) {
  say('note', 'baseline', `${f} changed in: ${lines(g('log', '--format=%h %s', `${base}..HEAD`, '--', f).out).join(' | ')}`);
}

// ---- after an ACCEPT with record items: only records changed since the reviewed commit. The branch's own patch of each
// non-record path is compared (patch ids, F315), so a clean rebase onto a moved main passes and a changed code patch fails.
const reviewed = opt('--reviewed');
if (reviewed) {
  const own = (from: string, to: string) => parseNameStatus(g('diff', '--name-status', '--no-renames', '-z', `${from}..${to}`).out).changed;
  const patchId = (from: string, to: string, f: string) => {
    const d = g('diff', '--no-renames', '--no-color', from, to, '--', f).out;
    if (!d) return '';
    const r = spawnSync('git', ['patch-id', '--stable'], { cwd: root, input: d + '\n', encoding: 'utf8' });
    return (r.stdout ?? '').split(' ')[0] || `unreadable:${f}`;
  };
  const mbReviewed = g('merge-base', 'main', reviewed).out, mbHead = g('merge-base', 'main', 'HEAD').out;
  if (!mbReviewed || !mbHead) say('fail', 'records', `no merge base of main with ${mbReviewed ? 'the head' : reviewed}: this needs a review`);
  else {
    const paths = nonRecordPaths([...new Set([...own(mbReviewed, reviewed), ...own(mbHead, 'HEAD')])]);
    const ids = (from: string, to: string) => Object.fromEntries(paths.map((f) => [f, patchId(from, to, f)]));
    const code = changedPatches(ids(mbReviewed, reviewed), ids(mbHead, 'HEAD'));
    const rebased = !g('merge-base', '--is-ancestor', reviewed, 'HEAD').ok;
    if (code.length) say('fail', 'records', `changed since the reviewed commit ${reviewed} and not a record: ${code.join(', ')}: this needs a review`);
    else say('ok', 'records', `the ${paths.length} non-record path(s) carry the patch the review read${rebased ? ` (the branch was rebased since ${reviewed}: patches compared)` : ''}; ${rebased ? 'only' : `${own(reviewed, 'HEAD').length} path(s) changed since, all`} records`);
  }
}

// ---- the ROADMAP row is in its end state on the reviewed commit, so the commit that is reviewed is the one that merges
const roadmap = g('show', 'HEAD:docs/ROADMAP.md').out;
const row = rowState(roadmap, id);
if (!row.found) say('fail', 'row', `docs/ROADMAP.md has no task row for ${id}`);
else say(row.end ? 'ok' : 'fail', 'row', `the ${id} row says "${row.status.slice(0, 60)}"${row.end ? '' : ': set it to done (or ready to play) before the review'}`);

// ---- new F-numbers are free on main and in the other worktrees (their files, so uncommitted rows count too)
const roadmapDiff = lines(g('diff', '-U0', `${base}..HEAD`, '--', 'docs/ROADMAP.md').out);
const added = roadmapDiff.filter((l) => l.startsWith('+') && !l.startsWith('+++')).map((l) => l.slice(1));
const removed = roadmapDiff.filter((l) => l.startsWith('-') && !l.startsWith('---')).map((l) => l.slice(1));
const mine = addedFNumbers(added, removed);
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
for (const l of balanceNotice(root)) console.log(`  ${l}`);
const n = out.filter((f) => f.level === 'fail').length;
console.log(failed(out) ? `\nPRE-REVIEW FAIL (${n}): fix these before the review` : '\nPRE-REVIEW PASS');
process.exitCode = failed(out) ? 1 : 0;
