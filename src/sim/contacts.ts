// Pokémon collision (task PC; owner D27): detection and the response, on by default on the 3D stack (task PC-P; D46).
//
// Detection (`firstContact`) reports the first body a moving Pokémon's body meets on its move this tick, and decides
// nothing. A body is an upright cylinder: its radius from rules.size (partnerRadius / enemyRadius, the hit body the crowd
// push and the soft spacing already use), its height (partnerHeight / enemyHeight) from its feet (its hover included), so
// a hovering Pokémon above a walking one does not meet it. Only an approach is a contact: two bodies moving apart, or
// along each other, never are, so overlapping bodies can always part.
//
// The response (`collidePlayer`, `collideEnemy`) reads the table in src/rules/collision.ts: the context, the move's own
// entry, the exceptions, then block or shove. The mover always ends at the contact, never inside the other body. A shove
// is knockback on the other body (its kx, kz), which its own move then carries through walls and the navmesh as any knock;
// a shoved body that meets another blocks there (the knock context), so nothing chains through a crowd (the owner,
// 2026-12-03: "Shove front one, stop").
//
// Task PC-R (D34): a 'conserve' response (variant C) also bounces the mover back off a much heavier body ("Bounce back").
// The bounce is knockback on the mover along the contact normal, through the same path as a shove: its own move carries it
// through walls and the navmesh, and a bouncing body that meets another blocks there (the knock context).
import { dhypot } from '../core/detmath';
import { partnerHeight, partnerRadius } from '../rules/sizing';
import { applyParam } from '../rules/balance';
import { baseMass, exceptionFor, reboundSpeed, responseFor, shoveSpeed, type CollisionResponse, type ContactContext, type ContactFacts } from '../rules/collision';
import type { SimContext } from './types';
import { THROWING } from './actions';
import { moveBodyBy, type LocoBody } from './locomotion';
import { worldOf } from './worldquery';
import { dashContactHit } from './effects';
import { NEAR_REFERENCE, NearCursor } from './broadphase';

/** the player's actor id in a contact (enemies are their pool index) */
export const PLAYER = -1;

export interface Contact {
  /** the other body: PLAYER or an enemy index; -2 when none */
  other: number;
  /** the share of the move (0..1) at which the bodies touch */
  t: number;
  /** the contact normal, from the other body toward the mover, on the ground plane */
  nx: number; nz: number;
  /** the bodies already overlapped at the start of the move */
  overlapping: boolean;
}


/** counts for the probe tests and tools: what the response did since the run started. The detection's own work (task
 *  PC-P, docs/COLLISION.md "Cost"): `moves` (moves that ran the detection), `queries` (`firstContact` calls: a move's
 *  first leg, a slide's second, and the teammate scan), `candidates` (bodies the broad phase handed back), `sweeps`
 *  (candidates within reach, the same height band and taking part: the narrow phase's swept test), `shortcuts` (moves
 *  resolved by the teammate shortcut, `settle`), `scanCandidates` (of the candidates, those the shortcut's teammate scan
 *  walked), `playerCandidates` (those the player's own moves walked). Never read by the sim */
export interface ContactStats { contacts: number; blocks: number; shoves: number; stops: number; passes: number; softs: number; bounces: number; moves: number; queries: number; candidates: number; sweeps: number; shortcuts: number; scanCandidates: number; playerCandidates: number }
export const newContactStats = (): ContactStats => ({ contacts: 0, blocks: 0, shoves: 0, stops: 0, passes: 0, softs: 0, bounces: 0, moves: 0, queries: 0, candidates: 0, sweeps: 0, shortcuts: 0, scanCandidates: 0, playerCandidates: 0 });

/** a profiling clock (scripts/contactcost.ts sets it): ms spent in the contacts of the player and the enemies, the
 *  detection and the response together; performance timing only, never in the output */
export const ContactClock: { now: (() => number) | null; ms: number } = { now: null, ms: 0 };


/** the largest enemy body radius this tick (the grid query's reach), cached per tick */
let RMAX_TICK = -1, RMAX_CTX: SimContext | null = null, RMAX = 0;
function maxEnemyRadius(ctx: SimContext): number {
  if (RMAX_CTX === ctx && RMAX_TICK === ctx.tick) return RMAX;
  const E = ctx.enemies;
  let m = 0;
  for (let j = 0; j < E.hi; j++) if (E.alive[j] && E.radius[j] > m) m = E.radius[j];
  RMAX_CTX = ctx; RMAX_TICK = ctx.tick; RMAX = m;
  return m;
}

