// Where an aimed attack leaves from and where it goes (task TW4; D53 items 5 and 6, D66, D70; docs/THIRD_PERSON.md
// "Aiming and attacks"). The camera sends its crosshair ray as input (InputFrame.aim); the sim, never the renderer,
// decides what it means:
//
//   1. the origin   O = the body part the move leaves from (rules.aim.needs → the anatomy table's named origins,
//                   src/rules/anatomy.ts), ahead of the Pokémon along the ray's heading. A solid over the body pulls O down
//                   under it; a wall between the body's middle line and O puts O back on the middle line. Past
//                   rules.aim.muzzleFadeDeg of ray pitch the forward and side offsets shrink with the ray's horizontal
//                   fraction, to 0 straight up or down, so O is continuous across the pole (R2)
//   2. the line     the crosshair's line, from where it passes O's plane (nothing between the lens and the Pokémon counts)
//                   out to rules.aim.sightRange: the first world solid or body it meets is what the crosshair rests on
//   3. the distance how far along that line the aim point T stands ("The aim distance", below). T never leaves the line
//   4. the launch   u = (T − O) / |T − O|: the attack flies straight from O to T. Never nearer than rules.aim.convergeMin
//
// What the attack meets on the way, and so what the crosshair shows, is src/sim/attackcheck.ts: the attack and the
// crosshair ask the same functions. One rule for every kind of move, for the player and, when they aim, the hero bots
// (F275: the eye launch they were to keep went with D51's line; the reason for it, that the player's shot started beside
// the Pokémon, is gone).
//
// Which enemies count (`enemyCounts`; D66 item 1, the owner: "An enemy my Pokémon can't see never changes the
// crosshair"): the Pokémon's eye sees a point of its body past everything that blocks SIGHT, so leaves and tall grass hide
// it, and the player's picture shows one, by the same test from the lens (from the Pokémon's plane on: what stands between
// the camera and the Pokémon is drawn see-through). An enemy that does not count changes nothing before the attack meets
// it: not T, not the launch, not the crosshair, not the target of a homing shot. The attack still hits it.
//
// The aim distance (D66 item 2, D70). The attack leaves the body, below the crosshair's line, so it crosses the line only
// at T. With T on the far background, a shot aimed just ahead of a runner passes under it. So an enemy near the crosshair
// gives T its distance. Distances are blended as `lean`, the angle between the launch and the line (tan lean = p / distance,
// p = how far O stands from the line): it is what the player sees turn. Each enemy has a gap (the angle between the line and
// its body) and claims a lean:
//   - its own while the crosshair is on it, and while the player may be leading it (rules.aim.distance.leadSpeed); then
//     down to the background's, slowly for a far enemy (`turn`) and within `fade` degrees for a near one;
//   - less where something farther is nearer to the crosshair, an enemy or a rock: halfway between the two the claim passes
//     to that one's lean;
//   - but beside its own edge a nearer enemy gives way only as fast as the limit lets it, so nothing jumps when the crosshair
//     leaves it.
// The largest claim is the lean. The limit is rules.aim.distance.turnMost: the launch turns at most that many degrees while
// the crosshair turns one. Over a nearer enemy's head the two turns work against each other and the lean may change fast;
// under it they add up and it may not. So what is under the crosshair decides alone, except in a narrow band beside a much
// nearer enemy. The rule moves T along the line only: no magnetism, no lead, no pull toward the enemy; a shot in the air
// never changes its path.
// Steps remain where the picture itself has one: an edge of the world, an enemy that comes out from behind it.
//
// Every trace uses one cover policy for attacks (combatFlags): foliage is open unless rules.aim.foliageCover, and wall
// props end at their measured tops (R1b; sim/spatial.ts header). The bot and the fixed views send no ray and stay on
// moves.ts's planar path. Callers own the AimState; lists and queries are module scratch, as large as the pools. Reads the world
// and the actors as they are now; changes nothing.

import { Contacts, MASK, QF, RayHit, SK, SK_WORLD, spatialQuery, sweep } from './spatial';
import { anatomyOf } from '../rules/anatomy';
import { needsOf } from '../rules/moveneeds';
import { partnerFootprint, partnerRadius } from '../rules/sizing';
import { datan2, dcos, dhypot, dsin } from '../core/detmath';
import type { AimState, MoveSpec, SimContext } from './types';
import { tpl } from './bodies';
import { AT, CYL, PIECE, WAY_T, bodyFrom, enterPiece, loadBody, wayTo } from './hitbody';
import { worldOf } from './worldquery';

const CAM = new Contacts(32);
/** what the crosshair can rest on beside the enemies that count: the world (off the map is not a surface: a crosshair over
 *  the edge is on empty space) and the bodies */
