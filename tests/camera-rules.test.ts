// The rules of the game's camera (rules/camera.ts, render/rig3d.ts, render/world3d/tactical.ts; docs/CAMERA.md "The
// game's camera", ROADMAP D68): what it does at walls, cover, edges, falls and landings, for every body. The view is the
// player's input, the lens keeps the world's limits, a hidden own Pokémon is brought back into view, a fall never lifts
// the picture. No feel value is pinned (D22): each number a test needs is set here or read from CAMERA. The arm and the
// framing on bodies nobody drew for it: tests/rig3d.test.ts and tests/camshape.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { CAMERA, CAMERA_ROWS, OBSTRUCTION_CODE, obstructionOf, shippedCamera, type CameraValues } from '../src/rules/camera';
import { BOXES, SCENES, ride, track } from '../scripts/camfall';
import { framedSpecies, spriteOutline } from '../scripts/lib/silhouette';
import { TESTING_ROWS } from '../src/rules/picture';
import { ObstructionIndex } from '../src/render/world3d/tactical';
import { RIG_MOVE, Rig3D, type RigProbe, type Rig3DFrame } from '../src/render/rig3d';
import { drawnFeet } from '../src/render/drawnfeet';
import { rigWorldFor } from '../src/render/rigworld';
import { LEAN_FROM, classOutline, crownAt, seen, subjectBox } from '../src/render/framing';
import { drawnRise } from '../src/render/airfeet';
import { aimRayOf } from '../src/render/hostframe';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { FRAMING } from '../src/rules/framing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { testMap, type Box } from './fixtures/testmaps';
import { createRun, disposeRun } from '../src/sim/run';
import { compileMove } from '../src/sim/moves';
import { resolveSpatial } from '../src/sim/aim';
import { NO_INPUT, freshAimState, type SimContext } from '../src/sim/types';
import type { Collider, WorldModel } from '../src/world/model';
import type { MeshWorld } from '../src/sim/meshworld';

/** a frame for a body of `species` on open ground (no world: the ideal arm) */
function frameOf(species: string, x: number, y: number, z: number, extra: Partial<Rig3DFrame> = {}): Rig3DFrame {
  const an = anatomyOf(SPECIES_BY_ID[species], undefined);
  return { dt: 1 / 60, x, y, z, grounded: true, eye: an.eye.up, height: an.height, outline: classOutline(1), lookYaw: 0, lookPitch: 0, probe: null, ...extra };
}

test('the obstruction class reads the gameplay properties alone: stops shots → retract, stops sight only → conceal, neither → clear', () => {
  assert.equal(obstructionOf(true, true), 'retract');
  assert.equal(obstructionOf(true, false), 'retract');
  assert.equal(obstructionOf(false, true), 'conceal');
  assert.equal(obstructionOf(false, false), 'clear');
  // the same role with other properties gets another class: the rule is the properties', never the role's
  const box = (role: string, blocksShots: boolean, blocksSight: boolean, x: number) =>
    ({ shape: 'box', centre: [x, 0.5, 0], half: [0.5, 0.5, 0.5], yaw: 0, material: 'stone', role, blocksShots, blocksSight, foliage: false });
  const model = {
    colliders: [box('cover', true, true, 0), box('cover', false, true, 3), box('cover', false, false, 6), box('trunk', true, true, 9),
      { shape: 'trimesh', closed: false, positions: Float32Array.from([-50, 0, -50, 50, 0, -50, 0, 0, 50]), indices: Uint32Array.from([0, 1, 2]), material: 'grass', role: 'ground', blocksShots: true, blocksSight: true, foliage: false }],
    volumes: [{ kind: 'concealment', box: { min: [20, 0, -1], max: [22, 1.5, 1] } }],
  } as unknown as WorldModel;
  const I = new ObstructionIndex(model);
  assert.equal(I.at(0, 1, 0, 'cover', false), OBSTRUCTION_CODE.retract, 'solid cover');
  assert.equal(I.at(3, 1, 0, 'cover', false), OBSTRUCTION_CODE.conceal, 'a foliage-kind piece of the same role');
  assert.equal(I.at(6, 1, 0, 'cover', false), OBSTRUCTION_CODE.clear, 'a grate-kind piece of the same role');
  assert.equal(I.at(9, 1, 0, 'endgrain', false), OBSTRUCTION_CODE.retract, 'a role drawn only takes the collider it is part of');
  assert.equal(I.at(30, 0, 30, 'ground', false), OBSTRUCTION_CODE.retract, 'terrain');
  assert.equal(I.at(21, 0.5, 0, 'foliage', true), OBSTRUCTION_CODE.conceal, 'dressing in a concealment volume');
  assert.equal(I.at(25, 0.5, 0, 'foliage', true), OBSTRUCTION_CODE.clear, 'dressing elsewhere: no collider');
  assert.equal(I.at(14, 0.5, 0, 'cover', false), OBSTRUCTION_CODE.clear, 'a face whose collider was dropped');
  assert.ok(I.roleMayFade('cover') && !I.roleMayFade('trunk'));
});

test('an object that is moved, tipped or broken takes its class from what it is now, not from where it stood (F332)', () => {
  const box = (x: number, blocksShots: boolean, object?: string) =>
    ({ shape: 'box', centre: [x, 0.5, 0], half: [0.5, 0.5, 0.5], yaw: 0, material: 'stone', role: 'cover', blocksShots, blocksSight: true, foliage: false, ...(object ? { object } : {}) }) as Collider;
  const I = new ObstructionIndex({ colliders: [box(0, true, 'log'), box(9, true)], volumes: [] } as unknown as WorldModel);
  const at = (x: number) => I.at(x, 1, 0, 'cover', false);
  assert.deepEqual([at(0), at(5), at(9)], [OBSTRUCTION_CODE.retract, OBSTRUCTION_CODE.clear, OBSTRUCTION_CODE.retract]);
  I.sync('log', 1, [box(5, true, 'log')]);
  assert.deepEqual([at(0), at(5), at(9)], [OBSTRUCTION_CODE.clear, OBSTRUCTION_CODE.retract, OBSTRUCTION_CODE.retract], 'moved: solid where it is, nothing where it was');
  I.sync('log', 2, [box(5, false, 'log')]);
  assert.equal(at(5), OBSTRUCTION_CODE.conceal, 'changed into something shots pass');
  I.sync('log', 3, []);
  assert.equal(at(5), OBSTRUCTION_CODE.clear, 'broken');
  I.sync('log', 0, []);
  assert.deepEqual([at(0), at(5)], [OBSTRUCTION_CODE.retract, OBSTRUCTION_CODE.clear], 'a new run: the map\'s own again');
});

