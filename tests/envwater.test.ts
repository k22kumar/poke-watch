// The look of water (task EA2e; docs/RENDER3D.md "Environment art (EA2e)"). Invariants, never a look value: the look is
// off unless the environment base is on and `envwater` is not 0 (so the range and every page without it draw as before);
// it reads any outline, not only rectangles (D43: "do not introduce permanent architectural constraints"); falls are
// found from the drops between bodies, not authored; the field's distances are exact on its grid; the bake is
// deterministic; the water's colours leave no Pokémon camouflaged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { authoredModel } from '../src/world/gen';
import { defaultRules } from '../src/rules/defaults';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { ART_BENCH } from '../src/rules/maps/artbench';
import { WATER_LOOK, envWaterOf } from '../src/rules/envwater';
import { buildWater, distanceToLand, findFalls, inside, surfaceGeometry, throwAt, type WaterBody } from '../src/render/world3d/water';
import { TopField } from '../src/render/world3d/topfield';
import { ENV_LIGHTS } from '../src/rules/envart';
import { CONCEPT_VARIANTS, camouflage } from '../scripts/lib/rangelint';
import { lightAt } from '../src/render/world3d/lighting';
import { ACTOR_LIGHT, ACTOR_LIGHT_PRESETS, cardLight, shadeTint } from '../src/rules/actorlight';

const Q = (s: string) => new URLSearchParams(s);
const bench = () => buildWater(authoredModel(ART_BENCH, defaultRules).model, WATER_LOOK);

test('the look is off unless the environment base is on, and envwater=0 turns it off there', () => {
  assert.equal(envWaterOf(Q(''), false), null, 'no base, no look (the range, every page without envart)');
  assert.equal(envWaterOf(Q('envwater=1'), false), null, 'envwater alone does not turn the base on');
  assert.ok(envWaterOf(Q(''), true), 'with the base, on by default');
  assert.equal(envWaterOf(Q('envwater=0'), true), null);
  const L = envWaterOf(Q('envwfoam=0&envwring=2&envwsplash=0.5&envwmist=0&envwbed=bad'), true)!;
  assert.equal(L.foam, 0); assert.equal(L.ring, WATER_LOOK.ring * 2); assert.equal(L.splashMax, WATER_LOOK.splashMax * 0.5);
  assert.equal(L.mistPerM, 0); assert.equal(L.bed, WATER_LOOK.bed, 'a bad value changes nothing');
  assert.notEqual(L, WATER_LOOK); assert.equal(WATER_LOOK.foam > 0, true, 'the defaults are not written through');
});

test('the bench: four bodies, and the three falls found from its drops (D43: real water, stepped)', () => {
  const W = bench();
  assert.equal(W.bodies.length, 4);
  const byLevel = W.bodies.map((b) => b.level).sort((a, b) => a - b);
  assert.deepEqual(byLevel, [-0.25, 0.45, 2, 5]);
  const drops = W.falls.map((f) => +(f.top - f.bottom).toFixed(2)).sort((a, b) => a - b);
  assert.deepEqual(drops, [0.7, 1.55, 5.25], 'the stream\'s two steps and the waterfall');
  for (const f of W.falls) {
    const w = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]);
    assert.ok(Math.abs(w - 4) < 0.26, `each run is the spilling edge's 4 m: ${w}`);
    assert.ok(f.face >= 0 && f.face <= f.land + 1e-9 && f.land - f.face <= WATER_LOOK.reach + 1e-9);
    // the landing is in the lower body
    const lo = W.bodies[f.to], mx = (f.a[0] + f.b[0]) / 2 + f.n[0] * (f.land + 0.05), mz = (f.a[1] + f.b[1]) / 2 + f.n[1] * (f.land + 0.05);
    assert.ok(inside(lo.poly, mx, mz));
  }
  assert.ok(W.sheets.indices.length > 0 && W.splash.indices.length > 0);
  assert.ok(W.mist.indices.length > 0, 'the tall fall has mist');
});

