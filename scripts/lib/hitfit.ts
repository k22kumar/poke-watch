// The fit of the hit bodies to the pictures (task HB2; docs/PIPELINE.md "The hit bodies"; the table: src/content/hitbodies.ts,
// written by scripts/hitfit.ts). A generator: its numbers are its own working, and the sim never reads the art.
//
//   the pictures  every standing and walking picture from its eight sides, in texels around the feet. Flames are taken out by
//                 their colours, and an opening by a small disc takes the thin details away (whiskers, tail tips). Only what
//                 is above the ground counts
//   the body      up to four pieces of one size each (src/rules/hitbodies.ts), seen from each side as the art is drawn: what is
//                 farther away stands higher (SPRITE_ART.tilt). A piece is a stadium there
//   the fit       a seeded search for the places with the largest overlap ÷ union over the eight sides of a picture together.
//                 Each picture starts from its neighbour's places and pays for the way to both neighbours, so a piece keeps its
//                 body part. A piece also pays for having too little of the picture behind it
//   fixed, moving the still body is the same search over all pictures at once. It is written where it meets the marks and the
//                 moving one adds less than GAIN
// Lengths are shares of the drawn core (visualM). Only + − × ÷ and sqrt decide, so every machine writes the same table.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { DIRS, TEXELS_PER_METRE } from '../../src/assets/art';
import { Rng } from '../../src/core/rng';
import { SPRITE_ART, type HitBodyRow, type PoseAction } from '../../src/rules/hitbodies';
import { bodyOf } from '../../src/rules/sizing';
import { SPECIES_BY_ID } from '../../src/rules/species';
import { framePixels, spriteOutline } from './silhouette';

/** the marks: the share of the picture outside the body and the share of the body with no picture behind it (means over the
 *  pictures), the first of the two in the worst picture from the worst side, and the least share of any one piece that has
 *  the picture behind it, in any picture */
export const MARKS = { missed: 0.12, empty: 0.18, worst: 0.25, backed: 0.4 };
/** HB's stricter scores, printed and never judged (docs/tasks/HB2.md): the largest lump left outside in any picture (radius, as
 *  a share of the core), the share of the worst picture that a `room` m shot misses, and the least backing of any piece */
export const STRICT = { lump: 0.1, shot: 0.01, room: 0.4, backed: 0.6 };
/** the overlap ÷ union a moving body must add over the still one */
export const GAIN = 0.03;
/** the most pieces, and the disc of the opening (m) */
export const MOST = 4, DETAIL = 0.07;
export const ACTIONS: readonly PoseAction[] = ['walk', 'idle'];
/** Why a Pokémon of the table may miss a basic mark (MARKS). A name goes away when its body meets them (tests/hitbodies.test.ts) */
export const REASONS: Readonly<Record<string, string>> = {
  eelektrik: 'the sides of its stretched pictures disagree (walk 2 to 5, idle 2): from the front its raised tail is drawn higher than any other side shows it, and from three quarters its head lower. No one body is both, and the pieces lie between them',
  chandelure: 'between its body and the cups of its arms there is open air once the flames are out (every picture, seen from the front or the back). An arm is a thin rod there, and the piece that holds it and its cup is as wide as the cup',
};

/** What is drawn and is not body: flames, by their colours in the art. `holds`: only a connected patch of these colours with this
 *  one in it (Charmeleon's belly has a colour of its flame). On the other Pokémon with a flame see tools/hitsheet.ts first */
interface Flame { colours: readonly number[]; holds?: number }
const rgb = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b;
export const FLAMES: Readonly<Record<string, Flame>> = {
  chandelure: { colours: [rgb(115, 82, 230), rgb(156, 132, 188), rgb(159, 136, 191), rgb(132, 140, 220)] },
  charmeleon: { colours: [rgb(255, 247, 0), rgb(255, 135, 95)], holds: rgb(255, 247, 0) },
};
function unflame(f: { w: number; h: number; px: Uint8Array }, F: Flame): void {
  const at = (i: number) => (f.px[i * 4 + 3] > 127 ? rgb(f.px[i * 4], f.px[i * 4 + 1], f.px[i * 4 + 2]) : -1), seen = new Uint8Array(f.w * f.h);
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || !F.colours.includes(at(s))) continue;
    const patch = [s];
    seen[s] = 1;
    for (let n = 0; n < patch.length; n++) {
      const x = patch[n] % f.w, y = (patch[n] - x) / f.w;
      for (let Y = Math.max(0, y - 1); Y <= Math.min(f.h - 1, y + 1); Y++) for (let X = Math.max(0, x - 1); X <= Math.min(f.w - 1, x + 1); X++) {
        const j = Y * f.w + X;
        if (!seen[j] && F.colours.includes(at(j))) { seen[j] = 1; patch.push(j); }
      }
    }
    if (F.holds === undefined || patch.some((i) => at(i) === F.holds)) for (const i of patch) f.px[i * 4 + 3] = 0;
  }
}

