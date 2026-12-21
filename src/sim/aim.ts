// Spatial aim (Phase 2B; docs/THIRD_PERSON_IMPLEMENTATION.md §13). The chase camera sends its crosshair ray as input
// (InputFrame.aim); the sim, never the renderer, decides what it means:
//
//   1. camera trace  the ray, from where it passes the partner's chest plane (so nothing between the lens and the
//                    Pokémon counts), out to rules.aim.sightRange: the first world solid, enemy or body it meets is the
//                    aim point T (with nothing there, T is the ray's end: firing into empty space)
//   2. muzzle        M = the partner's feet + up × its class height, + fwd × its footprint along the ray's heading
//                    (rules.aim.muzzle, overridden per archetype or move key by rules.aim.muzzleBy). A wall between the
//                    body's axis and M (a corner inside the body's own reach) puts M back on the axis. R2 (pole safety):
//                    past rules.aim.muzzleFadeDeg of ray pitch the forward offset shrinks with the
//                    ray's horizontal fraction, to 0 straight up or down, so M is continuous across the pole
//   3. launch        u = (T − M) / |T − M|; an aim point within rules.aim.convergeMin of M, or behind it, fires along the
//                    crosshair ray instead
//   4. obstruction   the shot's own volume swept from M toward T: the first contact that would stop it (the world, or
//                    the actor that uses up its pierce) before T, when it is not what the crosshair is on, is reported as
//                    `blocked` with its point, the same answer the shot will meet in flight
//
// Beams (Phase 2C, §14) resolve the same way: the same camera trace, muzzle and launch direction, with the beam's length
// (range × area) as the reach and its own world radius (rules.aim.beamWorldRadius); moves.ts beam3D casts it.
// Every trace here and in the shots and beams uses one cover policy (combatFlags): foliage is open unless
// rules.aim.foliageCover, and wall props end at their measured tops (R1b; sim/spatial.ts header).
//
// CL, behind rules.aim.viewSight (docs/WORLDGEN3D.md Q15c, CL-Q3, CL-Q10, CL-Q11, CL-Q13; superseded for the player's
// shots by D51, below; kept for the hero bots at Stage 7A, CL-Q12): the shot
// launches from the partner's anatomical eye (src/rules/anatomy.ts; eyePoint below) instead of the muzzle, and the
// camera trace starts where the ray passes the eye's plane. Step 4's sweep from the eye, which never skips the world,
// is then the line-of-sight check and the HUD's `blocked`: "what you see is what you can hit". eyeSees is the
// information gate's query (CL-Q7), for the renderer; nothing in the tick calls it.
//
// The crosshair's line, behind rules.aim.crosshairLine (D51, owner 2026-12-07: "if I can see the target i should be able
// to shoot from player perspective"; task AC; SHIPPED_RULES sets it, and it wins over viewSight): the player's aimed
// attacks land where the camera sees. The shot starts on the crosshair's line where it passes the eye's plane S (the
// camera trace's start under viewSight) and flies along the line, so the launch direction is the ray's and it meets the
// world where the crosshair does (rules.aim.worldRadius and beamWorldRadius are 0). The frame shows what the line meets
// from the lens on, so two rules close the trace's skip (CL-Q13, I1a D6, ROADMAP F59) for shots (decided by AC, D10):
//   - between the lens (the ray's origin) and S, a world solid on the line stops the shot unless it is a prop the camera
//     dissolves there (physics' lensPasses, the rig's own rule: render/rigworld.ts). The crosshair then rests on that
//     solid: it is T, and the shot starts just short of it (rules.aim.lineBack) and meets it. On the tile World (frozen,
//     D8) no prop is passed;
//   - from S on, the shot's own sweep never skips, so a solid that contains S (a prop the camera dissolved included) stops
//     the shot at S, and the HUD shows it blocked.
// What stops it after that is what the crosshair rests on (T) or, before T, another body the shot's volume meets:
// `blocked`, the HUD's red crosshair, from the same sweep as the shot. Step 2's muzzle and step 3's convergence play no
// part. The hero bots keep the eye path (CL-Q12, ROADMAP F275). Where the attack is drawn from is presentation
// (render/shotdraw.ts: from the anatomy table's mouth onto the line).
//
// Nothing here bends the aim toward an enemy (no magnetism) or leads a moving one: the shot goes where the crosshair is.
// The bot and the fixed views send no ray and stay on moves.ts's planar path (magnetism, lead), as every checksum set
// expects. Allocation-free: callers own the AimState, the contact lists and queries are module scratch.

