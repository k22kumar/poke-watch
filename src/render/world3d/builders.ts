// The render-side mesh builders (task G1b; docs/WORLDGEN3D.md Q14.1, Q15.7, Q17, Q23; docs/RENDER3D.md "The 3D range").
// Each builder turns one presentation record (a skin, a dressing instance, a concealment volume, a station cue) into
// faceted geometry by role. The registry's ids are src/rules/styles/builders.ts; this file is the Record of
// implementations. Pure arrays, no three: src/render/three wraps the parts in meshes.
//
// The rules they keep:
//   archetypes  fill the proxy shrunk by the archetype's tolerance and stay inside it grown (Q15.7), by construction
//               (solid.ts envelopeCut); the tree's canopy is dressing above everything's clear height
//   kit pieces  stand within KIT_TOLERANCE of their collider: a chamfer only on an exposed edge (a drop beside it), a
//               stair's tread about the slope it collides as
//   dressing    in reachable space never taller than its instance's height (`dress` keeps that under the limit, G1a
//               answer 4); the backdrop beyond the camera keep-out
//   cues        under the decoration limit; never a collider (owner's answer 2)
// Visual geometry never moves a model vertex (Q23 "Also confirmed"): the chunks stay the collision-true surface.
import type { MaterialRole } from '../../rules/materialroles';
import { archetypeOf } from '../../rules/archetypes';
import { ARCHETYPE_BUILDER, CANOPY, KIT_BUILDER, KIT_TOLERANCE, PLATE, STAIR_RISE, TALL_GRASS, type BuilderId } from '../../rules/styles/builders';
import type { StyleRole, TopTreatment } from '../../rules/styles/bindings';
import type { ShapeBlock } from '../../rules/styles/profiles';
import type { CueId } from '../../rules/stationcues';
import type { DressInstance } from '../../world/gen/dress';
import type { Skin } from '../../world/presentation';
import { GLYPHS } from './glyphs';
import { CONCEPT_ARCHETYPE_BUILDER, CONCEPT_KIT_BUILDER } from '../../rules/styles/builders';
import { conceptDressing, conceptSkin } from './concept';
import { boxSolid, cut, envelopeCut, norm, shapeRng, type Box3, type Face, type V3 } from './solid';
import type { TopField } from './topfield';

/** what a part is drawn as: the world (casts shadows), dressing and cues (receive only), the backdrop (no shadows) */
export type Layer = 'world' | 'dressing' | 'backdrop' | 'cue';
/** a material variant of a role: its own colour, desaturated for a waiting station's surfaces, darkened for strokes;
 *  `decal` (G1c) is the role's own colour drawn on the face under it with a depth offset, as a stroke is (a moss cap, worn
 *  ground, a foam line) */
export type Variant = 'base' | 'muted' | 'stroke' | 'decal';

/** `cast` (G1c): a part outside the world layer that casts shadows all the same (a tree's canopy) */
export interface Part { role: StyleRole; layer: Layer; variant: Variant; pos: number[]; idx: number[]; cast?: boolean }

/** a role's base colour (0..1 sRGB) in a variant: a waiting station's surfaces 40 % desaturated and lifted a little
 *  (the owner's "restrained, desaturated colours", answer 2; no stronger, or soil and ground collapse into one grey and
 *  the affordance groups stop reading apart: scripts/rangelint.ts), strokes darker than the face they sit on; provisional */
export function variantColour(c: [number, number, number], v: Variant): [number, number, number] {
  if (v === 'base' || v === 'decal') return c;
  const l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  if (v === 'muted') return c.map((x) => (x + (l - x) * 0.4) * 0.94 + 0.06) as [number, number, number];
  return c.map((x) => x * 0.62) as [number, number, number];
}

/** triangles by role, layer and variant */
export class GeoSink {
  readonly parts = new Map<string, Part>();
  /** builders that ran, by id, and the triangles each wrote */
  readonly used = new Map<BuilderId, number>();
  tris = 0;
  part(role: StyleRole, layer: Layer, variant: Variant = 'base', cast = false): Part {
    const k = `${role}|${layer}|${variant}${cast ? '|cast' : ''}`;
    let p = this.parts.get(k);
    if (!p) this.parts.set(k, (p = cast ? { role, layer, variant, pos: [], idx: [], cast } : { role, layer, variant, pos: [], idx: [] }));
    return p;
  }
  /** a thin face seen from both sides (a leaf, a blade, a petal): the face and its reverse */
  both(p: Part, pts: V3[], n: V3) {
    this.face(p, { n, pts });
    this.face(p, { n: [-n[0], -n[1], -n[2]], pts });
  }
  /** a convex face, fanned, wound to face its normal (Newell's normal decides the order) */
  face(p: Part, f: Face) {
    const v0 = p.pos.length / 3, P = f.pts;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const pts = nx * f.n[0] + ny * f.n[1] + nz * f.n[2] >= 0 ? P : [...P].reverse();
    for (const q of pts) p.pos.push(q[0], q[1], q[2]);
    for (let i = 1; i + 1 < f.pts.length; i++) p.idx.push(v0, v0 + i, v0 + i + 1);
    this.tris += f.pts.length - 2;
  }
  /** a quad a b c d (in order round its edge), wound to face `out` */
  quad(p: Part, a: V3, b: V3, c: V3, d: V3, out: V3) {
    this.face(p, { n: out, pts: [a, b, c, d] });
  }
  count(id: BuilderId, before: number) { this.used.set(id, (this.used.get(id) ?? 0) + this.tris - before); }
}