const GRID_PAD_ENEMY = 0.4, GRID_PAD_PLAYER = 0.8; // (m) see firstContact
const copy = (a: Contact, b: Contact) => { a.other = b.other; a.t = b.t; a.nx = b.nx; a.nz = b.nz; a.overlapping = b.overlapping; };

/** One swept circle against one standing circle (relative motion d): the share of the move at which they touch, -1 when
 *  never, 0 when already overlapping and approaching */
function sweep(x0: number, z0: number, dx: number, dz: number, cx: number, cz: number, R: number, out: Contact): number {
  const fx = x0 - cx, fz = z0 - cz;
  const b = fx * dx + fz * dz; // half of the quadratic's b
  if (b >= 0) return -1; // not approaching
  const c = fx * fx + fz * fz - R * R;
  if (c <= 0) {
    const d = Math.sqrt(fx * fx + fz * fz) || 1;
    out.nx = fx / d; out.nz = fz / d; out.overlapping = true;
    return 0;
  }
  const a = dx * dx + dz * dz;
  if (a <= 1e-12) return -1;
  const disc = b * b - a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0 || t > 1) return -1;
  const px = fx + dx * t, pz = fz + dz * t, pl = Math.sqrt(px * px + pz * pz) || 1;
  out.nx = px / pl; out.nz = pz / pl; out.overlapping = false;
  return t;
}

const TMP: Contact = { other: -2, t: 1, nx: 0, nz: 0, overlapping: false };

/** a live body that takes part: an enemy that is alive and not held up by a Lasso */
const enemyTakesPart = (ctx: SimContext, j: number) => ctx.enemies.alive[j] === 1 && !(ctx.enemies.heldT[j] > 0);
const playerTakesPart = (ctx: SimContext) => ctx.player.faintT < 0 && !ctx.player.m.fainted;

/** which contacts count: the caller's filter (the response table's exceptions), or every contact */
export type ContactFilter = (c: Contact) => boolean;
const ANY: ContactFilter = () => true;

/** which bodies a detection query looks at: the player, the enemies, or both */
export const SIDE_PLAYER = 1, SIDE_ENEMIES = 2, SIDE_ALL = 3;

/** the broad phase's walk (sim/broadphase.ts), one per query kind: a query never runs inside another */
const NEAR = new NearCursor();

/** the circle the broad phase walks for a move of half-length `half` about its midpoint (mx, mz): every enemy body it can
 *  reach, with the margin for the moves made since the grid's rebuild (for the player: last tick's) */
function nearMove(ctx: SimContext, self: number, mx: number, mz: number, half: number, r: number): void {
  const pad = self === PLAYER ? GRID_PAD_PLAYER : GRID_PAD_ENEMY;
  NEAR.begin(ctx.grid, mx, mz, r + half + maxEnemyRadius(ctx) + pad, ctx.enemies.hi);
}

/** Detection: the first body the mover's body (feet y, height h, radius r) meets moving from (x0, z0) to (x1, z1), among
 *  the contacts `accept` keeps (on a tie, the player, then the lower enemy index) and the sides asked (SIDE_*). `self` is
 *  the mover (PLAYER or its enemy index), never its own contact; `skip` is one more body to leave out (-2: none). Fills
 *  `out`; false when there is none. It reports contacts only: what one does is the caller's (the response table). The
 *  bodies come from the broad phase (sim/broadphase.ts); the answer never depends on the order it walks them in */
