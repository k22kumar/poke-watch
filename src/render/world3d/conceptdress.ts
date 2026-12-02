// The `concept` shape language's dressing builders (task G1c; docs/looksheet/2026-12-02-concept/STYLE_NOTES.md 6, 7, 9,
// 10, 11): what src/world/gen/dressconcept.ts places, as faceted geometry by role. Pure arrays, no three.
//   in reach   low plants, pebbles, nests and stone rings (the dressing layer: they fade near a low lens, F97), never
//              taller than the instance's height, which `dress` keeps under the decoration limit; worn ground, the foam
//              line and the ripples lie flat on the surface under them (drawn with a depth offset, in the world layer so
//              the ground under a lens never dissolves)
//   beyond     the ground past the play edge (flat, at the bounds' floor), and the backdrop layer: no shadows, and no
//              vertex inside the camera keep-out (a crown's width is capped by `dress` for that)
import type { StyleRole } from '../../rules/styles/bindings';
import type { DressInstance } from '../../world/gen/dress';
import { UP, blob, emitSolid, type BuildCtx, type GeoSink, type Layer, type Part } from './builders';
import { leafCanopy } from './concept';
import { boxSolid, cut, norm, prismSolid, shapeRng, type Box3, type Face, type V3 } from './solid';

type Rnd = () => number;
const TAU = Math.PI * 2;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const keyOf = (d: DressInstance) => `${d.archetype}:${d.seed ?? `${d.position[0].toFixed(2)},${d.position[2].toFixed(2)}`}`;

/** a flat-shaded triangle or quad whose normal points away from `from` */
function away(G: GeoSink, P: Part, pts: V3[], from: V3) {
  let n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  const c: V3 = [0, 0, 0];
  for (const p of pts) { c[0] += p[0] / pts.length; c[1] += p[1] / pts.length; c[2] += p[2] / pts.length; }
  if (dot(n, sub(c, from)) < 0) n = [-n[0], -n[1], -n[2]];
  G.face(P, { n, pts });
}

/** a tapered n-sided column from ring (y0, r0) to ring (y1, r1) about (cx, cz): its sides, and its top when `cap` */
function column(G: GeoSink, P: Part, cx: number, cz: number, y0: number, r0: number, y1: number, r1: number, n: number, phase: number, cap: Part | null = null, lean: [number, number] = [0, 0]) {
  const ring = (y: number, r: number, ox: number, oz: number): V3[] => Array.from({ length: n }, (_, i) => { const a = phase + (i / n) * TAU; return [cx + ox + Math.cos(a) * r, y, cz + oz + Math.sin(a) * r] as V3; });
  const A = ring(y0, r0, 0, 0), B = ring(y1, r1, lean[0], lean[1]), axis: V3 = [cx + lean[0] / 2, (y0 + y1) / 2, cz + lean[1] / 2];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; away(G, P, [A[i], A[j], B[j], B[i]], axis); }
  if (cap) G.face(cap, { n: UP, pts: B });
}

/** a small faceted stone in a box: some of its upper corners cut */
function stone(box: Box3, rnd: Rnd): Face[] {
  let F = boxSolid(box);
  const c: V3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2], hx = (box.max[0] - box.min[0]) / 2, hy = box.max[1] - box.min[1], hz = (box.max[2] - box.min[2]) / 2;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const n = norm([sx * (0.6 + 0.5 * rnd()), 0.5 + 0.7 * rnd(), sz * (0.6 + 0.5 * rnd())]);
    // through a point between the middle and that upper corner
    const k = 0.45 + 0.35 * rnd();
    F = cut(F, n, n[0] * (c[0] + sx * hx * k) + n[1] * (box.min[1] + hy * k) + n[2] * (c[2] + sz * hz * k));
  }
  return F;
}

// ---- in reach: plants, pebbles, nests, stone rings, worn ground (STYLE_NOTES 6, 7, 9) ----------------------------------