/** One picture from its eight sides: texel (c, q) of side `row` is on[(row × h + q) × w + c], its middle (c + 0.5 − mid) and
 *  (q + 0.5) texels to the right of the feet and above them. `body`: opened; `whole`: with its thin details */
export interface Picture { action: PoseAction; k: number; w: number; h: number; mid: number; /** a texel as a share of the core */ t: number; /** BodyArt.tilt, for the body laid on it */ tilt: number; /** the core (m) */ core: number; body: Uint8Array; whole: Uint8Array; /** opaque texels, all and per side */ n: number; per: number[] }
/** every standing and walking picture of a Pokémon, on one grid. `tilt`: of the bodies to lay on them (artOf) */
export function picturesOf(id: string, tilt = SPRITE_ART.tilt): Picture[] {
  const o = spriteOutline(id);
  if (!o) throw new Error(`${id} has no art`);
  const core = bodyOf(SPECIES_BY_ID[id]).visualM, m = o.scale / TEXELS_PER_METRE, t = m / core, F = FLAMES[id];
  const list = ACTIONS.flatMap((action) => o.clips[action].durations.map((_d, k) => ({ action, k, views: Array.from({ length: DIRS }, (_, row) => {
    const f = framePixels(id, action, o.clips[action].frames[row] ? row : 0, k)!;
    if (F) unflame(f, F);
    return f;
  }) })));
  let side = 0, up = 0, down = 0;
  for (const p of list) for (const f of p.views) { side = Math.max(side, Math.ceil(f.ax), Math.ceil(f.w - f.ax)); up = Math.max(up, Math.ceil(f.ay)); down = Math.max(down, Math.ceil(f.h - f.ay)); }
  const pad = 6, mid = side + pad, w = 2 * mid, h = up + pad, R = DETAIL / m, reach = Math.floor(R), base = down + reach, H2 = h + base;
  const disc: [number, number][] = [];
  for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) if (x * x + y * y <= R * R) disc.push([x, y]);
  return list.map(({ action, k, views }) => {
    const body = new Uint8Array(DIRS * h * w), whole = new Uint8Array(DIRS * h * w), per: number[] = [];
    views.forEach((f, row) => {
      // the ground is `base` rows up, so the opening sees what is under it
      const full = new Uint8Array(H2 * w), at = (c: number, q: number) => c >= 0 && c < w && q >= 0 && q < H2 && full[q * w + c] === 1;
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (f.px[(y * f.w + x) * 4 + 3] > 127) { const q = Math.round(f.ay - y - 1) + base; if (q >= 0 && q < H2) full[q * w + Math.round(x - f.ax) + mid] = 1; }
      let n = 0;
      for (let q = 0; q < H2; q++) for (let c = 0; c < w; c++) {
        if (q >= base) whole[(row * h + q - base) * w + c] = full[q * w + c];
        if (!disc.every(([x, y]) => at(c + x, q + y))) continue;
        for (const [x, y] of disc) if (q + y >= base) { const i = (row * h + q + y - base) * w + c + x; if (!body[i]) { body[i] = 1; n++; } }
      }
      per.push(n);
    });
    return { action, k, w, h, mid, t, tilt, core, body, whole, n: per.reduce((a, b) => a + b, 0), per };
  });
}

// ------------------------------------------------------------------------------------------- a body on a picture

/** a body in one picture: seven numbers a piece (side, up, forward of both ends, radius) */
type Raw = number[];
const H = Math.sqrt(0.5);
/** on side k (45° × k from facing the viewer): how much of forward and of side goes to the screen's right, and toward the viewer */
const RIGHT = [[0, -1], [H, -H], [1, 0], [H, H], [0, 1], [-H, H], [-1, 0], [-H, -H]], TOWARD = [[1, 0], [H, H], [0, 1], [-H, H], [-1, 0], [-H, -H], [0, -1], [H, -H]];

