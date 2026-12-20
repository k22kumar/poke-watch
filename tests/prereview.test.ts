// The pre-review check's rules (task LE, D56; scripts/lib/prereview.ts; docs/PROCESS.md "Review" and "Gates"): what a
// script checks of a task branch before a review round is spent on it. Invariants of the task loop, no game code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { GATES, PROFILES, PROFILE_NAMES } from '../scripts/lib/gateprofiles';
import { summarize, type GateResult } from '../scripts/lib/gaterun';
import {
  addedFNumbers, allowedNotBuilt, briefParts, changedPatches, claimedPaths, coveredBy, definedFNumbers, deletedFindings, deletedNotNamed, failed, gateFacts,
  namingText, newFNumbers, nonRecordPaths, ownerFindings, parseArgs, parseNameStatus, profileOf, profilesNamed, reuseOf,
  rowState, testsWithRemovals, type GuardLib,
} from '../scripts/lib/prereview';

const root = path.resolve(import.meta.dirname, '..');

const row = (id: string, status: GateResult['status'], exit: number | null): GateResult => ({ id, status, what: id, cmd: id, script: null, exit, wallSec: exit === null ? null : 1.5, note: `${id} note`, log: null });
const headOf = (commit: string, dirty = false) => ({ profile: 'full', commit, dirty, base: 'aaa', startedAt: '2026-12-17T00:00:00.000Z', wallSec: 12.3, jobs: 4 });

test('prereview: a gate result is reusable when its only missing gates are not built yet and the brief allows them', () => {
  const s = summarize(headOf('abc123abc123'), [row('typecheck', 'pass', 0), row('holdplay', 'not built yet', null)]);
  assert.equal(s.complete, false, 'complete keeps its meaning: a not-built gate is not a pass');
  assert.equal(reuseOf(s, 'abc123abc123', ['holdplay']).reusable, true);
  assert.match(reuseOf(s, 'abc123abc123', ['holdplay']).why, /holdplay \(not built yet, allowed by the brief\)/);
  assert.equal(reuseOf(s, 'abc123abc123', []).reusable, false, 'not allowed by the brief');
  assert.match(reuseOf(s, 'abc123abc123', []).why, /not allowed by the brief: holdplay/);
  assert.equal(reuseOf(s, 'abc123abc123f00d', ['holdplay']).reusable, true, 'a longer hash of the same commit');
  assert.equal(reuseOf(s, 'def456def456', ['holdplay']).reusable, false, 'another commit');
  const all = summarize(headOf('abc123abc123'), [row('typecheck', 'pass', 0)]);
  assert.deepEqual(reuseOf(all, 'abc123abc123', []), { reusable: true, why: 'every gate passed' });
});

test('prereview: a dirty, failed or skipped result is never reusable, whatever the brief allows', () => {
  const ok = [row('typecheck', 'pass', 0)], c = 'abc123abc123';
  assert.match(reuseOf(summarize(headOf(c, true), ok), c, []).why, /uncommitted changes/);
  assert.match(reuseOf(summarize(headOf(c), [...ok, row('test', 'fail', 1)]), c, ['test']).why, /1 gate\(s\) failed/);
  const skipped = summarize(headOf(c), [...ok, row('range-3d', 'skipped', null)]);
  assert.equal(reuseOf(skipped, c, ['range-3d']).reusable, false, 'a skipped gate has to run: no browser is not an allowance');
  assert.match(reuseOf(skipped, c, ['range-3d']).why, /skipped: range-3d/);
});

test('prereview: a result for another profile, with no gate, or with no real commit is never reusable', () => {
  const c = 'abc123abc123', ok = [row('typecheck', 'pass', 0)];
  assert.equal(reuseOf(summarize(headOf(c), ok), c, [], 'full').reusable, true, 'the profile the brief names');
  assert.match(reuseOf(summarize(headOf(c), ok), c, [], 'base').why, /for the profile full, the brief names base/);
  assert.match(reuseOf(summarize(headOf(c), []), c, []).why, /holds no gate/);
  assert.equal(reuseOf(summarize(headOf(''), ok), c, []).reusable, false, 'an empty commit matches every head by prefix');
  assert.equal(reuseOf(summarize(headOf('a'), ok), 'abc123abc123', []).reusable, false, 'a one-character commit');
});

