import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { TILE_RULES } from './fixtures/tilerules';
import { BIOMES } from '../src/rules/stages';
import { World, DECK_REACH, DECK_SLAB } from '../src/sim/world';
import { createRun, step } from '../src/sim/run';
import { botInput } from '../src/sim/bot';
import { Grid } from '../src/core/grid';
import { Rng } from '../src/core/rng';
import { sightAbs } from '../src/world/habitat/validate';
import { T } from '../src/world/tiles';
import type { SimContext } from '../src/sim/types';
import { runEnded as ended } from '../scripts/lib/ended';
import { crowd } from '../scripts/lib/crowd';
import {
  CF, Contacts, MASK, QF, RayHit, SK, SK_ACTOR, SK_WORLD, overlapCylinder, overlapSector, raycastWorld, segmentClear,
  solidAt, spatialQuery, sweep,
} from '../src/sim/spatial';
import { mapExposureClear } from '../src/world/sight';

// Phase 2A spatial queries (src/sim/spatial.ts; docs/THIRD_PERSON_IMPLEMENTATION.md §12). Synthetic scenes copy the
// map arrays of an authored world before editing them (the base map is cached and shared by every World), so no test
// changes another's map.

const ROOT2 = Math.SQRT1_2;
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

/** an authored world whose map is replaced by a private flat grass plain at height 0 (decks and chasm masks ready) */
function flatWorld(): World {
  const W = new World(TILE_RULES, BIOMES.meadow, 5);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: new Float32Array(n), wlevel: undefined };
  Object.assign(W, { map, over: map.over, voids: new Uint8Array(n) });
  return W;
}
const K = (W: World, i: number, j: number) => j * W.w + i;
/** world x of grid column i (its west edge) and of its centre */
const X = (W: World, i: number) => i - W.half;
const C = (W: World, i: number) => i - W.half + 0.5;

const HIT = new RayHit();
/** the last raycast's contact (a call, so the type checker does not narrow its fields across casts) */
const hit = (): RayHit => HIT;
const ray = (W: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, mask = SK_WORLD, r = 0, h = 0, flags = 0) =>
  raycastWorld(W, ox, oy, oz, dx, dy, dz, maxT, mask, HIT, r, h, flags);

// ------------------------------------------------------------------------------------------------ terrain and props

test('terrain: a ray meets the ground and raised tiles at their faces; a ray lying in a floor plane does not touch it', () => {
  const W = flatWorld(), i = 50, j = 50, x = C(W, i), z = C(W, j);
  assert.ok(ray(W, x, 5, z, 0, -1, 0, 10));
  assert.ok(near(hit().t, 5) && hit().kind === SK.terrain && hit().id === K(W, i, j) && hit().ny === 1 && hit().flags === CF.block, 'straight down: 5 m, the top face');
  assert.equal(ray(W, x, 0, z, 1, 0, 0, 10), false, 'along the floor plane: no positive length inside the ground');
  W.map.elev[K(W, i + 3, j)] = 1;
  assert.ok(ray(W, x, 0.5, z, 1, 0, 0, 10));
  assert.ok(near(hit().t, 2.5) && hit().nx === -1 && hit().kind === SK.terrain && hit().id === K(W, i + 3, j), 'the side of a 1 m rise');
  assert.equal(ray(W, x, 1.2, z, 1, 0, 0, 10), false, 'over the rise');
  // a low prop is terrain of its platform height: cover below it, open above it (shoot over a bush)
  W.map.platform[K(W, i + 1, j)] = 0.7;
  assert.ok(ray(W, x, 0.5, z, 1, 0, 0, 10) && near(hit().t, 0.5) && hit().id === K(W, i + 1, j));
  assert.ok(ray(W, x, 0.8, z, 1, 0, 0, 10) && hit().id === K(W, i + 3, j), 'passes over the 0.7 m prop, stops at the 1 m rise');
  // the end of a segment exactly on a surface is not a hit (a positive length is needed)
  assert.equal(segmentClear(W, x, 2, z, x, 0, z), true, 'a segment ending on the ground');
  assert.equal(segmentClear(W, x, 2, z, x, -0.01, z), false);
});