export interface BuildCtx {
  shape: ShapeBlock;
  /** the model's top field: what an edge is exposed to */
  field: TopField;
  /** the spaces whose surfaces are muted (a waiting station's own space) */
  muted: ReadonlySet<string>;
  /** G1c: the wear field at a point (src/rules/styles/concept.ts wearAt over the map's markers); absent: no wear */
  wear?: (x: number, z: number) => number;
  /** G1c: the binding's top treatments by role (Q23.3; ResolvedStyle.topTreatment); absent: none */
  topTreatment?: Partial<Record<string, TopTreatment>>;
}

export const UP: V3 = [0, 1, 0];
export const isTop = (n: V3) => n[1] > 0.5;

/** a solid's faces into the sink: tops in `top`, the rest in `side`, the hidden underside dropped unless `under` */
export function emitSolid(G: GeoSink, faces: Face[], top: StyleRole, side: StyleRole, layer: Layer, variant: Variant, under = false, cast = false) {
  for (const f of faces) {
    if (!under && f.n[1] < -0.9) continue;
    G.face(G.part(isTop(f.n) ? top : side, layer, variant, cast), f);
  }
}

// ---- strokes (Q23.6): painted accents as geometry, by the shape block's density ----------------------------------

const STROKE_ROLES = new Set<string>(['rock', 'cliff', 'wall', 'trunk']);
/** cracks and grain on steep faces: short two-segment strokes 3 cm wide, on the face's plane (the scene draws them over
 *  it with a polygon offset, so they never stand off the face and past the envelope) */
function strokes(G: GeoSink, faces: Face[], role: StyleRole, layer: Layer, density: number, key: string) {
  if (!(density > 0) || !STROKE_ROLES.has(role)) return;
  const rnd = shapeRng(`stroke:${key}`), P = G.part(role, layer, 'stroke'), w = 0.015, off = 0;
  for (const f of faces) {
    if (Math.abs(f.n[1]) > 0.5) continue;
    const a = f.pts[0];
    let A = 0;
    for (let i = 1; i + 1 < f.pts.length; i++) {
      const b = f.pts[i], c = f.pts[i + 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      A += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    }
    const n = Math.min(40, Math.floor(A * density + rnd()));
    const t: V3 = norm([-f.n[2], 0, f.n[0]]);
    for (let k = 0; k < n; k++) {
      // a point inside the face: a random convex mix of its corners
      const ws = f.pts.map(() => rnd() ** 2), s = ws.reduce((x, y) => x + y, 0);
      const c: V3 = [0, 0, 0];
      f.pts.forEach((q, i) => { c[0] += (q[0] * ws[i]) / s; c[1] += (q[1] * ws[i]) / s; c[2] += (q[2] * ws[i]) / s; });
      const len = 0.12 + 0.2 * rnd(), ang = (rnd() - 0.5) * 2.2, bend = (rnd() - 0.5) * 0.8;
      const dir = (a2: number): V3 => [t[0] * Math.cos(a2), Math.sin(a2), t[2] * Math.cos(a2)];
      const p0: V3 = [c[0] + f.n[0] * off, c[1], c[2] + f.n[2] * off], d0 = dir(ang), d1 = dir(ang + bend);
      const p1: V3 = [p0[0] + d0[0] * len, p0[1] + d0[1] * len, p0[2] + d0[2] * len];
      const p2: V3 = [p1[0] + d1[0] * len * 0.7, p1[1] + d1[1] * len * 0.7, p1[2] + d1[2] * len * 0.7];
      // a stroke stays on its face, 3 cm in from every edge (so it never reaches past the piece: Q15.7)
      if (![p0, p1, p2].every((q) => insideFace(f, q, 0.03 + w))) continue;
      for (const [q0, q1, d] of [[p0, p1, d0], [p1, p2, d1]] as [V3, V3, V3][]) {
        const sx = f.n[1] * d[2] - f.n[2] * d[1], sy = f.n[2] * d[0] - f.n[0] * d[2], sz = f.n[0] * d[1] - f.n[1] * d[0];
        const s2: V3 = [sx * w, sy * w, sz * w];
        G.quad(P, [q0[0] - s2[0], q0[1] - s2[1], q0[2] - s2[2]], [q1[0] - s2[0], q1[1] - s2[1], q1[2] - s2[2]], [q1[0] + s2[0], q1[1] + s2[1], q1[2] + s2[2]], [q0[0] + s2[0], q0[1] + s2[1], q0[2] + s2[2]], f.n);
      }
    }
  }
}

/** is p (on or near the face's plane) inside the convex face, at least `inset` m from every edge? */
function insideFace(f: Face, p: V3, inset: number): boolean {
  const P = f.pts;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], e: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    // the inward direction in the face's plane: n × e (the face winds counter-clockwise about n)
    const inw = norm([f.n[1] * e[2] - f.n[2] * e[1], f.n[2] * e[0] - f.n[0] * e[2], f.n[0] * e[1] - f.n[1] * e[0]]);
    if ((p[0] - a[0]) * inw[0] + (p[1] - a[1]) * inw[1] + (p[2] - a[2]) * inw[2] < inset) return false;
  }
  return true;
}

