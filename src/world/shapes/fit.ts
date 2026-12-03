// The fit measure (docs/SHAPES.md section 4; task SH1): how far an object's colliders stray from its drawn shape, by
// gameplay function, and the object's tolerance per function.
//
// Signed distances (metres): positive where the collider stands outside the drawn shape (an invisible obstruction),
// negative where the drawn shape stands outside the collider (visible mass that stops nothing).
//   standOn      walkable collider tops, on a plan grid: collider top minus drawn top
//   walkAgainst  steep collider faces, from the floor up to the tallest body that reaches them: along the face's plan
//                normal, the drawn surface's distance inside (+) or outside (−) the collider's face
//   takeCover    the same, at the combat heights (every class's body and eye)
//   shootPast    horizontal rays from a ring of viewpoints at the combat heights across the object's silhouette: the drawn
//                first hit's distance minus the collider's (±Infinity where only one is hit)
//   seePast      sight lines from the same viewpoints to body sample points behind the object: the share whose answer
//                (seen or hidden) differs between drawn and collider
//
// Pure: parts in the object's own frame (cells) and the drawn shape in the same frame (metres) in, numbers out. The
// drawn shape is a closed triangle mesh, or, before the art exists (EA2d), the parts' own faces moved out by an offset.
// Tunables: src/rules/worldshapes.ts (`fit`), passed in; the bodies' numbers come from the caller (SH2 reads the
// envelope). Floats are fine here: the measure is a report, never hashed, and uses no transcendental function but
// detmath's.
import { dcos, dsin } from '../../core/detmath';
import type { ShapeRules } from '../../rules/worldshapes';
import { planesOf } from './forms';
import { ownTriangles, partBounds, type Part, type Soup } from './parts';

export type FitFunction = 'standOn' | 'walkAgainst' | 'takeCover' | 'shootPast' | 'seePast';
export const FIT_FUNCTIONS: readonly FitFunction[] = ['standOn', 'walkAgainst', 'takeCover', 'shootPast', 'seePast'];

/** the bodies that meet the object, from the caller (metres) */
export interface FitBodies {
  /** the smallest standing body's height: stand on's size term */
  standHeight: number;
  /** the smallest footprint radius that reaches the faces: walk against's size term */
  radius: number;
  /** the cover keep-away less the class's eye-to-top margin: take cover's and shoot past's size term */
  coverRoom: number;
  /** the tallest body that reaches the faces: walk against samples up to it */
  reach: number;
  /** the combat heights, every class's body and eye: take cover, shoot past and see past sample at these */
  heights: readonly number[];
  /** the smallest up component of a walkable face's unit normal (the cosine of the steepest walkable slope) */
  walkNy: number;
}

/** the drawn shape: a closed mesh (metres, object frame), or the parts' faces moved out by `offset` metres */
export type Drawn = { soup: Soup } | { offset: number };

export interface FunctionFit {
  /** the signed distances at the sample points (metres; for seePast: 1 where the answer differs, 0 where it agrees) */
  d: number[];
  /** the largest |distance| (seePast: the share that differs) */
  worst: number;
  tolerance: number;
  pass: boolean;
}
export type FitReport = Record<FitFunction, FunctionFit>;

// ---- solids as pieces: convex (planes) or closed meshes, queried along lines -----------------------------------------

type V3 = [number, number, number];
interface Plane { n: number[]; d: number }
type Piece = { kind: 'convex'; planes: Plane[] } | { kind: 'mesh'; pos: number[]; tris: number[] };
interface Span { t0: number; t1: number; n1: number[] }

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: readonly number[]) => Math.sqrt(dot(a, a));

