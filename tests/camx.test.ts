// Task TW3: the experiment camera (rules/camx.ts, render/rig3d.ts, render/world3d/tactical.ts; docs/CAMERA.md "The
// experiment camera (TW3)"). Experiment probes (docs/PROCESS.md "Tests", D22): the flagged path runs, it is deterministic
// and it is safe (the view stays the player's input, the aim stays truthful, the lens keeps the world's limits, a hidden
// own Pokémon is brought back into view, concealment never shows more). They pin no feel value: every number they set is
// set here, and the starting values live in CAMX alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { CAMX, CAMX_PRESETS, CAMX_ROWS, OBSTRUCTION_CODE, applyCamxPreset, camxPresetFrom, obstructionOf, type CamX } from '../src/rules/camx';
import { BOXES, SCENES, ride, track } from '../scripts/camfall';
import { framedSpecies, playFrames, spriteOutline } from '../scripts/lib/silhouette';
import { TESTING_ROWS } from '../src/rules/picture';
import { ObstructionIndex } from '../src/render/world3d/tactical';
import { REFERENCE_SIZE, RIG_MOVE, Rig3D, type RigProbe, type Rig3DFrame } from '../src/render/rig3d';
import { drawnFeet } from '../src/render/drawnfeet';
import { CHASE_CONFIG } from '../src/render/camera';
import { rigWorldFor } from '../src/render/rigworld';
import { LEAN_FROM, classOutline, fadeFor, seen, seenSize, subjectBox } from '../src/render/framing';
import { drawnRise } from '../src/render/airfeet';
import { aimRayOf } from '../src/render/hostframe';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { FRAMING, lawFor } from '../src/rules/framing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { PROTOTYPE } from '../src/rules/heroes';
import { testMap, type Box } from './fixtures/testmaps';
import { createRun, disposeRun } from '../src/sim/run';
import { compileMove } from '../src/sim/moves';
import { resolveSpatial } from '../src/sim/aim';
import { NO_INPUT, freshAimState, type SimContext } from '../src/sim/types';
import type { WorldModel } from '../src/world/model';
import type { MeshWorld } from '../src/sim/meshworld';

/** a fresh copy of the starting values, the flag on (a test never edits the page's CAMX) */
const camx = (over: (x: CamX) => void = () => {}): CamX => { const x = structuredClone(CAMX) as CamX; x.on = true; over(x); return x; };