// ---- kit pieces --------------------------------------------------------------------------------------------------

/** is the box's side facing `dir` (±x or ±z) exposed along its top edge: the surface beside it lower than its top? */
function exposed(F: TopField, s: Skin, dir: V3): boolean {
  const [x0, , z0] = s.min, [x1, y1, z1] = s.max, off = 0.3;
  const pts: [number, number][] = [];
  for (const t of [0.15, 0.5, 0.85]) {
    if (dir[0]) pts.push([dir[0] > 0 ? x1 + off : x0 - off, z0 + (z1 - z0) * t]);
    else pts.push([x0 + (x1 - x0) * t, dir[2] > 0 ? z1 + off : z0 - off]);
  }
  return pts.every(([x, z]) => { const h = F.at(x, z); return !Number.isFinite(h) || h < y1 - 0.1; });
}

export const SIDES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];

export function kitBox(G: GeoSink, s: Skin, C: BuildCtx) {
  const variant: Variant = C.muted.has(s.space) ? 'muted' : 'base';
  const y0 = s.under ? s.min[1] : s.base;
  let faces = boxSolid({ min: [s.min[0], y0, s.min[2]], max: [s.max[0], s.max[1], s.max[2]] });
  const c = Math.min(C.shape.chamfer, KIT_TOLERANCE);
  if (c > 0 && s.max[1] - y0 > 2 * c) {
    const ex = SIDES.map((d) => exposed(C.field, s, d));
    const top = s.max[1];
    // a 45° chamfer of width c on every exposed top edge, and on a vertical edge where both sides are exposed
    SIDES.forEach((d, i) => {
      if (!ex[i]) return;
      const edge = d[0] ? (d[0] > 0 ? s.max[0] : -s.min[0]) : d[2] > 0 ? s.max[2] : -s.min[2];
      const n = norm([d[0], 1, d[2]]);
      faces = cut(faces, n, (edge - c + top) / Math.SQRT2);
    });
    for (const [i, j] of [[0, 2], [0, 3], [1, 2], [1, 3]]) {
      if (!ex[i] || !ex[j]) continue;
      const a = SIDES[i], b = SIDES[j], n = norm([a[0] + b[0], 0, a[2] + b[2]]);
      const cx = a[0] > 0 ? s.max[0] : s.min[0], cz = b[2] > 0 ? s.max[2] : s.min[2];
      faces = cut(faces, n, n[0] * cx + n[2] * cz - c / Math.SQRT2);
    }
  }
  emitSolid(G, faces, s.top, s.side, 'world', variant, s.under);
  strokes(G, faces, s.side, 'world', C.shape.strokeDensity, s.id);
}