test('the panel: every camera row is a row of TESTING_ROWS under a Camera group, and none is of the over-the-shoulder cameras', () => {
  for (const r of CAMERA_ROWS) {
    assert.ok(TESTING_ROWS.includes(r as never), `${r.label} is a testing row`);
    assert.match(r.group, /^Camera/);
  }
  // the owner, 2026-12-30: "Your camera's sliders only"
  assert.ok(!CAMERA_ROWS.some((r) => /shoulder|preset/i.test(r.label + r.help)));
});

test('as shipped the lens moves with the body, all the way in one frame; the horizontal dial spreads a sideways jolt over several, and settles on the body again', () => {
  const jolt = (x: CameraValues) => {
    const rig = new Rig3D(); rig.x = x;
    rig.snapTo(0, 0, 0, 0);
    let before: number[] = [], first: number[] = [];
    for (let t = 0; t < 120; t++) {
      rig.update(frameOf('charmander', t >= 60 ? 0.3 : 0, 0, 0));
      if (t === 59) before = [...rig.eye];
      if (t === 60) first = [...rig.eye];
    }
    return { step: Math.hypot(first[0] - before[0], first[2] - before[2]), end: [...rig.eye] };
  };
  const glued = jolt(shippedCamera()), soft = jolt(shippedCamera((c) => { c.horizontal.on = true; c.horizontal.time = 0.06; }));
  assert.ok(Math.abs(glued.step - 0.3) < 1e-6, `glued: ${glued.step.toFixed(3)} m`);
  assert.ok(soft.step < 0.15, `the spring takes the jolt over several frames (${soft.step.toFixed(3)} m in the first)`);
  assert.ok(soft.end.every((v, i) => Math.abs(v - glued.end[i]) < 1e-3), 'and settles');
});

test('the view stays the player\'s input: as shipped the yaw is exactly what the input asked, and with the turn dial on the aim reads the view as drawn', () => {
  for (const time of [0, 0.05]) {
    const rig = new Rig3D();
    rig.x = shippedCamera((c) => { c.rotation.on = time > 0; c.rotation.time = time; });
    rig.snapTo(0, 0, 0, 0);
    rig.update(frameOf('charmander', 0, 0, 0));
    rig.look(0.4, 0);
    rig.update(frameOf('charmander', 0, 0, 0));
    const s = rig.sample(1280, 720);
    if (time === 0) assert.ok(Math.abs(rig.yaw - -0.4) < 1e-12, `instant: the yaw is the input (${rig.yaw})`);
    else assert.ok(Math.abs(rig.yaw) > 1e-4 && Math.abs(rig.yaw) < 0.4, `smoothed: the view is on its way (${rig.yaw.toFixed(3)})`);
    // the crosshair's ray is the drawn view: the sample's direction is the rig's yaw, its origin the drawn lens
    assert.ok(Math.abs(Math.atan2(s.dir[0], s.dir[2]) - rig.yaw) < 1e-9);
    assert.deepEqual([...s.eye], rig.eye);
    for (let k = 0; k < 60; k++) rig.update(frameOf('charmander', 0, 0, 0));
    assert.ok(Math.abs(rig.yaw - -0.4) < 1e-3, `it arrives (${rig.yaw.toFixed(4)})`);
  }
});

test('the crosshair\'s ray carries the camera\'s rule: its lens passes no solid that stops a shot', () => {
  const rig = new Rig3D();
  rig.snapTo(0, 0, 0, 0);
  rig.update(frameOf('charmander', 0, 0, 0));
  assert.equal(aimRayOf(rig.sample(1280, 720)).lensPass, 0);
});

/** a run of `species` on a test map of `boxes`, the partner at the origin; the rig on its world, framed looking +z (the lens behind it, at −z; the view's right is −x) */
function sceneRig(species: string, boxes: Box[], over: (c: CameraValues) => void, ticks = 120, move?: (t: number) => [number, number]) {
  const ctx: SimContext = createRun({ seed: 1, species, ruleOverrides: { world: { map: testMap(boxes, 16) } } } as never);
  try {
    ctx.enemies.clear();
    const P = ctx.player, M = ctx.world as unknown as MeshWorld, an = anatomyOf(P.species, ctx.rules);
    const rig = new Rig3D();
    rig.x = shippedCamera(over);
    rig.snapTo(0, 0, 0, 0);
    const probe = rigWorldFor(ctx, M.model, null);
    const trace: { hidden: number; sil: number; eye: number[]; arm: number; target: number }[] = [];
    for (let t = 0; t < ticks; t++) {
      const [x, z] = move ? move(t) : [0, 0];
      rig.update({ dt: 1 / 60, x, y: 0, z, grounded: true, eye: an.eye.up, height: an.height, outline: classOutline(bodyOf(P.species, ctx.rules.size).visualM), lookYaw: 0, lookPitch: 0, probe, radius: partnerFootprint(P.species, ctx.rules) });
      trace.push({ hidden: rig.ownHidden, sil: rig.silhouette, eye: [...rig.eye], arm: rig.boomUsed / rig.backWant, target: rig.wanted[3] });
      // the world's limits hold every frame: the lens never within its clearance, never behind a solid from the eye
      const e = rig.eye, o = rig.origin;
      assert.ok(!probe.near(e[0], e[1], e[2]) || Math.hypot(e[0] - o[0], e[2] - o[2]) < 0.05, `t ${t}: the lens keeps its clearance`);
      assert.ok(probe.sees(o[0], o[1] - rig.stepOffset, o[2], e[0], e[1], e[2]) && probe.sees(o[0], o[1], o[2], e[0], e[1], e[2]), `t ${t}: the eye sees the lens`);
    }
    return { rig, trace };
  } finally { disposeRun(ctx); }
}

