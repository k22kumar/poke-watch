// Player-owned free look and the vertical aiming envelope (Phase 4A and R3, docs/THIRD_PERSON_IMPLEMENTATION.md §16, §19;
// the camera as rebuilt in §24). The view axis, and so the crosshair ray the sim receives, turns
// only with look input. Slopes, a wall behind, a jump, a step and boom collision may move the lens (and the ray moves
// with it, parallel), but never turn the axis.
//
// The rig is the game's 3D rig (render/rig3d.ts Rig3D; X1b-1: the tile ChaseRig before), fed as the renderer feeds it.
// The shots are real step() ticks on a test map (as tests/aim3d.test.ts), aimed by turning the rig with look input until
// its crosshair is on the target, then sending its sample's ray. X1b-2 (D52): the pure tile ChaseRig tests went with that
// rig (its pitch bounds, wall, deck and ceiling, render rate and lens geometry); the 3D rig's own are tests/rig3d*.test.ts,
// tests/camfollow.test.ts and tests/viewsample.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { defaultRules } from '../src/rules/defaults';
import { SPECIES } from '../src/rules/species';
import { bodyOf } from '../src/rules/sizing';
import { Rig3D, type Rig3DFrame } from '../src/render/rig3d';
import { rigWorldFor, type RigWorld } from '../src/render/rigworld';
import { classOutline } from '../src/render/framing';
import { CAMERA } from '../src/rules/camera';
import { anatomyOf } from '../src/rules/anatomy';
import type { MeshWorld } from '../src/sim/meshworld';
import { worldOf } from '../src/sim/worldquery';
import { testMap, tileBox, type Box } from './fixtures/testmaps';
import { createRun, step } from '../src/sim/run';
import { spawnEnemy } from '../src/sim/enemies';
import { compileMove } from '../src/sim/moves';
import { BTN, NO_INPUT, type InputFrame, type SimContext, type SimEvent } from '../src/sim/types';
import { CHASE_CONFIG, chaseAim, lookPitchRange, offFrameCue, type ViewSample } from '../src/render/camera';
import { chaseSubject } from '../src/render/chaseinput';
import { LOOK, aimRayOf, lookDelta } from '../src/render/hostframe';
import { mat4 } from '../src/render/mat4';
import { LEAN_FROM, cardPoint } from '../src/render/framing';

type V3 = [number, number, number];
const D2R = Math.PI / 180;
const A = CAMERA.look;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: V3): V3 => { const L = Math.hypot(a[0], a[1], a[2]); return [a[0] / L, a[1] / L, a[2] / L]; };
/** the angle between two directions (atan2 of |a × b| and a · b: exact for tiny angles, where acos of the dot is not) */
const angle = (a: readonly number[], b: readonly number[]) => Math.atan2(Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);

// ------------------------------------------------------------------------------------------------ rig frames, open ground
const SIZES = ['pichu', 'cyndaquil', 'charmander', 'feraligatr'];
/** a species' size class: its body height and visible core */
const bodyFrame = (id: string) => { const b = bodyOf(SPECIES.find((s) => s.id === id)!, defaultRules.size); return { height: b.height, visual: b.visualM }; };
/** the 3D rig's frame for a species standing at the origin on open ground (no probe: nothing in the way), as
 *  Renderer.render feeds it: its anatomy, its size class's outline */
const rigFrame = (id: string): Rig3DFrame => {
  const sp = SPECIES.find((s) => s.id === id)!, an = anatomyOf(sp, defaultRules);
  return { dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye: an.eye.up, height: an.height, outline: classOutline(bodyFrame(id).visual), lookYaw: 0, lookPitch: 0, probe: null };
};

// ------------------------------------------------------------------------------------------------ sim scene (aim3d)
function speciesOf(cls: string): string {
  return SPECIES.filter((s) => bodyOf(s, defaultRules.size).sizeClass === cls && !bodyOf(s, defaultRules.size).authored && !s.flying).map((s) => s.id).sort()[0];
}
/** a run on a test map of `boxes` (X1b-1: tests/fixtures/testmaps.ts, in place of a private flat tile plain), the
 *  partner at the origin facing +z with an Ember; the muzzle path (the eye rule and the crosshair's line off: the rules
 *  these scenes were written for; since X1b-1 the player's shots take the line by default, D51) */