const CAMQ = spatialQuery({ mask: (SK_WORLD & ~SK.bounds) | SK.body, block: SK.body, pierce: Infinity, selfKind: SK.player, selfId: 0, flags: QF.skipInitialWorld });

/** the query flags of every player attack trace (camera, shot flight, beam, the check, the aimbot): foliage is open air
 *  unless the rules make it cover (rules.aim.foliageCover, the Phase 2B behaviour), and a wall prop is solid only up to its
 *  measured top (R1b wall tops), so a shot that clears a fence, a boulder or a canopy passes over it (sim/spatial.ts
 *  QF.tops) */
export function combatFlags(ctx: SimContext): number {
  return (ctx.rules.aim.foliageCover ? 0 : QF.foliage) | QF.tops;
}

/** a beam's length from its origin: the move's range × the partner's area multiplier (the planar beam's length) */
export function beamLength(ctx: SimContext, s: MoveSpec): number {
  return s.range * ctx.player.derived.area;
}

/** true when this cast takes the aimed path: a crosshair ray, a player-aimed cast and a kind of move on it */
export function spatialFor(ctx: SimContext, s: MoveSpec, manual: boolean, basic: boolean): boolean {
  return aimedByRay(ctx, manual, basic) && ctx.rules.aim.archetypes.includes(s.archetype);
}
/** a crosshair ray and a cast the player aims, whatever its kind */
export function aimedByRay(ctx: SimContext, manual: boolean, basic: boolean): boolean {
  const mode = ctx.rules.combat.mode;
  return !(!ctx.input.aim || !manual || mode === 'auto' || (basic && mode === 'assist'));
}

/** the distance a shot of this move flies from its origin (the planar flight of the same move) */
export function shotReach(ctx: SimContext, s: MoveSpec): number {
  return s.range * ctx.rules.aim.reachMult + s.speed * ctx.rules.aim.reachPad;
}

/** R2: the horizontal fraction of the ray (cos of its pitch) below which the origin's offsets fade (rules.aim.muzzleFadeDeg) */
function muzzleFadeHl(ctx: SimContext): number {
  const deg = ctx.rules.aim.muzzleFadeDeg;
  return dcos((deg < 0 ? 0 : deg > 89.9 ? 89.9 : deg) * (Math.PI / 180));
}

/** The horizontal heading (unit x, z, written to HEAD) that the planar side of an aimed cast uses (facing, knockback, a
 *  beam's ground paint, a dash) for launch direction (ux, uz): its own heading; a launch straight up or down (no horizontal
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

// ------------------------------------------------------------------------------------------- points on the body

/** the world kinds that pull a point on the body down (a solid over it) */
const OVER = SK.wall | SK.deck | SK.terrain;
const HIT = new RayHit();
/** how far above the feet the vertical pull-back's ray starts (m): off the floor the feet rest on */
const UP_LIFT = 0.01;

export interface BodyAt { x: number; y: number; z: number; ax: number; ay: number; az: number }

/** The point `up` m above the partner's feet, `fwd` m along the heading (hx, hz) and `side` m to its right (both capped at
 *  the footprint radius), written to `out`. A solid over the body below that height (a low overhang, a deck's underside)
 *  pulls it down to rules.aim.eyeGap under the solid; a wall between the body's middle line and the point puts it back on
 *  the middle line. `ax, ay, az`: the middle line at the point's height. The heading may be shorter than 1 (aimHeading) */
function bodyPoint(ctx: SimContext, up: number, fwd: number, side: number, hx: number, hz: number, out: BodyAt): BodyAt {
  const P = ctx.player, W = worldOf(ctx), cf = combatFlags(ctx);
  const foot = partnerFootprint(P.species, ctx.rules) || partnerRadius(P.species, ctx.rules);
  if (fwd > foot) fwd = foot;
  if (side > foot) side = foot; else if (side < -foot) side = -foot;
  if (up > UP_LIFT && W.raycast(P.x, P.y + UP_LIFT, P.z, 0, 1, 0, up - UP_LIFT, OVER, HIT, 0, 0, cf)) {
    const y = UP_LIFT + HIT.t - ctx.rules.aim.eyeGap;
    up = y > 0 ? y : 0;
  }
  out.ax = P.x; out.ay = P.y + up; out.az = P.z;
  // the right of a heading (x, z) is (−z, x)
  out.x = P.x + hx * fwd - hz * side; out.y = out.ay; out.z = P.z + hz * fwd + hx * side;
  if ((fwd !== 0 || side !== 0) && !W.segmentClear(out.ax, out.ay, out.az, out.x, out.y, out.z, MASK.los, cf)) { out.x = out.ax; out.z = out.az; }
  return out;
}