function leafClump(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, P = G.part('foliage', 'dressing'), n = 5 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    // a pointed leaf: one fold of two facets, arching out from the middle
    const a = d.yaw + ((i + 0.4 * (rnd() - 0.5)) / n) * TAU, r = 0.17 + 0.12 * rnd(), w = 0.05 + 0.03 * rnd(), top = h * (0.7 + 0.3 * rnd());
    const cx = Math.cos(a), cz = Math.sin(a), px = -cz, pz = cx;
    const base: V3 = [x + cx * 0.02, y + 0.01, z + cz * 0.02], tip: V3 = [x + cx * r, y + top * 0.55, z + cz * r], rib: V3 = [x + cx * r * 0.5, y + top, z + cz * r * 0.5];
    const L: V3 = [rib[0] + px * w, y + top * 0.72, rib[2] + pz * w], R: V3 = [rib[0] - px * w, y + top * 0.72, rib[2] - pz * w];
    G.both(P, [base, L, rib], norm(cross(sub(L, base), sub(rib, base)))); G.both(P, [L, tip, rib], norm(cross(sub(tip, L), sub(rib, L))));
    G.both(P, [base, rib, R], norm(cross(sub(rib, base), sub(R, base)))); G.both(P, [rib, tip, R], norm(cross(sub(tip, rib), sub(R, rib))));
  }
}

function grassTuft(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, P = G.part('foliage', 'dressing'), n = 3 + Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) {
    const a = d.yaw + rnd() * TAU, o = 0.06 * rnd(), lean = 0.04 + 0.08 * rnd(), w = 0.025 + 0.015 * rnd(), top = h * (0.55 + 0.45 * rnd());
    const cx = Math.cos(a), cz = Math.sin(a), bx = x + cx * o, bz = z + cz * o;
    const pts: V3[] = [[bx - cz * w, y, bz + cx * w], [bx + cz * w, y, bz - cx * w], [bx + cx * lean, y + top, bz + cz * lean]];
    G.both(P, pts, norm([cx, 0.25, cz]));
  }
}

function daisies(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, stem = G.part('foliage', 'dressing'), petal = G.part('petal', 'dressing'), eye = G.part('blossom', 'dressing');
  const n = 2 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, o = 0.04 + 0.14 * rnd(), fx = x + Math.cos(a) * o, fz = z + Math.sin(a) * o, top = h * (0.6 + 0.35 * rnd()) - 0.02, r = 0.04 + 0.015 * rnd();
    G.both(stem, [[fx - 0.008, y, fz], [fx + 0.008, y, fz], [fx, y + top, fz]], [0, 0, 1]);
    // the flower faces up, a little tilted: six petals as a fan, a raised yellow eye
    const tilt: V3 = norm([(rnd() - 0.5) * 0.5, 1, (rnd() - 0.5) * 0.5]), u = norm(cross(tilt, [1, 0, 0])), v = cross(tilt, u), c: V3 = [fx, y + top, fz];
    const ring = Array.from({ length: 6 }, (_, k) => { const b = (k / 6) * TAU; return [c[0] + (u[0] * Math.cos(b) + v[0] * Math.sin(b)) * r, c[1] + (u[1] * Math.cos(b) + v[1] * Math.sin(b)) * r, c[2] + (u[2] * Math.cos(b) + v[2] * Math.sin(b)) * r] as V3; });
    G.face(petal, { n: tilt, pts: ring });
    const e: V3 = [c[0] + tilt[0] * 0.015, c[1] + tilt[1] * 0.015, c[2] + tilt[2] * 0.015];
    for (let k = 0; k < 3; k++) { const p = ring[k * 2], q = ring[(k * 2 + 2) % 6], m = (s: V3): V3 => [c[0] + (s[0] - c[0]) * 0.4, c[1] + (s[1] - c[1]) * 0.4, c[2] + (s[2] - c[2]) * 0.4]; away(G, eye, [m(p), m(q), e], [c[0] - tilt[0], c[1] - tilt[1], c[2] - tilt[2]]); }
  }
}

function fern(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, P = G.part('foliage', 'dressing'), n = 4 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    // a frond: two segments that rise and droop, narrowing to its tip
    const a = d.yaw + ((i + 0.4 * (rnd() - 0.5)) / n) * TAU, r = 0.2 + 0.12 * rnd(), top = h * (0.75 + 0.25 * rnd()), cx = Math.cos(a), cz = Math.sin(a), px = -cz, pz = cx;
    const at = (t: number, yy: number, w: number): [V3, V3] => [[x + cx * r * t + px * w, y + yy, z + cz * r * t + pz * w], [x + cx * r * t - px * w, y + yy, z + cz * r * t - pz * w]];
    const [a0, a1] = at(0.05, 0.01, 0.035), [b0, b1] = at(0.55, top, 0.045), tip: V3 = [x + cx * r, y + top * 0.45, z + cz * r];
    G.both(P, [a0, b0, b1, a1], norm([-cx * 0.5, 1, -cz * 0.5])); G.both(P, [b0, tip, b1], norm([cx * 0.6, 1, cz * 0.6]));
  }
}