test('stairs: the ramp is its sloped plane; contacts land on World.height with the plane normal', () => {
  const W = flatWorld(), i = 60, j = 40, M = W.map;
  M.elev[K(W, i, j - 1)] = 1; // the landing north of the flight (high end)
  M.stairs[K(W, i, j)] = 1; M.stairs[K(W, i, j + 1)] = 1;
  for (const f of [0.1, 0.25, 0.5, 0.9, 1.3, 1.75]) {
    const x = C(W, i), zz = X(W, j) + f;
    assert.ok(ray(W, x, 3, zz, 0, -1, 0, 10), `down onto the ramp at ${f}`);
    assert.ok(near(hit().t, 3 - W.height(x, zz), 1e-6), `on World.height (${(3 - hit().t).toFixed(4)} vs ${W.height(x, zz).toFixed(4)})`);
    assert.ok(hit().ny > 0.8 && hit().ny < 1 && hit().nz > 0, 'the normal tilts down the ramp (south, +z)');
  }
  // a horizontal ray up the flight meets the ramp where its height is the ray's
  assert.ok(ray(W, C(W, i), 0.25, j + 3 - W.half, 0, 0, -1, 10));
  assert.ok(near(W.height(hit().x, hit().z), 0.25, 1e-6), 'meets the plane at its own height');
});

// ------------------------------------------------------------------------------------------------ decks

test('decks: a 0.6 m slab: underside from below, top from above, open air in the underpass', () => {
  const W = flatWorld(), i = 40, j = 70, k = K(W, i, j), x = C(W, i), z = C(W, j);
  W.over![k] = 3; W.over![k + 1] = 3;
  assert.ok(ray(W, x, 0.5, z, 0, 1, 0, 10) && near(hit().t, 3 - DECK_SLAB - 0.5) && hit().kind === SK.deck && hit().ny === -1, 'up into the underside at 2.4 m');
  assert.ok(ray(W, x, 6, z, 0, -1, 0, 10) && near(hit().t, 3) && hit().kind === SK.deck && hit().ny === 1, 'down onto the top');
  assert.equal(ray(W, X(W, i) - 2, 1.5, z, 1, 0, 0, 6), false, 'through the underpass under it');
  assert.ok(ray(W, X(W, i) - 2, 2.7, z, 1, 0, 0, 6) && near(hit().t, 2) && hit().kind === SK.deck && hit().nx === -1, 'into the slab edge');
  assert.equal(ray(W, X(W, i) - 2, 3.4, z, 1, 0, 0, 6), false, 'over it');
  assert.equal(ray(W, x, 0.5, z, 0, 1, 0, 10, SK_WORLD & ~SK.deck), false, 'a mask without decks sees through it');
  // the layer rule: a deck tile's ground is still terrain under it
  assert.ok(ray(W, x, 2, z, 0, -1, 0, 10) && near(hit().t, 2) && hit().kind === SK.terrain, 'from inside the underpass down to the ground');
  // spatial and the movement layer agree on the underside (World.ceilingAt)
  assert.equal(W.ceilingAt(x, z, 0), 3 - DECK_SLAB);
});

