import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { testMap, tileBox, type Box } from './fixtures/testmaps';
import { defaultRules } from '../src/rules/defaults';
import { spawnEnemy } from '../src/sim/enemies';
import { spawnBody, TEAM } from '../src/sim/bodies';
import { projectileSystem } from '../src/sim/effects';
import { PK } from '../src/sim/pools';
import { dcos, dsin } from '../src/core/detmath';
import { SPECIES, SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf } from '../src/rules/sizing';
import type { MeshWorld } from '../src/sim/meshworld';
import { createRun, step } from '../src/sim/run';
import { botInput } from '../src/sim/bot';
import { Grid } from '../src/core/grid';
import { Rng } from '../src/core/rng';
import type { SimContext } from '../src/sim/types';
import { runEnded as ended } from '../scripts/lib/ended';
import { crowd } from '../scripts/lib/crowd';
import {
  CF, Contacts, MASK, QF, SK, SK_ACTOR, SK_WORLD, overlapCylinder, overlapSector, spatialQuery, sweep, sweepTo,
} from '../src/sim/spatial';

// Phase 2A spatial queries (src/sim/spatial.ts; docs/THIRD_PERSON_IMPLEMENTATION.md §12): the actor half of the sweeps
// and overlaps, the shots, the broad phase and determinism. The tile World's column-model tests (terrain, stairs, decks,
// walls, corners, fat sweeps, the sampled sight line with F12's todo) went with it at X1b-3 (docs/tasks/X1b-3.md
// "Record"); the world half is Rapier's (tests/physics.test.ts).

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;
const kindOf = (o: Contacts, i: number): number => o.kind[i];
const count = (o: Contacts): number => o.n;
const occluded = (o: Contacts): number => o.occluded;

// ------------------------------------------------------------------------------------------------ actors and shots (X1b-1)
// The actor half of the sweeps and overlaps (src/sim/spatial.ts: "the actor half below is the same either way") and the
// shots of effects.ts, on the 3D stack: a run on a test map of the G1a kit (tests/fixtures/testmaps.ts) in place of a
// private flat tile world. Cell i of the tile scenes (their tile index) is centred at i − 50 m, so their distances hold;
// walls are 1 m blocks 3.70 m high, decks the kit's rungs. The world these meet is Rapier's: a standing block is terrain
// to the queries and a world contact's id is its collider's index (I1a D3).
const c = (i: number) => i - 50;
const x0 = (i: number) => i - 50.5;
/** a run on a test map of `boxes`, no enemies or bodies, the partner far off the scenes at (−30, −30) */
function scene3(boxes: Box[] = [], rules?: object): { ctx: SimContext } {
  const ctx = createRun({ seed: 1, species: 'cyndaquil', ruleOverrides: { ...(rules ?? {}), world: { map: testMap(boxes, 40, [-30, -30]) } } as never });
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear();
  ctx.player.x = ctx.player.px = -30; ctx.player.z = ctx.player.pz = -30; ctx.player.y = 0;
  ctx.grid.rebuild(ctx.enemies.hi, ctx.enemies.x, ctx.enemies.z, ctx.enemies.alive);
  return { ctx };
}
function speciesOf(cls: string): string {
  const sp = SPECIES.filter((s) => bodyOf(s, defaultRules.size).sizeClass === cls && !bodyOf(s, defaultRules.size).authored && !s.flying).map((s) => s.id).sort();
  assert.ok(sp.length, `a ${cls} species`);
  return sp[0];
}
/** an enemy of `id` with its feet at (x, y, z), out of its spawn guard; the grid rebuilt */
function put(ctx: SimContext, id: string, x: number, y: number, z: number, radius?: number): number {
  const E = ctx.enemies, e = spawnEnemy(ctx, id, x, z);
  E.x[e] = E.px[e] = x; E.z[e] = E.pz[e] = z; E.y[e] = E.py[e] = y; E.spawnT[e] = 1; E.hp[e] = E.maxHp[e] = 1e6;
  if (radius !== undefined) E.radius[e] = radius;
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  return e;
}
/** the index of the test map's standing box over plan point (x, z) among the model's colliders */
function colliderAt(ctx: SimContext, x: number, z: number): number {
  const C = (ctx.world as unknown as MeshWorld).model.colliders;
  const k = C.findIndex((q) => q.shape === 'box' && q.centre[1] > 0 && Math.abs(q.centre[0] - x) <= q.half[0] && Math.abs(q.centre[2] - z) <= q.half[2]);
  assert.ok(k >= 0, `a collider at ${x}, ${z}`);
  return k;
}

