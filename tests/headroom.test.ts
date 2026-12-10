// R1 headroom (docs/SIZING.md "Headroom", ledger Stage 6C): a body's sim height (class height × tilt × role size, from
// src/rules/sizing.ts) meets slabs overhead. A rising head stops at the underside, a body taller than the gap under a
// slab does not walk or jump in under it (the controller's capsule), and wide routing leaves such gaps out for that body
// only. (X1b-3: the tile World's slab test, its moveBody and the tile generators' deck clearance went with them.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, step } from '../src/sim/run';
import type { MeshWorld } from '../src/sim/meshworld';
import { worldOf } from '../src/sim/worldquery';
import { testMap } from './fixtures/testmaps';
import { spawnEnemy } from '../src/sim/enemies';
import { NO_INPUT, type SimContext } from '../src/sim/types';
import { SPECIES_BY_ID } from '../src/rules/species';
import { enemyHeight, partnerFootprint, partnerHeight } from '../src/rules/sizing';

/** a head stopped under a slab rests within this of its underside (the tile World's HEAD_EPS, deleted at X1b-3) */
const HEAD_EPS = 1e-3;

/** X1b-1: a run as `species` with no enemies on a test map with a deck 6 m square, its west edge at x 0, its underside
 *  3.70 m up (the kit's rung; the tile deck's was 2.4 m) and its slab 0.6 m */
function scene(species: string): { ctx: SimContext; edge: number; z: number; under: number } {
  const under = 3.7, map = testMap([{ x0: 0, x1: 6, z0: -3, z1: 3, bottom: under, top: under + 0.6 }], 40, [-10, 0]);
  const ctx = createRun({ seed: 1, species, ruleOverrides: { world: { map } } as never });
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear();
  return { ctx, edge: 0, z: 0, under };
}

test('headroom: a jump under a deck stops the head at the underside (P4: Feraligatr, head +1.60 m before)', () => {
  const { ctx, edge, z, under } = scene('feraligatr');
  const P = ctx.player, tall = partnerHeight(P.species, ctx.rules);
  P.x = P.px = edge + 3; P.z = P.pz = z; P.y = P.py = 0; P.vy = 0; P.grounded = true;
  let head = -Infinity;
  for (let t = 0; t < 90; t++) { step(ctx, { ...NO_INPUT, jump: t === 0 }); head = Math.max(head, P.y + tall); }
  assert.ok(head <= under + HEAD_EPS, `head ${head.toFixed(3)} ≤ underside ${under}`);
  assert.ok(head > under - 0.01, 'and the jump does reach it');
  assert.ok(P.grounded && Math.abs(P.y) < 1e-6, 'lands back on the ground');
});

/** X1b-1: a station of the 3D range (src/rules/maps/range.ts): its point (x, z) */
function station(ctx: SimContext, name: string): [number, number] {
  const m = (ctx.world as unknown as MeshWorld).model.markers.find((q) => q.kind === 'station' && q.name === name);
  if (!m) throw new Error(`no station ${name}`);
  return [m.position[0], m.position[2]];
}

test('headroom: walking at a 2.00 m ceiling, Feraligatr (2.29 m) stops at the door while Meganium (1.77 m) walks under; neither ends a tick in the ceiling', () => {
  // X1b-1: the 3D range's low room (low-ceiling: a 2.00 m ceiling admits Large and refuses Extra Large, its door on the
  // field side at z -54) in place of a 2.4 m tile deck, with a pair of bodies either side of its height (Onix and
  // Feraligatr were either side of 2.4 m)
  for (const [species, under] of [['feraligatr', false], ['meganium', true]] as const) {
    const ctx = createRun({ seed: 1, species });
    for (let e = 0; e < ctx.enemies.hi; e++) if (ctx.enemies.alive[e]) ctx.enemies.kill(e);
    const W = worldOf(ctx), P = ctx.player, tall = partnerHeight(P.species, ctx.rules), foot = partnerFootprint(P.species, ctx.rules), [x] = station(ctx, 'low-ceiling');
    P.x = P.px = x; P.z = P.pz = -51; P.y = P.py = W.surfaceAt(x, 0.1, -51); P.vx = P.vy = P.vz = 0; P.grounded = true;
    for (let t = 0; t < 120; t++) {
      // walk in, with a few jumps on the way (an airborne body meets the ceiling from its feet)
      step(ctx, { ...NO_INPUT, mz: -1, jump: t % 30 === 0 });
      // the body on Rapier is its capsule (footprint and height, a rounded top: docs/LOCOMOTION.md "Resolvers"), so the
      // check is the capsule's, as navwalk's on physics (a cylinder of the footprint reads into a lintel the dome clears)
      assert.ok(ctx.physics!.bodyClear(W, P.x, P.y, P.z, foot, tall, 2e-3), `${species}: clear of the ceiling at tick ${t} (z ${P.z.toFixed(2)}, y ${P.y.toFixed(2)})`);
    }
    if (under) assert.ok(P.z < -55.5, `${species} is under the ceiling (z ${P.z.toFixed(2)})`);
    else assert.ok(P.z > -54, `${species} stays outside (z ${P.z.toFixed(2)})`);
  }
});

