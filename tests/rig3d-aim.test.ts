// The game's camera against truthful aim (docs/tasks/camera-review.md, the technical gate "the shot preview predicts
// where the attack lands"; owner, 2026-11-28: "verify that attacks still line up with the reticle at close range").
// The player's own view is turned until the crosshair is on a small target, near and far, ahead and to the side; the
// sim then gets that view's crosshair ray, as the game does, and the primary shot must land on the target, in both
// launch modes (the muzzle; the eye under rules.aim.viewSight).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf, partnerFootprint, partnerRadius } from '../src/rules/sizing';
import { FRAMING, lawFor } from '../src/rules/framing';
import { testMap } from './fixtures/testmaps';
import { createRun, disposeRun, step } from '../src/sim/run';
import { spawnEnemy } from '../src/sim/enemies';
import { compileMove } from '../src/sim/moves';
import { SK } from '../src/sim/spatial';
import { resolveSpatial } from '../src/sim/aim';
import { BTN, NO_INPUT, freshAimState, type InputFrame, type SimContext } from '../src/sim/types';
import { aimRayOf } from '../src/render/hostframe';
import { classOutline } from '../src/render/framing';
import { Rig3D, type RigProbe } from '../src/render/rig3d';
import { CAMX, CAMX_PRESETS, applyCamxPreset } from '../src/rules/camx';

const D2R = Math.PI / 180;

/** flat ground for the lens: it keeps its clearance over y = 0 (the game's probe does the same on the range's field) */
const GROUND: RigProbe = {
  free(_ox, oy, _oz, _dx, dy, _dz, len) { return dy < -1e-9 ? Math.max(0, Math.min(len, (FRAMING.lensClear - oy) / dy)) : len; },
  up(_x, _y, _z, len) { return len; },
  near(_x, y) { return y < FRAMING.lensClear - 1e-9; },
};

/** a run on a flat test map (X1b-1: tests/fixtures/testmaps.ts, in place of a private flat tile plain), the partner near
 *  its centre facing +z with an Ember (a bolt) as its primary; the muzzle or the eye (viewSight), the crosshair's line off
 *  (the rules these scenes were written for: since X1b-1 the player's shots take the line by default, D51) */
function scene(species: string, viewSight: boolean): SimContext {
  const ctx = createRun({ seed: 1, species, ruleOverrides: { aim: { viewSight, crosshairLine: false }, world: { map: testMap([], 16) } } } as never);
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear(); ctx.zones.clear();
  const p = ctx.player;
  p.x = p.px = 0.5; p.z = p.pz = 0.5; p.y = p.py = 0; p.facing = 0;
  p.moves.length = 0;
  p.moves.push({ key: 'ember', level: 1, cd: 0, spec: compileMove(ctx.rules, 'ember') });
  return ctx;
}

/** a small target standing still at (x, z) */
function target(ctx: SimContext, x: number, z: number): number {
  const E = ctx.enemies, e = spawnEnemy(ctx, 'rattata', x, z);
  E.x[e] = E.px[e] = x; E.z[e] = E.pz[e] = z; E.y[e] = E.py[e] = 0; E.hover[e] = 0;
  E.spawnT[e] = 1; E.hp[e] = E.maxHp[e] = 1e6; E.speed[e] = 0; E.dmg[e] = 0;
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  return e;
}

/** The view whose crosshair is on T, as a player turns to it. In plan the crosshair's line passes the partner at the
 *  side offset in use (the lens is behind the hand along the view), so the yaw is the target's bearing + asin(offset /
 *  distance); the pitch is bisected against the lens it gives (the lens moves with the pitch). null where the line
 *  cannot reach T: a target nearer than the side offset is never under the crosshair (ROADMAP F132) */
function aimAt(rig: Rig3D, ctx: SimContext, T: readonly number[]) {
  const P = ctx.player, an = anatomyOf(P.species, ctx.rules), o = classOutline(bodyOf(P.species, ctx.rules.size).visualM);
  const f = { dt: 1, x: P.x, y: P.y, z: P.z, grounded: true, eye: an.eye.up, height: an.height, outline: o, law: lawFor(P.species.id), lookYaw: 0, lookPitch: 0, probe: GROUND };
  const dx = T[0] - P.x, dz = T[2] - P.z, d = Math.hypot(dx, dz), bearing = Math.atan2(dx, dz);
  const settle = () => { for (let k = 0; k < 3; k++) rig.update(f); };
  rig.snapTo(P.x, P.y, P.z, bearing);
  for (let it = 0; it < 4; it++) {
    settle();
    if (rig.shoulderUsed >= d) return null;
    rig.yaw = bearing + Math.asin(rig.shoulderUsed / d);
    let lo = -60, hi = 85;
    for (let k = 0; k < 40; k++) {
      const p = (lo + hi) / 2;
      rig.userPitch = p - (rig.x.on ? rig.x.look.neutral : FRAMING.neutralPitch);
      settle();
      const need = -Math.atan2(T[1] - rig.eye[1], Math.hypot(T[0] - rig.eye[0], T[2] - rig.eye[2])) / D2R;
      if (need > p) lo = p; else hi = p;
    }
  }
  settle();
  return rig.sample(1280, 720);
}