/** the scene of the real projectile system: a straight player shot along −z at 26 m/s (a bolt), radius 0.4. `traj` 0 is
 *  the legacy planar shot (end-of-tick point test, grid order: the bot and the fixed views); 1 the linear 3D shot the
 *  spatial aim launches (Phase 2B: swept, contact order) */
function shoot(ctx: SimContext, x: number, z: number, speed: number, pierce: number, traj = 0): number {
  const Pr = ctx.projectiles, i = Pr.spawn();
  Pr.kind[i] = PK.straight; Pr.x[i] = x; Pr.z[i] = z; Pr.y[i] = 0.8; Pr.vx[i] = 0; Pr.vz[i] = -speed; Pr.speed[i] = speed;
  Pr.life[i] = Pr.maxLife[i] = 1.5; Pr.dmg[i] = 1; Pr.radius[i] = 0.4; Pr.pierce[i] = pierce; Pr.move[i] = 0; Pr.element[i] = 0;
  Pr.traj[i] = traj; Pr.vy[i] = 0; Pr.oy[i] = 0.8; Pr.rem[i] = speed * 1.5;
  return i;
}

/** a Tiny enemy 1 cm inside a 0.4 m shot's reach of the line x, centred between two tick ends of a shot moving −z at
 *  `step` m per tick from z0 (tick 11 ends half a step before it, tick 12 half a step past it) */
function graze(ctx: SimContext, x: number, step: number) {
  const ez = c(40), e = put(ctx, speciesOf('tiny'), x, 0, ez);
  const lat = ctx.enemies.radius[e] + 0.4 - 0.01;
  ctx.enemies.x[e] = ctx.enemies.px[e] = x + lat;
  ctx.grid.rebuild(ctx.enemies.hi, ctx.enemies.x, ctx.enemies.z, ctx.enemies.alive);
  return { e, lat, z0: ez + 11.5 * step };
}

test('giants: a ray at 0.85 of Onix\'s drawn height hits, above the class height; a 0.3 m bolt at 95 % of it hits', () => {
  // an Extra Large body's hit window is 0.892 x its drawn height, so a shot at the upper body of the sprite lands; the
  // class height (where the window stopped before the size-extremes flip) is below the aim height
  const on = bodyOf(SPECIES_BY_ID.onix), classH = defaultRules.size.classes[4].height;
  const h = 0.85 * on.visualM;
  assert.ok(classH < h && h < on.height, `class height ${classH} / window ${on.height.toFixed(2)} m bracket ${h.toFixed(2)} m`);
  const shot = (over: object | undefined, y: number, r: number) => {
    const { ctx } = scene3([], over), z = c(50);
    const e = put(ctx, 'onix', c(60), 0, z), out = new Contacts();
    sweep(ctx, c(50), y, z, 1, 0, 0, 20, spatialQuery({ mask: SK.enemy, block: 0, actorR: r, actorH: r }), out);
    return { hit: [...out.id.subarray(0, out.n)].includes(e), tall: ctx.enemies.tall[e] };
  };
  const rayOn = shot(undefined, h, 0);
  assert.ok(Math.abs(rayOn.tall - on.height) < 1e-5, 'E.tall carries the body');
  assert.ok(rayOn.hit, 'the ray hits');
  assert.ok(!shot(undefined, on.height + 0.05, 0).hit, 'a ray just over the window passes');
  assert.ok(shot(undefined, 0.95 * on.visualM, 0.3).hit, 'a 0.3 m bolt at 95 % of the drawn height hits');
});