function pebbles(G: GeoSink, d: DressInstance, rnd: Rnd, n = 2 + Math.floor(rnd() * 3), spread = 0.2) {
  const [x, y, z] = d.position;
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, o = spread * rnd(), w = 0.08 + 0.1 * rnd(), dd = 0.07 + 0.08 * rnd(), hh = Math.min(d.height, 0.05 + 0.09 * rnd());
    const cx = x + Math.cos(a) * o, cz = z + Math.sin(a) * o;
    emitSolid(G, stone({ min: [cx - w, y - 0.01, cz - dd], max: [cx + w, y + hh, cz + dd] }, rnd), 'rock', 'rock', 'dressing', 'base');
  }
}

function nest(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, R = d.size?.[0] ?? 0.5, h = d.height, twig = G.part('trunk', 'dressing'), straw = G.part('endgrain', 'dressing');
  // a ring of twigs in two courses, each a thin three-sided stick laid along the ring
  const n = 9 + Math.floor(rnd() * 4);
  for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5 * c + 0.3 * (rnd() - 0.5)) / n) * TAU, r = R * (0.92 + 0.12 * rnd()), len = R * (0.55 + 0.25 * rnd()), t = 0.022 + 0.01 * rnd();
    const mx = x + Math.cos(a) * r, mz = z + Math.sin(a) * r, tx = -Math.sin(a + (rnd() - 0.5) * 0.5), tz = Math.cos(a + (rnd() - 0.5) * 0.5), y0 = y + (c ? h * 0.42 : 0.005), yy = Math.min(y + h - 2 * t, y0 + (rnd() - 0.2) * 0.03);
    const A: V3 = [mx - tx * len / 2, yy, mz - tz * len / 2], B: V3 = [mx + tx * len / 2, Math.min(y + h - 2 * t, yy + (rnd() - 0.5) * 0.05), mz + tz * len / 2], ox = -tz * t, oz = tx * t;
    const sec = (p: V3): V3[] => [[p[0] + ox, p[1], p[2] + oz], [p[0] - ox, p[1], p[2] - oz], [p[0], p[1] + 2 * t, p[2]]];
    const s0 = sec(A), s1 = sec(B), mid: V3 = [mx, yy + t * 0.6, mz];
    for (let k = 0; k < 3; k++) away(G, twig, [s0[k], s0[(k + 1) % 3], s1[(k + 1) % 3], s1[k]], mid);
  }
  // straw inside: a low uneven mound
  const m = 8, ring = Array.from({ length: m }, (_, k) => { const a = (k / m) * TAU, r = R * (0.62 + 0.14 * rnd()); return [x + Math.cos(a) * r, y + 0.02, z + Math.sin(a) * r] as V3; }), top: V3 = [x, y + Math.min(h * 0.45, 0.08), z];
  for (let k = 0; k < m; k++) away(G, straw, [ring[k], ring[(k + 1) % m], top], [x, y - 1, z]);
}

function stoneRing(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, R = d.size?.[0] ?? 0.85, n = 8 + Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.3 * (rnd() - 0.5)) / n) * TAU;
    pebbles(G, { ...d, position: [x + Math.cos(a) * R, y, z + Math.sin(a) * R] }, rnd, 1, 0.03);
  }
}

/** bare ground where feet go: a flat uneven patch on the ground, lifted a centimetre and drawn with a depth offset */
function wornPatch(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, [ra, rb] = d.size ?? [1.2, 1], P = G.part('worn', 'world', 'decal'), n = 12 + Math.floor(rnd() * 5), c: V3 = [x, y + 0.012, z];
  const ca = Math.cos(d.yaw), sa = Math.sin(d.yaw);
  const ring = Array.from({ length: n }, (_, k) => { const a = (k / n) * TAU, k2 = 0.84 + 0.2 * rnd(), lx = Math.cos(a) * ra * k2, lz = Math.sin(a) * rb * k2; return [x + lx * ca - lz * sa, y + 0.012, z + lx * sa + lz * ca] as V3; });
  for (let k = 0; k < n; k++) G.face(P, { n: UP, pts: [c, ring[k], ring[(k + 1) % n]] });
}

// ---- the shore (STYLE_NOTES 10) -----------------------------------------------------------------------------------------

