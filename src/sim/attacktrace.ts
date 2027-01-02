// What an attack meets, in order, from its origin along its real way (tasks TW4 and HB2; D66, D70, D81; docs/THIRD_PERSON.md
// "Aiming and attacks"). Every kind of attack has its rules of meeting here once, and two readers use them:
//   - the attack (sim/moves.ts, sim/effects.ts, sim/player.ts) spends what they report: damage, pushes, ends
//   - the prediction (TRACES at the end; sim/attackcheck.ts turns it into the crosshair's state) only reads it
// So the crosshair cannot promise what the attack does not do, and a new rule of meeting reaches both.
//
// `counted` on a function: true leaves out every enemy that does not count (sim/aim.ts enemyCounts). Only the prediction
// asks for it: with a hidden enemy in the way it says what it would say with nobody there. The attack still meets that enemy.
//
// An attack that resolves in steps uses one step function for both: a shot's flight (flyStep), a chain's jumps (followChain),
// a charge's body and its strikes (sim/player.ts chargeTick, zoneClock). The prediction takes those steps at once, in pools
// of its own, with every enemy where it stands now.
//
// The prediction writes to its Outcome and its own pools alone, takes no random number, and reads the world and the actors as
// they are now.

import { needsOf } from '../rules/moveneeds';
import { partnerHeight } from '../rules/sizing';
import { datan2, dcos, dhypot, dsin } from '../core/detmath';
import { HEAD, beamLength, combatFlags, enemyCounts, enemyLive, held, launchHeading, shotReach } from './aim';
import { bodyWeight, eachBodyIn, pushPower, restingBodies, tpl } from './bodies';
import { hurtable } from './combat';
import type { ContactFilter } from './contacts';
import { CYL, MID, PIECE, WAY_T, AT, bodyFrom, eachWidth, flatTo, highOf, hitReach, loadBody, lowOf, middleOf, nearLine, wayTo } from './hitbody';
import { enemiesInRadius, enemiesNear, hitScratch } from './moves';
import { PK, ProjectilePool, ZK, ZonePool } from './pools';
import { chargeTick, freshCharge, type ChargeBody } from './player';
import { Contacts, MASK, QF, RayHit, SK, SK_WORLD, spatialQuery, sweep, type SpatialQuery } from './spatial';
import type { AimState, MoveSpec, SimContext } from './types';
import { worldOf } from './worldquery';

// ------------------------------------------------------------------------------------------- what is met

/** called for each enemy (SK.enemy) or loose body (SK.body) an attack meets, in order */
export type Touch = (ctx: SimContext, kind: number, id: number) => void;

/** the answers of `counts`, kept until the next `lookAgain`: a prediction asks about one enemy many times */
let ASKED = new Uint32Array(64), ANSWER = new Uint8Array(64), LOOK = 1;
/** forget who counts: a new prediction, with the world and the aim as they are now */
export function lookAgain(ctx: SimContext): void {
  if (ASKED.length < ctx.enemies.cap) { ASKED = new Uint32Array(ctx.enemies.cap); ANSWER = new Uint8Array(ctx.enemies.cap); }
  if (++LOOK === 0xffffffff) { ASKED.fill(0); LOOK = 1; }
}
/** is enemy e one the prediction speaks of: a hit can hurt it, and it counts? */
function counts(ctx: SimContext, e: number): boolean {
  if (ASKED[e] !== LOOK) { ASKED[e] = LOOK; ANSWER[e] = hurtable(ctx, e) && enemyCounts(ctx, e) ? 1 : 0; }
  return ANSWER[e] === 1;
}

// ------------------------------------------------------------------------------------------- a body, a clear way

// What an attack meets of an actor is its hit body (sim/hitbody.ts): the upright cylinder, or pieces that follow the pose. Each
// function below says from where its attack comes (bodyFrom), loads the body, and asks the cylinder or each piece the same question.

const WAY = new RayHit();
/** is the way from (x0, y0, z0) to (x1, y1, z1) open for an attack that needs `room` m of clearance? */
export function wayOpen(ctx: SimContext, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, room: number): boolean {
  const x = x1 - x0, y = y1 - y0, z = z1 - z0, L = Math.sqrt(x * x + y * y + z * z);
  return !(L > 1e-6) || !worldOf(ctx).raycast(x0, y0, z0, x / L, y / L, z / L, L, SK_WORLD, WAY, room, 0, combatFlags(ctx));
}
/** does an attack from (x, y, z) reach the loaded cylinder of actor (kind, id) past the world? The body the crosshair is on:
 *  along the attack's own line, to T. Any other: at the attack's height, or at its top */
function bodyOpen(ctx: SimContext, x: number, y: number, z: number, kind: number, id: number, room: number, A: AimState | null): boolean {
  if (A && kind === A.hitKind && id === A.hitId) return wayOpen(ctx, x, y, z, A.tx, A.ty, A.tz, room);
  const cx = CYL.x, cz = CYL.z, y0 = CYL.y0, h = CYL.y1 - CYL.y0;
  const lo = y0 + 0.05 * h, hi = y0 + 0.95 * h;
  return wayOpen(ctx, x, y, z, cx, y < lo ? lo : y > hi ? hi : y, cz, room) || wayOpen(ctx, x, y, z, cx, y0 + 0.9 * h, cz, room);
}
/** does it reach piece k of the loaded body? To the point of its middle line nearest to the attack, or to its middle */
function pieceOpen(ctx: SimContext, x: number, y: number, z: number, k: number, room: number): boolean {
  nearLine(k, x, y, z);
  const q = k * 7;
  return wayOpen(ctx, x, y, z, AT.x, AT.y, AT.z, room) || wayOpen(ctx, x, y, z, (PIECE[q] + PIECE[q + 3]) / 2, (PIECE[q + 1] + PIECE[q + 4]) / 2, (PIECE[q + 2] + PIECE[q + 5]) / 2, room);
}

// ------------------------------------------------------------------------------------------- shots

/** set `q` up for a shot of this radius and room: the query its flight sweeps each tick with (effects.ts) and the check's */
export function shotQuery(ctx: SimContext, q: SpatialQuery, radius: number, room: number): SpatialQuery {
  q.actorR = radius; q.actorH = radius; q.worldR = room; q.flags = combatFlags(ctx);
  return q;
}
/** a path's contacts: room for every enemy and body in the pools, so a crowd that does not count never pushes out one that does */
let PATH = new Contacts(64);
const PATHQ = spatialQuery({ mask: MASK.shot, block: SK.enemy | SK.body, pierce: Infinity, selfKind: SK.player, selfId: 0 });

