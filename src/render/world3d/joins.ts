// The joins between shape parts (task SF; docs/SHAPES.md 3.11). Two parts of a composed formation often overlap or touch
// (a bridge's deck runs into a terrace, a crest onto its terrace, a stair's top step into the level it reaches) to keep
// the collision seamless. Drawn as two closed solids, the faces that lie inside the other part are hidden, and the faces
// that lie on the other part's face, facing the same way, are drawn twice at one depth: the depth test picks either part
// from frame to frame, so the join flickers between the two colours while the camera moves (the owner's walk 2,
// 2026-12-04).
//
// The rule, for every two parts P and Q whose solids are convex:
//   - the piece of a face of P that lies inside Q, or on Q's boundary, is not drawn;
//   - except where it lies on a face of Q that faces the same way: there exactly one of the two is drawn, the winner by
//     PART_JOINS.winner (src/rules/styles/builders.ts: today the larger solid, so a smaller part reads as set into the
//     larger one, and a bridge's path ends at its terrace's edge).
// The cuts leave new vertices on the winner's edges (T-junctions, where the rasteriser can leave a crack of single
// pixels); every part's face that has such a vertex inside an edge takes it, and is drawn as a fan about its centre.
// Only the drawn form changes: the colliders, navigation and every hash read the model, never these faces.
//
// Pure arrays, no three.
import { PART_JOINS, type PartJoinWinner } from '../../rules/styles/builders';
import type { Skin } from '../../world/presentation';
import { norm, type Face, type V3 } from './solid';

/** an outward plane n·p = d of a convex solid */
export interface Plane { n: V3; d: number }

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** a closed surface (world metres, wound outward) as triangle faces, degenerate triangles left out */
export function solidTriangles(S: { pos: number[]; tris: number[] }): Face[] {
  const out: Face[] = [], P = S.pos;
  for (let t = 0; t < S.tris.length; t += 3) {
    const a = 3 * S.tris[t], b = 3 * S.tris[t + 1], c = 3 * S.tris[t + 2];
    const A: V3 = [P[a], P[a + 1], P[a + 2]], B: V3 = [P[b], P[b + 1], P[b + 2]], D: V3 = [P[c], P[c + 1], P[c + 2]];
    const n = cross(sub(B, A), sub(D, A));
    if (!(Math.hypot(n[0], n[1], n[2]) > 1e-12)) continue;
    out.push({ pts: [A, B, D], n: norm(n) });
  }
  return out;
}

/** the solid's volume (the divergence theorem over its outward triangles) */
export function solidVolume(faces: readonly Face[]): number {
  let v = 0;
  for (const f of faces) for (let i = 1; i + 1 < f.pts.length; i++) v += dot(f.pts[0], cross(f.pts[i], f.pts[i + 1]));
  return v / 6;
}

/** the distinct outward planes of a closed surface, or null when it is not convex (a vertex outside one of its planes) */
export function convexPlanes(faces: readonly Face[], eps: number): Plane[] | null {
  const planes: Plane[] = [];
  for (const f of faces) {
    const d = dot(f.n, f.pts[0]);
    if (!planes.some((q) => dot(q.n, f.n) > 1 - 1e-9 && Math.abs(q.d - d) <= eps)) planes.push({ n: f.n, d });
  }
  for (const f of faces) for (const p of f.pts) for (const q of planes) if (dot(q.n, p) - q.d > eps) return null;
  return planes;
}

/** the side of the plane a point is on, within eps: 1 outside, -1 inside, 0 on it */
const side = (q: Plane, p: V3, eps: number) => { const s = dot(q.n, p) - q.d; return s > eps ? 1 : s < -eps ? -1 : 0; };

/** the part of a convex polygon on one side of a plane (`out`: n·p ≥ d; else n·p ≤ d), points on the plane kept */
function half(P: V3[], q: Plane, out: boolean, eps: number): V3[] {
  const res: V3[] = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    let sa = side(q, a, eps), sb = side(q, b, eps);
    if (!out) { sa = -sa; sb = -sb; }
    if (sa >= 0) res.push(a);
    if (sa * sb < 0) {
      const da = dot(q.n, a) - q.d, db = dot(q.n, b) - q.d, t = da / (da - db);
      res.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return res;
}

export function polyArea(P: readonly V3[]): number {
  let s = 0;
  for (let i = 1; i + 1 < P.length; i++) s += Math.hypot(...cross(sub(P[i], P[0]), sub(P[i + 1], P[0])));
  return s / 2;
}

/**
 * The pieces of the convex face `f` that lie outside the convex solid `H`, which is closed (a point on its boundary is
 * inside). `keepOn`: where `f` lies on a face of H that faces the same way, `f` is kept whole there (it wins the join).
 * A face that lies on a face of H facing the other way (two solids touching face to face) is inside.
 */
export function subtractConvex(f: Face, H: readonly Plane[], keepOn: boolean, eps: number, minArea: number): Face[] {
  const kept: Face[] = [];
  let rest = f.pts;
  const whole = () => (kept.length === 0 && rest === f.pts ? [f] : [...kept, { n: f.n, pts: rest }]);
  for (const q of H) {
    if (rest.every((p) => side(q, p, eps) === 0)) {
      if (keepOn && dot(q.n, f.n) > 0) return whole();
      continue;
    }
    if (rest.every((p) => side(q, p, eps) >= 0)) return whole();
    if (rest.every((p) => side(q, p, eps) <= 0)) continue;
    const o = half(rest, q, true, eps);
    if (o.length >= 3 && polyArea(o) > minArea) kept.push({ n: f.n, pts: o });
    rest = half(rest, q, false, eps);
    if (rest.length < 3) return kept;
  }
  return kept;
}

interface Box { min: V3; max: V3 }
const boxOf = (P: readonly V3[]): Box => {
  const min: V3 = [Infinity, Infinity, Infinity], max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of P) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
  return { min, max };
};
const meets = (a: Box, b: Box, eps: number) => [0, 1, 2].every((k) => a.min[k] <= b.max[k] + eps && b.min[k] <= a.max[k] + eps);

