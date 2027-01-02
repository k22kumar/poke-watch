// What an attack meets of an actor (task HB2; D80, D81; docs/SIZING.md "The hit body"): one module answers it for every attack,
// for the crosshair, for which enemies count and for the aim distance.
//
// Two forms. `today`, and every Pokémon that is not in the trial: the upright cylinder of rules.size, which also walks, pushes
// and is touched. Otherwise one to four pieces (src/rules/hitbodies.ts): balls swept between two points, placed by the pose and
// turned with the facing. Loose bodies (rocks, eggs) are always their cylinder.
//
// The pose belongs to the simulation (enemyPicture, ownPicture): the action, standing or walking, and its clock. The renderer
// draws the same picture number. Nothing here reads the renderer or the camera.
//
// An attack meets the body from its own direction: the way a shot flies, a beam points, a strike or a charge goes. The sprites
// are drawn from above, so what is farther from the attacker stands higher, and a card keeps its full height at a steep angle
// (BodyArt): bodyFrom() sets this up from the direction, and the pieces are placed by it. An area has no direction: it meets
// the steady body, the pieces at their mean places, so a pose cannot dodge it.
//
// Usage: bodyFrom(direction), then loadBody(actor): the number of pieces, 0 for the cylinder (in CYL). The questions below then
// speak of the loaded body. A reader with an arithmetic of its own for the cylinder keeps it, so `today` is today's to the bit.

import { datan2, dcos, dsin } from '../core/detmath';
import { artOf, hitBodyRow, pictureAt, type BodyArt, type HitBodyRow, type HitShape, type Places } from '../rules/hitbodies';
import { bodyOf, partnerHeight, partnerRadius } from '../rules/sizing';
import type { SpeciesDef } from '../rules/species';
import { BODY_KINDS, BODY_TEMPLATES } from '../rules/materials';
import { SK } from '../world/sight';
import type { Player, SimContext } from './types';

// ------------------------------------------------------------------------------------------- who has pieces

interface Row { row: HitBodyRow; /** m: the drawn core at size 1 */ core: number; /** how far it reaches from its middle over the ground, in any picture (share), and as far as that from any direction, a card that
   *  leans back at a steep one included */ reach: number; span: number; /** its largest piece */ main: number }
/** the rows of the setting in force, by species. Made again when the setting, the trial or the size rules change */
const SET = { shape: 'today' as HitShape, trial: null as readonly string[] | null, size: null as unknown, art: artOf('today') as BodyArt, rows: new Map<SpeciesDef, Row | null>() };
function rowOf(ctx: SimContext, sp: SpeciesDef): Row | null {
  const R = ctx.rules;
  if (R.hitBody.shape === 'today') return null;
  if (SET.shape !== R.hitBody.shape || SET.trial !== R.hitBody.trial || SET.size !== R.size) {
    SET.shape = R.hitBody.shape; SET.trial = R.hitBody.trial; SET.size = R.size; SET.art = artOf(SET.shape); SET.rows.clear();
  }
  let a = SET.rows.get(sp);
  if (a === undefined) {
    const row = R.hitBody.trial.includes(sp.id) ? hitBodyRow(sp.id, SET.shape) : null;
    a = null;
    if (row) {
      const st = SET.art.stretch;
      let reach = 0, span = 0;
      for (const L of [row.idle, row.walk, [row.steady]]) for (const s of L) for (let o = 0; o < s.length; o += 3) {
        const out = Math.sqrt(s[o] * s[o] + s[o + 2] * s[o + 2]), r = row.r[Math.floor(o / 6)];
        reach = Math.max(reach, out + r);
        // leaned all the way, its height lies over the ground
        span = Math.max(span, out + r, st > 0 ? out + (s[o + 1] + out * (SET.art.tilt + 1)) * st + r : 0);
      }
      a = { row, core: bodyOf(sp, R.size).visualM, reach, span, main: row.r.indexOf(Math.max(...row.r)) };
    }
    SET.rows.set(sp, a);
  }
  return a;
}
const speciesOf = (ctx: SimContext, kind: number, id: number): SpeciesDef | null => (kind === SK.enemy ? ctx.speciesIndex[ctx.enemies.species[id]] : kind === SK.player ? ctx.players[id].species : null);