import { Contacts, MASK, QF, RayHit, SK, SK_WORLD, spatialQuery, sweep } from './spatial';
import { anatomyOf } from '../rules/anatomy';
import { partnerFootprint, partnerHeight, partnerRadius } from '../rules/sizing';
import { dcos, dhypot, dsin } from '../core/detmath';
import type { AimState, MoveSpec, SimContext } from './types';
import { worldOf } from './worldquery';

const CAM = new Contacts(32), MUZ = new Contacts(32);
/** the camera trace: what the crosshair can rest on (every actor reported in order; held bodies are skipped below). Off
 *  the map is not a surface: a crosshair over the edge is on empty space (the shot itself still ends at the bounds) */
const CAMQ = spatialQuery({ mask: MASK.camera & ~SK.bounds, block: SK.enemy | SK.body, pierce: Infinity, selfKind: SK.player, selfId: 0, flags: QF.skipInitialWorld });
/** the muzzle trace: the shot's own volume (radius set per call) */
const MUZQ = spatialQuery({ mask: MASK.shot, block: SK.enemy | SK.body, pierce: Infinity, selfKind: SK.player, selfId: 0 });

/** the query flags of every player attack trace (camera, muzzle, shot flight, beam, device assist, the aimbot): foliage
 *  is open air unless the rules make it cover (rules.aim.foliageCover, the Phase 2B behaviour), and a wall prop is solid
 *  only up to its measured top (R1b wall tops), so a shot that clears a fence, a boulder or a canopy passes over it
 *  (sim/spatial.ts QF.tops) */
export function combatFlags(ctx: SimContext): number {
  return (ctx.rules.aim.foliageCover ? 0 : QF.foliage) | QF.tops;
}

/** a beam's length from its muzzle: the move's range × the partner's area multiplier (the planar beam's length) */
export function beamLength(ctx: SimContext, s: MoveSpec): number {
  return s.range * ctx.player.derived.area;
}

/** true when this cast takes the spatial path: a crosshair ray, a player-aimed cast and a migrated archetype */
export function spatialFor(ctx: SimContext, s: MoveSpec, manual: boolean, basic: boolean): boolean {
  const R = ctx.rules.aim, mode = ctx.rules.combat.mode;
  if (!ctx.input.aim || !manual || mode === 'auto' || (basic && mode === 'assist')) return false;
  return R.archetypes.includes(s.archetype);
}

/** the muzzle fractions for a move: its key's override, else its archetype's, else rules.aim.muzzle */
function muzzleOf(ctx: SimContext, s: MoveSpec): { up: number; fwd: number } {
  const R = ctx.rules.aim, by = R.muzzleBy[s.key] ?? R.muzzleBy[s.archetype];
  return by ? { up: by.up ?? R.muzzle.up, fwd: by.fwd ?? R.muzzle.fwd } : R.muzzle;
}

/** Phase 3 device assistance (rules.aim.assist `los`): whether the partner's chest (its muzzle height for this move, on
 *  its centre) sees enemy e's centre, under the attack cover policy. An enemy behind cover cannot bend a planar aim */
export function assistSees(ctx: SimContext, s: MoveSpec, e: number): boolean {
  const P = ctx.player, E = ctx.enemies, W = worldOf(ctx);
  const up = partnerHeight(P.species, ctx.rules) * muzzleOf(ctx, s).up;
  return W.segmentClear(P.x, P.y + up, P.z, E.x[e], E.y[e] + E.tall[e] / 2, E.z[e], MASK.los, combatFlags(ctx));
}

/** the distance a spatial shot of this move flies from its muzzle (the legacy flight of the same move) */
export function shotReach(ctx: SimContext, s: MoveSpec): number {
  return s.range * ctx.rules.aim.reachMult + s.speed * ctx.rules.aim.reachPad;
}

/** R2: the horizontal fraction of the ray (cos of its pitch) below which the muzzle offset fades (rules.aim.muzzleFadeDeg) */
function muzzleFadeHl(ctx: SimContext): number {
  const deg = ctx.rules.aim.muzzleFadeDeg;
  return dcos((deg < 0 ? 0 : deg > 89.9 ? 89.9 : deg) * (Math.PI / 180));
}