/** a foam line along a bank: from just inside the bank out over the liquid, its inner edge uneven; flat on the surface */
function shoreFoam(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, [ex, ez] = d.size ?? [1, 0], L = Math.hypot(ex, ez), w = d.extent ?? 0.09, P = G.part('foam', 'world', 'decal');
  const tx = ex / L, tz = ez / L, ix = -tz, iz = tx, yy = y + 0.004;
  let u = 0, wa = w * (0.6 + 1.2 * rnd());
  while (u < L - 1e-6) {
    const v = Math.min(L, u + 0.35 + 0.6 * rnd()), wb = w * (0.6 + 1.2 * rnd());
    const at = (s: number, o: number): V3 => [x + tx * s + ix * o, yy, z + tz * s + iz * o];
    G.quad(P, at(u, -0.06), at(v, -0.06), at(v, wb), at(u, wa), UP);
    u = v; wa = wb;
  }
}

/** ripple rings: two thin broken arcs about a point of the surface */
function ripple(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, R = d.size?.[0] ?? 0.5, P = G.part('foam', 'world', 'decal'), yy = y + 0.004;
  for (const [k, half] of [[1, 0.016], [0.58, 0.012]] as [number, number][]) {
    const n = 14, from = rnd() * TAU, sweep = TAU * (0.55 + 0.3 * rnd()), r = R * k;
    for (let i = 0; i < n; i++) {
      if (rnd() < 0.18) continue;
      const a = from + (i / n) * sweep, b = from + ((i + 1) / n) * sweep, at = (t: number, rr: number): V3 => [x + Math.cos(t) * rr, yy, z + Math.sin(t) * rr];
      G.quad(P, at(a, r - half), at(b, r - half), at(b, r + half), at(a, r + half), UP);
    }
  }
}

// ---- beyond the play edge (STYLE_NOTES 11) ------------------------------------------------------------------------------

/** the ground past the play edge, at the bounds' floor: a ring round the map's rectangle out to `extent`, and a stream
 *  that winds along its west and south sides (the waterfall's side of the basin) */
function basinFloor(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x0, y, z0] = d.position, [dx, dz] = d.size ?? [128, 128], x1 = x0 + dx, z1 = z0 + dz, E = d.extent ?? 150;
  const P = G.part('ground', 'world');
  const q = (a: [number, number], b: [number, number], c: [number, number], e: [number, number]) => G.quad(P, [a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [e[0], y, e[1]], UP);
  q([x0 - E, z0 - E], [x1 + E, z0 - E], [x1 + E, z0], [x0 - E, z0]); q([x0 - E, z1], [x1 + E, z1], [x1 + E, z1 + E], [x0 - E, z1 + E]);
  q([x0 - E, z0], [x0, z0], [x0, z1], [x0 - E, z1]); q([x1, z0], [x1 + E, z0], [x1 + E, z1], [x1, z1]);
  // the stream: down the west side from north to south, round the corner and along the south side, 4 to 7 m out
  const W = G.part('fall', 'world', 'decal'), F = G.part('foam', 'world', 'decal'), yy = y + 0.02, pts: [number, number, number, number][] = [];
  const n1 = Math.round(dz / 5), n2 = Math.round(dx / 5);
  for (let i = 0; i <= n1; i++) pts.push([x0 - 4.5 - 2.2 * rnd(), z0 + (dz * i) / n1, -1, 0]);
  for (let i = 1; i <= n2; i++) pts.push([x0 + (dx * i) / n2, z1 + 4.5 + 2.2 * rnd(), 0, 1]);
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az, aox, aoz] = pts[i], [bx, bz, box, boz] = pts[i + 1], wa = 1.1 + 0.5 * ((i * 7) % 3) / 2, wb = 1.1 + 0.5 * (((i + 1) * 7) % 3) / 2;
    G.quad(W, [ax - aox * wa, yy, az - aoz * wa], [bx - box * wb, yy, bz - boz * wb], [bx + box * wb, yy, bz + boz * wb], [ax + aox * wa, yy, az + aoz * wa], UP);
    // a thin foam edge on the map's side
    G.quad(F, [ax - aox * (wa + 0.12), yy + 0.004, az - aoz * (wa + 0.12)], [bx - box * (wb + 0.12), yy + 0.004, bz - boz * (wb + 0.12)], [bx - box * wb, yy + 0.004, bz - boz * wb], [ax - aox * wa, yy + 0.004, az - aoz * wa], UP);
  }
}