test('the range\'s pond has no fall, and no map without water gets any', () => {
  const W = buildWater(authoredModel(AUTHORED_MAPS.range, defaultRules).model, WATER_LOOK);
  assert.ok(W.bodies.length >= 1);
  assert.equal(W.falls.length, 0);
  assert.equal(W.sheets.indices.length + W.splash.indices.length + W.mist.indices.length, 0);
});

test('the field: shore distance grows from the bank, depth reads the bed, the flow runs to the lip and away from a landing', () => {
  const W = bench();
  const at = (b: number, x: number, z: number) => {
    const F = W.fields[b], i = Math.floor((x - F.x0) / F.cell), j = Math.floor((z - F.z0) / F.cell), k = (j * F.nx + i) * 4;
    return { shore: F.data[k], depth: F.data[k + 1], vx: F.data[k + 2], vz: F.data[k + 3] };
  };
  const pond = W.bodies.findIndex((b) => b.level === -0.25), s1 = W.bodies.findIndex((b) => b.level === 2);
  assert.ok(at(pond, 16.3, 15).shore < 0.4 && at(pond, 18, 15).shore > 1.8 && at(pond, 24, 15).shore > 3, 'shore distance');
  // a rock standing in the pond is shore too (src/rules/maps/artbench.ts POND_ROCKS: one at (27, 12))
  assert.ok(at(pond, 27, 12).shore < 0.05 && at(pond, 29.5, 12).shore > 1, 'round a rock');
  // the pond's bed is a bowl: shallow at the bank, deep in its middle (src/rules/maps/artbench.ts POND_BED)
  assert.ok(at(pond, 16.3, 15).depth < 0.4 && at(pond, 24, 15).depth > 1.2, `depth ${at(pond, 16.3, 15).depth} .. ${at(pond, 24, 15).depth}`);
  // the upper stream pool runs toward its lip (+z), the pond away from where the waterfall lands (−x, from x = 31)
  assert.ok(at(s1, 28.5, -3).vz > 0.2 && Math.abs(at(s1, 28.5, -3).vx) < 0.05, 'toward the lip');
  assert.ok(at(pond, 30.5, 18).vx < -0.2 && at(pond, 30.5, 18).vx < at(pond, 29, 18).vx, 'away from the landing, weaker further out');
  assert.ok(Math.abs(at(pond, 18, 12).vx) + Math.abs(at(pond, 18, 12).vz) < 0.05, 'still water far from both');
});

test('any outline: a hexagonal pool spilling into an irregular one is found and triangulated', () => {
  const hex: WaterBody = { index: 0, liquid: 'water', level: 2, poly: Array.from({ length: 6 }, (_, i) => [2 * Math.cos((i * Math.PI) / 3), 2 * Math.sin((i * Math.PI) / 3)] as [number, number]), min: [-2, -2], max: [2, 2] };
  const low: WaterBody = { index: 1, liquid: 'water', level: 0, poly: [[2.3, -3], [7, -2], [6, 4], [3, 3], [2.3, 1]], min: [2.3, -3], max: [7, 4] };
  // the ground: 2 m round the upper pool out to x = 2.2 (its rim), 0 beyond
  const tops = new TopField(0.05, -4, -4, 8, 5);
  for (let j = 0; j < tops.nz; j++) for (let i = 0; i < tops.nx; i++) { const x = tops.x0 + (i + 0.5) * 0.05; tops.top[j * tops.nx + i] = x < 2.2 ? 2 : -0.5; }
  const falls = findFalls([hex, low], tops, WATER_LOOK);
  assert.ok(falls.length >= 1, 'found');
  for (const f of falls) { assert.equal(f.from, 0); assert.equal(f.to, 1); assert.ok(f.n[0] > 0.4, 'outward, toward the lower pool'); }
  // triangulation: the area of an L-shaped outline exactly, any winding
  const L: WaterBody = { index: 0, liquid: 'water', level: 0, poly: [[0, 0], [4, 0], [4, 1], [1, 1], [1, 3], [0, 3]], min: [0, 0], max: [4, 3] };
  for (const poly of [L.poly, [...L.poly].reverse()]) {
    const g = surfaceGeometry({ ...L, poly }), P = g.positions;
    let area = 0;
    for (let t = 0; t < g.indices.length; t += 3) {
      const a = g.indices[t] * 3, b = g.indices[t + 1] * 3, c = g.indices[t + 2] * 3;
      const cr = (P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[b + 2] - P[a + 2]) * (P[c] - P[a]);
      assert.ok(cr < 0, 'every triangle faces up');
      area += -cr / 2;
    }
    assert.ok(Math.abs(area - 6) < 1e-9, `area ${area}`);
  }
});