/** The horizontal heading (unit x, z, written to HEAD) that the planar side of a spatial cast uses (facing, knockback,
 *  the beam's ground paint) for launch direction (ux, uz): its own heading; a launch straight up or down (no horizontal
 *  part) takes the crosshair ray's heading (R2 pole-safe aim), and only a ray that is itself vertical, which the
 *  pitch clamp never sends, the partner's facing */
export const HEAD = { x: 0, z: 1 };
export function launchHeading(ctx: SimContext, ux: number, uz: number): void {
  const hl = dhypot(ux, uz);
  if (hl > 1e-6) { HEAD.x = ux / hl; HEAD.z = uz / hl; return; }
  const ray = ctx.input.aim;
  if (ray) {
    const rl = dhypot(ray.dx, ray.dz);
    if (rl > 1e-6) { HEAD.x = ray.dx / rl; HEAD.z = ray.dz / rl; return; }
  }
  const f = ctx.player.facing;
  HEAD.x = dsin(f); HEAD.z = dcos(f);
}

/** CL-Q3: the world kinds that stop the eye's vertical pull-back (a solid over the body) */
const OVER = SK.wall | SK.deck | SK.terrain;
const UPHIT = new RayHit();
/** the crosshair's line between the lens and the eye's plane (D51): the first world solid there the camera does not dissolve */
const LENSHIT = new RayHit();
/** how many dissolved props the lens-side check passes before it takes the next one as solid */
const LENS_PROPS = 8;
/** the shot's world kinds (MASK.shot's world part, the map edge left out: the lens never stands past it) */
const LINE_WORLD = SK_WORLD & ~SK.bounds;

/** D51: the first world solid on the crosshair ray (unit dx, dy, dz) between its origin and `len`, passing the props the
 *  3D rig's lens passes (and the scene dissolves) on Rapier. Writes LENSHIT; false when the way is clear */
function lensSideSolid(ctx: SimContext, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number, cf: number): boolean {
  const W = worldOf(ctx), phys = ctx.physics?.physics ?? null;
  let t0 = 0, flags = cf;
  for (let k = 0; k <= LENS_PROPS; k++) {
    if (!W.raycast(ox + dx * t0, oy + dy * t0, oz + dz * t0, dx, dy, dz, len - t0, LINE_WORLD, LENSHIT, 0, 0, flags)) return false;
    LENSHIT.t += t0;
    if (!phys || k === LENS_PROPS || ctx.input.aim?.lensPass === 0 || !phys.lensPasses(LENSHIT.id)) return true;
    // a prop the camera dissolves: go on from just inside it, skipping what contains that point
    t0 = LENSHIT.t + 1e-3; flags = cf | QF.skipInitialWorld;
    if (t0 >= len) return false;
  }
  return true;
}
/** how far above the feet the vertical pull-back's ray starts (m): off the floor the feet rest on */
const UP_LIFT = 0.01;

/** The partner's eye point (CL-Q3), written to `out`: its feet + the anatomy table's `eye.up`, + `eye.fwd` (capped at
 *  the footprint radius) along the horizontal heading (hx, hz). A solid over the body below the eye (a low overhang, a
 *  deck underside) pulls the eye down to rules.aim.eyeGap under it; a wall between the body's axis and the eye puts it
 *  back on the axis. `ax, ay, az`: the axis point at the eye's height. Reads the world, changes nothing */
export const EYE = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 };
export function eyePoint(ctx: SimContext, hx: number, hz: number, out = EYE): typeof EYE {
  const P = ctx.player, W = worldOf(ctx), sp = P.species, an = anatomyOf(sp, ctx.rules), cf = combatFlags(ctx);
  const foot = partnerFootprint(sp, ctx.rules) || partnerRadius(sp, ctx.rules);
  let up = an.eye.up;
  const fwd = an.eye.fwd < foot ? an.eye.fwd : foot;
  if (up > UP_LIFT && W.raycast(P.x, P.y + UP_LIFT, P.z, 0, 1, 0, up - UP_LIFT, OVER, UPHIT, 0, 0, cf)) {
    const y = UP_LIFT + UPHIT.t - ctx.rules.aim.eyeGap;
    up = y > 0 ? y : 0;
  }
  out.ax = P.x; out.ay = P.y + up; out.az = P.z;
  out.x = P.x + hx * fwd; out.y = out.ay; out.z = P.z + hz * fwd;
  if (fwd > 0 && !W.segmentClear(out.ax, out.ay, out.az, out.x, out.y, out.z, MASK.los, cf)) { out.x = out.ax; out.z = out.az; }
  return out;
}