test('actors: size-class cylinders; actor radius and half-height inflate the volume exactly', () => {
  const { ctx } = scene3(), z = c(50);
  const tiny = put(ctx, speciesOf('tiny'), c(50), 0, z), xl = put(ctx, speciesOf('xl'), c(60), 0, z);
  const E = ctx.enemies, out = new Contacts(), q = spatialQuery({ mask: SK.enemy, block: 0 });
  assert.ok(E.tall[tiny] < 0.8 && E.tall[xl] > 2 && E.radius[tiny] < 0.4 && E.radius[xl] > 0.8, 'real class bodies');
  // at 1.0 m: over the Tiny body, into the Extra Large one
  sweep(ctx, c(45), 1.0, z, 1, 0, 0, 30, q, out);
  assert.deepEqual([...out.id.subarray(0, out.n)], [xl]);
  assert.ok(near(out.t[0], c(60) - E.radius[xl] - c(45), 1e-5) && near(out.nx[0], -1, 1e-6));
  // 0.6 m off both axes at 0.3 m: misses Tiny (r 0.32) as a ray, hits it with a 0.4 m shot radius
  sweep(ctx, c(45), 0.3, z + 0.6, 1, 0, 0, 30, q, out);
  assert.deepEqual([...out.id.subarray(0, out.n)], [xl]);
  sweep(ctx, c(45), 0.3, z + 0.6, 1, 0, 0, 30, { ...q, actorR: 0.4 }, out);
  assert.deepEqual([...out.id.subarray(0, out.n)], [tiny, xl]);
  // 0.3 m over the Tiny head: a ray misses, a 0.4 m half-height touches it on its top cap
  const top = E.y[tiny] + E.tall[tiny];
  sweep(ctx, c(45), top + 0.3, z, 1, 0, 0, 10, q, out);
  assert.equal(out.n, 0);
  sweep(ctx, c(45), top + 0.3, z, 1, 0, 0, 10, { ...q, actorH: 0.4 }, out);
  assert.equal(out.n, 1);
  // straight down onto it: the top cap, normal up
  sweep(ctx, c(50), 3, z, 0, -1, 0, 5, q, out);
  assert.ok(out.n === 1 && near(out.t[0], 3 - top, 1e-6) && out.ny[0] === 1);
  // the trainer's partner is a cylinder too (an enemy shot's mask), and is never its own target
  const P = ctx.player;
  P.x = c(70); P.z = z; P.y = 0;
  sweep(ctx, c(66), 0.5, z, 1, 0, 0, 10, spatialQuery({ mask: MASK.hostile }), out);
  assert.ok(out.n === 1 && kindOf(out, 0) === SK.player && out.flags[0] & CF.block);
  sweep(ctx, P.x, 0.5, z, 1, 0, 0, 10, spatialQuery({ mask: MASK.hostile, selfKind: SK.player, selfId: 0 }), out);
  assert.equal(out.n, 0, 'self ignored');
  sweep(ctx, P.x, 0.5, z, 1, 0, 0, 10, spatialQuery({ mask: MASK.hostile }), out);
  assert.ok(out.n === 1 && out.t[0] === 0 && out.flags[0] & CF.initial, 'without self-ignore: a start inside the partner');
});

test('a sweep of infinite length meets what the same sweep of 1e4 m meets (X1b-3: it went NaN on the mesh world)', () => {
  const { ctx } = scene3([tileBox(62, 62, 50, 50, 3.7)]), z = c(50), sp = speciesOf('medium');
  put(ctx, sp, c(55), 0, z);
  const q = spatialQuery({ mask: MASK.shot, pierce: Infinity }), a = new Contacts(), b = new Contacts();
  sweep(ctx, c(50), 0.5, z, 1, 0, 0, Infinity, q, a);
  sweep(ctx, c(50), 0.5, z, 1, 0, 0, 1e4, q, b);
  const rows = (o: Contacts) => [...o.id.subarray(0, o.n)].map((id, k) => [id, o.kind[k], o.flags[k], o.t[k]]);
  assert.ok(a.n === 2, `the enemy and the wall (${a.n} contacts)`);
  assert.deepEqual(rows(a), rows(b));
  assert.equal(a.stopT, b.stopT);
});