/** The partner's eye point (CL-Q3) along the horizontal heading (hx, hz): the anatomy table's `eye`, with bodyPoint's
 *  pull-backs */
export const EYE: BodyAt = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 };
export function eyePoint(ctx: SimContext, hx: number, hz: number, out = EYE): BodyAt {
  const e = anatomyOf(ctx.player.species, ctx.rules).eye;
  return bodyPoint(ctx, e.up, e.fwd, 0, hx, hz, out);
}

/** Where move `s` leaves the partner's body (the header's step 1) along the horizontal heading (hx, hz) */
export const ORIGIN: BodyAt = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 };
export function originPoint(ctx: SimContext, s: { key: string; archetype: string }, hx: number, hz: number, out = ORIGIN): BodyAt {
  const an = anatomyOf(ctx.player.species, ctx.rules).attacks, o = an[needsOf(ctx.rules, s.key, s.archetype).origin] ?? an.mouth;
  return bodyPoint(ctx, o.up, o.fwd, o.side ?? 0, hx, hz, out);
}

/** The horizontal heading a point on the body is offset along, for a unit ray (dx, dy, dz), written to HDG: the ray's own
 *  heading, shortened past rules.aim.muzzleFadeDeg (R2, pole-safe: linear in the horizontal fraction, 0 straight up or
 *  down). One rule for the attack's origin, the eye that decides which enemies count, and the information gate's eye
 *  (CL-Q7) */
export const HDG = { x: 0, z: 0 };
export function aimHeading(ctx: SimContext, dx: number, dz: number): typeof HDG {
  const hl = dhypot(dx, dz);
  const h0 = muzzleFadeHl(ctx);
  HDG.x = hl >= h0 ? dx / hl : dx / h0; HDG.z = hl >= h0 ? dz / hl : dz / h0;
  return HDG;
}

/** CL-Q7: the eye the information gate sees from this frame, written to `out`: eyePoint along the crosshair ray's
 *  heading by the attack's rule (aimHeading), or along the partner's facing with no usable ray. Compute it once
 *  per frame and pass it to eyeSeesPoint / eyeSeesEnemy. Costs one upward ray and one wall check (sim queries), at most */
export const FRAME_EYE: BodyAt = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 };
export function frameEye(ctx: SimContext, out = FRAME_EYE): BodyAt {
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
/** CL-Q7, the information gate's query: does the eye `e` (frameEye) see the point (x, y, z) past what stops an attack? A
 *  deterministic pure function of the sim state for the renderer. Not the rule for which enemies count (enemyCounts): this
 *  one sees through leaves */
export function eyeSeesPoint(ctx: SimContext, e: { x: number; y: number; z: number }, x: number, y: number, z: number): boolean {
  return worldOf(ctx).segmentClear(e.x, e.y, e.z, x, y, z, MASK.los, combatFlags(ctx));
}
/** CL-Q7: does the eye `e` (frameEye) see live enemy i? Seen when either sample, its top or its centre, is visible: one
 *  or two queries. Partial visibility is ROADMAP F90 */
export function eyeSeesEnemy(ctx: SimContext, e: { x: number; y: number; z: number }, i: number): boolean {
  const E = ctx.enemies;
  return eyeSeesPoint(ctx, e, E.x[i], E.y[i] + E.tall[i], E.z[i]) || eyeSeesPoint(ctx, e, E.x[i], E.y[i] + E.tall[i] / 2, E.z[i]);
}

// ------------------------------------------------------------------------------------------- which enemies count

/** can enemy e be hit now (alive, past its spawn guard)? */
export function enemyLive(ctx: SimContext, e: number): boolean {
  return e >= 0 && ctx.enemies.alive[e] === 1 && ctx.enemies.spawnT[e] >= ctx.rules.spatial.spawnGuard;
}

const COUNT_EYE: BodyAt = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 };
/** Does enemy e count (the header's "Which enemies count")? Points on its body (rules.aim.sight) against what blocks
 *  sight, leaves included, from the partner's eye and from the picture's lens. With no crosshair ray, the eye alone */
export function enemyCounts(ctx: SimContext, e: number): boolean {
  return countsFrom(ctx, e, frameEye(ctx, COUNT_EYE));
}
function countsFrom(ctx: SimContext, e: number, eye: BodyAt): boolean {
  const E = ctx.enemies, x = E.x[e], z = E.z[e];
  bodyFrom(x - eye.x, E.y[e] + E.tall[e] / 2 - eye.y, z - eye.z);
  return seen(ctx, eye, x, z, loadBody(ctx, SK.enemy, e));
}
/** the points of a body that are asked for (rules.aim.sight): `n` of them, x, y and z after another */
let POINTS = new Float64Array(3 * 16);
/** does the eye see a point of the loaded body (`n` pieces, 0: the cylinder in CYL), whose middle stands at (cx, cz), and the
 *  picture show one? */