/** The horizontal heading the muzzle and the eye are offset along, for a unit ray (dx, dy, dz), written to HDG: the
 *  ray's own heading, shortened past rules.aim.muzzleFadeDeg (R2, pole-safe: linear in the horizontal fraction, 0 straight
 *  up or down). One rule for the shot's launch point and the information gate's eye (CL-Q7) */
export const HDG = { x: 0, z: 0 };
export function aimHeading(ctx: SimContext, dx: number, dz: number): typeof HDG {
  const hl = dhypot(dx, dz);
  const h0 = muzzleFadeHl(ctx);
  HDG.x = hl >= h0 ? dx / hl : dx / h0; HDG.z = hl >= h0 ? dz / hl : dz / h0;
  return HDG;
}

/** CL-Q7: the eye the information gate sees from this frame, written to `out`: eyePoint along the crosshair ray's
 *  heading by the same rule as the shot (aimHeading), or along the partner's facing with no usable ray. Compute it once
 *  per frame and pass it to eyeSeesPoint / eyeSeesEnemy. Costs one upward ray and one wall check (sim queries), at most */
export const FRAME_EYE = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 };
export function frameEye(ctx: SimContext, out = FRAME_EYE): typeof EYE {
  const ray = ctx.input.aim, P = ctx.player;
  if (ray) {
    const L = Math.sqrt(ray.dx * ray.dx + ray.dy * ray.dy + ray.dz * ray.dz);
    if (L > 1e-6) {
      const h = aimHeading(ctx, ray.dx / L, ray.dz / L);
      if (h.x !== 0 || h.z !== 0) return eyePoint(ctx, h.x, h.z, out);
    }
  }
  return eyePoint(ctx, dsin(P.facing), dcos(P.facing), out);
}
/** CL-Q7, the information gate's query: does the eye `e` (frameEye) see the point (x, y, z)? A deterministic pure
 *  function of the sim state for the renderer: not part of the tick or the replay hash. Same sight test as the shot check
 *  (segmentClear, the attack cover policy): one query */
export function eyeSeesPoint(ctx: SimContext, e: { x: number; y: number; z: number }, x: number, y: number, z: number): boolean {
  return worldOf(ctx).segmentClear(e.x, e.y, e.z, x, y, z, MASK.los, combatFlags(ctx));
}
/** CL-Q7: does the eye `e` (frameEye) see live enemy i? Seen when either sample, its top or its centre, is visible: one
 *  or two queries. Partial visibility is ROADMAP F90 */
export function eyeSeesEnemy(ctx: SimContext, e: { x: number; y: number; z: number }, i: number): boolean {
  const E = ctx.enemies;
  return eyeSeesPoint(ctx, e, E.x[i], E.y[i] + E.tall[i], E.z[i]) || eyeSeesPoint(ctx, e, E.x[i], E.y[i] + E.tall[i] / 2, E.z[i]);
}

/** a body the partner is holding: its own shots pass it (effects.ts effectOnBody) */
const held = (ctx: SimContext, kind: number, id: number) => kind === SK.body && ctx.bodies.holdT[id] > 0;

/**
 * Resolve the spatial aim of move `s` for the player from ctx.input.aim into `out` (§ steps 1-4 above). Returns false
 * (out.on = false) when the input has no usable ray. Reads the world and the actors as they are now; changes nothing.
 */
