// What an aimed attack meets on its way (task TW4; D66, D70; docs/THIRD_PERSON.md "Aiming and attacks"). The paths of
// every kind of move are here, and two readers use them: the attack itself (sim/moves.ts, sim/effects.ts) and the check
// that gives the crosshair its state before the player fires (checkAttack). One set of functions, so the crosshair cannot
// promise what the attack does not do.
//
// The check writes to its AimState alone, takes no random number and reads the world and the actors as they are now. It
// leaves out every enemy that does not count (sim/aim.ts enemyCounts): with a hidden enemy in the way it says what it
// would say with nobody there. The attack still meets that enemy.
//
// The states (D66 item 1), from what the crosshair is on (X = an enemy that counts; T = the aim point):
//   target    X, and the attack reaches it
//   blocked   the world or a body stops the attack before X, or short of T by more than rules.aim.blocked
//   far       X, past the move's reach, with nothing in the way before that
//   plain     everything else: empty space, a wall aimed at on purpose, another enemy that counts taking the hit first, a
//             shot that passes X (beside a much nearer enemy), a move with no path (a buff) or one whose path is not aimed
//             yet (thrown and placed moves: TW5)
// A volley, a fan and a cone report the share of the attack that is blocked (`share`; its look is TW7's). A volley is on
// target when any of its shots is, and blocked when at least half of it is.

import { needsOf } from '../rules/moveneeds';
import { partnerHeight } from '../rules/sizing';
import { dcos, dhypot, dsin } from '../core/detmath';
import { HEAD, beamLength, combatFlags, enemyCounts, held, launchHeading, shotReach } from './aim';
import { tpl } from './bodies';
import { Contacts, MASK, QF, RayHit, SK, SK_WORLD, spatialQuery, sweep, type SpatialQuery } from './spatial';
import type { AimState, MoveSpec, SimContext } from './types';
import { worldOf } from './worldquery';

// ------------------------------------------------------------------------------------------- a body, a clear way

/** the upright cylinder of actor (kind, id), written to CYL */
const CYL = { x: 0, z: 0, y0: 0, y1: 0, r: 0 };
function cylinderOf(ctx: SimContext, kind: number, id: number): typeof CYL {
  if (kind === SK.enemy) { const E = ctx.enemies; CYL.x = E.x[id]; CYL.z = E.z[id]; CYL.y0 = E.y[id]; CYL.y1 = E.y[id] + E.tall[id]; CYL.r = E.radius[id]; }
  else { const B = ctx.bodies, r = tpl(ctx, id).radius; CYL.x = B.x[id]; CYL.z = B.z[id]; CYL.y0 = B.y[id]; CYL.y1 = B.y[id] + 2 * r; CYL.r = r; }
  return CYL;
}

const WAY = new RayHit();
/** is the way from (x0, y0, z0) to (x1, y1, z1) open for an attack that needs `room` m of clearance? */
export function wayOpen(ctx: SimContext, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, room: number): boolean {
  const x = x1 - x0, y = y1 - y0, z = z1 - z0, L = Math.sqrt(x * x + y * y + z * z);
  return !(L > 1e-6) || !worldOf(ctx).raycast(x0, y0, z0, x / L, y / L, z / L, L, SK_WORLD, WAY, room, 0, combatFlags(ctx));
}
/** does an attack from (x, y, z) reach actor (kind, id) past the world? The body the crosshair is on: along the attack's own
 *  line, to T. Any other: at the attack's height, or at its top */