/** a frame for a body of `species` on open ground (no world: the ideal arm) */
function frameOf(species: string, x: number, y: number, z: number, extra: Partial<Rig3DFrame> = {}): Rig3DFrame {
  const an = anatomyOf(SPECIES_BY_ID[species], undefined);
  return { dt: 1 / 60, x, y, z, grounded: true, eye: an.eye.up, height: an.height, outline: classOutline(1), law: lawFor(species), lookYaw: 0, lookPitch: 0, probe: null, ...extra };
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

test('the panel: every camera row is a row of TESTING_ROWS under a Camera group, and the flag is off by default', () => {
  assert.equal(CAMX.on, false);
  for (const r of CAMX_ROWS) {
    assert.ok(TESTING_ROWS.includes(r as never), `${r.label} is a testing row`);
    assert.match(r.group, /^Camera/);
  }
  const names = CAMX_ROWS.map((r) => r.label).join('|');
  for (const n of ['Horizontal smoothing on', 'Vertical smoothing on', 'Jumps, falls, landings on', 'Obstacle moves on', 'Follow-through on', 'Turn smoothing on', 'Distance', 'Height', 'Swap shoulder'])
    assert.ok(names.includes(n), n);
});

test('the flagged path runs: a sudden sideways jolt of the body moves today\'s lens all the way in one frame, the experiment\'s far less', () => {
  const jolt = (x: CamX | null) => {
    const rig = new Rig3D();
    if (x) rig.x = x;
    rig.snapTo(0, 0, 0, 0);
    let before: number[] = [];
    for (let t = 0; t < 120; t++) {
      const f = frameOf('charmander', t >= 60 ? 0.3 : 0, 0, 0);
      rig.update(f);
      if (t === 59) before = [...rig.eye];
    }
    // the lens's move on the jolt's frame: re-run to it
    const r2 = new Rig3D(); if (x) r2.x = x; r2.snapTo(0, 0, 0, 0);
    let at60: number[] = [];
    for (let t = 0; t <= 60; t++) { r2.update(frameOf('charmander', t >= 60 ? 0.3 : 0, 0, 0)); if (t === 60) at60 = [...r2.eye]; }
    return { step: Math.hypot(at60[0] - before[0], at60[2] - before[2]), end: [...rig.eye] };
  };
  const off = jolt(null), on = jolt(camx((c) => { c.follow.on = false; }));
  assert.ok(Math.abs(off.step - 0.3) < 1e-6, `today's lens moves with the body (${off.step.toFixed(3)} m)`);
  assert.ok(on.step < 0.15, `the experiment's spring takes the jolt over several frames (${on.step.toFixed(3)} m in the first)`);
  // and settles on the body again
  const settled = jolt(camx((c) => { c.follow.on = false; }));
  assert.deepEqual(settled.end.map((v) => v.toFixed(9)), on.end.map((v) => v.toFixed(9)), 'deterministic');
});

test('the view stays the player\'s input: with the turn dial at 0 the yaw is exactly what the input asked, and with it above 0 the aim reads the view as drawn', () => {
  for (const time of [0, 0.05]) {
    const rig = new Rig3D();
    rig.x = camx((c) => { c.rotation.time = time; });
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
    assert.equal(s.lensPass, 0);
    for (let k = 0; k < 60; k++) rig.update(frameOf('charmander', 0, 0, 0));
    assert.ok(Math.abs(rig.yaw - -0.4) < 1e-3, `it arrives (${rig.yaw.toFixed(4)})`);
  }
});

test('flag off: the sample carries no lens rule and the ray none, so the sim aims as today', () => {
  const rig = new Rig3D();
  rig.snapTo(0, 0, 0, 0);
  rig.update(frameOf('charmander', 0, 0, 0));
  const s = rig.sample(1280, 720);
  assert.equal(s.lensPass, undefined);
  assert.equal('lensPass' in aimRayOf(s), false);
  rig.x = camx();
  rig.update(frameOf('charmander', 0, 0, 0));
  assert.equal(aimRayOf(rig.sample(1280, 720)).lensPass, 0);
});

/** a run of `species` on a test map of `boxes`, the partner at the origin; the rig on its world (the experiment's
 *  probe), framed looking +z (the lens behind it, at −z; the view's right is −x) */
function sceneRig(species: string, boxes: Box[], over: (c: CamX) => void, ticks = 120, move?: (t: number) => [number, number]) {
  const ctx: SimContext = createRun({ seed: 1, species, ruleOverrides: { world: { map: testMap(boxes, 16) } } } as never);
  try {
    ctx.enemies.clear();
    const P = ctx.player, M = ctx.world as unknown as MeshWorld, an = anatomyOf(P.species, ctx.rules);
    const rig = new Rig3D();
    rig.x = camx(over);
    rig.snapTo(0, 0, 0, 0);
    const probe = rigWorldFor(ctx, M.model, null, true);
    const trace: { side: number; hidden: number; sil: number; eye: number[]; arm: number; target: number }[] = [];
    for (let t = 0; t < ticks; t++) {
      const [x, z] = move ? move(t) : [0, 0];
      rig.update({ dt: 1 / 60, x, y: 0, z, grounded: true, eye: an.eye.up, height: an.height, outline: classOutline(bodyOf(P.species, ctx.rules.size).visualM), law: lawFor(P.species.id), lookYaw: 0, lookPitch: 0, probe, radius: partnerFootprint(P.species, ctx.rules) });
      trace.push({ side: rig.side, hidden: rig.ownHidden, sil: rig.silhouette, eye: [...rig.eye], arm: rig.boomUsed / rig.backWant, target: rig.wanted[3] });
      // the world's limits hold every frame: the lens never within its clearance, never behind a solid from the eye
      const e = rig.eye, o = rig.origin;
      assert.ok(!probe.near(e[0], e[1], e[2]) || Math.hypot(e[0] - o[0], e[2] - o[2]) < 0.05, `t ${t}: the lens keeps its clearance`);
      assert.ok(probe.sees(o[0], o[1] - rig.stepOffset, o[2], e[0], e[1], e[2]) && probe.sees(o[0], o[1], o[2], e[0], e[1], e[2]), `t ${t}: the eye sees the lens`);
    }
    return { rig, trace };
  } finally { disposeRun(ctx); }
}

/** a wall between the lens and Hariyama's body, its top just under the eye (2.06 m): the lens at the eye sees over it, and
 *  most of the body behind it is hidden (F318's log). (The kit takes tops of 0.45 m or less, 1.4–1.45, 1.95–2.1 or
 *  3.7 m and over) */
const LOG: Box[] = [{ x0: -3, x1: 3, z0: -4, z1: -3.7, top: 2 }];

test('keep in view (D57 item 2): with a solid between the lens and the body, the camera moves until the body is seen; without the rule it stays hidden', () => {
  const kept = sceneRig('hariyama', LOG, () => {}).trace.at(-1)!;
  const not = sceneRig('hariyama', LOG, (c) => { c.keep.on = false; }).trace.at(-1)!;
  assert.ok(not.hidden > CAMX.keep.threshold, `without the rule the log hides ${(not.hidden * 100).toFixed(0)} % of the body`);
  assert.ok(kept.hidden <= CAMX.keep.threshold, `the camera moved: ${(kept.hidden * 100).toFixed(0)} % hidden`);
  // the silhouette is the fallback: full where the body stays hidden, gone where the camera brought it back
  assert.ok(not.sil > 0.99, `the silhouette shows over the hidden body (${not.sil.toFixed(2)})`);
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

/** a tall wall 5 cm right of the body (the view's right is −x; F316's case), 6 m long */
const RIGHT_WALL: Box[] = [{ x0: -0.55, x1: -0.35, z0: -3, z1: 3, top: 2 }];

test('near a wall on the right (D57 item 3): "move in" keeps the right shoulder; "swap" crosses to the left once, and back once the wall ends', () => {
  const stay = sceneRig('charmander', RIGHT_WALL, (c) => { c.wall.swap = 0; }).trace;
  assert.ok(stay.every((r) => r.side === 1), 'move in: always the right shoulder');
  const swap = sceneRig('charmander', RIGHT_WALL, (c) => { c.wall.swap = 1; }).trace;
  assert.equal(swap.at(-1)!.side, -1, 'swapped to the left');
  // walking out past the wall's end (it ends at z 3): one swap there, one back, no flicker
  const walk = sceneRig('charmander', RIGHT_WALL, (c) => { c.wall.swap = 1; }, 420, (t) => [0, Math.min(6, t * 0.02)]).trace;
  let flips = 0;
  for (let t = 1; t < walk.length; t++) if (Math.sign(walk[t].side) !== Math.sign(walk[t - 1].side) && walk[t].side !== 0) flips++;
  assert.equal(walk.at(-1)!.side, 1, 'back on the right past the wall');
  assert.ok(flips <= 2, `${flips} crossings`);
});

test('the aim follows the lens rule (D61): with the experiment\'s ray a cover prop on the lens\'s side stops the crosshair; with today\'s it is passed', () => {
  // a cover box (a prop the lens passes today: rules/lenspasses.ts) between the ray's origin and the partner's eye plane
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
    const today = aim(), exp = aim(0);
    assert.ok(today.tz > -1.1, `today: the crosshair passes the prop (rests at z ${today.tz.toFixed(2)})`);
    assert.ok(exp.tz <= -1.1 + 1e-3 && exp.tz >= -1.45, `experiment: the crosshair rests on the prop (z ${exp.tz.toFixed(2)})`);
  } finally { disposeRun(ctx); }
});

test('presets (the owner, 2026-12-21): preset 0 is the starting values, a preset changes only its own values over them, and never the flag', () => {
  const x = camx();
  const start = structuredClone(CAMX) as CamX; start.on = true;
  for (let i = 0; i < CAMX_PRESETS.length; i++) {
    applyCamxPreset(i, x);
    assert.equal(x.on, true, `${CAMX_PRESETS[i].name}: the flag stays`);
  }
  applyCamxPreset(0, x);
  assert.deepEqual(x, start, 'preset 0 puts every starting value back');
  // each preset is the starting values with its own values over them, and nothing else (no feel value is named here:
  // they live in CAMX_PRESETS alone, D22)
  const merge = (to: Record<string, unknown>, from: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(from)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) merge(to[k] as Record<string, unknown>, v as Record<string, unknown>);
      else to[k] = v;
    }
  };
  for (let i = 0; i < CAMX_PRESETS.length; i++) {
    const want = structuredClone(start) as unknown as Record<string, unknown>;
    merge(want, structuredClone(CAMX_PRESETS[i].values) as Record<string, unknown>);
    want.on = true;
    applyCamxPreset(i, x);
    assert.deepEqual(x, want, `${CAMX_PRESETS[i].name}: the starting values with its own over them`);
  }
  // the page's values are untouched by a preset applied to a copy, and the panel has the row
  assert.equal(CAMX.distance, start.distance);
  assert.ok(CAMX_ROWS.some((r) => r.label === 'Preset' && r.max === CAMX_PRESETS.length - 1 && r.refresh));
});