test('decks: a wall under a deck stops at the slab; a chasm has no floor unless a deck spans it', () => {
  const W = flatWorld(), i = 30, j = 30, k = K(W, i, j), x = C(W, i), z = C(W, j);
  W.map.wall[k] = 1;
  assert.ok(ray(W, X(W, i) - 1, 50, z, 1, 0, 0, 5) && hit().kind === SK.wall, 'a wall column has no top');
  W.over![k] = 3;
  assert.equal(ray(W, X(W, i) - 1, 3.5, z, 1, 0, 0, 5), false, 'with a deck over it, above the deck is open');
  assert.ok(ray(W, X(W, i) - 1, 2.7, z, 1, 0, 0, 5) && hit().kind === SK.deck, 'the slab');
  assert.ok(ray(W, X(W, i) - 1, 1, z, 1, 0, 0, 5) && hit().kind === SK.wall, 'the wall up to the underside');
  const kv = K(W, i + 5, j);
  W.voids![kv] = 1; W.map.wall[kv] = 1; W.map.elev[kv] = -6;
  assert.equal(ray(W, C(W, i + 5), 2, z, 0, -1, 0, 30), false, 'straight down a chasm: open air, no floor, no wall');
  W.over![kv] = 1;
  assert.ok(ray(W, C(W, i + 5), 2, z, 0, -1, 0, 30) && near(hit().t, 1) && hit().kind === SK.deck, 'a bridge over it');
});

test('decks on generated maps: the underpass, the slab between layers and a line from the top to the ground beneath', () => {
  for (const loc of ['mt-moon', 'chargestone-cave']) {
    const rules = { ...TILE_RULES, worldgen: { ...TILE_RULES.worldgen, mode: 'generated' as const, locations: { meadow: loc } } };
    const W = new World(rules, BIOMES.meadow, 4), m = W.map, S = m.w;
    let tested = 0;
    for (let k = 0; k < S * S && tested < 20; k++) {
      const ov = m.over?.[k] ?? 0;
      if (ov <= 0 || m.wall[k] || (W.voids && W.voids[k])) continue;
      const x = (k % S) - W.half + 0.5, z = ((k / S) | 0) - W.half + 0.5, g = W.height(x, z);
      assert.ok(ray(W, x, g + 0.3, z, 0, 1, 0, 20) && hit().kind === SK.deck && near(hit().y, ov - DECK_SLAB, 1e-5), `${loc} ${k}: up to the underside`);
      assert.ok(ray(W, x, ov + 2, z, 0, -1, 0, 20) && hit().kind === SK.deck && near(hit().y, ov, 1e-5), `${loc} ${k}: down to the top`);
      assert.equal(segmentClear(W, x, ov + 0.9, z, x, g + 0.6, z), false, 'top to the ground beneath crosses the slab');
      assert.equal(segmentClear(W, x, g + 0.3, z, x, ov - DECK_SLAB - 0.05, z), true, 'the underpass is open');
      tested++;
    }
    assert.ok(tested > 5, `${loc}: deck tiles tested (${tested})`);
  }
});

// ------------------------------------------------------------------------------------------------ walls, bounds, corners

test('walls and bounds: columns stop rays at their faces; the map edge only when the mask asks for it', () => {
  const W = flatWorld(), i = 20, j = 20, x = C(W, i), z = C(W, j);
  W.map.wall[K(W, i + 2, j)] = 1;
  assert.ok(ray(W, x, 0.5, z, 1, 0, 0, 10) && near(hit().t, 1.5) && hit().kind === SK.wall && hit().nx === -1 && hit().id === K(W, i + 2, j));
  assert.ok(ray(W, x, 0.5, z, -1, 0, 0, 100, SK_WORLD) && hit().kind === SK.bounds && near(hit().x, -W.half) && hit().nx === 1, 'the west edge');
  assert.equal(ray(W, x, 0.5, z, -1, 0, 0, 100, SK_WORLD & ~SK.bounds), false, 'edge ignored: clear');
  assert.ok(ray(W, -W.half - 5, 0.5, z, 1, 0, 0, 100, SK_WORLD) && hit().t === 0 && hit().flags & CF.initial, 'a start outside the map is inside bounds');
  assert.ok(ray(W, -W.half - 5, 0.5, z, 1, 0, 0, 100, SK_WORLD & ~SK.bounds) && hit().kind === SK.wall && near(hit().x, X(W, i + 2)), 'outside with bounds ignored: walks in from the edge');
});

