// SPIKE G0b: the convex hull of a lattice point cloud, exact. Points are whole lattice cells (integers), so every cross
// and dot product below is an integer well under 2^53 for any map inside the 128 m plan (differences ≤ 2,560 cells:
// products ≤ 2e10): the hull is the same on every engine with no rounding at all. Brute force over point triples (a part
// has a few dozen points at most): each plane with every point on one side is a face; coplanar points on a face are
// ordered by a 2D hull in the face's plane and fanned. Faces wind counter-clockwise seen from outside.

export type P3 = [number, number, number];

export interface Hull {
  /** the hull's vertices (a subset of the input, deduplicated), cells */
  pts: P3[];
  /** triangles, indices into pts, wound outward */
  tris: number[];
  /** the face planes: integer normal (outward) and offset, n · p = d on the face */
  planes: { n: P3; d: number }[];
}

const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const gcd = (a: number, b: number): number => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };

export class HullError extends Error {}

export function convexHull(input: P3[]): Hull {
  // deduplicate, in a total order
  const seen = new Set<string>(), P: P3[] = [];
  for (const p of [...input].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])) {
    if (!p.every(Number.isInteger)) throw new HullError(`hull: a point off the lattice (${p.join(', ')})`);
    const k = p.join(','); if (!seen.has(k)) { seen.add(k); P.push(p); }
  }
  const n = P.length;
  if (n < 4) throw new HullError('hull: fewer than four distinct points');
  const planes = new Map<string, { n: P3; d: number; on: number[] }>();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let N = cross(sub(P[j], P[i]), sub(P[k], P[i]));
    if (N[0] === 0 && N[1] === 0 && N[2] === 0) continue;
    const g = gcd(gcd(N[0], N[1]), N[2]); N = [N[0] / g, N[1] / g, N[2] / g];
    let d = dot(N, P[i]), pos = false, neg = false;
    for (let q = 0; q < n && !(pos && neg); q++) { const s = dot(N, P[q]) - d; if (s > 0) pos = true; else if (s < 0) neg = true; }
    if (pos && neg) continue;
    if (pos) { N = [-N[0], -N[1], -N[2]]; d = -d; }
    const key = `${N.join(',')}|${d}`;
    if (planes.has(key)) continue;
    const on: number[] = [];
    for (let q = 0; q < n; q++) if (dot(N, P[q]) === d) on.push(q);
    planes.set(key, { n: N, d, on });
  }
  if (planes.size < 4) throw new HullError('hull: the points are coplanar');
  // order each face's points by a 2D hull in its plane (drop the normal's dominant axis), counter-clockwise from outside
  const used = new Map<number, number>(), pts: P3[] = [], tris: number[] = [];
  const idx = (q: number) => { let v = used.get(q); if (v === undefined) { v = pts.length; used.set(q, v); pts.push(P[q]); } return v; };
  const sorted = [...planes.values()].sort((a, b) => (a.n.join(',') + '|' + a.d < b.n.join(',') + '|' + b.d ? -1 : 1));
  for (const f of sorted) {
    const N = f.n, ax = Math.abs(N[0]) >= Math.abs(N[1]) && Math.abs(N[0]) >= Math.abs(N[2]) ? 0 : Math.abs(N[1]) >= Math.abs(N[2]) ? 1 : 2;
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    const ring = monotone(f.on.map((q) => [P[q][u], P[q][v], q] as [number, number, number]));
    if (ring.length < 3) continue;
    // orientation: the fan's first triangle against the outward normal
    const a = P[ring[0]], b = P[ring[1]], c = P[ring[2]];
    if (dot(cross(sub(b, a), sub(c, a)), N) < 0) ring.reverse();
    for (let t = 1; t + 1 < ring.length; t++) tris.push(idx(ring[0]), idx(ring[t]), idx(ring[t + 1]));
  }
  return { pts, tris, planes: sorted.map((f) => ({ n: f.n, d: f.d })) };
}

/** Andrew's monotone chain on integer 2D points (u, v, id): the hull's ids, counter-clockwise in (u, v), no collinear */
function monotone(p: [number, number, number][]): number[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length < 3) return s.map((q) => q[2]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number, number][] = [], hi: [number, number, number][] = [];
  for (const q of s) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = s.length - 1; i >= 0; i--) { const q = s[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  lo.pop(); hi.pop();
  return [...lo, ...hi].map((q) => q[2]);
}

/** the hull's plan cross-section at height y (metres in, metres out): a convex polygon, counter-clockwise from above, or
 *  [] where the plane misses. Floats: used by the navmesh build only, never hashed. */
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
  return [...lo, ...hi];
}