test('ordered contacts and penetration: nearest first whatever the slot order; pierce counts; walls end every list', () => {
  const { ctx } = scene3([tileBox(62, 62, 50, 50, 3.7)]), z = c(50), sp = speciesOf('medium');
  // slots in reverse distance order, and one behind the wall (a 1 m wall 3.70 m high on cell (62, 50))
  const far = put(ctx, sp, c(59), 0, z), mid = put(ctx, sp, c(56), 0, z), nearE = put(ctx, sp, c(53), 0, z), hidden = put(ctx, sp, c(64), 0, z);
  const wallId = colliderAt(ctx, c(62), c(50));
  const out = new Contacts(), ids = () => [...out.id.subarray(0, out.n)], kinds = () => [...out.kind.subarray(0, out.n)], flags = () => [...out.flags.subarray(0, out.n)];
  const go = (q: Partial<Parameters<typeof spatialQuery>[0]>) => sweep(ctx, c(50), 0.5, z, 1, 0, 0, 30, spatialQuery({ mask: MASK.shot, ...q }), out);
  go({ pierce: 0 });
  assert.deepEqual(ids(), [nearE]); assert.deepEqual(flags(), [CF.block]);
  go({ pierce: 1 });
  assert.deepEqual(ids(), [nearE, mid]); assert.deepEqual(flags(), [CF.pierced, CF.block]);
  go({ pierce: Infinity });
  // X1b-1: on Rapier a world contact's id is its collider's index, and a standing block is terrain (the tile wall's was
  // its tile index and SK.wall)
  assert.deepEqual(ids(), [nearE, mid, far, wallId]); assert.deepEqual(kinds(), [SK.enemy, SK.enemy, SK.enemy, SK.terrain]);
  assert.deepEqual(flags(), [CF.pierced, CF.pierced, CF.pierced, CF.block]);
  assert.ok(out.stop === 3 && near(out.stopT, x0(62) - c(50), 1e-4), `stops at the wall's face (${out.stopT})`); // Rapier's f32 (I1a D2)
  go({ block: 0 });
  assert.deepEqual(flags(), [CF.overlap, CF.overlap, CF.overlap, CF.block], 'enemies as overlaps; the wall still blocks');
  assert.ok(!ids().includes(hidden), 'nothing behind the wall');
  go({ mask: SK.enemy, pierce: Infinity });
  assert.deepEqual(ids(), [nearE, mid, far, hidden], 'walls ignored by the mask');
  for (let p = 1; p < out.n; p++) assert.ok(out.t[p] > out.t[p - 1]);
  // capacity: a short list keeps the nearest, marks truncation and does not claim a clear path
  const small = new Contacts(2);
  sweep(ctx, c(50), 0.5, z, 1, 0, 0, 30, spatialQuery({ mask: SK.enemy, pierce: Infinity }), small);
  assert.ok(small.truncated && small.n === 2 && small.id[0] === nearE && small.id[1] === mid && small.stop === -1 && near(small.stopT, small.t[1]));
});

test('overlapping obstacles: an enemy against a wall, overlapping enemies, and exact ties broken by kind then id', () => {
  const { ctx } = scene3([tileBox(55, 55, 50, 50, 3.7)]), z = c(50), sp = speciesOf('medium');
  const face = x0(55);
  // centre 0.2 m inside the wall: its front still stands proud of the face, so it is reached first
  const e = put(ctx, sp, face + 0.2, 0, z), out = new Contacts();
  sweep(ctx, c(50), 0.5, z, 1, 0, 0, 30, spatialQuery({ pierce: Infinity }), out);
  assert.equal(out.n, 2); assert.equal(out.id[0], e); assert.equal(kindOf(out, 1), SK.terrain);
  // two enemies overlapping each other on the line, then a tie: two at mirrored offsets meet the ray at the same t
  const { ctx: c2 } = scene3(), z2 = c(50);
  const b = put(c2, sp, c(54) + 0.3, 0, z2), a = put(c2, sp, c(54), 0, z2);
  sweep(c2, c(50), 0.5, z2, 1, 0, 0, 30, spatialQuery({ mask: SK.enemy, pierce: Infinity }), out);
  assert.deepEqual([...out.id.subarray(0, out.n)], [a, b], 'the overlapping pair in entry order');
  const { ctx: c3 } = scene3(), z3 = c(50);
  const s1 = put(c3, sp, c(54), 0, z3 + 0.3), s0 = put(c3, sp, c(54), 0, z3 - 0.3);
  sweep(c3, c(50), 0.5, z3, 1, 0, 0, 30, spatialQuery({ mask: SK.enemy, pierce: Infinity }), out);
  assert.ok(out.n === 2 && out.t[0] === out.t[1], 'an exact tie');
  assert.deepEqual([...out.id.subarray(0, 2)], [Math.min(s0, s1), Math.max(s0, s1)], 'broken by id');
  // a tie between cover and an enemy: cover wins (bounds, wall, deck, terrain, liquid, body, player, enemy)
  const { ctx: c4 } = scene3([tileBox(55, 55, 50, 50, 3.7)]), z4 = c(50);
  const R = 0.5, e4 = put(c4, sp, x0(55) + R, 0, z4, R);
  sweep(c4, c(50), 0.5, z4, 1, 0, 0, 30, spatialQuery({ pierce: Infinity }), out);
  assert.ok(count(out) === 1 && kindOf(out, 0) === SK.terrain && out.flags[0] & CF.block, `the enemy touching the face at the same t is behind cover (${e4})`);
});