export function firstContact(ctx: SimContext, self: number, x0: number, z0: number, x1: number, z1: number, y: number, h: number, r: number, out: Contact, accept: ContactFilter = ANY, skip = -2, sides = SIDE_ALL): boolean {
  const dx = x1 - x0, dz = z1 - z0;
  out.other = -2; out.t = 2;
  const P = ctx.player, S = ctx.contactStats;
  S.queries++;
  if (sides & SIDE_PLAYER && self !== PLAYER && skip !== PLAYER && playerTakesPart(ctx)) {
    const ph = partnerHeight(P.species, ctx.rules);
    if (y < P.y + ph && P.y < y + h) {
      const t = sweep(x0, z0, dx, dz, P.x, P.z, r + partnerRadius(P.species, ctx.rules), TMP);
      if (t >= 0) { TMP.other = PLAYER; TMP.t = t; if (accept(TMP)) copy(out, TMP); }
    }
  }
  if (!(sides & SIDE_ENEMIES)) return out.other !== -2;
  const E = ctx.enemies;
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, half = dhypot(dx, dz) / 2;
  nearMove(ctx, self, mx, mz, half, r);
  for (let j = NEAR.next(); j >= 0; j = NEAR.next()) {
    S.candidates++;
    if (self === PLAYER) S.playerCandidates++;
    // the broad phase gives whole cells: first a cheap reject of a body the move cannot reach
    const R = r + E.radius[j], fx = E.x[j] - mx, fz = E.z[j] - mz, reach = R + half;
    if (fx * fx + fz * fz > reach * reach) continue;
    if (j === self || j === skip || !enemyTakesPart(ctx, j)) continue;
    if (!(y < E.y[j] + E.tall[j] && E.y[j] < y + h)) continue;
    S.sweeps++;
    const t = sweep(x0, z0, dx, dz, E.x[j], E.z[j], R, TMP);
    if (t < 0 || t > out.t || (t === out.t && (out.other === PLAYER || j > out.other))) continue;
    TMP.other = j; TMP.t = t;
    if (accept(TMP)) copy(out, TMP);
  }
  return out.other !== -2;
}

/** Detection, the existence half: does the enemy mover `self`'s move meet any of its own side (another enemy) at a share
 *  of the move below `tMax`? The same narrow phase as `firstContact`, stopping at the first one found. `skip` as there */
export function meetsTeammate(ctx: SimContext, self: number, x0: number, z0: number, x1: number, z1: number, y: number, h: number, r: number, tMax: number, skip = -2): boolean {
  const E = ctx.enemies, S = ctx.contactStats, dx = x1 - x0, dz = z1 - z0;
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, half = dhypot(dx, dz) / 2;
  S.queries++;
  nearMove(ctx, self, mx, mz, half, r);
  for (let j = NEAR.next(); j >= 0; j = NEAR.next()) {
    S.candidates++; S.scanCandidates++;
    const R = r + E.radius[j], fx = E.x[j] - mx, fz = E.z[j] - mz, reach = R + half;
    if (fx * fx + fz * fz > reach * reach) continue;
    if (j === self || j === skip || !enemyTakesPart(ctx, j)) continue;
    if (!(y < E.y[j] + E.tall[j] && E.y[j] < y + h)) continue;
    S.sweeps++;
    const t = sweep(x0, z0, dx, dz, E.x[j], E.z[j], R, TMP);
    if (t >= 0 && t < tMax) return true;
  }
  return false;
}

// ------------------------------------------------------------------------------------------------ properties


/** a body's mass (kg) for collisions: its canonical weight, under its balance rules (`mass`) */
export function massOf(ctx: SimContext, who: number): number {
  const C = ctx.rules.collision;
  if (who === PLAYER) {
    const m = ctx.player.m, base = baseMass(m.species, C);
    return m.bal ? applyParam(m.bal.matched, 'mass', base, m.bal.attrs) : base;
  }
  const E = ctx.enemies, base = baseMass(ctx.speciesIndex[E.species[who]], C), k = E.bal[who];
  if (k < 0 || !ctx.balance?.active) return base;
  const e = ctx.balance.entries[k];
  return applyParam(e.matched, 'mass', base, e.attrs);
}

/** a body's resistance to being shoved: 1, under its balance rules (`resistance`) */
export function resistanceOf(ctx: SimContext, who: number): number {
  if (who === PLAYER) {
    const m = ctx.player.m;
    return m.bal ? applyParam(m.bal.matched, 'resistance', 1, m.bal.attrs) : 1;
  }
  const E = ctx.enemies, k = E.bal[who];
  if (k < 0 || !ctx.balance?.active) return 1;
  const e = ctx.balance.entries[k];
  return applyParam(e.matched, 'resistance', 1, e.attrs);
}

