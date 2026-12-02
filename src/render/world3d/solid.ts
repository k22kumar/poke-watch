// Convex solids cut by half-spaces (task G1b): the faceted forms of the render-side builders (docs/WORLDGEN3D.md Q15.7,
// Q23; the owner's art direction, docs/tasks/G1b.md answer 1: "a small number of large, intentionally shaped polygonal
// faces", "crisp edges with selective broad bevels"). A solid starts as a box and is cut by planes; every face stays
// planar, so flat shading gives one tone per face. `envelopeCut` places a cut between the grown and the shrunk proxy, so
// the result always fills the shrunk proxy and stays inside the grown one (Q15.7) by construction.
//
// Pure arrays, no three.

export type V3 = [number, number, number];
/** a convex planar polygon, counter-clockwise seen from the side its normal points to (outward) */
export interface Face { pts: V3[]; n: V3 }
export interface Box3 { min: V3; max: V3 }

const EPS = 1e-7;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const boxCorners = (b: Box3): V3[] => {
  const out: V3[] = [];
  for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) out.push([x, y, z]);
  return out;
};

/** a box as six outward faces */
export function boxSolid(b: Box3): Face[] {
  const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max;
  return [
    { n: [0, 1, 0], pts: [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]] },
    { n: [0, -1, 0], pts: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] },
    { n: [1, 0, 0], pts: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]] },
    { n: [-1, 0, 0], pts: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]] },
    { n: [0, 0, 1], pts: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] },
    { n: [0, 0, -1], pts: [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]] },
  ];
}

/** the solid's part where n·p ≤ d, with the cap face added (n outward, unit) */
export function cut(faces: Face[], n: V3, d: number): Face[] {
  const out: Face[] = [], on: V3[] = [];
  for (const f of faces) {
    const P = f.pts, res: V3[] = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length], da = dot(n, a) - d, db = dot(n, b) - d;
      if (da <= EPS) res.push(a);
      if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) {
        const t = da / (da - db), q: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        res.push(q); on.push(q);
      } else if (Math.abs(da) <= EPS) on.push(a);
    }
    if (res.length >= 3) out.push({ n: f.n, pts: dedupe(res) });
  }
  const cap = dedupe(on);
  if (cap.length >= 3 && out.length < faces.length + 1) {
    const c: V3 = [0, 0, 0];
    for (const p of cap) { c[0] += p[0] / cap.length; c[1] += p[1] / cap.length; c[2] += p[2] / cap.length; }
    const u = norm(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), v = cross(n, u);
    cap.sort((a, b) => Math.atan2(dot(sub(a, c), v), dot(sub(a, c), u)) - Math.atan2(dot(sub(b, c), v), dot(sub(b, c), u)));
    out.push({ n, pts: cap });
  }
  return out.filter((f) => f.pts.length >= 3 && area(f) > 1e-9);
}

function dedupe(P: V3[]): V3[] {
  const out: V3[] = [];
  for (const p of P) if (!out.some((q) => Math.abs(q[0] - p[0]) < 1e-6 && Math.abs(q[1] - p[1]) < 1e-6 && Math.abs(q[2] - p[2]) < 1e-6)) out.push(p);
  return out;
}

function area(f: Face): number {
  let s = 0;
  for (let i = 1; i + 1 < f.pts.length; i++) s += Math.hypot(...cross(sub(f.pts[i], f.pts[0]), sub(f.pts[i + 1], f.pts[0])));
  return s / 2;
}

/** the largest n·p over points */
const reach = (P: V3[], n: V3) => P.reduce((m, p) => Math.max(m, dot(n, p)), -Infinity);

/**
 * Cut `faces` by the plane of normal n placed a fraction `f` of the way from the grown envelope (f = 0: no cut) to the
 * shrunk one (f = 1: the plane touches the shrunk box). Whatever f, the solid keeps the whole shrunk box.
 */
export function envelopeCut(faces: Face[], n: V3, grown: Box3, shrunk: Box3, f: number): Face[] {
  const u = norm(n), dNo = reach(boxCorners(grown), u), dIn = reach(boxCorners(shrunk), u);
  if (!(f > 0) || dIn >= dNo) return faces;
  return cut(faces, u, dNo - Math.min(1, f) * (dNo - dIn));
}