function seen(ctx: SimContext, eye: BodyAt, cx: number, cz: number, n: number): boolean {
  const W = worldOf(ctx), R = ctx.rules.aim.sight, ray = ctx.input.aim;
  const vx = cx - eye.x, vz = cz - eye.z, vl = dhypot(vx, vz), sx = vl > 1e-6 ? -vz / vl : 1, sz = vl > 1e-6 ? vx / vl : 0;
  const most = R.length * Math.max(1, n);
  if (POINTS.length < most * 3) POINTS = new Float64Array(most * 3);
  for (let k = 0, o = 0; k < R.length; k++) for (let p = 0; p < Math.max(1, n); p++, o += 3) {
    // on a piece: as high between its lower and its higher end, and as far beside its middle line
    const q = p * 7, lo = n && PIECE[q + 1] > PIECE[q + 4] ? 3 : 0, a = R[k][0] * (n ? PIECE[q + 6] : CYL.r), u = R[k][1], at = (j: number) => PIECE[q + lo + j] + (PIECE[q + 3 - lo + j] - PIECE[q + lo + j]) * u;
    POINTS[o] = (n ? at(0) : cx) + sx * a; POINTS[o + 1] = n ? at(1) : CYL.y0 + (CYL.y1 - CYL.y0) * u; POINTS[o + 2] = (n ? at(2) : cz) + sz * a;
  }
  let eyed = false;
  for (let o = 0; o < most * 3 && !eyed; o += 3) eyed = W.segmentClear(eye.x, eye.y, eye.z, POINTS[o], POINTS[o + 1], POINTS[o + 2], MASK.los, QF.tops);
  if (!eyed || !ray) return eyed;
  // the picture: from the lens, starting where the way passes the Pokémon's plane
  const L = Math.sqrt(ray.dx * ray.dx + ray.dy * ray.dy + ray.dz * ray.dz);
  if (!(L > 1e-6)) return eyed;
  const dx = ray.dx / L, dy = ray.dy / L, dz = ray.dz / L;
  const near = (eye.ax - ray.ox) * dx + (eye.ay - ray.oy) * dy + (eye.az - ray.oz) * dz;
  for (let o = 0; o < most * 3; o += 3) {
    const tx = POINTS[o], ty = POINTS[o + 1], tz = POINTS[o + 2];
    const lx = tx - ray.ox, ly = ty - ray.oy, lz = tz - ray.oz, d = lx * dx + ly * dy + lz * dz;
    const f = near > 0 && d > near ? near / d : 0;
    if (W.segmentClear(ray.ox + lx * f, ray.oy + ly * f, ray.oz + lz * f, tx, ty, tz, MASK.los, QF.tops)) return true;
  }
  return false;
}

/** Phase 3 device assistance (rules.aim.assist `los`): an enemy that does not count cannot bend a planar aim */
export function assistSees(ctx: SimContext, e: number): boolean {
  return enemyCounts(ctx, e);
}

// ------------------------------------------------------------------------------------------- the aim distance

/** the crosshair's line of the call in progress: from S (O's plane), unit d */
let sx = 0, sy = 0, sz = 0, dx = 0, dy = 0, dz = 1;
/** the view's right and up, square to the line */
let rightX = -1, rightZ = 0, upX = 0, upY = 1, upZ = 0;
/** the gap between the line's point at t and the upright cylinder (x, z, radius r, y0 to y1) */
function gapAt(t: number, x: number, z: number, r: number, y0: number, y1: number): number {
  const px = sx + dx * t - x, py = sy + dy * t, pz = sz + dz * t - z;
  let h = Math.sqrt(px * px + pz * pz) - r;
  if (h < 0) h = 0;
  const v = py < y0 ? y0 - py : py > y1 ? py - y1 : 0;
  return v === 0 ? h : h === 0 ? v : Math.sqrt(h * h + v * v);
}
/** how near the line passes a body (m), and where the line is from the body's nearest point: GAP_S to the right of the view,
 *  GAP_U up in it. GAP_T: where along the line, as near to the body's middle as the pass allows (so it changes without a step
 *  when the line comes onto the body or leaves it). GAP_IN: where the line enters it, −1 when it does not */