function scene(species = 'cyndaquil', boxes: Box[] = []) {
  const ctx = createRun({ seed: 1, species, ruleOverrides: { aim: { viewSight: false, crosshairLine: false }, world: { map: testMap(boxes, 40, [0, -20]) } } as never });
  const W = worldOf(ctx);
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear(); ctx.zones.clear();
  const p = ctx.player;
  p.x = p.px = 0; p.z = p.pz = 0; p.y = p.py = 0; p.facing = 0;
  p.moves.length = 0;
  p.moves.push({ key: 'ember', level: 1, cd: 0, spec: compileMove(ctx.rules, 'ember') });
  ctx.grid.rebuild(ctx.enemies.hi, ctx.enemies.x, ctx.enemies.z, ctx.enemies.alive);
  return { ctx, W };
}
function put(ctx: SimContext, x: number, y: number, z: number, hover = 0): number {
  const E = ctx.enemies, e = spawnEnemy(ctx, speciesOf('medium'), x, z);
  E.x[e] = E.px[e] = x; E.z[e] = E.pz[e] = z; E.y[e] = E.py[e] = y + hover; E.hover[e] = hover;
  E.spawnT[e] = 1; E.hp[e] = E.maxHp[e] = 1e6; E.speed[e] = 0; E.dmg[e] = 0;
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  return e;
}
const centre = (ctx: SimContext, e: number): V3 => [ctx.enemies.x[e], ctx.enemies.y[e] + ctx.enemies.tall[e] / 2, ctx.enemies.z[e]];

/** main.ts + Renderer, headless at 60 fps (one tick per frame): look -> one sample -> the tick -> rig.update */
class Host {
  // X1b-1: the game's 3D rig (render/rig3d.ts), fed as Renderer.render feeds it, in place of the tile ChaseRig
  rig = new Rig3D();
  private probe: RigWorld | null = null;
  constructor(readonly ctx: SimContext, yaw = 0) {
    const P = ctx.player;
    this.rig.snapTo(P.x, P.y, P.z, yaw);
  }
  render(dt = 1 / 60) {
    const c = this.ctx, P = c.player, an = anatomyOf(P.species, c.rules);
    this.probe = rigWorldFor(c, (c.world as unknown as MeshWorld).model, this.probe);
    this.rig.update({ dt, x: P.x, y: P.y, z: P.z, grounded: P.pgrounded && P.grounded, eye: an.eye.up, height: an.height, outline: classOutline(chaseSubject(c).visual), lookYaw: 0, lookPitch: 0, probe: this.probe }, { fovOffset: 0 });
  }
  /** one frame: optional look, then the tick with that frame's sample */
  frame(look: [number, number] | null, btn = 0, extra: Partial<InputFrame> = {}): { view: ViewSample; events: SimEvent[] } {
    if (look) this.rig.look(look[0], look[1]);
    const v = this.rig.sample(1280, 720), P = this.ctx.player;
    const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
    const [ax, az] = chaseAim(v, P.x, P.z, v.aspect, (x, z) => this.ctx.world.height(x, z));
    const mv = extra.mx !== undefined ? { mx: sy * extra.mx, mz: cy * extra.mx } : {};
    const events = step(this.ctx, { ...NO_INPUT, btn, aimX: ax, aimZ: az, aim: aimRayOf(v), aimDev: 'mouse', ...extra, ...mv });
    this.render();
    return { view: v, events };
  }
  /** turn the rig with look input until its crosshair ray (from its own, moving lens) points at `at` */
  aimAt(at: V3): ViewSample {
    for (let k = 0; k < 12; k++) {
      const v = this.rig.sample(1280, 720), d = norm(sub(at, v.eye));
      this.rig.look(wrap(v.yaw - Math.atan2(d[0], d[2])), Math.asin(-d[1]) - v.viewPitch);
      if (k % 3 === 2) this.render(0); // let the rig recompose its ticks at the new pitch without time passing
    }
    return this.rig.sample(1280, 720);
  }
}
/** the shortest distance from point p to the ray (o, d) */
const rayMiss = (v: ViewSample, p: V3) => { const w = sub(p, v.eye), t = w[0] * v.dir[0] + w[1] * v.dir[1] + w[2] * v.dir[2]; return Math.hypot(w[0] - v.dir[0] * t, w[1] - v.dir[1] * t, w[2] - v.dir[2] * t); };

// ================================================================================================ ownership