export function resolveSpatial(ctx: SimContext, s: MoveSpec, out: AimState): boolean {
  out.on = false;
  const ray = ctx.input.aim, P = ctx.player, W = worldOf(ctx), R = ctx.rules.aim;
  if (!ray) return false;
  let dx = ray.dx, dy = ray.dy, dz = ray.dz;
  const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (!(L > 1e-6) || !Number.isFinite(ray.ox + ray.oy + ray.oz)) return false;
  dx /= L; dy /= L; dz /= L;

  // 2. the muzzle, on the ray's heading. R2: the full offset up to the fade pitch (hl ≥ h0, the pre-R2 expression), then
  // (dx, dz) / h0: linear in the horizontal fraction hl, 0 at the pole, no division by a vanishing hl and no facing
  const sp = P.species, m = muzzleOf(ctx, s);
  const up = partnerHeight(sp, ctx.rules) * m.up, fwd = (partnerFootprint(sp, ctx.rules) || partnerRadius(sp, ctx.rules)) * m.fwd;
  const hd = aimHeading(ctx, dx, dz), hx = hd.x, hz = hd.z;
  let cx = P.x, cy = P.y + up, cz = P.z;
  let mx = cx + hx * fwd, my = cy, mz = cz + hz * fwd;
  const cf = combatFlags(ctx);
  if (R.crosshairLine) return resolveLine(ctx, s, out, dx, dy, dz, hx, hz, cf);
  if (R.viewSight) {
    // CL-Q10, CL-Q13: the eye is the launch point and the trace starts at its plane
    const e = eyePoint(ctx, hx, hz);
    mx = cx = e.x; my = cy = e.y; mz = cz = e.z;
  } else if (!W.segmentClear(cx, cy, cz, mx, my, mz, MASK.los, cf)) { mx = cx; my = cy; mz = cz; }

  // 1. the camera trace, from the chest plane out (the eye's plane under rules.aim.viewSight)
  const vx0 = cx - ray.ox, vy0 = cy - ray.oy, vz0 = cz - ray.oz;
  let t0 = vx0 * dx + vy0 * dy + vz0 * dz;
  if (!(t0 > 0)) t0 = 0;
  const sx = ray.ox + dx * t0, sy = ray.oy + dy * t0, sz = ray.oz + dz * t0;
  CAMQ.flags = QF.skipInitialWorld | cf;
  sweep(ctx, sx, sy, sz, dx, dy, dz, R.sightRange, CAMQ, CAM);
  let tx = sx + dx * R.sightRange, ty = sy + dy * R.sightRange, tz = sz + dz * R.sightRange, kind = 0, id = -1;
  for (let k = 0; k < CAM.n; k++) {
    const kk = CAM.kind[k];
    if (!(kk & SK_WORLD) && held(ctx, kk, CAM.id[k])) continue;
    tx = CAM.x[k]; ty = CAM.y[k]; tz = CAM.z[k]; kind = kk; id = CAM.id[k];
    break;
  }

  // 3. the launch direction
  let ux = tx - mx, uy = ty - my, uz = tz - mz;
  const dist = Math.sqrt(ux * ux + uy * uy + uz * uz);
  if (dist < R.convergeMin || ux * dx + uy * dy + uz * dz <= 0) { ux = dx; uy = dy; uz = dz; }
  else { ux /= dist; uy /= dist; uz /= dist; }

  // 4. obstruction: the shot's (or beam's) own sweep toward T, with the move's pierce
  const beam = s.archetype === 'beam', reach = beam ? beamLength(ctx, s) : shotReach(ctx, s);
  MUZQ.actorR = s.radius; MUZQ.actorH = s.radius; MUZQ.worldR = beam ? R.beamWorldRadius : R.worldRadius; MUZQ.flags = cf;
  sweep(ctx, mx, my, mz, ux, uy, uz, dist, MUZQ, MUZ);
  let blocked = false, bk = 0, bx = 0, by = 0, bz = 0, pierce = s.pierce < 0 ? Infinity : s.pierce;
  for (let k = 0; k < MUZ.n; k++) {
    const kk = MUZ.kind[k], ki = MUZ.id[k];
    if (kk & SK_WORLD) {
      // the surface the crosshair is on ends the trace at T itself: not an obstruction
      if (MUZ.t[k] < dist - 1e-3 && !(kk === kind && ki === id && MUZ.t[k] > dist - 0.05)) { blocked = true; bk = kk; bx = MUZ.x[k]; by = MUZ.y[k]; bz = MUZ.z[k]; }
      break;
    }
    if (held(ctx, kk, ki)) continue;
    if (kk === kind && ki === id) break; // the crosshair's own target: reached
    if (!(pierce > 0)) { blocked = true; bk = kk; bx = MUZ.x[k]; by = MUZ.y[k]; bz = MUZ.z[k]; break; }
    pierce--;
  }

  out.on = true;
  out.ox = mx; out.oy = my; out.oz = mz; out.eye = R.viewSight; out.line = false;
  out.tx = tx; out.ty = ty; out.tz = tz; out.hitKind = kind; out.hitId = id;
  out.ux = ux; out.uy = uy; out.uz = uz;
  out.blocked = blocked; out.blockKind = bk; out.bx = bx; out.by = by; out.bz = bz;
  out.reach = reach; out.dist = dist;
  return true;
}