/** what the join pass did, for the tests and the report */
export interface JoinReport {
  /** parts whose faces changed */
  changed: string[];
  /** parts not convex (closed exact meshes): no other part is cut by them (ROADMAP F-row) */
  nonConvex: string[];
  /** vertices inserted into edges (the T-junctions closed) */
  tInserted: number;
}

export interface PartJoins { faces: Map<string, Face[]>; report: JoinReport }

/** P wins the join with Q (P's face is drawn where the two lie on each other facing the same way) */
function wins(winner: PartJoinWinner, vp: number, vq: number, idP: string, idQ: string, eps: number): boolean {
  if (Math.abs(vp - vq) > eps) return winner === 'larger' ? vp > vq : vp < vq;
  return idP < idQ;
}

/** insert into each edge of a face every point of `pts` that lies inside the edge; a face that takes one is returned as a
 *  fan of triangles about its centre (so no triangle edge passes a vertex: no T-junction is left) */
function closeT(f: Face, pts: readonly V3[], eps: number, count: { n: number }): Face[] {
  const P = f.pts, out: V3[] = [];
  let added = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], e = sub(b, a), L2 = dot(e, e);
    out.push(a);
    if (!(L2 > eps * eps)) continue;
    const on: [number, V3][] = [];
    for (const p of pts) {
      const t = dot(sub(p, a), e) / L2;
      if (t <= 0 || t >= 1) continue;
      const c: V3 = [a[0] + e[0] * t, a[1] + e[1] * t, a[2] + e[2] * t];
      if (Math.hypot(...sub(p, c)) > eps) continue;
      const L = Math.sqrt(L2);
      if (t * L <= eps || (1 - t) * L <= eps) continue;
      if (!on.some(([, q]) => Math.hypot(...sub(q, p)) <= eps)) on.push([t, p]);
    }
    on.sort((x, y) => x[0] - y[0]);
    for (const [, p] of on) out.push(p);
    added += on.length;
  }
  if (!added) return [f];
  count.n += added;
  const c: V3 = [0, 0, 0];
  for (const p of P) { c[0] += p[0] / P.length; c[1] += p[1] / P.length; c[2] += p[2] / P.length; }
  return out.map((p, i) => ({ n: f.n, pts: [c, p, out[(i + 1) % out.length]] }));
}

/**
 * The drawn faces of every shape part (skins that carry a solid), with the joins applied: a map from the skin's id to its
 * faces. Deterministic: the same skins give the same faces. Skins without a solid are left out.
 */
export function partJoins(skins: readonly Skin[], winner: PartJoinWinner = PART_JOINS.winner): PartJoins {
  const { eps, minArea } = PART_JOINS;
  const parts = skins.filter((s) => s.kind === 'part' && s.solid).map((s) => {
    const faces = solidTriangles(s.solid!);
    const pts = faces.flatMap((f) => f.pts);
    return { id: s.id, faces, planes: convexPlanes(faces, eps), volume: solidVolume(faces), box: boxOf(pts) };
  });
  const report: JoinReport = { changed: [], nonConvex: parts.filter((p) => !p.planes).map((p) => p.id), tInserted: 0 };
  const cut = new Map<string, Face[]>(), seams: { box: Box; pts: V3[] }[] = [];
  for (const P of parts) {
    const near = parts.filter((Q) => Q !== P && Q.planes && meets(P.box, Q.box, eps));
    let faces = P.faces, changed = false;
    for (const Q of near) {
      const keepOn = wins(winner, P.volume, Q.volume, P.id, Q.id, eps);
      const next: Face[] = [];
      for (const f of faces) {
        if (!meets(boxOf(f.pts), Q.box, eps)) { next.push(f); continue; }
        const pieces = subtractConvex(f, Q.planes!, keepOn, eps, minArea);
        if (pieces.length !== 1 || pieces[0] !== f) changed = true;
        next.push(...pieces);
      }
      faces = next;
    }
    cut.set(P.id, faces);
    if (changed) {
      report.changed.push(P.id);
      const pts = faces.flatMap((f) => f.pts);
      seams.push({ box: boxOf(pts), pts });
    }
  }
  const count = { n: 0 }, out = new Map<string, Face[]>();
  for (const P of parts) {
    const faces = cut.get(P.id)!, near = seams.filter((s) => meets(P.box, s.box, eps));
    if (!near.length) { out.set(P.id, faces); continue; }
    const res: Face[] = [];
    for (const f of faces) {
      const fb = boxOf(f.pts), pts = near.filter((s) => meets(fb, s.box, eps)).flatMap((s) => s.pts.filter((p) => meets(fb, { min: p, max: p }, eps)));
      res.push(...(pts.length ? closeT(f, pts, eps, count) : [f]));
    }
    out.set(P.id, res);
  }
  report.tInserted = count.n;
  return { faces: out, report };
}
