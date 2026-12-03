// The shape system in the world pipeline (task SH2; docs/SHAPES.md sections 3, 10, 11, 12): shape objects through
// `build` and `emit` (one collider per part by form, walkable faces as navInput, render faces, the objects' records), the
// map hash over them, the backstops over parts, the presentation skins, and the switch's map test. Invariants and
// contract checks, never a feel value: tunables come from the rules object.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultRules } from '../src/rules/defaults';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { SHAPEGROUND } from '../src/rules/maps/shapeground';
import { generateAuthored, GenError, needsShapes } from '../src/world/gen';
import { presentAuthored } from '../src/world/gen/present';
import { navTilesOf } from '../src/world/gen/emit';
import { gameplayHash } from '../src/world/hash';
import { insideRuns } from '../src/world/shapes/mesh';
import { SHAPE_BUILDERS } from '../src/rules/styles/builders';
import { presentationParts } from '../src/render/world3d/present3d';
import { GeoSink } from '../src/render/world3d/builders';
import { TopField } from '../src/render/world3d/topfield';
import { STYLE_PROFILES } from '../src/rules/styles/profiles';
import type { AuthoredMap, IRObject } from '../src/world/ir';
import type { Part } from '../src/world/shapes/parts';
import type { Collider, WorldModel } from '../src/world/model';

const rules = defaultRules;
const c = (m: number) => Math.round(m * 20);

/** a 20 × 20 m flat yard with the given objects (and stations) */
function yard(objects: IRObject[], extra: Partial<AuthoredMap['ir']> = {}): AuthoredMap {
  return {
    id: 'yard', name: 'yard', physical: SHAPEGROUND.physical, style: 'meadow', liquids: {},
    ir: {
      plan: { x0: c(-10), z0: c(-10), x1: c(10), z1: c(10) },
      spaces: [{ id: 'f', role: 'combat', tags: [], rect: { x0: c(-10), z0: c(-10), x1: c(10), z1: c(10) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' }],
      portals: [], links: [], blocks: [], pieces: [], volumes: [], terrain: [], stations: [],
      markers: [{ kind: 'spawn', space: 'f', at: [0, c(-8)] }],
      objects, ...extra,
    },
  };
}
const obj = (id: string, parts: Part[], o: Partial<IRObject> = {}): IRObject =>
  ({ id, space: 'f', category: 'static', at: [0, 0], yaw: 0, kind: 'solid', walk: true, roles: { top: 'rock', side: 'rock' }, shape: { parts }, ...o });
const box = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, yaw?: number): Part =>
  ({ form: 'box', min: [c(x0), c(y0), c(z0)], max: [c(x1), c(y1), c(z1)], ...(yaw ? { yaw } : {}) });
/** a convex part: a frustum (m) from (x0..x1, z0..z1) at y0 to the same plan less `inset` at y1 */
const frustum = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, inset = 0.1): Part => ({
  form: 'convex', pts: [
    [c(x0), c(y0), c(z0)], [c(x1), c(y0), c(z0)], [c(x0), c(y0), c(z1)], [c(x1), c(y0), c(z1)],
    [c(x0 + inset), c(y1), c(z0 + inset)], [c(x1 - inset), c(y1), c(z0 + inset)], [c(x0 + inset), c(y1), c(z1 - inset)], [c(x1 - inset), c(y1), c(z1 - inset)],
  ],
});
/** a closed exact mesh: a box with a notch (an L in plan), wound outward */
function lMesh(): Part {
  // an L-shaped prism: plan (0,0)-(2,0)-(2,1)-(1,1)-(1,2)-(0,2), from y 0 to 1 (m)
  const plan: [number, number][] = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
  const pts: [number, number, number][] = [...plan.map(([x, z]) => [c(x), 0, c(z)] as [number, number, number]), ...plan.map(([x, z]) => [c(x), c(1), c(z)] as [number, number, number])];
  const n = plan.length, tris: number[] = [];
  // the bottom and the top as fans from corner 0 (the L is star-shaped from it), then the sides, wound outward
  const cap = (o: number, down: boolean) => { for (const [a, b, d] of [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]] as [number, number, number][]) tris.push(...(down ? [o + a, o + b, o + d] : [o + a, o + d, o + b])); };
  cap(0, true); cap(n, false);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push(i, n + j, j, i, n + i, n + j); }
  return { form: 'mesh', pts, tris, why: 'a test: an L in plan has a reflex corner no single convex part keeps' };
}
const counts = (M: WorldModel) => ({ box: M.colliders.filter((q) => q.shape === 'box' && q.yaw === 0).length, turned: M.colliders.filter((q) => q.shape === 'box' && q.yaw !== 0).length, hull: M.colliders.filter((q) => q.shape === 'hull').length, mesh: M.colliders.filter((q) => q.shape === 'trimesh' && q.closed).length });
const failures = (f: () => unknown): string[] => { try { f(); return []; } catch (e) { if (e instanceof GenError) return e.failures.map((q) => `${q.gate} ${q.where}: ${q.detail}`); throw e; } };