/** a wall 2 m behind Hariyama, its top just under the eye: the eye sees over it to the lens, and most of the body behind
 *  it is hidden from there (F318's log). (The kit takes tops of 0.45 m or less, 1.4–1.45, 1.95–2.1 or 3.7 m and over) */
const LOG: Box[] = [{ x0: -3, x1: 3, z0: -2.3, z1: -2, top: 2 }];

test('keep in view (D57 item 2): with a solid between the lens and the body, the camera moves until the body is seen; without the rule it stays hidden', () => {
  const kept = sceneRig('hariyama', LOG, () => {}).trace.at(-1)!;
  const not = sceneRig('hariyama', LOG, (c) => { c.keep.on = false; }).trace.at(-1)!;
  assert.ok(not.hidden > CAMERA.keep.threshold, `without the rule the log hides ${(not.hidden * 100).toFixed(0)} % of the body`);
  assert.ok(kept.hidden <= CAMERA.keep.threshold, `the camera moved: ${(kept.hidden * 100).toFixed(0)} % hidden`);
  // the silhouette is the fallback: full where the body stays hidden, gone where the camera brought it back
  assert.ok(not.sil > 0.99 && kept.sil < 0.01, `the silhouette ${not.sil.toFixed(2)} over the hidden body, ${kept.sil.toFixed(2)} over the seen one`);
});

test('keep in view: the camera does not go back and forth while the body stands still behind cover', () => {
  const { trace } = sceneRig('hariyama', LOG, () => {}, 240);
  let turns = 0, last = 0;
  for (let t = 121; t < trace.length; t++) {
    const d = trace[t].eye[1] - trace[t - 1].eye[1], s = Math.abs(d) < 1e-5 ? 0 : Math.sign(d);
    if (s && last && s !== last) turns++;
    if (s) last = s;
  }
  assert.equal(turns, 0, 'settled: no back-and-forth');
});

test('the aim follows the lens rule (D61): a cover prop on the lens\'s side stops the crosshair of the game\'s ray; a ray that names no lens rule passes it', () => {
  // a cover box (rules/lenspasses.ts) between the ray's origin and the partner's eye plane
  const ctx: SimContext = createRun({ seed: 1, species: 'charmander', ruleOverrides: { aim: { crosshairLine: true }, world: { map: testMap([{ x0: -1, x1: 1, z0: -1.4, z1: -1.1, top: 1.45, role: 'cover' }], 16) } } } as never);
  try {
    ctx.enemies.clear();
    const P = ctx.player;
    P.x = P.px = 0; P.z = P.pz = 0; P.y = P.py = 0; P.facing = 0;
    P.moves.length = 0;
    P.moves.push({ key: 'ember', level: 1, cd: 0, spec: compileMove(ctx.rules, 'ember') });
    const aim = (lensPass?: 0) => {
      ctx.input = { ...NO_INPUT, aim: { ox: 0, oy: 0.6, oz: -2.2, dx: 0, dy: 0, dz: 1, ...(lensPass === 0 ? { lensPass } : {}) }, aimDev: 'mouse' };
      const out = freshAimState();
      resolveSpatial(ctx, P.moves[0].spec, out);
      return out;
    };
    const none = aim(), game = aim(0);
    assert.ok(none.tz > -1.1, `no lens rule: the crosshair passes the prop (rests at z ${none.tz.toFixed(2)})`);
    assert.ok(game.tz <= -1.1 + 1e-3 && game.tz >= -1.45, `the game's: the crosshair rests on the prop (z ${game.tz.toFixed(2)})`);
  } finally { disposeRun(ctx); }
});

test('the field of view row, the size law and the pull-in at once', () => {
  const fov = new Rig3D(); fov.x = shippedCamera((c) => { c.fov = 70; }); fov.snapTo(0, 0, 0, 0); fov.update(frameOf('charmander', 0, 0, 0));
  assert.ok(Math.abs(fov.fov * 180 / Math.PI - 70) < 1e-9, `fov ${fov.fov * 180 / Math.PI}`);
  // the size law: under exponent 1 the follow distance grows less than in proportion to the body
  const back = (exponent: number, k: number) => {
    const r = new Rig3D(); r.x = shippedCamera((c) => { c.size.exponent = exponent; c.frame.grow = 0; c.frame.wide = 0; });
    r.snapTo(0, 0, 0, 0); r.update({ ...frameOf('charmander', 0, 0, 0), height: 0.6 * k, eye: 0.48 * k, outline: classOutline(0.5 * k) });
    return r.backWant;
  };
  const p1 = back(1, 2) / back(1, 1), p7 = back(0.7, 2) / back(0.7, 1);
  assert.ok(Math.abs(p1 - 2) < 1e-6, `exponent 1: proportional (${p1})`);
  assert.ok(p7 < p1 - 0.2 && p7 > 1, `exponent 0.7: less than proportional (${p7})`);
  // the pull-in at once and the look ahead off: backing toward a wall, the lens is never farther than the arm the world
  // leaves (no glide), and the look ahead never moves it
  const { rig, trace } = sceneRig('charmander', [{ x0: -3, x1: 3, z0: -3.4, z1: -3, top: 2 }], (c) => { c.obstacle.instant = true; c.ahead = false; c.keep.on = false; }, 120, (t) => [0, Math.max(-2.2, 1 - t * 0.04)]);
  assert.equal(rig.moves & RIG_MOVE.ahead, 0, 'no look ahead');
  assert.ok(trace.some((r) => r.target < 0.99), 'the wall cut the arm');
  for (const [t, r] of trace.entries()) assert.ok(r.arm <= r.target + 1e-6, `t ${t}: the lens is in at once (arm ${r.arm.toFixed(3)}, the world's ${r.target.toFixed(3)})`);
});

