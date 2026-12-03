// The shape system's geometry library (task SH1; docs/SHAPES.md 3, 4.3): the exact hull, the part forms and their
// triangles, the closed-mesh check, the inside runs, the generators, the form choice and the small-part rule. Budgets
// come from a test-local rules object where a test is about the check itself; the generator test reads the shipped
// budget (the constraint the generators must meet), never pins it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dcos, dsin } from '../src/core/detmath';
import { SHAPE_RULES, type ShapeRules } from '../src/rules/worldshapes';
import { budgetReport, chooseForm, smallParts } from '../src/world/shapes/forms';
import { GENERATORS, generate } from '../src/world/shapes/generators';
import { convexHull, hullColumn, HullError, type P3 } from '../src/world/shapes/hull';
import { closedMesh, insideRuns, meshBudget } from '../src/world/shapes/mesh';
import { BOX_TRIS, boxCorners, ownTriangles, worldTriangles, worldTriangles64, type Part } from '../src/world/shapes/parts';
import { ARCH, archMesh, GEN_CASES, printCases } from './fixtures/shapecases';

/** a test-local rules object: its own budgets and terms, not the tunables' values */
const R: ShapeRules = {
  budget: { partsPerObject: 3, pointsPerPart: 10, meshesPerMap: 2, trisPerMesh: 40 },
  fit: { step: 0.1, reach: 0.4, ring: 8, view: 3, share: { standOn: 0.1, walkAgainst: 0.2, seePast: 0.1 }, scale: 0.03, ceiling: { standOn: 0.04, walkAgainst: 0.07, takeCover: 0.06, shootPast: 0.06 }, cap: 0.2, floor: 0.01 },
  small: { height: 0.08, thick: 0.12 },
};

const cube = (s: number): P3[] => [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [q & 1 ? s : 0, q & 2 ? s : 0, q & 4 ? s : 0]);

/** six times the signed volume of a closed soup (floats) */
function vol6(pos: ArrayLike<number>, tris: ArrayLike<number>): number {
  let v = 0;
  for (let t = 0; t < tris.length; t += 3) {
    const a = 3 * tris[t], b = 3 * tris[t + 1], c = 3 * tris[t + 2];
    v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  return v;
}

/** every hull face's normal points away from every hull point not on it, and every input point satisfies every plane */
function assertHullOutward(input: P3[]) {
  const h = convexHull(input);
  for (let t = 0; t < h.tris.length; t += 3) {
    const [a, b, c] = [h.pts[h.tris[t]], h.pts[h.tris[t + 1]], h.pts[h.tris[t + 2]]];
    const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    for (const p of input) assert.ok(n[0] * (p[0] - a[0]) + n[1] * (p[1] - a[1]) + n[2] * (p[2] - a[2]) <= 0, `face ${t / 3} faces inward`);
  }
  for (const p of input) for (const { n, d } of h.planes) assert.ok(n[0] * p[0] + n[1] * p[1] + n[2] * p[2] <= d);
  assert.ok(closedMesh(h, SHAPE_RULES).ok || h.tris.length / 3 > SHAPE_RULES.budget.trisPerMesh, 'the hull is closed and outward');
  return h;
}

// ---- the hull --------------------------------------------------------------------------------------------------------

test('hull: known solids (a cube, a wedge, a tetrahedron, a rock) come out closed and outward with their exact vertices', () => {
  const c = assertHullOutward([...cube(10), [5, 5, 5], [5, 0, 5], [0, 5, 10]]); // an inside point, a face point, an edge point
  assert.equal(c.pts.length, 8);
  assert.equal(c.tris.length / 3, 12);
  assert.equal(c.planes.length, 6);
  const w = assertHullOutward([[0, 0, 0], [10, 0, 0], [0, 0, 20], [10, 0, 20], [0, 6, 20], [10, 6, 20]]);
  assert.equal(w.pts.length, 6);
  assert.equal(w.planes.length, 5);
  assert.equal(w.tris.length / 3, 8);
  const t = assertHullOutward([[0, 0, 0], [7, 0, 0], [0, 7, 0], [0, 0, 7]]);
  assert.equal(t.pts.length, 4);
  assert.equal(t.tris.length / 3, 4);
  const rock = generate('rock', { w: 32, d: 40, h: 30 }, 11)[0];
  assert.equal(rock.form, 'convex');
  assertHullOutward((rock as Extract<Part, { form: 'convex' }>).pts);
  assert.equal(c.pts.every((p) => p.every(Number.isInteger)), true);
});

test('hull: the input order does not change the hull', () => {
  const pts: P3[] = generate('rock', { w: 32, d: 40, h: 30 }, 5)[0].form === 'convex' ? (generate('rock', { w: 32, d: 40, h: 30 }, 5)[0] as { pts: P3[] }).pts : [];
  const fwd = convexHull(pts), rev = convexHull([...pts].reverse()), rot = convexHull([...pts.slice(5), ...pts.slice(0, 5)]);
  assert.deepEqual(rev, fwd);
  assert.deepEqual(rot, fwd);
});

test('hull: coplanar, collinear, too few and off-lattice inputs are refused with their reason', () => {
  const reason = (pts: number[][]) => { try { convexHull(pts); return 'none'; } catch (e) { assert.ok(e instanceof HullError); return e.reason; } };
  assert.equal(reason([[0, 0, 0], [1, 0, 0], [0, 1, 0]]), 'too-few');
  assert.equal(reason([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]]), 'too-few');
  assert.equal(reason([[0, 0, 0], [4, 0, 0], [0, 0, 4], [4, 0, 4], [2, 0, 9]]), 'coplanar');
  assert.equal(reason([[0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 3, 3], [5, 5, 5]]), 'coplanar');
  assert.equal(reason([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 0.5]]), 'off-lattice');
  assert.equal(reason([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1e9]]), 'out-of-range');
});