/** how a straight path ended: at its length, on the world, on a body, on an enemy; where, on what, and whether it met the
 *  enemy asked for */
export const END = { why: 0, t: 0, x: 0, y: 0, z: 0, kind: 0, id: -1 };
export const WHY = { range: 0, solid: 1, body: 2, enemy: 3, target: 4 } as const;
/** Follow a straight path from A's origin along (ux, uy, uz) for `len` m, by the shot's rules: it passes `pierce` actors and
 *  stops on the next, or on the world. Writes END. `target`: stop on this enemy, whatever pierce is left (−1: none).
 *  `counted`: enemies that do not count are not there */
export function followPath(ctx: SimContext, A: AimState, ux: number, uy: number, uz: number, len: number, radius: number, room: number, pierce: number, target: number, counted: boolean): typeof END {
  const most = ctx.enemies.cap + ctx.bodies.cap;
  if (PATH.cap < most) PATH = new Contacts(most);
  shotQuery(ctx, PATHQ, radius, room);
  const n = sweep(ctx, A.ox, A.oy, A.oz, ux, uy, uz, len, PATHQ, PATH);
  let left = pierce < 0 ? Infinity : pierce, at = -1, why: number = WHY.range;
  for (let k = 0; k < n && at < 0; k++) {
    const kind = PATH.kind[k], id = PATH.id[k];
    if (kind & SK_WORLD) { at = k; why = WHY.solid; }
    else if (kind === SK.enemy) {
      if (id === target) { at = k; why = WHY.target; }
      else if (!counted || counts(ctx, id)) { if (left > 0) left--; else { at = k; why = WHY.enemy; } }
    } else if (!held(ctx, kind, id)) { if (left > 0) left--; else { at = k; why = WHY.body; } }
  }
  END.why = why;
  if (at >= 0) { END.t = PATH.t[at]; END.x = PATH.x[at]; END.y = PATH.y[at]; END.z = PATH.z[at]; END.kind = PATH.kind[at]; END.id = PATH.id[at]; }
  else { END.t = len; END.x = A.ox + ux * len; END.y = A.oy + uy * len; END.z = A.oz + uz * len; END.kind = 0; END.id = -1; }
  return END;
}

/** the launch (ux, uy, uz) turned `off` rad to the side, written to FAN: in the plane square to the launch's local up (R2
 *  pole-safe aim), so each shot of a fan is `off` from the middle at any pitch */
export const FAN = { x: 0, y: 0, z: 1 };
export function fanTurn(ctx: SimContext, ux: number, uy: number, uz: number, off: number): typeof FAN {
  if (off === 0) { FAN.x = ux; FAN.y = uy; FAN.z = uz; return FAN; }
  launchHeading(ctx, ux, uz);
  const c = dcos(off), n = dsin(off);
  FAN.x = ux * c + HEAD.z * n; FAN.y = uy * c; FAN.z = uz * c - HEAD.x * n;
  return FAN;
}
/** the angle between two shots of a fan (rad): the move's own, else its kind's */
export function fanSpread(ctx: SimContext, s: MoveSpec): number {
  return s.spread ?? ctx.rules.archetypes[s.archetype].fan ?? 0;
}

/** m to the middle of a body within which this move takes it for its target */
export function pickReach(ctx: SimContext, s: MoveSpec): number { return s.range + (ctx.rules.archetypes[s.archetype].pick ?? 0); }
/** m from the origin within which this move reaches along a straight line */
export function reachOf(ctx: SimContext, s: MoveSpec): number {
  switch (s.archetype) {
    case 'beam': return beamLength(ctx, s);
    case 'chain': case 'strike': return pickReach(ctx, s);
    case 'cone': return s.range * ctx.player.derived.area;
    case 'vortex': return s.range;
    case 'dash': return ctx.rules.player.dashSpeed * s.duration;
    case 'nova': case 'spin': case 'aura': return s.radius;
    // its way out (effects.ts)
    case 'boomerang': return s.speed * ctx.rules.archetypes.boomerang.out * boomerangLife(s);
    default: return shotReach(ctx, s);
  }
}
/** a boomerang's life (s) */
export function boomerangLife(s: MoveSpec): number { return (2 * s.range) / s.speed + 1.5; }

// ------------------------------------------------------------------------------------------- beams

/** the beam's contacts: room for every enemy and body in the pools, so the list never truncates and drops a far body the
 *  beam reaches (a 15 m beam through a 500-enemy crowd met 323) */
let BEAMC = new Contacts(64);
/** enemies in their spawn guard included: the planar beam (like every area) hits them too, unlike a shot */
const BEAMQ = spatialQuery({ mask: SK.enemy | SK.body, block: SK.enemy | SK.body, pierce: Infinity, selfKind: SK.player, selfId: 0, flags: QF.spawning });
const BEAMW = new RayHit();

/** can the beam's core (from A's origin along its launch, up to `end`) see actor (kind, id)? The core's closest point to the
 *  actor's centre, then the actor cylinder's nearest point to that: the open segment between them must be clear. With pieces:
 *  the same between the core and one of those that the beam's width (`wide`) touches */
function coreSees(ctx: SimContext, A: AimState, end: number, wide: number, kind: number, id: number, cf: number): boolean {
  bodyFrom(A.ux, A.uy, A.uz);
  const lim = end > 1e-4 ? end - 1e-4 : 0, n = loadBody(ctx, kind, id), c = CYL;
  for (let k = 0; k < n; k++) {
    const R = PIECE[k * 7 + 6], d = wayTo(k, A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, lim);
    if (d > wide + R) continue;
    const qx = A.ox + A.ux * WAY_T, qy = A.oy + A.uy * WAY_T, qz = A.oz + A.uz * WAY_T, f = d > R ? 1 - R / d : 0;
    if (worldOf(ctx).segmentClear(qx, qy, qz, qx + (AT.x - qx) * f, qy + (AT.y - qy) * f, qz + (AT.z - qz) * f, MASK.los, cf)) return true;
  }
  if (n) return false;
  let t = (c.x - A.ox) * A.ux + ((c.y0 + c.y1) / 2 - A.oy) * A.uy + (c.z - A.oz) * A.uz;
  t = t < 0 ? 0 : t > lim ? lim : t;
  const qx = A.ox + A.ux * t, qy = A.oy + A.uy * t, qz = A.oz + A.uz * t;
  const hx = qx - c.x, hz = qz - c.z, hl = Math.sqrt(hx * hx + hz * hz);
  const px = hl > c.r ? c.x + (hx / hl) * c.r : qx, pz = hl > c.r ? c.z + (hz / hl) * c.r : qz, py = qy < c.y0 ? c.y0 : qy > c.y1 ? c.y1 : qy;
  return worldOf(ctx).segmentClear(qx, qy, qz, px, py, pz, MASK.los, cf);
}