/** call `cell` for every texel that piece `p` of `s` covers, grown by `room` (a share of the core) */
export function cover(P: Picture, s: Raw, p: number, room: number, cell: (i: number) => void): void {
  const { w, h, mid, t } = P, o = p * 7, r = (s[o + 6] + room) / t, r2 = r * r, k = P.tilt;
  for (let row = 0; row < DIRS; row++) {
    const [f, sd] = RIGHT[row], [tf, ts] = TOWARD[row];
    const xa = (s[o + 2] * f + s[o] * sd) / t + mid, xb = (s[o + 5] * f + s[o + 3] * sd) / t + mid;
    const ya = (s[o + 1] - k * (s[o + 2] * tf + s[o] * ts)) / t, yb = (s[o + 4] - k * (s[o + 5] * tf + s[o + 3] * ts)) / t;
    const vx = xb - xa, vy = yb - ya, L = vx * vx + vy * vy;
    const c0 = Math.max(0, Math.ceil(Math.min(xa, xb) - r - 0.5)), c1 = Math.min(w - 1, Math.floor(Math.max(xa, xb) + r - 0.5));
    const q0 = Math.max(0, Math.ceil(Math.min(ya, yb) - r - 0.5)), q1 = Math.min(h - 1, Math.floor(Math.max(ya, yb) + r - 0.5));
    for (let q = q0; q <= q1; q++) {
      const py = q + 0.5 - ya, base = (row * h + q) * w;
      let inside = false;
      for (let c = c0; c <= c1; c++) {
        const px = c + 0.5 - xa;
        let u = L > 0 ? (px * vx + py * vy) / L : 0;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        const dx = px - vx * u, dy = py - vy * u;
        // its outline is convex: past its end in a row there is no more of it
        if (dx * dx + dy * dy > r2) { if (inside) break; continue; }
        inside = true;
        cell(base + c);
      }
    }
  }
}

let STAMP = new Uint32Array(0), GEN = 0;
export interface Look { iou: number; missed: number; empty: number; /** the worst side's missed, and which */ worst: number; side: number; /** the least backed piece's share */ backed: number }
/** a body against one picture (or its `whole`, grown by `room`) */
export function look(P: Picture, s: Raw): Look {
  const on = P.body, size = P.w * P.h, hit = [0, 0, 0, 0, 0, 0, 0, 0], t2 = P.t * P.t;
  if (STAMP.length < on.length) { STAMP = new Uint32Array(on.length); GEN = 0; }
  GEN++;
  let all = 0, inter = 0, backed = 1;
  for (let p = 0; p * 7 < s.length; p++) {
    let mine = 0, back = 0;
    cover(P, s, p, 0, (i) => { const v = on[i]; mine++; back += v; if (STAMP[i] !== GEN) { STAMP[i] = GEN; all++; if (v) { inter++; hit[(i / size) | 0]++; } } });
    // what is under the ground or off the grid covers no texel: it counts as having nothing behind it
    const r = s[p * 7 + 6], least = (DIRS * Math.PI * r * r * 0.9) / t2, b = back / Math.max(mine, least);
    if (b < backed) backed = b;
  }
  let worst = 0, side = 0;
  for (let k = 0; k < DIRS; k++) { const v = P.per[k] ? 1 - hit[k] / P.per[k] : 0; if (v > worst) { worst = v; side = k; } }
  return { iou: inter / (P.n + all - inter), missed: 1 - inter / P.n, empty: all ? 1 - inter / all : 0, worst, side, backed };
}
/** the share of the picture with its thin details that a shot of `room` m misses */
export function shotMisses(P: Picture, s: Raw, room: number): number {
  const seen = new Uint8Array(P.whole.length);
  for (let p = 0; p * 7 < s.length; p++) cover(P, s, p, room / P.core, (i) => { seen[i] = 1; });
  let n = 0, out = 0;
  for (let i = 0; i < seen.length; i++) if (P.whole[i]) { n++; if (!seen[i]) out++; }
  return n ? out / n : 0;
}
/** the largest lump of the picture the body leaves out: the radius (share of the core) of the largest disc of it on any side */
export function lumpOutside(P: Picture, s: Raw): number {
  const { w, h } = P, rest = Uint8Array.from(P.body);
  for (let p = 0; p * 7 < s.length; p++) cover(P, s, p, 0, (i) => { rest[i] = 0; });
  let best = 0;
  for (let row = 0; row < DIRS; row++) for (let q = 0; q < h; q++) for (let c = 0; c < w; c++) {
    if (!rest[(row * h + q) * w + c]) continue;
    let d2 = Infinity;
    for (let n = 1; n <= 24 && n * n < d2; n++) for (let j = -n; j <= n; j++) for (const [x, y] of [[j, -n], [j, n], [-n, j], [n, j]]) {
      const cc = c + x, qq = q + y;
      // (the ground is no edge: the picture goes on under it)
      if (qq >= 0 && (cc < 0 || cc >= w || qq >= h || !rest[(row * h + qq) * w + cc])) d2 = Math.min(d2, x * x + y * y);
    }
    best = Math.max(best, (Math.sqrt(d2) - 0.5) * P.t);
  }
  return best;
}
/** how far a piece moved: the larger way of its two ends (share of the core) */
export function wayOf(a: Raw, b: Raw, p: number): number {
  const o = p * 7, d = (j: number) => Math.sqrt((a[o + j] - b[o + j]) ** 2 + (a[o + j + 1] - b[o + j + 1]) ** 2 + (a[o + j + 2] - b[o + j + 2]) ** 2);
  return Math.max(d(0), d(3));
}
/** how far the part of the picture under piece `p` moved into the next picture: for each side, the shift that lays the part's
 *  texels best on the next picture (of equal ones the shortest), and the longest of those (share of the core) */