test('pitch never tilts ground movement: walking forward at the up limit, level and the down limit moves the body identically', () => {
  const paths: number[][] = [];
  for (const pitch of [-A.up, 0, A.down]) {
    const { ctx } = scene();
    const h = new Host(ctx, 0);
    for (let i = 0; i < 30; i++) h.render();
    h.rig.look(0, (pitch - A.neutral - h.rig.userPitch) * D2R);
    assert.ok(Math.abs(h.rig.viewPitch / D2R - pitch) < 1e-9);
    const P = ctx.player, path: number[] = [];
    for (let i = 0; i < 90; i++) { h.frame(null, 0, { mx: 1 }); path.push(P.x, P.z, P.y); }
    paths.push(path);
    // straight along the camera yaw (0 = +z), whatever the pitch
    assert.ok(Math.abs(P.x) < 1e-9 && P.z > 3, `pitch ${pitch}: moved (${P.x}, ${P.z})`);
  }
  assert.deepEqual(paths[0], paths[1]); assert.deepEqual(paths[2], paths[1]);
  // mouse and stick: a purely vertical gesture never turns the yaw, a purely horizontal one never the pitch
  assert.deepEqual(lookDelta([0, 40], [0, 0], 1 / 60, 1, false), [0, 40 * LOOK.mouse]);
  assert.deepEqual(lookDelta([0, 0], [0, -1], 1 / 60, 1, true), [0, 1.5 / 60]);
  assert.equal(lookDelta([25, 0], [0, 0], 1 / 60, 1, false)?.[1], 0);
});

test('elevated targets: an enemy at the rim of a 6 m ledge and one hovering 7 m up are centred with look input and hit', () => {
  const cases: [string, Box[], (ctx: SimContext) => number][] = [
    // a 6 m block whose near face is 3.5 m ahead (the partner faces +z); the enemy stands at its rim (deeper in, the lip
    // hides it from the muzzle though the lens sees it: the reticle's blocked case, tests/aim3d.test.ts)
    ['ledge', [tileBox(49, 51, 54, 56, 6)], (ctx) => put(ctx, ctx.player.x, 6, ctx.player.z + 3.8)],
    ['airborne', [], (ctx) => put(ctx, ctx.player.x - 1, 0, ctx.player.z + 5, 7)],
  ];
  for (const [label, boxes, make] of cases) {
    const { ctx } = scene('cyndaquil', boxes);
    const e = make(ctx);
    const h = new Host(ctx, 0);
    for (let i = 0; i < 60; i++) h.render();
    const v = h.aimAt(centre(ctx, e)), miss = rayMiss(v, centre(ctx, e));
    assert.ok(miss < 0.05, `${label}: the crosshair is on it (${miss.toFixed(3)} m)`);
    assert.ok(-v.viewPitch / D2R > 25, `${label}: that needs ${(-v.viewPitch / D2R).toFixed(1)}° of look up`);
    let hits = 0;
    for (let k = 0; k < 60; k++) for (const ev of h.frame(null, k === 0 ? BTN.basic : 0).events) if (ev.t === 'hit' && ev.enemy === e) hits++;
    assert.ok(hits >= 1, `${label}: hit`);
  }
});

test('steep downward aim: from a 4 m rise, an enemy on the ground below is centred and hit', () => {
  {
    // the partner stands 0.5 m back from the rim of a 4 m rise (its tile row j = 50 is the last)
    const { ctx } = scene('cyndaquil', [tileBox(40, 60, 40, 50, 4)]);
    const P = ctx.player; P.y = P.py = 4;
    const e = put(ctx, P.x, 0, P.z + 4.5);
    const h = new Host(ctx, 0);
    for (let i = 0; i < 60; i++) h.render();
    const v = h.aimAt(centre(ctx, e)), miss = rayMiss(v, centre(ctx, e));
    assert.ok(miss < 0.05, `the crosshair is on it (${miss.toFixed(3)} m)`);
    assert.ok(v.viewPitch / D2R > 30, `that needs ${(v.viewPitch / D2R).toFixed(1)}° of look down`);
    let hits = 0;
    for (let k = 0; k < 60; k++) for (const ev of h.frame(null, k === 0 ? BTN.basic : 0).events) if (ev.t === 'hit' && ev.enemy === e) hits++;
    assert.ok(hits >= 1, 'hit');
  }
});