/** a ramp's slope and its four sides from where they show (the model's wedge, drawn as it collides) */
function kitRamp(G: GeoSink, s: Skin, C: BuildCtx, stairs: boolean) {
  const r = s.ramp!, variant: Variant = C.muted.has(s.space) ? 'muted' : 'base';
  const [x0, , z0] = s.min, [x1, , z1] = s.max, lo = r.from, hi = r.to, base = s.base;
  const along = r.rise === 'n' || r.rise === 's';
  // t: 0 at the low end, 1 at the high end
  const tOf = (x: number, z: number) => (r.rise === 'n' ? (z1 - z) / (z1 - z0) : r.rise === 's' ? (z - z0) / (z1 - z0) : r.rise === 'e' ? (x - x0) / (x1 - x0) : (x1 - x) / (x1 - x0));
  const h = (x: number, z: number) => lo + (hi - lo) * tOf(x, z);
  const top = G.part(s.top, 'world', variant), side = G.part(s.side, 'world', variant);
  if (!stairs) {
    G.quad(top, [x0, h(x0, z0), z0], [x0, h(x0, z1), z1], [x1, h(x1, z1), z1], [x1, h(x1, z0), z0], UP);
  } else {
    // treads about the slope: each step's tread at the slope's height at its middle, so no point is more than half a
    // rise (STAIR_RISE / 2 ≤ KIT_TOLERANCE) from the surface it collides as
    const n = Math.max(1, Math.round((hi - lo) / STAIR_RISE));
    const P = (t: number, w: number): [number, number] => {
      // t along the rise (0 low, 1 high), w across (0..1)
      const a = along ? x0 + (x1 - x0) * w : 0, b = along ? 0 : z0 + (z1 - z0) * w;
      if (r.rise === 'n') return [a, z1 - (z1 - z0) * t];
      if (r.rise === 's') return [a, z0 + (z1 - z0) * t];
      if (r.rise === 'e') return [x0 + (x1 - x0) * t, b];
      return [x1 - (x1 - x0) * t, b];
    };
    const fwd: V3 = r.rise === 'n' ? [0, 0, -1] : r.rise === 's' ? [0, 0, 1] : r.rise === 'e' ? [1, 0, 0] : [-1, 0, 0];
    const back: V3 = [-fwd[0], 0, -fwd[2]];
    for (let k = 0; k < n; k++) {
      const ta = k / n, tb = (k + 1) / n, y = lo + (hi - lo) * (ta + tb) / 2, yPrev = k === 0 ? lo : lo + (hi - lo) * (ta - 0.5 / n);
      const [a0x, a0z] = P(ta, 0), [a1x, a1z] = P(ta, 1), [b0x, b0z] = P(tb, 0), [b1x, b1z] = P(tb, 1);
      G.quad(top, [a0x, y, a0z], [a1x, y, a1z], [b1x, y, b1z], [b0x, y, b0z], UP);
      // the riser at the tread's low edge, facing down the flight
      if (y > yPrev + 1e-6) G.quad(side, [a0x, yPrev, a0z], [a1x, yPrev, a1z], [a1x, y, a1z], [a0x, y, a0z], back);
    }
    const [e0x, e0z] = P(1, 0), [e1x, e1z] = P(1, 1), yEnd = lo + (hi - lo) * (1 - 0.5 / n);
    if (hi > yEnd + 1e-6) G.quad(side, [e0x, yEnd, e0z], [e1x, yEnd, e1z], [e1x, hi, e1z], [e0x, hi, e0z], back);
  }
  // the sides from the lower floor up to the slope (the cheeks cover them where a flight has cheeks)
  const wall = (ax: number, az: number, bx: number, bz: number, out: V3) => {
    const ha = h(ax, az), hb = h(bx, bz);
    if (ha > base + 1e-6 || hb > base + 1e-6) G.quad(side, [ax, base, az], [bx, base, bz], [bx, Math.max(base, hb), bz], [ax, Math.max(base, ha), az], out);
  };
  wall(x0, z0, x1, z0, [0, 0, -1]); wall(x0, z1, x1, z1, [0, 0, 1]); wall(x0, z0, x0, z1, [-1, 0, 0]); wall(x1, z0, x1, z1, [1, 0, 0]);
}

// ---- archetypes ---------------------------------------------------------------------------------------------------

/** an archetype's grown and shrunk proxy (Q15.7) over its visible part: from its base up */
function envelopes(s: Skin, tol: number): { grown: Box3; shrunk: Box3 } {
  const y0 = s.under ? s.min[1] : s.base;
  return {
    grown: { min: [s.min[0] - tol, y0 - tol, s.min[2] - tol], max: [s.max[0] + tol, s.max[1] + tol, s.max[2] + tol] },
    shrunk: { min: [s.min[0] + tol, y0, s.min[2] + tol], max: [s.max[0] - tol, s.max[1] - tol, s.max[2] - tol] },
  };
}

/** the start of a faceted form: the grown box in plan, from just under its base to its collider's top */
function startOf(s: Skin, grown: Box3): Face[] {
  return boxSolid({ min: [grown.min[0], grown.min[1], grown.min[2]], max: [grown.max[0], s.max[1], grown.max[2]] });
}

export const jitter = (rnd: () => number, v: V3, a: number): V3 => norm([v[0] + (rnd() - 0.5) * a, v[1] + (rnd() - 0.5) * a, v[2] + (rnd() - 0.5) * a]);

/** a faceted rock (owner's answer 1): broad bevels on the vertical corners, some top edges and top corners, slightly
 *  tilted sides and top; every cut between the grown and the shrunk proxy */
export function rockFaces(s: Skin, tol: number, irr: number): Face[] {
  const { grown, shrunk } = envelopes(s, tol), rnd = shapeRng(s.id);
  let F = startOf(s, grown);
  const k = Math.max(0, Math.min(1, irr));
  const go = (n: V3, lo: number, hi: number) => { F = envelopeCut(F, n, grown, shrunk, k * (lo + (hi - lo) * rnd())); };
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) go(jitter(rnd, [sx, 0, sz], 0.35), 0.55, 1);
  for (const d of SIDES) if (rnd() < 0.6) go(jitter(rnd, [d[0], 0.9 + 0.6 * rnd(), d[2]], 0.25), 0.5, 1);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) go(jitter(rnd, [sx, 1.1, sz], 0.3), 0.35, 0.95);
  for (const d of SIDES) if (rnd() < 0.5) go(jitter(rnd, [d[0], 0.12, d[2]], 0.2), 0.2, 0.7);
  go(jitter(rnd, UP, 0.12), 0.1, 0.5);
  return F;
}

