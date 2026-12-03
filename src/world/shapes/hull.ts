// The exact convex hull of a lattice point cloud (docs/SHAPES.md 3.2, 8; method from G0b's spike src/world/gen/hull.ts).
//
// Points are whole lattice cells. Every cross and dot product below is an integer: with every coordinate within
// ±LAT_RANGE, a face normal's components are at most 8·LAT_RANGE² and its offset at most 24·LAT_RANGE³ < 2^53, so the
// hull is the same on every engine with no rounding at all. Brute force over point triples (a part has at most 32
// points by budget): each plane with every point on one side is a face; the points on a face are ordered by a 2D hull in
// the face's plane and fanned. Faces wind counter-clockwise seen from outside (outward normals by the right hand).

export type P3 = [number, number, number];

/** the largest |coordinate| the hull accepts, in cells (65,536 cells = 3.3 km at 0.05 m): keeps every product exact */
export const LAT_RANGE = 65536;

export interface Hull {
  /** the hull's vertices: the input's extreme points, deduplicated, in first-use order of the faces */
  pts: P3[];
  /** triangles, indices into pts, wound outward */
  tris: number[];
  /** the face planes: integer outward normal (reduced by its gcd) and offset; n · p ≤ d for every point of the hull */
  planes: { n: P3; d: number }[];
}

export type HullFailure = 'off-lattice' | 'out-of-range' | 'too-few' | 'coplanar';

/** a typed hull failure: `reason` says which input rule failed */
export class HullError extends Error {
  constructor(readonly reason: HullFailure, message: string) {
    super(message);
    this.name = 'HullError';
  }
}

export const sub = (a: readonly number[], b: readonly number[]): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: readonly number[], b: readonly number[]): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
const key3 = (p: readonly number[]) => `${p[0]},${p[1]},${p[2]}`;

/** the input checked and deduplicated, in a total order; throws HullError for a point off the lattice or out of range */
export function latticePoints(input: readonly (readonly number[])[]): P3[] {
  const seen = new Set<string>(), out: P3[] = [];
  for (const p of input) {
    if (p.length !== 3 || !p.every(Number.isInteger)) throw new HullError('off-lattice', `hull: a point off the lattice (${p.join(', ')})`);
    if (!p.every((v) => Math.abs(v) <= LAT_RANGE)) throw new HullError('out-of-range', `hull: a point beyond ±${LAT_RANGE} cells (${p.join(', ')})`);
  }
  for (const p of [...input].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])) {
    const k = key3(p);
    if (!seen.has(k)) {
      seen.add(k);
      out.push([p[0], p[1], p[2]]);
    }
  }
  return out;
}

/** The exact convex hull. Throws HullError: `off-lattice` (a coordinate not a whole number of cells), `out-of-range`,
 *  `too-few` (fewer than four distinct points), `coplanar` (every point on one plane, or on one line). */