test('jump aiming: aiming up at a hovering enemy through a jump, the shot fired at the apex hits it', () => {
  const { ctx } = scene();
  const P = ctx.player, e = put(ctx, P.x + 1, 0, P.z + 6, 4.5);
  const h = new Host(ctx, 0);
  for (let i = 0; i < 60; i++) h.render();
  h.frame(null, 0, { jump: true });
  let apex = 0, fired = false, hits = 0;
  for (let k = 0; k < 90; k++) {
    const vy = P.vy;
    h.aimAt(centre(ctx, e)); // the player keeps the crosshair on it while the lens follows the jump
    const btn = !fired && P.y > 0.3 && vy <= 0 ? BTN.basic : 0;
    if (btn) { fired = true; apex = P.y; }
    for (const ev of h.frame(null, btn).events) if (ev.t === 'hit' && ev.enemy === e) hits++;
  }
  assert.ok(fired && apex > 0.3, `fired in the air (${apex.toFixed(2)} m)`);
  assert.ok(hits >= 1, 'hit');
});

// ================================================================================================ visibility at the limits

test('R2: the view matrix from yaw and pitch is orthonormal up to and at ±90°, and is lookAt\'s matrix inside the envelope', () => {
  const rows = (m: Float32Array): V3[] => [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]];
  const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const eye = [3.5, 2.2, -7.25];
  for (const yawDeg of [0, 37, 90, 180, -123]) {
    const yaw = yawDeg * D2R;
    for (const pDeg of [-90, -89.99, -89.9, -89, -60, -20, 0, 20, 50, 89, 89.9, 89.99, 90]) {
      const p = pDeg * D2R, V = mat4.viewYawPitch(new Float32Array(16), eye, yaw, p), [x, y, z] = rows(V);
      for (const [a, b, want] of [[x, x, 1], [y, y, 1], [z, z, 1], [x, y, 0], [y, z, 0], [z, x, 0]] as [V3, V3, number][]) {
        assert.ok(Math.abs(dot3(a, b) - want) < 1e-6, `yaw ${yawDeg} pitch ${pDeg}: orthonormal`);
      }
      // right-handed, the view looking along (yaw, pitch), right horizontal (no roll), the eye at the origin
      const look: V3 = [Math.sin(yaw) * Math.cos(p), -Math.sin(p), Math.cos(yaw) * Math.cos(p)];
      assert.ok(dot3(z, look) < -1 + 1e-6, `yaw ${yawDeg} pitch ${pDeg}: looks along the view direction`);
      assert.ok(Math.abs(x[1]) < 1e-7 && Math.abs(dot3(x, [-Math.cos(yaw), 0, Math.sin(yaw)]) - 1) < 1e-6, `yaw ${yawDeg} pitch ${pDeg}: right from the yaw`);
      const c: V3 = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
      assert.ok(dot3(c, x) > 1 - 1e-6, `yaw ${yawDeg} pitch ${pDeg}: right-handed`);
      for (let r = 0; r < 3; r++) assert.ok(Math.abs(V[12 + r] + dot3(rows(V)[r], eye as V3)) < 1e-4, 'translation');
      // inside today's envelope it is the lookAt matrix the renderer used before
      if (Math.abs(pDeg) <= 60) {
        const at = [eye[0] + look[0] * 20, eye[1] + look[1] * 20, eye[2] + look[2] * 20];
        const L = mat4.lookAt(new Float32Array(16), eye, at, [0, 1, 0]);
        for (let k = 0; k < 16; k++) assert.ok(Math.abs(L[k] - V[k]) < 1e-5, `yaw ${yawDeg} pitch ${pDeg}: element ${k} equals lookAt's`);
      }
    }
    // continuous into the pole: 89.9° → 90° changes no element by more than the 0.1° turn itself
    for (const sgn of [1, -1]) {
      const a = mat4.viewYawPitch(new Float32Array(16), eye, yaw, sgn * 89.9 * D2R), b = mat4.viewYawPitch(new Float32Array(16), eye, yaw, sgn * 90 * D2R);
      for (let k = 0; k < 12; k++) assert.ok(Math.abs(a[k] - b[k]) < 0.0018, `yaw ${yawDeg} ${sgn > 0 ? 'down' : 'up'}: element ${k} continuous at the pole`);
    }
  }
});

// ================================================================================================ R3: the full envelope
// docs/THIRD_PERSON_IMPLEMENTATION.md §19, audit F4 and F9, owner decisions B and C. How far
// the view looks above and below the horizon is the camera's own (rules/camera.ts CAMERA.look; D65 replaced decision E's
// 89°). Past 40° down the lens leaves the elevation cap and rises over the Pokémon; looking up the lens
// stays low and an edge cue shows the body.
/** the 3D rig settled on open ground at view pitch `pitch` (deg, + down) (X1b-2: the tile ChaseRig before) */
function settledAt(id: string, pitch: number) {
  const r = new Rig3D(); r.snapTo(0, 0, 0, Math.PI);
  const f = rigFrame(id);
  for (let i = 0; i < 180; i++) r.update(f);
  r.look(0, (pitch - A.neutral - r.userPitch) * D2R);
  for (let i = 0; i < 60; i++) r.update(f);
  return r;
}