/** the spans of the line o + t·dir inside a piece (any t), with the exit's normal */
function spans(P: Piece, o: V3, dir: V3): Span[] {
  if (P.kind === 'convex') {
    let t0 = -Infinity, t1 = Infinity, n1: number[] = [0, 0, 0];
    for (const { n, d } of P.planes) {
      const den = dot(n, dir), num = d - dot(n, o);
      if (den === 0) { if (num < 0) return []; continue; }
      const t = num / den;
      if (den > 0) { if (t < t1) { t1 = t; n1 = n; } } else if (t > t0) t0 = t;
    }
    return t0 <= t1 ? [{ t0, t1, n1 }] : [];
  }
  const hits: { t: number; n: number[] }[] = [], { pos, tris } = P;
  for (let k = 0; k < tris.length; k += 3) {
    const a = 3 * tris[k], b = 3 * tris[k + 1], c = 3 * tris[k + 2];
    const e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
    const pv = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]], det = dot(e1, pv);
    if (det === 0) continue;
    const tv = [o[0] - pos[a], o[1] - pos[a + 1], o[2] - pos[a + 2]], u = dot(tv, pv) / det;
    if (u < 0 || u > 1) continue;
    const qv = [tv[1] * e1[2] - tv[2] * e1[1], tv[2] * e1[0] - tv[0] * e1[2], tv[0] * e1[1] - tv[1] * e1[0]], v = dot(dir, qv) / det;
    if (v < 0 || u + v > 1) continue;
    hits.push({ t: dot(e2, qv) / det, n: [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]] });
  }
  hits.sort((p, q) => p.t - q.t);
  const out: Span[] = [];
  for (let h = 0; h + 1 < hits.length; h += 2) out.push({ t0: hits[h].t, t1: hits[h + 1].t, n1: hits[h + 1].n });
  return out;
}

/** the union's spans along a line, merged, in order */
function unionSpans(S: readonly Piece[], o: V3, dir: V3): Span[] {
  const all = S.flatMap((P) => spans(P, o, dir)).sort((a, b) => a.t0 - b.t0), out: Span[] = [];
  for (const s of all) {
    const last = out[out.length - 1];
    if (last && s.t0 <= last.t1 + 1e-12) { if (s.t1 > last.t1) { last.t1 = s.t1; last.n1 = s.n1; } } else out.push({ ...s });
  }
  return out;
}

const insideAny = (S: readonly Piece[], p: V3) => unionSpans(S, p, [0, 1, 0]).some((s) => s.t0 < -1e-9 && s.t1 > 1e-9);

/** the pieces of the colliders (offset 0) or of the parts grown by `offset` (m); `cell` m per lattice cell */
function piecesOf(parts: readonly Part[], cell: number, offset: number): Piece[] {
  return parts.map((p) => {
    const pl = planesOf(p);
    if (pl) return { kind: 'convex', planes: pl.map(({ n, d }) => ({ n, d: d * cell + offset * norm(n) })) } as Piece;
    if (offset !== 0) throw new Error('fit: an exact mesh cannot be grown by an offset; give the drawn mesh');
    const s = ownTriangles(p);
    return { kind: 'mesh', pos: s.pos.map((v) => v * cell), tris: s.tris } as Piece;
  });
}

// ---- the measure -----------------------------------------------------------------------------------------------------

/** the object's tolerance for one function (SHAPES 4.2): the smallest of the size, scale and ceiling terms, under the cap,
 *  over the floor. `size` is the object's largest dimension (m). seePast's is a share, not metres */
export function tolerance(fn: FitFunction, size: number, bodies: FitBodies, rules: ShapeRules): number {
  const F = rules.fit;
  if (fn === 'seePast') return F.share.seePast;
  const sizeTerm = fn === 'standOn' ? F.share.standOn * bodies.standHeight : fn === 'walkAgainst' ? F.share.walkAgainst * bodies.radius : bodies.coverRoom;
  return Math.max(F.floor, Math.min(sizeTerm, F.scale * size, F.ceiling[fn], F.cap));
}

/** the face distance along the plan normal nh from p: the drawn surface inside (+) or outside (−) the collider */
function faceDistance(D: readonly Piece[], p: V3, nh: V3, reach: number): number | null {
  const sp = unionSpans(D, p, nh);
  const at = sp.find((s) => s.t0 <= 1e-9 && s.t1 >= -1e-9);
  if (at) return at.t1 <= reach ? -at.t1 : null; // p inside the drawing: its surface lies out along the normal
  let best: number | null = null;
  for (const s of sp) if (s.t1 < 0 && -s.t1 <= reach) best = -s.t1; // the nearest drawn surface behind p
  return best;
}