/** cut wood (a stump, a log): an octagon across its long axis (vertical for a stump), the cut ends flat */
export function woodFaces(s: Skin, tol: number, irr: number): Face[] {
  const { grown, shrunk } = envelopes(s, tol), rnd = shapeRng(s.id);
  let F = startOf(s, grown);
  const w = s.max[0] - s.min[0], d = s.max[2] - s.min[2], h = s.max[1] - s.base;
  const k = 0.55 + 0.45 * Math.max(0, Math.min(1, irr));
  const lying = Math.max(w, d) > 1.6 * h;
  if (!lying) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) F = envelopeCut(F, jitter(rnd, [sx, 0, sz], 0.15), grown, shrunk, k * (0.85 + 0.15 * rnd()));
  else {
    const ax = w >= d ? 2 : 0; // the axis across the log
    for (const [sa, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const n: V3 = ax === 2 ? [0, sy, sa] : [sa, sy, 0];
      F = envelopeCut(F, jitter(rnd, n, 0.15), grown, shrunk, k * (0.85 + 0.15 * rnd()));
    }
  }
  F = envelopeCut(F, jitter(rnd, UP, 0.1), grown, shrunk, 0.3 * k);
  return F;
}

function facet(G: GeoSink, s: Skin, C: BuildCtx, which: 'rock' | 'wood' | 'hedge') {
  const A = archetypeOf(s.archetype!), variant: Variant = C.muted.has(s.space) ? 'muted' : 'base';
  const F = which === 'wood' ? woodFaces(s, A.tolerance, C.shape.irregularity) : rockFaces(s, A.tolerance, which === 'hedge' ? Math.max(0.6, C.shape.irregularity) : C.shape.irregularity);
  emitSolid(G, F, s.top, s.side, 'world', variant);
  strokes(G, F, s.side, 'world', C.shape.strokeDensity, s.id);
}

/** a faceted blob in a box: every corner and some edges cut, for canopies and backdrop crowns */
export function blob(box: Box3, rnd: () => number, depth: number): Face[] {
  const c: V3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
  const inner: Box3 = { min: box.min.map((v, i) => c[i] + (v - c[i]) * 0.45) as V3, max: box.max.map((v, i) => c[i] + (v - c[i]) * 0.45) as V3 };
  let F = boxSolid(box);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) F = envelopeCut(F, jitter(rnd, [sx, sy * 0.9, sz], 0.4), box, inner, depth * (0.6 + 0.4 * rnd()));
  for (const d of SIDES) F = envelopeCut(F, jitter(rnd, [d[0], 0.6, d[2]], 0.4), box, inner, depth * 0.5 * rnd());
  return F;
}

/** a tree: the trunk an octagon filling its proxy (3.70 m), the canopy faceted blobs above everything's clear height */
function tree(G: GeoSink, s: Skin, C: BuildCtx, layer: Layer = 'world') {
  const A = archetypeOf(s.archetype!), variant: Variant = C.muted.has(s.space) ? 'muted' : 'base';
  emitSolid(G, woodFaces(s, A.tolerance, C.shape.irregularity), 'trunk', 'trunk', layer, variant);
  canopy(G, s.id, [(s.min[0] + s.max[0]) / 2, s.max[1] + CANOPY.gap, (s.min[2] + s.max[2]) / 2], 1, 'dressing', variant);
}

function canopy(G: GeoSink, key: string, at: V3, scale: number, layer: Layer, variant: Variant = 'base') {
  const rnd = shapeRng(`canopy:${key}`), W = CANOPY.width * scale, H = CANOPY.height * scale;
  const blobs: [number, number, number, number][] = [[0, 0.35, 0, 1], [(rnd() - 0.5) * 0.5, 0.05, (rnd() - 0.5) * 0.5, 0.72], [(rnd() - 0.5) * 0.6, 0.55, (rnd() - 0.5) * 0.6, 0.6]];
  for (const [dx, dy, dz, k] of blobs) {
    const w = W * k, h = H * k, cx = at[0] + dx * W, cz = at[2] + dz * W, y0 = at[1] + dy * H;
    emitSolid(G, blob({ min: [cx - w / 2, y0, cz - w / 2], max: [cx + w / 2, y0 + h, cz + w / 2] }, rnd, 0.9), 'foliage', 'foliage', layer, variant, true);
  }
}