test('Balanced at eye height frames the measured roster at its own eye height on open ground', () => {
  const preset = camxPresetFrom(new URLSearchParams('campreset=5'));
  assert.equal(preset, 5);
  const x = camx((c) => applyCamxPreset(preset, c));
  for (const id of framedSpecies()) {
    const outline = spriteOutline(id)!.outline;
    const f = frameOf(id, 0, 0, 0, { outline });
    const rig = new Rig3D();
    rig.x = x;
    rig.update(f);
    for (const angle of [rig.viewPitch, 0]) {
      rig.look(0, angle - rig.viewPitch);
      assert.ok(Math.abs(rig.eye[1] - f.eye) < 1e-9, id);
      assert.ok(rig.backWant <= FRAMING.law.max, id);
      const card = { l: outline.left, r: outline.right, t: outline.top, b: outline.drop ?? 0 };
      const box = subjectBox(rig, [0, 0, 0], card, CHASE_CONFIG.reticle);
      const halfY = rig.fov / 2, halfX = Math.atan(Math.tan(halfY) * 16 / 10);
      assert.ok(Math.max(box.top, -box.bottom) <= halfY * 180 / Math.PI, `${id} vertical crop`);
      assert.ok(Math.max(box.right, -box.left) <= halfX * 180 / Math.PI, `${id} horizontal crop`);
      assert.equal(fadeFor(box.depth), 0, `${id} crowds the crosshair`);
    }
  }
});

test('centred preset keeps the roster on axis and the idle/walk outline below the crosshair', () => {
  const preset = camxPresetFrom(new URLSearchParams('campreset=6'));
  assert.equal(preset, 6);
  const x = camx((c) => applyCamxPreset(preset, c));
  for (const id of framedSpecies()) {
    const rig = new Rig3D(), o = spriteOutline(id)!.outline;
    rig.x = x;
    rig.update(frameOf(id, 0, 0, 0, { outline: o }));
    assert.ok(rig.backWant <= FRAMING.law.max, id);
    const start = rig.viewPitch;
    for (const angle of [start, 0, 20 * Math.PI / 180]) {
      rig.look(0.75, angle - rig.viewPitch);
      assert.equal(rig.shoulderUsed, 0, id);
      assert.ok(Math.abs(seen(rig, 0, 0, 0)[0]) < 1e-9, id);
      const box = subjectBox(rig, [0, 0, 0], { l: o.left, r: o.right, t: o.top, b: o.drop ?? 0 }, CHASE_CONFIG.reticle);
      assert.equal(fadeFor(box.depth), 0, `${id} crowds the crosshair`);
      if (PROTOTYPE.includes(id)) {
        if (angle === start) {
          const span = (Math.tan(box.top * Math.PI / 180) - Math.tan(box.bottom * Math.PI / 180)) / (2 * Math.tan(rig.fov / 2));
          assert.ok(span >= 0.32 && span <= 0.38, `${id} starting outline height ${span}`);
          assert.ok(Math.abs(box.top + 4) < 0.01, `${id} starting gap ${-box.top}°`);
        }
        assert.ok(-box.bottom < rig.fov * 90 / Math.PI, `${id} feet off screen`);
        const halfX = Math.atan(Math.tan(rig.fov / 2) * 4 / 3);
        assert.ok(Math.max(box.right, -box.left) <= halfX * 180 / Math.PI, `${id} clipped at 4:3`);
      }
    }
  }
});