test('layers and filters: a deck between a shooter and an enemy; bodies by team; spawn guard', () => {
  // X1b-1: a deck over the 5 × 5 cells round (i, j), its underside 2.00 m and its top 3.70 m (the kit's rungs; the tile
  // deck's were 2.4 m and 3 m)
  const i = 50, j = 50, TOP = 3.7, { ctx } = scene3([tileBox(i - 2, i + 2, j - 2, j + 2, TOP, 2)]), sp = speciesOf('medium');
  const top = put(ctx, sp, c(i), TOP, c(j)), out = new Contacts(), E = ctx.enemies;
  // from under the deck, aimed at the enemy standing on it: the slab first, nothing past it
  sweepTo(ctx, c(i) - 1, 0.5, c(j), c(i), TOP + E.tall[top] / 2, c(j), spatialQuery(), out);
  assert.ok(out.n === 1 && kindOf(out, 0) === SK.deck && out.ny[0] === -1, 'the underside blocks');
  // from the deck itself it is a clear shot
  sweepTo(ctx, c(i) - 2, TOP + 0.5, c(j), c(i) + 2, TOP + 0.5, c(j), spatialQuery(), out);
  assert.ok(out.n === 1 && kindOf(out, 0) === SK.enemy && out.id[0] === top);
  // a body: tested only for the teams the query names; a bounding cylinder of 2r
  const b = spawnBody(ctx, 'rock', c(70), c(50), 0, 0, TEAM.neutral);
  ctx.bodies.y[b] = 0;
  sweep(ctx, c(66), 0.5, c(50), 1, 0, 0, 10, spatialQuery({ mask: SK.body }), out);
  assert.ok(out.n === 1 && out.id[0] === b && kindOf(out, 0) === SK.body);
  sweep(ctx, c(66), 0.5, c(50), 1, 0, 0, 10, spatialQuery({ mask: SK.body, bodyTeams: 1 << TEAM.enemy }), out);
  assert.equal(out.n, 0, 'neutral bodies filtered out');
  // the spawn guard (rules.spatial.spawnGuard), unless the query asks for spawning enemies
  const fresh = put(ctx, sp, c(80), 0, c(50));
  E.spawnT[fresh] = 0.1;
  sweep(ctx, c(76), 0.5, c(50), 1, 0, 0, 10, spatialQuery({ mask: SK.enemy }), out);
  assert.equal(out.n, 0);
  sweep(ctx, c(76), 0.5, c(50), 1, 0, 0, 10, spatialQuery({ mask: SK.enemy, flags: QF.spawning }), out);
  assert.equal(out.n, 1);
});

