// The 3D range's readability lints as gates (task G1b; scripts/lib/rangelint.ts; docs/WORLDGEN3D.md Q12(d) class F,
// Q15.8, Q16.7, Q18.6, Q23.3): headless, on the generated range at its fixed hour with the shipped profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AFFORDANCE_KNOWN, affordance, camouflage, concealment, phantomCover, rangeLintCtx, topSide } from '../scripts/lib/rangelint';

const C = rangeLintCtx();

test('range lint: every exposed top reads apart from its sides (mark 1, ΔL* ≥ 12), muted variants included', () => {
  const r = topSide(C);
  assert.ok(r.rows.some((x) => x.top === 'endgrain'), 'endgrain is linted');
  assert.ok(r.rows.some((x) => x.variant === 'muted'), 'a waiting station\'s muted surfaces are linted');
  assert.deepEqual(r.rows.filter((x) => !x.pass), []);
});

test('range lint: the affordance groups the range draws read apart, the known pairs by identity', () => {
  const r = affordance(C);
  assert.deepEqual(r.rows.filter((x) => !x.pass).map((x) => `${x.a}|${x.b}`), AFFORDANCE_KNOWN, 'the failing pairs are exactly the known ones');
  assert.ok(r.rows.some((x) => x.a === 'walkable' && x.b === 'station cue' && x.pass), 'the station plate reads apart from the ground');
  assert.deepEqual(r.notDrawn, ['hazard', 'climbable'], 'the groups the range does not draw yet (ROADMAP F155)');
});

test('range lint: no range target or featured hero is camouflaged against a role it can stand before', () => {
  const r = camouflage(C);
  assert.ok(r.rows.length >= r.species.length * 10, 'every species against every role');
  assert.deepEqual(r.rows.filter((x) => !x.pass), []);
});

test('range lint: phantom cover: every gameplay-tier and kit piece is drawn within its tolerance of its proxy', () => {
  const r = phantomCover(C);
  assert.ok(r.rows.length >= 140);
  assert.deepEqual(r.rows.filter((x) => !x.pass), []);
});

test('range lint: phantom concealment: what hides a body on screen blocks sight in the sim, and dressing hides nothing', () => {
  const r = concealment(C);
  assert.ok(r.pairs > 5000 && r.hiddenDrawn > 0, 'the lint sampled bodies the world does hide');
  assert.equal(r.phantom, 0, r.examples.join('\n'));
  assert.equal(r.dressingCovers, 0);
});