test('shape objects: one collider per part by form, each naming its object; the objects sorted with their collider runs', () => {
  const map = yard([
    obj('b-axis', [box(-6, -6, -4, -4, -0.05, 0.45)]),
    obj('b-turned', [box(-1, -6, 1, -4, -0.05, 0.45, 0.4)]),
    obj('a-hull', [frustum(3, -6, 5, -4, -0.05, 0.45)]),
    obj('c-mesh', [lMesh()], { at: [c(2), c(2)] }),
  ]);
  const e = generateAuthored(map, rules), M = e.model;
  assert.deepEqual(counts(M), { box: 2, turned: 1, hull: 1, mesh: 1 }, 'the floor box, then one of each form');
  assert.deepEqual(M.objects!.map((o) => o.id), ['a-hull', 'b-axis', 'b-turned', 'c-mesh']);
  for (const o of M.objects!) {
    const run = M.colliders.slice(o.colliders[0], o.colliders[0] + o.colliders[1]);
    assert.equal(run.length, 1);
    assert.ok(run.every((q) => q.object === o.id), `${o.id}'s run names it`);
  }
  assert.equal(M.colliders.filter((q) => q.object === undefined).length, 1, 'only the floor box has no object');
  const turned = M.colliders.find((q) => q.shape === 'box' && q.yaw !== 0)!;
  assert.ok(turned.shape === 'box' && Math.abs(turned.yaw - 0.4) < 1e-15);
  assert.equal(e.report.counts.objects, 4);
  assert.equal(e.report.counts.parts, 4);
  // deterministic: the same map gives the same model bytes
  assert.equal(gameplayHash(generateAuthored(map, rules).model), gameplayHash(M));
});

test('shape objects: an object\'s pose turns and moves its parts (detmath), and a quarter-turned generator stays on the lattice', () => {
  const p = frustum(-1, -1, 1, 1, -0.05, 1);
  const a = generateAuthored(yard([obj('r', [p], { at: [c(2), c(3)], yaw: 0.6 })]), rules).model.colliders.find((q) => q.shape === 'hull')!;
  assert.ok(a.shape === 'hull');
  // the posed hull's plan centre is the object's origin; its plan corners turned by 0.6 rad
  let sx = 0, sz = 0;
  for (let i = 0; i < a.positions.length; i += 3) { sx += a.positions[i]; sz += a.positions[i + 2]; }
  const n = a.positions.length / 3;
  assert.ok(Math.abs(sx / n - 2) < 1e-5 && Math.abs(sz / n - 3) < 1e-5);
  const lowCorner = [...Array(n).keys()].map((i) => [a.positions[3 * i], a.positions[3 * i + 1], a.positions[3 * i + 2]]).filter((q) => q[1] < 0).sort((u, v) => u[0] - v[0])[0];
  assert.ok(Math.abs(Math.hypot(lowCorner[0] - 2, lowCorner[2] - 3) - Math.SQRT2) < 1e-5, 'a corner stays √2 m from the centre');
});