test('hull: the column section of a cube is its full height inside, nothing outside', () => {
  const h = convexHull(cube(10));
  assert.deepEqual(hullColumn(h, 5, 5), [0, 10]);
  assert.deepEqual(hullColumn(h, 0, 10), [0, 10]);
  assert.equal(hullColumn(h, 11, 5), null);
});

// ---- the part forms ------------------------------------------------------------------------------------------------

test('parts: a box\'s twelve triangles are closed and outward; a turned box keeps its size and its winding', () => {
  const box: Part = { form: 'box', min: [0, 0, 0], max: [10, 4, 6] };
  assert.ok(closedMesh({ pts: boxCorners(box) as P3[], tris: [...BOX_TRIS] }, SHAPE_RULES).ok);
  const turned: Part = { form: 'box', min: [0, 0, 0], max: [10, 4, 6], yaw: 0.5 };
  const s = ownTriangles(turned);
  assert.ok(Math.abs(vol6(s.pos, s.tris) - 6 * 240) < 1e-9, 'the volume of a turned box equals the axis box\'s');
  const C = boxCorners(turned);
  assert.ok(Math.abs(Math.hypot(C[1][0] - C[0][0], C[1][2] - C[0][2]) - 10) < 1e-12, 'the turned x edge keeps its length');
  assert.ok(Math.abs((C[0][0] + C[7][0]) / 2 - 5) < 1e-12 && Math.abs((C[0][2] + C[7][2]) / 2 - 3) < 1e-12, 'it turns about its plan centre');
});

