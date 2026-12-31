// A chase-camera crosshair for the headless bot (Phase 2B, docs/THIRD_PERSON_IMPLEMENTATION.md §13): the bot sends no
// aim, so neither the replay scenarios' tracks nor the performance gate would reach the spatial aim on their own.
// tests/fixtures/scenarios.ts and scripts/perf-sim.ts (`--aim`) add this ray to the input. It is a measuring device, not
// the bot's behaviour: roadmap Stage 7A gives the bot a real aim.
import { MASK } from '../../src/sim/spatial';
import { worldOf } from '../../src/sim/worldquery';
import { combatFlags, eyePoint } from '../../src/sim/aim';
import { anatomyOf } from '../../src/rules/anatomy';
import { shippedCamera } from '../../src/rules/camera';
import { bodyOf, partnerFootprint } from '../../src/rules/sizing';
import { classOutline } from '../../src/render/framing';
import { Rig3D } from '../../src/render/rig3d';
import { rigWorldFor, type RigWorld } from '../../src/render/rigworld';
import { dcos, dsin } from '../../src/core/detmath';
import type { AimRay, InputFrame, SimContext } from '../../src/sim/types';

/** The crosshair's target, seen from the game's own camera (task TW3-P; docs/CAMERA.md): the shipped rig
 *  (render/rig3d.ts), at rest behind the Pokémon with the target straight ahead, pulled in and kept in view by the world
 *  as in play. So the bot's lens moves with the camera, and no second copy of its rule can go stale. The outline is the
 *  one a Node run assumes (render/framing.ts classOutline).
 *  The rig uses the engine's trigonometry, so the lens is rounded to `GRID` m before the ray is made: the replay hashes
 *  do not depend on the last bits of a machine's sine */
const GRID = 1e-5, PASSES = 7, D2R = Math.PI / 180;
const onGrid = (v: number) => Math.round(v / GRID) * GRID;
const rigs = new WeakMap<SimContext, { rig: Rig3D; world: RigWorld | null }>();
function cameraRay(ctx: SimContext, tx: number, ty: number, tz: number): AimRay {
  const P = ctx.player, an = anatomyOf(P.species, ctx.rules);
  let R = rigs.get(ctx);
  if (!R) { rigs.set(ctx, (R = { rig: new Rig3D(), world: null })); R.rig.x = shippedCamera(); }
  const { rig } = R, probe = (R.world = rigWorldFor(ctx, ctx.world.model, R.world)), neutral = rig.x.look.neutral;
  const outline = classOutline(bodyOf(P.species, ctx.rules.size).visualM), radius = partnerFootprint(P.species, ctx.rules) || an.height / 3;
  const yaw = Math.atan2(tx - P.x, tz - P.z);
  // the lens moves with the view's pitch, so the pitch that puts the crosshair on the target is found by a few passes. Each
  // step is a steady share of the one before, so the rest of the way is taken at once (a big body near its target needs it)
  let want = Math.atan2(P.y + an.eye.up - ty, Math.hypot(tx - P.x, tz - P.z)) / D2R - neutral;
  for (let k = 0, last = 0; k < PASSES; k++) {
    rig.userPitch = want;
    rig.snapTo(P.x, P.y, P.z, yaw);
    rig.update({ dt: 1 / 60, x: P.x, y: P.y, z: P.z, grounded: P.grounded, eye: an.eye.up, height: an.height, outline, radius, lookYaw: 0, lookPitch: 0, probe });
    const by = Math.atan2(rig.eye[1] - ty, Math.hypot(tx - rig.eye[0], tz - rig.eye[2])) / D2R - neutral - want, share = last ? by / last : 0;
    if (k < PASSES - 1) want += share > 0 && share < 0.9 ? by / (1 - share) : by;
    last = by;
  }
  const ex = onGrid(rig.eye[0]), ey = onGrid(rig.eye[1]), ez = onGrid(rig.eye[2]), f = Math.fround;
  let dx = tx - ex, dy = ty - ey, dz = tz - ez;
  // a target past the look's limits: the crosshair stays where the view stops
  if (want < -rig.x.look.up - neutral || want > rig.x.look.down - neutral) [dx, dy, dz] = rig.sample(16, 9).dir.map(onGrid);
  const L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  return { ox: f(ex), oy: f(ey), oz: f(ez), dx: f(dx / L), dy: f(dy / L), dz: f(dz / L), lensPass: 0 };
}

/** the bot's input plus a crosshair ray at the centre of the nearest live enemy within 30 m that the partner can see (the
 *  seam's segmentClear, so a run on physics aims with physics; with the attack cover policy of sim/aim.ts combatFlags: a
 *  player does not aim into a wall, and does aim through a hedge when foliage is not cover), else level along the
 *  partner's facing. Deterministic: it reads sim state only.
 *  With rules.aim.viewSight on (the shipped game) the lens is the game's camera (cameraRay). Off, it is the fixed lens the
 *  old aim rules were measured with: 4.5 m behind, 1.7 m above and 1.25 m to the right of the partner */
const SHOULDER = 1.25;
export function withAim(ctx: SimContext, inp: InputFrame): InputFrame {
  const P = ctx.player;
  const [tx, ty, tz] = crosshairTarget(ctx);
  if (ctx.rules.aim.viewSight) return { ...inp, aim: cameraRay(ctx, tx, ty, tz), aimDev: 'mouse' };
  let fx = tx - P.x, fz = tz - P.z;
  const fl = Math.sqrt(fx * fx + fz * fz) || 1; fx /= fl; fz /= fl;
  const back = 4.5, up = 1.7;
  const ex = P.x - fx * back + fz * SHOULDER, ey = P.y + up, ez = P.z - fz * back - fx * SHOULDER;
  const dx = tx - ex, dy = ty - ey, dz = tz - ez, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, f = Math.fround;
  return { ...inp, aim: { ox: f(ex), oy: f(ey), oz: f(ez), dx: f(dx / L), dy: f(dy / L), dz: f(dz / L) }, aimDev: 'mouse' };
}

/** the point withAim's crosshair looks at: the centre of the nearest live enemy within 30 m the partner can see, else
 *  20 m along its facing at eye height */
export function crosshairTarget(ctx: SimContext): [number, number, number] {
  const P = ctx.player, E = ctx.enemies;
  let best = -1, bd = 900;
  const cf = combatFlags(ctx), W = worldOf(ctx), view = ctx.rules.aim.viewSight;
  const sy = view ? eyePoint(ctx, 0, 0).ay : P.y + 0.7;
  for (let i = 0; i < E.hi; i++) {
    if (!E.alive[i]) continue;
    const d = (E.x[i] - P.x) ** 2 + (E.z[i] - P.z) ** 2;
    if (d >= bd || !W.segmentClear(P.x, sy, P.z, E.x[i], E.y[i] + E.tall[i] / 2, E.z[i], MASK.los, cf)) continue;
    bd = d; best = i;
  }
  const tx = best >= 0 ? E.x[best] : P.x + dsin(P.facing) * 20, tz = best >= 0 ? E.z[best] : P.z + dcos(P.facing) * 20;
  const ty = best >= 0 ? E.y[best] + E.tall[best] / 2 : P.y + 1.7;
  return [tx, ty, tz];
}