test('overlaps: an upright cylinder and an exact sector, with vertical bands and line of sight', () => {
  // X1b-1: a deck over cells 52..54 × 49..51, its underside 2.00 m and its top 3.70 m (the tile deck's top was 3 m)
  const { ctx } = scene3([tileBox(52, 54, 49, 51, 3.7, 2)]), x = c(50), z = c(50), sp = speciesOf('medium'), out = new Contacts();
  const ground = put(ctx, sp, x + 1.5, 0, z), deckE = put(ctx, sp, x + 3, 3.7, z), farE = put(ctx, sp, x - 2.2, 0, z);
  const q = spatialQuery({ mask: SK_ACTOR & ~SK.player });
  overlapCylinder(ctx, x, -0.5, 2, z, 3, q, out);
  assert.deepEqual([...out.id.subarray(0, out.n)], [ground, farE], 'nearest first; the enemy on the deck is outside the band');
  assert.ok(out.flags[0] === CF.overlap && near(out.t[0], 1.5, 1e-5));
  overlapCylinder(ctx, x, -0.5, 4, z, 3.2, q, out);
  assert.ok([...out.id.subarray(0, out.n)].includes(deckE), 'a taller band reaches the deck');
  overlapCylinder(ctx, x, -0.5, 4, z, 3.2, { ...q, flags: QF.sight }, out);
  assert.ok([...out.id.subarray(0, out.n)].includes(deckE) && out.occluded === 0, 'line of sight tests the world kinds in the mask: none here');
  overlapCylinder(ctx, x, -0.5, 4, z, 3.2, { ...q, mask: q.mask | MASK.los, flags: QF.sight }, out);
  assert.ok(![...out.id.subarray(0, out.n)].includes(deckE) && occluded(out) === 1, 'with them, the slab hides it from the centre');
  // a 45° half-angle wedge facing +x: an enemy at 60° and 2 m is 2·sin 15° = 0.518 m from the edge segment
  const { ctx: c2 } = scene3(), x2 = c(50), z2 = c(50), a = Math.PI / 3, cos45 = dcos(Math.PI / 4);
  const edge = 2 * dsin(Math.PI / 12);
  const inE = put(c2, sp, x2 + 2 * dcos(a), 0, z2 + 2 * dsin(a), edge + 0.01);
  const outE = put(c2, sp, x2 + 2 * dcos(a), 0, z2 - 2 * dsin(a), edge - 0.01);
  const behind = put(c2, sp, x2 - 1.5, 0, z2);
  const ahead = put(c2, sp, x2 + 3.4, 0, z2);
  overlapSector(c2, x2, -0.5, 2, z2, 3, 1, 0, cos45, spatialQuery({ mask: SK.enemy }), out);
  const got = [...out.id.subarray(0, out.n)];
  assert.ok(got.includes(inE) && !got.includes(outE) && !got.includes(behind), `the edge is exact (${got})`);
  assert.ok(got.includes(ahead), 'past the arc by less than its radius: its disc reaches in');
  // a zero-width wedge is a line, not a circle
  overlapSector(c2, x2, -0.5, 2, z2, 3, 1, 0, 1, spatialQuery({ mask: SK.enemy }), out);
  assert.deepEqual([...out.id.subarray(0, out.n)].sort(), [ahead].sort());
});

test('tunnelling: a swept shot meets a Tiny body it passes between two ticks', () => {
  const { ctx } = scene3(), x = c(50), step = 26 / 60, { e, lat, z0 } = graze(ctx, x, step);
  const rr = ctx.enemies.radius[e] + 0.4;
  assert.ok(lat < rr && Math.hypot(lat, step / 2) > rr, 'the tick ends both miss it; the path between them crosses it');
  const out = new Contacts(), q = spatialQuery({ mask: SK.enemy, actorR: 0.4, actorH: 0.4 });
  let met = -1;
  for (let t = 0; t < 30 && met < 0; t++) if (sweep(ctx, x, 0.5, z0 - t * step, 0, 0, -1, step, q, out)) met = t;
  assert.equal(met, 11, 'the tick segment that passes it meets it');
});

test('tunnelling (effects.ts, N2): a linear 3D shot meets the graze the legacy end-of-tick point test misses', () => {
  for (const traj of [1, 0]) {
    const { ctx } = scene3(), x = c(50), step = 26 / 60, { e, z0 } = graze(ctx, x, step);
    shoot(ctx, x, z0, 26, 0, traj);
    for (let t = 0; t < 30; t++) { projectileSystem.update(ctx, 1 / 60); ctx.time += 1 / 60; }
    const dmg = ctx.enemies.maxHp[e] - ctx.enemies.hp[e];
    if (traj) assert.ok(dmg > 0, `the 3D shot hits the body it passed through (dmg ${dmg})`);
    else assert.equal(dmg, 0, 'legacy: still tunnels (kept for the replay hashes until Stage 7B)');
  }
});