/** does any Pokémon have pieces in this run? */
export const posed = (ctx: SimContext) => ctx.rules.hitBody.shape !== 'today';
/** m: how far the hit body of enemy e reaches from its middle over the ground, in any pose. `any`: from any direction, a steep
 *  one included (the margin of a search) */
export function hitReach(ctx: SimContext, e: number, any = false): number {
  const a = posed(ctx) ? rowOf(ctx, ctx.speciesIndex[ctx.enemies.species[e]]) : null;
  return a ? (any ? a.span : a.reach) * a.core * ctx.enemies.size[e] : ctx.enemies.radius[e];
}
/** m round an attack in which to look for the middles of the enemies it may touch: `least`, and as far as a hit body reaches */
export function searchRoom(ctx: SimContext, least: number, any = false): number {
  const E = ctx.enemies;
  if (posed(ctx)) for (let e = 0; e < E.hi; e++) if (E.alive[e]) least = Math.max(least, hitReach(ctx, e, any));
  return least;
}
/** does the attack of bodyFrom come so steeply that a card leans back? */
export const steep = () => FROM.lean;

// ------------------------------------------------------------------------------------------- the pose

/** the picture enemy e shows when it is well: always walking, by the way it has gone (E.animT) */
export function enemyPicture(ctx: SimContext, e: number): number {
  return pictureAt(ctx.speciesIndex[ctx.enemies.species[e]].id, 'walk', ctx.enemies.animT[e]);
}
/** the player's own Pokémon: walking when it moves or is in the air, else standing by the run's clock */
export const ownAction = (P: Player): 'walk' | 'idle' => (P.moving || !P.grounded ? 'walk' : 'idle');
export function ownPicture(ctx: SimContext, P: Player): number {
  const action = ownAction(P);
  return pictureAt(P.species.id, action, action === 'walk' ? P.animT : ctx.time);
}

// ------------------------------------------------------------------------------------------- the loaded body

/** the upright cylinder of the loaded actor: always filled */
export const CYL = { x: 0, z: 0, y0: 0, y1: 0, r: 0 };
function cylinder(ctx: SimContext, kind: number, id: number): void {
  if (kind === SK.enemy) { const E = ctx.enemies; CYL.x = E.x[id]; CYL.z = E.z[id]; CYL.y0 = E.y[id]; CYL.y1 = E.y[id] + E.tall[id]; CYL.r = E.radius[id]; }
  else if (kind === SK.player) { const P = ctx.players[id]; CYL.x = P.x; CYL.z = P.z; CYL.y0 = P.y; CYL.y1 = P.y + partnerHeight(P.species, ctx.rules); CYL.r = partnerRadius(P.species, ctx.rules); }
  else { const B = ctx.bodies, r = BODY_TEMPLATES[BODY_KINDS[B.kind[id]]].radius; CYL.x = B.x[id]; CYL.z = B.z[id]; CYL.y0 = B.y[id]; CYL.y1 = B.y[id] + 2 * r; CYL.r = r; }
}
/** the pieces of the loaded body in the world: seven numbers each (the two ends, the radius) */
export const PIECE = new Float64Array(7 * 8);
/** how many the loaded body has (0: the cylinder), and its largest */
let N = 0, MAIN = 0;