test('the vertical gap moves the eye that many degrees down the picture at the same distance; centred ignores it', () => {
  const at = (id: string, lower: number, pitch: number, over: (c: CamX) => void = () => {}, height = 0) => {
    const r = new Rig3D(), f = frameOf(id, 1, 0, 2, { outline: spriteOutline(id)!.outline });
    r.x = camx((c) => { c.frame.side = 0; c.frame.shoulderMax = 0; c.height = height; c.frame.lower = lower; over(c); });
    r.update(f); r.look(0.6, pitch);
    return { r, eye: seen(r, r.origin[0], r.origin[1], r.origin[2])[1], far: Math.hypot(...r.eye.map((v, i) => v - r.origin[i])) };
  };
  for (const id of ['tynamo', 'charmander', 'hariyama']) for (const pitch of [-0.4, 0, 0.5]) {
    for (const height of [0, 1.2, -0.1]) for (const lower of [0.5, 8, 20]) {
      const base = at(id, 0, pitch, undefined, height), got = at(id, lower, pitch, undefined, height);
      assert.ok(Math.abs(base.eye - got.eye - lower) < 1e-6, `${id} at ${pitch}, height ${height}: ${base.eye - got.eye}° for ${lower}°`);
      assert.ok(Math.abs(got.far - base.far) < 1e-9, `${id}: the same distance`);
      assert.equal(got.r.viewPitch, base.r.viewPitch, 'the aim is not moved');
    }
    const centred = (c: CamX) => { c.frame.centred = true; c.frame.side = 4; };
    assert.deepEqual(at(id, 20, pitch, centred).r.eye, at(id, 0, pitch, centred).r.eye, 'centred has its own gap');
  }
  // the swing stops 85° above the eye, short of overhead (from an arm at about 62°)
  const up = at('charmander', 30, 1), arm = (r: Rig3D) => Math.atan2(r.eye[1] - r.origin[1], Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2])) * 180 / Math.PI;
  assert.ok(arm(at('charmander', 0, 1).r) > 55 && arm(at('charmander', 0, 1).r) < 85);
  assert.ok(Math.abs(arm(up.r) - 85) < 1e-6, `${arm(up.r)}`);
  // straight down: it stays finite
  assert.ok(at('charmander', 30, 2).r.eye.every(Number.isFinite));
});

test('switching between shoulder and centred presets restores the view without restarting', () => {
  const rig = new Rig3D(), f = frameOf('charmander', 1, 0, 2, { outline: spriteOutline('charmander')!.outline });
  rig.x = camx((c) => applyCamxPreset(5, c));
  rig.update(f);
  const before = rig.sample(1280, 720);
  assert.ok(rig.shoulderUsed > 0);
  applyCamxPreset(6, rig.x);
  rig.update(f);
  assert.equal(rig.shoulderUsed, 0);
  assert.equal(rig.fov, before.fov);
  assert.ok(rig.eye[1] > f.eye);
  applyCamxPreset(5, rig.x);
  rig.update(f);
  assert.deepEqual(rig.sample(1280, 720), before);
});

