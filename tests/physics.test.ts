// The physics world's lifecycle (task I1a; docs/spikes/S1-physics.md §6, owners O7 and O8): a run's Rapier world is
// freed by disposeRun and by a map change, so wasm memory (which never shrinks) stays flat over a batch of runs; and a
// snapshot round trip is exact: a world restored from takeSnapshot answers the next 600 ticks so that every tick hashes
// as the original run does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/nav';
import { wasmBytes } from './setup/physics';
import { createRun, disposeRun, startStage, step } from '../src/sim/run';
import { replayHash } from '../src/sim/checksum';
import { NO_INPUT } from '../src/sim/types';
import { SCENARIOS, runScenario } from './fixtures/scenarios';

// X1b-1: every run is on the 3D stack (the defaults); the two maps are the range and the shape test ground (the River
// Gorge tile map was the batch's larger map before)
const run = (world: object = {}) => createRun({ seed: 1, species: 'charmander', ruleOverrides: { world } as never });
const ground = { map: 'shapeground', shapes: true };

test('a run on physics builds its world at map entry and frees it on disposeRun (idempotent)', () => {
  const ctx = run();
  const B = ctx.physics!;
  assert.ok(B.physics && !B.physics.disposed && B.rebuilds === 1, 'enterMap built the world');
  const P = B.physics;
  disposeRun(ctx);
  assert.ok(P.disposed && B.physics === null);
  disposeRun(ctx);
  const d = createRun({ seed: 1, species: 'charmander' });
  assert.ok(d.physics, 'the default engine (Rapier since X1b-1, D52) carries a bridge');
  disposeRun(d);
});

test('a map change frees the previous map\'s physics world', () => {
  const ctx = run();
  const first = ctx.physics!.physics!;
  startStage(ctx, 1);
  assert.ok(first.disposed, 'the old world is freed');
  assert.ok(ctx.physics!.physics && !ctx.physics!.physics.disposed && ctx.physics!.rebuilds === 2);
  disposeRun(ctx);
});

test('wasm memory is flat over a batch of 50 runs (each disposed), and grows when runs are not disposed', () => {
  // warm up: the allocator reaches its working size on the batch's map. X1b-1: the batch runs on the shape test ground,
  // whose allocator is at its working size after one run (20 pages); on the range it settles only after 50 to 75 disposed
  // runs (23 → 27 pages, then flat over 300: measured 2026-12-09), which would cost this file 30 s more
  for (let i = 0; i < 2; i++) { const c = run(ground); step(c, NO_INPUT); disposeRun(c); }
  const before = wasmBytes();
  for (let i = 0; i < 50; i++) {
    const c = run(ground);
    for (let t = 0; t < 3; t++) step(c, NO_INPUT);
    disposeRun(c);
  }
  const after = wasmBytes();
  assert.equal(after, before, `wasm memory ${before} → ${after} bytes over 50 disposed runs`);
  // the control: the same runs left undisposed leak (S1: about 1.7 MB per River Gorge world), so the check above can fail
  const kept = [];
  for (let i = 0; i < 4; i++) kept.push(run(ground));
  assert.ok(wasmBytes() > after, `undisposed runs grow wasm memory (${after} → ${wasmBytes()})`);
  for (const c of kept) disposeRun(c);
});

test('snapshot round trip: a restored world gives the next 600 ticks the same hashes as the original', () => {
  const base = SCENARIOS.find((s) => s.id === 'range-charmander')!;
  const s = { ...base, seconds: 20 };
  const plain: string[] = [], swapped: string[] = [];
  let snapBytes = 0, sameBytes = false;
  // the restored world must be the one answering to the end (a rebuild would make the comparison vacuous)
  let restored: unknown = null, restoredQueries = -1, lastWorld: unknown = null, lastQueries = -1;
  // the original: hashes of ticks 601..1200
  runScenario(s, (ctx) => { if (ctx.tick > 600) plain.push(replayHash(ctx).toString(16)); });
  // the same track, its physics world replaced at tick 600 by one restored from a snapshot
  runScenario(s, (ctx) => {
    if (ctx.tick === 600) {
      const B = ctx.physics!, bytes = B.snapshot();
      snapBytes = bytes.length;
      B.restore(bytes);
      restored = B.physics; restoredQueries = B.physics!.stats.queries;
      const again = B.snapshot();
      sameBytes = again.length === bytes.length && again.every((v, i) => v === bytes[i]);
    }
    if (ctx.tick > 600) swapped.push(replayHash(ctx).toString(16));
    if (ctx.tick === 1200) { lastWorld = ctx.physics!.physics; lastQueries = ctx.physics!.physics!.stats.queries; }
  });
  assert.equal(plain.length, 600);
  assert.ok(snapBytes > 0 && sameBytes, `the restored world snapshots to the same ${snapBytes} bytes`);
  const at = plain.findIndex((h, i) => h !== swapped[i]);
  assert.equal(at, -1, `diverges at tick ${601 + at}`);
  assert.ok(restored !== null && lastWorld === restored, 'the world restored at tick 600 still answers at the last tick (no rebuild)');
  assert.ok(lastQueries > restoredQueries, `the restored world was asked: ${restoredQueries} → ${lastQueries} queries`);
});

// Physics state is not hashed (ROADMAP F62), so the replay gate cannot see a run stop reaching Rapier: this does. Each
// run must ask its physics world, built once. X1b-1: the replay tracks on the 3D range (the swap track swims in the pond);
// the tile tracks on the physics flag alone (range-charmander-rapier, gorge-hold-rapier) went with the tile scenarios.
for (const id of ['range-charmander', 'range-swap']) {
  test(`${id}: the run asks one physics world (built once) for its queries`, () => {
    const s = SCENARIOS.find((x) => x.id === id)!;
    let first: unknown = null, last: unknown = null, queries = 0, rebuilds = 0;
    runScenario(s, (ctx) => {
      const B = ctx.physics!;
      if (first === null) first = B.physics;
      last = B.physics; rebuilds = B.rebuilds;
      if (B.physics) queries = B.physics.stats.queries;
    });
    console.log(`${id}: ${queries} physics queries, ${rebuilds} build(s)`);
    assert.equal(rebuilds, 1, 'one build at map entry, no rebuild');
    assert.ok(first !== null && last === first, 'the same physics world from the first tick to the last');
    assert.ok(queries > 0, `${id} asked physics ${queries} queries`);
  });
}