const input = (aim: InputFrame['aim'], btn = 0): InputFrame => ({ ...NO_INPUT, btn, aim, aimDev: 'mouse' });

/** fire the primary at a small target `d` m from the partner's centre, `side`° off its facing, with the crosshair on
 *  it: whether the crosshair can reach it, whether the preview is on it and clear, and whether the Ember landed */
function shot(id: string, viewSight: boolean, d: number, side: number) {
  const ctx = scene(id, viewSight);
  try {
    const P = ctx.player, a = side * D2R, e = target(ctx, P.x + Math.sin(a) * d, P.z + Math.cos(a) * d), E = ctx.enemies;
    const rig = new Rig3D();
    const view = aimAt(rig, ctx, [E.x[e], E.y[e] + E.tall[e] / 2, E.z[e]]);
    if (!view) return { reach: false, offset: rig.shoulderUsed, on: false, clear: false, landed: false };
    const aim = aimRayOf(view), out = freshAimState();
    ctx.input = input(aim);
    const ok = resolveSpatial(ctx, P.moves[0].spec, out), on = ok && out.hitKind === SK.enemy && out.hitId === e;
    // the cast may wind up first: the partner turns to the ray
    let landed = false;
    for (let k = 0; k < 150 && !landed; k++) { step(ctx, input(aim, k === 0 ? BTN.basic : 0)); landed = E.hp[e] < 1e6; }
    return { reach: true, offset: rig.shoulderUsed, on, clear: on && !out.blocked, landed };
  } finally { disposeRun(ctx); }
}

/** the partner's footprint and the target's radius (m), and the camera's side offset for the body on open ground */
function sizes(id: string) {
  const ctx = scene(id, false);
  try {
    const P = ctx.player, e = target(ctx, P.x, P.z + 50), rig = new Rig3D();
    aimAt(rig, ctx, [P.x, 0.3, P.z + 50]);
    return { foot: partnerFootprint(P.species, ctx.rules) || partnerRadius(P.species, ctx.rules), r: ctx.enemies.radius[e], offset: rig.shoulderUsed };
  } finally { disposeRun(ctx); }
}

const BODIES = ['tynamo', 'charmander', 'hariyama', 'wailord'];

test('with the crosshair on a small target the preview is on it, clear, and the shot lands, near and far, from the muzzle and from the eye', () => {
  for (const viewSight of [false, true]) for (const id of BODIES) {
    const S = sizes(id);
    // from 0.45 m past where the crosshair's line can first reach (the side offset), out to 12 m past it (inside the
    // Ember's flight); ahead and to the lens's side
    for (const past of [0.45, 1, 2.5, 6, 12]) for (const side of [0, 35]) {
      const d = Math.max(S.offset, S.foot + S.r) + past, r = shot(id, viewSight, d, side);
      const tag = `${id}, ${viewSight ? 'eye' : 'muzzle'}, ${d.toFixed(2)} m, ${side}°`;
      assert.ok(r.reach, `${tag}: the crosshair reaches it`);
      assert.ok(r.on, `${tag}: the crosshair is on the target`);
      assert.ok(r.clear, `${tag}: the way from the launch point is clear`);
      assert.ok(r.landed, `${tag}: the Ember landed`);
    }
  }
});

test('close range: the first target the crosshair can be put on and hit is within 2 m of the side offset', () => {
  // the nearest target the crosshair can be put on and hit, scanning out from the partner in 0.1 m steps. The
  // crosshair's line passes the partner at the side offset, so nothing nearer than that is ever under it (F132)
  for (const viewSight of [false, true]) for (const id of BODIES) {
    const S = sizes(id);
    let first = Infinity;
    for (let d = S.foot + S.r + 0.05; d < S.offset + 2 && !Number.isFinite(first); d += 0.1) { const r = shot(id, viewSight, d, 0); if (r.reach && r.clear && r.landed) first = d; }
    assert.ok(Number.isFinite(first), `${id}, ${viewSight ? 'eye' : 'muzzle'}: no hit within 2 m of the side offset (${S.offset.toFixed(2)} m)`);
  }
});