test('corners: an exact corner between two diagonal walls is sealed; one wall is grazed; a hair off goes into the wall', () => {
  const W = flatWorld(), a = 40, b = 40, x = C(W, a), z = C(W, b);
  W.map.wall[K(W, a + 1, b)] = 1; W.map.wall[K(W, a, b + 1)] = 1;
  assert.ok(ray(W, x, 0.5, z, ROOT2, 0, ROOT2, 5), 'two walls touching at a corner');
  assert.ok(hit().flags & CF.seal && near(hit().t, Math.SQRT2 / 2) && hit().kind === SK.wall && hit().id === K(W, a + 1, b) && hit().nx === -1, 'stopped at the corner, x-side wall reported');
  W.map.wall[K(W, a, b + 1)] = 0;
  assert.equal(ray(W, x, 0.5, z, ROOT2, 0, ROOT2, 5), false, 'one wall: the ray grazes its corner (zero length inside)');
  assert.ok(ray(W, x + 1e-9, 0.5, z, ROOT2, 0, ROOT2, 5) && !(hit().flags & CF.seal) && hit().id === K(W, a + 1, b), 'a hair east of the corner: inside the wall');
  // along a tile boundary: the half-open rule (World.tile) puts the line in the tile east and south of it
  const k = K(W, a + 5, b);
  W.map.wall[k] = 1;
  assert.ok(ray(W, X(W, a + 5), 0.5, z - 3, 0, 0, 1, 6) && hit().id === k && near(hit().z, X(W, b)), 'along the west face line: inside the wall tile');
  assert.equal(ray(W, X(W, a + 6), 0.5, z - 3, 0, 0, 1, 6), false, 'along the east face line: in the open tile');
});

test('adjacent blockers: a seam between two wall tiles and a row of walls report one deterministic tile', () => {
  const W = flatWorld(), i = 70, j = 70;
  for (let d = 0; d < 4; d++) W.map.wall[K(W, i, j + d)] = 1;
  // aimed exactly at the seam between rows j and j+1: the point belongs to row j+1 (half-open)
  const tx = X(W, i), tz = X(W, j + 1), ox = tx - 3, oz = tz - 1.5, L = Math.hypot(3, 1.5);
  assert.ok(ray(W, ox, 0.5, oz, 3 / L, 0, 1.5 / L, 10) && near(hit().x, tx, 1e-9) && hit().id === K(W, i, j + 1) && hit().nx === -1);
  // straight along the row's face from the south: the first tile of the row it reaches
  assert.ok(ray(W, tx + 0.5, 0.5, X(W, j + 6), 0, 0, -1, 10) && hit().id === K(W, i, j + 3) && hit().nz === 1);
});

// ------------------------------------------------------------------------------------------------ swept volumes vs the world