test('parts: a pose moves, turns (detmath) and scales a part, and keeps the winding outward', () => {
  const box: Part = { form: 'box', min: [0, 0, 0], max: [20, 10, 10] };
  const w = worldTriangles(box, { at: [100, -40], yaw: 0 }, 0.05);
  assert.deepEqual(w.pos.slice(0, 3), [5, 0, -2]);
  const yaw = 0.9, t = worldTriangles(box, { at: [100, -40], yaw }, 0.05);
  // corner 1 (20, 0, 0) turned: (100 + 20 cos, 0, −40 + 20 sin) × 0.05
  assert.deepEqual(t.pos.slice(3, 6), [(100 + 20 * dcos(yaw)) * 0.05, 0, (-40 + 20 * dsin(yaw)) * 0.05]);
  assert.ok(vol6(t.pos, t.tris) > 0);
  assert.ok(Math.abs(vol6(t.pos, t.tris) - vol6(w.pos, w.tris)) < 1e-12);
  const f = worldTriangles64(box, { at: [100, -40], yaw }, 0.05);
  assert.ok(f instanceof Float64Array && f.length === 12 * 9);
  assert.deepEqual(Array.from(f.slice(0, 3)), t.pos.slice(3 * t.tris[0], 3 * t.tris[0] + 3));
});

// ---- the closed mesh and the inside runs -----------------------------------------------------------------------------

test('mesh: the U arch is closed and outward; one triangle removed, it is refused; reversed, it is inward', () => {
  const m = archMesh();
  assert.deepEqual(closedMesh(m, SHAPE_RULES), { ok: true, failures: [] });
  const open = closedMesh({ pts: m.pts, tris: m.tris.slice(3) }, SHAPE_RULES);
  assert.equal(open.ok, false);
  assert.equal(open.failures[0].reason, 'open');
  const rev: number[] = [];
  for (let t = 0; t < m.tris.length; t += 3) rev.push(m.tris[t], m.tris[t + 2], m.tris[t + 1]);
  assert.equal(closedMesh({ pts: m.pts, tris: rev }, SHAPE_RULES).failures[0].reason, 'inward');
  assert.equal(closedMesh({ pts: m.pts, tris: [...m.tris, 0, 0, 1] }, SHAPE_RULES).ok, false);
});

test('mesh: the exact-mesh budget refuses a mesh over its triangles and a map over its count (test-local budget)', () => {
  const m = archMesh(); // 28 triangles
  assert.equal(closedMesh(m, R).ok, true);
  assert.equal(closedMesh(m, { ...R, budget: { ...R.budget, trisPerMesh: 27 } }).failures[0].reason, 'over-budget');
  assert.equal(meshBudget([m, m], R).ok, true);
  assert.equal(meshBudget([m, m, m], R).ok, false);
});

test('inside runs: the U arch\'s legs run floor to top, the lintel runs clear to top, the space under it is clear', () => {
  const { pts, tris } = archMesh(), pos = pts.flat();
  const legX = ARCH.x0 + ARCH.leg / 2, midX = (ARCH.x0 + ARCH.x1) / 2;
  assert.deepEqual(insideRuns(pos, tris, legX, 0), [[-1, ARCH.top]]);
  assert.deepEqual(insideRuns(pos, tris, ARCH.x1 - 3, 7), [[-1, ARCH.top]]);
  assert.deepEqual(insideRuns(pos, tris, midX, 0), [[ARCH.clear, ARCH.top]]);
  assert.deepEqual(insideRuns(pos, tris, midX, ARCH.z0 - 1), []);
  assert.deepEqual(insideRuns(pos, tris, ARCH.x1 + 1, 0), []);
  // lines through the mesh's edges and vertices count each crossing once (the result is still a pairing)
  for (const x of [ARCH.x0, ARCH.x0 + ARCH.leg, ARCH.x1 - ARCH.leg, ARCH.x1]) for (const z of [ARCH.z0, 0, ARCH.z1]) assert.doesNotThrow(() => insideRuns(pos, tris, x, z));
  assert.deepEqual(insideRuns(pos, tris, ARCH.x0 + ARCH.leg, 0).length, 1);
});