/** sample points on a triangle's steep face at the given heights, every `step` along its plan tangent */
function faceSamples(a: V3, b: V3, c: V3, heights: readonly number[], step: number): V3[] {
  const out: V3[] = [];
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const th = Math.sqrt(n[0] * n[0] + n[2] * n[2]);
  if (th === 0) return out;
  const tan: V3 = [-n[2] / th, 0, n[0] / th]; // horizontal, in the plane
  const s0 = Math.min(dot(a, tan), dot(b, tan), dot(c, tan)), s1 = Math.max(dot(a, tan), dot(b, tan), dot(c, tan));
  const area = dot(n, n);
  for (const y of heights) {
    // the plane's point at height y on the line through the plan foot: a + (y − a.y)·v with v in the plane, v.y = 1
    if (n[0] === 0 && n[2] === 0) continue;
    const ny = n[1] / norm(n), vv = [-ny * n[0] / norm(n), 1 - ny * ny, -ny * n[2] / norm(n)];
    if (vv[1] <= 1e-12) continue;
    const v = [vv[0] / vv[1], 1, vv[2] / vv[1]];
    const q0 = [a[0] + (y - a[1]) * v[0], y, a[2] + (y - a[1]) * v[2]];
    const base = dot(q0, tan);
    for (let s = Math.ceil((s0 - base) / step - 0.5) + 0.5; base + s * step <= s1; s++) {
      if (base + s * step < s0) continue;
      const p: V3 = [q0[0] + s * step * tan[0], y, q0[2] + s * step * tan[2]];
      // inside the triangle (barycentric, by areas against the normal)
      const w = (u: number[], v2: number[]) => dot(n, [(u[1] - p[1]) * (v2[2] - p[2]) - (u[2] - p[2]) * (v2[1] - p[1]), (u[2] - p[2]) * (v2[0] - p[0]) - (u[0] - p[0]) * (v2[2] - p[2]), (u[0] - p[0]) * (v2[1] - p[1]) - (u[1] - p[1]) * (v2[0] - p[0])]) / area;
      if (w(b, c) >= -1e-9 && w(c, a) >= -1e-9 && w(a, b) >= -1e-9) out.push(p);
    }
  }
  return out;
}

function summarise(d: number[], tol: number): FunctionFit {
  const worst = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return { d, worst, tolerance: tol, pass: worst <= tol + 1e-12 };
}

