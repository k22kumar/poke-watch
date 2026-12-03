// The shape system on the 3D stack (task SH2; docs/SHAPES.md 3.3, 3.4, 3.6, 7, 11, 12): Rapier's turned boxes agree with
// the model, bodies step onto any solid part within the step (ROADMAP F202), the enemies' ground-ray reuse never carries
// a floor's top across a part, no navmesh polygon lies inside a part, the lens passes hull props, the shape switch with
// PC's switch, and the validation set on the test ground. Invariants and probes, never a feel value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { defaultRules } from '../src/rules/defaults';
import { SHAPEGROUND } from '../src/rules/maps/shapeground';
import { SHAPEGROUND_TARGETS, RANGE_TARGETS } from '../src/rules/targets';
import { generateAuthored } from '../src/world/gen';
import { boxCornersOf } from '../src/world/gen/emit';
import { insideRuns } from '../src/world/shapes/mesh';
import { PhysicsWorld } from '../src/physics/world';
import { NavWorld } from '../src/nav/world';
import { NONE } from '../src/nav/graph';
import { PropIndex } from '../src/render/rigworld';
import { createRun, disposeRun, step } from '../src/sim/run';
import { stateHash } from '../src/sim/checksum';
import { RANGE } from '../src/mods';
import { NO_INPUT } from '../src/sim/types';
import { traversalOf } from '../src/rules/profiles';
import { SPECIES_BY_ID } from '../src/rules/species';
import type { CharacterMove } from '../src/physics/controller';
import type { AuthoredMap, IRObject } from '../src/world/ir';
import type { Part } from '../src/world/shapes/parts';
import type { Collider, WorldModel } from '../src/world/model';

const rules = defaultRules, C = rules.physics.controller;
const c = (m: number) => Math.round(m * 20);
function yard(objects: IRObject[]): AuthoredMap {
  return {
    id: 'yard', name: 'yard', physical: SHAPEGROUND.physical, style: 'meadow', liquids: {},
    ir: {
      plan: { x0: c(-12), z0: c(-12), x1: c(12), z1: c(12) },
      spaces: [{ id: 'f', role: 'combat', tags: [], rect: { x0: c(-12), z0: c(-12), x1: c(12), z1: c(12) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' }],
      portals: [], links: [], blocks: [], pieces: [], volumes: [], terrain: [], stations: [],
      markers: [{ kind: 'spawn', space: 'f', at: [0, c(-10)] }], objects,
    },
  };
}
const obj = (id: string, parts: Part[], o: Partial<IRObject> = {}): IRObject =>
  ({ id, space: 'f', category: 'static', at: [0, 0], yaw: 0, kind: 'solid', walk: true, roles: { top: 'rock', side: 'rock' }, shape: { parts }, ...o });
const box = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, yaw?: number): Part =>
  ({ form: 'box', min: [c(x0), c(y0), c(z0)], max: [c(x1), c(y1), c(z1)], ...(yaw ? { yaw } : {}) });
const frustum = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, inset = 0.1): Part => ({
  form: 'convex', pts: [
    [c(x0), c(y0), c(z0)], [c(x1), c(y0), c(z0)], [c(x0), c(y0), c(z1)], [c(x1), c(y0), c(z1)],
    [c(x0 + inset), c(y1), c(z0 + inset)], [c(x1 - inset), c(y1), c(z0 + inset)], [c(x0 + inset), c(y1), c(z1 - inset)], [c(x1 - inset), c(y1), c(z1 - inset)],
  ],
});
/** an L-shaped closed prism (m): plan (0,0)-(2,0)-(2,1)-(1,1)-(1,2)-(0,2), from y0 to y1 */
function lMesh(y0: number, y1: number): Part {
  const plan: [number, number][] = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]], n = plan.length, tris: number[] = [];
  const pts: [number, number, number][] = [...plan.map(([x, z]) => [c(x), c(y0), c(z)] as [number, number, number]), ...plan.map(([x, z]) => [c(x), c(y1), c(z)] as [number, number, number])];
  const cap = (o: number, down: boolean) => { for (const [a, b, d] of [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5]] as [number, number, number][]) tris.push(...(down ? [o + a, o + b, o + d] : [o + a, o + d, o + b])); };
  cap(0, true); cap(n, false);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push(i, n + j, j, i, n + i, n + j); }
  return { form: 'mesh', pts, tris, why: 'a test: an L in plan has a reflex corner no single convex part keeps' };
}

