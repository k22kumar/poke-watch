// A hero on a test map with the game's own camera at rest behind it (task TW4): what tests/attackaim.test.ts,
// tests/aimdistance.test.ts and scripts/aimmiss.ts share. The hero stands at the origin facing +z; the camera is
// render/rig3d.ts with the hero's outline, so each ray is one the game would send.
import '../setup/physics';
import '../setup/nav';
import { anatomyOf } from '../../src/rules/anatomy';
import { shippedCamera } from '../../src/rules/camera';
import type { Rules } from '../../src/rules/defaults';
import { bodyOf, partnerFootprint } from '../../src/rules/sizing';
import { SPECIES_BY_ID } from '../../src/rules/species';
import type { DeepPartial } from '../../src/core/util';
import { deepMerge } from '../../src/core/util';
import { classOutline } from '../../src/render/framing';
import { aimRayOf } from '../../src/render/hostframe';
import { Rig3D } from '../../src/render/rig3d';
import { rigWorldFor } from '../../src/render/rigworld';
import { createRun, step } from '../../src/sim/run';
import { spawnEnemy } from '../../src/sim/enemies';
import { resolveSpatial } from '../../src/sim/aim';
import { compileMove } from '../../src/sim/moves';
import { BTN, NO_INPUT, freshAimState, type AimRay, type InputFrame, type SimContext, type SimEvent } from '../../src/sim/types';
import { testMap, type Box, type Piece } from './testmaps';

const D2R = Math.PI / 180;
export type V3 = [number, number, number];

/** a run of `species` on a test map of `boxes` and `pieces`, nothing spawning, its only move `move` */
export function aimScene(species: string, move: string, boxes: Box[] = [], rules: DeepPartial<Rules> = {}, half = 40, pieces: Piece[] = []): SimContext {
  const ctx = createRun({ seed: 1, species, ruleOverrides: deepMerge<DeepPartial<Rules>>({ world: { map: testMap(boxes, half, [0, -20], pieces) } }, rules) as never });
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear(); ctx.zones.clear();
  const P = ctx.player;
  P.x = P.px = 0; P.z = P.pz = 0; P.y = P.py = 0; P.facing = 0;
  P.moves.length = 0;
  P.moves.push({ key: move, level: 1, cd: 0, spec: compileMove(ctx.rules, move) });
  ctx.grid.rebuild(ctx.enemies.hi, ctx.enemies.x, ctx.enemies.z, ctx.enemies.alive);
  return ctx;
}

/** the hero becomes `species`: enough for where it aims from and what its camera shows (its stats stay the first one's) */
export function become(ctx: SimContext, species: string): void { ctx.player.species = SPECIES_BY_ID[species]; }

/** the hero back at the origin at rest, facing +z, with `move` ready, and nobody else on the map: one run serves many shots */
export function again(ctx: SimContext, move: string): void {
  const P = ctx.player;
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear(); ctx.zones.clear();
  P.x = P.px = P.z = P.pz = P.y = P.py = 0; P.vx = P.vy = P.vz = 0; P.facing = 0; P.grounded = true;
  P.dashT = P.dashCd = P.rootT = P.iframes = P.kx = P.kz = 0; P.volley = null;
  P.moves[0] = { key: move, level: 1, cd: 0, spec: compileMove(ctx.rules, move) };
  ctx.input = { ...NO_INPUT };
  ctx.grid.rebuild(ctx.enemies.hi, ctx.enemies.x, ctx.enemies.z, ctx.enemies.alive);
}

/** Press once with the crosshair ray `ray` and hold the aim until the attack is over (`ticks` at most). The events, and
 *  which enemies lost health */
export function shoot(ctx: SimContext, ray: AimRay, ticks = 150): { events: SimEvent[]; hurt: number[] } {
  const E = ctx.enemies, hp = Array.from({ length: E.hi }, (_, e) => E.hp[e]), events: SimEvent[] = [];
  for (let k = 0; k < ticks; k++) {
    events.push(...step(ctx, aimInput(ray, k ? 0 : BTN.basic)));
    if (k < 20) continue;
    let live = false;
    for (let i = 0; i < ctx.projectiles.hi && !live; i++) live = ctx.projectiles.alive[i] === 1;
    for (let i = 0; i < ctx.zones.hi && !live; i++) live = ctx.zones.alive[i] === 1;
    if (!live) break;
  }
  return { events, hurt: hp.flatMap((h, e) => (E.hp[e] < h ? [e] : [])) };
}

/** an enemy that stands still with its feet at (x, y, z), `tall` high with body radius `r`, out of its spawn guard */
export function place(ctx: SimContext, x: number, y: number, z: number, tall = 1, r = 0.35): number {
  const E = ctx.enemies, e = spawnEnemy(ctx, 'rattata', x, z);
  E.radius[e] = r; E.tall[e] = tall;
  E.spawnT[e] = 1; E.hp[e] = E.maxHp[e] = 1e6; E.speed[e] = 0; E.dmg[e] = 0;
  moveTo(ctx, e, x, y, z);
  return e;
}
export function moveTo(ctx: SimContext, e: number, x: number, y: number, z: number): void {
  const E = ctx.enemies;
  E.x[e] = E.px[e] = x; E.z[e] = E.pz[e] = z; E.y[e] = E.py[e] = E.hover[e] = y; E.vx[e] = E.vz[e] = 0;
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
}

