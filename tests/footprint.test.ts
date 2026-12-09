import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { defaultRules } from '../src/rules/defaults';
import { BIOMES } from '../src/rules/stages';
import { World } from '../src/sim/world';
import { createRun, disposeRun, step } from '../src/sim/run';
import { testMap } from './fixtures/testmaps';
import type { MeshWorld } from '../src/sim/meshworld';
import { worldOf } from '../src/sim/worldquery';
import type { SimContext } from '../src/sim/types';
import { NO_INPUT } from '../src/sim/types';
import { SPECIES_BY_ID } from '../src/rules/species';
import { footprintOf, partnerFootprint, partnerHeight } from '../src/rules/sizing';
import { blockMask, wideBlock, type NavGrid } from '../src/world/navblocks';
import { generateLocation } from '../src/world/locgen';
import { wideCore } from '../src/world/locgen/nav';
import { escapeOf, TRAP_ROOM } from '../scripts/stuckwatch';

import { RANGE } from '../src/mods';
// Movement footprints (docs/SIZING.md "Footprint", "Navigation classes"): every body collides with walls as a circle of
// its class `body` (World.moveBody), wide bodies route on 2 × 2 blocks (world/navblocks.ts), and navigation and collision
// agree on what fits. One test per defect this pass confirmed.

/** a flat open n × n square on the authored meadow: its lower-left tile */
function openSquare(W: World, n: number): [number, number] {
  for (let j = 2; j < W.w - n - 2; j++) for (let i = 2; i < W.w - n - 2; i++) {
    const h0 = W.height(i - W.half + 0.5, j - W.half + 0.5);
    let ok = true;
    for (let b = 0; b < n && ok; b++) for (let a = 0; a < n && ok; a++) { const x = i + a - W.half + 0.5, z = j + b - W.half + 0.5; ok = W.walkable(x, z) && Math.abs(W.height(x, z) - h0) < 0.01; }
    if (ok) return [i, j];
  }
  throw new Error('no open square');
}

/** run `fn` with tiles walled on the shared authored meadow, then put every tile back */
function withWalls(W: World, tiles: [number, number][], fn: () => void) {
  const saved = tiles.map(([i, j]) => { const k = j * W.w + i; return [k, W.map.wall[k], W.map.platform[k]] as const; });
  try { for (const [i, j] of tiles) W.setBlock(j * W.w + i, 1, W.map.platform[j * W.w + i]); fn(); }
  finally { for (const [k, w, p] of saved.reverse()) W.setBlock(k, w, p); }
}

test('classes: a one-tile passage fits Tiny, Small and Medium bodies, not Large or Extra Large; role sizes stop at bodyCap', () => {
  const S = defaultRules.size;
  for (const c of S.classes) assert.equal(c.body < S.heavyRadius, ['tiny', 'small', 'medium'].includes(c.id), c.id);
  for (const c of S.classes) assert.ok(2 * c.body < (c.body < S.heavyRadius ? 1 : 2), `${c.id} fits its passage width`);
  assert.equal(footprintOf(SPECIES_BY_ID.heracross, 2), S.bodyCap);
  assert.equal(footprintOf(SPECIES_BY_ID.onix, 1), 0.88);
  assert.equal(partnerFootprint(SPECIES_BY_ID.feraligatr), 0.88, 'an Extra Large partner is not capped');
});

/** X1b-1: a station of the 3D range (src/rules/maps/range.ts): its point (x, z) */
function station(ctx: SimContext, name: string): [number, number] {
  const m = (ctx.world as unknown as MeshWorld).model.markers.find((q) => q.kind === 'station' && q.name === name);
  if (!m) throw new Error(`no station ${name}`);
  return [m.position[0], m.position[2]];
}
/** put the partner on the floor at (x, z) (the floor nearest 0.1 m), still */
function put(ctx: SimContext, x: number, z: number) {
  const P = ctx.player;
  P.x = P.px = x; P.z = P.pz = z; P.y = P.py = worldOf(ctx).surfaceAt(x, 0.1, z); P.vx = P.vz = P.vy = 0;
}

test('a Large partner does not fit the 1.20 m gap that a Medium one walks through, and never ends a tick in the wall', () => {
  // X1b-1: the 3D range's narrow pen (gap-narrow: its 1.20 m opening admits the narrow group and refuses Large) in place
  // of a one-tile gap in a row of tile walls on the meadow
  for (const [species, fits] of [['totodile', true], ['meganium', false]] as const) {
    const ctx = createRun({ mode: RANGE, seed: 1, species });
    const W = worldOf(ctx), P = ctx.player, foot = partnerFootprint(P.species, ctx.rules), tall = partnerHeight(P.species, ctx.rules), [gx] = station(ctx, 'gap-narrow');
    put(ctx, gx, -51); // 3 m out from the opening in the pen's wall at z -54, on the field side
    let passed = false, overlap = false;
    for (let t = 0; t < 240; t++) {
      // straight at the gap, with a sideways wobble a player's stick has
      step(ctx, { ...NO_INPUT, mx: Math.sin(t * 0.2) * 0.3, mz: -1 });
      if (!W.fitsAt(P.x, P.y, P.z, foot - 2e-3, 0.6, tall)) overlap = true;
      if (P.z < -55.2) passed = true;
    }
    assert.equal(passed, fits, `${species} (footprint ${foot}) ${fits ? 'walks through' : 'stops at'} the 1.20 m gap`);
    assert.ok(!overlap, `${species} stays clear of the walls`);
  }
});