test('prereview: the brief allows a gate only where it names it beside "not built yet"', () => {
  const ids = Object.keys(GATES);
  const brief = '## Gate profile\n\n`full`. The brief allows `holdplay` to be "not built yet".\n\n## Scope\n\nrange-3d must pass.\n';
  assert.deepEqual(allowedNotBuilt(brief, ids), ['holdplay']);
  assert.deepEqual(allowedNotBuilt('`full`. holdplay is listed.\n', ids), [], 'named, not allowed');
  assert.deepEqual(allowedNotBuilt('`full`; allowed not built yet:\nholdplay (G2b writes it)\n', ids), ['holdplay'], 'the next line counts');
  assert.deepEqual(allowedNotBuilt('perf-sim-mesh-50 may be not built yet\n', ids), ['perf-sim-mesh-50'], 'an id that holds another id matches whole');
  // every gate that is not built today is one a brief can name
  for (const g of Object.values(GATES)) if (g.notBuilt) assert.deepEqual(allowedNotBuilt(`allows ${g.id} to be not built yet`, ids), [g.id]);
});

test('prereview: the profile is the first profile name in backticks after "Gate profile"', () => {
  assert.equal(profileOf('## Scope\n`full` of things\n## Gate profile\n\n`movement`. Also run `render` once.\n', PROFILE_NAMES), 'movement');
  assert.equal(profileOf('10. **Gate profile**: the `base` profile.\n', PROFILE_NAMES), 'base');
  assert.equal(profileOf('## Gate profile\n\n`npm run check`.\n', PROFILE_NAMES), null);
  assert.equal(profileOf('no such part', PROFILE_NAMES), null);
  // the words "gate profile" in another part do not open the part (the review's probe)
  const probe = '## Scope\n\nAdd the gate to a gate profile; `base` keeps its four gates.\n\n## Gate profile\n\n`full`.\n\n## Stop conditions\n\n`render` red.\n';
  assert.equal(profileOf(probe, PROFILE_NAMES), 'full');
  assert.deepEqual(profilesNamed('## Gate profile\n\n`movement`, and `render` for item 2. Not `movement` twice.\n\n## Stop conditions\n`full`\n', PROFILE_NAMES), ['movement', 'render'], 'the others are noted for the reviewer');
  for (const p of PROFILE_NAMES) assert.ok(PROFILES[p].length, `${p} is a profile a brief can name`);
});

test('prereview: the task row must be in an end state on the reviewed commit', () => {
  const roadmap = [
    '| ID | Task | Status | Notes |', '|---|---|---|---|',
    '| LE | The loop | queued, foundation | notes |',
    '| TW1 | Walk 1 | done (2026-12-17); **the owner\'s check: not approved** | notes |',
    '| PC | Collision | **ready to play** | notes |',
    '| TW1-R | Walk 1, refined | decision | notes |',
  ].join('\n');
  assert.deepEqual(rowState(roadmap, 'LE'), { found: true, status: 'queued, foundation', end: false });
  assert.equal(rowState(roadmap, 'TW1').end, true);
  assert.equal(rowState(roadmap, 'PC').end, true, 'an experiment ends ready to play');
  assert.equal(rowState(roadmap, 'TW1-R').end, false, 'TW1-R is its own row, not TW1\'s');
  assert.equal(rowState(roadmap, 'ZZ').found, false);
});

test('prereview: new F-numbers are read from rows that open with **F<n>, never from a mention', () => {
  const added = ['- **F315. A new row** [open; LE]: text that names F12 and F300–F302.', '  a continuation line about F316', '- **F317. Another** [open]'];
  assert.deepEqual(newFNumbers(added), [315, 317]);
  assert.deepEqual([...definedFNumbers('- **F1. One**\n- see F2\n- **F3. Three**')].sort(), [1, 3]);
});

test('prereview: test files that lose lines and deleted files the brief does not name are listed', () => {
  const numstat = '12\t0\ttests/new.test.ts\n3\t7\ttests/old.test.ts\n-\t-\ttests/fixtures/shot.png\n40\t2\tsrc/sim/moves.ts';
  assert.deepEqual(testsWithRemovals(numstat), [{ file: 'tests/old.test.ts', added: 3, removed: 7 }]);
  const brief = 'Delete `scripts/old.ts` and logrest.ts.';
  assert.deepEqual(deletedNotNamed(['scripts/old.ts', 'scripts/logrest.ts', 'tools/kept.mjs'], brief), ['tools/kept.mjs']);
});