/** Follow a beam from A's origin along its launch:
 *   1. the core against the world: the first solid it enters ends it there, with the move's `room` as its radius
 *   2. the width against bodies: enemies and rocks whose cylinder the beam's volume (radius = the move's radius, as wide
 *      vertically) meets before that end, in contact order; one is touched only when the core can see it, so the width
 *      never reaches around a corner or through a slab beside the line
 *   3. penetration: the move's pierce (−1: every body on the line, as every beam is authored)
 *  `touch` is called for each body the beam touches. Writes END */
export function followBeam(ctx: SimContext, s: MoveSpec, A: AimState, counted: boolean, touch: Touch): typeof END {
  const cf = combatFlags(ctx), room = needsOf(ctx.rules, s.key, s.archetype).room, need = ctx.enemies.cap + ctx.bodies.cap;
  if (BEAMC.cap < need) BEAMC = new Contacts(need);
  let end = beamLength(ctx, s), why: number = WHY.range, kind = 0, id = -1;
  if (worldOf(ctx).raycast(A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, end, SK_WORLD, BEAMW, room, 0, cf)) { end = BEAMW.t; why = WHY.solid; kind = BEAMW.kind; }
  BEAMQ.actorR = s.radius; BEAMQ.actorH = s.radius;
  const n = sweep(ctx, A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, end, BEAMQ, BEAMC);
  let left = s.pierce < 0 ? Infinity : s.pierce;
  for (let k = 0; k < n; k++) {
    const kk = BEAMC.kind[k], ki = BEAMC.id[k];
    if (held(ctx, kk, ki) || (counted && kk === SK.enemy && !counts(ctx, ki)) || !coreSees(ctx, A, end, s.radius, kk, ki, cf)) continue;
    touch(ctx, kk, ki);
    if (!(left > 0)) { end = BEAMC.t[k]; why = kk === SK.enemy ? WHY.enemy : WHY.body; kind = kk; id = ki; break; }
    left--;
  }
  END.why = why; END.t = end; END.kind = kind; END.id = id;
  END.x = A.ox + A.ux * end; END.y = A.oy + A.uy * end; END.z = A.oz + A.uz * end;
  return END;
}

// ------------------------------------------------------------------------------------------- close attacks

/** where a strike lands: the middle of its ball, on the attack's own line. On a body the crosshair is on and the strike can
 *  reach, `on` × the way to it; else `free` × its range ahead (rules.archetypes.strike); never past what the world stops */
export const BLOW = { x: 0, y: 0, z: 0, r: 0 };
export function strikeAt(ctx: SimContext, s: MoveSpec, A: AimState): typeof BLOW {
  const K = ctx.rules.archetypes.strike;
  let d = s.range * K.free;
  if (A.hitKind === SK.enemy || A.hitKind === SK.body) {
    bodyFrom(A.ux, A.uy, A.uz);
    const n = loadBody(ctx, A.hitKind, A.hitId);
    let gap = n ? Infinity : dhypot(CYL.x - A.ox, CYL.z - A.oz) - CYL.r;
    for (let k = 0; k < n; k++) gap = Math.min(gap, flatTo(k, A.ox, A.oz) - PIECE[k * 7 + 6]);
    if (gap <= reachOf(ctx, s)) d = A.dist * K.on;
  }
  const room = needsOf(ctx.rules, s.key, s.archetype).room;
  if (worldOf(ctx).raycast(A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, d, SK_WORLD, WAY, room, 0, combatFlags(ctx))) d = WAY.t;
  BLOW.x = A.ox + A.ux * d; BLOW.y = A.oy + A.uy * d; BLOW.z = A.oz + A.uz * d; BLOW.r = s.radius;
  return BLOW;
}
/** does the strike at BLOW meet actor (kind, id)? Its ball touches the body, and the way there is open */
export function strikeMeets(ctx: SimContext, s: MoveSpec, A: AimState, kind: number, id: number): boolean {
  const N = needsOf(ctx.rules, s.key, s.archetype), on = kind === A.hitKind && id === A.hitId;
  bodyFrom(A.ux, A.uy, A.uz);
  const n = loadBody(ctx, kind, id), c = CYL;
  for (let k = 0; k < n; k++) if (nearLine(k, BLOW.x, BLOW.y, BLOW.z) <= BLOW.r + PIECE[k * 7 + 6] && (N.passes || (on && wayOpen(ctx, A.ox, A.oy, A.oz, A.tx, A.ty, A.tz, N.room)) || pieceOpen(ctx, A.ox, A.oy, A.oz, k, N.room))) return true;
  if (n) return false;
  const h = Math.max(0, dhypot(BLOW.x - c.x, BLOW.z - c.z) - c.r);
  const v = BLOW.y < c.y0 ? c.y0 - BLOW.y : BLOW.y > c.y1 ? BLOW.y - c.y1 : 0;
  if (h * h + v * v > BLOW.r * BLOW.r) return false;
  return N.passes || bodyOpen(ctx, A.ox, A.oy, A.oz, kind, id, N.room, A);
}

/** load actor (kind, id) as a ray of the cone meets it that goes from A's origin to its middle */
function towardBody(ctx: SimContext, A: AimState, kind: number, id: number): number {
  const E = ctx.enemies, B = ctx.bodies, [x, y, z] = kind === SK.enemy ? [E.x[id], E.y[id] + E.tall[id] / 2, E.z[id]] : [B.x[id], B.y[id], B.z[id]];
  bodyFrom(x - A.ox, y - A.oy, z - A.oz);
  return loadBody(ctx, kind, id);
}
/** is the point (x, y, z) of a piece with radius R in the cone: near enough, and within its angle unless the cone starts in it? */
function inCone(A: AimState, x: number, y: number, z: number, R: number, reach: number, cos: number): boolean {
  x -= A.ox; y -= A.oy; z -= A.oz;
  const d = Math.sqrt(x * x + y * y + z * z);
  return d - R <= reach && (d <= R || x * A.ux + y * A.uy + z * A.uz >= cos * d);
}
/** does the cone (half-angle `s.radius` rad about the launch, reachOf long) meet actor (kind, id)? The angle is taken to the
 *  body's middle line at the height nearest to the cone's own; with pieces, to the point of a piece's middle line nearest to the
 *  cone's, or to one of its ends */