test('the distance to land is exact on the grid', () => {
  const nx = 23, nz = 17, land = new Uint8Array(nx * nz);
  let s = 7;
  for (let k = 0; k < land.length; k++) { s = (s * 1103515245 + 12345) >>> 0; land[k] = s % 13 === 0 ? 1 : 0; }
  const d = distanceToLand(land, nx, nz, 0.5);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let best = Infinity;
    for (let q = 0; q < land.length; q++) if (land[q]) best = Math.min(best, Math.hypot(i - (q % nx), j - Math.floor(q / nx)));
    assert.ok(Math.abs(d[j * nx + i] - best * 0.5) < 1e-5);
  }
});

test('the sheets stay between the lip and just under the lower surface; the throw follows the speed', () => {
  const W = bench();
  assert.equal(throwAt(0, WATER_LOOK), 0.04);
  assert.ok(throwAt(5, WATER_LOOK) > throwAt(1, WATER_LOOK));
  const P = W.sheets.positions, lo = Math.min(...W.falls.map((f) => f.bottom)), hi = Math.max(...W.falls.map((f) => f.top));
  for (let i = 1; i < P.length; i += 3) assert.ok(P[i] >= lo - 0.1 && P[i] <= hi + 0.02);
  const n = W.sheets.attributes.normal.data;
  for (let i = 0; i < n.length; i += 3) assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) < 1e-4);
});

test('the bake is deterministic', () => {
  const a = bench(), b = bench();
  assert.deepEqual(a.falls, b.falls);
  assert.deepEqual(a.fields.map((f) => [...f.data]), b.fields.map((f) => [...f.data]));
  for (const k of ['sheets', 'splash', 'mist'] as const) assert.deepEqual([...a[k].positions], [...b[k].positions]);
});

test('the water\'s colours leave no range target, featured hero or small and large Pokémon camouflaged, under the concept light and today\'s, in sun and in full shade', () => {
  const L = WATER_LOOK;
  const tops = [{ name: 'water deep', base: L.deep }, { name: 'water shallow', base: L.shallow }, { name: 'water foam', base: L.foamColour }, { name: 'bed light', base: L.bedLight }, { name: 'fall', base: L.fallColour }, { name: 'splash', base: L.splashColour }];
  for (const lightName of ['concept', 'today']) {
    const C0 = CONCEPT_VARIANTS['b-colour'](), o = ENV_LIGHTS[lightName].override;
    const Lu = o ? lightAt({ ...C0.S.time, light: o }, C0.S.time.hour) : C0.L, C = { ...C0, L: Lu };
    const A = ACTOR_LIGHT_PRESETS[ACTOR_LIGHT.default], tint = shadeTint(Lu.ambOpen, A.ambient), sl = 0.2126 * Lu.sun[0] + 0.7152 * Lu.sun[1] + 0.0722 * Lu.sun[2];
    const warm = Lu.sun.map((c) => c / sl) as [number, number, number];
    const mul = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x * b[i]) as [number, number, number];
    for (const species of [undefined, ['tynamo', 'hariyama', 'eternatus', 'squirtle', 'totodile']]) {
      const sun = camouflage(C, { light: mul(cardLight(A, tint, 1), warm), species, extraTops: tops });
      assert.deepEqual(sun.rows.filter((x) => !x.pass), [], `${lightName}: in sun`);
      const shade = camouflage(C, { light: cardLight(A, tint, 0), L: { ...Lu, sun: [0, 0, 0] }, species, extraTops: tops });
      assert.deepEqual(shade.rows.filter((x) => !x.pass), [], `${lightName}: in full shade`);
    }
  }
});