let GAP = 0, GAP_S = 0, GAP_U = 0, GAP_T = 0, GAP_IN = -1;
/** m: how much farther than the least gap still counts as the nearest pass */
const GAP_SLACK = 0.25;
function passBy(x: number, z: number, r: number, y0: number, y1: number): void {
  const tc = (x - sx) * dx + ((y0 + y1) / 2 - sy) * dy + (z - sz) * dz;
  // through the body: where the line is inside it
  let a = -Infinity, b = Infinity;
  const px = sx - x, pz = sz - z, A = dx * dx + dz * dz, C = px * px + pz * pz - r * r;
  if (A < 1e-12) { if (C > 0) a = Infinity; }
  else {
    const B = px * dx + pz * dz, D = B * B - A * C;
    if (D < 0) a = Infinity; else { const q = Math.sqrt(D); a = (-B - q) / A; b = (-B + q) / A; }
  }
  if (Math.abs(dy) < 1e-12) { if (sy < y0 || sy > y1) a = Infinity; }
  else {
    const u = (y0 - sy) / dy, v = (y1 - sy) / dy;
    a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v));
  }
  let best: number;
  if (a <= b && b >= 0) { GAP = GAP_S = GAP_U = 0; GAP_IN = a > 0 ? a : 0; best = tc < a ? a : tc > b ? b : tc; }
  else {
    // beside it: the gap is convex along the line, so its least value is found by thirds
    const reach = Math.sqrt(r * r + (y1 - y0) * (y1 - y0) / 4);
    let lo = tc - reach, hi = tc + reach;
    for (let k = 0; k < 22; k++) {
      const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
      if (gapAt(m1, x, z, r, y0, y1) <= gapAt(m2, x, z, r, y0, y1)) hi = m2; else lo = m1;
    }
    best = (lo + hi) / 2; GAP = gapAt(best, x, z, r, y0, y1); GAP_IN = -1;
    const qx = sx + dx * best - x, qz = sz + dz * best - z, ql = dhypot(qx, qz), k = ql > r ? 1 - r / ql : 0;
    const gx = qx * k, gz = qz * k, py = sy + dy * best, gy = py < y0 ? py - y0 : py > y1 ? py - y1 : 0;
    GAP_S = gx * rightX + gz * rightZ; GAP_U = gx * upX + gy * upY + gz * upZ;
  }
  // as near to the middle as that pass allows
  let t = tc;
  if (gapAt(tc, x, z, r, y0, y1) > GAP + GAP_SLACK) {
    let near = best, far = tc;
    for (let k = 0; k < 14; k++) { const m = (near + far) / 2; if (gapAt(m, x, z, r, y0, y1) <= GAP + GAP_SLACK) near = m; else far = m; }
    t = near;
  }
  GAP_T = t;
}

/** The same for the loaded body of `n` pieces: the gap to the nearest of them. GAP_T is where the line passes the body's middle
 *  (x, y, z), whichever piece is nearest, so it has no step between two of them */
function passPieces(n: number, x: number, y: number, z: number): void {
  GAP = Infinity; GAP_IN = -1; GAP_S = GAP_U = 0;
  GAP_T = (x - sx) * dx + (y - sy) * dy + (z - sz) * dz;
  for (let k = 0; k < n; k++) {
    const enter = enterPiece(k, sx, sy, sz, dx, dy, dz, FOLLOW, 0);
    if (enter >= 0) { GAP = GAP_S = GAP_U = 0; if (GAP_IN < 0 || enter < GAP_IN) GAP_IN = enter; continue; }
    if (GAP === 0) continue;
    const d = wayTo(k, sx, sy, sz, dx, dy, dz, FOLLOW), gap = d - PIECE[k * 7 + 6];
    if (!(gap < GAP)) continue;
    const f = d > 1e-9 ? gap / d : 0, gx = (sx + dx * WAY_T - AT.x) * f, gy = (sy + dy * WAY_T - AT.y) * f, gz = (sz + dz * WAY_T - AT.z) * f;
    GAP = gap; GAP_S = gx * rightX + gz * rightZ; GAP_U = gx * upX + gy * upY + gz * upZ;
  }
}
/** m: how far the crosshair's line is followed (rules.aim.sightRange) */
let FOLLOW = 0;

/** what stands near the crosshair, in the order it was found: its id (a body of the pool b: -2 - b), how far along the line it
 *  stands (never past what the crosshair rests on), its gap (rad), its lean, its claim before the others', how much the lean
 *  may have fallen and risen since the crosshair left it, where the line enters it when the crosshair is on it (else -1), and
 *  whether it counts (0: not asked yet). Room for every enemy and body in the pools, so nobody is left out unasked */