test('R3: the look limits are the camera\'s own (CAMERA.look) at every size, and the ray stays a unit vector there', () => {
  assert.ok(A.up > 70 && A.up < 90 && A.down > 70 && A.down < 90, 'steep both ways, never over the pole');
  for (const id of SIZES) for (const pitch of [-A.up, A.down]) {
    const r = settledAt(id, pitch), v = r.sample(1280, 720);
    assert.ok(Math.abs(v.viewPitch / D2R - pitch) < 1e-9, `${pitch}°: ${v.viewPitch / D2R}`);
    assert.ok(Math.abs(Math.hypot(...v.dir) - 1) < 1e-12 && Math.abs(v.dir[1] + Math.sin(pitch * D2R)) < 1e-12);
    r.look(0, Math.sign(pitch) * 0.5); // past the limit: clamped
    assert.ok(Math.abs(r.viewPitch / D2R - pitch) < 1e-9);
  }
});

test('R3: at the limits an enemy down a 3 m pit at the feet and one hovering 16 m overhead are centred with look input and hit', () => {
  const cases: [string, Box[], (ctx: SimContext) => number, (p: number) => boolean][] = [
    // a pit whose near edge is 0.1 m ahead of the feet (the partner faces +z, at the edge); the enemy 1.9 m past the edge,
    // 3 m down. A lens behind and low sees the pit's far wall, not its floor: it takes a look past the old 50° limit.
    // X1b-1: the 3D rig's lens stands lower and further back than the tile ChaseRig's, so from 0.5 m back (the tile
    // scene) the rim hides the floor at every look past 50°: the partner stands at the edge
    ['pit', [{ x0: -5.5, x1: 5.5, z0: 0.1, z1: 6.5, top: -3 }], (ctx) => put(ctx, ctx.player.x - 0.4, -3, ctx.player.z + 2), (p) => p > 50],
    // 16 m up, 1.5 m ahead. (Not straight over the head: the crosshair's ground track always passes the Pokémon's
    // vertical axis at the shoulder offset, 0.24 × the boom, so a point nearer that axis than that cannot be centred)
    ['overhead', [], (ctx) => put(ctx, ctx.player.x, 0, ctx.player.z + 1.5, 16), (p) => p < -70],
  ];
  for (const [label, boxes, make, steep] of cases) {
    {
      const { ctx } = scene('cyndaquil', boxes);
      const e = make(ctx);
      const h = new Host(ctx, 0);
      for (let i = 0; i < 60; i++) h.render();
      // the player looks toward it first (the steep solution, not a shallow one through the ground)
      h.rig.look(0, ((steep(A.down) ? A.down : -A.up) - A.neutral - h.rig.userPitch) * D2R);
      for (let i = 0; i < 30; i++) h.render();
      // steep up the yaw is slow to settle (turning orbits the lens about the pivot), so the player corrects again
      let v = h.aimAt(centre(ctx, e));
      for (let k = 0; k < 3 && rayMiss(v, centre(ctx, e)) > 0.02; k++) v = h.aimAt(centre(ctx, e));
      const miss = rayMiss(v, centre(ctx, e));
      let hits = 0;
      for (let k = 0; k < 60; k++) for (const ev of h.frame(null, k === 0 ? BTN.basic : 0).events) if (ev.t === 'hit' && ev.enemy === e) hits++;
      assert.ok(miss < 0.05, `${label}: the crosshair is on it (${miss.toFixed(3)} m)`);
      assert.ok(steep(v.viewPitch / D2R), `${label}: that needs ${(v.viewPitch / D2R).toFixed(1)}°`);
      assert.ok(hits >= 1, `${label}: hit`);
    }
  }
});