const BRIEF = [
  '# ZZ: a task', '', '1. **Type**: engineering refactor.', '',
  '## Scope', '', '1. **Remove the old tool.** Delete `tools/old.mjs`.', '2. Update `tools/README.md`.', '',
  '## Out of scope', '', '- `.claude/settings.json`, `.claude/hooks/`, `docs/OWNER_PATHS`.', '- Every assertion in `tests/gates.test.ts` as it stands.', '',
  '## Records to read', '', '- `scripts/lib/gaterun.ts`.', '',
  '## Gate profile', '', '`base`.', '',
  '## Stop conditions', '', '- A change is needed in `scripts/gates.ts`.', '',
  '## Record (2026-12-17)', '', '### What was built', '', '1. `scripts/lib/gateprofiles.ts` changed.', '',
].join('\n');

test('prereview: a brief names a file to delete only in its naming parts, never under "Out of scope", "Records to read", "Stop conditions" or its Record', () => {
  assert.deepEqual(briefParts(BRIEF).map((p) => p.title), ['', 'type', 'scope', 'out of scope', 'records to read', 'gate profile', 'stop conditions', 'record (2026-12-17)']);
  assert.ok(namingText(BRIEF).includes('tools/old.mjs') && !namingText(BRIEF).includes('gaterun') && !namingText(BRIEF).includes('What was built'), 'a deeper heading stays inside its part');
  const gone = ['tools/old.mjs', 'tests/gates.test.ts', 'scripts/lib/gaterun.ts', 'scripts/gates.ts', 'scripts/lib/gateprofiles.ts', 'README.md'];
  assert.deepEqual(deletedNotNamed(gone, BRIEF), gone.slice(1), 'named as must-stand, to read, as a stop or in the Record: not named; tools/README.md does not name README.md');
});

test('prereview: an owner\'s path or a guard file in the diff fails whatever the brief says; a moved file is checked under its old path', () => {
  // the guard named under "Out of scope" (the review's case): the brief's text never turns the FAIL into a note
  const f = ownerFindings([], ['.claude/settings.json'], []);
  assert.deepEqual(f.map((x) => x.level), ['fail']);
  assert.ok(BRIEF.includes('.claude/settings.json'), 'the brief names it, and that changes nothing');
  assert.ok(failed(ownerFindings(['content/music/adaptive/masters/a.wav'], [], [])));
  // passed by the conductor as the owner's instruction: a note the reviewer checks
  const a = ownerFindings(['content/music/adaptive/masters/a.wav'], ['.claude/hooks/guard.mjs'], ['.claude/hooks/guard.mjs']);
  assert.deepEqual(a.map((x) => x.level), ['fail', 'note']);
  assert.match(a[1].text, /the reviewer checks the recorded approval/);
  // a moved owner's file: with --no-renames git prints a D row and an A row; a rename row is read the same way
  const moved = parseNameStatus('D\tcontent/music/adaptive/masters/a.wav\nA\tscratch/a.wav\nM\tsrc/main.ts');
  assert.deepEqual(moved, { changed: ['content/music/adaptive/masters/a.wav', 'scratch/a.wav', 'src/main.ts'], deleted: ['content/music/adaptive/masters/a.wav'] });
  const renamed = parseNameStatus('R071\t.claude/hooks/guard.mjs\tscratch/guard.mjs');
  assert.deepEqual(renamed, { changed: ['.claude/hooks/guard.mjs', 'scratch/guard.mjs'], deleted: ['.claude/hooks/guard.mjs'] });
  assert.ok(failed(ownerFindings(moved.changed.filter((p) => p.startsWith('content/music/adaptive/masters/')), [], [])), 'the old path is in the changed list, so the owner check sees it');
});