let nCap = 0, nId = new Int32Array(0), nSees = new Uint8Array(0), order = new Int32Array(0);
let nT = new Float64Array(0), nGap = nT, nLean = nT, nClaim = nT, nFall = nT, nRise = nT, nIn = nT;
let nN = 0;
/** the ones that count, the nearest to the crosshair first: places of the list (rules.aim.distance.most at most) */
let near = new Int32Array(0), nearN = 0;
function roomFor(n: number): void {
  if (n <= nCap) return;
  const F = () => new Float64Array(n);
  nCap = n; nId = new Int32Array(n); nSees = new Uint8Array(n); order = new Int32Array(n); near = new Int32Array(n);
  nT = F(); nGap = F(); nLean = F(); nClaim = F(); nFall = F(); nRise = F(); nIn = F();
}
const DEG = Math.PI / 180;
/** the enemy that counts under the crosshair, nearest first (-1: none), and how far along the line T stands */
let DIRECT = -1, FAR = 0;
/** lay one into the list; `order` runs from the nearest to the crosshair */
function weigh(id: number, t: number, gap: number, lean: number, claim: number, enter: number): void {
  const at = nN++;
  nId[at] = id; nSees[at] = 0; nT[at] = t; nGap[at] = gap; nLean[at] = lean; nClaim[at] = claim; nFall[at] = FALL; nRise[at] = RISE; nIn[at] = enter;
  let k = at;
  for (; k > 0 && (nGap[order[k - 1]] > gap || (nGap[order[k - 1]] === gap && nT[order[k - 1]] > t)); k--) order[k] = order[k - 1];
  order[k] = at;
}
/** Fill `near` with the first `most` of the list that count. Sight is asked here, so one that does not count takes no place
 *  and changes nothing */
function settle(ctx: SimContext, most: number): void {
  const B = ctx.bodies;
  nearN = 0;
  for (let k = 0; k < nN && nearN < most; k++) {
    const at = order[k], b = -2 - nId[at];
    if (!nSees[at]) {
      if (b >= 0) loadBody(ctx, SK.body, b);
      nSees[at] = (b >= 0 ? seen(ctx, COUNT_EYE, B.x[b], B.z[b], 0) : countsFrom(ctx, nId[at], COUNT_EYE)) ? 1 : 2;
    }
    if (nSees[at] === 1) near[nearN++] = at;
  }
}

/** the call's own numbers, for consider(): what the crosshair rests on and the background's lean; how far O stands from the
 *  line and on which side of it (right and up in the view, unit); from the lens to O's plane; how much farther a point of the
 *  line stands from the Pokémon's axis, measured along the line, than from O's plane; the lead as a share of the distance; the
 *  widest gap that still matters (in lean), from the claims that count */
let aRest = 0, aBack = 0, aP = 0, aSide = 0, aUp = -1, aArm = 0, aMid = 0, aLead = 0, aReach = 0;
/** The most the lean may fall and rise while the crosshair turns by (side, up) rad, for something `far` m along the line. The
 *  launch turns with the crosshair (sideways the camera goes round the Pokémon: 1 for 1; up and down it may turn in place
 *  behind it: as much more as it stands farther back) and by the lean's change along (aSide, aUp); together no more than
 *  turnMost times the crosshair's turn */
let FALL = 0, RISE = 0;
function leanRoom(most: number, side: number, up: number, far: number): void {
  const all = most * most * (side * side + up * up), back = Math.min(most - 0.5, 1 + aArm / far);
  const bent = (u: number, sign: number) => { const b = sign * (side * aSide + u * aUp), q = b * b + all - side * side - u * u; return Math.max(0, -b + Math.sqrt(q > 0 ? q : 0)); };
  // where the camera's own turn is not known, the one that leaves less
  FALL = bent(up * aUp > 0 ? up * back : up, 1);
  RISE = bent(up * aUp < 0 ? up * back : up, -1);
}
/** weigh the body of actor (kind, id of the list), which stands at (x, z) from y0 to y0 + h with radius r, or has pieces. Pass 0 takes those with a claim of their own (`may`: only an
 *  enemy has one), pass 1 those that may take part of one away */