test('pierce order (effects.ts, N1): with pierce 0 a linear 3D shot stops on the first body it reaches; legacy takes grid order', () => {
  for (const traj of [1, 0]) {
    const { ctx } = scene3(), sp = speciesOf('tiny'), x = c(50), zn = c(40);
    const E = ctx.enemies;
    // the far one in the lower slot, the near one off the line: both inside reach on the same tick, near first by contact
    const far = put(ctx, sp, x, 0, zn - 0.45, 0.32), nearE = put(ctx, sp, x + 0.65, 0, zn, 0.32);
    const out = new Contacts();
    sweep(ctx, x, 0.5, zn + 5, 0, 0, -1, 10, spatialQuery({ mask: SK.enemy, actorR: 0.4, actorH: 1 }), out);
    assert.equal(out.id[0], nearE, 'contact order: the near one');
    shoot(ctx, x, zn + 26 / 60 * 12, 26, 0, traj);
    for (let t = 0; t < 20; t++) { projectileSystem.update(ctx, 1 / 60); ctx.time += 1 / 60; }
    const dn = E.maxHp[nearE] - E.hp[nearE], df = E.maxHp[far] - E.hp[far];
    if (traj) assert.ok(dn > 0 && df === 0, `near hit, far untouched: near ${dn} dmg, far ${df} dmg`);
    else assert.ok(dn === 0 && df > 0, `legacy: grid order reaches slot ${far} first (near ${dn}, far ${df}); kept until Stage 7B`);
  }
});

test('live crowd: the grid broad phase never misses what a brute-force pass finds; enemies stay inside gridSlack', () => {
  const ctx = createRun({ seed: 2, species: 'cyndaquil', mods: [crowd(330)] });
  // a buffer past any ray's crowd: a full one would cut the sweep short of the brute-force list
  const E = ctx.enemies, rng = new Rng(11), out = new Contacts(512), q = spatialQuery({ mask: SK.enemy, pierce: Infinity, actorR: 0.4, actorH: 0.4 });
  let maxMove = 0, compared = 0, contacts = 0, peak = 0;
  const brute: [number, number][] = [];
  while (ctx.time < 70 && !ended(ctx)) {
    ctx.player.hp = ctx.player.maxHp;
    step(ctx, botInput(ctx));
    peak = Math.max(peak, E.count);
    // movement since the grid was built this tick (E.px is the position when enemySystem began, right after the rebuild;
    // a relocation resets it, and the grid then has the old cell until the next rebuild)
    for (let e = 0; e < E.hi; e++) if (E.alive[e]) maxMove = Math.max(maxMove, Math.abs(E.x[e] - E.px[e]), Math.abs(E.z[e] - E.pz[e]));
    if (ctx.tick % 20 !== 0) continue;
    for (let s = 0; s < 20; s++) {
      const a = rng.range(0, Math.PI * 2), L = rng.range(2, 30), ox = ctx.player.x, oz = ctx.player.z, oy = ctx.player.y + 0.6;
      const dx = Math.cos(a), dz = Math.sin(a);
      sweep(ctx, ox, oy, oz, dx, 0, dz, L, q, out);
      brute.length = 0;
      for (let e = 0; e < E.hi; e++) {
        if (!E.alive[e] || E.spawnT[e] < ctx.rules.spatial.spawnGuard) continue;
        // the same closed cylinder test, done by hand against every enemy
        const R = E.radius[e] + 0.4, px = ox - E.x[e], pz = oz - E.z[e], b = px * dx + pz * dz, c = px * px + pz * pz - R * R, disc = b * b - c;
        if (disc < 0 || oy < E.y[e] - 0.4 || oy > E.y[e] + E.tall[e] + 0.4) continue;
        const t1 = -b - Math.sqrt(disc), t2 = -b + Math.sqrt(disc);
        if (t2 < 0 || t1 > L) continue;
        brute.push([Math.max(0, t1), e]);
      }
      brute.sort((p, r) => p[0] - r[0] || p[1] - r[1]);
      assert.deepEqual([...out.id.subarray(0, out.n)], brute.map((p) => p[1]), `tick ${ctx.tick}`);
      compared++; contacts += out.n;
    }
  }
  console.log(`broad phase: ${compared} sweeps against brute force at up to ${peak} enemies, ${contacts} contacts; largest move after the grid rebuild ${maxMove.toFixed(3)} m (gridSlack ${ctx.rules.spatial.gridSlack})`);
  assert.ok(peak > 250 && contacts > 100);
  assert.ok(maxMove < ctx.rules.spatial.gridSlack, `per-tick movement ${maxMove} within gridSlack`);
});

