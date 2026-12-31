// SH4: shape objects that change at run time (docs/SHAPES.md 5, 3.12; src/sim/objects.ts). A test per change kind on the
// test ground's change yard (a moved support carries what stands on it, or lets it fall; a removed object opens the
// navmesh within its queue's steps; a turned object stops a shot on the change's tick), the push out of a new shape,
// the refusal, the shape switch, determinism, the navigation soup that copies only the changed object (F203), a group's
// tile built alone, and an object's run-time geometry at its start pose against emit's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT, type SimContext } from '../src/sim/types';
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';
import { objectChange, navStep } from '../src/sim/objects';
import { worldOf } from '../src/sim/worldquery';
import { replayHash } from '../src/sim/checksum';
import { NONE } from '../src/nav/graph';
import { RayHit, SK } from '../src/world/sight';
import { STOPS } from '../src/physics/world';
import { SHAPEGROUND } from '../src/rules/maps/shapeground';
import { defaultRules } from '../src/rules/defaults';
import { envelope } from '../src/rules/envelope';
import { generateAuthored } from '../src/world/gen';
import { objectGeometry, irObject } from '../src/world/gen/objectgeom';

const yard = (species = 'croconaw', shapes = true): SimContext =>
  createRun({ mode: RANGE, seed: 1, species, targets: SHAPEGROUND_TARGETS, ruleOverrides: { world: { map: 'shapeground', shapes } } as never });
const steps = (ctx: SimContext, n: number) => { for (let i = 0; i < n; i++) step(ctx, NO_INPUT); };
const S_RULES = { ...defaultRules, world: { ...defaultRules.world, map: 'shapeground', shapes: true } };

test('SH4: an interactive object\'s run-time geometry at its start pose is what emit wrote (colliders, walkable faces)', () => {
  const E = generateAuthored(SHAPEGROUND, S_RULES as never), M = E.model, env = envelope(S_RULES as never);
  const ids = (M.objects ?? []).filter((o) => o.category === 'interactive').map((o) => o.id);
  assert.deepEqual(ids, ['yard-boulder', 'yard-box', 'yard-root', 'yard-slab']);
  for (const o of M.objects!.filter((q) => q.category === 'interactive')) {
    const r = irObject(SHAPEGROUND, o.id)!;
    const G = objectGeometry(SHAPEGROUND, o.id, { at: [r.o.at[0], r.o.at[1]], yaw: r.o.yaw }, r.o.shape, env, S_RULES.shapes);
    assert.deepEqual(G.colliders, M.colliders.slice(o.colliders[0], o.colliders[0] + o.colliders[1]), `${o.id}: colliders`);
    const run = E.report.objectNav[o.id] ?? [0, 0], want: number[] = [];
    for (let t = run[0]; t < run[0] + run[1]; t++) for (let k = 0; k < 3; k++) { const v = M.navInput.indices[3 * t + k]; want.push(M.navInput.positions[3 * v], M.navInput.positions[3 * v + 1], M.navInput.positions[3 * v + 2]); }
    assert.deepEqual(G.walk.map(Math.fround), want, `${o.id}: walkable faces`);
  }
});

test('SH4: a moved support carries what stands on it, and a removed one lets it fall', () => {
  const ctx = yard();
  try {
    const P = ctx.player;
    P.x = P.px = 7; P.z = P.pz = 13; P.y = P.py = 0.45;
    steps(ctx, 20);
    assert.ok(Math.abs(P.y - 0.45) < 1e-6 && P.grounded, `on the slab: y ${P.y}`);
    assert.ok(objectChange(ctx, 'yard-slab', { at: [7, 10.5] }));
    step(ctx, NO_INPUT);
    assert.ok(Math.abs(P.z - 10.5) < 1e-3 && Math.abs(P.x - 7) < 1e-3, `carried to (7, 10.5): (${P.x}, ${P.z})`);
    steps(ctx, 10);
    assert.ok(Math.abs(P.y - 0.45) < 1e-6, `still on the slab's top: y ${P.y}`);
    assert.equal(ctx.objects!.stats.carried, 1);
    objectChange(ctx, 'yard-slab', { remove: true });
    steps(ctx, 60);
    assert.ok(Math.abs(P.y) < 1e-6 && P.grounded, `fell to the ground where nothing is left: y ${P.y}`);
  } finally { disposeRun(ctx); }
});