/** the direction of the attack: its heading over the ground, and what the art makes of it (the header) */
const FROM = { dx: 2, dy: 0, dz: 0, art: null as BodyArt | null, hx: 0, hz: 1, up: 1, away: 0, lean: false, lc: 1, ls: 0 };
/** An attack that goes along (dx, dy, dz), of any length, is about to ask for bodies */
export function bodyFrom(dx: number, dy: number, dz: number): void {
  const A = SET.art;
  if (dx === FROM.dx && dy === FROM.dy && dz === FROM.dz && A === FROM.art) return;
  FROM.dx = dx; FROM.dy = dy; FROM.dz = dz; FROM.art = A;
  const flat = Math.sqrt(dx * dx + dz * dz), L = Math.sqrt(flat * flat + dy * dy);
  // straight up or down there is no heading: the body's own side is as good as any
  if (flat > 1e-9) { FROM.hx = dx / flat; FROM.hz = dz / flat; } else { FROM.hx = 0; FROM.hz = 1; }
  FROM.up = 1; FROM.away = A.tilt; FROM.lean = false;
  if (!(A.stretch > 0) || !(L > 0)) return;
  // a card: its full height shows from any angle. Up to the stretch it does that upright; beyond, it leans back
  const c = flat / L, s = -dy / L, least = 1 / A.stretch;
  if (c >= least) { FROM.up = 1 / c; FROM.away = (A.tilt - s) / c; return; }
  const s0 = (s < 0 ? -1 : 1) * Math.sqrt(1 - least * least);
  FROM.up = A.stretch; FROM.away = (A.tilt - s0) * A.stretch;
  FROM.lean = true; FROM.lc = c * least + s * s0; FROM.ls = s * least - c * s0;
}
function put(a: Row, places: Places, x: number, y: number, z: number, facing: number, size: number, steady: boolean): number {
  const fx = dsin(facing), fz = dcos(facing), m = a.core * size, n = a.row.r.length;
  for (let p = 0; p < n; p++) {
    for (let e = 0; e < 2; e++) {
      const o = p * 6 + e * 3, side = places[o] * m, up = places[o + 1] * m, fwd = places[o + 2] * m;
      // the right of a heading (x, z) is (−z, x)
      let px = fx * fwd - fz * side, pz = fz * fwd + fx * side, h = up;
      if (!steady) {
        const away = px * FROM.hx + pz * FROM.hz;
        h = up * FROM.up + away * FROM.away;
        if (FROM.lean) { const back = away * FROM.lc + h * FROM.ls - away; h = h * FROM.lc - away * FROM.ls; px += back * FROM.hx; pz += back * FROM.hz; }
      }
      const q = p * 7 + e * 3;
      PIECE[q] = x + px; PIECE[q + 1] = y + h; PIECE[q + 2] = z + pz;
    }
    PIECE[p * 7 + 6] = a.row.r[p] * m;
  }
  MAIN = a.main;
  return n;
}
function load(ctx: SimContext, kind: number, id: number, steady: boolean): number {
  cylinder(ctx, kind, id);
  N = 0;
  if (!posed(ctx)) return 0;
  const sp = speciesOf(ctx, kind, id), a = sp && rowOf(ctx, sp);
  if (!a) return 0;
  if (FROM.art !== SET.art) bodyFrom(FROM.dx, FROM.dy, FROM.dz);
  const R = a.row;
  if (kind === SK.enemy) {
    const E = ctx.enemies, L = R.walk;
    N = put(a, steady ? R.steady : L.length > 1 ? L[enemyPicture(ctx, id)] : L[0], E.x[id], E.y[id], E.z[id], E.facing[id], E.size[id], steady);
  } else {
    const P = ctx.players[id], L = R[ownAction(P)];
    N = put(a, steady ? R.steady : L.length > 1 ? L[ownPicture(ctx, P)] : L[0], P.x, P.y, P.z, P.facing, 1, steady);
  }
  return N;
}
/** Load actor (kind, id) as the attack of bodyFrom meets it: the number of its pieces (PIECE), 0: the upright cylinder (CYL) */
export function loadBody(ctx: SimContext, kind: number, id: number): number { return load(ctx, kind, id, false); }
/** the same with no pose and no direction: what an area meets */
export function loadSteady(ctx: SimContext, kind: number, id: number): number { return load(ctx, kind, id, true); }