test('fat sweeps: the footprint grows to a rounded square; parallel passes and corner passes are exact', () => {
  const W = flatWorld(), i = 50, j = 80;
  for (let d = 2; d < 7; d++) W.map.wall[K(W, i + d, j)] = 1;
  const z0 = X(W, j), sx = C(W, i);
  // 0.2 m from the row's north face with r = 0.3: the first wall tile's rounded corner
  assert.ok(ray(W, sx, 0.5, z0 - 0.2, 1, 0, 0, 10, SK_WORLD, 0.3));
  assert.ok(near(hit().x, X(W, i + 2) - Math.sqrt(0.3 * 0.3 - 0.2 * 0.2), 1e-9) && hit().id === K(W, i + 2, j), `entry on the rounded corner (x ${hit().x})`);
  assert.equal(ray(W, sx, 0.5, z0 - 0.35, 1, 0, 0, 10, SK_WORLD, 0.3), false, '0.35 m off: clear');
  // diagonal past a lone wall's corner: the square-grown box would reach 0.42 m out along the diagonal, the round one 0.3
  const W2 = flatWorld(), a = 30, b = 30, cx = X(W2, a), cz = X(W2, b);
  W2.map.wall[K(W2, a, b)] = 1;
  for (const [dist, meets] of [[0.32, false], [0.28, true]] as [number, boolean][]) {
    const s = dist * Math.SQRT2; // the line x + z = cx + cz − s passes the corner at `dist`
    const ox = cx - 3, oz = cz - s + 3;
    assert.equal(ray(W2, ox, 0.5, oz, ROOT2, 0, -ROOT2, 10, SK_WORLD, 0.3), meets, `corner pass at ${dist} m`);
    if (meets) {
      // the first touch is 0.3 m from the corner (not the closest approach), and the normal points from the corner to it
      const ex = hit().x - cx, ez = hit().z - cz, d = Math.hypot(ex, ez);
      assert.ok(near(d, 0.3, 1e-9) && near(hit().nx, ex / d, 1e-9) && near(hit().nz, ez / d, 1e-9) && ex < 0 && ez < 0, 'touches the rounded corner, normal away from it');
    }
  }
  // half-height against the ground: a volume 0.2 m above the floor with h = 0.3 starts inside it
  assert.ok(ray(W, sx, 0.2, z0 - 3, 1, 0, 0, 3, SK_WORLD, 0.1, 0.3) && hit().t === 0 && hit().flags & CF.initial);
  assert.equal(ray(W, sx, 0.2, z0 - 3, 1, 0, 0, 3, SK_WORLD, 0.1, 0.1), false);
});

test('initial overlap: a start inside a solid is a t = 0 contact; skipInitialWorld leaves it and meets the next', () => {
  const W = flatWorld(), i = 60, j = 60, x = C(W, i), z = C(W, j);
  W.map.wall[K(W, i, j)] = 1; W.map.wall[K(W, i + 2, j)] = 1;
  assert.ok(ray(W, x, 1, z, 1, 0, 0, 5) && hit().t === 0 && hit().flags & CF.initial && hit().nx === -1 && hit().kind === SK.wall);
  assert.ok(ray(W, x, 1, z, 1, 0, 0, 5, SK_WORLD, 0, 0, QF.skipInitialWorld) && near(hit().t, 1.5) && !(hit().flags & CF.initial) && hit().id === K(W, i + 2, j));
  assert.ok(ray(W, C(W, i + 1), -0.5, z, 0, 1, 0, 5) && hit().t === 0 && hit().kind === SK.terrain, 'from under the ground');
  assert.equal(ray(W, C(W, i + 1), -0.5, z, 0, 1, 0, 5, SK_WORLD, 0, 0, QF.skipInitialWorld), false, 'leaving the ground upward');
  assert.equal(solidAt(W, x, 1, z), SK.wall);
  assert.equal(solidAt(W, C(W, i + 1), 1, z), 0);
});

// ------------------------------------------------------------------------------------------------ actors

// ------------------------------------------------------------------------------------------------ tunnelling and the projectile defects

// ------------------------------------------------------------------------------------------------ the old sampled line test

test('World.sight (I2): the 0.5 m sampled line should not see through a wall corner', { todo: 'Stage 7A (enemy line of fire on segmentClear; gate: this test active, enemy hashes migrated once). Phase 2B does not read World.sight' }, () => {
  const W = flatWorld(), a = 40, b = 40;
  W.map.wall[K(W, a, b)] = 1;
  const cx = X(W, a), cz = X(W, b);
  for (let s = 0; s < 50; s++) {
    const off = s * 0.01, x0 = cx - 3 + off, z0 = cz + 0.2 + 3 - off;
    assert.equal(W.sight(x0, 0.5, z0, x0 + 6, 0.5, z0 - 6), false);
  }
});