/** a point of an instance's own axes (x along its face, z back from it) in the world */
const placed = (d: DressInstance) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw); return (lx: number, lz: number): [number, number] => [d.position[0] + lx * c - lz * s, d.position[2] + lx * s + lz * c]; };

/** a cliff: stacked bands of stone, each set back a little and turned, a grass top; its front stays on its own line */
function cliff(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [w, dp] = d.size ?? [10, 8], at = placed(d), y0 = d.position[1], H = d.height, bands = H > 14 ? 3 : 2;
  const n = 5 + Math.floor(rnd() * 3), base: [number, number][] = [];
  // an uneven outline inside its rectangle: points round an ellipse, pulled out toward the rectangle
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5 * (rnd() - 0.5)) / n) * TAU, k = 0.82 + 0.18 * rnd(), cx = Math.cos(a), cz = Math.sin(a), m = Math.max(Math.abs(cx), Math.abs(cz));
    base.push([(cx / m) * (w / 2) * k * (0.75 + 0.25 * m), (cz / m) * (dp / 2) * k * (0.75 + 0.25 * m)]);
  }
  let from = y0;
  for (let b = 0; b < bands; b++) {
    const to = b === bands - 1 ? y0 + H : y0 + H * ((b + 1) / bands) * (0.85 + 0.2 * rnd()), s = 1 - b * (0.09 + 0.05 * rnd()), ox = (rnd() - 0.5) * 0.8, oz = b * (0.5 + 0.6 * rnd());
    const poly = base.map(([lx, lz]) => at(lx * s + ox, Math.max(-dp / 2, lz * s + oz)));
    emitSolid(G, prismSolid(poly, from, to), b === bands - 1 ? 'ground' : 'cliff', 'cliff', 'backdrop', 'base');
    from = to - 0.01;
  }
}

function forestTree(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, W = d.size?.[0] ?? h * 0.6;
  column(G, G.part('trunk', 'backdrop'), x, z, y - 0.3, 0.05 * h + 0.18, y + h * 0.42, 0.035 * h + 0.1, 6, rnd() * TAU);
  leafCanopy(G, keyOf(d), [x, y + h * 0.36, z], W, h * 0.62, 'backdrop', 'base', false, 'foliage', 4);
}

function bamboo(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, half = (d.size?.[0] ?? 3) / 2, stalk = G.part('moss', 'backdrop'), leaf = G.part('foliage', 'backdrop');
  const n = 5 + Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) {
    const a = rnd() * TAU, o = half * 0.55 * rnd(), sx = x + Math.cos(a) * o, sz = z + Math.sin(a) * o, hh = h * (0.7 + 0.3 * rnd()), la = rnd() * TAU, lean: [number, number] = [Math.cos(la) * 0.25, Math.sin(la) * 0.25];
    column(G, stalk, sx, sz, y - 0.2, 0.09, y + hh, 0.06, 4, rnd() * TAU, null, lean);
    // a fan of long leaves at its top, drooping
    const tx = sx + lean[0], tz = sz + lean[1], r = Math.min(half * 0.45, 1.1);
    for (let k = 0; k < 3; k++) {
      const b = la + (k / 3) * TAU + rnd(), cx = Math.cos(b), cz = Math.sin(b);
      G.both(leaf, [[tx - cz * 0.12, y + hh, tz + cx * 0.12], [tx + cz * 0.12, y + hh, tz - cx * 0.12], [tx + cx * r, y + hh - 0.5 * r, tz + cz * r]], norm([cx * 0.4, 1, cz * 0.4]));
    }
  }
}

function berryTree(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, W = d.size?.[0] ?? h * 0.8, r = W / 2;
  column(G, G.part('trunk', 'backdrop'), x, z, y - 0.3, 0.3, y + h * 0.45, 0.2, 6, rnd() * TAU);
  const y0 = y + h * 0.38, y1 = y + h;
  emitSolid(G, blob({ min: [x - r, y0, z - r], max: [x + r, y1, z + r] }, rnd, 0.9), 'foliage', 'foliage', 'backdrop', 'base', true);
  // berries: small beads on the crown, inside its box
  const B = G.part('berry', 'backdrop'), c: V3 = [x, (y0 + y1) / 2, z], s = 0.11;
  for (let i = 0; i < 10; i++) {
    const a = rnd() * TAU, e = (rnd() - 0.35) * 1.2, k = 0.62, p: V3 = [x + Math.cos(a) * Math.cos(e) * r * k, c[1] + Math.sin(e) * ((y1 - y0) / 2) * k, z + Math.sin(a) * Math.cos(e) * r * k];
    const o = norm(sub(p, c)), u = norm(cross(o, [0.3, 1, 0.2])), v = cross(o, u), q = (a2: number, b2: number, c2: number): V3 => [p[0] + u[0] * a2 + v[0] * b2 + o[0] * c2, p[1] + u[1] * a2 + v[1] * b2 + o[1] * c2, p[2] + u[2] * a2 + v[2] * b2 + o[2] * c2];
    // pushed out to the crown's surface: a three-sided bead
    const out = r * 0.36, tip = q(0, 0, out + s), ring = [q(s, 0, out), q(-s / 2, s * 0.87, out), q(-s / 2, -s * 0.87, out)];
    for (let j = 0; j < 3; j++) away(G, B, [ring[j], ring[(j + 1) % 3], tip], c);
  }
}