function bodyOpen(ctx: SimContext, x: number, y: number, z: number, kind: number, id: number, room: number, A: AimState | null): boolean {
  if (A && kind === A.hitKind && id === A.hitId) return wayOpen(ctx, x, y, z, A.tx, A.ty, A.tz, room);
  const c = cylinderOf(ctx, kind, id), cx = c.x, cz = c.z, y0 = c.y0, h = c.y1 - c.y0;
  const lo = y0 + 0.05 * h, hi = y0 + 0.95 * h;
  return wayOpen(ctx, x, y, z, cx, y < lo ? lo : y > hi ? hi : y, cz, room) || wayOpen(ctx, x, y, z, cx, y0 + 0.9 * h, cz, room);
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
      else if (!counted || enemyCounts(ctx, id)) { if (left > 0) left--; else { at = k; why = WHY.enemy; } }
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
 *  actor's centre, then the actor cylinder's nearest point to that: the open segment between them must be clear */
function coreSees(ctx: SimContext, A: AimState, end: number, kind: number, id: number, cf: number): boolean {
  const c = cylinderOf(ctx, kind, id), lim = end > 1e-4 ? end - 1e-4 : 0;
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
 *  `touch` is called for each body the beam touches and answers whether it takes a pierce. Writes END */
export function followBeam(ctx: SimContext, s: MoveSpec, A: AimState, touch: (kind: number, id: number) => boolean): typeof END {
  const cf = combatFlags(ctx), room = needsOf(ctx.rules, s.key, s.archetype).room, need = ctx.enemies.cap + ctx.bodies.cap;
  if (BEAMC.cap < need) BEAMC = new Contacts(need);
  let end = beamLength(ctx, s), why: number = WHY.range, kind = 0, id = -1;
  if (worldOf(ctx).raycast(A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, end, SK_WORLD, BEAMW, room, 0, cf)) { end = BEAMW.t; why = WHY.solid; kind = BEAMW.kind; }
  BEAMQ.actorR = s.radius; BEAMQ.actorH = s.radius;
  const n = sweep(ctx, A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, end, BEAMQ, BEAMC);
  let left = s.pierce < 0 ? Infinity : s.pierce;
  for (let k = 0; k < n; k++) {
    const kk = BEAMC.kind[k], ki = BEAMC.id[k];
    if (held(ctx, kk, ki) || !coreSees(ctx, A, end, kk, ki, cf)) continue;
    if (!touch(kk, ki)) continue;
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
    const c = cylinderOf(ctx, A.hitKind, A.hitId);
    if (dhypot(c.x - A.ox, c.z - A.oz) - c.r <= reachOf(ctx, s)) d = A.dist * K.on;
  }
  const room = needsOf(ctx.rules, s.key, s.archetype).room;
  if (worldOf(ctx).raycast(A.ox, A.oy, A.oz, A.ux, A.uy, A.uz, d, SK_WORLD, WAY, room, 0, combatFlags(ctx))) d = WAY.t;
  BLOW.x = A.ox + A.ux * d; BLOW.y = A.oy + A.uy * d; BLOW.z = A.oz + A.uz * d; BLOW.r = s.radius;
  return BLOW;
}
/** does the strike at BLOW meet actor (kind, id)? Its ball touches the body, and the way there is open */
export function strikeMeets(ctx: SimContext, s: MoveSpec, A: AimState, kind: number, id: number): boolean {
  const c = cylinderOf(ctx, kind, id), h = Math.max(0, dhypot(BLOW.x - c.x, BLOW.z - c.z) - c.r);
  const v = BLOW.y < c.y0 ? c.y0 - BLOW.y : BLOW.y > c.y1 ? BLOW.y - c.y1 : 0;
  if (h * h + v * v > BLOW.r * BLOW.r) return false;
  const N = needsOf(ctx.rules, s.key, s.archetype);
  return N.passes || bodyOpen(ctx, A.ox, A.oy, A.oz, kind, id, N.room, A);
}

/** does the cone (half-angle `s.radius` rad about the launch, reachOf long) meet actor (kind, id)? The angle is taken to the
 *  body's middle line at the height nearest to the cone's own */
export function coneMeets(ctx: SimContext, s: MoveSpec, A: AimState, kind: number, id: number): boolean {
  const c = cylinderOf(ctx, kind, id), x = c.x - A.ox, z = c.z - A.oz, flat = dhypot(x, z), r = c.r, y0 = c.y0, y1 = c.y1;
  const hl = dhypot(A.ux, A.uz), want = A.oy + (hl > 1e-6 ? (A.uy / hl) * flat : 0), y = (want < y0 ? y0 : want > y1 ? y1 : want) - A.oy;
  const d = Math.sqrt(x * x + y * y + z * z);
  if (d - r > reachOf(ctx, s)) return false;
  if (d > r && x * A.ux + y * A.uy + z * A.uz < dcos(s.radius) * d) return false;
  const N = needsOf(ctx.rules, s.key, s.archetype);
  return N.passes || bodyOpen(ctx, A.ox, A.oy, A.oz, kind, id, N.room, A);
}

/** does the charging partner, with its feet at (x, z) and the charge's radius r, strike actor (kind, id)? Near enough over the
 *  ground, no farther above or below it than that radius, and no wall between them */
export function chargeMeets(ctx: SimContext, x: number, z: number, r: number, kind: number, id: number): boolean {
  const P = ctx.player, c = cylinderOf(ctx, kind, id), h = partnerHeight(P.species, ctx.rules);
  if (dhypot(c.x - x, c.z - z) > r + c.r) return false;
  if (Math.max(c.y0 - (P.y + h), P.y - c.y1) > r) return false;
  return bodyOpen(ctx, x, P.y + h / 2, z, kind, id, 0, null);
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

// ------------------------------------------------------------------------------------------- the check

/** the most paths a volley's or a fan's check follows */
const SAMPLES = 5;
/** the angle of path k of `n` for a volley (its strays) or a fan (its own shots) */
function sampleTurn(ctx: SimContext, s: MoveSpec, k: number, n: number): number {
  if (s.archetype === 'barrage') return n < 2 ? 0 : (k / (n - 1) - 0.5) * 2 * ctx.rules.archetypes.barrage.stray;
  return (n < 2 ? 0 : (k / (n - 1) - 0.5) * (s.count - 1)) * fanSpread(ctx, s);
}

/** Give the resolved aim `A` of move `s` its crosshair state (the header's table): A.state, share, reach, blocked and what
 *  blocks it. Reads only */
export function checkAttack(ctx: SimContext, s: MoveSpec, A: AimState): void {
  const N = needsOf(ctx.rules, s.key, s.archetype), R = ctx.rules.aim, X = A.hitKind === SK.enemy ? A.hitId : -1;
  const reach = reachOf(ctx, s), limit = Math.max(R.blocked.short, R.blocked.share * A.dist);
  A.reach = reach; A.state = 'plain'; A.share = 0; A.blocked = false; A.blockKind = 0; A.bx = A.by = A.bz = 0;
  // how far the attack has to go: to T, or past X where T is not on it (beside a nearer enemy: sim/aim.ts)
  let need = A.dist;
  if (X >= 0) { const c = cylinderOf(ctx, SK.enemy, X); need = Math.max(need, (c.x - A.ox) * A.ux + ((c.y0 + c.y1) / 2 - A.oy) * A.uy + (c.z - A.oz) * A.uz + c.r); }
  const len = Math.min(reach, need);
  let met = false, first = false, stops = 0, paths = 1;
  // END, once a path is followed: does it stop the attack?
  const stopped = () => (END.why === WHY.solid || END.why === WHY.body) && !(END.kind === A.hitKind && END.id === A.hitId && END.kind === SK.body)
    && (X >= 0 || END.t < A.dist - limit);
  const block = () => { if (stops++ === 0) { A.blockKind = END.kind; A.bx = END.x; A.by = END.y; A.bz = END.z; } };
  switch (s.archetype) {
    case 'bolt': case 'orb': case 'barrage': case 'homing': case 'drain': case 'boomerang': case 'chain': {
      const fan = s.archetype === 'bolt' || s.archetype === 'orb' || s.archetype === 'barrage';
      const radius = s.archetype === 'chain' ? ctx.rules.archetypes.chain.width : s.radius, pierce = s.archetype === 'chain' ? 0 : s.pierce;
      paths = fan ? Math.min(SAMPLES, s.count) : 1;
      for (let k = 0; k < paths; k++) {
        const f = fanTurn(ctx, A.ux, A.uy, A.uz, sampleTurn(ctx, s, k, paths));
        followPath(ctx, A, f.x, f.y, f.z, len, radius, N.room, pierce, X, true);
        if (END.why === WHY.target) met = true; else if (END.why === WHY.enemy) first = true; else if (stopped()) block();
      }
      break;
    }
    case 'beam':
      followBeam(ctx, s, A, (kind, id) => {
        if (kind === SK.enemy && id === X) met = true;
        return s.pierce < 0 || kind !== SK.enemy || id === X || enemyCounts(ctx, id);
      });
      if (!met) { if (END.why === WHY.enemy) first = true; else if (stopped()) block(); }
      break;
    case 'strike': {
      strikeAt(ctx, s, A);
      met = X >= 0 && strikeMeets(ctx, s, A, SK.enemy, X);
      if (!met) { followPath(ctx, A, A.ux, A.uy, A.uz, len, 0, N.room, -1, X, true); if (stopped()) block(); }
      break;
    }
    case 'cone': {
      met = X >= 0 && coneMeets(ctx, s, A, SK.enemy, X);
      // the share of its width the world cuts short, then the state from its middle
      let shut = 0;
      for (let k = 0; k < SAMPLES; k++) {
        const f = fanTurn(ctx, A.ux, A.uy, A.uz, (k / (SAMPLES - 1) - 0.5) * 2 * s.radius);
        followPath(ctx, A, f.x, f.y, f.z, len, 0, N.room, -1, -1, true);
        if (END.why === WHY.solid && END.t < len - limit) shut++;
      }
      A.share = shut / SAMPLES;
      if (!met) { followPath(ctx, A, A.ux, A.uy, A.uz, len, 0, N.room, -1, X, true); if (stopped()) block(); }
      break;
    }
    case 'dash': {
      // the body's own way over the ground, along the launch's heading
      const P = ctx.player, h = partnerHeight(P.species, ctx.rules) / 2, W = worldOf(ctx);
      launchHeading(ctx, A.ux, A.uz);
      const hx = HEAD.x, hz = HEAD.z, flat = dhypot(A.tx - P.x, A.tz - P.z);
      let go = reach, wall = false;
      if (W.raycast(P.x, P.y + h, P.z, hx, 0, hz, reach, SK_WORLD, WAY, 0, 0, combatFlags(ctx))) { go = WAY.t; wall = true; }
      if (X >= 0) {
        const E = ctx.enemies, a = Math.max(0, Math.min(go, (E.x[X] - P.x) * hx + (E.z[X] - P.z) * hz));
        met = chargeMeets(ctx, P.x + hx * a, P.z + hz * a, s.radius, SK.enemy, X);
      }
      if (!met && wall && (X >= 0 ? go < flat : go < flat - limit)) { END.kind = WAY.kind; END.x = WAY.x; END.y = WAY.y; END.z = WAY.z; block(); }
      break;
    }
    case 'vortex': {
      vortexAt(ctx, s, A);
      if (X >= 0) { const E = ctx.enemies; met = dhypot(E.x[X] - END.x, E.z[X] - END.z) <= s.radius + E.radius[X]; }
      if (!met && stopped()) block();
      break;
    }
    case 'nova': case 'spin': case 'aura':
      if (X >= 0) { const E = ctx.enemies, P = ctx.player; met = dhypot(E.x[X] - P.x, E.z[X] - P.z) <= s.radius + E.radius[X]; }
      break;
    default: return; // no aimed path: plain
  }
  if (paths > 1) A.share = stops / paths;
  if (met) { A.state = 'target'; return; }
  if (stops * 2 >= paths && stops > 0) { A.state = 'blocked'; A.blocked = true; return; }
  if (X >= 0 && !first && !stops && reach < need) A.state = 'far';
}