const hovers = (ctx: SimContext, who: number) => who !== PLAYER && ctx.enemies.hover[who] > 0;

/** push the other body (knockback along the contact, away from the mover) */
function shove(ctx: SimContext, other: number, nx: number, nz: number, v: number) {
  if (other === PLAYER) { ctx.player.kx -= nx * v; ctx.player.kz -= nz * v; }
  else { ctx.enemies.kx[other] -= nx * v; ctx.enemies.kz[other] -= nz * v; }
}

/** the exception a contact meets, or null; counted (task PC's stats) */
const FACTS: ContactFacts = { teammates: false, overlapping: false, flyingVsGround: false, context: 'move', blockedByTeam: 0, blockedByFoe: 0 };
let D_MOVER = 0, D_CONTEXT: ContactContext = 'move', D_BLOCKT = 0, D_CTX: SimContext | null = null;
/** the move met a teammate this tick (blocking or let through): the queue exception's clock keeps running while it does */
let D_TEAM = false;
function excepted(c: Contact): boolean {
  const ctx = D_CTX!, S = ctx.contactStats, mover = D_MOVER;
  S.contacts++;
  if ((mover === PLAYER) === (c.other === PLAYER)) D_TEAM = true;
  // the player's side and the enemies' side (one player today: every enemy is the player's opponent)
  const teammates = (mover === PLAYER) === (c.other === PLAYER);
  const f = FACTS;
  f.teammates = teammates; f.overlapping = c.overlapping; f.flyingVsGround = hovers(ctx, mover) !== hovers(ctx, c.other);
  f.context = D_CONTEXT; f.blockedByTeam = D_BLOCKT; f.blockedByFoe = 0;
  const x = exceptionFor(ctx.rules.collision, f);
  if (!x) return false;
  if (x.then === 'pass') S.passes++; else S.softs++;
  return true;
}
/** the prediction's copy of the player's body leaves out the bodies this refuses (`ghostContacts`); null: a real move */
let D_ACCEPT: ContactFilter | null = null;
/** the detection filter: the contacts no exception lets through */
const BLOCKS: ContactFilter = (c) => (D_ACCEPT === null || D_ACCEPT(c)) && !excepted(c);

/** Do the exceptions let every contact with the mover's own side through, whatever the contact? (A teammate contact's
 *  own facts, overlapping and flying against walking, only ever add matches: an exception that matches without them
 *  matches with them.) The queue exception does once a Pokémon has been held up by its side long enough */
function teamPasses(ctx: SimContext, context: ContactContext, blockT: number): boolean {
  const f = FACTS;
  f.teammates = true; f.overlapping = false; f.flyingVsGround = false; f.context = context; f.blockedByTeam = blockT; f.blockedByFoe = 0;
  return exceptionFor(ctx.rules.collision, f) !== null;
}

/** the shortcut found a teammate the move meets: what `excepted` counts and notes for it (the queue clock) */
function teamMet(ctx: SimContext) {
  const S = ctx.contactStats;
  S.contacts++; S.softs++;
  D_TEAM = true;
}

/** One move's contacts, resolved (`settle`): the first contact no exception lets through (FIRST), the move clipped at it,
 *  and, when the response slides, the slide along its side clipped at the first contact on that leg that blocks
 *  (SECOND; no second slide). END holds the end.
 *
 *  Task PC-P (the crowd's cost, docs/COLLISION.md "Cost"): when the exceptions let every teammate through (an enemy held
 *  up by its own side: the queue exception), only the player can block the move, so the detection asks the player alone,
 *  and whether the move meets any teammate before the player (the queue clock) stops at the first one. The same answer
 *  as asking every body (the reference pin, tests/contactref.test.ts), without a pass over a packed crowd per mover */
const FIRST: Contact = { other: -2, t: 1, nx: 0, nz: 0, overlapping: false };
const SECOND: Contact = { other: -2, t: 1, nx: 0, nz: 0, overlapping: false };
const END: [number, number] = [0, 0];

/** Returns the response to the first contact, or null when the move meets nothing that blocks (END is then the move's
 *  end) */
