// The generator's envelope (src/rules/envelope.ts; docs/WORLDGEN3D.md Q6, Q7, Q15b, Q17.5; task G1a): every number is
// derived from the rules, and this pins today's results (Q6d: "G1 names the margins in src/rules/ and a test pins today's
// results"). If the controller, the navmesh or the sizes change, the bands and rungs move with them and this test says so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { admitsHeight, admitsWidth, envelope, rungFaults, topFault } from '../src/rules/envelope';
import { defaultRules } from '../src/rules/defaults';

const E = envelope(defaultRules);
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;

test('envelope: the step band from the controller (Q6.2, Q6d)', () => {
  // the 0.6 m step is 12 cells: 2 under it is the walked step; the 0.62 m refusal is 12.4 cells, rounded up 13, +3
  assert.deepEqual([E.step.walkCells, E.step.wallCells], [10, 16]);
  assert.ok(near(E.step.walk, 0.5) && near(E.step.wall, 0.8));
});

test('envelope: the slope band from the navmesh and the controller (Q6.3)', () => {
  // the navmesh's 45.5° and the controller's 46° give 40° walkable and 50° blocking
  assert.deepEqual(E.slope, { walk: 40, block: 50 });
});

test('envelope: the width groups and the rungs keep the keep-away (Q7, D14)', () => {
  assert.deepEqual(E.groups, { narrow: ['tiny', 'small', 'medium'], large: ['large'], xl: ['xl'] });
  assert.deepEqual(rungFaults(E), []);
  // D14 and every number derived from the narrow rung (ROADMAP F77): 1.20 m admits the narrow group and refuses Large,
  // 0.12 m under Large's 1.32 m footprint and 0.28 m over Medium's 0.92 m
  assert.deepEqual(admitsWidth(E, E.widths.narrow), ['tiny', 'small', 'medium']);
  assert.ok(near(1.32 - E.widths.narrow, 0.12) && near(E.widths.narrow - 0.92, 0.28));
  // the Large rung (owner, 2026-11-28, ROADMAP F142): 1.60 m, 0.28 m over Large's 1.32 m and 0.16 m under Extra Large's 1.76 m
  assert.equal(E.widths.large, 1.6);
  assert.ok(near(E.widths.large - 1.32, 0.28) && near(1.76 - E.widths.large, 0.16));
  assert.deepEqual(admitsWidth(E, E.widths.large), ['tiny', 'small', 'medium', 'large']);
  assert.deepEqual(admitsWidth(E, E.widths.any), ['tiny', 'small', 'medium', 'large', 'xl']);
  assert.deepEqual(admitsHeight(E, E.heights.large), ['tiny', 'small', 'medium', 'large']);
  assert.deepEqual(admitsHeight(E, E.heights.all), ['tiny', 'small', 'medium', 'large', 'xl']);
});

test('envelope: the legal tops are ≤ 0.45, 1.40–1.45, 1.95–2.10 and ≥ 3.70 m (Q15.5 with the tilt, Q6.2)', () => {
  const legal: number[] = [];
  for (let c = 1; c <= 80; c++) if (topFault(E, c / 20) === null) legal.push(c / 20);
  const expect = [...Array.from({ length: 9 }, (_, i) => (i + 1) / 20), 1.4, 1.45, 1.95, 2, 2.05, 2.1, ...Array.from({ length: 7 }, (_, i) => (74 + i) / 20)];
  assert.deepEqual(legal, expect);
  for (const h of E.cover) assert.equal(topFault(E, h), null, `cover rung ${h}`);
  assert.match(topFault(E, 0.75)!, /dead band/, 'today\'s cover rocks');
  assert.match(topFault(E, 1.5)!, /large/, 'today\'s jump block: within 0.10 m of Large');
});

test('envelope: dressing under the lowest eye (owner, G1a answer 4) and the camera numbers (CL-Q8)', () => {
  // the shortest Tiny (0.6 × 0.92) with the smallest eye fraction (0.6): 0.3312 m; less the keep-away
  assert.ok(near(E.lowestEye, 0.3312) && near(E.dressing, 0.2312));
  assert.ok(near(E.camera.ceiling, 3.66, 0.005) && near(E.camera.shortSide, 10.18) && near(E.camera.keepOut, 9.3));
});