test('the drawn feet (render/drawnfeet.ts): between the last two ticks with the row off; the latest tick carried forward with it on, the landing at the latest height, a fall never under the ground', () => {
  const flat = () => 0;
  const run = { x: 1, y: 0, z: 2, px: 0.9, py: 0, pz: 1.9, grounded: true, pgrounded: true };
  const q = drawnFeet(run, 0.25, false, flat);
  assert.ok(Math.abs(q[0] - 0.925) < 1e-12 && q[1] === 0 && Math.abs(q[2] - 1.925) < 1e-12, `interpolated (today) ${q}`);
  const p = drawnFeet(run, 0.25, true, flat);
  assert.ok(Math.abs(p[0] - 1.025) < 1e-12 && Math.abs(p[2] - 2.025) < 1e-12, `carried forward ${p}`);
  // the landing tick: on the ground now, in the air before: the latest height, not the fall carried on
  const land = { x: 0, y: 0, z: 0, px: 0, py: 0.3, pz: 0, grounded: true, pgrounded: false };
  assert.equal(drawnFeet(land, 0.9, true, flat)[1], 0);
  // falling, not landed yet: carried forward, but never under the ground beneath
  const fall = { x: 0, y: 0.05, z: 0, px: 0, py: 0.4, pz: 0, grounded: false, pgrounded: false };
  assert.equal(drawnFeet(fall, 0.9, true, flat)[1], 0, 'clamped at the ground');
  assert.ok(Math.abs(drawnFeet(fall, 0.9, true, () => -Infinity)[1] - (0.05 - 0.35 * 0.9)) < 1e-12, 'over a void it falls on');
});

test('the height row grows with size when asked; the picture rides its feet on steps with the vertical dial at 0 s', () => {
  // the lens's rise for the row, for two bodies
  const lift = (grow: boolean, height: number) => {
    const at = (row: number) => {
      const r = new Rig3D(); r.x = shippedCamera((c) => { c.height = row; c.size.height = grow; c.size.exponent = 0.7; });
      r.snapTo(0, 0, 0, 0); r.update({ ...frameOf('charmander', 0, 0, 0), height, eye: height * 0.8, outline: classOutline(0.3) });
      return r.eye[1];
    };
    return at(0.5) - at(0);
  };
  const ref = CAMERA.size.reference;
  assert.ok(Math.abs(lift(false, ref * 2) - lift(false, ref)) < 1e-6, 'off: the same metres over every body');
  const k = lift(true, ref * 2) / lift(true, ref), want = Math.pow(2, 0.7);
  assert.ok(Math.abs(k - want) < 1e-6, `on: the rise scales as (height / reference)^exponent (${k} against ${want})`);
  // a 0.15 m step under the feet: the picture's step offset with the vertical dial at 0 s and with it off
  const step = (x: CameraValues) => {
    const r = new Rig3D(); r.x = x; r.snapTo(0, 0, 0, 0);
    r.update(frameOf('charmander', 0, 0, 0)); r.update(frameOf('charmander', 0, 0.15, 0.1));
    return r.spriteStep;
  };
  assert.equal(step(shippedCamera((c) => { c.vertical.on = true; c.vertical.time = 0; })), 0, 'the dial at 0 s: no step offset');
  assert.notEqual(step(shippedCamera()), 0, 'as shipped: the step smoothing');
});

test('the camera\'s numbers are what the rig reads: the far limit, the look angles, the space from walls, the close-up fade', () => {
  const at = (over: (c: CameraValues) => void, pitch = 0) => {
    const r = new Rig3D(); r.x = shippedCamera(over); r.snapTo(0, 0, 0, 0);
    const f = { ...frameOf('charmander', 0, 0, 0), outline: classOutline(0.3) };
    r.update(f); r.look(0, pitch); r.update(f);
    return r;
  };
  assert.ok(at((c) => { c.distance = 1; }).backWant > at(() => {}).backWant, 'a longer distance: farther back');
  assert.ok(at((c) => { c.distance = 1; c.frame.k *= 2; }).backWant > at((c) => { c.distance = 1; }).backWant, 'a longer far limit: farther back');
  { // a tall body with the longest far limit: still never past the 9 m the maps are sized for
    const r = new Rig3D(); r.x = shippedCamera((c) => { c.frame.k = 8; c.frame.min = 5; c.distance = 1; }); r.snapTo(0, 0, 0, 0);
    r.update({ ...frameOf('charmander', 0, 0, 0), height: 3, eye: 2.4, outline: classOutline(0.3) });
    assert.ok(r.backWant > 8.9 && r.backWant <= FRAMING.farMax + 1e-9, `held at the 9 m top (${r.backWant})`);
  }
  assert.ok(Math.abs(at((c) => { c.look.neutral = 20; }).viewPitch * 180 / Math.PI - 20) < 1e-9, 'the resting look angle');
  const down = at((c) => { c.look.down = 30; }, Math.PI); // a long look down
  assert.ok(Math.abs(down.viewPitch * 180 / Math.PI - 30) < 1e-9, `held at the look-down limit (${down.viewPitch * 180 / Math.PI})`);
  assert.ok(at((c) => { c.clearance = 0.2; }).near <= 0.2 + 1e-12, 'the space from walls is the lens\'s near limit');
  // a later start of the close-up fade fades at a gap where the shipped one leaves the Pokémon solid
  const game = at(() => {}), later = at((c) => { c.fade.from *= 2; }), g = game.backWant * 0.4;
  assert.ok(game.ownFade(g) === 0 && later.ownFade(g) > 0, `${game.ownFade(g)}, ${later.ownFade(g)}`);
});

test('every testing row carries its explanation: the panel draws `help` under each row (owner, 2026-12-21: "add some comments so when i tweak something I can read what it changes")', () => {
  for (const r of TESTING_ROWS) assert.ok(typeof r.help === 'string' && r.help.trim().length >= 20, `${r.group}: ${r.label} has a plain explanation`);
});

/** the camera with changes, at rest on open ground at its starting angle: the rig and the idle/walk outline's box */
function atRest(id: string, change: (c: CameraValues) => void) {
  const rig = new Rig3D(), o = spriteOutline(id)!.outline;
  rig.x = shippedCamera(change);
  rig.update(frameOf(id, 0, 0, 0, { outline: o }));
  return { rig, o, box: subjectBox(rig, [0, 0, 0], { l: o.left, r: o.right, t: o.top, b: o.drop ?? 0 }, rig.keepOut) };
}