export function convexHull(input: readonly (readonly number[])[]): Hull {
  const P = latticePoints(input);
  const n = P.length;
  if (n < 4) throw new HullError('too-few', 'hull: fewer than four distinct points');
  const planes = new Map<string, { n: P3; d: number; on: number[] }>();
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      for (let k = j + 1; k < n; k++) {
        let N = cross(sub(P[j], P[i]), sub(P[k], P[i]));
        if (N[0] === 0 && N[1] === 0 && N[2] === 0) continue;
        const g = gcd(gcd(N[0], N[1]), N[2]);
        N = [N[0] / g, N[1] / g, N[2] / g];
        let d = dot(N, P[i]), pos = false, neg = false;
        for (let q = 0; q < n && !(pos && neg); q++) {
          const s = dot(N, P[q]) - d;
          if (s > 0) pos = true;
          else if (s < 0) neg = true;
        }
        if (pos && neg) continue;
        if (!pos && !neg) continue; // every point on this plane: coplanar input (refused below)
        if (pos) {
          N = [-N[0], -N[1], -N[2]];
          d = -d;
        }
        const key = `${key3(N)}|${d}`;
        if (planes.has(key)) continue;
        const on: number[] = [];
        for (let q = 0; q < n; q++) if (dot(N, P[q]) === d) on.push(q);
        planes.set(key, { n: N, d, on });
      }
  if (planes.size < 4) throw new HullError('coplanar', 'hull: the points lie on one plane');
  const used = new Map<number, number>(), pts: P3[] = [], tris: number[] = [];
  const idx = (q: number) => {
    let v = used.get(q);
    if (v === undefined) {
      v = pts.length;
      used.set(q, v);
      pts.push(P[q]);
    }
    return v;
  };
  const sorted = [...planes.values()].sort((a, b) => cmpPlane(a, b));
  for (const f of sorted) {
    const N = f.n;
    const ax = Math.abs(N[0]) >= Math.abs(N[1]) && Math.abs(N[0]) >= Math.abs(N[2]) ? 0 : Math.abs(N[1]) >= Math.abs(N[2]) ? 1 : 2;
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    const ring = monotone(f.on.map((q) => [P[q][u], P[q][v], q] as [number, number, number]));
    if (ring.length < 3) continue;
    const a = P[ring[0]], b = P[ring[1]], c = P[ring[2]];
    if (dot(cross(sub(b, a), sub(c, a)), N) < 0) ring.reverse();
    for (let t = 1; t + 1 < ring.length; t++) tris.push(idx(ring[0]), idx(ring[t]), idx(ring[t + 1]));
  }
  return { pts, tris, planes: sorted.map((f) => ({ n: f.n, d: f.d })) };
}

function cmpPlane(a: { n: P3; d: number }, b: { n: P3; d: number }): number {
  return a.n[0] - b.n[0] || a.n[1] - b.n[1] || a.n[2] - b.n[2] || a.d - b.d;
}

/** Andrew's monotone chain on integer 2D points (u, v, id): the hull's ids, counter-clockwise in (u, v), no collinear */
function monotone(p: [number, number, number][]): number[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length < 3) return s.map((q) => q[2]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number, number][] = [], hi: [number, number, number][] = [];
  for (const q of s) {
    while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  for (let i = s.length - 1; i >= 0; i--) {
    const q = s[i];
    while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop();
    hi.push(q);
  }
  lo.pop();
  hi.pop();
  return [...lo, ...hi].map((q) => q[2]);
}

/** the hull's column section at plan point (x, z): the [low, high] heights where the vertical line is inside the hull, or
 *  null where it misses. Exact for lattice (x, z); for others, the planes' arithmetic in f64 */
export function hullColumn(h: Pick<Hull, 'planes'>, x: number, z: number): [number, number] | null {
  let lo = -Infinity, hi = Infinity;
  for (const { n, d } of h.planes) {
    const r = d - n[0] * x - n[2] * z; // n_y · y ≤ r
    if (n[1] > 0) hi = Math.min(hi, r / n[1]);
    else if (n[1] < 0) lo = Math.max(lo, r / n[1]);
    else if (r < 0) return null;
  }
  return lo <= hi ? [lo + 0, hi + 0] : null; // + 0: no −0
}

/** A convex solid's plan cross-section at height y (metres in, metres out): its triangles' edges cut by the plane y, as a
 *  convex polygon counter-clockwise from above (Andrew's monotone chain), or [] where the plane misses it. Floats: the
 *  navmesh build's inside rule reads it (src/nav/build.ts; SHAPES 3.4), never the hash. Method: G0b's spike */
export function crossSection(pos: ArrayLike<number>, idx: ArrayLike<number>, y: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t + e] * 3, b = idx[t + ((e + 1) % 3)] * 3, ya = pos[a + 1], yb = pos[b + 1];
    if ((ya - y) * (yb - y) > 0 || ya === yb) continue;
    const s = (y - ya) / (yb - ya);
    pts.push([pos[a] + (pos[b] - pos[a]) * s, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * s]);
  }
  if (pts.length < 3) return [];
  const s = pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], hi: [number, number][] = [];
  for (const q of s) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-12) lo.pop(); lo.push(q); }
  for (let i = s.length - 1; i >= 0; i--) { const q = s[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 1e-12) hi.pop(); hi.push(q); }
  lo.pop(); hi.pop();
  const out = [...lo, ...hi];
  return out.length >= 3 ? out : [];
}