/** D51, rules.aim.crosshairLine (the header's "The crosshair's line"): resolveSpatial for an attack that flies along the
 *  crosshair's line (unit dx, dy, dz); (hx, hz) is the eye's heading (aimHeading) */
function resolveLine(ctx: SimContext, s: MoveSpec, out: AimState, dx: number, dy: number, dz: number, hx: number, hz: number, cf: number): boolean {
  const ray = ctx.input.aim!, R = ctx.rules.aim;
  // S: where the line passes the eye's plane (the plane through the eye, square to the line)
  const e = eyePoint(ctx, hx, hz);
  let t0 = (e.x - ray.ox) * dx + (e.y - ray.oy) * dy + (e.z - ray.oz) * dz;
  if (!(t0 > 0)) t0 = 0;
  let sx = ray.ox + dx * t0, sy = ray.oy + dy * t0, sz = ray.oz + dz * t0;
  let tx: number, ty: number, tz: number, kind = 0, id = -1;
  if (t0 > 0 && lensSideSolid(ctx, ray.ox, ray.oy, ray.oz, dx, dy, dz, t0, cf)) {
    // a solid the frame shows on the line before the eye's plane: the crosshair is on it, and the shot meets it
    tx = LENSHIT.x; ty = LENSHIT.y; tz = LENSHIT.z; kind = LENSHIT.kind; id = LENSHIT.id;
    const back = LENSHIT.t < R.lineBack ? LENSHIT.t : R.lineBack;
    sx = tx - dx * back; sy = ty - dy * back; sz = tz - dz * back;
  } else {
    // 1. the camera trace from S (as under viewSight, with the skip: it moves only T; the shot's sweep below has none)
    CAMQ.flags = QF.skipInitialWorld | cf;
    sweep(ctx, sx, sy, sz, dx, dy, dz, R.sightRange, CAMQ, CAM);
    tx = sx + dx * R.sightRange; ty = sy + dy * R.sightRange; tz = sz + dz * R.sightRange;
    for (let k = 0; k < CAM.n; k++) {
      const kk = CAM.kind[k];
      if (!(kk & SK_WORLD) && held(ctx, kk, CAM.id[k])) continue;
      tx = CAM.x[k]; ty = CAM.y[k]; tz = CAM.z[k]; kind = kk; id = CAM.id[k];
      break;
    }
  }
  const ux = tx - sx, uy = ty - sy, uz = tz - sz, dist = Math.sqrt(ux * ux + uy * uy + uz * uz);

  // the shot's own sweep along the line, from S to T, with the move's pierce and no skip: what stops it before T
  const beam = s.archetype === 'beam', reach = beam ? beamLength(ctx, s) : shotReach(ctx, s);
  MUZQ.actorR = s.radius; MUZQ.actorH = s.radius; MUZQ.worldR = beam ? R.beamWorldRadius : R.worldRadius; MUZQ.flags = cf;
  sweep(ctx, sx, sy, sz, dx, dy, dz, dist, MUZQ, MUZ);
  let blocked = false, bk = 0, bx = 0, by = 0, bz = 0, pierce = s.pierce < 0 ? Infinity : s.pierce;
  for (let k = 0; k < MUZ.n; k++) {
    const kk = MUZ.kind[k], ki = MUZ.id[k];
    if (kk & SK_WORLD) {
      if (MUZ.t[k] < dist - 1e-3 && !(kk === kind && ki === id && MUZ.t[k] > dist - 0.05)) { blocked = true; bk = kk; bx = MUZ.x[k]; by = MUZ.y[k]; bz = MUZ.z[k]; }
      break;
    }
    if (held(ctx, kk, ki)) continue;
    if (kk === kind && ki === id) break;
    if (!(pierce > 0)) { blocked = true; bk = kk; bx = MUZ.x[k]; by = MUZ.y[k]; bz = MUZ.z[k]; break; }
    pierce--;
  }

  out.on = true;
  out.ox = sx; out.oy = sy; out.oz = sz; out.eye = false; out.line = true;
  out.tx = tx; out.ty = ty; out.tz = tz; out.hitKind = kind; out.hitId = id;
  out.ux = dx; out.uy = dy; out.uz = dz;
  out.blocked = blocked; out.blockKind = bk; out.bx = bx; out.by = by; out.bz = bz;
  out.reach = reach; out.dist = dist;
  return true;
}