function greatTree(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, W = d.size?.[0] ?? 40, T = G.part('trunk', 'backdrop'), ph = rnd() * TAU;
  // a broad root flare, the trunk, and two great limbs under a wide layered crown
  column(G, T, x, z, y - 9, 9, y + 5, 4.6, 9, ph);
  column(G, T, x, z, y + 5, 4.6, y + h * 0.56, 3.2, 9, ph + 0.2);
  for (const s of [-1, 1]) column(G, T, x + s * 1.5, z, y + h * 0.4, 1.7, y + h * 0.62, 1.1, 6, ph, null, [s * (6 + 3 * rnd()), (rnd() - 0.5) * 6]);
  leafCanopy(G, keyOf(d), [x, y + h * 0.5, z], W, h * 0.5, 'backdrop', 'base', false, 'foliage', 7);
}

/** a waterfall down a cliff's face: the pale sheet with lighter streaks, the water over the lip, chunky splash at its
 *  foot, and the pool it fills (flat, on the ground past the edge) */
function waterfall(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const at = placed(d), yTop = d.position[1], H = d.height, yFoot = yTop - H, w = d.size?.[0] ?? 5;
  const sheet = G.part('fall', 'backdrop'), foam = G.part('foam', 'backdrop'), front: V3 = (() => { const [fx, fz] = at(0, -1); return [fx - d.position[0], 0, fz - d.position[2]] as V3; })();
  const p = (lx: number, yy: number, lz: number): V3 => { const [wx, wz] = at(lx, lz); return [wx, yy, wz]; };
  // the sheet as upright strips of uneven width, each standing a little before or behind its neighbour, the pale ones
  // its streaks; it bows out toward its foot. Then the water coming over the top, pale where it breaks over the lip
  const cuts = [-w / 2];
  while (cuts[cuts.length - 1] < w / 2 - 0.3) cuts.push(Math.min(w / 2, cuts[cuts.length - 1] + 0.35 + 0.75 * rnd()));
  for (let i = 0; i + 1 < cuts.length; i++) {
    const pale = i % 3 === 1 || rnd() < 0.15, o = -(0.05 + 0.3 * rnd());
    G.quad(pale ? foam : sheet, p(cuts[i], yFoot, o - 0.55), p(cuts[i + 1], yFoot, o - 0.55), p(cuts[i + 1], yTop, o * 0.4), p(cuts[i], yTop, o * 0.4), front);
  }
  G.quad(sheet, p(-w / 2, yTop + 0.02, 0.6), p(w / 2, yTop + 0.02, 0.6), p(w / 2 - 0.6, yTop + 0.02, 5), p(-w / 2 + 0.6, yTop + 0.02, 5), UP);
  G.quad(foam, p(-w / 2, yTop + 0.03, -0.4), p(w / 2, yTop + 0.03, -0.4), p(w / 2, yTop + 0.03, 0.6), p(-w / 2, yTop + 0.03, 0.6), UP);
  // splash: chunky blobs along the foot, within 2 m of the sheet on the map's side
  for (let i = 0; i < 6; i++) {
    const lx = -w / 2 + (w * (i + 0.5)) / 6 + (rnd() - 0.5) * 0.5, s = 0.55 + 0.35 * rnd(), [cx, cz] = at(lx, -0.9 - 0.5 * rnd());
    emitSolid(G, blob({ min: [cx - s, yFoot - 0.1, cz - s], max: [cx + s, yFoot + s * (1.4 + 0.8 * rnd()), cz + s] }, rnd, 0.9), 'foam', 'foam', 'backdrop', 'base');
  }
  // the pool at its foot: flat on the ground past the edge (it reaches toward the play edge, so it is not backdrop)
  const pool = G.part('fall', 'world', 'decal'), rim = G.part('foam', 'world', 'decal'), n = 10, yy = yFoot + 0.03, [px, pz] = at(0, -3.6), c: V3 = [px, yy, pz];
  const ring = (r: number, yq: number) => Array.from({ length: n }, (_, k) => { const a = (k / n) * TAU; return [px + Math.cos(a) * r, yq, pz + Math.sin(a) * r * 0.8] as V3; });
  const inner = ring(4.4, yy), outer = ring(4.62, yy - 0.004);
  for (let k = 0; k < n; k++) { G.face(pool, { n: UP, pts: [c, inner[k], inner[(k + 1) % n]] }); G.face(rim, { n: UP, pts: [inner[k], outer[k], outer[(k + 1) % n], inner[(k + 1) % n]] }); }
}