// ------------------------------------------------------------------------------------------- questions about the loaded pieces

/** the answer of the last question that gives a point, and the piece it is on */
export const AT = { x: 0, y: 0, z: 0, k: 0 };

/** the point of piece k's middle line nearest to (x, y, z), into AT; returns its distance */
export function nearLine(k: number, x: number, y: number, z: number): number {
  const q = k * 7, ax = PIECE[q], ay = PIECE[q + 1], az = PIECE[q + 2], bx = PIECE[q + 3] - ax, by = PIECE[q + 4] - ay, bz = PIECE[q + 5] - az, L = bx * bx + by * by + bz * bz;
  let u = L > 0 ? ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / L : 0;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  AT.x = ax + bx * u; AT.y = ay + by * u; AT.z = az + bz * u; AT.k = k;
  return Math.sqrt((x - AT.x) ** 2 + (y - AT.y) ** 2 + (z - AT.z) ** 2);
}
/** the distance over the ground from (x, z) to piece k's middle line */
export function flatTo(k: number, x: number, z: number): number {
  const q = k * 7, ax = PIECE[q], az = PIECE[q + 2], bx = PIECE[q + 3] - ax, bz = PIECE[q + 5] - az, L = bx * bx + bz * bz;
  let u = L > 0 ? ((x - ax) * bx + (z - az) * bz) / L : 0;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  const dx = x - ax - bx * u, dz = z - az - bz * u;
  return Math.sqrt(dx * dx + dz * dz);
}
/** the lowest and the highest point of piece k */
export const lowOf = (k: number) => Math.min(PIECE[k * 7 + 1], PIECE[k * 7 + 4]) - PIECE[k * 7 + 6];
export const highOf = (k: number) => Math.max(PIECE[k * 7 + 1], PIECE[k * 7 + 4]) + PIECE[k * 7 + 6];

/** where the way from (ox, oy, oz) along the unit (dx, dy, dz), `len` m long, comes nearest to piece k's middle line: the distance
 *  between them. WAY_T: how far along the way; AT: the point of the middle line */