/** a railing (Q15.4 grate: bodies stop, shots and sight pass): posts at its ends and every 1.5 m, a top and a mid rail,
 *  inside its proxy grown by the tolerance; drawn open, as a grate reads */
function rail(G: GeoSink, s: Skin, C: BuildCtx) {
  const variant: Variant = C.muted.has(s.space) ? 'muted' : 'base', P = 0.12, R = 0.08;
  const alongX = s.max[0] - s.min[0] >= s.max[2] - s.min[2];
  const [a0, a1] = alongX ? [s.min[0], s.max[0]] : [s.min[2], s.max[2]], c = alongX ? (s.min[2] + s.max[2]) / 2 : (s.min[0] + s.max[0]) / 2;
  const y0 = s.base, y1 = s.max[1];
  const box = (u0: number, u1: number, w: number, b: number, t: number): Box3 => alongX ? { min: [u0, b, c - w / 2], max: [u1, t, c + w / 2] } : { min: [c - w / 2, b, u0], max: [c + w / 2, t, u1] };
  const n = Math.max(1, Math.round((a1 - a0) / 1.5));
  for (let i = 0; i <= n; i++) { const u = a0 + P / 2 + ((a1 - a0 - P) * i) / n; emitSolid(G, boxSolid(box(u - P / 2, u + P / 2, P, y0, y1)), s.top, s.side, 'world', variant); }
  emitSolid(G, boxSolid(box(a0, a1, R + 0.02, y1 - R, y1)), s.top, s.side, 'world', variant, true);
  emitSolid(G, boxSolid(box(a0, a1, R, y0 + (y1 - y0) * 0.5 - R / 2, y0 + (y1 - y0) * 0.5 + R / 2)), s.top, s.side, 'world', variant, true);
}

/** a pillar: the kit box with the archetype's own chamfer (its tolerance), always on its four vertical edges */
function pillar(G: GeoSink, s: Skin, C: BuildCtx) {
  const A = archetypeOf(s.archetype!), { grown, shrunk } = envelopes(s, A.tolerance), variant: Variant = C.muted.has(s.space) ? 'muted' : 'base';
  let F = boxSolid({ min: [s.min[0], s.base, s.min[2]], max: s.max });
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) F = envelopeCut(F, norm([sx, 0, sz]), grown, shrunk, 0.5 + 0.5 * C.shape.irregularity);
  emitSolid(G, F, s.top, s.side, 'world', variant);
}

/** a shape object's part (task SH2; docs/SHAPES.md 3.6): its own faces (the collider's geometry, `Skin.solid`), drawn flat
 *  in today's plain look, tops in the top role and the rest in the side role (an overhead part shows its underside), with
 *  the kit's strokes on steep faces. Any form draws the same way: an axis or turned box, a convex hull, an exact mesh */
function partSolid(G: GeoSink, s: Skin, C: BuildCtx) {
  const S = s.solid;
  if (!S) throw new Error(`builders: part ${s.id} has no solid`);
  const variant: Variant = C.muted.has(s.space) ? 'muted' : 'base', faces: Face[] = [], P = S.pos;
  for (let t = 0; t < S.tris.length; t += 3) {
    const a = 3 * S.tris[t], b = 3 * S.tris[t + 1], c = 3 * S.tris[t + 2];
    const A: V3 = [P[a], P[a + 1], P[a + 2]], B: V3 = [P[b], P[b + 1], P[b + 2]], D: V3 = [P[c], P[c + 1], P[c + 2]];
    const u: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v: V3 = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (!(Math.hypot(n[0], n[1], n[2]) > 1e-12)) continue;
    faces.push({ pts: [A, B, D], n: norm(n) });
  }
  emitSolid(G, faces, s.top, s.side, 'world', variant, s.under);
  strokes(G, faces, s.side, 'world', C.shape.strokeDensity, s.id);
}

/** skin one piece by its registry entry, in the shape block's language (G1c: `concept` takes its own mappings, and a
 *  builder both languages share runs from here) */
export function buildSkin(G: GeoSink, s: Skin, C: BuildCtx): BuilderId {
  const concept = C.shape.language === 'concept';
  const id: BuilderId = s.kind === 'archetype' ? (concept ? CONCEPT_ARCHETYPE_BUILDER : ARCHETYPE_BUILDER)[s.archetype!] : (concept ? CONCEPT_KIT_BUILDER : KIT_BUILDER)[s.kind];
  if (!id) throw new Error(`builders: no builder for ${s.kind} ${s.archetype ?? ''}`);
  const t0 = G.tris;
  if (concept && conceptSkin(G, s, C, id)) { G.count(id, t0); return id; }
  const f = IMPL[id];
  if (!f) throw new Error(`builders: '${id}' does not skin pieces`);
  f(G, s, C);
  G.count(id, t0);
  return id;
}