test('the side offset row moves the Pokémon left (or right) by about its degrees, the same for every size', () => {
  for (const id of ['tynamo', 'charmander', 'hariyama']) for (const deg of [-10, -4, 0, 4, 10]) {
    const { rig } = atRest(id, (c) => { c.frame.across = deg; });
    const x = seen(rig, 0, rig.eyeH, 0)[0];
    assert.ok(Math.abs(x + deg) < 0.12 * Math.abs(deg) + 1e-6, `${id} at ${deg}: ${x}`);
  }
});

test('a size exponent under 1 draws big Pokémon bigger and small ones smaller', () => {
  const back = (id: string, exponent: number) => atRest(id, (c) => { c.size.exponent = exponent; c.frame.wide = 0; }).rig;
  for (const id of ['tynamo', 'charmander', 'hariyama']) {
    const even = back(id, 1), soft = back(id, 0.7), height = frameOf(id, 0, 0, 0).height;
    assert.equal(Math.sign(soft.backWant - even.backWant), Math.sign(soft.x.size.reference - height), id);
  }
});

test('the see-through rows set where and how much the Pokémon fades near the crosshair', () => {
  const zone = atRest('charmander', (c) => { c.fade.strength = 0.5; c.fade.inner = 2; c.fade.outer = 6; }).rig;
  assert.deepEqual(zone.zone(), { inner: 2, outer: 6, clear: 0.5 });
  assert.deepEqual(zone.zone(3), { inner: 5, outer: 9, clear: 0.5 }, 'widened');
  // with the soft circle off, the rows of the whole picture's rule
  const whole = atRest('charmander', (c) => { c.fade.zone = false; c.fade.below = 1; c.fade.strength = 0.5; }).rig;
  assert.equal(whole.zone(), null);
  assert.deepEqual([whole.keepOut.below, whole.keepOut.strength], [1, 0.5]);
});

/** the camera at rest on open ground: the rig, and how far (deg) under the crosshair the typical head it stands over is
 *  through a card `lift` m up */
function fitted(id: string, frame: Partial<Rig3DFrame> = {}, lift = 0) {
  const rig = new Rig3D(), o = spriteOutline(id)!.outline;
  rig.x = shippedCamera();
  rig.update(frameOf(id, 0, 0, 0, { outline: o, ...frame }));
  return { rig, o, head: -subjectBox(rig, [0, 0, 0], { l: 0, r: 0, t: crownAt(o.body, rig.x.frame.crown), b: 0, dy: lift }, rig.keepOut).top };
}

test('in the air the lens rises with the card, so the head keeps its least gap under the crosshair', () => {
  for (const id of framedSpecies()) {
    const ground = fitted(id, { support: 0 });
    assert.equal(ground.rig.eye[1], fitted(id).rig.eye[1], `${id}: nothing changes on the ground`);
    // the card's lift as the renderer draws it: the pose's reach under the feet, seen from the raised lens
    const drop = spriteOutline(id)!.outline.body.drop, up = { support: -5, grounded: false };
    const eye = fitted(id, up).rig.eye, air = fitted(id, up, drop * drawnRise(-eye[0], -eye[1], -eye[2], LEAN_FROM));
    assert.ok(air.head > Math.min(ground.head, air.rig.x.frame.peak) - 0.1, `${id}: ${air.head}° in the air, ${ground.head}° on the ground`);
  }
});

test('walking up a step moves the lens as without the rise, and walking off one never lifts it', () => {
  for (const id of ['tynamo', 'charmander', 'dugtrio', 'salamence', 'hariyama']) {
    const o = spriteOutline(id)!.outline, ride = (support: boolean) => {
      const rig = new Rig3D(), ys: number[] = [];
      rig.x = shippedCamera();
      const step = (y: number, ground: number, grounded: boolean) => { rig.update(frameOf(id, 0, y, 0, { outline: o, grounded, ...(support ? { support: ground } : {}) })); ys.push(rig.eye[1]); };
      for (let i = 0; i < 10; i++) step(0, 0, true);
      // the round bottom climbs a 0.45 m top while the ground under its middle is still the floor
      for (const y of [0.18, 0.33, 0.42, 0.45, 0.45, 0.45]) step(y, 0, true);
      for (let i = 0; i < 20; i++) step(0.45, 0.45, true);
      const off = ys.length;
      for (let i = 1, y = 0.45, v = 0; y > 0; i++) { v += 30 / 60; y = Math.max(0, y - v / 60); step(y, 0, y === 0); }
      for (let i = 0; i < 20; i++) step(0, 0, true);
      return { ys, off };
    };
    const a = ride(true), b = ride(false);
    assert.deepEqual(a.ys.slice(0, a.off), b.ys.slice(0, b.off), `${id}: up the step`);
    for (let i = a.off; i < a.ys.length; i++) assert.ok(a.ys[i] <= a.ys[i - 1] + 1e-9 && a.ys[i - 1] - a.ys[i] < 0.3, `${id}: off the step, frame ${i - a.off}: ${a.ys[i - 1]} to ${a.ys[i]}`);
    assert.ok(Math.abs(a.ys.at(-1)! - b.ys.at(-1)!) < 1e-9, `${id}: back at rest`);
  }
});

test('every body starts to go see-through at the same share of its camera distance', () => {
  const ref = fitted('charmander').rig, at = (id: string, share: number) => { const { rig } = fitted(id); return rig.ownFade(share * rig.backWant); };
  for (const part of [0.3, 0.6, 0.95]) {
    const share = (part * ref.x.fade.from) / ref.backWant, want = at('charmander', share);
    assert.ok(want > 0);
    for (const id of ['tynamo', 'dugtrio', 'tauros']) assert.ok(Math.abs(at(id, share) - want) < 0.02, `${id} at ${share}`);
  }
});

/** a body of `id` walks at 6 m/s off a top `h` m high and stands on the floor 0.4 s later than it lands, seen by the
 *  camera at `dt`: per frame the time, the feet and the lens's height. No world: nothing pulls the lens in */