export function partWay(A: Picture, a: Raw, B: Picture, p: number): number {
  const { w, h, t } = A, size = w * h, cells: number[][] = Array.from({ length: DIRS }, () => []);
  cover(A, a, p, 0, (i) => { if (A.body[i]) cells[(i / size) | 0].push(i); });
  const M = Math.ceil(0.6 / t);
  let most = 0;
  cells.forEach((list, row) => {
    if (list.length < 8) return;
    let best = -1, way = 0;
    for (let y = -M; y <= M; y++) for (let x = -M; x <= M; x++) {
      const d = x * x + y * y;
      if (d > M * M) continue;
      let n = 0;
      for (const i of list) { const j = i - row * size, c = (j % w) + x, q = ((j / w) | 0) + y; if (c >= 0 && c < w && (q < 0 || (q < h && B.body[(row * h + q) * w + c]))) n++; }
      if (n > best || (n === best && d < way)) { best = n; way = d; }
    }
    most = Math.max(most, Math.sqrt(way) * t);
  });
  return most;
}

// ------------------------------------------------------------------------------------------- the search

const SEED = 20270101;
/** how far under the feet a piece may reach (share of the core) */
export const UNDER = 0.08;
/** what the way to the neighbours costs for each share of the core (the mean over the ends), and what each share of backing under
 *  BACK costs */
const NEAR = 0.2, BACK = 0.5, BACKING = 1;
/** what a piece more must add to the overlap */
const WORTH = 0.012;