/**
 * `envelopeCut` for any convex envelope (task G1c): cut `faces` by the plane of normal n placed a fraction `f` of the
 * way from the outer point set's support (f = 0: no cut) to the inner point set's (f = 1: the plane touches the inner
 * set). Whatever f, the solid keeps every inner point, so a piece cut only this way fills its inner hull.
 */
export function cutBetween(faces: Face[], n: V3, outer: V3[], inner: V3[], f: number): Face[] {
  const u = norm(n), dNo = reach(outer, u), dIn = reach(inner, u);
  if (!(f > 0) || dIn >= dNo) return faces;
  return cut(faces, u, dNo - Math.min(1, f) * (dNo - dIn));
}

/**
 * One convex piece of a formation (task G1c): the hull its drawn surface must stay inside (`outer`, as faces and as
 * points) and the points it must contain (`inner`). A rock builder draws a formation from a list of these; today each
 * is one proxy box of an archetype with its tolerance (`pieceOfBox`), and a later collision shape (ROADMAP F157, G0b)
 * supplies its own hulls without a change to the builder.
 */
export interface ConvexPiece { outer: Face[]; outerPts: V3[]; innerPts: V3[] }

/** a box with a tolerance as a convex piece: the box grown by `tol` in plan and below (its top is the box's own, so a
 *  drawn top never stands higher than the surface a body stands on), and the box shrunk by `tol` */
export function pieceOfBox(min: V3, max: V3, tol: number): ConvexPiece {
  const grown: Box3 = { min: [min[0] - tol, min[1] - tol, min[2] - tol], max: [max[0] + tol, max[1], max[2] + tol] };
  const shrunk: Box3 = { min: [min[0] + tol, min[1], min[2] + tol], max: [max[0] - tol, max[1] - tol, max[2] - tol] };
  return { outer: boxSolid(grown), outerPts: boxCorners(grown), innerPts: boxCorners(shrunk) };
}

/** a convex prism: the plan polygon `poly` ([x, z], either winding) from y0 to y1, as outward faces */
export function prismSolid(poly: [number, number][], y0: number, y1: number): Face[] {
  const n = poly.length, out: Face[] = [];
  let cx = 0, cz = 0;
  for (const [x, z] of poly) { cx += x / n; cz += z / n; }
  // the sink winds a face by its normal (GeoSink.face), so only the normals need to point out
  out.push({ n: [0, 1, 0], pts: poly.map(([x, z]) => [x, y1, z] as V3) });
  out.push({ n: [0, -1, 0], pts: poly.map(([x, z]) => [x, y0, z] as V3) });
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n], ex = q[0] - p[0], ez = q[1] - p[1];
    let s: V3 = norm([-ez, 0, ex]);
    if (s[0] * ((p[0] + q[0]) / 2 - cx) + s[2] * ((p[1] + q[1]) / 2 - cz) < 0) s = [-s[0], 0, -s[2]];
    out.push({ n: s, pts: [[p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], [q[0], y0, q[1]]] });
  }
  return out;
}

/** the solid's vertices */
export const solidPoints = (faces: Face[]): V3[] => dedupe(faces.flatMap((f) => f.pts));

/** does the convex solid contain p (within eps)? */
export const solidContains = (faces: Face[], p: V3, eps = 1e-6): boolean => faces.every((f) => dot(f.n, sub(p, f.pts[0])) <= eps);

/** a deterministic generator for render-side shapes (never the sim's: src/core/rng is the sim's streams) */
export function shapeRng(key: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  let s = h >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** the ray (o + t·d, t ≥ 0) against a convex solid: the entry t, or Infinity (the phantom-cover lint) */
export function rayEnter(faces: Face[], o: V3, d: V3): number {
  let t0 = 0, t1 = Infinity;
  for (const f of faces) {
    const den = dot(f.n, d), num = dot(f.n, sub(f.pts[0], o));
    if (Math.abs(den) < 1e-12) { if (num < 0) return Infinity; continue; }
    const t = num / den;
    if (den < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
