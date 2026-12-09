// R1 headroom (docs/SIZING.md "Headroom", ledger Stage 6C): a body's sim height (class height × tilt × role size, from
// src/rules/sizing.ts) meets deck slabs. A rising head stops at the underside, a body taller than the gap under a deck
// does not walk or jump in under it (World.moveBody), and wide routing leaves such gaps out for that body only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { BIOMES } from '../src/rules/stages';
import { DECK_SLAB, HEAD_EPS, World } from '../src/sim/world';
import { createRun, step } from '../src/sim/run';
import type { MeshWorld } from '../src/sim/meshworld';
import { worldOf } from '../src/sim/worldquery';
import { TILE_RULES } from './fixtures/tilerules';
import { testMap } from './fixtures/testmaps';
import { spawnEnemy } from '../src/sim/enemies';
import { NO_INPUT, type SimContext } from '../src/sim/types';
import { SPECIES, SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf, enemyHeight, footprintOf, navWide, partnerFootprint, partnerHeight } from '../src/rules/sizing';
import { CLEARANCE } from '../src/world/locgen/decks';
import { LOCATIONS } from '../src/world/locations';

/** an authored world whose map is replaced by a private flat plain at height 0 with a 3.0 m deck (gap 2.4 m) over
 *  columns i0..i0+5, rows j0..j0+5 (the map arrays are copied: the base map is shared by every World) */
function deckWorld(rules: Rules = defaultRules, top = 3) {
  const W = new World(rules, BIOMES.meadow, 5);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: new Float32Array(n), wlevel: undefined };
  Object.assign(W, { map, over: map.over, voids: new Uint8Array(n) });
  const i0 = 40, j0 = 40;
  for (let j = j0; j < j0 + 6; j++) for (let i = i0; i < i0 + 6; i++) map.over[j * W.w + i] = top;
  /** west edge of the deck and the centre row, world coordinates */
  return { W, edge: i0 - W.half, z: j0 + 3 - W.half, under: top - DECK_SLAB };
}
test('headroom: the slab test reads the body height; on the deck nothing changes', () => {
  const { W, edge, z, under } = deckWorld();
  const x = edge + 2.5;
  assert.equal(under, 2.4);
  assert.equal(W.collides(x, z, 0, 0.6, under - 0.01), false, 'a body under the gap fits');
  assert.equal(W.collides(x, z, 0, 0.6, under), false, 'exactly the gap fits (an Extra Large body at the class height, 2.4 m)');
  assert.equal(W.collides(x, z, 0, 0.6, under + 0.01), true, 'a taller one meets the slab');
  assert.equal(W.collides(x, z, 0, 0.6), false, 'no height given: as before');
  assert.equal(W.collides(x, z, 1.0, 0.6, 1.5), true, 'airborne: from its feet (1.0 + 1.5 > 2.4)');
  assert.equal(W.collides(x, z, 3, 0.6, 9), false, 'on top of the deck there is no ceiling');
  assert.equal(W.headroomAt(x, z, 0), under);
  assert.equal(W.headroomAt(x, z, 3), Infinity, 'none for a body on the deck');
  // beside the deck: the footprint reaches under it, the centre does not
  assert.equal(W.headroomAt(edge - 0.5, z, 0, 0.88), under, 'an Extra Large footprint 0.5 m from the edge is under the slab');
  assert.equal(W.headroomAt(edge - 0.5, z, 0, 0.3), Infinity, 'a Tiny one is not');
});

test('headroom: World.moveBody stops a body taller than the gap at the deck edge and lets a shorter one walk under', () => {
  const { W, edge, z } = deckWorld();
  const out: [number, number] = [0, 0], r = 0.88;
  for (const [tall, under] of [[2.59, false], [2.25, true], [2.4, true]] as const) {
    let x = edge - 3;
    for (let s = 0; s < 40; s++) { W.moveBody(x, z, 0.2, 0, 0, 0.6, r, out, undefined, tall); x = out[0]; assert.ok(W.fits(x, z, 0, r - 2e-3, 0.6, tall), `${tall} m: clear of the slab at step ${s}`); }
    if (under) assert.ok(x > edge + 2, `${tall} m walks in under the deck (x ${(x - edge).toFixed(2)} past the edge)`);
    else assert.ok(x + r <= edge + 1e-3, `${tall} m stops with its footprint at the edge (${(x + r - edge).toFixed(3)} m)`);
  }
});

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

test('headroom: every narrow body the sim can field fits under the lowest deck gap the generators allow (the narrow field has no height classes)', () => {
  // the ordinary (tile-centre) flow field is not height-aware: that is sound only while no narrow body is taller than
  // the gap. The generators keep every deck CLEARANCE (2.9 m) above the ground under it, so the gap is ≥ 2.3 m
  const gap = CLEARANCE - DECK_SLAB, R = defaultRules;
  const bad: string[] = [];
  for (const sp of SPECIES) {
    if (sp.flying) continue;
    {
      const f = footprintOf(sp, 1, R);
      if (!navWide(f, R) && enemyHeight(sp, 1, R) > gap) bad.push(`${sp.id}: ${enemyHeight(sp, 1, R).toFixed(2)} m, footprint ${f.toFixed(2)}`);
    }
  }
  assert.deepEqual(bad, []);
  // and the maps keep the generators' promise (decks over open ground). X1b-1: the tile World of each location built
  // directly (no run: the tile code's own check, until X1b-3 deletes the generators)
  for (const id of Object.keys(LOCATIONS)) for (const seed of [1, 2]) {
    const W = new World({ ...TILE_RULES, worldgen: { ...TILE_RULES.worldgen, mode: 'generated', regionSeed: seed, locations: { meadow: id, dusk: id, badlands: id, frost: id } } } as Rules, BIOMES.meadow, seed);
    if (!W.over) continue;
    for (let k = 0; k < W.over.length; k++) if (W.over[k] > 0 && W.isOpen(k)) assert.ok(W.over[k] - DECK_SLAB - W.topOf(k) >= gap - 1e-6, `${id} ${seed}: gap ${(W.over[k] - DECK_SLAB - W.topOf(k)).toFixed(2)} at tile ${k}`);
  }
  // the bodies headroom changes most: Onix is the one species over 2.4 m at ×1; every Medium-or-larger elite is over it
  assert.ok(bodyOf(SPECIES_BY_ID.onix, R.size).height > 2.4 && bodyOf(SPECIES_BY_ID.feraligatr, R.size).height < 2.4);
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

test('headroom: no narrow body is taller than the lowest deck gap (S1, tall giants)', () => {
  const gap = CLEARANCE - DECK_SLAB;
  {
    const R = defaultRules;
    const bad: string[] = [];
    for (const sp of SPECIES) {
      if (sp.flying) continue;
      const f = footprintOf(sp, 1, R);
      if (!navWide(f, R) && enemyHeight(sp, 1, R) > gap) bad.push(`${sp.id}: ${enemyHeight(sp, 1, R).toFixed(2)} m, footprint ${f.toFixed(2)}`);
      const pf = partnerFootprint(sp, R);
      if (!navWide(pf, R) && partnerHeight(sp, R) > gap) bad.push(`${sp.id} as partner: ${partnerHeight(sp, R).toFixed(2)} m`);
    }
    assert.deepEqual(bad, []);
  }
});