function walkOff(id: string, h: number, dt: number, over: (c: CameraValues) => void = () => {}) {
  const rig = new Rig3D(), o = spriteOutline(id)!.outline, G = 30, T = Math.sqrt((2 * h) / G), out: { t: number; y: number; eye: number }[] = [];
  rig.x = shippedCamera(over);
  for (let t = -0.4; t < T + 0.6; t += dt) {
    const air = t > 0 && t < T, y = t <= 0 ? h : air ? h - (G * t * t) / 2 : 0, support = t <= 0 ? h : 0;
    rig.update({ ...frameOf(id, 0, y, 6 * t, { outline: o, grounded: !air, support, fall: { vy: air ? -G * t : 0, gravity: G, under: () => 0 } }), dt });
    out.push({ t: t - T, y, eye: rig.eye[1] });
  }
  return { out, rig };
}
const NOT_SMOOTH = (c: CameraValues) => { c.fall.on = false; };
const FALLERS = ['tynamo', 'azurill', 'charmander', 'diglett', 'dugtrio', 'hariyama', 'salamence', 'corviknight'];

test('smooth falls: the view is the player\'s in every frame of a fall', () => {
  const rig = new Rig3D(), o = spriteOutline('charmander')!.outline;
  rig.x = shippedCamera();
  rig.snapTo(0, 5, 0, 0);
  rig.update(frameOf('charmander', 0, 5, 0, { outline: o }));
  for (let k = 0, y = 5, v = 0; k < 60; k++) {
    v += 0.5; y = Math.max(0, y - v / 60);
    const yaw = rig.yaw, pitch = rig.viewPitch;
    rig.look(0.01, 0.002);
    rig.update(frameOf('charmander', 0, y, k / 10, { outline: o, grounded: y === 0, support: 0, fall: { vy: y ? -v : 0, gravity: 30, under: () => 0 } }));
    assert.ok(Math.abs(rig.yaw - yaw + 0.01) < 1e-9 && Math.abs(rig.viewPitch - pitch - 0.002) < 1e-9, `frame ${k}: the look input is in the view the same frame`);
  }
});

test('smooth falls: walking off an edge never lifts the lens; it lands without going under its place or back up', () => {
  for (const id of FALLERS) for (const h of [0.45, 1.45, 3.7]) for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    const { out } = walkOff(id, h, dt), rest = out.at(-1)!.eye;
    for (let i = 1; i < out.length; i++) {
      assert.ok(out[i].eye <= out[i - 1].eye + 1e-6, `${id}, ${h} m, frame ${i}: ${out[i - 1].eye} to ${out[i].eye}`);
      assert.ok(out[i].eye >= rest - 1e-6, `${id}, ${h} m, frame ${i}: ${rest - out[i].eye} m under its place`);
    }
  }
});

test('smooth falls: the landing is softer than without, and the same path at 30, 60 and 120 frames a second', () => {
  const hardest = (o: { eye: number }[], dt: number) => Math.max(...o.slice(2).map((f, i) => Math.abs(f.eye - 2 * o[i + 1].eye + o[i].eye) / dt ** 2));
  for (const id of FALLERS) {
    const dt = 1 / 120, on = walkOff(id, 1.45, dt).out;
    assert.ok(hardest(on, dt) < hardest(walkOff(id, 1.45, dt, NOT_SMOOTH).out, dt) / 2, `${id}: the hardest stop is under half`);
    const at = (o: typeof on, t: number) => { const i = o.findIndex((f) => f.t >= t), a = o[i - 1], b = o[i], k = (t - a.t) / (b.t - a.t); return a.eye + (b.eye - a.eye) * k; };
    for (const slow of [1 / 60, 1 / 30]) {
      const o = walkOff(id, 1.45, slow).out;
      // within what the body itself falls in one of the slower frames
      for (let t = -0.25; t < 0.4; t += 0.02) assert.ok(Math.abs(at(o, t) - at(on, t)) < 9.4 * slow, `${id} at ${Math.round(1 / slow)} fps, ${t.toFixed(2)} s: ${at(o, t)} for ${at(on, t)}`);
    }
  }
});

test('smooth falls: off a high ledge that cuts the arm, the head stays under the crosshair, the arm shortens over several frames, and the lens keeps the world\'s limits', () => {
  for (const id of ['charmander', 'hariyama']) {
    const ctx: SimContext = createRun({ seed: 1, species: id, ruleOverrides: { world: { map: testMap([{ x0: -6, x1: 6, z0: -14, z1: 0, top: 3.7 }], 16) } } } as never);
    try {
      ctx.enemies.clear();
      const P = ctx.player, M = ctx.world as unknown as MeshWorld, an = anatomyOf(P.species, ctx.rules), o = spriteOutline(id)!.outline;
      const ride = (change?: (c: CameraValues) => void) => {
        const rig = new Rig3D(), probe = rigWorldFor(ctx, M.model, null);
        rig.x = shippedCamera(change);
        rig.snapTo(0, 3.7, -2, 0);
        let y = 3.7, v = 0, cut = 0, over = -Infinity, up = 0, boom = NaN, last = NaN;
        for (let k = 0; k < 110; k++) {
          const z = -2 + k * 0.1, s = M.supportAt(0, y, z);
          if (y > s + 1e-6 || v) { v += 0.5; y -= v / 60; if (y <= s) { y = s; v = 0; } }
          rig.update({ dt: 1 / 60, x: 0, y, z, grounded: !v, eye: an.eye.up, height: an.height, outline: o, lookYaw: 0, lookPitch: 0, probe, radius: partnerFootprint(P.species, ctx.rules), support: s, fall: { vy: -v, gravity: 30, under: (a, b, c) => M.supportAt(a, b, c) } });
          assert.ok(!probe.near(rig.eye[0], rig.eye[1], rig.eye[2]), `${id}, frame ${k}: the lens is clear of every solid`);
          if (boom === boom) cut = Math.max(cut, boom - rig.boomUsed);
          boom = rig.boomUsed;
          if (last === last) up = Math.max(up, rig.eye[1] - last);
          last = rig.eye[1];
          over = Math.max(over, subjectBox(rig, [0, y, z], { l: 0, r: 0, t: crownAt(o.body, rig.x.frame.crown), b: 0, dy: 0 }, rig.keepOut).top);
        }
        return { cut, over, up };
      };
      const was = ride(NOT_SMOOTH), now = ride();
      assert.ok(now.over < 0, `${id}: the typical head reaches ${now.over}° over the crosshair`);
      assert.ok(was.over > 0 && now.cut < was.cut / 2, `${id}: the arm's largest cut in a frame ${now.cut} m, without ${was.cut} m`);
      assert.ok(now.up < was.up && now.up < 0.1, `${id}: no hop up, falling or after: ${now.up} m in a frame, without ${was.up} m`);
    } finally { disposeRun(ctx); }
  }
});