function settle(ctx: SimContext, mover: number, x0: number, z0: number, x1: number, z1: number, y: number, h: number, r: number, context: ContactContext, blockT: number, moveKey: string | undefined): CollisionResponse | null {
  END[0] = x1; END[1] = z1; SECOND.other = -2;
  ctx.contactStats.moves++;
  D_CTX = ctx; D_MOVER = mover; D_CONTEXT = context; D_BLOCKT = blockT; D_TEAM = false;
  const team = mover !== PLAYER && !NEAR_REFERENCE.on && teamPasses(ctx, context, blockT);
  if (team) ctx.contactStats.shortcuts++;
  const found = firstContact(ctx, mover, x0, z0, x1, z1, y, h, r, FIRST, BLOCKS, -2, team ? SIDE_PLAYER : SIDE_ALL);
  // the teammates the full query would have looked at: those met before the first contact (or anywhere, with none)
  if (team && meetsTeammate(ctx, mover, x0, z0, x1, z1, y, h, r, found ? FIRST.t : 2)) teamMet(ctx);
  if (!found) return null;
  const resp = responseFor(ctx.rules.collision, context, moveKey);
  const skin = ctx.rules.collision.skin;
  // to the contact, less the skin
  const dx = x1 - x0, dz = z1 - z0, L = dhypot(dx, dz);
  const t = L > 0 ? Math.max(0, FIRST.t - skin / L) : 0;
  const qx = x0 + dx * t, qz = z0 + dz * t;
  END[0] = qx; END[1] = qz;
  if (!resp.slide || resp.stop) return resp;
  // the rest of the move along the other's side (its part into the other removed)
  const rx = dx * (1 - t), rz = dz * (1 - t);
  const into = rx * FIRST.nx + rz * FIRST.nz;
  const sx = qx + rx - (into < 0 ? into * FIRST.nx : 0), sz = qz + rz - (into < 0 ? into * FIRST.nz : 0);
  if (sx === qx && sz === qz) return resp;
  const second = firstContact(ctx, mover, qx, qz, sx, sz, y, h, r, SECOND, BLOCKS, FIRST.other, team ? SIDE_PLAYER : SIDE_ALL);
  if (team && !D_TEAM && meetsTeammate(ctx, mover, qx, qz, sx, sz, y, h, r, second ? SECOND.t : 2, FIRST.other)) teamMet(ctx);
  if (!second) { END[0] = sx; END[1] = sz; return resp; }
  ctx.contactStats.blocks++;
  const ex = sx - qx, ez = sz - qz, el = dhypot(ex, ez);
  const t2 = el > 0 ? Math.max(0, SECOND.t - skin / el) : 0;
  END[0] = qx + ex * t2; END[1] = qz + ez * t2;
  return resp;
}

/** The player's contacts this tick (sim/player.ts, after its body step from (px, py, pz)). `scripted`: the body ran the
 *  dash integrator. Moves the body back to the contact through the world's mover when it met one */
export function collidePlayer(ctx: SimContext, px: number, py: number, pz: number, scripted: boolean, foot: number, height: number, stepUp: number) {
  if (!ContactClock.now) { playerContacts(ctx, px, py, pz, scripted, foot, height, stepUp); return; }
  const t0 = ContactClock.now();
  playerContacts(ctx, px, py, pz, scripted, foot, height, stepUp);
  ContactClock.ms += ContactClock.now() - t0;
}
function playerContacts(ctx: SimContext, px: number, py: number, pz: number, scripted: boolean, foot: number, height: number, stepUp: number) {
  bodyContacts(ctx, ctx.player, px, py, pz, scripted, foot, height, stepUp, spendContact);
}
/** the dash a body is in: s left, the move (its own response), the hit's knockback, and whether it is the Reflex dash */
export interface DashState { dashT: number; dashMove: string; dashKnock: number; reflexDash: boolean }
/** what the first contact (FIRST) does to the other body, called before the mover is moved back to it */
type OnContact = (ctx: SimContext, context: ContactContext, resp: CollisionResponse, v: number, back: number) => void;
/** the player's real body: the shove, the event, and the charge's touch. It strikes the Pokémon unless this charge struck
 *  it already (PC-R, the owner's "One hit per Pokémon"), with or without the hit's own knockback */