export function coneMeets(ctx: SimContext, s: MoveSpec, A: AimState, kind: number, id: number): boolean {
  const N = needsOf(ctx.rules, s.key, s.archetype), reach = reachOf(ctx, s), cos = dcos(s.radius);
  const n = towardBody(ctx, A, kind, id), c = CYL;
  for (let k = 0; k < n; k++) {
    const q = k * 7, R = PIECE[q + 6];
    wayTo(k, A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, reach);
    let met = inCone(A, AT.x, AT.y, AT.z, R, reach, cos);
    for (let e = 0; e < 6 && !met; e += 3) met = inCone(A, PIECE[q + e], PIECE[q + e + 1], PIECE[q + e + 2], R, reach, cos);
    if (met && (N.passes || pieceOpen(ctx, A.ox, A.oy, A.oz, k, N.room))) return true;
  }
  if (n) return false;
  const x = c.x - A.ox, z = c.z - A.oz, flat = dhypot(x, z), r = c.r, y0 = c.y0, y1 = c.y1;
  const hl = dhypot(A.ux, A.uz), want = A.oy + (hl > 1e-6 ? (A.uy / hl) * flat : 0), y = (want < y0 ? y0 : want > y1 ? y1 : want) - A.oy;
  const d = Math.sqrt(x * x + y * y + z * z);
  if (d - r > reach) return false;
  if (d > r && x * A.ux + y * A.uy + z * A.uz < cos * d) return false;
  return N.passes || bodyOpen(ctx, A.ox, A.oy, A.oz, kind, id, N.room, A);
}

/** does the charging partner, with its feet at (x, y, z), its charge going along (hx, hz) and the charge's radius r, strike actor
 *  (kind, id)? Near enough over the ground, no farther above or below it than that radius, and no wall between them */
export function chargeMeets(ctx: SimContext, x: number, y: number, z: number, hx: number, hz: number, r: number, kind: number, id: number): boolean {
  bodyFrom(hx, 0, hz);
  const n = loadBody(ctx, kind, id), c = CYL, h = partnerHeight(ctx.player.species, ctx.rules);
  for (let k = 0; k < n; k++) if (flatTo(k, x, z) <= r + PIECE[k * 7 + 6] && Math.max(lowOf(k) - (y + h), y - highOf(k)) <= r && pieceOpen(ctx, x, y + h / 2, z, k, 0)) return true;
  if (n) return false;
  if (dhypot(c.x - x, c.z - z) > r + c.r) return false;
  if (Math.max(c.y0 - (y + h), y - c.y1) > r) return false;
  return bodyOpen(ctx, x, y + h / 2, z, kind, id, 0, null);
}

/** how far a vortex is put along the attack's line (m): to T, or to the move's range, or just before what the world stops.
 *  Writes END (`why`: world when the world stopped it) */
const SET_BACK = 0.3;
export function vortexAt(ctx: SimContext, s: MoveSpec, A: AimState): typeof END {
  const reach = reachOf(ctx, s), len = A.dist < reach ? A.dist : reach, room = needsOf(ctx.rules, s.key, s.archetype).room;
  const stop = worldOf(ctx).raycast(A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, len, SK_WORLD, WAY, room, 0, combatFlags(ctx));
  const t = stop ? Math.max(0, WAY.t - (WAY.t < A.dist - 1e-3 ? SET_BACK : 0)) : len;
  END.why = stop ? WHY.solid : WHY.range; END.t = stop ? WAY.t : len; END.kind = stop ? WAY.kind : 0; END.id = stop ? WAY.id : -1;
  END.x = A.ox + A.ux * t; END.y = A.oy + A.uy * t; END.z = A.oz + A.uz * t;
  return END;
}

// ------------------------------------------------------------------------------------------- shots in flight

/** how each kind of shot flies: its kind in the pool, and its way (Pr.traj: 1 straight, 2 homing, 3 out and back) */
export const FLIGHTS: Readonly<Record<string, { kind: number; traj: number }>> = {
  bolt: { kind: PK.straight, traj: 1 }, orb: { kind: PK.straight, traj: 1 }, barrage: { kind: PK.straight, traj: 1 },
  homing: { kind: PK.homing, traj: 2 }, drain: { kind: PK.homing, traj: 2 }, boomerang: { kind: PK.boomerang, traj: 3 },
};
/** a planar shot's life (s), and an aimed homing one's */
export function shotLife(s: MoveSpec): number { return s.speed > 0 ? (s.range / s.speed) * 1.25 + 0.2 : 1; }

/** Put shot i of pool `Pr` on its way from A's origin, `off` rad to the side of the launch: everything its flight reads
 *  (the launch point, the velocity, its life or reach, its width, its room, its pierces). `target`: whom a homing one seeks */
export function sendShot(ctx: SimContext, Pr: ProjectilePool, i: number, s: MoveSpec, A: AimState, off: number, target = -1): void {
  const F = FLIGHTS[s.archetype], f = fanTurn(ctx, A.ux, A.uy, A.uz, off), reach = shotReach(ctx, s);
  Pr.kind[i] = F.kind; Pr.traj[i] = F.traj; Pr.target[i] = target;
  Pr.x[i] = Pr.ox[i] = A.ox; Pr.y[i] = Pr.oy[i] = A.oy; Pr.z[i] = Pr.oz[i] = A.oz;
  Pr.vx[i] = f.x * s.speed; Pr.vy[i] = f.y * s.speed; Pr.vz[i] = f.z * s.speed; Pr.speed[i] = s.speed;
  Pr.radius[i] = s.radius; Pr.pierce[i] = s.pierce; Pr.room[i] = needsOf(ctx.rules, s.key, s.archetype).room;
  // a straight shot ends at its reach; the others at the end of their life
  Pr.rem[i] = F.traj === 1 ? reach : Infinity;
  Pr.life[i] = Pr.maxLife[i] = F.traj === 1 ? (s.speed > 0 ? reach / s.speed : 1) : F.traj === 3 ? boomerangLife(s) : shotLife(s);
}
/** the enemy an aimed homing shot flies to: the one the crosshair is on, else the enemy that counts nearest the aim point
 *  (within its kind's `lock`, in 3D), never past the move's own reach for a target */
export function lockOn(ctx: SimContext, s: MoveSpec, A: AimState): number {
  const p = ctx.player, E = ctx.enemies, lock = ctx.rules.archetypes[s.archetype].lock ?? 0, most = pickReach(ctx, s);
  const inRange = (e: number) => dhypot(E.x[e] - p.x, E.z[e] - p.z) <= most;
  if (A.hitKind === SK.enemy) return inRange(A.hitId) ? A.hitId : -1;
  let best = -1, bd = lock * lock;
  const n = ctx.grid.query(A.tx, A.tz, lock + ctx.rules.spatial.gridSlack);
  for (let k = 0; k < n; k++) {
    const e = ctx.grid.result[k];
    if (!enemyLive(ctx, e) || !inRange(e)) continue;
    const m = middleOf(ctx, e), d = (m.x - A.tx) ** 2 + (m.y - A.ty) ** 2 + (m.z - A.tz) ** 2;
    if ((d < bd || (d === bd && e < best)) && enemyCounts(ctx, e)) { bd = d; best = e; }
  }
  return best;
}
/** The shots one cast sends off together: a place in `Pr` for each (`place` gives it, −1: none left), fanned, and a homing
 *  one with its target. A volley sends its first shot, straight; the others follow one by one (sim/moves.ts volleyTick) */