/** a far mountain: rings of facets up to a peak, pale above its snow line */
function farPeak(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, H = d.height, R = d.size?.[0] ?? 30, snow = d.tag === 1, n = 7, ph = rnd() * TAU;
  const rock = G.part('far', 'backdrop'), cap = G.part(snow ? 'foam' : 'far', 'backdrop');
  const ox = (rnd() - 0.5) * R * 0.3, oz = (rnd() - 0.5) * R * 0.3;
  const ring = (k: number, t: number, r: number) => Array.from({ length: n }, (_, i) => { const a = ph + ((i + k * 0.5) / n) * TAU, rr = r * (0.82 + 0.3 * rnd()); return [x + ox * t + Math.cos(a) * rr, y + H * t, z + oz * t + Math.sin(a) * rr] as V3; });
  const A = ring(0, 0, R), B = ring(1, 0.5, R * 0.52), C = ring(2, 0.78, R * 0.2), top: V3 = [x + ox, y + H, z + oz], axis = (t: number): V3 => [x + ox * t, y + H * t, z + oz * t];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    away(G, rock, [A[i], A[j], B[i]], axis(0.25)); away(G, rock, [A[j], B[j], B[i]], axis(0.25));
    away(G, rock, [B[i], B[j], C[i]], axis(0.64)); away(G, rock, [B[j], C[j], C[i]], axis(0.64));
    away(G, cap, [C[i], C[j], top], axis(0.85));
  }
}

/** a cloud: a few chunky masses with flat undersides */
function cloud(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, [w, dp] = d.size ?? [20, 10], t = d.height, n = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : i / (n - 1) - 0.5, s = 0.42 + 0.3 * rnd() * (1 - Math.abs(k)), bw = w * s, bd = dp * (0.6 + 0.3 * rnd()), bh = t * (0.55 + 0.6 * rnd() * (1 - Math.abs(k)));
    const cx = x + k * (w - bw), cz = z + (rnd() - 0.5) * dp * 0.25, box: Box3 = { min: [cx - bw / 2, y, cz - bd / 2], max: [cx + bw / 2, y + bh, cz + bd / 2] };
    // cut the upper edges and corners only: the underside stays flat
    let F = boxSolid(box);
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nrm = norm([sx * (0.7 + 0.3 * rnd()), 0.8 + 0.5 * rnd(), sz * (0.7 + 0.3 * rnd())]), q = 0.5 + 0.3 * rnd();
      F = cut(F, nrm, nrm[0] * (cx + (sx * bw * q) / 2) + nrm[1] * (y + bh * q) + nrm[2] * (cz + (sz * bd * q) / 2));
    }
    emitSolid(G, F, 'foam', 'foam', 'backdrop', 'base', true);
  }
}

/** a ruined pillar: a plinth, a shaft broken off on a slant, and a fallen drum beside it */
function ruinPillar(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const [x, y, z] = d.position, h = d.height, r = 0.55;
  emitSolid(G, boxSolid({ min: [x - r - 0.25, y - 0.5, z - r - 0.25], max: [x + r + 0.25, y + 0.35, z + r + 0.25] }), 'ruin', 'ruin', 'backdrop', 'base');
  const n = norm([(rnd() - 0.5) * 1.2, 1, (rnd() - 0.5) * 1.2]);
  emitSolid(G, cut(boxSolid({ min: [x - r, y + 0.35, z - r], max: [x + r, y + h, z + r] }), n, n[0] * x + n[1] * (y + h * (0.8 + 0.15 * rnd())) + n[2] * z), 'ruin', 'ruin', 'backdrop', 'base');
  const a = rnd() * TAU, fx = x + Math.cos(a) * 2.2, fz = z + Math.sin(a) * 2.2;
  emitSolid(G, boxSolid({ min: [fx - 0.9, y - 0.2, fz - r], max: [fx + 0.9, y + 0.75, fz + r] }), 'ruin', 'ruin', 'backdrop', 'base');
}