test('shape objects: an exact mesh needs its reason and a closed surface; the map\'s mesh budget and an object\'s part budget refuse', () => {
  const noWhy = { ...lMesh(), why: '' } as Part;
  assert.ok(failures(() => generateAuthored(yard([obj('m', [noWhy])]), rules)).some((f) => /reason/.test(f)));
  const open = lMesh() as Extract<Part, { form: 'mesh' }>;
  assert.ok(failures(() => generateAuthored(yard([obj('m', [{ ...open, tris: open.tris.slice(3) }])]), rules)).some((f) => /refused/.test(f)));
  const B = rules.shapes.budget;
  const meshes = Array.from({ length: B.meshesPerMap + 1 }, (_, i) => obj(`m${i}`, [lMesh()], { at: [c(-8 + 3 * i), c(4)] }));
  assert.ok(failures(() => generateAuthored(yard(meshes), rules)).some((f) => /exact meshes/.test(f)), 'one mesh over the map budget');
  const many = Array.from({ length: B.partsPerObject + 1 }, (_, i) => box(-9 + i, 0, -8.5 + i, 0.5, -0.05, 0.4));
  assert.ok(failures(() => generateAuthored(yard([obj('many', many)]), rules)).some((f) => /parts, budget/.test(f)), 'one part over the object budget');
});

test('shape objects: the small-part rule drops a thin part inside its support\'s envelope (drawn, no collider), never one on the ground or outside', () => {
  // (on the 0.05 m lattice a part stands a whole number of cells over its support, so with rules.shapes.small's
  // defaults only the thinness term can drop one: ROADMAP F214)
  const support = box(-1, -1, 1, 1, -0.05, 0.45);
  const nub = box(0, -0.2, 0.05, 0.2, 0.4, 0.5);             // 0.05 m thin, its top inside the support grown by 0.05 m
  const out = box(0.6, -0.2, 0.65, 2, 0.4, 0.5);             // as thin, over the support, but running 1 m past its side
  const ground = box(4, 4, 4.05, 4.4, -0.05, 0.03);          // as thin, on the ground: the ground is not a part
  const e = generateAuthored(yard([obj('a', [support, nub]), obj('b', [support, out], { at: [c(-5), 0] }), obj('g', [ground])]), rules), M = e.model;
  const run = (id: string) => { const o = M.objects!.find((q) => q.id === id)!; return o.colliders[1]; };
  assert.equal(run('a'), 1, 'the nub is dropped: only the support collides');
  assert.equal(run('b'), 2, 'outside the envelope it stays');
  assert.equal(run('g'), 1, 'on the ground it stays');
  assert.equal(e.report.counts.dropped, 1);
  const P = presentAuthored(yard([obj('a', [support, nub])]), generateAuthored(yard([obj('a', [support, nub])]), rules), rules);
  const skin = P.skins.find((q) => q.id === 'object:a:1')!;
  assert.ok(skin && skin.faces.length > 0, 'the dropped part is still drawn');
});

test('shape objects: a marker or station `on` an object stands on its top; off its plan it is refused', () => {
  const map = yard([obj('slab', [box(-2, -2, 2, 2, -0.05, 0.8)])], {
    stations: [{ id: 'top', rule: 'test', space: 'f', at: [0, 0], on: 'slab', reach: [] }],
    markers: [{ kind: 'spawn', space: 'f', at: [0, c(-8)] }, { kind: 'anchor', space: 'f', at: [c(1), c(1)], name: 'a', on: 'slab' }],
  });
  const M = generateAuthored(map, rules).model;
  assert.equal(M.markers.find((m) => m.name === 'top')!.position[1], 0.8);
  assert.equal(M.markers.find((m) => m.name === 'a')!.position[1], 0.8);
  const off = yard([obj('slab', [box(-2, -2, 2, 2, -0.05, 0.8)])], { stations: [{ id: 'top', rule: 'test', space: 'f', at: [c(5), 0], on: 'slab', reach: [] }] });
  assert.ok(failures(() => generateAuthored(off, rules)).some((f) => /not over object/.test(f)));
});

test('shape objects: walkable faces within the walk slope are navInput; a non-walkable object writes none', () => {
  const walk = generateAuthored(yard([obj('w', [frustum(-1, -1, 1, 1, -0.05, 0.45)])]), rules).model;
  const none = generateAuthored(yard([obj('w', [frustum(-1, -1, 1, 1, -0.05, 0.45)], { walk: false })]), rules).model;
  const tris = (M: WorldModel) => M.navInput.indices.length / 3;
  assert.ok(tris(walk) > tris(none), 'the walkable frustum adds its top');
  // every navInput triangle faces up within the walk slope (counter-clockwise from above)
  const P = walk.navInput.positions, I = walk.navInput.indices, cosWalk = Math.cos((40 * Math.PI) / 180);
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t], b = 3 * I[t + 1], d = 3 * I[t + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    assert.ok(ny / Math.hypot(nx, ny, nz) >= cosWalk - 1e-6, 'up-facing and walkable');
  }
});