/** a body of footprint r and height h walking (dx, dz) m/s from (x, 0, z) for `ticks`, falling under gravity */
function walk(P: PhysicsWorld, x: number, z: number, dx: number, dz: number, r: number, h: number, ticks: number, y = 0): CharacterMove {
  const io = { x, y, z, dx: 0, dy: 0, dz: 0, r, h, stepUp: rules.player.stepHeight, supported: true, onGround: true, ceiling: false, stepped: false, wx: 0, wz: 0, catchRise: 0, catchIntent: 0 } as unknown as CharacterMove;
  let vy = 0;
  for (let k = 0; k < ticks; k++) { io.dx = dx / 60; io.dz = dz / 60; vy = io.onGround ? 0 : vy - rules.player.gravity / 60; io.dy = vy / 60; io.supported = io.onGround; P.moveCharacter(io, C); }
  return io;
}

test('physics: a turned box is Rapier\'s cuboid turned as the model turns it (its corners by detmath)', () => {
  const M = generateAuthored(yard([obj('t', [box(-1.5, -1, 1.5, 1, -0.05, 1, 0.7)])]), rules).model, P = PhysicsWorld.build(M);
  try {
    const T = M.colliders.find((q) => q.shape === 'box' && q.yaw !== 0) as Extract<Collider, { shape: 'box' }>;
    const corners = boxCornersOf(T.centre, T.half, T.yaw).filter((_, q) => (q & 2) !== 0);
    for (const [x, , z] of corners) {
      // 2 cm inside the corner (toward the centre): the top; 2 cm outside: the floor
      const ix = x + (T.centre[0] - x) * 0.02 / Math.hypot(T.centre[0] - x, T.centre[2] - z), iz = z + (T.centre[2] - z) * 0.02 / Math.hypot(T.centre[0] - x, T.centre[2] - z);
      const ox = x - (ix - x), oz = z - (iz - z);
      assert.ok(Math.abs(P.bodySupportBelow(ix, 3, iz) - 1) < 1e-6, `inside the corner (${x.toFixed(3)}, ${z.toFixed(3)}) reads the top`);
      assert.ok(Math.abs(P.bodySupportBelow(ox, 3, oz)) < 1e-6, `outside it reads the floor`);
    }
  } finally { P.dispose(); }
});

test('physics F202: Tiny, Medium and Extra Large step onto a turned box, an axis box and a hull 0.45 m high, as one; a 1.2 m turned box stops them', () => {
  const M = generateAuthored(yard([
    obj('turned', [box(2, -1.5, 4, 1.5, -0.05, 0.45, 0.4)]),
    obj('axis', [box(2, 3.5, 4, 6.5, -0.05, 0.45)]),
    obj('hull', [frustum(2, -6.5, 4, -3.5, -0.05, 0.45)]),
    obj('wall', [box(2, 8, 4, 10, -0.05, 1.2, 0.4)]),
  ]), rules).model, P = PhysicsWorld.build(M);
  try {
    for (const [r, h] of [[0.3, 0.6], [0.46, 1.2], [0.88, 2.4]]) {
      for (const z of [0, 5, -5]) {
        const io = walk(P, 0, z, 2, 0, r, h, 90);
        assert.ok(Math.abs(io.y - 0.45) < 1e-6, `r ${r} onto the step at z ${z}: feet ${io.y}`);
      }
      const w = walk(P, 0, 9, 2, 0, r, h, 90);
      assert.ok(w.y < 0.01 && w.x < 2.2, `r ${r} stopped by the 1.2 m turned box: x ${w.x}, y ${w.y}`);
    }
  } finally { P.dispose(); }
});

test('physics: a body pushed up under an overhead part stops at its underside (a shove or a jump under the overhang)', () => {
  const M = generateAuthored(yard([obj('roof', [box(-2, -2, 2, 2, 2.0, 2.3)], { walk: false })]), rules).model, P = PhysicsWorld.build(M);
  try {
    const io = { x: 0, y: 0, z: 0, dx: 0.02, dy: 0.5, dz: 0, r: 0.46, h: 1.2, stepUp: 0.6, supported: false, onGround: false, ceiling: false, stepped: false, wx: 0, wz: 0, catchRise: 0, catchIntent: 0 } as unknown as CharacterMove;
    for (let k = 0; k < 4; k++) { io.dy = 0.5; P.moveCharacter(io, C); }
    assert.ok(io.y + 1.2 <= 2.0 + 1e-3, `the head stays under the slab: ${io.y + 1.2}`);
    assert.ok(io.ceiling, 'the controller reports the ceiling');
  } finally { P.dispose(); }
});