test('a dash into a wall never tunnels or overlaps it', () => {
  // X1b-1: the 3D range's 1.40 m wall (the wall station's block, its east face at x -56) in place of a row of tile walls
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'feraligatr' });
  const W = worldOf(ctx), P = ctx.player, foot = partnerFootprint(P.species, ctx.rules), tall = partnerHeight(P.species, ctx.rules), [, wz] = station(ctx, 'wall');
  put(ctx, -53, wz);
  for (let t = 0; t < 90; t++) {
    step(ctx, { ...NO_INPUT, mx: -1, dash: t % 15 === 0 });
    assert.ok(W.fitsAt(P.x, P.y, P.z, foot - 2e-3, 0.6, tall), `clear of the wall at tick ${t}`);
    assert.ok(P.x > -56 + foot - 0.01, `never past the wall face (x ${P.x.toFixed(3)})`);
  }
});

test('a body left inside a tight spot (an evolution in a corridor) walks out of it and never further in', () => {
  const W = new World(defaultRules, BIOMES.meadow, 5), [I, J] = openSquare(W, 10);
  const walls: [number, number][] = [];
  for (let r = J; r < J + 10; r++) { walls.push([I + 4, r]); walls.push([I + 6, r]); } // a one-tile corridor along column I + 5
  withWalls(W, walls, () => {
    const out: [number, number] = [0, 0], r = 0.88, x = I + 5 - W.half + 0.5;
    let z = J + 2 - W.half + 0.5;
    const y = W.height(x, z);
    assert.ok(!W.fits(x, z, y, r), 'an Extra Large body overlaps both walls of a one-tile corridor');
    W.moveBody(x, z, 0.6, 0, y, 0.6, r, out);
    assert.ok(Math.abs(out[0] - x) < 1e-6, 'it cannot move sideways deeper into a wall');
    for (let s = 0; s < 40; s++) { W.moveBody(x, z, 0, 0.25, y, 0.6, r, out); z = out[1]; }
    assert.ok(z > J + 9 - W.half, 'it can walk along the corridor and out');
  });
});

test('the wide lattice counts a diagonal ramp and a bridge abutment as wide (the old max − min rule did not)', () => {
  // a 4 × 4 ramp rising 0.5 m per tile along the diagonal: every orthogonal step 0.5 m, every block's span 1.0 m
  const n = 6, open = new Uint8Array(n * n).fill(1), top = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) top[j * n + i] = 0.25 * (i + j);
  const ramp: NavGrid = { w: n, h: n, over: null, open: (k) => open[k] === 1, step: (a, b) => Math.abs(top[a] - top[b]) <= 0.6 };
  const t = new Int32Array(4);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) assert.ok(wideBlock(ramp, i, j, 0, t), `ramp block ${i},${j}`);
  // a bridge abutment: tiles 0-1 of each row are ground at 3 m, tiles 2-5 a deck at 3 m over a chasm (ground closed)
  const over = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 2; i < n; i++) { over[j * n + i] = 3; open[j * n + i] = 0; }
  const N = n * n, h = (a: number) => (a >= N ? over[a - N] : 3);
  const bridge: NavGrid = { w: n, h: n, over, open: (k) => open[k] === 1, step: (a, b) => Math.abs(h(a) - h(b)) <= 0.6 };
  const M = blockMask(bridge);
  assert.equal(M[1 * n + 1], 1, 'the block straddling ground and deck is wide');
});

test('location maps: the wide gate holds and every arena and boss hall is wide-reachable from the hub on sampled seeds', () => {
  for (const id of ['viridian-forest', 'mt-moon', 'chargestone-cave']) for (const seed of [1, 6, 9]) {
    const m = generateLocation({ location: id, seed });
    const g = m.gen!, L = g.loc!;
    assert.ok(g.gates.find((x) => x.id === 'wide')?.ok, `${id} seed ${seed} wide gate: ${g.gates.find((x) => x.id === 'wide')?.value}`);
    assert.equal(L.metrics.wideBoss, 1);
    const hub = L.zones.find((z) => z.kind === 'hub')!, core = wideCore(m, Math.floor(hub.y) * m.w + Math.floor(hub.x));
    assert.ok(core.some((v) => v === 1));
  }
});