test('shape objects: emit\'s backstops over parts: the step band at a walkable rim, the clearance under an overhead part', () => {
  // a 0.70 m ledge (inside the band) is refused; 0.45 m and 0.80 m are not
  for (const [h, bad] of [[0.45, false], [0.7, true], [0.8, false]] as [number, boolean][]) {
    const f = failures(() => generateAuthored(yard([obj('ledge', [box(-2, -2, 2, 2, -0.05, h)])]), rules));
    assert.equal(f.some((q) => q.startsWith('band')), bad, `a ${h} m ledge: ${f.join('; ')}`);
  }
  // a slope open at its sides sweeps the band; with walls beside it, it does not
  const wedge: Part = { form: 'convex', pts: [[c(-1), -1, c(-2)], [c(1), -1, c(-2)], [c(-1), -1, c(2)], [c(1), -1, c(2)], [c(-1), c(1.2), c(2)], [c(1), c(1.2), c(2)]] };
  assert.ok(failures(() => generateAuthored(yard([obj('slope', [wedge])]), rules)).some((q) => q.startsWith('band')), 'an open-sided slope');
  const walls = obj('walls', [box(-1.6, -2, -1, 2, -0.05, 2.2), box(1, -2, 1.6, 2, -0.05, 2.2)], { walk: false });
  assert.deepEqual(failures(() => generateAuthored(yard([obj('slope', [wedge]), walls]), rules)), [], 'the slope between walls');
  // a slab over walkable ground: 2.0 m clear (a rung) passes, 2.4 m (within the keep-away of Extra Large) is refused
  for (const [y, bad] of [[2.0, false], [2.4, true]] as [number, boolean][]) {
    const f = failures(() => generateAuthored(yard([obj('roof', [box(-1, -1, 1, 1, y, y + 0.3)], { walk: false })]), rules));
    assert.equal(f.some((q) => q.startsWith('clearance')), bad, `a slab ${y} m up: ${f.join('; ')}`);
  }
});

test('shape objects: the object records name the nav tiles its colliders touch, with the border, as the navmesh tiles them', () => {
  const M = generateAuthored(SHAPEGROUND, rules).model;
  for (const o of M.objects!) {
    const run = M.colliders.slice(o.colliders[0], o.colliders[0] + o.colliders[1]);
    assert.deepEqual(o.navTiles, navTilesOf(run, M.bounds, rules.nav), o.id);
    assert.ok(o.navTiles.length > 0, `${o.id} touches a tile`);
  }
});

test('the map hash covers the shape objects: a hull\'s points, the closed flag, a collider\'s object, an object\'s record', () => {
  const M = generateAuthored(yard([obj('h', [frustum(-1, -1, 1, 1, -0.05, 0.45)]), obj('m', [lMesh()], { at: [c(4), c(4)] })]), rules).model, h = gameplayHash(M);
  const edit = (f: (M: WorldModel) => void) => { const C = structuredClone(M); f(C); return gameplayHash(C); };
  const hull = (C: WorldModel) => C.colliders.find((q) => q.shape === 'hull') as Extract<Collider, { shape: 'hull' }>;
  assert.notEqual(edit((C) => { hull(C).positions[0] += 1e-3; }), h, 'a hull point');
  assert.notEqual(edit((C) => { hull(C).object = 'other'; }), h, 'a collider\'s object');
  assert.notEqual(edit((C) => { const q = C.colliders.find((x) => x.shape === 'trimesh' && x.closed) as Extract<Collider, { shape: 'trimesh' }>; delete q.closed; }), h, 'the closed flag');
  assert.notEqual(edit((C) => { C.objects![0].pose.yaw = 0.1; }), h, 'an object\'s pose');
  assert.notEqual(edit((C) => { C.objects![0].navTiles = []; }), h, 'an object\'s tiles');
  assert.notEqual(edit((C) => { C.objects![1].colliders = [0, 1]; }), h, 'an object\'s collider run');
  assert.equal(edit((C) => { C.objects!.reverse(); }), h, 'objects are hashed in id order');
});