test('SH4: a turned object stops a shot on the change\'s tick', () => {
  const ctx = yard();
  try {
    const P = ctx.physics.worldFor(worldOf(ctx)), H = new RayHit();
    // a ray along +x at z 18.4, 0.6 m up: past the unturned box (it reaches z 17.9), into it at a quarter turn (its face
    // at x 2.1)
    const shot = () => P.cast(-3, 0.6, 18.4, 1, 0, 0, 10, SK.wall | SK.deck | SK.terrain, 0, STOPS.shots, H);
    steps(ctx, 2);
    assert.equal(shot(), false, 'past the box before');
    objectChange(ctx, 'yard-box', { yaw: Math.PI / 2 });
    step(ctx, NO_INPUT);
    assert.equal(shot(), true, 'into the box on the change\'s tick');
    assert.ok(Math.abs(H.t - 5.1) < 0.1, `met its face at x 2.1 (t ${H.t})`);
  } finally { disposeRun(ctx); }
});

test('SH4: a removed object\'s ground opens in the navmesh, each group within its queue\'s steps', () => {
  const ctx = yard();
  try {
    steps(ctx, 2);
    const W = worldOf(ctx), N = ctx.nav.navFor(W), out = new Float64Array(3);
    const at = () => N.locate(0, 5.5, 0, 16.5, 0.05, out);
    assert.equal(at(), NONE, 'no narrow polygon inside the root');
    objectChange(ctx, 'yard-root', { remove: true });
    step(ctx, NO_INPUT); // the change's tick: physics now, no navigation step
    const S = ctx.objects!, T = N.tileCount, tiles = S.queue.filter((q) => q < navStep(0, T, T)).length;
    assert.ok(tiles >= 1 && tiles <= 4, `the narrow group's tiles queued: ${tiles}`);
    assert.ok(S.queue.includes(navStep(0, T, T)), 'its re-read queued after them');
    for (let k = 0; k < tiles; k++) { assert.equal(at(), NONE, `the narrow graph keeps its old polygons until its re-read (step ${k})`); step(ctx, NO_INPUT); }
    step(ctx, NO_INPUT);
    assert.notEqual(at(), NONE, `open after ${tiles} tile steps and the re-read`);
    assert.ok(Math.abs(out[1]) < 0.05, `on the ground: ${out[1]}`);
    steps(ctx, 2 * (tiles + 1));
    assert.equal(S.queue.length, 0, 'every group done');
    for (const g of [1, 2]) assert.notEqual(N.locate(g, 5.5, 0, 16.5, 0.05, out), NONE, `group ${g} open too`);
  } finally { disposeRun(ctx); }
});

test('SH4: a Pokémon a changed object now overlaps goes the shortest way out', () => {
  const ctx = yard();
  try {
    const P = ctx.player, PW = ctx.physics.worldFor(worldOf(ctx));
    P.x = P.px = 3.5; P.z = P.pz = 10.5; P.y = P.py = 0;
    steps(ctx, 5);
    objectChange(ctx, 'yard-boulder', { at: [3.5, 10.9] });
    step(ctx, NO_INPUT);
    assert.equal(ctx.objects!.stats.pushed, 1);
    const moved = Math.hypot(P.x - 3.5, P.z - 10.5, P.y);
    assert.ok(moved > 0.3 && moved < 3, `pushed ${moved} m`);
    assert.equal(PW.bodyOverlap(P.x, P.y + 0.02, P.y + 1, P.z, 0.3), 0, 'clear of the boulder');
  } finally { disposeRun(ctx); }
});

test('SH4: a change the build would refuse is refused; a static object that changes becomes interactive', () => {
  const ctx = yard();
  try {
    const ev: unknown[] = [];
    objectChange(ctx, 'yard-boulder', { state: 'nope' });
    for (const e of step(ctx, NO_INPUT)) if (e.t === 'objectChanged') ev.push(e);
    assert.deepEqual(ev, [{ t: 'objectChanged', id: 'yard-boulder', revision: 0, refused: "no state 'nope'" }]);
    assert.equal(ctx.objects!.byId.get('boulder')!.category, 'static');
    objectChange(ctx, 'boulder', { yaw: 0.3 });
    step(ctx, NO_INPUT);
    assert.equal(ctx.objects!.byId.get('boulder')!.category, 'interactive');
    assert.equal(ctx.objects!.byId.get('boulder')!.revision, 1);
  } finally { disposeRun(ctx); }
});

test('SH4: with the shape switch off there is no object state and a change is refused', () => {
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'croconaw' });
  try {
    assert.equal(ctx.objects, null);
    assert.equal(objectChange(ctx, 'yard-boulder', { remove: true }), false);
  } finally { disposeRun(ctx); }
});

test('SH4: changes replay exactly, and the hash takes the objects only once one changed', () => {
  const run = (changes: boolean) => {
    const ctx = yard(), out: number[] = [];
    try {
      for (let t = 0; t < 240; t++) {
        if (changes && t === 60) { objectChange(ctx, 'yard-slab', { at: [7, 10.5] }); objectChange(ctx, 'yard-box', { yaw: 1.2 }); }
        if (changes && t === 120) objectChange(ctx, 'yard-boulder', { state: 'low' });
        step(ctx, NO_INPUT);
        if (t % 30 === 29) out.push(replayHash(ctx));
      }
    } finally { disposeRun(ctx); }
    return out;
  };
  const a = run(true), b = run(true), c = run(false);
  assert.deepEqual(a, b);
  assert.deepEqual(a.slice(0, 2), c.slice(0, 2), 'the same before the first change');
  assert.notEqual(a[2], c[2], 'the objects enter the hash once they change');
});