/** Enemies that hold a pose where they stand (task HB2): their place, facing and walk clock are put back after the enemies' turn in
 *  each tick, so an attack meets the body that the check looked at */
const HELD = new WeakMap<SimContext, Map<number, [x: number, y: number, z: number, facing: number, animT: number]>>();
/** let go of every one of them */
export const release = (ctx: SimContext) => HELD.get(ctx)?.clear();
/** a real `species` with its feet at (x, y, z), its own size, turned to `facing` with `animT` on its walk clock: it holds that */
export function statue(ctx: SimContext, species: string, x: number, y: number, z: number, facing: number, animT: number): number {
  const E = ctx.enemies, e = spawnEnemy(ctx, species, x, z);
  E.spawnT[e] = 1; E.hp[e] = E.maxHp[e] = 1e6; E.speed[e] = 0; E.dmg[e] = 0; E.roles[e] = 0; E.ability[e] = 0;
  let held = HELD.get(ctx);
  if (!held) {
    HELD.set(ctx, held = new Map());
    const all = held, k = ctx.systems.findIndex((s) => s.name === 'enemies');
    if (k < 0) throw new Error('no enemies system');
    ctx.systems.splice(k + 1, 0, { name: 'held', update: () => { for (const [i, p] of all) if (E.alive[i]) { E.x[i] = p[0]; E.y[i] = p[1]; E.z[i] = p[2]; E.facing[i] = p[3]; E.animT[i] = p[4]; } } });
  }
  moveTo(ctx, e, x, y, z);
  E.facing[e] = facing; E.animT[e] = animT;
  held.set(e, [E.x[e], E.y[e], E.z[e], E.facing[e], E.animT[e]]);
  return e;
}

/** the game's camera at rest behind the hero */
export class Eyepiece {
  readonly rig = new Rig3D();
  constructor(readonly ctx: SimContext) { this.rig.x = shippedCamera(); }
  /** the crosshair ray of the view turned to `yaw` (rad, 0 = +z) and `pitch` (degrees, + down) */
  ray(yaw: number, pitch: number): AimRay {
    const { rig, ctx } = this, P = ctx.player, an = anatomyOf(P.species, ctx.rules);
    rig.userPitch = pitch - rig.x.look.neutral;
    rig.snapTo(P.x, P.y, P.z, yaw);
    rig.update({ dt: 1 / 60, x: P.x, y: P.y, z: P.z, grounded: P.grounded, eye: an.eye.up, height: an.height, outline: classOutline(bodyOf(P.species, ctx.rules.size).visualM),
      radius: partnerFootprint(P.species, ctx.rules), lookYaw: 0, lookPitch: 0, probe: rigWorldFor(ctx, ctx.world.model) });
    return aimRayOf(rig.sample(1280, 720));
  }
  /** the view (yaw, pitch) whose crosshair is on `t` */
  on(t: readonly number[]): { yaw: number; pitch: number } {
    const P = this.ctx.player, yaw = Math.atan2(t[0] - P.x, t[2] - P.z);
    let lo = -this.rig.x.look.up, hi = this.rig.x.look.down;
    for (let k = 0; k < 22; k++) {
      const q = (lo + hi) / 2, a = this.ray(yaw, q);
      if (Math.atan2(a.oy - t[1], Math.hypot(t[0] - a.ox, t[2] - a.oz)) / D2R > q) lo = q; else hi = q;
    }
    return { yaw, pitch: (lo + hi) / 2 };
  }
}

export const aimInput = (aim: AimRay, btn = 0): InputFrame => ({ ...NO_INPUT, btn, press: btn, aim, aimX: aim.ox + aim.dx * 10, aimZ: aim.oz + aim.dz * 10, aimDev: 'mouse' });
export const angle = (a: V3, b: V3) => {
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return Math.atan2(Math.hypot(c[0], c[1], c[2]), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / D2R;
};

/** Turn the crosshair from `from` to `to` degrees off the view `c`, along one axis, `inc` degrees at a time: the most the
 *  launch turns for each degree the crosshair does, and where. A jump shows as a large ratio at any step size */
export function turnRatio(ctx: SimContext, eye: Eyepiece, c: { yaw: number; pitch: number }, axis: 'yaw' | 'pitch', from: number, to: number, inc: number): { most: number; at: number } {
  const out = freshAimState(), look = eye.rig.x.look, s = ctx.player.moves[0].spec;
  let u: V3 | null = null, d: V3 | null = null, most = 0, at = 0;
  for (let a = from; a <= to + 1e-9; a += inc) {
    if (axis === 'pitch' && (c.pitch + a < -look.up || c.pitch + a > look.down)) continue;
    const ray = axis === 'yaw' ? eye.ray(c.yaw + a * D2R, c.pitch) : eye.ray(c.yaw, c.pitch + a);
    ctx.input = aimInput(ray);
    resolveSpatial(ctx, s, out);
    const u1: V3 = [out.ux, out.uy, out.uz], d1: V3 = [ray.dx, ray.dy, ray.dz];
    if (u && d) { const q = angle(u1, u) / angle(d1, d); if (q > most) { most = q; at = a; } }
    u = u1; d = d1;
  }
  return { most, at };
}