test('the shape switch\'s map test: a map with any part other than an axis box needs it; the range and its slice do not', () => {
  assert.equal(needsShapes(AUTHORED_MAPS.range), false);
  assert.equal(needsShapes(AUTHORED_MAPS['range-slice']), false);
  assert.equal(needsShapes(SHAPEGROUND), true);
  assert.equal(needsShapes(yard([obj('a', [box(-1, -1, 1, 1, -0.05, 0.45)])])), false, 'axis boxes alone');
  assert.equal(needsShapes(yard([obj('a', [box(-1, -1, 1, 1, -0.05, 0.45)], { yaw: 0.2 })])), true, 'a turned object');
  assert.equal(needsShapes(yard([obj('a', [box(-1, -1, 1, 1, -0.05, 0.45, 0.2)])])), true, 'a turned box');
  assert.equal(needsShapes(yard([obj('a', [frustum(-1, -1, 1, 1, -0.05, 0.45)])])), true, 'a convex part');
});

test('the test ground: every feature of the west half is present, its stations stand where the brief puts them', () => {
  const e = generateAuthored(SHAPEGROUND, rules), M = e.model, at = (n: string) => M.markers.find((m) => m.kind === 'station' && m.name === n)!.position;
  for (const id of ['boulder', 'boulder-step', 'cover-boulder', 'overhang', 'terraces', 'slope', 'stair', 'ledge-45', 'ledge-80']) assert.ok(M.objects!.some((o) => o.id === id), id);
  assert.equal(at('terrace-1')[1], 1.2);
  assert.equal(at('terrace-2')[1], 2.4);
  assert.ok(Math.abs(at('drop-edge')[1] - at('hollow')[1] - 3.6) < 1e-9, 'the drop');
  assert.equal(at('ledge-45')[1], 0.45);
  assert.equal(at('ledge-80')[1], 0.8);
  // the boulder's top and the overhang's clearance, read from the colliders
  const runs = (id: string) => { const o = M.objects!.find((q) => q.id === id)!; return M.colliders.slice(o.colliders[0], o.colliders[0] + o.colliders[1]); };
  const top = (cs: Collider[], x: number, z: number) => Math.max(...cs.map((q) => (q.shape === 'box' ? -Infinity : insideRuns(q.positions, q.indices, x, z).at(-1)?.[1] ?? -Infinity)));
  assert.ok(Math.abs(top(runs('boulder'), -8, -12) - 2.2) < 0.06, 'the boulder stands 2.2 m');
  const slab = runs('overhang').find((q) => q.shape === 'hull' && Math.min(...Array.from(q.positions).filter((_, i) => i % 3 === 1)) > 1)!;
  assert.ok(slab && slab.shape === 'hull');
  if (slab.shape === 'hull') assert.equal(insideRuns(slab.positions, slab.indices, -17.9, 0)[0][0], 2, 'the overhang 2.0 m clear over the station');
  assert.equal(e.report.counts.turned, 4, 'the worn stair\'s turned steps');
  assert.ok(e.report.counts.hulls >= 8);
});

test('presentation: the part skins name every chunk triangle a part wrote, each once, and the part builder draws them', () => {
  const e = generateAuthored(SHAPEGROUND, rules), P = presentAuthored(SHAPEGROUND, e, rules), M = e.model;
  const parts = P.skins.filter((s) => s.kind === 'part');
  assert.equal(parts.length, e.report.counts.parts);
  const seen = M.surfaces.map((q) => new Uint8Array(q.indices.length / 3));
  for (const s of P.skins) for (const [ci, first, n] of s.faces) for (let t = first; t < first + n; t++) { assert.equal(seen[ci][t], 0, `${s.id} names ${ci}/${t} twice`); seen[ci][t] = 1; }
  for (const s of parts) { assert.ok(s.solid && s.solid.tris.length >= 12, `${s.id} carries its solid`); assert.ok(s.faces.length > 0, `${s.id} wrote faces`); }
  const G = new GeoSink();
  presentationParts(M, P, STYLE_PROFILES.lowpoly.shape, TopField.of(M), G);
  for (const b of SHAPE_BUILDERS) assert.ok(G.used.has(b), `${b} runs on the test ground`);
  // building the parts leaves the model as it was
  const before = gameplayHash(M);
  presentationParts(M, P, STYLE_PROFILES.lowpoly.shape, TopField.of(M));
  assert.equal(gameplayHash(M), before);
});