export interface Reach { side: number; up: number }
export function reachOfPictures(Ps: Picture[]): Reach {
  const B: Reach = { side: 0, up: 0 };
  for (const P of Ps) P.body.forEach((v, i) => { if (v) { const k = i % (P.w * P.h); B.side = Math.max(B.side, Math.abs((k % P.w) + 0.5 - P.mid) * P.t); B.up = Math.max(B.up, (Math.floor(k / P.w) + 1) * P.t); } });
  return B;
}
/** keep the body inside the reach of the pictures: beyond it an empty piece would cost nothing */
export function tidy(s: Raw, B: Reach): Raw {
  for (let o = 0; o < s.length; o += 7) {
    s[o + 6] = Math.min(B.up, Math.max(0.05, s[o + 6]));
    const least = Math.max(0, s[o + 6] - UNDER);
    for (const j of [0, 2, 3, 5]) s[o + j] = Math.max(-B.side, Math.min(B.side, s[o + j]));
    for (const j of [1, 4]) s[o + j] = Math.max(least, Math.min(B.up, s[o + j]));
  }
  return s;
}
/** change one piece by up to `step`; `size`: its radius may change too. `pair`: pieces 1 and 2 stay mirror images */
function nudge(g: Rng, s: Raw, step: number, size: boolean, pair: boolean, B: Reach): Raw {
  const q = [...s], o = Math.floor((g.next() * q.length) / 7) * 7, kind = g.next(), d = [0, 1, 2].map(() => g.range(-1, 1) * step);
  if (size && kind > 0.85) q[o + 6] *= 1 + g.range(-2, 2) * step;
  else if (kind < 0.4) for (let j = 0; j < 6; j++) q[o + j] += d[j % 3];
  else { const e = kind < 0.63 ? 0 : 3; for (let j = 0; j < 3; j++) q[o + e + j] += d[j]; }
  if (pair && (o === 7 || o === 14)) mirror(q, o, o === 7 ? 14 : 7);
  return tidy(q, B);
}
function mirror(q: Raw, from: number, to: number): void { for (let j = 0; j < 7; j++) q[to + j] = j === 0 || j === 3 ? -q[from + j] : q[from + j]; }
/** the mean way of the pieces' ends between two pictures */
function apart(a: Raw, b: Raw): number {
  let d = 0;
  for (let o = 0; o < a.length; o += 7) for (const j of [0, 3]) d += Math.sqrt((a[o + j] - b[o + j]) ** 2 + (a[o + j + 1] - b[o + j + 1]) ** 2 + (a[o + j + 2] - b[o + j + 2]) ** 2);
  return d / (a.length / 7) / 2;
}
export function costOf(P: Picture, s: Raw, near: Raw[]): number {
  const f = look(P, s);
  let c = 1 - f.iou + BACKING * Math.max(0, BACK - f.backed) + 0.25 * Math.max(0, f.worst - 0.2);
  for (const n of near) c += (NEAR * apart(s, n)) / near.length;
  return c;
}
function climb(g: Rng, cost: (s: Raw) => number, s: Raw, n: number, step: number, size: boolean, pair: boolean, B: Reach): Raw {
  let c = cost(s);
  for (let k = 0; k < n; k++) {
    const left = 1 - k / n, q = nudge(g, s, step * left * left + 0.005, size, pair, B), v = cost(q);
    if (v < c) { s = q; c = v; }
  }
  return s;
}
function randomBody(g: Rng, n: number, pair: boolean, B: Reach): Raw {
  const s: Raw = [];
  for (let p = 0; p < n; p++) { for (let e = 0; e < 2; e++) s.push(g.range(-0.5, 0.5) * B.side, g.range(0, 1) * B.up, g.range(-1, 1) * B.side); s.push(g.range(0.12, 0.4) * B.up); }
  if (pair) mirror(s, 7, 14);
  return tidy(s, B);
}
/** the sets of pieces tried: how many, and whether two of them start as a pair, left and right */
const SETS: readonly { n: number; pair: boolean }[] = [{ n: 1, pair: false }, { n: 2, pair: false }, { n: 3, pair: false }, { n: 3, pair: true }, { n: 4, pair: false }, { n: 4, pair: true }];

const near3 = (v: number) => Math.round(v * 1000) / 1000 + 0;
/** the pictures that are the same as an earlier one of the action: they share its place */
function twinsOf(Ps: Picture[]): number[] {
  return Ps.map((P, i) => Ps.findIndex((Q, j) => j <= i && Q.action === P.action && Q.body.every((v, k) => v === P.body[k])));
}