test('SH4 (F203): a change copies only the changed object\'s faces into navigation; the map\'s soup is not rebuilt', () => {
  const ctx = yard();
  try {
    steps(ctx, 2);
    const N = ctx.nav.navFor(worldOf(ctx)), base = N.tiles.base, verts = base.vertexCount;
    objectChange(ctx, 'yard-root', { at: [5.5, 19] });
    step(ctx, NO_INPUT);
    assert.equal(N.tiles.base, base, 'the same soup');
    assert.equal(base.vertexCount, verts);
    assert.equal(base.deadCols.size, ctx.objects!.byId.get('yard-root')!.cols0.length, 'its colliders left out');
  } finally { disposeRun(ctx); }
});

test('SH4: a group\'s tile built alone gives that group the polygons the every-group build gives it', () => {
  const ctx = yard();
  try {
    steps(ctx, 2);
    const N = ctx.nav.navFor(worldOf(ctx)), T = N.tiles;
    const snap = () => N.graphs.map((G) => Array.from(G.vx).concat(Array.from(G.vy), Array.from(G.vz)));
    const before = snap();
    for (let t = 0; t < T.tw * T.th; t++) for (let g = 0; g < 3; g++) N.rebuildGroupTile(t, g);
    for (let g = 0; g < 3; g++) N.rereadGroup(g);
    assert.deepEqual(snap(), before);
  } finally { disposeRun(ctx); }
});

test('SH4: the camera\'s prop index re-indexes an object whose revision moved (the objectChanged event\'s)', async () => {
  const { PropIndex } = await import('../src/render/rigworld');
  const M = generateAuthored(SHAPEGROUND, S_RULES as never).model;
  // a prop the lens passes: it stops sight and no shot (rules/camera.ts obstructionOf; TW3-P)
  const P = new PropIndex(M), cover = (x: number) => ({ shape: 'box' as const, centre: [x, 0.5, 30] as [number, number, number], half: [0.5, 0.5, 0.5] as [number, number, number], yaw: 0, material: 'wood', role: 'cover' as const, blocksShots: false, blocksSight: true, foliage: true, object: 'yard-box' });
  const rec = { id: 'yard-box', revision: 1, geo: { colliders: [cover(0)] } };
  const state = { list: [rec] } as never;
  assert.equal(P.has(0, 0.5, 30), false);
  P.sync(state);
  assert.equal(P.has(0, 0.5, 30), true, 'its new prop indexed');
  rec.revision = 2; rec.geo = { colliders: [cover(3)] };
  P.sync(state);
  assert.equal(P.has(0, 0.5, 30), false, 'its old prop gone');
  assert.equal(P.has(3, 0.5, 30), true, 'its new one in');
});

test('SH4: with a crowd walking the yard while its objects change, every kept ground height equals a fresh ray', async () => {
  const { crowd, keepBotAlive } = await import('../scripts/lib/crowd');
  const { botInput } = await import('../src/sim/bot');
  const { RAY_AUDIT } = await import('../src/sim/enemy3d');
  const ctx = createRun({ seed: 2, species: 'cyndaquil', targets: SHAPEGROUND_TARGETS, mods: [crowd(30)], ruleOverrides: { world: { map: 'shapeground', shapes: true } } as never });
  RAY_AUDIT.on = true; RAY_AUDIT.reused = 0; RAY_AUDIT.differ = 0; RAY_AUDIT.ex = [];
  try {
    const plan: [string, Parameters<typeof objectChange>[2]][] = [['yard-slab', { at: [7, 10.5] }], ['yard-box', { yaw: 1.2 }], ['yard-root', { remove: true }], ['yard-boulder', { at: [3.5, 10.5] }], ['yard-slab', { at: [7, 13] }], ['yard-root', { state: '' }]];
    for (let t = 0; t < 40 * 60; t++) {
      keepBotAlive(ctx);
      if (t >= 600 && t % 120 === 0) { const [id, c] = plan[(t / 120) % plan.length]; objectChange(ctx, id, c); }
      step(ctx, botInput(ctx));
    }
    assert.ok(ctx.objects!.stats.applied >= 10);
    assert.ok(RAY_AUDIT.reused > 100, `heights kept: ${RAY_AUDIT.reused}`);
    assert.equal(RAY_AUDIT.differ, 0, RAY_AUDIT.ex.join('; '));
  } finally { RAY_AUDIT.on = false; disposeRun(ctx); }
});