export function sendAll(ctx: SimContext, s: MoveSpec, A: AimState, Pr: ProjectilePool, place: () => number): void {
  const seeks = FLIGHTS[s.archetype].traj === 2, t = seeks ? lockOn(ctx, s, A) : -1, n = s.archetype === 'barrage' ? 1 : s.count;
  const fan = seeks && t < 0 ? ctx.rules.archetypes.homing.loose : fanSpread(ctx, s);
  for (let k = 0; k < n; k++) { const i = place(); if (i >= 0) sendShot(ctx, Pr, i, s, A, (k - (n - 1) / 2) * fan, t); }
}

/** s: a homing shot whose target is gone forgets it once it is this old */
export const FORGET = 0.1;
/** does shot i turn in the step that ends at its age `t`? (a straight one never; a homing one with a target; an out-and-back
 *  one on its way home) */
function steers(ctx: SimContext, Pr: ProjectilePool, i: number, t: number): boolean {
  return Pr.traj[i] === 2 ? Pr.target[i] >= 0 : Pr.traj[i] === 3 && !(t < Pr.maxLife[i] * ctx.rules.archetypes.boomerang.out);
}
/** turn shot i before it moves: a homing one toward the middle of its target, an out-and-back one home to the partner's
 *  middle. False when it came home */
function steer(ctx: SimContext, Pr: ProjectilePool, i: number, dt: number): boolean {
  const E = ctx.enemies, P = ctx.player, H = ctx.rules.archetypes.homing, O = ctx.rules.archetypes.boomerang;
  let tx: number, ty: number, tz: number, sp: number, turn: number;
  if (Pr.traj[i] === 2) {
    const t = Pr.target[i];
    if (!E.alive[t]) { if (Pr.t[i] > FORGET) Pr.target[i] = -1; return true; }
    middleOf(ctx, t); tx = MID.x; ty = MID.y; tz = MID.z; sp = Pr.speed[i] * (1 + Pr.t[i] * H.gain); turn = H.turn;
  } else { tx = P.x; ty = P.y + partnerHeight(P.species, ctx.rules) / 2; tz = P.z; sp = Pr.speed[i] * O.back; turn = O.turn; }
  const dx = tx - Pr.x[i], dy = ty - Pr.y[i], dz = tz - Pr.z[i], L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, k = Math.min(1, turn * dt);
  Pr.vx[i] += ((dx / L) * sp - Pr.vx[i]) * k; Pr.vy[i] += ((dy / L) * sp - Pr.vy[i]) * k; Pr.vz[i] += ((dz / L) * sp - Pr.vz[i]) * k;
  return !(Pr.traj[i] === 3 && L < O.home && Pr.t[i] > O.after);
}

/** the contacts of a step: room for every enemy and body, since the prediction flies a straight way in one */
let LIN = new Contacts(64);
/** every actor in order (pierce is counted below, so repeat contacts with an actor already hit spend none) */
const LINQ = spatialQuery({ mask: MASK.shot, block: SK.enemy | SK.body, pierce: Infinity, selfKind: SK.player, selfId: 0 });
/** how a step of a flight ended: it flies on, it came home, or it stopped: at its reach, on the world, on an actor */
export const FLY = { on: 0, home: 1, range: 2, solid: 3, actor: 4 } as const;
/** where the last flyStep stopped, on what, and how far along that step (m) */
export const STOP = { kind: 0, id: -1, t: 0, x: 0, y: 0, z: 0 };
function stopAt(how: number, kind: number, id: number, t: number, x: number, y: number, z: number): number {
  STOP.kind = kind; STOP.id = id; STOP.t = t; STOP.x = x; STOP.y = y; STOP.z = z;
  return how;
}
/**
 * One step of `dt` s of an aimed shot (`Pr.t` and `Pr.life` already hold the step's end; `now` is its time). It moves along its
 * own velocity, x / y / z alike, with no gravity and no tie to the ground; a homing or an out-and-back one turns first. The
 * step's whole path is swept (src/sim/spatial.ts) with the shot's radius against bodies and its room against the world, and the
 * contacts apply in the order the shot reaches them: each enemy or body once (an out-and-back one again after a while),
 * spending a pierce; the first world solid, or the actor that uses up the last pierce, ends it there. A straight shot's flight
 * is its reach from the origin (Pr.rem), clipped exactly on the last step, so it can never hit past it. Returns FLY; a stop
 * is in STOP.
 */
export function flyStep(ctx: SimContext, Pr: ProjectilePool, i: number, dt: number, now: number, counted: boolean, touch: Touch): number {
  if (Pr.traj[i] !== 1) {
    if (Pr.life[i] <= 0) return stopAt(FLY.range, 0, -1, 0, Pr.x[i], Pr.y[i], Pr.z[i]);
    if (steers(ctx, Pr, i, Pr.t[i]) && !steer(ctx, Pr, i, dt)) return FLY.home;
  }
  const vx = Pr.vx[i], vy = Pr.vy[i], vz = Pr.vz[i], v = Math.sqrt(vx * vx + vy * vy + vz * vz), rem = Pr.rem[i];
  const x0 = Pr.x[i], y0 = Pr.y[i], z0 = Pr.z[i];
  if (!(v > 0) || !(rem > 0)) return stopAt(FLY.range, 0, -1, 0, x0, y0, z0);
  const seg = Math.min(v * dt, rem), ux = vx / v, uy = vy / v, uz = vz / v, again = Pr.traj[i] === 3 ? ctx.rules.archetypes.boomerang.again : 999;
  const most = ctx.enemies.cap + ctx.bodies.cap;
  if (LIN.cap < most) LIN = new Contacts(most);
  const n = sweep(ctx, x0, y0, z0, ux, uy, uz, seg, shotQuery(ctx, LINQ, Pr.radius[i], Pr.room[i]), LIN);
  for (let k = 0; k < n; k++) {
    const kind = LIN.kind[k], id = LIN.id[k];
    if (kind & SK_WORLD) return stopAt(FLY.solid, kind, id, LIN.t[k], LIN.x[k], LIN.y[k], LIN.z[k]);
    if (kind === SK.enemy) {
      if ((counted && !counts(ctx, id)) || Pr.recentlyHit(i, id, now)) continue;
      Pr.markHit(i, id, now + again);
    } else {
      if (held(ctx, kind, id) || Pr.recentlyHit(i, -2 - id, now)) continue; // your own effects pass a body you hold
      Pr.markHit(i, -2 - id, now + 999);
    }
    touch(ctx, kind, id);
    if (Pr.pierce[i] >= 0 && --Pr.pierce[i] < 0) return stopAt(FLY.actor, kind, id, LIN.t[k], LIN.x[k], LIN.y[k], LIN.z[k]);
  }
  Pr.x[i] = x0 + ux * seg; Pr.y[i] = y0 + uy * seg; Pr.z[i] = z0 + uz * seg;
  Pr.rem[i] = rem - seg;
  return Pr.rem[i] > 1e-6 ? FLY.on : stopAt(FLY.range, 0, -1, seg, Pr.x[i], Pr.y[i], Pr.z[i]);
}