test('World.sight passes 0.15 m below a deck underside, within the movement snap band', () => {
  const W = flatWorld(), i = 40, j = 70;
  for (let d = 0; d < 4; d++) W.over![K(W, i + d, j)] = 3;
  const y = 3 - DECK_SLAB - 0.15, z = C(W, j);
  assert.ok(y > 3 - DECK_REACH && segmentClear(W, X(W, i) - 1, y, z, X(W, i) + 5, y, z));
  assert.equal(W.sight(X(W, i) - 1, y, z, X(W, i) + 5, y, z), true);
});

// Points supplied to habitat queries are grid x, absolute height, grid z. Exercise the live
// runtime trace separately in centred world coordinates, including the actual player cover flags.
type Point = [number, number, number];
function checkMapRay(W: World, a: Point, b: Point, clear: boolean, flags = 0) {
  const [x, y, z] = a, [ex, ey, ez] = b;
  assert.equal(segmentClear(W, x - W.half, y, z - W.half, ex - W.half, ey, ez - W.half, MASK.los, flags), clear, 'runtime');
  assert.equal(sightAbs(W.map, x, z, y, ex, ez, ey), clear, 'habitat physical sight');
  assert.equal(mapExposureClear(W.map, ...a, ...b), clear, 'tactical exposure');
}

test('slab edge, corner and vertical crossings use the combat contact convention', () => {
  const W = flatWorld();
  W.over![K(W, 40, 40)] = 3;
  checkMapRay(W, [40.5, 2, 40.5], [40.5, 2.4, 40.5], true); // endpoint on the underside
  checkMapRay(W, [40.5, 2, 40.5], [40.5, 3.1, 40.5], false);
  checkMapRay(W, [39.9, 2.7, 40.5], [40, 2.7, 40.5], true);
  checkMapRay(W, [39.9, 2.7, 40.5], [40.0001, 2.7, 40.5], false); // shorter than one cover sample
  checkMapRay(W, [39.5, 2.7, 40.5], [40.5, 2.7, 39.5], true); // touches one corner
  W.over![K(W, 39, 39)] = 3;
  checkMapRay(W, [39.5, 2.7, 40.5], [40.5, 2.7, 39.5], false); // two touching slabs seal it
});

test('single-surface cover keeps legacy walls and low platforms, including after cover is removed', () => {
  const W = flatWorld(), m = W.map, k = K(W, 40, 40);
  delete m.over;
  Object.assign(W, { over: null });
  m.props = [{ kind: 'bush', x: 40, y: 40, w: 1, h: 1, variant: 0 }];
  m.platform[k] = 0.7;
  checkMapRay(W, [38, 0.5, 40.5], [42, 0.5, 40.5], false);
  checkMapRay(W, [38, 0.8, 40.5], [42, 0.8, 40.5], true);
  assert.ok(segmentClear(W, X(W, 38), 0.5, C(W, 40), X(W, 42), 0.5, C(W, 40), MASK.los, QF.foliage));
  m.platform[k] = 0; m.wall[k] = 1;
  checkMapRay(W, [38, 10, 40.5], [42, 10, 40.5], false);
  m.wall[k] = 0;
  checkMapRay(W, [38, 0.5, 40.5], [42, 0.5, 40.5], true);
});

// ------------------------------------------------------------------------------------------------ tick state and broad phase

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
    const ctx = createRun({ seed: 3, species: 'totodile', mods: [crowd(200)], ruleOverrides: { worldgen: { mode: 'generated', locations: { meadow: 'mt-moon' } } } as never });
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

test('water and ice: open water is a liquid surface, frozen water is terrain at the ice', () => {
  const W = flatWorld(), i = 20, j = 90, k = K(W, i, j), x = C(W, i), z = C(W, j);
  W.map.terrain[k] = T.water;
  assert.ok(ray(W, x, 2, z, 0, -1, 0, 5) && hit().kind === SK.liquid && near(hit().y, W.height(x, z), 1e-6));
  assert.equal(ray(W, x, 2, z, 0, -1, 0, 5, SK_WORLD & ~SK.liquid), false, 'a mask without liquids passes the surface (no bed below it)');
});
