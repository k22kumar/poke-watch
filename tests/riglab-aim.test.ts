// The camera lab's cameras against truthful aim (docs/tasks/camera-review.md, the technical gate "the shot preview
// predicts where the attack lands"; owner, 2026-11-28: "verify that attacks still line up with the reticle at close
// range"). For every lab camera the player's own view is turned until the crosshair is on a small target, near and
// far, ahead and to either side; the sim then gets that view's crosshair ray, as the game does, and the primary shot
// must land on the target, in both launch modes (the muzzle; the eye under rules.aim.viewSight).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultRules } from '../src/rules/defaults';
import { BIOMES } from '../src/rules/stages';
import { SPECIES_BY_ID } from '../src/rules/species';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf, partnerFootprint, partnerRadius } from '../src/rules/sizing';
import { FRAMING } from '../src/rules/framing';
import { World } from '../src/sim/world';
import { createRun, disposeRun, step } from '../src/sim/run';
import { spawnEnemy } from '../src/sim/enemies';
import { compileMove } from '../src/sim/moves';
import { SK } from '../src/sim/spatial';
import { resolveSpatial } from '../src/sim/aim';
import { BTN, NO_INPUT, freshAimState, type InputFrame, type SimContext } from '../src/sim/types';
import { aimRayOf } from '../src/render/hostframe';
import { classOutline } from '../src/render/framing';
import { LabRig } from '../src/render/lab/rig';
import type { RigProbe } from '../src/render/rig3d';
import { LAB_CAMERAS, LAB_FOLLOW, applyCamera } from '../src/ui/camlab';

const D2R = Math.PI / 180;

/** a private flat grass plain at height 0 (tests/aim3d.test.ts flatWorld) */
function flatWorld(): World {
  const W = new World(defaultRules, BIOMES.meadow, 5);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: new Float32Array(n), wlevel: undefined, props: [], decor: [], hazardMask: undefined, liquid: undefined, pads: undefined, lifts: undefined, deepWater: undefined };
  Object.assign(W, { map, over: map.over, voids: new Uint8Array(n), los: true });
  return W;
}

/** flat ground for the lens: it keeps its clearance over y = 0 (the game's probe does the same on the range's field) */
const GROUND: RigProbe = {
  free(_ox, oy, _oz, _dx, dy, _dz, len) { return dy < -1e-9 ? Math.max(0, Math.min(len, (FRAMING.lensClear - oy) / dy)) : len; },
  up(_x, _y, _z, len) { return len; },
  near(_x, y) { return y < FRAMING.lensClear - 1e-9; },
};