test('determinism: repeated replays, another grid cell size and an in-use grid.result give identical contacts', () => {
  const build = () => {
    // X1b-1: on the 3D range (the defaults; Mt. Moon's tile map before)
    const ctx = createRun({ seed: 3, species: 'totodile', mods: [crowd(200)] });
    while (ctx.time < 40 && !ended(ctx)) { ctx.player.hp = ctx.player.maxHp; step(ctx, botInput(ctx)); }
    return ctx;
  };
  const digest = (ctx: SimContext) => {
    const rng = new Rng(5), out = new Contacts(48), q = spatialQuery({ mask: SK_WORLD | SK_ACTOR, pierce: 3, actorR: 0.35, actorH: 0.35, worldR: 0.2, worldH: 0.2 });
    let h = 2166136261;
    const mix = (v: number) => { h = Math.imul(h ^ (Math.fround(v) * 1e4 | 0), 16777619) >>> 0; };
    for (let s = 0; s < 1500; s++) {
      const a = rng.range(0, Math.PI * 2), p = rng.range(-0.4, 0.4), L = rng.range(1, 30);
      sweep(ctx, ctx.player.x, ctx.player.y + 0.7, ctx.player.z, Math.cos(a) * Math.cos(p), Math.sin(p), Math.sin(a) * Math.cos(p), L, q, out);
      mix(out.n); for (let c = 0; c < out.n; c++) { mix(out.t[c]); mix(out.kind[c]); mix(out.id[c]); mix(out.flags[c]); mix(out.nx[c]); mix(out.ny[c]); mix(out.nz[c]); }
      overlapCylinder(ctx, ctx.player.x + Math.cos(a) * 3, ctx.player.y - 1, ctx.player.y + 2, ctx.player.z + Math.sin(a) * 3, rng.range(1, 5), { ...q, flags: QF.sight }, out);
      mix(out.n); mix(out.occluded); for (let c = 0; c < out.n; c++) { mix(out.t[c]); mix(out.id[c]); }
    }
    return h;
  };
  const a = build(), b = build();
  const ha = digest(a);
  assert.equal(digest(a), ha, 'the same query set twice');
  assert.equal(digest(b), ha, 'a second replay of the same run');
  // another grid: cells of 5 m instead of 3 (a different iteration order and other candidates)
  const g = new Grid(b.grid.extent, 5, b.rules.enemy.cap);
  g.rebuild(b.enemies.hi, b.enemies.x, b.enemies.z, b.enemies.alive);
  const keep = b.grid;
  b.grid = g;
  assert.equal(digest(b), ha, 'independent of the grid layout');
  b.grid = keep;
  // the shared grid.result buffer another system may be iterating is never touched
  const n = b.grid.query(b.player.x, b.player.z, 8), before = b.grid.result.slice(0, n);
  digest(b);
  assert.deepEqual(b.grid.result.slice(0, n), before);
  assert.equal(b.grid.resultCount, n);
});

test('no sim state changes: a query reads only (stateHash unchanged after thousands of queries)', async () => {
  const { stateHash } = await import('../src/sim/checksum');
  const ctx = createRun({ seed: 4, species: 'charmander' });
  while (ctx.time < 20 && !ended(ctx)) step(ctx, botInput(ctx));
  const h0 = stateHash(ctx), out = new Contacts(), q = spatialQuery({ mask: SK_WORLD | SK_ACTOR, pierce: Infinity });
  for (let s = 0; s < 3000; s++) {
    const a = s * 0.37;
    sweep(ctx, ctx.player.x, ctx.player.y + 0.6, ctx.player.z, Math.cos(a), 0, Math.sin(a), 25, q, out);
    overlapSector(ctx, ctx.player.x, ctx.player.y, ctx.player.y + 2, ctx.player.z, 4, Math.cos(a), Math.sin(a), 0.5, q, out);
  }
  assert.equal(stateHash(ctx), h0);
  // and stepping on afterwards matches a run that never queried
  const twin = createRun({ seed: 4, species: 'charmander' });
  while (twin.time < 20 && !ended(twin)) step(twin, botInput(twin));
  for (let t = 0; t < 300; t++) { step(ctx, botInput(ctx)); step(twin, botInput(twin)); }
  assert.equal(stateHash(ctx), stateHash(twin));
});