// ------------------------------------------------------------------------------------------- areas and chains

/** The enemies an area attack at (x, z) with radius r meets, into LIST (hitScratch). `meets`: what an attack with a direction
 *  asks of each that is near enough. Returns how many */
export type Meets = (kind: number, id: number) => boolean;
export function areaMeets(ctx: SimContext, x: number, z: number, r: number, counted: boolean, meets?: Meets): number {
  const n = meets ? enemiesNear(ctx, x, z, r) : enemiesInRadius(ctx, x, z, r);
  let m = 0;
  for (let k = 0; k < n; k++) { const e = hitScratch[k]; if ((!counted || counts(ctx, e)) && (!meets || meets(SK.enemy, e))) hitScratch[m++] = e; }
  return m;
}
/** of the `n` enemies in LIST, the one nearest to (x, z); −1: none */
export function nearestMet(ctx: SimContext, x: number, z: number, n: number): number {
  const E = ctx.enemies;
  let best = -1, bd = Infinity;
  for (let k = 0; k < n; k++) { const e = hitScratch[k], d = (E.x[e] - x) ** 2 + (E.z[e] - z) ** 2; if (d < bd) { bd = d; best = e; } }
  return best;
}
/** the cone's LIST */
export function coneList(ctx: SimContext, s: MoveSpec, A: AimState, counted: boolean): number {
  return areaMeets(ctx, ctx.player.x, ctx.player.z, reachOf(ctx, s) + 1, counted, (kind, id) => coneMeets(ctx, s, A, kind, id));
}
/** the LIST of the strike at BLOW: everybody in its ball, or the one nearest to its middle (`single`) */
export function strikeList(ctx: SimContext, s: MoveSpec, A: AimState, counted: boolean): number {
  const n = areaMeets(ctx, BLOW.x, BLOW.z, s.radius, counted, (kind, id) => strikeMeets(ctx, s, A, kind, id));
  if (!s.single) return n;
  const e = nearestMet(ctx, BLOW.x, BLOW.z, n);
  if (e >= 0) hitScratch[0] = e;
  return e < 0 ? 0 : 1;
}

const CHAINED: number[] = [];
/** is the way from (x, y, z) to the middle of enemy e open? */
function clearTo(ctx: SimContext, x: number, y: number, z: number, e: number, room: number): boolean { const m = middleOf(ctx, e); return wayOpen(ctx, x, y, z, m.x, m.y, m.z, room); }
/** A chain from its first enemy on: it takes the enemy, then jumps to the nearest one not taken yet within the move's radius.
 *  `aimed`: it jumps only where nothing stands between. `link` is called for each, with where the jump came from */
export function followChain(ctx: SimContext, s: MoveSpec, first: number, x: number, y: number, z: number, aimed: boolean, counted: boolean, link: (e: number, x: number, y: number, z: number) => void): void {
  const E = ctx.enemies, N = needsOf(ctx.rules, s.key, s.archetype);
  CHAINED.length = 0;
  for (let j = 0, t = first; j < s.count && t >= 0; j++) {
    const from = middleOf(ctx, t), fx = from.x, fy = from.y, fz = from.z, ex = E.x[t], ez = E.z[t];
    CHAINED.push(t);
    link(t, x, y, z);
    x = fx; y = fy; z = fz;
    const n = ctx.grid.query(ex, ez, s.radius);
    let best = -1, bd = s.radius * s.radius;
    for (let k = 0; k < n; k++) {
      const e = ctx.grid.result[k];
      if (!E.alive[e] || CHAINED.includes(e) || (counted && !counts(ctx, e))) continue;
      const d = (E.x[e] - ex) ** 2 + (E.z[e] - ez) ** 2;
      if (d < bd && (!aimed || N.passes || clearTo(ctx, fx, fy, fz, e, N.room))) { bd = d; best = e; }
    }
    t = best;
  }
}

// ------------------------------------------------------------------------------------------- charges

/** the strike zone that rides on a charging Pokémon: how long it lasts and how often it strikes */
export function chargeZone(Z: ZonePool, i: number, s: MoveSpec): void {
  Z.kind[i] = ZK.dashHit; Z.attach[i] = 1; Z.radius[i] = s.radius; Z.life[i] = Z.maxLife[i] = s.duration + 0.05; Z.tick[i] = 0.08; Z.tickT[i] = 0;
}
/** one tick of a zone's clock: −1 its time is over, 1 it acts now, 0 it waits */
export function zoneClock(Z: ZonePool, i: number, dt: number): number {
  Z.life[i] -= dt;
  if (Z.life[i] <= 0) return -1;
  Z.tickT[i] -= dt;
  if (Z.tickT[i] > 0) return 0;
  Z.tickT[i] = Z.tick[i];
  return 1;
}

// ------------------------------------------------------------------------------------------- the prediction