test('inside runs: a rock\'s runs equal its hull\'s column sections', () => {
  for (const seed of [3, 4, 5]) {
    const part = generate('rock', { w: 40, d: 30, h: 36, lean: 5 }, seed)[0] as { pts: P3[] };
    const h = convexHull(part.pts), pos = h.pts.flat();
    let met = 0;
    for (let x = -24; x <= 24; x += 1.5) for (let z = -20; z <= 20; z += 1.25) {
      const runs = insideRuns(pos, h.tris, x, z), col = hullColumn(h, x, z);
      if (!col || col[1] - col[0] < 1e-9) { assert.ok(runs.length === 0 || runs[0][1] - runs[0][0] < 1e-9, `(${x}, ${z})`); continue; }
      met++;
      assert.equal(runs.length, 1, `(${x}, ${z}) one run`);
      assert.ok(Math.abs(runs[0][0] - col[0]) < 1e-9 && Math.abs(runs[0][1] - col[1]) < 1e-9, `(${x}, ${z}) ${runs[0]} vs ${col}`);
    }
    assert.ok(met > 100, 'the grid meets the rock');
  }
});

// ---- the generators ----------------------------------------------------------------------------------------------------

test('generators: every one gives lattice parts within the budget, the same structure across seeds, different points where seeded', () => {
  assert.deepEqual(Object.keys(GENERATORS).sort(), ['box', 'chain', 'cluster', 'rock', 'slab', 'terrace', 'wedge']);
  for (const c of GEN_CASES) {
    const a = generate(c.id, c.params, 7), b = generate(c.id, c.params, 8);
    const name = `${c.id} ${JSON.stringify(c.params)}`;
    assert.ok(a.length > 0, name);
    for (const p of a) {
      assert.notEqual(p.form, 'mesh', `${name}: a generator never writes a mesh`);
      const ints = p.form === 'box' ? [...p.min, ...p.max] : p.pts.flat();
      assert.ok(ints.every(Number.isInteger), `${name}: off the lattice`);
      if (p.form === 'convex') assertHullOutward(p.pts);
    }
    const rep = budgetReport(a, SHAPE_RULES);
    assert.ok(rep.ok, `${name}: ${rep.over.join('; ')}`);
    assert.deepEqual(b.map((p) => p.form), a.map((p) => p.form), `${name}: the same structure across seeds`);
    if (c.seeded) assert.notDeepEqual(b, a, `${name}: a different seed moves its points`);
    else assert.deepEqual(b, a, `${name}: an unseeded generator ignores the seed`);
  }
});