function consider(ctx: SimContext, pass: number, id: number, x: number, z: number, r: number, y0: number, h: number, may: boolean, on: boolean): void {
  const R = ctx.rules.aim.distance, fade = R.fade * DEG, n = id >= 0 ? loadBody(ctx, SK.enemy, id) : 0;
  let bound = Math.sqrt(r * r + h * h / 4);
  if (n) { bound = 0; for (let q = 0; q < n * 7; q += 7) for (let e = 0; e < 6; e += 3) bound = Math.max(bound, Math.sqrt((PIECE[q + e] - x) ** 2 + (PIECE[q + e + 1] - y0 - h / 2) ** 2 + (PIECE[q + e + 2] - z) ** 2) + PIECE[q + 6]); }
  const vx = x - sx, vy = y0 + h / 2 - sy, vz = z - sz, tc = vx * dx + vy * dy + vz * dz;
  if (tc + bound <= 0) return;
  const off = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - tc * tc)) - bound;
  if (off > 0) {
    if (!on) return;
    // the least gap it can have, against the widest that matters
    const least = datan2(off, tc + bound + aArm);
    if (pass === 0 ? least > datan2(aLead, 1) + Math.max(fade, datan2(aP, Math.max(1e-3, tc - bound)) / R.turnFade) : least * 0.5 > aReach) return;
  }
  if (n) passPieces(n, x, y0 + h / 2, z); else passBy(x, z, r, y0, y0 + h);
  const direct = GAP === 0 && GAP_IN < aRest;
  if (!direct && (!on || GAP_T <= 0)) return;
  // one that stands past what the crosshair rests on has the distance of that, so nothing jumps when it comes nearer
  const far = GAP_T < 1e-3 ? 1e-3 : GAP_T, t = far > aRest ? aRest : far;
  FALL = RISE = 0;
  if (!on) { weigh(id, t, 0, 0, 0, GAP_IN); return; }
  // the gap as the crosshair's turn: across the view the camera turns about the Pokémon, up and down mostly about itself
  const turns = Math.max(0.2 * far, far + aMid), side = datan2(GAP_S, turns), up = datan2(GAP_U, far + aArm), gap = Math.sqrt(side * side + up * up);
  if (gap > 0) leanRoom(R.turnMost, side, up, far);
  const lean = datan2(aP, t), all = lean - aBack, hold = datan2(aLead * far, turns);
  const width = Math.max(all / R.turnFade, Math.min(all / R.turn, fade));
  const claim = !may ? aBack : gap <= hold ? lean : width > 0 && gap < hold + width ? lean - ((gap - hold) / width) * all : aBack;
  if (pass === 0) {
    if (!direct && claim <= aBack) return;
  } else if ((may && (direct || claim > aBack)) || RISE >= aReach) return;
  weigh(id, t, gap, lean, claim, direct ? GAP_IN : -1);
}

/** The header's "The aim distance": from what the crosshair rests on (`rest` m along the line) and what stands near it, sets
 *  FAR and DIRECT. (wx, wy, wz): from the line to O; `arm`: from the lens to O's plane; `mid`: aMid above;
 *  `lead`: how far a player may lead by, as a share of the distance */
function aimDistance(ctx: SimContext, rest: number, wx: number, wy: number, wz: number, arm: number, mid: number, lead: number): void {
  const E = ctx.enemies, B = ctx.bodies, R = ctx.rules.aim.distance, p = Math.sqrt(wx * wx + wy * wy + wz * wz), on = R.on && p > 1e-6;
  const hl = dhypot(dx, dz);
  rightX = hl > 1e-9 ? -dz / hl : -1; rightZ = hl > 1e-9 ? dx / hl : 0;
  upX = -rightZ * dy; upY = rightZ * dx - rightX * dz; upZ = rightX * dy;
  DIRECT = -1; FAR = rest; nN = 0;
  aRest = rest; aBack = on ? datan2(p, rest) : 0; aP = p; aArm = arm; aMid = mid; aLead = lead; aReach = 0;
  if (on) { aSide = (wx * rightX + wz * rightZ) / p; aUp = (wx * upX + wy * upY + wz * upZ) / p; }
  roomFor(E.cap + B.cap);
  FOLLOW = ctx.rules.aim.sightRange;
  bodyFrom(dx, dy, dz);
  for (let e = 0; e < E.hi; e++) if (enemyLive(ctx, e)) consider(ctx, 0, e, E.x[e], E.z[e], E.radius[e], E.y[e], E.tall[e], true, on);
  if (!nN) return;
  frameEye(ctx, COUNT_EYE);
  settle(ctx, R.most);
  if (!nearN) return;
  if (on) {
    bodyFrom(dx, dy, dz);
    for (let k = 0; k < nearN; k++) { const at = near[k]; aReach = Math.max(aReach, nFall[at] + nLean[at] - aBack); }
    for (let e = 0; e < E.hi; e++) if (enemyLive(ctx, e)) consider(ctx, 1, e, E.x[e], E.z[e], E.radius[e], E.y[e], E.tall[e], true, on);
    for (let b = 0; b < B.hi; b++) if (B.alive[b] && !held(ctx, SK.body, b)) { const r = tpl(ctx, b).radius; consider(ctx, 1, -2 - b, B.x[b], B.z[b], r, B.y[b], 2 * r, false, on); }
    settle(ctx, R.most);
  }
  // the enemy under the crosshair is the one its line enters first
  let first = -1;
  for (let k = 0; k < nearN; k++) { const at = near[k]; if (nId[at] >= 0 && nIn[at] >= 0 && (first < 0 || nIn[at] < nIn[first])) first = at; }
  if (first >= 0) { DIRECT = nId[first]; FAR = nT[first]; }
  if (!on) return;
  let lean = aBack;
  for (let a = 0; a < nearN; a++) {
    // its own lean as far as it may have fallen since the crosshair left it, and a farther one's as far as it may have risen:
    // halfway between the two, and never below the first
    const i = near[a], edge = nLean[i] - nFall[i];
    let claim = nClaim[i];
    for (let b = 0; b < nearN && claim > lean; b++) {
      const k = near[b];
      if (nLean[k] >= nLean[i]) continue;
      const half = (edge + nLean[k] + nRise[k]) / 2, v = half > edge ? half : edge;
      if (v < claim) claim = v;
    }
    if (claim > lean) lean = claim;
  }
  FAR = lean > aBack ? p * dcos(lean) / dsin(lean) : rest;
}