test('prereview: the owner check runs the hook\'s matcher on this repository\'s docs/OWNER_PATHS, as the script does', async () => {
  // review round 2: the script passed the hook's ownerPatterns a path where it takes the checkout, read no pattern, and
  // never matched anything. This test loads the real helpers and the real list
  const lib = await import(pathToFileURL(path.join(root, '.claude', 'hooks', 'lib.mjs')).href) as GuardLib;
  const master = 'content/music/adaptive/masters/a.wav';
  const c = claimedPaths(lib, root, [master, 'src/main.ts', '.claude/hooks/guard.mjs', 'docs/OWNER_PATHS', 'docs/PROCESS.md']);
  assert.ok(c.patterns > 0, 'it read the owner\'s patterns: zero would mean the check cannot run, and the script fails on zero');
  assert.deepEqual(c.owner, [master], 'a changed owner\'s file is found');
  assert.deepEqual(c.guards, ['.claude/hooks/guard.mjs', 'docs/OWNER_PATHS'], 'the guard files are found');
  // moved away: git's -z rows with --no-renames (a D row for the old path), then the same matcher
  const moved = parseNameStatus(`D\0${master}\0A\0scratch/a.wav\0`);
  assert.deepEqual(claimedPaths(lib, root, moved.changed).owner, [master], 'a moved owner\'s file is found under its old path');
  assert.ok(failed(ownerFindings(claimedPaths(lib, root, moved.changed).owner, [], [])));
  // a checkout the hook cannot place reads no pattern, which the script reports as a failure
  assert.equal(claimedPaths({ ...lib, repoOf: () => null }, root, [master]).patterns, 0);
});

test('prereview: git\'s -z rows are read whole; a name with a non-ASCII character or a space is not quoted', () => {
  const z = 'M\0src/main.ts\0D\0content/music/adaptive/masters/Route 1 – final.wav\0R071\0tools/a.mjs\0tools/b.mjs\0A\0docs/x.md\0';
  assert.deepEqual(parseNameStatus(z), {
    changed: ['src/main.ts', 'content/music/adaptive/masters/Route 1 – final.wav', 'tools/a.mjs', 'tools/b.mjs', 'docs/x.md'],
    deleted: ['content/music/adaptive/masters/Route 1 – final.wav', 'tools/a.mjs'],
  });
  assert.deepEqual(parseNameStatus(''), { changed: [], deleted: [] });
});

test('prereview: a deletion task reaches a review: files the brief names by a folder, a pattern or a tail are passed, listed, and read by the reviewer', () => {
  // the forms the X1b briefs use (review round 2): a path's tail, a folder, a pattern, names without the extension,
  // and a test retired under D8 that the Record names
  const brief = [
    '## Scope', '', '1. Delete `world3d/tilelamps.ts`, the folder `src/overworld/`, the `hab*` and `loc*` scripts, and covercheck.', '',
    '## Record', '', 'Retired under D8: `tests/tileparity.test.ts`.', '',
  ].join('\n');
  const gone = ['src/render/world3d/tilelamps.ts', 'src/overworld/map.ts', 'src/overworld/deep/x.ts', 'scripts/habplay.ts', 'scripts/locwalk.ts', 'tools/covercheck.mjs', 'tests/tileparity.test.ts', 'src/sim/kept.ts'];
  // with no value: every form that the strict rule refuses fails, and each file is listed
  const strict = deletedFindings(gone, brief, []);
  assert.equal(strict[0].level, 'fail');
  for (const f of gone) assert.ok(strict[0].text.includes(f), `${f} is listed`);
  // the conductor passes what the brief names; the file nothing names still fails
  const passed = ['src/render/world3d/tilelamps.ts', 'src/overworld/', 'scripts/hab*', 'scripts/loc*', 'tools/covercheck.mjs', 'tests/tileparity.test.ts'];
  const f = deletedFindings(gone, brief, passed);
  assert.deepEqual(f.map((x) => x.level), ['fail', 'note']);
  assert.match(f[0].text, /no --deleted-named: src\/sim\/kept\.ts$/);
  for (const g of gone.slice(0, 7)) assert.ok(f[1].text.includes(g), `${g} is listed for the reviewer`);
  assert.match(f[1].text, /the reviewer reads where/);
  assert.deepEqual(deletedFindings(gone.slice(0, 7), brief, passed).map((x) => x.level), ['note'], 'every file covered: the check passes with a note');
  assert.deepEqual(deletedFindings([], brief, []).map((x) => x.level), ['ok']);
  // the value forms
  assert.equal(coveredBy('src/overworld/deep/x.ts', ['src/overworld/']), 'src/overworld/');
  assert.equal(coveredBy('src/overworldx/a.ts', ['src/overworld/']), null, 'a folder covers only what it holds');
  assert.equal(coveredBy('scripts/habplay.ts', ['scripts/hab*']), 'scripts/hab*');
  assert.equal(coveredBy('scripts/lib/habgrid.ts', ['scripts/hab*']), null, '* stays inside one path part');
  assert.equal(coveredBy('scripts/lib/habgrid.ts', ['scripts/**/hab*']), 'scripts/**/hab*');
  assert.equal(coveredBy('src/a.ts', ['src/a']), null, 'a path is whole');
});