export interface Fit { /** the body in each picture, in the pictures' order */ bodies: Raw[]; iou: number }
const meanOf = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
function fitted(Ps: Picture[], bodies: Raw[]): Fit {
  const b = bodies.map((s) => s.map(near3));
  return { bodies: b, iou: meanOf(Ps.map((P, i) => look(P, b[i]).iou)) };
}
function seedOf(id: string, more: number): Rng {
  let s = SEED + more;
  for (const ch of id) s = (Math.imul(s, 31) + ch.charCodeAt(0)) | 0;
  return new Rng(s);
}
/** the best still body of this set: one place for every picture (`some`: pictures enough to find it, `all`: to finish it) */
function stillOf(g: Rng, Ps: Picture[], set: { n: number; pair: boolean }, B: Reach, work: number): Raw {
  const cost = (L: Picture[]) => (s: Raw) => meanOf(L.map((P) => costOf(P, s, []))), some = Ps.filter((_, i) => i % Math.ceil(Ps.length / 4) === 0);
  let best: Raw | null = null, bc = Infinity;
  for (let k = 0; k < 8; k++) {
    const s = climb(g, cost(some), randomBody(g, set.n, set.pair, B), 500 * work, 0.3, true, set.pair, B), c = cost(Ps)(s);
    if (c < bc) { best = s; bc = c; }
  }
  return climb(g, cost(Ps), best!, 300 * work, 0.08, true, set.pair, B);
}
/** the best moving body of this set, from a still one: each picture from its neighbour's places, then the sizes for all pictures
 *  together, then rounds with both neighbours */
function movingOf(g: Rng, Ps: Picture[], from: Raw, B: Reach, work: number): Raw[] {
  const same = twinsOf(Ps), bodies: Raw[] = Ps.map(() => from);
  const around = (i: number) => { const L = Ps.map((_, j) => j).filter((j) => Ps[j].action === Ps[i].action), k = L.indexOf(i); return L.length < 2 ? [] : [L[(k + L.length - 1) % L.length], L[(k + 1) % L.length]]; };
  const place = (i: number, n: number, step: number) => { if (same[i] !== i) { bodies[i] = bodies[same[i]]; return; } bodies[i] = climb(g, (s) => costOf(Ps[i], s, around(i).map((j) => bodies[j])), bodies[i], n, step, false, false, B); };
  for (let i = 0; i < Ps.length; i++) { if (i && Ps[i - 1].action === Ps[i].action) bodies[i] = bodies[i - 1]; place(i, 500 * work, 0.2); }
  for (let r = 0; r < 4; r++) {
    // one size for each piece, over all the pictures
    for (let k = 0; k < 24; k++) {
      const p = k % (from.length / 7), f = 1 + g.range(-1, 1) * 0.12, grow = (s: Raw) => { const q = [...s]; q[p * 7 + 6] *= f; return tidy(q, B); };
      if (meanOf(Ps.map((P, i) => costOf(P, grow(bodies[i]), []) - costOf(P, bodies[i], []))) < 0) for (let i = 0; i < Ps.length; i++) bodies[i] = grow(bodies[i]);
    }
    for (let i = 0; i < Ps.length; i++) place(i, 250 * work, 0.1 - 0.02 * r);
  }
  return bodies;
}

export interface Report { iou: number; missed: number; empty: number; worst: number; /** where the worst is */ at: string; backed: number; backedAt: string; lump: number; shot: number; /** the pictures between which a piece moves farther than its body part, and by how much */ astray: { at: string; piece: number; way: number; part: number }[]; ok: boolean }
/** a piece may move this much farther than its part: two texels of the matching, and the slide of a round piece along its part */
const SLACK_TEXELS = 2, SLACK = 0.06;
export function reportOf(Ps: Picture[], bodies: Raw[]): Report {
  const L = Ps.map((P, i) => look(P, bodies[i])), name = (i: number) => `${Ps[i].action} ${Ps[i].k}`;
  const w = L.reduce((a, l, i) => (l.worst > L[a].worst ? i : a), 0), b = L.reduce((a, l, i) => (l.backed < L[a].backed ? i : a), 0);
  const astray = astrayIn(Ps, bodies);
  const r = { iou: meanOf(L.map((l) => l.iou)), missed: meanOf(L.map((l) => l.missed)), empty: meanOf(L.map((l) => l.empty)), worst: L[w].worst, at: `${name(w)}, side ${L[w].side}`, backed: L[b].backed, backedAt: name(b), lump: Math.max(...Ps.map((P, i) => lumpOutside(P, bodies[i]))), shot: Math.max(...Ps.map((P, i) => shotMisses(P, bodies[i], STRICT.room))), astray };
  return { ...r, ok: basic(r) };
}
/** the pieces that move farther than their body parts, and the slack left over each time (Report.astray) */
function astrayIn(Ps: Picture[], bodies: Raw[]): Report['astray'] {
  const astray: Report['astray'] = [];
  Ps.forEach((P, i) => {
    const mates = Ps.map((_, j) => j).filter((j) => Ps[j].action === P.action), j = mates[(mates.indexOf(i) + 1) % mates.length];
    if (j === i) return;
    for (let p = 0; p * 7 < bodies[i].length; p++) {
      const way = wayOf(bodies[i], bodies[j], p);
      if (way <= SLACK + SLACK_TEXELS * P.t) continue;
      const part = Math.max(partWay(P, bodies[i], Ps[j], p), partWay(Ps[j], bodies[j], P, p));
      if (way > part + SLACK + SLACK_TEXELS * P.t) astray.push({ at: `${P.action} ${P.k} to ${Ps[j].k}`, piece: p, way, part });
    }
  });
  return astray;
}
/** does it meet the basic marks? */
export const basic = (r: Pick<Report, 'missed' | 'empty' | 'worst' | 'backed'>) => r.missed <= MARKS.missed && r.empty <= MARKS.empty && r.worst <= MARKS.worst && r.backed >= MARKS.backed;