/** what an attack would meet, where everybody stands now */
export class Outcome {
  /** the enemies it would hit that count, in order, each once */
  readonly hits: number[] = [];
  /** the paths it was followed along, and how many of them something stopped short of where the player aims */
  paths = 0; stops = 0;
  /** what stopped the first of those, and where */
  kind = 0; x = 0; y = 0; z = 0;
  /** what the crosshair is on when that is an enemy that counts (−1: it is not) */
  on = -1;
  /** m: how far along the attack something must stop it to be short of the aim */
  short = 0;
  /** what the crosshair rests on, when it is a loose body: an attack that ends there arrived */
  rest = -1;
  reset(on: number, rest: number, short: number): void { this.hits.length = 0; this.paths = this.stops = this.kind = 0; this.x = this.y = this.z = 0; this.on = on; this.rest = rest; this.short = short; }
  hit(e: number): void { if (!this.hits.includes(e)) this.hits.push(e); }
  /** a path ended on the world or on a body, `t` m along */
  end(kind: number, id: number, t: number, x: number, y: number, z: number): void {
    if (!(t < this.short) || (kind === SK.body && id === this.rest)) return;
    if (this.stops++ === 0) { this.kind = kind; this.x = x; this.y = y; this.z = z; }
  }
}
let OUT = new Outcome();
/** has the path that is followed now met an enemy that counts? (one that an earlier path met too is not new in OUT.hits) */
let MEETS = false;
const MET: Touch = (_ctx, kind, id) => { if (kind === SK.enemy) { MEETS = true; OUT.hit(id); } };

/** the prediction's own shots, and the zone of its own charge */
const GHOST = new ProjectilePool(32), GHOST_ZONE = new ZonePool(1), place = () => GHOST.spawn();
/** Fly shot i of GHOST to its end: a stretch in which it does not turn in one step, the rest tick by tick. `path`: it is one of
 *  the attack's paths (OUT.paths), so what stops it counts; a volley's search for a stray that hits is not */
function flyOut(ctx: SimContext, i: number, path: boolean): void {
  const dt = ctx.dt;
  MEETS = false;
  let now = ctx.time, gone = 0, how: number = FLY.on;
  while (how === FLY.on) {
    const x = GHOST.x[i], y = GHOST.y[i], z = GHOST.z[i];
    let ticks = GHOST.traj[i] === 1 ? Infinity : 0;
    if (!ticks) do { GHOST.life[i] -= dt; GHOST.t[i] += dt; now += dt; ticks++; } while (GHOST.life[i] > dt && !steers(ctx, GHOST, i, GHOST.t[i] + dt));
    how = flyStep(ctx, GHOST, i, dt * ticks, now, true, MET);
    gone += how === FLY.on ? dhypot(GHOST.x[i] - x, GHOST.y[i] - y, GHOST.z[i] - z) : STOP.t;
  }
  GHOST.kill(i);
  if (path && !MEETS && (how === FLY.solid || how === FLY.actor)) OUT.end(STOP.kind, STOP.id, gone, STOP.x, STOP.y, STOP.z);
}
function shots(ctx: SimContext, s: MoveSpec, A: AimState): void {
  GHOST.clear();
  sendAll(ctx, s, A, GHOST, place);
  for (let i = 0; i < GHOST.hi; i++) if (GHOST.alive[i]) { OUT.paths++; flyOut(ctx, i, true); }
}
/** one possible shot of a volley, `off` rad to the side (`path`: as for flyOut) */
function stray(ctx: SimContext, s: MoveSpec, A: AimState, off: number, path: boolean): void {
  const i = place();
  if (i < 0) return;
  sendShot(ctx, GHOST, i, s, A, off);
  flyOut(ctx, i, path);
}
/** the paths a volley's prediction spreads over its stray, and a cone's over its width */
const SAMPLES = 5;
/** rad between the possible shots tried across an enemy's width: something may hide all of it but a gap */
const ACROSS = 0.01;
/** m: how much farther to the side and up a part may stand for a stray than for the straight shot (the way decides where the parts of a
 *  sprite's body are: sim/hitbody.ts) */
const TURNED = 0.1;
const WIDTHS: number[] = [];
/** A volley: its first shot flies straight, each other one strays by chance. Followed: the middle, the two edges and between,
 *  and, when none of those hits, the possible shots at each enemy: at the middles of its parts, then all across it, until one hits */
function volley(ctx: SimContext, s: MoveSpec, A: AimState): void {
  const most = s.count > 1 ? ctx.rules.archetypes.barrage.stray : 0, n = most > 0 ? SAMPLES : 1, E = ctx.enemies, reach = shotReach(ctx, s);
  GHOST.clear();
  for (let k = 0; k < n; k++) { OUT.paths++; stray(ctx, s, A, n < 2 ? 0 : (k / (n - 1) - 0.5) * 2 * most, true); }
  if (n < 2 || OUT.hits.length) return;
  launchHeading(ctx, A.ux, A.uz);
  for (let e = 0; e < E.hi && !OUT.hits.length; e++) {
    if (!E.alive[e]) continue;
    if (dhypot(E.x[e] - A.ox, E.z[e] - A.oz) - hitReach(ctx, e) - s.radius > reach) continue;
    WIDTHS.length = 0;
    eachWidth(ctx, e, A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, HEAD.x, HEAD.z, s.radius + TURNED, (off, half) => { if (Math.abs(off) <= most + half) WIDTHS.push(off - half, off + half); });
    if (!WIDTHS.length || !counts(ctx, e)) continue;
    const within = (a: number) => (a < -most ? -most : a > most ? most : a);
    for (let k = 0; k < WIDTHS.length && !OUT.hits.length; k += 2) stray(ctx, s, A, within((WIDTHS[k] + WIDTHS[k + 1]) / 2), false);
    for (let a = -most; a <= most && !OUT.hits.length; a += ACROSS) for (let k = 0; k < WIDTHS.length; k += 2) if (a >= WIDTHS[k] && a <= WIDTHS[k + 1]) { stray(ctx, s, A, a, false); break; }
  }
}
/** the way along the attack's middle line, when it meets nobody: does the world stop it short of the aim? */
function middleWay(ctx: SimContext, s: MoveSpec, A: AimState): void {
  followPath(ctx, A, A.ux, A.uy, A.uz, OUT.short, 0, needsOf(ctx.rules, s.key, s.archetype).room, -1, OUT.on, true);
  if (END.why === WHY.solid) OUT.end(END.kind, END.id, END.t, END.x, END.y, END.z);
}
/** the first `n` of LIST are hit */
function listed(n: number): void { for (let k = 0; k < n; k++) OUT.hit(hitScratch[k]); }

let CHARGE: ChargeBody | null = null;
const AWAY: number[] = [], COULD: number[] = [];
/** m: room for what a charge's body does beside its straight run (a knock it still carries, its last steps) */
const LOOSE = 1.5;
/** The charge: the partner's own body takes its ticks (sim/player.ts chargeTick: the walk, the walls, the Pokémon it runs into),
 *  and the zone on it strikes on its ticks. Nobody near enough to be struck: only the walls are asked */