test('prereview: an option without a value is an error, never a skipped check', () => {
  assert.deepEqual(parseArgs(['LE']), { id: 'LE', one: {}, many: { '--owner-approved': [], '--deleted-named': [] }, errors: [] });
  const ok = parseArgs(['LE', '--reviewed', 'eca529b', '--owner-approved', 'a', '--owner-approved', 'b', '--deleted-named', 'src/x/']);
  assert.deepEqual([ok.id, ok.one['--reviewed'], ok.many['--owner-approved'], ok.many['--deleted-named'], ok.errors], ['LE', 'eca529b', ['a', 'b'], ['src/x/'], []]);
  // --reviewed with nothing after it (an empty shell variable), with an empty value, or followed by another option
  assert.deepEqual(parseArgs(['LE', '--reviewed']).errors, ['--reviewed needs a value']);
  assert.deepEqual(parseArgs(['LE', '--reviewed', '']).errors, ['--reviewed needs a value', 'one task id, not 2: LE ']);
  assert.deepEqual(parseArgs(['LE', '--reviewed', '--profile', 'base']).errors, ['--reviewed needs a value']);
  for (const o of ['--profile', '--base', '--brief', '--owner-approved', '--deleted-named']) assert.deepEqual(parseArgs(['LE', o]).errors, [`${o} needs a value`]);
  assert.deepEqual(parseArgs(['LE', '--no-such']).errors, ['unknown option --no-such']);
  assert.deepEqual(parseArgs(['--profile', 'base']).errors, ['no task id']);
  assert.deepEqual(parseArgs(['LE', '--base', 'a', '--base', 'b']).errors, ['--base is given twice']);
});

test('prereview: a record fix after an ACCEPT changes records only', () => {
  assert.deepEqual(nonRecordPaths(['docs/ROADMAP.md', 'docs/tasks/LE.md', 'CLAUDE.md', 'tools/README.md', 'docs/looksheet/a.jpg']), []);
  assert.deepEqual(nonRecordPaths(['docs/PROCESS.md', 'src/sim/moves.ts', 'tests/a.test.ts', 'scripts/gates.ts', 'tools/cap.mjs', 'package.json', '.claude/hooks/guard.mjs', 'docs/OWNER_PATHS']),
    ['src/sim/moves.ts', 'tests/a.test.ts', 'scripts/gates.ts', 'tools/cap.mjs', 'package.json', '.claude/hooks/guard.mjs', 'docs/OWNER_PATHS']);
});

test('prereview: the facts for the report come from the summary; any failed finding fails the check', () => {
  const s = summarize(headOf('abc123abc123'), [row('test', 'pass', 0), row('perf-sim-mesh', 'pass', 0), row('holdplay', 'not built yet', null)]);
  const f = gateFacts(s, ['perf-sim-mesh']);
  assert.equal(f[0], 'profile full at abc123abc123: 2 pass, 0 fail, 0 skipped, 1 not built yet; wall 12.3 s');
  assert.match(f[2], /^perf-sim-mesh\s+reported\s+1\.5\s+perf-sim-mesh note$/, 'a benchmark is reported, not passed');
  assert.match(f[3], /^holdplay\s+not built yet\s+-\s+holdplay note$/);
  assert.equal(failed([{ level: 'ok', check: 'a', text: '' }, { level: 'note', check: 'b', text: '' }]), false);
  assert.equal(failed([{ level: 'note', check: 'b', text: '' }, { level: 'fail', check: 'c', text: '' }]), true);
});