export let WAY_T = 0;
export function wayTo(k: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number {
  const q = k * 7, ax = PIECE[q], ay = PIECE[q + 1], az = PIECE[q + 2], bx = PIECE[q + 3] - ax, by = PIECE[q + 4] - ay, bz = PIECE[q + 5] - az;
  const e = bx * bx + by * by + bz * bz, rx = ox - ax, ry = oy - ay, rz = oz - az, f = bx * rx + by * ry + bz * rz, c = dx * rx + dy * ry + dz * rz, b = dx * bx + dy * by + dz * bz, D = e - b * b;
  const clip = (v: number) => (v < 0 ? 0 : v > len ? len : v);
  let t = D > 1e-12 ? clip((b * f - c * e) / D) : clip(-c), u = e > 0 ? (b * t + f) / e : 0;
  if (u < 0) { u = 0; t = clip(-c); } else if (u > 1) { u = 1; t = clip(b - c); }
  WAY_T = t; AT.x = ax + bx * u; AT.y = ay + by * u; AT.z = az + bz * u; AT.k = k;
  return Math.sqrt((ox + dx * t - AT.x) ** 2 + (oy + dy * t - AT.y) ** 2 + (oz + dz * t - AT.z) ** 2);
}

/** the first of a ball's way into the loaded pieces: how far along, −1 when it meets none, and the outward normal there */
export const ENTRY = { nx: 0, ny: 0, nz: 0, k: 0 };
/** the ball starts at (ox, oy, oz), goes along the unit (dx, dy, dz) for `len` m, and has radius `r` */
export function enterPieces(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number, r: number): number {
  let best = -1;
  for (let k = 0; k < N; k++) { const t = enterPiece(k, ox, oy, oz, dx, dy, dz, len, r); if (t >= 0 && (best < 0 || t < best)) { best = t; ENTRY.k = k; } }
  if (best < 0) return -1;
  if (best === 0) { ENTRY.nx = -dx; ENTRY.ny = -dy; ENTRY.nz = -dz; return 0; }
  const x = ox + dx * best, y = oy + dy * best, z = oz + dz * best, L = nearLine(ENTRY.k, x, y, z) || 1;
  ENTRY.nx = (x - AT.x) / L; ENTRY.ny = (y - AT.y) / L; ENTRY.nz = (z - AT.z) / L;
  return best;
}
/** the same for piece k alone */
export function enterPiece(k: number, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number, r: number): number {
  const q = k * 7, R = PIECE[q + 6] + r, ax = PIECE[q], ay = PIECE[q + 1], az = PIECE[q + 2], bx = PIECE[q + 3] - ax, by = PIECE[q + 4] - ay, bz = PIECE[q + 5] - az;
  const px = ox - ax, py = oy - ay, pz = oz - az, bb = bx * bx + by * by + bz * bz, bd = bx * dx + by * dy + bz * dz, bp = bx * px + by * py + bz * pz;
  // it starts inside
  let u = bb > 0 ? bp / bb : 0;
  u = u < 0 ? 0 : u > 1 ? 1 : u;
  if ((px - bx * u) ** 2 + (py - by * u) ** 2 + (pz - bz * u) ** 2 <= R * R) return 0;
  let best = Infinity;
  const pd = px * dx + py * dy + pz * dz, pp = px * px + py * py + pz * pz, a = bb - bd * bd;
  // the side between the ends
  if (a > 1e-12) {
    const b = bb * pd - bp * bd, h = b * b - a * (bb * (pp - R * R) - bp * bp);
    if (h >= 0) { const t = (-b - Math.sqrt(h)) / a, y = bp + t * bd; if (t >= 0 && y >= 0 && y <= bb) best = t; }
  }
  // the two round ends
  const h1 = pd * pd - (pp - R * R);
  if (h1 >= 0) { const t = -pd - Math.sqrt(h1); if (t >= 0 && t < best) best = t; }
  const ex = px - bx, ey = py - by, ez = pz - bz, ed = ex * dx + ey * dy + ez * dz, h2 = ed * ed - (ex * ex + ey * ey + ez * ez - R * R);
  if (h2 >= 0) { const t = -ed - Math.sqrt(h2); if (t >= 0 && t < best) best = t; }
  return best <= len ? best : -1;
}

// ------------------------------------------------------------------------------------------- whole questions

/** the middle of enemy e, where a homing shot and a chain fly to, into MID: of its largest piece, at rest, so that it does not
 *  flap with a wing */
export const MID = { x: 0, y: 0, z: 0 };
export function middleOf(ctx: SimContext, e: number): typeof MID {
  const E = ctx.enemies;
  if (posed(ctx) && loadSteady(ctx, SK.enemy, e)) { const q = MAIN * 7; MID.x = (PIECE[q] + PIECE[q + 3]) / 2; MID.y = (PIECE[q + 1] + PIECE[q + 4]) / 2; MID.z = (PIECE[q + 2] + PIECE[q + 5]) / 2; }
  else { MID.x = E.x[e]; MID.y = E.y[e] + E.tall[e] / 2; MID.z = E.z[e]; }
  return MID;
}
/** does an area (the circle round (x, z) with radius r, at any height) touch enemy e? */
export function areaTouches(ctx: SimContext, e: number, x: number, z: number, r: number): boolean {
  const E = ctx.enemies, n = posed(ctx) ? loadSteady(ctx, SK.enemy, e) : 0;
  if (!n) { const rr = r + E.radius[e], dx = E.x[e] - x, dz = E.z[e] - z; return dx * dx + dz * dz <= rr * rr; }
  for (let k = 0; k < n; k++) if (flatTo(k, x, z) <= r + PIECE[k * 7 + 6]) return true;
  return false;
}
/** A ball that flies level along (dx, dz), for the older flat checks: is its middle (x, z) within `r` m of a piece over the ground,
 *  and its height y no more than `pad` above or below that piece? Only for an actor with pieces (loadBody) */
export function flatTouch(ctx: SimContext, kind: number, id: number, x: number, z: number, r: number, y: number, pad: number, dx: number, dz: number): boolean {
  bodyFrom(dx, 0, dz);
  const n = loadBody(ctx, kind, id);
  for (let k = 0; k < n; k++) if (flatTo(k, x, z) <= r + PIECE[k * 7 + 6] && y >= lowOf(k) - pad && y <= highOf(k) + pad) return true;
  return false;
}
/** the same for a beam that runs level from (x, z) along the unit (ux, uz) for `len` m, `r` wide to each side, at any height */
export function flatLine(ctx: SimContext, e: number, x: number, z: number, ux: number, uz: number, len: number, r: number): boolean {
  bodyFrom(ux, 0, uz);
  const n = loadBody(ctx, SK.enemy, e);
  for (let q = 1; q < n * 7; q += 7) PIECE[q] = PIECE[q + 3] = 0;
  for (let k = 0; k < n; k++) if (wayTo(k, x, 0, z, ux, 0, uz, len) <= r + PIECE[k * 7 + 6]) return true;
  return false;
}
/** has this actor pieces in the setting in force? */
export const inPieces = (ctx: SimContext, kind: number, id: number): boolean => { if (!posed(ctx)) return false; const sp = speciesOf(ctx, kind, id); return sp !== null && rowOf(ctx, sp) !== null; };

/** Where each part of enemy e stands for a volley from (ox, oy, oz) along the unit (ux, uy, uz) with the heading (hx, hz), whose shots
 *  stray to the side: `part` gets the angle beside it (rad) and the half angle of its width, grown by the shot's radius `r`. The
 *  strays lie in one plane, through the way and its level side. So of a piece only what reaches that plane counts: five points
 *  along it. Nothing behind */
export function eachWidth(ctx: SimContext, e: number, ox: number, oy: number, oz: number, ux: number, uy: number, uz: number, hx: number, hz: number, r: number, part: (off: number, half: number) => void): void {
  const one = (x: number, y: number, z: number, R: number) => {
    const ahead = (x - ox) * ux + (y - oy) * uy + (z - oz) * uz;
    if (ahead > 0) part(datan2((x - ox) * hz - (z - oz) * hx, ahead), datan2(R, ahead));
  };
  bodyFrom(ux, uy, uz);
  const n = loadBody(ctx, SK.enemy, e);
  if (!n) one(CYL.x, (CYL.y0 + CYL.y1) / 2, CYL.z, CYL.r + r);
  // the plane's normal: across the way and its side (hz, 0, −hx)
  const nx = -uy * hx, ny = uz * hz + ux * hx, nz = -uy * hz;
  for (let k = 0; k < n; k++) {
    const q = k * 7, R = PIECE[q + 6] + r, a = (PIECE[q] - ox) * nx + (PIECE[q + 1] - oy) * ny + (PIECE[q + 2] - oz) * nz, b = (PIECE[q + 3] - ox) * nx + (PIECE[q + 4] - oy) * ny + (PIECE[q + 5] - oz) * nz, d = b - a;
    // from where to where along its middle line it lies within R of the plane
    let u0 = 0, u1 = 1;
    if (Math.abs(d) > 1e-9) { const p = (-R - a) / d, w = (R - a) / d; u0 = Math.max(0, Math.min(p, w)); u1 = Math.min(1, Math.max(p, w)); } else if (Math.abs(a) > R) continue;
    if (u0 > u1) continue;
    for (const s of [0.5, 0.25, 0.75, 0, 1]) {
      const u = u0 + (u1 - u0) * s, off = a + d * u, at = (j: number) => PIECE[q + j] + (PIECE[q + 3 + j] - PIECE[q + j]) * u;
      one(at(0), at(1), at(2), Math.sqrt(Math.max(0, R * R - off * off)));
    }
  }
}