const spendContact: OnContact = (ctx, context, resp, v, back) => {
  report(ctx, PLAYER, FIRST, context, resp, v, back);
  if (context === 'dash' && FIRST.other !== PLAYER) dashContactHit(ctx, FIRST.other, resp.hitKnock);
};
/** the contacts of the field Pokémon's body `b` (the player's, or a copy) after its step from (px, py, pz) */
function bodyContacts(ctx: SimContext, b: LocoBody & DashState, px: number, py: number, pz: number, scripted: boolean, foot: number, height: number, stepUp: number, met: OnContact) {
  if (!playerTakesPart(ctx)) return;
  const P = ctx.player, C = ctx.rules.collision;
  if (b.x === px && b.z === pz) return;
  // the context: a move's dash is an attack; the Reflex dash (an evade) is another action, as are Guard and carrying
  const context: ContactContext = scripted ? (b.reflexDash ? 'other' : 'dash')
    : dhypot(b.kx, b.kz) > C.knockMin ? 'knock' : P.guardT >= 0 || P.carrying ? 'other' : 'move';
  const resp = settle(ctx, PLAYER, px, pz, b.x, b.z, Math.min(py, b.y), height + Math.abs(b.y - py), partnerRadius(P.species, ctx.rules), context, 0, scripted && !b.reflexDash ? b.dashMove : undefined);
  if (!resp) return;
  const [v, back] = forces(ctx, PLAYER, FIRST, resp, (b.vx + b.kx) * -FIRST.nx + (b.vz + b.kz) * -FIRST.nz, scripted ? b.dashKnock : 0);
  if (resp.stop && scripted) b.dashT = 0;
  met(ctx, context, resp, v, back);
  // the body back to its start, then the clipped move (and the tick's vertical travel) through the world's mover
  const dy = b.y - py, ex = END[0], ez = END[1];
  b.x = px; b.y = py; b.z = pz;
  moveBodyBy(worldOf(ctx), b, ex - px, dy, ez - pz, stepUp, foot, height);
  // the velocity into the others ends (its part along the side is kept)
  killInto(b, FIRST.nx, FIRST.nz);
  if (SECOND.other !== -2) killInto(b, SECOND.nx, SECOND.nz);
  // the bounce (PC-R): knockback away from the other body
  if (back > 0) { b.kx += FIRST.nx * back; b.kz += FIRST.nz * back; }
}
/** The contacts of a copy of the player's body (sim/attacktrace.ts, a charge ahead of time): the same rules, and nothing but
 *  `b` changes. `accept` leaves bodies out. Returns the enemy a charge ran into, which its touch would strike (−2: none) */
export function ghostContacts(ctx: SimContext, b: LocoBody & DashState, px: number, py: number, pz: number, scripted: boolean, foot: number, height: number, stepUp: number, accept: ContactFilter): number {
  const real = ctx.contactStats, t = RMAX_TICK, c = RMAX_CTX, m = RMAX;
  GHOST_STATS ??= newContactStats();
  ctx.contactStats = GHOST_STATS; D_ACCEPT = accept; TOUCHED = -2;
  bodyContacts(ctx, b, px, py, pz, scripted, foot, height, stepUp, noteContact);
  ctx.contactStats = real; D_ACCEPT = null; RMAX_TICK = t; RMAX_CTX = c; RMAX = m;
  return TOUCHED;
}
let GHOST_STATS: ContactStats | null = null, TOUCHED = -2;
const noteContact: OnContact = (_ctx, context) => { if (context === 'dash') TOUCHED = FIRST.other; };

/** remove a body's velocity and knockback into a contact (normal from the other toward the body) */
function killInto(b: { vx: number; vz: number; kx: number; kz: number }, nx: number, nz: number) {
  const v = b.vx * nx + b.vz * nz; if (v < 0) { b.vx -= v * nx; b.vz -= v * nz; }
  const k = b.kx * nx + b.kz * nz; if (k < 0) { b.kx -= k * nx; b.kz -= k * nz; }
}

