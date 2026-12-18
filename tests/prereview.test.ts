// The pre-review check's rules (task LE, D56; scripts/lib/prereview.ts; docs/PROCESS.md "Review" and "Gates"): what a
// script checks of a task branch before a review round is spent on it. Invariants of the task loop, no game code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GATES, PROFILES, PROFILE_NAMES } from '../scripts/lib/gateprofiles';
import { summarize, type GateResult } from '../scripts/lib/gaterun';
import {
  allowedNotBuilt, definedFNumbers, deletedNotNamed, failed, gateFacts, newFNumbers, profileOf, reuseOf, rowState,
  testsWithRemovals,
} from '../scripts/lib/prereview';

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
  const ok = [row('typecheck', 'pass', 0)];
  assert.equal(reuseOf(summarize(headOf('abc', true), ok), 'abc', []).reusable, false, 'taken on uncommitted changes');
  assert.equal(reuseOf(summarize(headOf('abc'), [...ok, row('test', 'fail', 1)]), 'abc', ['test']).reusable, false, 'a failed gate');
  const skipped = summarize(headOf('abc'), [...ok, row('range-3d', 'skipped', null)]);
  assert.equal(reuseOf(skipped, 'abc', ['range-3d']).reusable, false, 'a skipped gate has to run: no browser is not an allowance');
  assert.match(reuseOf(skipped, 'abc', ['range-3d']).why, /skipped: range-3d/);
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