test('R3: off-frame cue: none while the body is on screen (20° up to the look-down limit, every size); looking further up it points down at the body and fades in', () => {
  const cueAt = (id: string, pitch: number) => {
    const h = bodyFrame(id).visual!, r = settledAt(id, pitch);
    return offFrameCue(r.sample(1280, 720), [[0, 0, 0], [0, h / 2, 0], [0, h, 0]]);
  };
  for (const id of SIZES) {
    const st = 'framed';
    // (the composition keeps the Pokémon under the crosshair line, so it leaves the bottom of the frame sooner than it
    // did: by about 25° up, where it left at about 33°)
    for (let p = -20; p <= A.down; p += 1) assert.equal(cueAt(id, p), null, `${id} ${st} ${p}°: the body is in frame, no cue`);
    let prev = 0;
    for (let p = -20; p >= -A.up; p -= 0.5) {
      const c = cueAt(id, p), a = c ? c.alpha : 0;
      assert.ok(a >= prev - 1e-9 && a - prev < 0.35, `${id} ${st} ${p}°: the cue fades in continuously (${prev.toFixed(2)} -> ${a.toFixed(2)})`);
      if (c) assert.ok(c.dy > 0.9 && Math.abs(c.dx) < 1e-6, `${id} ${st} ${p}°: points straight down (the lens is on the body's axis) ${c.dx.toFixed(2)}, ${c.dy.toFixed(2)}`);
      prev = a;
    }
    // (X1b-2: "full by 45° up" was the tile rig's measured figure; on the 3D rig the cue is full from 41° to 46° up by
    // size, Pichu last: the record of docs/tasks/X1b-2.md)
    const full = cueAt(id, -A.up);
    assert.ok(full && full.alpha === 1, `${id} ${st}: full cue at the up limit (${full?.alpha})`);
  }
});

test('R3: billboard lean (framing.ts cardPoint): upright up to 51.3° of seen elevation, past it the card leans back and keeps its screen height, to 90° from above and below', () => {
  // X1b-2: the card's up vector from render/framing.ts cardPoint, the CPU twin of the card shader (the subject box and
  // the keep-out read it); the tile stage's LEAN_GLSL, pinned here before, went with that stage. A 1 m card anchored at
  // `d` from a lens at the origin: its top is the anchor plus its up vector times the stretch
  const leanUp = (d: V3, fwd: V3, lim: number): V3 => {
    const st = Math.min(1.6, Math.max(1, Math.hypot(d[0], d[1], d[2]) / Math.max(Math.hypot(d[0], d[2]), 0.5)));
    const p = cardPoint({ eye: [0, 0, 0], yaw: Math.atan2(fwd[0], fwd[2]), viewPitch: 0 }, d, 0, 1, 0, lim > 0);
    const U: V3 = [(p[0] - d[0]) / st, (p[1] - d[1]) / st, (p[2] - d[2]) / st];
    return Math.abs(U[0]) < 1e-12 && Math.abs(U[2]) < 1e-12 && Math.abs(U[1] - 1) < 1e-12 ? [0, 1, 0] : U;
  };
  assert.ok(Math.abs(LEAN_FROM - Math.acos(1 / 1.6)) < 1e-15 && Math.abs(LEAN_FROM / D2R - 51.318) < 1e-3);
  for (const yawDeg of [0, 50, 180, -110]) {
    const fwd: V3 = [Math.sin(yawDeg * D2R), 0, Math.cos(yawDeg * D2R)];
    for (let el = -90; el <= 90; el += 0.5) {
      // a card straight ahead of the lens, seen `el` degrees from above (+) or below (-), 6 m away
      const e = el * D2R, d: V3 = [fwd[0] * Math.cos(e) * 6, -Math.sin(e) * 6, fwd[2] * Math.cos(e) * 6];
      const U = leanUp(d, fwd, LEAN_FROM), st = Math.min(1.6, Math.max(1, 6 / Math.max(Math.hypot(d[0], d[2]), 0.5)));
      if (Math.abs(el) <= LEAN_FROM / D2R) assert.deepEqual(U, [0, 1, 0], `${el}°: exactly upright`);
      const n = norm(d), along = U[0] * n[0] + U[1] * n[1] + U[2] * n[2];
      const screen = st * Math.sqrt(Math.max(0, 1 - along * along)); // its height across the line of sight, per metre of card
      assert.ok(Math.abs(screen - 1) < 1e-9, `yaw ${yawDeg}, ${el}°: screen height ${screen.toFixed(6)} of the level view's`);
      if (el > LEAN_FROM / D2R) assert.ok(U[0] * fwd[0] + U[2] * fwd[2] > 0, `${el}°: seen from above it leans away from the lens`);
      if (el < -LEAN_FROM / D2R) assert.ok(U[0] * fwd[0] + U[2] * fwd[2] < 0, `${el}°: seen from below it leans toward it`);
    }
  }
  assert.deepEqual(leanUp([0, -5, 0.1], [0, 0, 1], 0), [0, 1, 0], 'lean off: upright');
});