test('physics: the enemies\' ground-ray reuse never carries the floor box\'s top across a part standing on it', () => {
  const M = generateAuthored(yard([obj('ledge', [frustum(-2, -2, 2, 2, -0.05, 0.45)])]), rules).model, P = PhysicsWorld.build(M);
  try {
    const floor = M.colliders.findIndex((q) => q.shape === 'box' && q.object === undefined);
    assert.equal(P.boxPlanHas(floor, 6, 6), true, 'over the bare floor');
    assert.equal(P.boxPlanHas(floor, 0, 0), false, 'over the ledge');
    assert.equal(P.boxPlanHas(floor, 1.99, 0), false, 'just inside its plan bounds');
    assert.equal(P.boxPlanHas(floor, 2.01, 0), true, 'just outside them');
  } finally { P.dispose(); }
});

/** every polygon of every group's navmesh: its vertices and centroid must not lie inside a part more than the climb
 *  under the part's top there. A part within the climb (a 0.45 m step) joins the floor round it in one region, and that
 *  region's polygon reads its height from vertices that may lie on either (docs/SHAPES.md 3.4: "not conclusive"); any
 *  deeper is the navmesh walking inside a solid, which the inside rule forbids */
function polygonsInside(M: WorldModel, N: NavWorld): string[] {
  const climb = rules.nav.walkableClimb * rules.nav.ch;
  const solids = M.colliders.filter((q) => q.object !== undefined).map((q) => (q.shape === 'box' ? { pos: boxCornersOf(q.centre, q.half, q.yaw).flat(), idx: [0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6] } : { pos: Array.from(q.positions), idx: Array.from(q.indices) }));
  const bad: string[] = [];
  N.graphs.forEach((G, gi) => {
    for (let p = 0; p < G.n; p++) {
      const v0 = G.vOff[p], v1 = G.vOff[p + 1], pts: [number, number, number][] = [];
      let cx = 0, cy = 0, cz = 0;
      for (let v = v0; v < v1; v++) { pts.push([G.vx[v], G.vy[v], G.vz[v]]); cx += G.vx[v]; cy += G.vy[v]; cz += G.vz[v]; }
      pts.push([cx / (v1 - v0), cy / (v1 - v0), cz / (v1 - v0)]);
      for (const [x, y, z] of pts) for (const S of solids) if (insideRuns(S.pos, S.idx, x, z).some(([lo, hi]) => y + 0.05 > lo + 0.01 && y < hi - climb)) bad.push(`${N.names[gi]} polygon ${p} at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
    }
  });
  return bad;
}

test('navigation: no navmesh polygon lies inside a part (turned boxes, hulls, a closed exact mesh), polygon by polygon', () => {
  for (const map of [
    yard([obj('tall-turned', [box(-6, -2, -3, 2, -0.05, 1.2, 0.5)]), obj('hull', [frustum(1, -2, 4, 2, -0.05, 1.5)]), obj('l', [lMesh(-0.05, 1.3)], { at: [c(5), c(5)] }), obj('step', [box(-6, 5, -3, 8, -0.05, 0.45, 0.3)])]),
    SHAPEGROUND,
  ]) {
    const M = generateAuthored(map, rules).model, N = NavWorld.build(M, rules);
    try {
      assert.deepEqual(polygonsInside(M, N), [], map.id);
      assert.ok(N.graphs.every((G) => G.n > 0), `${map.id}: every group has a navmesh`);
    } finally { N.dispose(); }
  }
});

test('navigation on the test ground: the terraces are walkable for every group; under the overhang for Large but not Extra Large', () => {
  const M = generateAuthored(SHAPEGROUND, rules).model, N = NavWorld.build(M, rules), out = new Float64Array(3);
  try {
    const at = (g: number, x: number, y: number, z: number) => { const p = N.locate(g, x, y, z, 0.3, out); return p === NONE ? NaN : out[1]; };
    for (let g = 0; g < 3; g++) { assert.ok(Math.abs(at(g, -10, 1.2, 10) - 1.2) < 0.05, `group ${g} on the first terrace`); assert.ok(Math.abs(at(g, -15.5, 2.4, 10) - 2.4) < 0.05, `group ${g} on the second`); }
    assert.ok(Math.abs(at(1, -17.9, 0, 0)) < 0.05, 'Large under the overhang');
    assert.ok(!(Math.abs(at(2, -17.9, 0, 0)) < 0.05), 'Extra Large not under it');
  } finally { N.dispose(); }
});

test('the lens passes a prop hull of a lens-pass role, and a turned prop box by its own frame', () => {
  const M = generateAuthored(yard([
    obj('bush', [frustum(-2, -2, 0, 0, -0.05, 1.2)], { roles: { top: 'foliage', side: 'foliage' }, kind: 'foliage' }),
    obj('crate', [box(3, -1, 5, 0, -0.05, 1, 0.5)], { roles: { top: 'cover', side: 'cover' } }),
  ]), rules).model;
  const I = new PropIndex(M, ['foliage', 'cover']);
  assert.equal(I.size, 2);
  assert.ok(I.has(-1, 0.6, -1), 'inside the hull');
  assert.ok(!I.has(-1, 1.5, -1), 'over it');
  const T = M.colliders.find((q) => q.shape === 'box' && q.yaw !== 0) as Extract<Collider, { shape: 'box' }>;
  const K = boxCornersOf(T.centre, T.half, T.yaw);
  // 5 cm in from the turned corner +x +z (q = 7 is a top corner): inside; the same offset mirrored is outside the box
  const q7 = K[7], q4 = K[3];
  const toC = (p: number[], d: number) => [p[0] + (T.centre[0] - p[0]) * d, p[2] + (T.centre[2] - p[2]) * d];
  const [ix, iz] = toC(q7, 0.05), [ox, oz] = toC(q7, -0.05);
  assert.ok(I.has(ix, 0.5, iz), 'just inside a turned corner');
  assert.ok(!I.has(ox, 0.5, oz, 0), 'just outside it');
  void q4;
});

const MESH = (map: string, shapes: boolean, collide: boolean) => ({ physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map, shapes }, ...(collide ? { collision: { actors: true, preset: 'mass' } } : {}) });
const run = (map: string, shapes: boolean, collide: boolean, species = 'croconaw', ticks = 120) => {
  const ctx = createRun({ mode: RANGE, seed: 1, species, targets: map === 'shapeground' ? SHAPEGROUND_TARGETS : RANGE_TARGETS, ruleOverrides: MESH(map, shapes, collide) as never });
  try {
    for (let t = 0; t < ticks; t++) step(ctx, { ...NO_INPUT, mx: t < 60 ? -1 : 0, mz: t < 60 ? -0.4 : 0 });
    return stateHash(ctx);
  } finally { disposeRun(ctx); }
};

test('the shape switch: the test ground refuses without it and loads with it; the range plays the same either way; all four combinations with PC\'s switch run', () => {
  assert.throws(() => run('shapeground', false, false), /needs rules\.world\.shapes/);
  assert.throws(() => run('shapeground', false, true), /needs rules\.world\.shapes/);
  for (const collide of [false, true]) {
    assert.equal(run('range', true, collide), run('range', false, collide), `the range with PC ${collide ? 'on' : 'off'}: the switch changes nothing`);
    assert.ok(run('shapeground', true, collide), `the test ground with PC ${collide ? 'on' : 'off'}`);
  }
});

test('the test ground: its targets stand; the validation set (one hero per size class and a glider) spawns, walks and stands on the boulder', () => {
  const heroes = ['pichu', 'totodile', 'croconaw', 'tauros', 'feraligatr', 'charizard'];
  assert.ok(traversalOf(SPECIES_BY_ID.charizard).glide, 'Charizard glides');
  for (const sp of heroes) {
    const ctx = createRun({ mode: RANGE, seed: 1, species: sp, targets: SHAPEGROUND_TARGETS, ruleOverrides: MESH('shapeground', true, false) as never });
    try {
      assert.equal(ctx.targets!.slot.filter((s) => s >= 0).length, SHAPEGROUND_TARGETS.targets.length, `${sp}: every target stands`);
      const P = ctx.player;
      for (let t = 0; t < 60; t++) step(ctx, { ...NO_INPUT, mx: -1 });
      assert.ok(P.x < -1 && P.grounded, `${sp} walks`);
      // set down over the boulder's middle: it comes to rest on the top (2.2 m at the crown)
      P.x = P.px = -8; P.z = P.pz = -12; P.y = P.py = 3; P.vx = P.vz = P.vy = 0; P.grounded = false;
      for (let t = 0; t < 90; t++) step(ctx, NO_INPUT);
      assert.ok(P.grounded && P.y > 1.9 && P.y < 2.25, `${sp} stands on the boulder: feet ${P.y.toFixed(3)}`);
    } finally { disposeRun(ctx); }
  }
});