test('stuckwatch tells a trapped partner from a bot that missed a narrow way out (escapeOf)', () => {
  // X1b-1: on the 3D stack. The range's pens stand for the tile pockets with a way out: a 6 m room whose only way out is
  // a 1.20 m opening (the one-tile exit: no trap for a Small partner, still one for an Extra Large one, which does not
  // fit it; a point flood called both free) and one whose opening is 2.00 m (the two-tile exit: both out). The sealed
  // pocket and the one-cell box are test maps (tests/fixtures/testmaps.ts): 1 m walls 3.70 m high round the origin, as
  // the tile test's walled tiles: a 5 m pocket, and a 1.10 m cell (the kit refuses a 1.00 m gap, within 0.1 m of the
  // Medium footprint; 1.10 m lies between the Medium and the Large footprints, as the tile cell did)
  const wall = (x0: number, x1: number, z0: number, z1: number) => ({ x0, x1, z0, z1, top: 3.7 });
  const ring = (h: number) => [wall(-h - 1, h + 1, -h - 1, -h), wall(-h - 1, h + 1, h, h + 1), wall(-h - 1, -h, -h, h), wall(h, h + 1, -h, h)];
  for (const species of ['totodile', 'feraligatr']) {
    const ctx = createRun({ mode: RANGE, seed: 1, species });
    put(ctx, ...station(ctx, 'firing-field'));
    let r = escapeOf(ctx);
    assert.equal(r.free, 16, `${species}: open ground`); assert.equal(r.trapped, false);
    put(ctx, ...station(ctx, 'gap-narrow'));
    r = escapeOf(ctx);
    assert.ok(r.free > 0, `${species}: room to move in the pen`);
    assert.equal(r.trapped, species === 'feraligatr', `${species}: a 1.20 m exit (${r.free} free, ${r.room} tiles)`);
    if (r.trapped) assert.ok(r.room < TRAP_ROOM, `${species}: a pocket (${r.room} tiles)`);
    put(ctx, ...station(ctx, 'gap-any'));
    r = escapeOf(ctx);
    assert.equal(r.trapped, false, `${species}: a 2.00 m exit (${r.free} free, ${r.room} tiles)`);
    disposeRun(ctx);
    // a sealed 5 × 5 m pocket, room to move but nowhere to go
    const pocket = createRun({ mode: RANGE, seed: 1, species, ruleOverrides: { world: { map: testMap(ring(2.5), 12, [0, -8]) } } as never });
    put(pocket, 0, 0); r = escapeOf(pocket);
    assert.ok(r.free > 0 && r.room < TRAP_ROOM, `${species}: sealed pocket (${r.free} free, ${r.room} tiles)`);
    assert.equal(r.trapped, true, `${species}: a sealed pocket is a trap`);
    disposeRun(pocket);
    // walled in on all eight sides: no heading moves it, and its cell is a pocket of one
    const boxed = createRun({ mode: RANGE, seed: 1, species, ruleOverrides: { world: { map: testMap(ring(0.55), 12, [0, -8]) } } as never });
    put(boxed, 0, 0); r = escapeOf(boxed);
    assert.equal(r.trapped, true, `${species}: boxed in (${r.free} free, ${r.room} tiles)`);
    if (species === 'feraligatr') assert.equal(r.free, 0, 'an Extra Large footprint has no room to move in one cell');
    disposeRun(boxed);
  }
});

// stuckwatch's escape check counts the jump (the real apex) and swimming as ways out (2026-11-20). X1b-1: a pit of a test
// map (tests/fixtures/testmaps.ts), 3 m square and 1.45 m deep, ringed by its walls: the only way out is the jump back
// up, inside the 1.84 m apex; with a jump too weak to reach the rim it is a trap (the tile lagoon's rock, 1.4 m below
// its bank, before)
test('escapeOf: a jump back up the bank is a way out, and too weak a jump leaves it a trap', () => {
  const map = testMap([{ x0: -1.5, x1: 1.5, z0: -1.5, z1: 1.5, top: -1.45 }], 12, [0, -8]);
  for (const [jv, trapped] of [[undefined, false], [3, true]] as const) {
    const ctx = createRun({ mode: RANGE, seed: 1, species: 'totodile', ruleOverrides: { world: { map }, ...(jv ? { player: { jumpVelocity: jv } } : {}) } as never });
    const P = ctx.player;
    P.x = P.px = 0; P.z = P.pz = 0; P.y = P.py = worldOf(ctx).surfaceAt(0, -1, 0);
    assert.ok(Math.abs(P.y + 1.45) < 1e-3, `on the pit's floor (${P.y})`);
    const r = escapeOf(ctx);
    assert.equal(r.trapped, trapped, `jump velocity ${jv ?? 'default'}: ${r.free} free, ${r.room} tiles`);
    disposeRun(ctx);
  }
});

// Swimming: in deep water a Water type swims to the bank; a non-swimmer there has no safe move (hazards.safeIn). X1b-1:
// the 3D range's pond (its swim tier), in place of a River Gorge tile with water all round it
test('escapeOf: a swimmer in deep water is not trapped; a non-swimmer there is', () => {
  for (const [species, trapped] of [['totodile', false], ['cyndaquil', true]] as const) {
    const ctx = createRun({ mode: RANGE, seed: 1, species });
    const P = ctx.player;
    put(ctx, ...station(ctx, 'pond-swim'));
    assert.ok(worldOf(ctx).liquidContact(P.x, P.y, P.z, ctx.rules.hazards.contact), 'that point is water');
    const r = escapeOf(ctx);
    assert.equal(r.trapped, trapped, `${species}: ${r.free} free, ${r.room} tiles`);
  }
});