test('the rigid rows (owner, 2026-12-21): the field of view row, the size law, the pull-in at once, the look ahead off', () => {
  // the field of view: the row's value in degrees (0 keeps the game's)
  const r0 = new Rig3D(); r0.x = camx((c) => { c.fov = 70; }); r0.snapTo(0, 0, 0, 0); r0.update(frameOf('charmander', 0, 0, 0));
  assert.ok(Math.abs(r0.fov * 180 / Math.PI - 70) < 1e-9, `fov ${r0.fov * 180 / Math.PI}`);
  const r1 = new Rig3D(); r1.x = camx(); r1.snapTo(0, 0, 0, 0); r1.update(frameOf('charmander', 0, 0, 0));
  assert.ok(Math.abs(r1.fov * 180 / Math.PI - CHASE_CONFIG.fov) < 1e-9, 'row at 0: the game\'s');
  // the size law: under exponent 1 the follow distance grows less than in proportion to the height (bodies of one outline,
  // so the drawn width holds none of them back)
  const back = (exponent: number, height: number) => {
    const r = new Rig3D(); r.x = camx((c) => { c.size.exponent = exponent; c.distance = 0.5; });
    r.snapTo(0, 0, 0, 0); r.update({ ...frameOf('charmander', 0, 0, 0), height, eye: height * 0.8, outline: classOutline(0.3) });
    return r.backWant;
  };
  const p1 = back(1, 2.4) / back(1, 1.2), p7 = back(0.7, 2.4) / back(0.7, 1.2);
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

test('the flagged paths of the rigid rows: the lift grows with size when asked; the picture rides its feet on steps with the vertical dial at 0 s', () => {
  // the lens's height over the eye for two bodies, the height row the same
  const lift = (grow: boolean, height: number) => {
    const r = new Rig3D(); r.x = camx((c) => { c.height = 0.5; c.size.exponent = 0.7; c.size.height = grow; c.distance = 0.5; });
    const f = { ...frameOf('charmander', 0, 0, 0), height, eye: height * 0.8, outline: classOutline(0.3) };
    r.snapTo(0, 0, 0, 0); for (let k = 0; k < 30; k++) r.update(f);
    return r.eye[1] - r.origin[1];
  };
  const ref = CAMX.size.reference;
  assert.ok(Math.abs(lift(false, ref * 2) - lift(false, ref)) < 1e-6, 'off: the same metres over every eye');
  const k = lift(true, ref * 2) / lift(true, ref), want = Math.pow(2, 0.7);
  assert.ok(Math.abs(k - want) < 1e-6, `on: the lift scales as (height / reference)^exponent (${k} against ${want})`);
  // a 0.15 m step under the feet: the picture's step offset with the vertical dial at 0 s and with it off
  const step = (x: CamX) => {
    const r = new Rig3D(); r.x = x; r.snapTo(0, 0, 0, 0);
    r.update(frameOf('charmander', 0, 0, 0)); r.update(frameOf('charmander', 0, 0.15, 0.1));
    return r.spriteStep;
  };
  assert.equal(step(camx((c) => { c.vertical.on = true; c.vertical.time = 0; })), 0, 'the dial at 0 s: no step offset');
  assert.notEqual(step(camx((c) => { c.vertical.on = false; })), 0, 'the dial off: today\'s step offset');
});

test('every other camera number is a row the experiment reads (owner, 2026-12-21): the gap to the crosshair, the far limit, the look angles, the space from walls, the close-up fade', () => {
  const at = (over: (c: CamX) => void, pitch = 0) => {
    const r = new Rig3D(); r.x = camx(over); r.snapTo(0, 0, 0, 0);
    const f = { ...frameOf('charmander', 0, 0, 0), outline: classOutline(0.3) };
    r.update(f); r.look(0, pitch); r.update(f);
    return r;
  };
  const base = at(() => {});
  assert.ok(at((c) => { c.frame.side = base.x.frame.side * 2; }).shoulderWant > base.shoulderWant, 'a wider gap: the camera further to the side');
  assert.ok(at((c) => { c.frame.k = base.x.frame.k * 2; c.frame.min = 0.5; }).backWant > base.backWant, 'a longer far limit: farther back');
  { // a tall body with the longest far limit: still never past the 9 m the maps are sized for
    const r = new Rig3D(); r.x = camx((c) => { c.frame.k = 8; c.frame.min = 5; c.distance = 1; }); r.snapTo(0, 0, 0, 0);
    r.update({ ...frameOf('charmander', 0, 0, 0), height: 3, eye: 2.4, outline: classOutline(0.3) });
    assert.ok(r.backWant > 8.9 && r.backWant <= FRAMING.law.max + 1e-9, `held at the 9 m top (${r.backWant})`);
  }
  assert.ok(Math.abs(at((c) => { c.look.neutral = 20; }).viewPitch * 180 / Math.PI - 20) < 1e-9, 'the resting look angle');
  const down = at((c) => { c.look.down = 30; }, Math.PI); // a long look down
  assert.ok(Math.abs(down.viewPitch * 180 / Math.PI - 30) < 1e-9, `held at the look-down limit (${down.viewPitch * 180 / Math.PI})`);
  assert.ok(at((c) => { c.clearance = 0.2; }).near <= 0.2 + 1e-12, 'the space from walls is the lens\'s near limit');
  // the close-up fade: today's numbers at the starting values; a later start fades at a gap today's leaves clear
  const today = new Rig3D(), mine = at(() => {}), later = at((c) => { c.fade.from = 2; });
  for (const g of [0.2, 0.5, 0.8, 1.2]) assert.ok(Math.abs(mine.ownFade(g) - today.ownFade(g)) < 1e-12, `the starting values are today's at ${g} m`);
  assert.ok(today.ownFade(1.2) === 0 && later.ownFade(1.2) > 0, 'a later start fades sooner');
});

test('every testing row carries its explanation: the panel draws `help` under each row (owner, 2026-12-21: "add some comments so when i tweak something I can read what it changes")', () => {
  for (const r of TESTING_ROWS) assert.ok(typeof r.help === 'string' && r.help.trim().length >= 20, `${r.group}: ${r.label} has a plain explanation`);
});

/** the centred preset with changes, at rest on open ground at its starting angle: the rig and the idle/walk outline's box */
function centredRest(id: string, change: (c: CamX) => void) {
  const rig = new Rig3D(), o = spriteOutline(id)!.outline;
  rig.x = camx((c) => { applyCamxPreset(6, c); change(c); });
  rig.update(frameOf(id, 0, 0, 0, { outline: o }));
  return { rig, o, box: subjectBox(rig, [0, 0, 0], { l: o.left, r: o.right, t: o.top, b: o.drop ?? 0 }, rig.keepOut) };
}

test('centred: the side offset moves the Pokémon left (or right) by about its degrees, the same for every size', () => {
  for (const id of ['tynamo', 'charmander', 'hariyama']) for (const deg of [-10, -4, 0, 4, 10]) {
    const { rig } = centredRest(id, (c) => { c.frame.across = deg; });
    const x = seen(rig, 0, rig.eyeH, 0)[0];
    assert.ok(Math.abs(x + deg) < 0.12 * Math.abs(deg) + 1e-6, `${id} at ${deg}: ${x}`);
  }
});

test('centred: the standing pose row puts each standing head on the gap', () => {
  for (const id of PROTOTYPE) {
    const { rig, o } = centredRest(id, (c) => { c.frame.standing = true; });
    assert.ok(o.stand && o.stand > 0 && o.stand <= o.top + 1e-9, id);
    const top = subjectBox(rig, [0, 0, 0], { l: 0, r: 0, t: o.stand, b: 0 }, rig.keepOut).top;
    assert.ok(Math.abs(top + rig.x.frame.side) < 0.01, `${id}: ${top}`);
    assert.equal(rig.backWant, centredRest(id, () => {}).rig.backWant, `${id}: the head line only, never the distance`);
  }
});

test('centred: a size exponent under 1 draws big Pokémon bigger and small ones smaller, and 1 changes nothing', () => {
  const back = (id: string, exponent: number) => centredRest(id, (c) => { c.size.exponent = exponent; c.distance = 0.3; c.frame.wide = 0; }).rig;
  for (const id of ['tynamo', 'charmander', 'hariyama']) {
    const { o } = centredRest(id, () => {}), even = back(id, 1), soft = back(id, 0.7), height = frameOf(id, 0, 0, 0).height;
    assert.ok(Math.abs(even.backWant - even.x.frame.tall * (o.top + (o.drop ?? 0))) < 1e-9, id);
    assert.equal(soft.distanceBy, 'Room when centred', id);
    assert.equal(Math.sign(soft.backWant - even.backWant), Math.sign(soft.x.size.reference - height), id);
  }
});

test('the see-through rows set where the Pokémon fades near the crosshair, and only with the experiment camera on', () => {
  // the head 1° under the crosshair: see-through at the normal camera's 3°, solid at 1°
  const fade = (below: number) => { const { rig, box } = centredRest('charmander', (c) => { c.frame.side = 1; c.fade.below = below; c.fade.strength = 0.5; }); return [fadeFor(box.depth), rig.keepOut.strength]; };
  assert.ok(fade(3)[0] > 0);
  assert.deepEqual(fade(1), [0, 0.5]);
  // the same rule in shoulder view; the limit to the side stays the game's
  const shoulder = new Rig3D();
  shoulder.x = camx((c) => { applyCamxPreset(5, c); c.fade.below = 1; c.fade.strength = 0.5; });
  assert.deepEqual(shoulder.keepOut, { side: CHASE_CONFIG.reticle.side, below: 1, strength: 0.5 });
  const rig = new Rig3D();
  rig.x = camx((c) => { c.on = false; c.fade.below = 0; c.fade.strength = 0; });
  assert.deepEqual(rig.keepOut, { side: CHASE_CONFIG.reticle.side, below: CHASE_CONFIG.reticle.below, strength: 1 });
});

/** the fitted preset at rest on open ground, and its idle and walk frames seen from behind through a card `lift` m up */
function fitted(id: string, frame: Partial<Rig3DFrame> = {}, lift = 0) {
  const rig = new Rig3D(), so = spriteOutline(id)!, o = so.outline;
  rig.x = camx((c) => applyCamxPreset(7, c));
  rig.update(frameOf(id, 0, 0, 0, { outline: o, ...frame }));
  const box = (b: { l: number; r: number; t: number; b: number }) => subjectBox(rig, [0, 0, 0], { ...b, dy: lift }, rig.keepOut);
  const rear = playFrames(so).filter((f) => (f.clip === 'idle' || f.clip === 'walk') && f.row >= 3 && f.row <= 5);
  return { rig, o, head: -box({ l: 0, r: 0, t: o.stand!, b: 0 }).top, peak: Math.min(...rear.map((f) => -box({ ...f.card, t: f.card.t + (f.card.dy ?? 0) }).top)) };
}

test('fit: every measured Pokémon stands its head on the gap, or lower where a walking pose would reach the crosshair', () => {
  const ref = fitted('charmander'), size = (r: ReturnType<typeof fitted>) => seenSize(r.o.body!, r.rig.x.frame.shape), look = (r: ReturnType<typeof fitted>) => size(r) / r.rig.backWant;
  for (const id of framedSpecies()) {
    const f = fitted(id), F = f.rig.x.frame, near = Math.max(1, size(f) / REFERENCE_SIZE) ** -F.grow, side = F.side * near;
    assert.ok(f.head > side - 0.02, `${id}: head ${f.head}°`);
    assert.ok(f.peak > F.peak - 0.1, `${id}: highest pose ${f.peak}°`);
    assert.ok(Math.abs(f.head - side) < 0.02 || Math.abs(f.peak - F.peak) < 0.1, `${id}: lower than it must be (${f.head}°, ${f.peak}°)`);
    // up to the reference body's size the same size on screen, above it bigger by `grow`; the maps' 9 m holds giants closer
    if (f.rig.distanceBy === 'Room when centred') assert.ok(Math.abs((look(f) * near) / look(ref) - 1) < 1e-4, `${id}: ${look(f)}`);
    else assert.ok(f.rig.backWant === FRAMING.law.max && look(f) * near >= look(ref), `${id}: ${f.rig.distanceBy}`);
  }
});

test('fit: in the air the lens rises with the card, so no pose comes nearer the crosshair than on the ground', () => {
  for (const id of framedSpecies()) {
    const ground = fitted(id, { support: 0 });
    assert.equal(ground.rig.eye[1], fitted(id).rig.eye[1], `${id}: nothing changes on the ground`);
    // the card's lift as the renderer draws it: the pose's reach under the feet, seen from the raised lens
    const drop = spriteOutline(id)!.outline.body!.drop, up = { support: -5, grounded: false };
    const eye = fitted(id, up).rig.eye, air = fitted(id, up, drop * drawnRise(-eye[0], -eye[1], -eye[2], LEAN_FROM));
    assert.ok(air.peak > air.rig.x.frame.peak - 0.1, `${id}: ${air.peak}° in the air`);
  }
});

test('fit: walking up a step moves the lens as without the rise, and walking off one never lifts it', () => {
  for (const id of ['tynamo', 'charmander', 'dugtrio', 'salamence', 'hariyama']) {
    const o = spriteOutline(id)!.outline, ride = (support: boolean) => {
      const rig = new Rig3D(), ys: number[] = [];
      rig.x = camx((c) => applyCamxPreset(7, c));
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

test('fit: every body starts to go see-through at the same share of its camera distance', () => {
  const ref = fitted('charmander').rig, at = (id: string, share: number) => { const { rig } = fitted(id); return rig.ownFade(share * rig.backWant); };
  for (const part of [0.3, 0.6, 0.95]) {
    const share = (part * ref.x.fade.from) / ref.backWant, want = at('charmander', share);
    assert.ok(want > 0);
    for (const id of ['tynamo', 'dugtrio', 'tauros']) assert.ok(Math.abs(at(id, share) - want) < 0.02, `${id} at ${share}`);
  }
});

/** a body of `id` walks at 6 m/s off a top `h` m high and stands on the floor 0.4 s later than it lands, seen by the
 *  preset at `dt`: per frame the time, the feet and the lens's height. No world: nothing pulls the lens in */
function walkOff(id: string, preset: number, h: number, dt: number, over: (c: CamX) => void = () => {}) {
  const rig = new Rig3D(), o = spriteOutline(id)!.outline, G = 30, T = Math.sqrt((2 * h) / G), out: { t: number; y: number; eye: number }[] = [];
  rig.x = camx((c) => { applyCamxPreset(preset, c); over(c); });
  for (let t = -0.4; t < T + 0.6; t += dt) {
    const air = t > 0 && t < T, y = t <= 0 ? h : air ? h - (G * t * t) / 2 : 0, support = t <= 0 ? h : 0;
    rig.update({ ...frameOf(id, 0, y, 6 * t, { outline: o, grounded: !air, support, fall: { vy: air ? -G * t : 0, gravity: G, under: () => 0 } }), dt });
    out.push({ t: t - T, y, eye: rig.eye[1] });
  }
  return { out, rig };
}
const FALLERS = ['tynamo', 'azurill', 'charmander', 'diglett', 'dugtrio', 'hariyama', 'salamence', 'corviknight'];

test('smooth falls: with the switch off the fall told to the rig changes nothing, and the view is the player\'s in every frame', () => {
  for (const id of ['charmander', 'dugtrio']) {
    const told = walkOff(id, 7, 1.45, 1 / 60).out, off = walkOff(id, 8, 1.45, 1 / 60, (c) => { c.fall.on = false; }).out;
    assert.deepEqual(off, told, `${id}: preset 8 with the switch off is preset 7`);
  }
  const rig = new Rig3D(), o = spriteOutline('charmander')!.outline;
  rig.x = camx((c) => applyCamxPreset(8, c));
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
    const { out } = walkOff(id, 8, h, dt), rest = out.at(-1)!.eye;
    for (let i = 1; i < out.length; i++) {
      assert.ok(out[i].eye <= out[i - 1].eye + 1e-6, `${id}, ${h} m, frame ${i}: ${out[i - 1].eye} to ${out[i].eye}`);
      assert.ok(out[i].eye >= rest - 1e-6, `${id}, ${h} m, frame ${i}: ${rest - out[i].eye} m under its place`);
    }
  }
});

test('smooth falls: the landing is softer than without, and the same path at 30, 60 and 120 frames a second', () => {
  const hardest = (o: { eye: number }[], dt: number) => Math.max(...o.slice(2).map((f, i) => Math.abs(f.eye - 2 * o[i + 1].eye + o[i].eye) / dt ** 2));
  for (const id of FALLERS) {
    const dt = 1 / 120, on = walkOff(id, 8, 1.45, dt).out;
    assert.ok(hardest(on, dt) < hardest(walkOff(id, 7, 1.45, dt).out, dt) / 2, `${id}: the hardest stop is under half`);
    const at = (o: typeof on, t: number) => { const i = o.findIndex((f) => f.t >= t), a = o[i - 1], b = o[i], k = (t - a.t) / (b.t - a.t); return a.eye + (b.eye - a.eye) * k; };
    for (const slow of [1 / 60, 1 / 30]) {
      const o = walkOff(id, 8, 1.45, slow).out;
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
      const ride = (preset: number) => {
        const rig = new Rig3D(), probe = rigWorldFor(ctx, M.model, null, true);
        rig.x = camx((c) => applyCamxPreset(preset, c));
        rig.snapTo(0, 3.7, -2, 0);
        let y = 3.7, v = 0, cut = 0, over = -Infinity, up = 0, boom = NaN, last = NaN;
        for (let k = 0; k < 110; k++) {
          const z = -2 + k * 0.1, s = M.supportAt(0, y, z);
          if (y > s + 1e-6 || v) { v += 0.5; y -= v / 60; if (y <= s) { y = s; v = 0; } }
          rig.update({ dt: 1 / 60, x: 0, y, z, grounded: !v, eye: an.eye.up, height: an.height, outline: o, law: lawFor(id), lookYaw: 0, lookPitch: 0, probe, radius: partnerFootprint(P.species, ctx.rules), support: s, fall: { vy: -v, gravity: 30, under: (a, b, c) => M.supportAt(a, b, c) } });
          assert.ok(!probe.near(rig.eye[0], rig.eye[1], rig.eye[2]), `${id}, preset ${preset}, frame ${k}: the lens is clear of every solid`);
          if (boom === boom) cut = Math.max(cut, boom - rig.boomUsed);
          boom = rig.boomUsed;
          if (last === last) up = Math.max(up, rig.eye[1] - last);
          last = rig.eye[1];
          over = Math.max(over, subjectBox(rig, [0, y, z], { l: 0, r: 0, t: o.stand!, b: 0, dy: 0 }, rig.keepOut).top);
        }
        return { cut, over, up };
      };
      const was = ride(7), now = ride(8);
      assert.ok(now.over < 0, `${id}: the standing head reaches ${now.over}° over the crosshair`);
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
        for (const preset of [8, 9]) for (let late = 0; late < 5; late++) {
          const F = ride(ctx, T, camx((c) => applyCamxPreset(preset, c)), s, 60, 0, late / 5), full = Math.max(...F.map((f) => f.boom));
          F.forEach((f, i) => {
            assert.equal(f.near, 0, `${id}, ${s.name}, preset ${preset}: the lens is clear of every solid`);
            if (i) assert.ok(Math.abs(f.boom - F[i - 1].boom) < full / 4, `${id}, ${s.name}, preset ${preset}, ${late / 5} of a tick late, ${f.t.toFixed(3)} s: the arm goes from ${F[i - 1].boom} to ${f.boom} m in a frame`);
          });
        }
      }
    } finally { disposeRun(ctx); }
  }
});

test('smooth falls: a wall\'s top ahead of the fall is no ground to land on: the lens never rises toward it', () => {
  for (const id of FALLERS) for (const top of [1.2, 2.5]) {
    const rig = new Rig3D(), o = spriteOutline(id)!.outline;
    rig.x = camx((c) => applyCamxPreset(8, c));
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
      rig.x = camx((c) => applyCamxPreset(8, c));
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
      rig.x = camx((c) => applyCamxPreset(8, c));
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
    rig.x = camx((c) => applyCamxPreset(8, c));
    const probe: RigProbe = { free: (_x, _y, z, _dx, _dy, _dz, len) => { far = Math.max(far, z); return len; }, up: (_x, _y, _z, len) => len, near: (_x, _y, z) => z > wall };
    rig.snapTo(0, 3, 0, 0);
    for (let k = 0, y = 3, v = 0; k < 20; k++) {
      v += 0.5; y -= v / 60; far = -Infinity;
      rig.update(frameOf('charmander', 0, y, k * 0.1, { outline: o, grounded: false, support: 0, probe, fall: { vy: -v, gravity: 30, under: () => 0 } }));
    }
    return far - 1.9; // how far past the body the last frame looked
  };
  const v = 6, ahead = CAMX_PRESETS[8].values.fall!.ahead ?? CAMX.fall.ahead;
  assert.ok(reach(Infinity) > 0.7 * v * ahead, `in the open: ${reach(Infinity)} m`);
  assert.ok(reach(2.4) < 0.5, `at a wall 0.5 m on: ${reach(2.4)} m`);
});

test('fit: another body tagged in moves the lens from where it was, without a hop', () => {
  for (const preset of [7, 8, 9]) for (const [from, to] of [['hariyama', 'charmander'], ['charmander', 'hariyama'], ['corviknight', 'tynamo']]) {
    const rig = new Rig3D(), ys: number[] = [];
    rig.x = camx((c) => applyCamxPreset(preset, c));
    for (let k = 0; k < 200; k++) { const id = k < 5 ? from : to; rig.update(frameOf(id, 0, 0, 0, { outline: spriteOutline(id)!.outline, support: 0 })); ys.push(rig.eye[1]); }
    const sign = Math.sign(ys.at(-1)! - ys[4]), most = Math.abs(ys.at(-1)! - ys[4]);
    for (let k = 5; k < 200; k++) assert.ok((ys[k] - ys[k - 1]) * sign > -0.02 * most, `preset ${preset}, ${from} to ${to}, frame ${k}: ${ys[k - 1]} to ${ys[k]}`);
    assert.ok(Math.abs(ys[5] - ys[4]) < 0.1 * most, `${from} to ${to}: the first frame moves ${ys[5] - ys[4]} of ${most} m`);
  }
});

test('fit: another body tagged in with a wall behind the camera moves the lens without a hop too', () => {
  // a wall `room` m behind the body: the lens is pulled in, and stands over the highest pose
  for (const room of [1.5, 3]) for (const preset of [8, 9]) for (const [from, to] of [['charmander', 'charmeleon'], ['makuhita', 'hariyama'], ['shelgon', 'salamence'], ['hariyama', 'charmander']]) {
    const probe: RigProbe = { free: (_x, _y, z, _dx, _dy, dz, len) => (dz < 0 ? Math.min(len, Math.max(0, (z + room) / -dz)) : len), up: (_x, _y, _z, len) => len, near: (_x, _y, z) => z < -room - 1e-6 };
    const rig = new Rig3D(), ys: number[] = [], most: number[] = [];
    rig.x = camx((c) => applyCamxPreset(preset, c));
    rig.snapTo(0, 0, 0, 0);
    for (let k = 0; k < 220; k++) { rig.update(frameOf(k < 60 ? from : to, 0, 0, 0, { outline: spriteOutline(k < 60 ? from : to)!.outline, support: 0, probe })); ys.push(rig.eye[1]); if (k > 60) most.push(Math.abs(ys[k] - ys[k - 1])); }
    const way = Math.abs(ys.at(-1)! - ys[59]);
    assert.ok(Math.abs(ys[60] - ys[59]) < 0.1 * way + 0.02 && Math.max(...most) < 0.2 * way + 0.02, `preset ${preset}, ${from} to ${to}, ${room} m: ${ys[60] - ys[59]} m in the first frame, ${Math.max(...most)} m at most, of ${way} m`);
  }
});

test('fit: a lens pushed in by a wall covers the crosshair no more than the open view does: it stands over the highest pose', () => {
  for (const id of ['hariyama', 'golem', 'salamence', 'corviknight']) for (const preset of [8, 9]) {
    const o = spriteOutline(id)!.outline;
    // how far the highest walking pose reaches over the crosshair, with a wall `room` m behind the body
    const top = (room: number) => {
      const rig = new Rig3D(), probe: RigProbe = { free: (_x, _y, z, _dx, _dy, dz, len) => (dz < 0 ? Math.min(len, Math.max(0, (z + room) / -dz)) : len), up: (_x, _y, _z, len) => len, near: (_x, _y, z) => z < -room - 1e-6 };
      rig.x = camx((c) => applyCamxPreset(preset, c));
      rig.snapTo(0, 0, 0, 0);
      for (let k = 0; k < 90; k++) rig.update(frameOf(id, 0, 0, 0, { outline: o, support: 0, probe }));
      return subjectBox(rig, [0, 0, 0], { l: 0, r: 0, t: o.body!.peak, b: 0, dy: 0 }, rig.keepOut).top;
    };
    const open = top(100), near = top(1.5);
    assert.ok(near < Math.max(0, open) + 0.5, `${id}, preset ${preset}: ${near}° over the crosshair beside a wall, ${open}° in the open`);
  }
});

test('smooth falls: switched on in the middle of a fall, the lens never rises', () => {
  for (const id of ['salamence', 'hariyama', 'corviknight', 'charmander']) for (let at = 1; at < 32; at++) {
    const rig = new Rig3D(), o = spriteOutline(id)!.outline;
    let last = Infinity;
    for (let k = 0, y = 3.7, v = 0; k < 60; k++) {
      if (k === 0 || k === at) rig.x = camx((c) => applyCamxPreset(k ? 8 : 7, c));
      v += 0.5; y = Math.max(0, y - v / 60);
      rig.update(frameOf(id, 0, y, 0, { outline: o, grounded: y === 0, support: 0, fall: { vy: y ? -v : 0, gravity: 30, under: () => 0 } }));
      if (k >= at && y > 0) assert.ok(rig.eye[1] <= last + 0.02, `${id}, switched on frame ${at}, frame ${k}: ${last} to ${rig.eye[1]}`);
      last = rig.eye[1];
    }
  }
});