test('gates (LE, D56): the 500-Pokémon benchmark runs once; the judged gate keeps its three repeats', () => {
  const bench = GATES['perf-sim-mesh'], real = GATES['perf-sim-mesh-50'];
  assert.ok(bench.benchmark && bench.alone, 'still a benchmark, still alone');
  assert.ok(!bench.run.includes('--repeat'), 'one raw run: nobody judges its numbers');
  assert.ok(bench.note?.some((n) => new RegExp(n, 'm').test('p50 1.396 ms  p95 1.795 ms  p99 2.094 ms  max 5.519 ms')), 'its note is the raw percentile line');
  assert.deepEqual(real.run.slice(real.run.indexOf('--repeat'), real.run.indexOf('--repeat') + 2), ['--repeat', '3'], 'the judged gate is the min of 3');
});

test('prereview: --reviewed compares the branch\'s own patches, so a clean rebase passes and a changed code patch fails (F315, CX)', () => {
  assert.deepEqual(changedPatches({ 'src/a.ts': 'p1', 'scripts/b.ts': 'p2' }, { 'src/a.ts': 'p1', 'scripts/b.ts': 'p2' }), []);
  assert.deepEqual(changedPatches({ 'src/a.ts': 'p1' }, { 'src/a.ts': 'p9' }), ['src/a.ts']);
  assert.deepEqual(changedPatches({ 'src/a.ts': 'p1' }, { 'src/a.ts': 'p1', 'src/new.ts': 'p3' }), ['src/new.ts'], 'a path the review did not see');
  assert.deepEqual(changedPatches({ 'src/a.ts': 'p1', 'src/gone.ts': 'p4' }, { 'src/a.ts': 'p1', 'src/gone.ts': '' }), ['src/gone.ts'], 'a patch dropped');

  // the whole script on a small repository: review, main moves, a clean rebase, a record fix; then a code change
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prereview-f315-'));
  try {
    const git = (...a: string[]) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
    const write = (f: string, text: string) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
    const commit = (m: string) => { git('add', '-A'); git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', m); return git('rev-parse', 'HEAD'); };
    git('init', '-q', '-b', 'main');
    write('src/a.ts', 'export const a = 1;\n'); write('src/c.ts', 'export const c = 1;\n'); write('docs/x.md', 'x\n');
    // the script reads the guards' matcher and the owner's paths of the repository it runs in
    fs.cpSync(path.join(root, '.claude/hooks'), path.join(dir, '.claude/hooks'), { recursive: true });
    write('docs/OWNER_PATHS', fs.readFileSync(path.join(root, 'docs/OWNER_PATHS'), 'utf8'));
    commit('base');
    git('checkout', '-q', '-b', 'task');
    write('src/a.ts', 'export const a = 2;\n'); write('docs/x.md', 'x\ny\n');
    const reviewed = commit('task');
    git('checkout', '-q', 'main'); write('src/c.ts', 'export const c = 2;\n'); commit('main moves');
    git('checkout', '-q', 'task'); git('-c', 'user.name=t', '-c', 'user.email=t@t', 'rebase', '-q', 'main');
    write('docs/x.md', 'x\ny\nz\n'); commit('record fix');
    const run = () => spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), path.join(root, 'scripts/prereview.ts'), 'ZZ', '--reviewed', reviewed], { cwd: dir, encoding: 'utf8' });
    const line = (r: { stdout: string; stderr: string }) => r.stdout.split('\n').find((l) => /\brecords\b/.test(l) && /reviewed|review read/.test(l)) ?? `no records line in:\n${r.stdout}\n${r.stderr}`;
    const clean = run();
    assert.match(line(clean), /^ok\b.*patch the review read.*rebased/, 'a clean rebase and a record fix pass');
    write('src/a.ts', 'export const a = 3;\n'); commit('a code change after the review');
    assert.match(line(run()), /^FAIL\b.*src\/a\.ts/, 'a changed code patch fails');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('prereview: an F-row the task closes is not a new F-number; a new row is, also one that reuses a number main has (CX)', () => {
  const closedBefore = '- **F315. The check fails** [open, tools; CX]: text', closedAfter = '- **F315. The check fails** [done: CX]: text';
  const fresh = '- **F320. A new row** [open, owner; CX]: text';
  assert.deepEqual(addedFNumbers([closedAfter, fresh], [closedBefore]), [320]);
  assert.deepEqual(addedFNumbers([closedAfter], [closedBefore]), [], 'closing F315 adds no number');
  // another task merged F320 first; this branch, rebased, keeps its own F320 row: still new, so the check fails it on main
  assert.deepEqual(addedFNumbers(['- **F320. This task takes the same number** [open]'], []), [320]);
});