/** how many fits are made of a Pokémon: each set of pieces, from several starts */
const STARTS = 3, WORK = 4;
export const JOBS = SETS.length * STARTS;
/** fit `job`: the still and the moving body with one set of pieces, from one start */
export function fitJob(id: string, job: number, work = WORK): { still: Fit; moving: Fit } {
  const Ps = picturesOf(id), g = seedOf(id, job * 7919), B = reachOfPictures(Ps), S = SETS[job % SETS.length];
  const s = stillOf(g, Ps, S, B, work);
  return { still: fitted(Ps, Ps.map(() => s)), moving: fitted(Ps, movingOf(g, Ps, s, B, work)) };
}
export const piecesOf = (bodies: Raw[]) => bodies[0].length / 7;
/** of the fits with each set, the one whose pieces are worth it: the overlap, less WORTH for each piece and less what it is over the
 *  marks by, a piece that moves farther than its body part included */
export function pickFit(Ps: Picture[], fits: Fit[]): Fit {
  const worth = (f: Fit) => {
    const r = Ps.map((P, i) => look(P, f.bodies[i])), over = (v: number, m: number) => Math.max(0, v - m);
    return f.iou - WORTH * piecesOf(f.bodies) - over(meanOf(r.map((l) => l.missed)), MARKS.missed) - over(meanOf(r.map((l) => l.empty)), MARKS.empty) - over(Math.max(...r.map((l) => l.worst)), MARKS.worst) - over(MARKS.backed, Math.min(...r.map((l) => l.backed)))
      - astrayIn(Ps, f.bodies).reduce((a, s) => a + s.way - s.part, 0) / 2;
  };
  return fits.reduce((a, b) => (worth(b) > worth(a) ? b : a));
}

// ------------------------------------------------------------------------------------------- the table

/** the bodies as the game's row. With no pose a piece is at the mean of its places */
export function rowOf(Ps: Picture[], bodies: Raw[]): HitBodyRow {
  const n = piecesOf(bodies), places = (s: Raw) => s.filter((_, j) => j % 7 !== 6), list = (a: PoseAction) => bodies.filter((_, i) => Ps[i].action === a).map(places);
  const still = bodies.every((b) => b.every((v, j) => v === bodies[0][j])), all = bodies.map(places);
  return { r: Array.from({ length: n }, (_, p) => bodies[0][p * 7 + 6]), idle: still ? [all[0]] : list('idle'), walk: still ? [all[0]] : list('walk'), steady: all[0].map((_, j) => near3(meanOf(all.map((s) => s[j])))) };
}
/** the row back as a body for each picture */
export function bodiesOf(Ps: Picture[], row: HitBodyRow): Raw[] {
  return Ps.map((P) => { const L = row[P.action], s = L[P.k % L.length]; return row.r.flatMap((r, p) => [...s.slice(p * 6, p * 6 + 6), r]); });
}

/** a fingerprint of the art the fit reads (every species' atlas and frames): the table names the one it was made from */
export function artPrint(): string {
  const all = (JSON.parse(fs.readFileSync(new URL('../../src/content/art.json', import.meta.url), 'utf8')) as { species: Record<string, { art: unknown }> }).species;
  const h = createHash('sha256');
  for (const id of Object.keys(all).sort()) h.update(id).update(JSON.stringify(all[id].art));
  return h.digest('hex').slice(0, 16);
}