/** a run on the plain, the partner at its centre facing +z with an Ember (a bolt) as its primary */
function scene(species: string, viewSight: boolean): SimContext {
  const ctx = createRun({ seed: 1, species, ruleOverrides: { aim: { viewSight } } } as never);
  const W = flatWorld();
  ctx.world = W;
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
 *  cannot reach T: a target nearer than the side offset is never under the crosshair, with any of these cameras */
function aimAt(rig: LabRig, ctx: SimContext, T: readonly number[]) {
  const P = ctx.player, an = anatomyOf(P.species, ctx.rules), o = classOutline(bodyOf(P.species, ctx.rules.size).visualM);
  const f = { dt: 1, x: P.x, y: P.y, z: P.z, grounded: true, eye: an.eye.up, height: an.height, outline: o, lookYaw: 0, lookPitch: 0, probe: GROUND };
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
      rig.userPitch = p - FRAMING.neutralPitch;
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
 *  it: 'far' when the crosshair cannot reach it, else whether the preview is on it and clear, and whether the Ember landed */
function shot(id: string, cam: (typeof LAB_CAMERAS)[number], viewSight: boolean, d: number, side: number) {
  const ctx = scene(id, viewSight);
  try {
    const P = ctx.player, a = side * D2R, e = target(ctx, P.x + Math.sin(a) * d, P.z + Math.cos(a) * d), E = ctx.enemies;
    const rig = new LabRig();
    applyCamera(rig, cam);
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

/** the partner's footprint and the target's radius (m), and a camera's side offset for the body on open ground */
function sizes(id: string, cam: (typeof LAB_CAMERAS)[number]) {
  const ctx = scene(id, false);
  try {
    const P = ctx.player, e = target(ctx, P.x, P.z + 50), rig = new LabRig();
    applyCamera(rig, cam);
    aimAt(rig, ctx, [P.x, 0.3, P.z + 50]);
    return { foot: partnerFootprint(P.species, ctx.rules) || partnerRadius(P.species, ctx.rules), r: ctx.enemies.radius[e], offset: rig.shoulderUsed };
  } finally { disposeRun(ctx); }
}

const BODIES = ['tynamo', 'charmander', 'hariyama', 'wailord'];

test('every lab camera: with the crosshair on a small target the preview is on it, clear, and the shot lands, near and far, from the muzzle and from the eye', () => {
  for (const viewSight of [false, true]) for (const id of BODIES) for (const cam of LAB_CAMERAS) {
    const S = sizes(id, cam);
    // from 0.45 m past where the crosshair's line can first reach (the side offset), out to 12 m past it (inside the
    // Ember's flight); ahead and to the lens's side
    for (const past of [0.45, 1, 2.5, 6, 12]) for (const side of [0, 35]) {
      const d = Math.max(S.offset, S.foot + S.r) + past, r = shot(id, cam, viewSight, d, side);
      const tag = `${id}, camera ${cam.id}, ${viewSight ? 'eye' : 'muzzle'}, ${d.toFixed(2)} m, ${side}°`;
      assert.ok(r.reach, `${tag}: the crosshair reaches it`);
      assert.ok(r.on, `${tag}: the crosshair is on the target`);
      assert.ok(r.clear, `${tag}: the way from the launch point is clear`);
      assert.ok(r.landed, `${tag}: the Ember landed`);
    }
  }
});

test('close range: a closer or inward camera lands its first hit no farther out than camera B does', () => {
  // the nearest target the crosshair can be put on and hit, scanning out from the partner in 0.1 m steps. The crosshair's
  // line passes the partner at the side offset, so nothing nearer than that is ever under it: the game's rig included
  const first = (id: string, cam: (typeof LAB_CAMERAS)[number], viewSight: boolean) => {
    const S = sizes(id, cam);
    for (let d = S.foot + S.r + 0.05; d < S.offset + 2; d += 0.1) { const r = shot(id, cam, viewSight, d, 0); if (r.reach && r.clear && r.landed) return d; }
    return Infinity;
  };
  const B = LAB_CAMERAS.find((c) => c.id === 'b')!;
  for (const viewSight of [false, true]) for (const id of BODIES) {
    const b = first(id, B, viewSight);
    assert.ok(Number.isFinite(b), `${id}: camera B hits within 2 m of its side offset`);
    // the game's camera (A) and B share the side offset; each closer or inward camera's is no larger for these bodies
    for (const cam of LAB_CAMERAS.filter((c) => c.close || c.inward)) {
      const c = first(id, cam, viewSight);
      assert.ok(c <= b + 0.101, `${id}, ${viewSight ? 'eye' : 'muzzle'}: camera ${cam.id} first hits at ${c.toFixed(2)} m, B at ${b.toFixed(2)} m`);
    }
  }
});

// --------------------------------------------------------------------------- aim during the follow-through's catch-up

/** The view some frames into a catch-up on camera T. The crosshair is put on T with the lens locked, as the player had
 *  it; then the event happens (a shove's knock velocity along x, or a jump's vertical velocity) and the player does
 *  not correct: the lens trails, the view's direction stays. null where the crosshair cannot reach T */
function viewDuring(rig: LabRig, ctx: SimContext, T: readonly number[], kick: { kx?: number; vy?: number }, frames: number) {
  if (!aimAt(rig, ctx, T)) return null;
  const P = ctx.player, an = anatomyOf(P.species, ctx.rules), o = classOutline(bodyOf(P.species, ctx.rules.size).visualM);
  const f = { dt: 1 / 60, x: P.x, y: P.y, z: P.z, grounded: true, eye: an.eye.up, height: an.height, outline: o, lookYaw: 0, lookPitch: 0, probe: GROUND };
  rig.follow = LAB_FOLLOW;
  rig.motion = { kx: 0, kz: 0, vy: 0 };
  rig.update(f);
  rig.motion = { kx: kick.kx ?? 0, kz: 0, vy: kick.vy ?? 0 };
  for (let k = 0; k < frames; k++) rig.update(f);
  return rig.sample(1280, 720);
}

test('follow-through on camera T, a tiny and a large body: during a catch-up the preview tells the truth, in the open and beside cover', () => {
  const T = LAB_CAMERAS.find((c) => c.id === 't')!;
  const seen = { clear: 0, blocked: 0, off: 0 };
  let moved = 0;
  for (const id of ['tynamo', 'hariyama']) {
    const S = sizes(id, T), d = Math.max(S.offset, S.foot + S.r) + 2;
    for (const viewSight of [false, true]) for (const cover of [false, true]) for (const kick of [{ kx: 7.9 }, { kx: -7.9 }, { vy: 10.5 }, { vy: -10.5 }]) for (const frames of [1, 3, 5, 8, 12, 20]) {
      const ctx = scene(id, viewSight);
      try {
        const P = ctx.player, W = ctx.world as World, E = ctx.enemies, e = target(ctx, P.x, P.z + d);
        // cover: a wall tile straight ahead of the body, between it and the target. The lens stands to the side: for a
        // large body it sees the target past the wall (the muzzle cannot: "blocked"); for a tiny one the wall is in the
        // crosshair's own way
        if (cover) W.map.wall[Math.floor(P.z + S.foot + 1 + W.half) * W.w + Math.floor(P.x + W.half)] = 1;
        const aimT = [E.x[e], E.y[e] + E.tall[e] / 2, E.z[e]];
        const rig = new LabRig();
        applyCamera(rig, T);
        const view = viewDuring(rig, ctx, aimT, kick, frames);
        const tag = `${id}, ${viewSight ? 'eye' : 'muzzle'}, ${cover ? 'cover' : 'open'}, ${JSON.stringify(kick)}, frame ${frames}`;
        assert.ok(view, `${tag}: the crosshair reaches the target`);
        // the lens trails by no more than the follow-through's size, and the view's direction is the one aimed with
        moved = Math.max(moved, rig.lagNow);
        assert.ok(rig.lagNow < 0.125, `${tag}: the lens trails ${rig.lagNow} m`);
        const aim = aimRayOf(view!), out = freshAimState();
        ctx.input = input(aim);
        const ok = resolveSpatial(ctx, P.moves[0].spec, out), on = ok && out.hitKind === SK.enemy && out.hitId === e;
        let landed = false;
        for (let k = 0; k < 150 && !landed; k++) { step(ctx, input(aim, k === 0 ? BTN.basic : 0)); landed = E.hp[e] < 1e6; }
        // what the player is shown is what happens: on the target and clear, the shot lands; blocked by cover, it does not
        if (on && !out.blocked) { seen.clear++; assert.ok(landed, `${tag}: the preview is on the target and clear, and the Ember missed`); }
        else if (on && out.blocked) { seen.blocked++; assert.ok(!landed, `${tag}: the preview says blocked, and the Ember landed`); }
        else seen.off++;
      } finally { disposeRun(ctx); }
    }
  }
  // the sample holds each case: shots that land through the catch-up, and shots the cover takes or the trail carries off
  assert.ok(seen.clear > 60 && seen.blocked + seen.off > 4, `clear ${seen.clear}, blocked ${seen.blocked}, off the target ${seen.off}`);
  assert.ok(moved > 0.08, `the samples include the catch-up at its deepest (${moved} m)`);
});
