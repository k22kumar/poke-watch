// The fit measure (task SH1; docs/SHAPES.md section 4): signed distances by gameplay function on known shapes, and the
// tolerance formula with a test-local rules object (its own shares, ceilings, cap and floor: no value of
// src/rules/worldshapes.ts is pinned here, D22).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ShapeRules } from '../src/rules/worldshapes';
import { FIT_FUNCTIONS, fitMeasure, tolerance, type FitBodies } from '../src/world/shapes/fit';
import { generate } from '../src/world/shapes/generators';
import { ownTriangles, type Part } from '../src/world/shapes/parts';

const R: ShapeRules = {
  budget: { partsPerObject: 8, pointsPerPart: 32, meshesPerMap: 4, trisPerMesh: 256 },
  fit: { step: 0.1, reach: 0.4, ring: 8, view: 3, share: { standOn: 0.1, walkAgainst: 0.2, seePast: 0.1 }, scale: 0.03, ceiling: { standOn: 0.04, walkAgainst: 0.07, takeCover: 0.06, shootPast: 0.06 }, cap: 0.2, floor: 0.01 },
  small: { height: 0.08, thick: 0.12 },
};
const BODIES: FitBodies = { standHeight: 0.6, radius: 0.3, coverRoom: 0.05, reach: 1.5, heights: [0.3, 0.9], walkNy: 0.7 };
const CELL = 0.05;
const BOX: Part = { form: 'box', min: [-20, 0, -12], max: [20, 24, 12] }; // 2.0 × 1.2 × 1.2 m

test('fit: a part against itself reads 0 for every function', () => {
  for (const parts of [[BOX], generate('rock', { w: 32, d: 40, h: 30, lean: 4 }, 3), [{ ...BOX, yaw: 0.4 } as Part]]) {
    const f = fitMeasure(parts, { offset: 0 }, BODIES, R, CELL);
    for (const fn of FIT_FUNCTIONS) {
      assert.ok(f[fn].d.length > 0, `${fn}: sampled`);
      assert.ok(f[fn].worst < 1e-9, `${fn}: worst ${f[fn].worst}`);
      assert.equal(f[fn].pass, true, fn);
    }
  }
});

test('fit: a part drawn 0.06 m larger reads −0.06 m on walk against, take cover and stand on', () => {
  const f = fitMeasure([BOX], { offset: 0.06 }, BODIES, R, CELL);
  for (const fn of ['walkAgainst', 'takeCover', 'standOn'] as const) {
    assert.ok(f[fn].d.length > 0, fn);
    for (const d of f[fn].d) assert.ok(Math.abs(d + 0.06) < 1e-9, `${fn}: ${d}`);
  }
  assert.ok(f.shootPast.d.every((d) => d < 0), 'every shot meets the drawing first');
  assert.ok(f.seePast.worst > 0, 'some sight lines grazing the box answer differently');
});

test('fit: a part drawn smaller reads positive (an invisible obstruction); a drawn mesh is measured the same as the offset form', () => {
  const f = fitMeasure([BOX], { offset: -0.04 }, BODIES, R, CELL);
  for (const d of f.walkAgainst.d) assert.ok(Math.abs(d - 0.04) < 1e-9, `${d}`);
  const s = ownTriangles(BOX), soup = { pos: s.pos.map((v) => v * CELL), tris: s.tris };
  const m = fitMeasure([BOX], { soup }, BODIES, R, CELL);
  for (const fn of FIT_FUNCTIONS) assert.ok(m[fn].worst < 1e-9, `${fn}: ${m[fn].worst}`);
});

test('fit: the tolerance is the smallest of the size, scale and ceiling terms, under the cap and over the floor', () => {
  // size terms: stand 0.1 × 0.6 = 0.06; walk 0.2 × 0.3 = 0.06; cover 0.05. Scale: 0.03 × size.
  assert.ok(Math.abs(tolerance('standOn', 10, BODIES, R) - 0.04) < 1e-12, 'the ceiling (0.04) under size 0.06 and scale 0.30');
  assert.ok(Math.abs(tolerance('standOn', 1, BODIES, R) - 0.03) < 1e-12, 'the scale term (0.03) under the ceiling');
  assert.ok(Math.abs(tolerance('walkAgainst', 10, BODIES, R) - 0.06) < 1e-12, 'the size term (0.06) under the ceiling 0.07');
  assert.ok(Math.abs(tolerance('takeCover', 10, BODIES, R) - 0.05) < 1e-12, 'the cover room');
  assert.ok(Math.abs(tolerance('shootPast', 10, { ...BODIES, coverRoom: 0.5 }, R) - 0.06) < 1e-12, 'the shoot-past ceiling');
  assert.ok(Math.abs(tolerance('walkAgainst', 10, BODIES, { ...R, fit: { ...R.fit, cap: 0.02 } }) - 0.02) < 1e-12, 'the cap');
  assert.ok(Math.abs(tolerance('standOn', 0.1, BODIES, R) - 0.01) < 1e-12, 'the floor over a scale term of 0.003');
  assert.ok(Math.abs(tolerance('takeCover', 10, { ...BODIES, coverRoom: -0.1 }, R) - 0.01) < 1e-12, 'the floor over a negative cover room');
  assert.equal(tolerance('seePast', 10, BODIES, R), 0.1, 'see past is a share');
});

test('fit: the report passes within the tolerance and fails beyond it', () => {
  const near = fitMeasure([BOX], { offset: 0.02 }, BODIES, R, CELL), far = fitMeasure([BOX], { offset: 0.09 }, BODIES, R, CELL);
  assert.equal(near.walkAgainst.pass, true);
  assert.equal(far.walkAgainst.pass, false);
  assert.ok(Math.abs(far.walkAgainst.worst - 0.09) < 1e-9);
});