test('smooth falls: wherever a frame falls between two ticks, an edge takes the arm in over several frames, never in one', () => {
  // the sim's own walk off the ledges of scripts/camfall.ts, by bodies whose arm the edge cuts for about as long as the
  // rule's limit: a cut counted now short, now long throws the arm in
  for (const id of ['eelektross', 'totodile', 'togetic', 'azumarill', 'bayleef']) {
    const ctx: SimContext = createRun({ seed: 1, species: id, targets: { id: 'none', targets: [] }, ruleOverrides: { world: { map: testMap(BOXES, 40, [2, 12]) } } } as never);
    try {
      for (const s of SCENES.filter((s) => s.name === 'mid edge 1.45' || s.name === 'beside a wall 2.0')) {
        const T = track(ctx, s);
        for (let late = 0; late < 5; late++) {
          const F = ride(ctx, T, shippedCamera(), s, 60, 0, late / 5), full = Math.max(...F.map((f) => f.boom));
          F.forEach((f, i) => {
            assert.equal(f.near, 0, `${id}, ${s.name}: the lens is clear of every solid`);
            if (i) assert.ok(Math.abs(f.boom - F[i - 1].boom) < full / 4, `${id}, ${s.name}, ${late / 5} of a tick late, ${f.t.toFixed(3)} s: the arm goes from ${F[i - 1].boom} to ${f.boom} m in a frame`);
          });
        }
      }
    } finally { disposeRun(ctx); }
  }
});

test('smooth falls: a wall\'s top ahead of the fall is no ground to land on: the lens never rises toward it', () => {
  for (const id of FALLERS) for (const top of [1.2, 2.5]) {
    const rig = new Rig3D(), o = spriteOutline(id)!.outline;
    rig.x = shippedCamera();
    // the body falls 3.7 m while it runs at a wall 1.5 m away, and is stopped by it
    let last = Infinity;
    for (let k = 0, y = 3.7, v = 0; k < 60; k++) {
      v += 0.5; y = Math.max(0, y - v / 60);
      const z = Math.min(1.2, k * 0.1), under = (_x: number, _y: number, z: number) => (z >= 1.5 && _y >= top ? top : 0);
      rig.update(frameOf(id, 0, y, z, { outline: o, grounded: y === 0, support: 0, fall: { vy: y ? -v : 0, gravity: 30, under } }));
      assert.ok(rig.eye[1] <= last + 1e-6, `${id}, a ${top} m wall, frame ${k}: ${last} to ${rig.eye[1]}`);
      last = rig.eye[1];
    }
  }
});

test('smooth falls: the landing carries on through the tick in which the feet are down and the sim does not yet say so', () => {
  // the sim's order: the fall, one tick at rest with `grounded` still false, then grounded
  for (const id of FALLERS) for (const dt of [1 / 60, 1 / 120]) {
    const ride = (late: number) => {
      const rig = new Rig3D(), o = spriteOutline(id)!.outline, ys: number[] = [];
      rig.x = shippedCamera();
      for (let k = 0, y = 1.45, v = 0, down = 0; k < 90 * (1 / 60 / dt); k++) {
        if (!down) { v += 30 * dt; y = Math.max(0, y - v * dt); if (y === 0) { down = 1; v = 0; } } else down++;
        rig.update({ ...frameOf(id, 0, y, 0, { outline: o, grounded: down > late, support: 0, fall: { vy: -v, gravity: 30, under: () => 0 } }), dt });
        ys.push(rig.eye[1]);
      }
      return Math.max(...ys.slice(4).map((y, i) => Math.abs(y - 2 * ys[i + 3] + ys[i + 2]) / dt ** 2));
    };
    assert.ok(ride(Math.round(1 / 60 / dt)) < ride(0) * 1.2, `${id} at ${dt}: ${ride(Math.round(1 / 60 / dt))} for ${ride(0)} m/s²`);
  }
});

test('smooth falls: a view turned in every frame changes nothing: no rise in a fall off a ledge that cuts the arm', () => {
  for (const id of ['charmander', 'hariyama', 'corviknight']) {
    const o = spriteOutline(id)!.outline, H = 3.7;
    // a ledge behind the body: the arm is free only as far as it stays over the top or past the edge at z = 0
    const solid = (y: number, z: number) => (z < 0.3 && y < H + 0.3) || y < 0.3;
    const probe: RigProbe = {
      free: (_x, y, z, _dx, dy, dz, len) => { let q = 0; while (q < len && !solid(y + dy * q, z + dz * q)) q += 0.02; return Math.min(q, len); },
      up: (_x, _y, _z, len) => len, near: (_x, y, z) => solid(y, z),
    };
    const ride = (turn: number) => {
      const rig = new Rig3D(), ys: number[] = [], asked: number[] = [];
      rig.x = shippedCamera();
      rig.snapTo(0, H, -1.5, 0);
      let y = H, v = 0, up = 0, last = NaN;
      for (let k = 0; k < 70; k++) {
        const z = -1.5 + k * 0.1, g = z < 0 ? H : 0;
        if (y > g || v) { v += 0.5; y = Math.max(g, y - v / 60); if (y === g) v = 0; }
        if (turn) { rig.look(k % 2 ? turn : -turn, 0); asked.push(rig.eye[1]); }
        rig.update(frameOf(id, 0, y, z, { outline: o, grounded: !v, support: g, probe, fall: { vy: -v, gravity: 30, under: (_a, _b, c) => (c < 0 ? H : 0) } }));
        if (v && last === last) up = Math.max(up, rig.eye[1] - last, turn ? asked.at(-1)! - last : 0);
        last = rig.eye[1]; ys.push(last);
      }
      return { ys, up };
    };
    const still = ride(0), turned = ride(1e-6);
    assert.ok(turned.up < 1e-3, `${id}: the lens rises ${turned.up} m in a frame of the fall`);
    still.ys.forEach((y, i) => assert.ok(Math.abs(y - turned.ys[i]) < 1e-3, `${id}, frame ${i}: ${turned.ys[i]} with a turning view, ${y} without`));
  }
});