const FORCES: [number, number] = [0, 0];
/** what a response gives: the shove's speed on the other body and the mover's bounce-back speed (m/s, 0: none; PC-R) */
function forces(ctx: SimContext, mover: number, c: Contact, resp: CollisionResponse, speedIn: number, force: number): [number, number] {
  const mm = massOf(ctx, mover), om = massOf(ctx, c.other), vin = Math.max(0, speedIn);
  FORCES[0] = c.overlapping ? 0 : shoveSpeed(resp, mm, om, resistanceOf(ctx, c.other), vin, force);
  FORCES[1] = c.overlapping ? 0 : reboundSpeed(resp, mm, om, vin);
  return FORCES;
}
/** spend the shove `v` on the other body, and say so (the event, the counts); `back`: the mover's bounce */
function report(ctx: SimContext, mover: number, c: Contact, context: ContactContext, resp: CollisionResponse, v: number, back: number): void {
  const S = ctx.contactStats;
  if (v > 0) { shove(ctx, c.other, c.nx, c.nz, v); S.shoves++; } else S.blocks++;
  if (resp.stop) S.stops++;
  if (back > 0) S.bounces++;
  const x = mover === PLAYER ? ctx.player.x : ctx.enemies.x[mover], z = mover === PLAYER ? ctx.player.z : ctx.enemies.z[mover];
  ctx.events.push({ t: 'contact', x, z, mover, other: c.other, context, shove: v });
}

const E_VEL = { vx: 0, vz: 0, kx: 0, kz: 0 };

/** An enemy's contacts this tick (sim/enemies.ts, before its move from (ox, oz) to (nx, nz) is resolved against the
 *  world). Writes the end to move to into `out`; the enemy's velocity, knockback and charge are updated */
export function collideEnemy(ctx: SimContext, i: number, ox: number, oz: number, nx: number, nz: number, dt: number, out: [number, number]): void {
  if (!ContactClock.now) { enemyContacts(ctx, i, ox, oz, nx, nz, dt, out); return; }
  const t0 = ContactClock.now();
  enemyContacts(ctx, i, ox, oz, nx, nz, dt, out);
  ContactClock.ms += ContactClock.now() - t0;
}
function enemyContacts(ctx: SimContext, i: number, ox: number, oz: number, nx: number, nz: number, dt: number, out: [number, number]): void {
  out[0] = nx; out[1] = nz;
  const E = ctx.enemies, C = ctx.rules.collision, sp = ctx.speciesIndex[E.species[i]];
  const charging = sp.behaviour === 'charger' && E.state[i] === 2;
  const context: ContactContext = charging ? 'dash'
    : dhypot(E.kx[i], E.kz[i]) > C.knockMin ? 'knock'
    : E.state[i] === THROWING || (sp.behaviour === 'charger' && E.state[i] === 1) ? 'other' : 'move';
  const resp = settle(ctx, i, ox, oz, nx, nz, E.y[i], E.tall[i], E.radius[i], context, E.blockT[i], undefined);
  // the queue exception's clock: it runs while the move meets its own side (blocked by them, or let through by an
  // exception), so a queue that went soft stays soft while it is still pressed against them; it resets when free
  if (!resp) { E.blockT[i] = D_TEAM ? E.blockT[i] + dt : 0; return; }
  const [v, back] = forces(ctx, i, FIRST, resp, (E.vx[i] + E.kx[i]) * -FIRST.nx + (E.vz[i] + E.kz[i]) * -FIRST.nz, 0);
  report(ctx, i, FIRST, context, resp, v, back);
  if (resp.stop && charging) { E.state[i] = 0; E.attackCd[i] = ctx.rules.enemy.chargeCooldown; }
  // held up by its own side (the queue exception's clock)
  E.blockT[i] = FIRST.other !== PLAYER || D_TEAM ? E.blockT[i] + dt : 0;
  out[0] = Math.fround(END[0]); out[1] = Math.fround(END[1]);
  E_VEL.vx = E.vx[i]; E_VEL.vz = E.vz[i]; E_VEL.kx = E.kx[i]; E_VEL.kz = E.kz[i];
  killInto(E_VEL, FIRST.nx, FIRST.nz);
  if (SECOND.other !== -2) killInto(E_VEL, SECOND.nx, SECOND.nz);
  // the bounce (PC-R): knockback away from the other body
  if (back > 0) { E_VEL.kx += FIRST.nx * back; E_VEL.kz += FIRST.nz * back; }
  E.vx[i] = E_VEL.vx; E.vz[i] = E_VEL.vz; E.kx[i] = E_VEL.kx; E.kz[i] = E_VEL.kz;
}