test('headroom: wide routing and placement use the body height (a room is left out only for a body it does not fit)', () => {
  // X1b-1: the navmesh's width groups carry the height (docs/OVERHAUL_3D.md "Navigation (I3)"): on the 3D range the low
  // room (2.00 m) is on the Large group's mesh and not on the Extra Large one's, in place of a tile underpass under a 2.4 m
  // deck on a generated location
  const ctx = createRun({ seed: 1, species: 'feraligatr' });
  const W = worldOf(ctx), [x, z] = station(ctx, 'low-ceiling'), [fx, fz] = station(ctx, 'firing-field');
  const ground = W.surfaceAt(x, 0.1, z), under = W.headroomOver(x, ground, z, 0.3);
  assert.ok(Math.abs(under - ground - 2) < 0.01, `the range's 2.00 m ceiling (${(under - ground).toFixed(2)})`);
  // the player stands in the field: the Large group's field reaches the room, the Extra Large group's does not
  W.setNavGoal(fx, W.surfaceAt(fx, 0.1, fz), fz);
  assert.ok(W.navReached('player', x, ground, z, true), 'Meganium\'s group (Large) has a wide route into the room');
  assert.equal(W.navReached('player', x, ground, z, false), false, 'Feraligatr\'s group (Extra Large) has none');
  // placement: a tall body put down there goes where it fits, never under the ceiling
  const [px, pz] = W.place(x, ground, z, 0.88, true, true, 2.29), py = W.surfaceAt(px, ground, pz);
  assert.ok(W.fitsAt(px, py, pz, 0.88, 0.6, 2.29), `placed clear of the ceiling at ${px.toFixed(2)},${pz.toFixed(2)}`);
  assert.ok(W.headroomOver(px, py, pz, 0.88) - py >= 2.29, 'with headroom for its height');
  const [qx, qz] = W.place(x, ground, z, 0.66, true, true, 1.77);
  assert.ok(Math.hypot(qx - x, qz - z) < 0.5, `a body that fits is put down where asked (${qx.toFixed(2)},${qz.toFixed(2)} for ${x},${z})`);
});

// tall giants (docs/SIZING.md "Giants"): an Extra Large body's height is its drawn size × (class height ÷ class visual),
// and headroom reads it like any other height

test('headroom (tall giants): a wild Onix carries its drawn height in its hit window and its spawn fit', () => {
  // X1b-1: the walk at a 2.7 m gap (Onix, as tall as drawn, stops; Feraligatr walks under) has no 3D fixture: G2a's skip
  // (tests/x1bskips.test.ts). This half needs no gap
  const ctx = createRun({ seed: 1, species: 'totodile' });
  const e = spawnEnemy(ctx, 'onix', ctx.player.x + 6, ctx.player.z);
  assert.ok(enemyHeight(SPECIES_BY_ID.onix, 1, ctx.rules) > 2.7, 'Onix is taller than 2.7 m');
  assert.equal(ctx.enemies.tall[e], Math.fround(enemyHeight(SPECIES_BY_ID.onix, 1, ctx.rules)), 'E.tall (float32)');
});