test('smooth falls: the fall ahead runs on past the edge in the open, and stops at a wall', () => {
  const reach = (wall: number) => {
    const rig = new Rig3D(), o = spriteOutline('charmander')!.outline;
    let far = -Infinity;
    rig.x = shippedCamera();
    const probe: RigProbe = { free: (_x, _y, z, _dx, _dy, _dz, len) => { far = Math.max(far, z); return len; }, up: (_x, _y, _z, len) => len, near: (_x, _y, z) => z > wall };
    rig.snapTo(0, 3, 0, 0);
    for (let k = 0, y = 3, v = 0; k < 20; k++) {
      v += 0.5; y -= v / 60; far = -Infinity;
      rig.update(frameOf('charmander', 0, y, k * 0.1, { outline: o, grounded: false, support: 0, probe, fall: { vy: -v, gravity: 30, under: () => 0 } }));
    }
    return far - 1.9; // how far past the body the last frame looked
  };
  const v = 6, ahead = CAMERA.fall.ahead;
  assert.ok(reach(Infinity) > 0.7 * v * ahead, `in the open: ${reach(Infinity)} m`);
  assert.ok(reach(2.4) < 0.5, `at a wall 0.5 m on: ${reach(2.4)} m`);
});

test('another body tagged in moves the lens from where it was, without a hop', () => {
  for (const [from, to] of [['hariyama', 'charmander'], ['charmander', 'hariyama'], ['corviknight', 'tynamo']]) {
    const rig = new Rig3D(), ys: number[] = [];
    rig.x = shippedCamera();
    for (let k = 0; k < 200; k++) { const id = k < 5 ? from : to; rig.update(frameOf(id, 0, 0, 0, { outline: spriteOutline(id)!.outline, support: 0 })); ys.push(rig.eye[1]); }
    const sign = Math.sign(ys.at(-1)! - ys[4]), most = Math.abs(ys.at(-1)! - ys[4]);
    for (let k = 5; k < 200; k++) assert.ok((ys[k] - ys[k - 1]) * sign > -0.02 * most, `${from} to ${to}, frame ${k}: ${ys[k - 1]} to ${ys[k]}`);
    assert.ok(Math.abs(ys[5] - ys[4]) < 0.1 * most, `${from} to ${to}: the first frame moves ${ys[5] - ys[4]} of ${most} m`);
  }
});

test('another body tagged in with a wall behind the camera moves the lens without a hop too', () => {
  // a wall `room` m behind the body: the lens is pulled in, and stands over the highest pose
  for (const room of [1.5, 3]) for (const [from, to] of [['charmander', 'charmeleon'], ['makuhita', 'hariyama'], ['shelgon', 'salamence'], ['hariyama', 'charmander']]) {
    const probe: RigProbe = { free: (_x, _y, z, _dx, _dy, dz, len) => (dz < 0 ? Math.min(len, Math.max(0, (z + room) / -dz)) : len), up: (_x, _y, _z, len) => len, near: (_x, _y, z) => z < -room - 1e-6 };
    const rig = new Rig3D(), ys: number[] = [], most: number[] = [];
    rig.x = shippedCamera();
    rig.snapTo(0, 0, 0, 0);
    for (let k = 0; k < 220; k++) { rig.update(frameOf(k < 60 ? from : to, 0, 0, 0, { outline: spriteOutline(k < 60 ? from : to)!.outline, support: 0, probe })); ys.push(rig.eye[1]); if (k > 60) most.push(Math.abs(ys[k] - ys[k - 1])); }
    const way = Math.abs(ys.at(-1)! - ys[59]);
    assert.ok(Math.abs(ys[60] - ys[59]) < 0.1 * way + 0.02 && Math.max(...most) < 0.2 * way + 0.02, `${from} to ${to}, ${room} m: ${ys[60] - ys[59]} m in the first frame, ${Math.max(...most)} m at most, of ${way} m`);
  }
});

test('a lens pushed in by a wall covers the crosshair no more than the open view does: it stands over the highest pose', () => {
  for (const id of ['hariyama', 'golem', 'salamence', 'corviknight']) {
    const o = spriteOutline(id)!.outline;
    // how far the highest walking pose reaches over the crosshair, with a wall `room` m behind the body
    const top = (room: number) => {
      const rig = new Rig3D(), probe: RigProbe = { free: (_x, _y, z, _dx, _dy, dz, len) => (dz < 0 ? Math.min(len, Math.max(0, (z + room) / -dz)) : len), up: (_x, _y, _z, len) => len, near: (_x, _y, z) => z < -room - 1e-6 };
      rig.x = shippedCamera();
      rig.snapTo(0, 0, 0, 0);
      for (let k = 0; k < 90; k++) rig.update(frameOf(id, 0, 0, 0, { outline: o, support: 0, probe }));
      return subjectBox(rig, [0, 0, 0], { l: 0, r: 0, t: o.body!.peak, b: 0, dy: 0 }, rig.keepOut).top;
    };
    const open = top(100), near = top(1.5);
    assert.ok(near < Math.max(0, open) + 0.5, `${id}: ${near}° over the crosshair beside a wall, ${open}° in the open`);
  }
});

test('smooth falls: switched on in the middle of a fall, the lens never rises', () => {
  for (const id of ['salamence', 'hariyama', 'corviknight', 'charmander']) for (let at = 1; at < 32; at++) {
    const rig = new Rig3D(), o = spriteOutline(id)!.outline;
    let last = Infinity;
    for (let k = 0, y = 3.7, v = 0; k < 60; k++) {
      if (k === 0 || k === at) rig.x = shippedCamera(k ? undefined : NOT_SMOOTH);
      v += 0.5; y = Math.max(0, y - v / 60);
      rig.update(frameOf(id, 0, y, 0, { outline: o, grounded: y === 0, support: 0, fall: { vy: y ? -v : 0, gravity: 30, under: () => 0 } }));
      if (k >= at && y > 0) assert.ok(rig.eye[1] <= last + 0.02, `${id}, switched on frame ${at}, frame ${k}: ${last} to ${rig.eye[1]}`);
      last = rig.eye[1];
    }
  }
});