test('generators: the same params and seed give the same parts, byte for byte, twice here and in a second process', () => {
  const here = printCases(12345);
  assert.equal(printCases(12345), here);
  const r = spawnSync(process.execPath, ['--import', 'tsx', 'tests/fixtures/shapecases.ts', '--print', '12345'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, here);
});

test('generators: a missing required parameter throws; a formation is its sub-generators\' parts', () => {
  assert.throws(() => generate('rock', { w: 10, d: 10 }, 1), /`h` is required/);
  const cl = generate('cluster', { w: 100, d: 100, n: 4, size: 20, h: 20 }, 3);
  assert.equal(cl.length, 4);
  const ch = generate('chain', { x0: 0, z0: 0, x1: 100, z1: 0, r: 6, segs: 3, branches: 2 }, 9);
  assert.equal(ch.length, 3 + 2 * 2);
});

// ---- the form choice --------------------------------------------------------------------------------------------------

test('form choice: the lowest form that keeps the shape; mesh only with its reason', () => {
  assert.deepEqual(chooseForm({ from: 'points', pts: cube(6) }, R), { form: 'box', min: [0, 0, 0], max: [6, 6, 6] });
  assert.equal(chooseForm({ from: 'points', pts: [[0, 0, 0], [6, 0, 0], [0, 6, 0], [0, 0, 6]] }, R).form, 'convex');
  assert.deepEqual(chooseForm({ from: 'box', min: [0, 0, 0], max: [10, 2, 4], yaw: 0 }, R), { form: 'box', min: [0, 0, 0], max: [10, 2, 4] });
  assert.deepEqual(chooseForm({ from: 'box', min: [0, 0, 0], max: [10, 2, 4], yaw: Math.PI }, R), { form: 'box', min: [0, 0, 0], max: [10, 2, 4] });
  assert.deepEqual(chooseForm({ from: 'box', min: [0, 0, 0], max: [10, 2, 4], yaw: Math.PI / 2 }, R), { form: 'box', min: [3, 0, -3], max: [7, 2, 7] });
  assert.deepEqual(chooseForm({ from: 'box', min: [0, 0, 0], max: [10, 2, 5], yaw: Math.PI / 2 }, R), { form: 'box', min: [0, 0, 0], max: [10, 2, 5], yaw: Math.PI / 2 }, 'a quarter turn off the lattice keeps its yaw');
  assert.deepEqual(chooseForm({ from: 'box', min: [0, 0, 0], max: [10, 2, 4], yaw: 0.3 }, R), { form: 'box', min: [0, 0, 0], max: [10, 2, 4], yaw: 0.3 });
  const m = archMesh();
  assert.throws(() => chooseForm({ from: 'mesh', ...m, why: ' ' }, R), /reason/);
  assert.equal(chooseForm({ from: 'mesh', ...m, why: 'one-piece arch: convex parts leave a seam under the lintel' }, R).form, 'mesh');
  assert.throws(() => chooseForm({ from: 'mesh', pts: m.pts, tris: m.tris.slice(3), why: 'x' }, R), /refused/);
});

test('form choice: the budget report counts parts and points against a test-local budget', () => {
  const t: Part = { form: 'convex', pts: [[0, 0, 0], [6, 0, 0], [0, 6, 0], [0, 0, 6]] };
  const big: Part = { form: 'convex', pts: convexHull([...cube(20), [10, 25, 10], [10, -5, 10], [25, 10, 10], [-5, 10, 10]]).pts }; // 12 points
  const ok = budgetReport([t, t, t], R);
  assert.deepEqual([ok.ok, ok.parts, ok.points], [true, 3, [4, 4, 4]]);
  assert.equal(budgetReport([t, t, t, t], R).ok, false);
  const over = budgetReport([big], R);
  assert.deepEqual([over.ok, over.points], [false, [12]]);
  assert.match(over.over[0], /12 points, budget 10/);
});

// ---- the small-part rule ----------------------------------------------------------------------------------------------

test('small parts: a low or thin part inside its support\'s envelope drops; on the ground or outside the envelope it stays', () => {
  const cell = 0.05, base: Part = { form: 'box', min: [0, 0, 0], max: [40, 20, 40] };
  const pebble: Part = { form: 'box', min: [10, 19, 10], max: [14, 21, 14] }; // 0.05 m over the top (< 0.08), 0.20 m wide
  const stick: Part = { form: 'box', min: [20, 19, 20], max: [22, 30, 30] }; // 0.10 m thin (< 0.12), 0.50 m tall
  const block: Part = { form: 'box', min: [25, 19, 5], max: [35, 30, 15] }; // neither low nor thin
  const ground: Part = { form: 'box', min: [60, 0, 60], max: [61, 1, 61] }; // low and thin, but on the ground
  const parts = [base, pebble, stick, block, ground];
  assert.deepEqual(smallParts(parts, R, cell, 0.06).map((s) => s.index), [1], 'the pebble lies inside the envelope grown by 0.06 m');
  assert.deepEqual(smallParts(parts, R, cell, 0.6).map((s) => s.index), [1, 2], 'grown by 0.60 m the stick lies inside too');
  assert.deepEqual(smallParts(parts, R, cell, 0.02), [], 'grown by 0.02 m nothing lies inside');
  const s = smallParts(parts, R, cell, 0.06)[0];
  assert.equal(s.support, 0);
  assert.ok(Math.abs(s.height - 0.05) < 1e-12);
});