/** The fit measure of one object: its parts (own frame, cells; `cell` m per cell) against the drawn shape. */
export function fitMeasure(parts: readonly Part[], drawn: Drawn, bodies: FitBodies, rules: ShapeRules, cell: number): FitReport {
  const F = rules.fit, C = piecesOf(parts, cell, 0);
  const D: Piece[] = 'soup' in drawn ? [{ kind: 'mesh', pos: [...drawn.soup.pos], tris: [...drawn.soup.tris] }] : piecesOf(parts, cell, drawn.offset);
  // the object's bounds (m)
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) { const [a, b] = partBounds(p); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k] * cell); hi[k] = Math.max(hi[k], b[k] * cell); } }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);

  // stand on: the plan grid, half a step in from the bounds
  const stand: number[] = [];
  for (let x = lo[0] + F.step / 2; x < hi[0]; x += F.step)
    for (let z = lo[2] + F.step / 2; z < hi[2]; z += F.step) {
      const cs = unionSpans(C, [x, 0, z], [0, 1, 0]);
      if (!cs.length) continue;
      const top = cs[cs.length - 1];
      if (top.n1[1] / norm(top.n1) < bodies.walkNy) continue;
      const ds = unionSpans(D, [x, 0, z], [0, 1, 0]);
      if (!ds.length) { stand.push(Infinity); continue; }
      stand.push(top.t1 - ds[ds.length - 1].t1);
    }

  // the steep collider faces, for walk against and take cover
  const walkH: number[] = [];
  for (let y = F.step / 2; y < bodies.reach; y += F.step) walkH.push(y);
  const walk: number[] = [], cover: number[] = [];
  for (const p of parts) {
    const s = ownTriangles(p), P = s.pos.map((v) => v * cell);
    for (let k = 0; k < s.tris.length; k += 3) {
      const A: V3 = [P[3 * s.tris[k]], P[3 * s.tris[k] + 1], P[3 * s.tris[k] + 2]], B: V3 = [P[3 * s.tris[k + 1]], P[3 * s.tris[k + 1] + 1], P[3 * s.tris[k + 1] + 2]], Cc: V3 = [P[3 * s.tris[k + 2]], P[3 * s.tris[k + 2] + 1], P[3 * s.tris[k + 2] + 2]];
      const n = [(B[1] - A[1]) * (Cc[2] - A[2]) - (B[2] - A[2]) * (Cc[1] - A[1]), (B[2] - A[2]) * (Cc[0] - A[0]) - (B[0] - A[0]) * (Cc[2] - A[2]), (B[0] - A[0]) * (Cc[1] - A[1]) - (B[1] - A[1]) * (Cc[0] - A[0])];
      const ny = n[1] / norm(n);
      if (Math.abs(ny) >= bodies.walkNy) continue; // a walkable top or a ceiling: not walked against
      const th = Math.sqrt(n[0] * n[0] + n[2] * n[2]), nh: V3 = [n[0] / th, 0, n[2] / th];
      for (const [heights, out] of [[walkH, walk], [bodies.heights, cover]] as const)
        for (const q of faceSamples(A, B, Cc, heights, F.step)) {
          if (insideAny(C, [q[0] + nh[0] * 1e-6, q[1], q[2] + nh[2] * 1e-6])) continue; // a face inside another part
          const d = faceDistance(D, q, nh, F.reach);
          out.push(d === null ? Infinity : d);
        }
    }
  }

  // shoot past and see past: a ring of viewpoints round the bounds' centre
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, R = Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 2, V = R + F.view;
  const shoot: number[] = [], see: number[] = [];
  const firstHit = (S: readonly Piece[], o: V3, dir: V3, tmax: number) => {
    for (const s of unionSpans(S, o, dir)) if (s.t1 > 0 && s.t0 < tmax) return Math.max(0, s.t0);
    return Infinity;
  };
  for (let i = 0; i < F.ring; i++) {
    const a = (i / F.ring) * 2 * Math.PI, ux = dcos(a), uz = dsin(a), lx = -uz, lz = ux;
    for (const y of bodies.heights) {
      const eye: V3 = [cx + ux * V, y, cz + uz * V];
      for (let off = -R + F.step / 2; off < R; off += F.step) {
        // shoot past: a horizontal ray from the viewpoint through the plane across the centre at `off`
        const tx = cx + lx * off - eye[0], tz = cz + lz * off - eye[2], tl = Math.sqrt(tx * tx + tz * tz), dir: V3 = [tx / tl, 0, tz / tl];
        const tc = firstHit(C, eye, dir, Infinity), td = firstHit(D, eye, dir, Infinity);
        if (tc !== Infinity || td !== Infinity) shoot.push(tc === Infinity ? -Infinity : td === Infinity ? Infinity : td - tc);
        // see past: a sight line to a body sample point behind the object, at the same height, crossing the plane through
        // the centre at `off` (the point lies as far behind the centre as the eye is in front, so twice off to the side)
        const bx = cx - ux * V + lx * 2 * off, bz = cz - uz * V + lz * 2 * off, sx = bx - eye[0], sz = bz - eye[2], sl = Math.sqrt(sx * sx + sz * sz), sd: V3 = [sx / sl, 0, sz / sl];
        const hc = firstHit(C, eye, sd, sl) < sl, hd = firstHit(D, eye, sd, sl) < sl;
        see.push(hc === hd ? 0 : 1);
      }
    }
  }

  const share = see.length ? see.reduce((m, v) => m + v, 0) / see.length : 0;
  return {
    standOn: summarise(stand, tolerance('standOn', size, bodies, rules)),
    walkAgainst: summarise(walk, tolerance('walkAgainst', size, bodies, rules)),
    takeCover: summarise(cover, tolerance('takeCover', size, bodies, rules)),
    shootPast: summarise(shoot, tolerance('shootPast', size, bodies, rules)),
    seePast: { d: see, worst: share, tolerance: tolerance('seePast', size, bodies, rules), pass: share <= tolerance('seePast', size, bodies, rules) + 1e-12 },
  };
}