function charge(ctx: SimContext, s: MoveSpec, A: AimState): void {
  const P = ctx.player, E = ctx.enemies, reach = reachOf(ctx, s), r = s.radius;
  launchHeading(ctx, A.ux, A.uz);
  const hx = HEAD.x, hz = HEAD.z;
  // whom it could still strike: the copy of the body runs only as long as there is one
  const inReach = (e: number, x: number, z: number, left: number) => dhypot(E.x[e] - x, E.z[e] - z) < left + r + hitReach(ctx, e) + LOOSE;
  COULD.length = 0;
  for (let e = 0; e < E.hi; e++) if (E.alive[e] && inReach(e, P.x, P.z, reach) && counts(ctx, e)) COULD.push(e);
  if (COULD.length) {
    const Z = GHOST_ZONE, b = CHARGE ??= freshCharge(), push = pushPower(s);
    Z.clear(); chargeZone(Z, Z.spawn(), s);
    b.x = P.x; b.y = P.y; b.z = P.z; b.vx = P.vx; b.vy = P.vy; b.vz = P.vz; b.kx = P.kx; b.kz = P.kz; b.grounded = P.grounded;
    b.dashT = s.duration; b.dashDx = hx; b.dashDz = hz; b.dashMove = s.key; b.dashKnock = s.knock; b.reflexDash = false;
    b.ctl.buffer = P.ctl.buffer; b.ctl.coyote = P.ctl.coyote; b.ctl.airSpent = P.ctl.airSpent;
    AWAY.length = 0; ASKER = ctx;
    for (;;) {
      const act = zoneClock(Z, 0, ctx.dt);
      if (act < 0 || (act === 0 && !(b.dashT > 0) && Z.tickT[0] > Z.life[0])) break; // it ended, or ends before it strikes again
      if (act > 0) {
        listed(areaMeets(ctx, b.x, b.z, r, true, (kind, id) => chargeMeets(ctx, b.x, b.y, b.z, hx, hz, r, kind, id)));
        // a loose body its strike is strong enough to push flies off; any other stands in its way
        if (push > 0) eachBodyIn(ctx, b.x, b.z, r, (id) => { if (push >= bodyWeight(ctx, id) && chargeMeets(ctx, b.x, b.y, b.z, hx, hz, r, SK.body, id)) AWAY.push(id); });
      }
      restingBodies(ctx, b, AWAY);
      const other = chargeTick(ctx, b, ctx.dt, met);
      if (other >= 0) OUT.hit(other);
      const left = (reach * Math.max(0, b.dashT)) / s.duration;
      if (!COULD.some((e) => !OUT.hits.includes(e) && inReach(e, b.x, b.z, left))) break;
    }
  }
  OUT.paths = 1;
  const h = partnerHeight(P.species, ctx.rules) / 2, flat = dhypot(A.tx - P.x, A.tz - P.z);
  if (!OUT.hits.length && worldOf(ctx).raycast(P.x, P.y + h, P.z, hx, 0, hz, reach, SK_WORLD, WAY, 0, 0, combatFlags(ctx))) {
    OUT.short = OUT.on >= 0 ? flat : OUT.short - A.dist + flat;
    OUT.end(WAY.kind, WAY.id, WAY.t, WAY.x, WAY.y, WAY.z);
  }
}
/** the prediction's charge runs through an enemy that does not count */
let ASKER: SimContext | null = null;
const met: ContactFilter = (c) => c.other < 0 || counts(ASKER!, c.other);

/** around the partner's own body */
const around: Trace = (ctx, s) => listed(areaMeets(ctx, ctx.player.x, ctx.player.z, s.radius, true));

/** the trace of one kind of attack: what it would meet, into OUT */
type Trace = (ctx: SimContext, s: MoveSpec, A: AimState) => void;
/** One trace for each kind of attack that is aimed (rules.aim.archetypes) or strikes around the body. A kind without one has no
 *  path the crosshair could speak of: a buff, or a thrown or placed move (TW5) */
export const TRACES: Readonly<Record<string, Trace>> = {
  bolt: shots, orb: shots, homing: shots, drain: shots, boomerang: shots, barrage: volley,
  beam(ctx, s, A) {
    OUT.paths = 1;
    followBeam(ctx, s, A, true, MET);
    if (!OUT.hits.length && END.why !== WHY.range) OUT.end(END.kind, END.id, END.t, END.x, END.y, END.z);
  },
  chain(ctx, s, A) {
    OUT.paths = 1;
    followPath(ctx, A, A.ux, A.uy, A.uz, reachOf(ctx, s), ctx.rules.archetypes.chain.width, needsOf(ctx.rules, s.key, s.archetype).room, 0, -1, true);
    if (END.why === WHY.enemy) followChain(ctx, s, END.id, A.ox, A.oy, A.oz, true, true, (e) => OUT.hit(e));
    else if (END.why !== WHY.range) OUT.end(END.kind, END.id, END.t, END.x, END.y, END.z);
  },
  strike(ctx, s, A) {
    OUT.paths = 1;
    strikeAt(ctx, s, A);
    listed(strikeList(ctx, s, A, true));
    if (!OUT.hits.length) middleWay(ctx, s, A);
  },
  cone(ctx, s, A) {
    // the share of its width the world cuts short, then whom it meets, then its middle
    const room = needsOf(ctx.rules, s.key, s.archetype).room, R = ctx.rules.aim.blocked, len = Math.min(reachOf(ctx, s), OUT.short), limit = Math.max(R.short, R.share * A.dist);
    let shut = 0;
    for (let k = 0; k < SAMPLES; k++) {
      const f = fanTurn(ctx, A.ux, A.uy, A.uz, (k / (SAMPLES - 1) - 0.5) * 2 * s.radius);
      followPath(ctx, A, f.x, f.y, f.z, len, 0, room, -1, -1, true);
      if (END.why === WHY.solid && END.t < len - limit) shut++;
    }
    A.share = shut / SAMPLES;
    OUT.paths = 1;
    listed(coneList(ctx, s, A, true));
    if (!OUT.hits.length) middleWay(ctx, s, A);
  },
  dash: charge,
  vortex(ctx, s, A) {
    OUT.paths = 1;
    const at = vortexAt(ctx, s, A);
    listed(areaMeets(ctx, at.x, at.z, s.radius, true));
    if (!OUT.hits.length && at.why === WHY.solid) OUT.end(at.kind, at.id, at.t, at.x, at.y, at.z);
  },
  nova: around, spin: around, aura: around,
};
/** Follow attack `s` with the resolved aim `A` to its end, into `out` (reset by the caller). False: its kind has no trace */
export function predict(ctx: SimContext, s: MoveSpec, A: AimState, out: Outcome): boolean {
  const T = TRACES[s.archetype];
  if (!T) return false;
  OUT = out;
  lookAgain(ctx);
  T(ctx, s, A);
  return true;
}