/** a ruined arch bridge: two piers, a ring of arch stones with one missing, and what is left of the deck over it */
function ruinArch(G: GeoSink, d: DressInstance, rnd: Rnd) {
  const at = placed(d), y = d.position[1], H = d.height, [S, T] = d.size ?? [11, 1.6], P = G.part('ruin', 'backdrop');
  const mid: V3 = [d.position[0], y + H * 0.5, d.position[2]];
  /** a block of the arch's own plane: a quad there (u along the span, yy up), as thick as the bridge */
  const block = (q: [number, number][]) => {
    const f = q.map(([u, yy]) => { const [wx, wz] = at(u, -T / 2); return [wx, yy, wz] as V3; }), b = q.map(([u, yy]) => { const [wx, wz] = at(u, T / 2); return [wx, yy, wz] as V3; });
    const c: V3 = [0, 0, 0];
    for (const p of [...f, ...b]) { c[0] += p[0] / 8; c[1] += p[1] / 8; c[2] += p[2] / 8; }
    away(G, P, f, c); away(G, P, [...b].reverse(), c);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; away(G, P, [f[i], f[j], b[j], b[i]], c); }
  };
  const pier = 1.5, r0 = S / 2 - pier, r1 = r0 + 0.9, spring = y + H - r1 - 0.7;
  block([[-S / 2, y - 0.5], [-S / 2 + pier, y - 0.5], [-S / 2 + pier, spring], [-S / 2, spring]]);
  block([[S / 2 - pier, y - 0.5], [S / 2, y - 0.5], [S / 2, spring], [S / 2 - pier, spring]]);
  const n = 7, gone = 1 + Math.floor(rnd() * (n - 2));
  for (let i = 0; i < n; i++) {
    if (i === gone) continue;
    const a = Math.PI - (i / n) * Math.PI, b = Math.PI - ((i + 1) / n) * Math.PI;
    block([[Math.cos(a) * r0, spring + Math.sin(a) * r0], [Math.cos(a) * r1, spring + Math.sin(a) * r1], [Math.cos(b) * r1, spring + Math.sin(b) * r1], [Math.cos(b) * r0, spring + Math.sin(b) * r0]]);
  }
  // the deck: whole over one pier, broken short over the other
  const top = y + H, brk = S * (0.1 + 0.25 * rnd());
  block([[-S / 2 - 1.2, top - 0.7], [brk, top - 0.7], [brk - 0.6, top], [-S / 2 - 1.2, top]]);
  block([[brk + 2.2, top - 0.7], [S / 2 + 1.2, top - 0.7], [S / 2 + 1.2, top], [brk + 2.8, top]]);
  void mid;
}

const IMPL: Record<string, (G: GeoSink, d: DressInstance, rnd: Rnd) => void> = {
  'leaf-clump': leafClump, 'grass-tuft': grassTuft, daisies, fern, pebbles: (G, d, rnd) => pebbles(G, d, rnd), nest, 'stone-ring': stoneRing, 'worn-patch': wornPatch,
  'shore-foam': shoreFoam, ripple,
  'basin-floor': basinFloor, cliff, 'forest-tree': forestTree, bamboo, 'berry-tree': berryTree, 'great-tree': greatTree, waterfall, 'far-peak': farPeak, cloud, 'ruin-pillar': ruinPillar, 'ruin-arch': ruinArch,
};

/** build one concept dressing instance by its archetype (its builder's id). Worn ground is drawn only where the binding
 *  chooses it as `ground`'s top treatment (src/rules/styles/bindings.ts): elsewhere its tone would read as soft soil */
export function dressConcept(G: GeoSink, d: DressInstance, C: BuildCtx, _backdrop: boolean): void {
  const f = IMPL[d.archetype];
  if (!f) throw new Error(`conceptdress: no builder for '${d.archetype}'`);
  if (d.archetype === 'worn-patch' && C.topTreatment?.ground !== 'worn') return;
  f(G, d, shapeRng(keyOf(d)));
}

export type { Layer, StyleRole };
