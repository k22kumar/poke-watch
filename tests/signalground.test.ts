// The rings under a body lie on the ground the body stands on (task SH2-R; the owner's walk 1 of the shape test ground,
// 2026-12-03: "the ring thing on the ground some reason goes on to the ceiling of the over hang"). A mesh world has no
// deck table, so a height read with no reference comes from the sky down: under an overhang or a roof, the top above
// the body. render/signalfill.ts passes the body's feet on every map; the tile World reads that reference only where it
// has decks, so the tile range packs what it packed before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { NO_INPUT } from '../src/sim/types';
import { RANGE } from '../src/mods';
import { SHAPEGROUND_TARGETS, RANGE_TARGETS } from '../src/rules/targets';
import { spawnEnemy } from '../src/sim/enemies';
import { ROLE } from '../src/sim/pools';
import { SignalList, fillSignals, type SignalInputs } from '../src/render/signalfill';
import { SIGNAL_STRIDE } from '../src/rules/signals';
import { GROUND } from '../src/sim/worldquery';
import type { SimContext } from '../src/sim/types';

const MESH = (map: string) => ({ physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map, shapes: map === 'shapeground' } });
function meshRun(map: 'shapeground' | 'range', species = 'croconaw'): SimContext {
  const ctx = createRun({ mode: RANGE, seed: 1, species, targets: map === 'shapeground' ? SHAPEGROUND_TARGETS : RANGE_TARGETS, ruleOverrides: MESH(map) as never });
  step(ctx, NO_INPUT);
  return ctx;
}
const inputs = (ctx: SimContext, px: number, py: number, pz: number): SignalInputs => ({
  gate: null, alpha: 1, px, py, pz, height: (x, z, r) => ctx.world.height(x, z, r), transients: [], cx: px, cz: pz,
});
/** the packed instances as [x, y, z, r] */
function packed(ctx: SimContext, px: number, py: number, pz: number): number[][] {
  const out = new SignalList();
  fillSignals(ctx, inputs(ctx, px, py, pz), out);
  const rows: number[][] = [];
  for (let i = 0; i < out.count; i++) rows.push(Array.from(out.data.subarray(i * SIGNAL_STRIDE, i * SIGNAL_STRIDE + 4)));
  return rows;
}
/** the own marker's ring (radius 0.72 at the feet's x, z) and every own mark at the feet (pip, coat, guard) */
function ownMarks(ctx: SimContext, px: number, py: number, pz: number): number[] {
  ctx.player.guardT = 0; // the guard ring too
  const rows = packed(ctx, px, py, pz);
  const ring = rows.find((r) => r[3] === Math.fround(0.72) && r[0] === Math.fround(px) && r[2] === Math.fround(pz));
  assert.ok(ring, 'the own marker is packed');
  const own = rows.filter((r) => Math.hypot(r[0] - px, r[2] - pz) < 0.9 && (r[3] === Math.fround(0.72) || r[3] === Math.fround(0.15) || r[3] === Math.fround(1.15)));
  assert.ok(own.length >= 3, 'marker, pip and guard');
  return own.map((r) => r[1]);
}
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 0.02, `${what}: ${a.toFixed(3)}, expected ${b.toFixed(3)}`);

test('the test ground: under the overhang the own marks lie on the floor, not on the slab\'s top; on the first terrace on the terrace; in a jump on the ground under it', () => {
  const ctx = meshRun('shapeground');
  try {
    const W = ctx.world;
    // the trap: from the sky down, the overhang's column reads the slab's top
    assert.ok(W.surfaceAt(-17.9, GROUND, 0) > 1.9, `the sky-down read is the slab: ${W.surfaceAt(-17.9, GROUND, 0).toFixed(3)}`);
    const floor = W.surfaceAt(-17.9, 0, 0);
    near(floor, 0, 'the floor under the overhang');
    for (const y of ownMarks(ctx, -17.9, floor, 0)) near(y, floor, 'standing under the overhang');
    for (const y of ownMarks(ctx, -17.9, floor + 1.2, 0)) near(y, floor, 'jumping under the overhang');
    for (const y of ownMarks(ctx, -10, 1.2, 10)) near(y, 1.2, 'on the first terrace');
    for (const y of ownMarks(ctx, -10, 2.6, 10)) near(y, 1.2, 'jumping over the first terrace');
    // a Raider standing under the overhang: its tag on the floor too
    const e = spawnEnemy(ctx, 'rattata', -17.9, -0.5, ROLE.raider);
    assert.ok(e >= 0);
    const E = ctx.enemies;
    E.x[e] = E.px[e] = -17.9; E.z[e] = E.pz[e] = -0.5; E.y[e] = floor + E.hover[e];
    const tag = packed(ctx, 0, 0, 10).find((r) => r[0] === Math.fround(-17.9) && r[2] === Math.fround(-0.5));
    assert.ok(tag, 'the Raider\'s tag is packed');
    near(tag[1], floor, 'the Raider\'s tag under the overhang');
  } finally { disposeRun(ctx); }
});

test('the 3D range: under the camera room\'s roof the own marks lie on its floor', () => {
  const ctx = meshRun('range');
  try {
    const W = ctx.world;
    assert.ok(W.surfaceAt(39, GROUND, -56) > 3.5, `the sky-down read is the roof: ${W.surfaceAt(39, GROUND, -56).toFixed(3)}`);
    const floor = W.surfaceAt(39, 0, -56);
    near(floor, 0, 'the camera room\'s floor');
    for (const y of ownMarks(ctx, 39, floor, -56)) near(y, floor, 'in the camera room');
    for (const y of ownMarks(ctx, 39, floor + 1.5, -56)) near(y, floor, 'jumping in the camera room');
  } finally { disposeRun(ctx); }
});

test('the tile range: every mark packs where the sky-down read put it (no decks there), standing and in a jump', () => {
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'charmander', ruleOverrides: { worldgen: { arena: 'range' } } as never });
  step(ctx, NO_INPUT);
  const P = ctx.player, W = ctx.world;
  assert.equal(W.over, null, 'the tile range has no deck table');
  spawnEnemy(ctx, 'rattata', P.x + 3, P.z - 6, ROLE.raider);
  P.guardT = 0;
  for (const lift of [0, 1.5]) {
    const I = inputs(ctx, P.x, P.y + lift, P.z);
    const now = new SignalList(), before = new SignalList();
    fillSignals(ctx, I, now);
    fillSignals(ctx, { ...I, height: (x, z) => W.height(x, z) }, before);
    assert.equal(now.count, before.count);
    assert.deepEqual(Array.from(now.data.subarray(0, now.count * SIGNAL_STRIDE)), Array.from(before.data.subarray(0, before.count * SIGNAL_STRIDE)), `lift ${lift}`);
  }
});