test('TW3: with the experiment camera on (?camx=1; rules/camx.ts) the same truths hold: the crosshair on a small target is on it, clear, and the shot lands, near and far, from the muzzle and from the eye', () => {
  // the experiment's rig frames from farther back (its distance row), and its ray tells the aim that its lens passes no
  // solid a shot meets (AimRay.lensPass): the shot still goes where the crosshair is. The same grid as the first test
  CAMX.on = true;
  try {
    for (const viewSight of [false, true]) for (const id of BODIES) {
      const S = sizes(id);
      for (const past of [0.45, 1, 2.5, 6, 12]) for (const side of [0, 35]) {
        const d = Math.max(S.offset, S.foot + S.r) + past, r = shot(id, viewSight, d, side);
        const tag = `camx, ${id}, ${viewSight ? 'eye' : 'muzzle'}, ${d.toFixed(2)} m, ${side}°`;
        assert.ok(r.reach && r.on && r.clear && r.landed, `${tag}: reach ${r.reach}, on ${r.on}, clear ${r.clear}, landed ${r.landed}`);
      }
    }
  } finally { CAMX.on = false; }
});

test('TW3: with the experiment camera on, close range: the first target the crosshair can be put on and hit is within 2 m of the side offset', () => {
  CAMX.on = true;
  try {
    for (const viewSight of [false, true]) for (const id of BODIES) {
      const S = sizes(id);
      let first = Infinity;
      for (let d = S.foot + S.r + 0.05; d < S.offset + 2 && !Number.isFinite(first); d += 0.1) { const r = shot(id, viewSight, d, 0); if (r.reach && r.clear && r.landed) first = d; }
      assert.ok(Number.isFinite(first), `camx, ${id}, ${viewSight ? 'eye' : 'muzzle'}: no hit within 2 m of the side offset (${S.offset.toFixed(2)} m)`);
    }
  } finally { CAMX.on = false; }
});

for (const preset of [1, 5, 6, 7, 8, 9]) test(`TW3: with "${CAMX_PRESETS[preset].name}" the crosshair on a small target is on it, clear, and the shot lands`, () => {
  CAMX.on = true;
  applyCamxPreset(preset);
  try {
    for (const viewSight of [false, true]) for (const id of BODIES) {
      const S = sizes(id);
      for (const past of [0.45, 1, 2.5, 6, 12]) for (const side of [0, 35]) {
        const d = Math.max(S.offset, S.foot + S.r) + past, r = shot(id, viewSight, d, side);
        assert.ok(r.reach && r.on && r.clear && r.landed, `${CAMX_PRESETS[preset].name}, ${id}, ${viewSight ? 'eye' : 'muzzle'}, ${d.toFixed(2)} m, ${side}°: reach ${r.reach}, on ${r.on}, clear ${r.clear}, landed ${r.landed}`);
      }
    }
  } finally { applyCamxPreset(0); CAMX.on = false; }
});

test('TW3: while the body falls, what the crosshair is on is what the shot is aimed at, a moving target included, in every frame', () => {
  CAMX.on = true;
  try {
    for (const preset of [7, 8, 9]) for (const id of BODIES) {
      applyCamxPreset(preset);
      const ctx = scene(id, false);
      try {
        const P = ctx.player, E = ctx.enemies, e = target(ctx, 0.5, 9), an = anatomyOf(P.species, ctx.rules), o = classOutline(bodyOf(P.species, ctx.rules.size).visualM), out = freshAimState(), rig = new Rig3D();
        rig.snapTo(0.5, 3.7, 0.5, 0);
        for (let k = 0, y = 3.7, v = 0; k < 45; k++) {
          v += 0.5; y = Math.max(0, y - v / 60);
          P.y = P.py = y;
          rig.update({ dt: 1 / 60, x: P.x, y, z: P.z, grounded: y === 0, eye: an.eye.up, height: an.height, outline: o, law: lawFor(id), lookYaw: 0, lookPitch: 0, probe: GROUND, support: 0, fall: { vy: y ? -v : 0, gravity: 30, under: () => 0 } });
          // the target runs across the view at the crosshair's place on it, nearer and farther
          const s = rig.sample(1280, 720), d = Math.hypot(rig.eye[0] - P.x, rig.eye[2] - P.z) + 6 + 3 * Math.sin(k / 7);
          E.x[e] = E.px[e] = s.eye[0] + s.dir[0] * d; E.z[e] = E.pz[e] = s.eye[2] + s.dir[2] * d; E.y[e] = E.py[e] = s.eye[1] + s.dir[1] * d - E.tall[e] / 2;
          if (E.y[e] < 0) continue; // the line is in the ground there
          ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
          ctx.input = input(aimRayOf(s));
          assert.ok(resolveSpatial(ctx, P.moves[0].spec, out) && out.hitKind === SK.enemy && out.hitId === e, `preset ${preset}, ${id}, frame ${k}: the aim is on it (${out.hitKind})`);
        }
      } finally { disposeRun(ctx); }
    }
  } finally { applyCamxPreset(0); CAMX.on = false; }
});