/** the Record of implementations for skins (dressing, grass and plates have their own entry points below) */
const IMPL: Partial<Record<BuilderId, (G: GeoSink, s: Skin, C: BuildCtx) => void>> = {
  'kit-box': kitBox,
  'kit-ramp': (G, s, C) => kitRamp(G, s, C, false),
  'kit-stairs': (G, s, C) => kitRamp(G, s, C, true),
  'facet-rock': (G, s, C) => facet(G, s, C, 'rock'),
  'facet-wood': (G, s, C) => facet(G, s, C, 'wood'),
  hedge: (G, s, C) => facet(G, s, C, 'hedge'),
  tree: (G, s, C) => tree(G, s, C),
  rail,
  pillar,
  'part-solid': partSolid,
};

// ---- dressing, the backdrop and the concealment screens -----------------------------------------------------------

/** a ground-cover tuft (`flowers`): three chunky blades and a blossom, never taller than the instance's height */
function tuft(G: GeoSink, d: DressInstance, C: BuildCtx) {
  const rnd = shapeRng(`tuft:${d.position[0].toFixed(2)},${d.position[2].toFixed(2)}`), [x, y, z] = d.position, h = d.height;
  const w = Math.max(C.shape.minThickness, 0.06) * 0.6, P = G.part('foliage', 'dressing');
  for (let k = 0; k < 3; k++) {
    const a = d.yaw + (k * 2 * Math.PI) / 3, lean = 0.05 + 0.05 * rnd(), hk = h * (0.7 + 0.25 * rnd());
    const cx = Math.cos(a), cz = Math.sin(a), tx = -cz * w, tz = cx * w;
    G.quad(P, [x - tx, y, z - tz], [x + tx, y, z + tz], [x + cx * lean + tx * 0.3, y + hk, z + cz * lean + tz * 0.3], [x + cx * lean - tx * 0.3, y + hk, z + cz * lean - tz * 0.3], [cz, 0.3, -cx]);
    G.quad(P, [x - tx, y, z - tz], [x - tx * 0.3 + cx * lean, y + hk, z - tz * 0.3 + cz * lean], [x + tx * 0.3 + cx * lean, y + hk, z + tz * 0.3 + cz * lean], [x + tx, y, z + tz], [-cz, 0.3, cx]);
  }
  // the blossom: a small bead (an octahedron) at the top, within the height
  const r = Math.max(0.035, C.shape.minThickness * 0.4), by = y + h - r, B = G.part('blossom', 'dressing');
  const ring: V3[] = [[x + r, by, z], [x, by, z + r], [x - r, by, z], [x, by, z - r]];
  for (let i = 0; i < 4; i++) {
    const a = ring[i], b = ring[(i + 1) % 4], mx = (a[0] + b[0]) / 2 - x, mz = (a[2] + b[2]) / 2 - z;
    G.face(B, { n: norm([mx, r, mz]), pts: [a, b, [x, by + r, z]] });
    G.face(B, { n: norm([mx, -r, mz]), pts: [a, b, [x, by - r, z]] });
  }
}

/** a backdrop tree beyond the keep-out: a tapered trunk and a large faceted crown, no shadows */
function backdropTree(G: GeoSink, d: DressInstance) {
  const [x, y, z] = d.position, h = d.height, rnd = shapeRng(`bd:${x.toFixed(1)},${z.toFixed(1)}`);
  const tw = 0.5 + 0.3 * rnd(), trunkH = h * 0.4;
  let F = boxSolid({ min: [x - tw, y, z - tw], max: [x + tw, y + trunkH + 0.5, z + tw] });
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) F = cut(F, norm([sx, 0, sz]), tw * 0.75 * Math.SQRT2 + (sx * x + sz * z) / Math.SQRT2);
  emitSolid(G, F, 'trunk', 'trunk', 'backdrop', 'base');
  canopy(G, `bd:${x.toFixed(1)},${z.toFixed(1)}`, [x, y + trunkH, z], h / 5, 'backdrop');
}

export function buildDressing(G: GeoSink, d: DressInstance, C: BuildCtx, backdrop: boolean): BuilderId {
  const t0 = G.tris;
  // G1c: a concept dressing archetype is written under its builder's own id (src/world/gen/dress.ts)
  const cid = conceptDressing(G, d, C, backdrop);
  if (cid) { G.count(cid, t0); return cid; }
  if (backdrop) { backdropTree(G, d); G.count('backdrop-tree', t0); return 'backdrop-tree'; }
  tuft(G, d, C); G.count('tuft', t0); return 'tuft';
}

/** tall grass over a concealment volume (Q15.4 `screen`: it hides a body on screen as it blocks sight): crossed blades
 *  inside the volume's box, up to its top */