/** a body the partner is holding: its own attacks pass it (effects.ts effectOnBody) */
export const held = (ctx: SimContext, kind: number, id: number) => kind === SK.body && ctx.bodies.holdT[id] > 0;

/**
 * Resolve the aim of move `s` for the player from ctx.input.aim into `out` (the header's steps 1 to 4). Returns false
 * (out.on = false) when the input has no usable ray. It fills everything but the crosshair's state, which
 * src/sim/attackcheck.ts checkAttack adds. Reads the world and the actors as they are now; changes nothing.
 */
export function resolveSpatial(ctx: SimContext, s: MoveSpec, out: AimState): boolean {
  out.on = false;
  const ray = ctx.input.aim, R = ctx.rules.aim;
  if (!ray) return false;
  const L = Math.sqrt(ray.dx * ray.dx + ray.dy * ray.dy + ray.dz * ray.dz);
  if (!(L > 1e-6) || !Number.isFinite(ray.ox + ray.oy + ray.oz)) return false;
  const rx = ray.dx / L, ry = ray.dy / L, rz = ray.dz / L;
  // 1. the origin, on the ray's heading
  const hd = aimHeading(ctx, rx, rz), o = originPoint(ctx, s, hd.x, hd.z);
  const ox = o.x, oy = o.y, oz = o.z;
  // 2. the line, from O's plane
  let t0 = (ox - ray.ox) * rx + (oy - ray.oy) * ry + (oz - ray.oz) * rz;
  if (!(t0 > 0)) t0 = 0;
  dx = rx; dy = ry; dz = rz;
  sx = ray.ox + dx * t0; sy = ray.oy + dy * t0; sz = ray.oz + dz * t0;
  CAMQ.flags = QF.skipInitialWorld | combatFlags(ctx);
  sweep(ctx, sx, sy, sz, dx, dy, dz, R.sightRange, CAMQ, CAM);
  let rest = R.sightRange, kind = 0, id = -1;
  for (let k = 0; k < CAM.n; k++) {
    if (held(ctx, CAM.kind[k], CAM.id[k])) continue;
    rest = CAM.t[k]; kind = CAM.kind[k]; id = CAM.id[k];
    break;
  }
  // 3. how far along it T stands
  const vx = ox - sx, vy = oy - sy, vz = oz - sz, along = vx * dx + vy * dy + vz * dz;
  const wx = vx - dx * along, wy = vy - dy * along, wz = vz - dz * along, p = Math.sqrt(wx * wx + wy * wy + wz * wz);
  const instant = needsOf(ctx.rules, s.key, s.archetype).instant || !(s.speed > 0);
  const P = ctx.player, flat = dx * dx + dz * dz, mid = flat > 1e-6 ? ((sx - P.x) * dx + (sz - P.z) * dz) / flat : 0;
  aimDistance(ctx, rest > 1e-3 ? rest : 1e-3, wx, wy, wz, t0, mid, instant ? 0 : R.distance.leadSpeed / s.speed);
  if (DIRECT >= 0) { kind = SK.enemy; id = DIRECT; }
  let t = FAR;
  if (p < R.convergeMin) { const least = Math.sqrt(R.convergeMin * R.convergeMin - p * p); if (t < least) t = least; }
  const tx = sx + dx * t, ty = sy + dy * t, tz = sz + dz * t;
  // 4. the launch
  const ux = tx - ox, uy = ty - oy, uz = tz - oz, dist = Math.sqrt(ux * ux + uy * uy + uz * uz);
  out.on = true;
  out.ox = ox; out.oy = oy; out.oz = oz;
  out.tx = tx; out.ty = ty; out.tz = tz; out.hitKind = kind; out.hitId = id;
  out.ux = ux / dist; out.uy = uy / dist; out.uz = uz / dist; out.dist = dist;
  out.state = 'plain'; out.share = 0; out.reach = 0;
  out.blocked = false; out.blockKind = 0; out.bx = 0; out.by = 0; out.bz = 0;
  return true;
}