export function buildTallGrass(G: GeoSink, box: Box3, key: string, variant: Variant = 'base'): void {
  const t0 = G.tris, rnd = shapeRng(`grass:${key}`), P = G.part('grass', 'dressing', variant);
  const [x0, y, z0] = box.min, [x1, top, z1] = box.max, A = (x1 - x0) * (z1 - z0), n = Math.round(A * TALL_GRASS.density);
  const w = TALL_GRASS.width / 2;
  for (let k = 0; k < n; k++) {
    const x = x0 + w + (x1 - x0 - 2 * w) * rnd(), z = z0 + w + (z1 - z0 - 2 * w) * rnd(), a = rnd() * Math.PI, h = (top - y) * (0.75 + 0.25 * rnd());
    for (const b of [a, a + Math.PI / 2]) {
      const cx = Math.cos(b) * w, cz = Math.sin(b) * w;
      G.quad(P, [x - cx, y, z - cz], [x + cx, y, z + cz], [x + cx * 0.25, y + h, z + cz * 0.25], [x - cx * 0.25, y + h, z - cz * 0.25], [-Math.sin(b), 0.2, Math.cos(b)]);
      G.quad(P, [x - cx, y, z - cz], [x - cx * 0.25, y + h, z - cz * 0.25], [x + cx * 0.25, y + h, z + cz * 0.25], [x + cx, y, z + cz], [Math.sin(b), 0.2, -Math.cos(b)]);
    }
  }
  G.count('tall-grass', t0);
}

/** a station's plate (owner's answer 2): a low hexagonal slab with a hatched rim and the ability's icon in raised
 *  strokes, its icon's up pointing away from `facing` (the way a player comes from); under the decoration limit */
export function buildPlate(G: GeoSink, at: V3, facing: [number, number], cue: CueId): number {
  const t0 = G.tris, R = PLATE.radius, T = PLATE.thick, g = PLATE.glyph, sw = PLATE.stroke / 2;
  const [x, y, z] = at, plate = G.part('plate', 'cue'), glyph = G.part('glyph', 'cue');
  const hex = Array.from({ length: 6 }, (_, i) => [x + R * Math.cos((i * Math.PI) / 3), z + R * Math.sin((i * Math.PI) / 3)] as [number, number]);
  G.face(plate, { n: UP, pts: hex.map(([px, pz]) => [px, y + T, pz] as V3) });
  for (let i = 0; i < 6; i++) {
    const [ax, az] = hex[i], [bx, bz] = hex[(i + 1) % 6], mx = (ax + bx) / 2 - x, mz = (az + bz) / 2 - z;
    G.quad(plate, [ax, y - 0.02, az], [bx, y - 0.02, bz], [bx, y + T, bz], [ax, y + T, az], norm([mx, 0, mz]));
    // the hatched rim: three raised ticks along each edge (a pattern, so the plate does not rely on colour)
    for (let k = 0; k < 3; k++) {
      const t = (k + 0.5) / 3, px = ax + (bx - ax) * t, pz = az + (bz - az) * t, ix = x + (px - x) * 0.86, iz = z + (pz - z) * 0.86;
      stroke(G, glyph, [px, pz], [ix, iz], y + T, g, sw * 0.8);
    }
  }
  // the icon: up away from the approach
  const fl = Math.hypot(facing[0], facing[1]) || 1, ux = -facing[0] / fl, uz = -facing[1] / fl, rx = -uz, rz = ux, S = R * 1.05;
  for (const line of GLYPHS[cue]) for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]];
    stroke(G, glyph, [x + (p[0] * rx + p[1] * ux) * S, z + (p[0] * rz + p[1] * uz) * S], [x + (q[0] * rx + q[1] * ux) * S, z + (q[0] * rz + q[1] * uz) * S], y + T, g, sw);
  }
  G.count('station-plate', t0);
  return y + T + g;
}

/** a raised stroke from a to b on a level face at height y: a box `h` tall and 2·hw wide */
function stroke(G: GeoSink, P: Part, a: [number, number], b: [number, number], y: number, h: number, hw: number) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  if (l < 1e-6) return;
  const ux = dx / l, uz = dz / l, sx = -uz * hw, sz = ux * hw, e = hw * 0.9;
  const ax = a[0] - ux * e, az = a[1] - uz * e, bx = b[0] + ux * e, bz = b[1] + uz * e;
  const c: V3[] = [[ax - sx, 0, az - sz], [bx - sx, 0, bz - sz], [bx + sx, 0, bz + sz], [ax + sx, 0, az + sz]];
  const at = (q: V3, yy: number): V3 => [q[0], yy, q[2]];
  G.face(P, { n: UP, pts: c.map((q) => at(q, y + h)) });
  for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; G.quad(P, at(p, y), at(q, y), at(q, y + h), at(p, y + h), norm([(p[0] + q[0]) / 2 - (ax + bx) / 2, 0, (p[2] + q[2]) / 2 - (az + bz) / 2])); }
}

/** the tolerance an archetype's visual keeps (its record's), for the lints */
export const toleranceOf = (archetype: string): number => archetypeOf(archetype).tolerance;
export type { MaterialRole };
