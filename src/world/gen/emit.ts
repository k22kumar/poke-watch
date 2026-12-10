// `emit` (docs/WORLDGEN3D.md Q1 stage 5, Q3, Q12.1, Q16, Q19.4, Q20; task G1a): pieces to the WorldModel, then the emit
// backstops, which fail the attempt with typed failures and are never repaired (Q6.5, Q13.5).
//
// One source (Q3): every piece writes its colliders, its walkable faces (navInput) and its drawn faces (render chunks)
// from the same numbers, so what is drawn is what collides.
//   boxes   a BoxCollider (centre and half extents in f64 metres from the lattice, yaw 0); its top as navInput when it
//           is walkable; its top, its four sides from `base` up and an overhead slab's underside as render faces
//   ramps   a trimesh wedge (the slope, its sides, its ends; Q3a: stairs collide as a slope); its slope as navInput and
//           render faces
//   liquids a liquid volume from the bed to the surface (D15: contact by the tile model's rule; the bed below is a real
//           floor, F25 for generated maps) and a liquid render face at its surface
// Render faces are wound outward (ROADMAP F104), split at the SURFACE_CHUNK grid and welded per chunk and role.
// Metres: a cell count c is c / (1 / lattice), the nearest f64 to the exact value (1.45 m is 29 / 20, not 29 × 0.05).
//
//   parts   (shape objects, SH2; docs/SHAPES.md 3.2, 3.6) one collider per part by form: an axis box, a turned box (a
//           BoxCollider with its yaw), a convex hull (HullCollider) or a closed exact mesh (TrimeshCollider, `closed`),
//           each naming its object; its up-facing faces within the walk slope as navInput when the object is walkable;
//           every face as a render face (tops, sides and an overhead part's underside by the object's roles). A part the
//           small-part rule dropped is drawn and never collides. The objects' records (pose, collider run, nav tiles)
// Backstops: the step band between touching walkable faces, ramps against the faces beside them, clear heights of
// covered spaces, the gap between any two body-stopping solids (no gap within the keep-away of a footprint), and the
// class C counts (Q20.1). Over parts (SH2): the step band at the rim of every walkable part region against the walkable
// surface beside it, and the point-wise clearance under every overhead part (a part whose lowest point is above its
// floor). The top ladder and the gap rungs are not applied to parts (D31 answers 2 and 3: any height outside fight
// areas; gaps by the judges, a report).
import type { Built, GenFailure, Piece, BoxPiece, RampPiece, TerrainPiece, PartPiece } from './build';
import { GenError } from './build';
import { WORLD_VERSION } from './version';
import { heightFault, riseFault, widthFault, type Envelope } from '../../rules/envelope';
import type { Rules } from '../../rules/defaults';
import type { MaterialRole } from '../../rules/materialroles';
import type { MaterialId } from '../../rules/surfaces';
import {
  SURFACE_CHUNK, type Breakable, type Collider, type Marker, type Portal, type Space, type SurfaceCells, type SurfaceChunk,
  type Volume, type WorldModel,
} from '../model';
import type { IRSpace } from '../ir';
import { contains, overlaps, subtract, type R4 } from './rects';
import { footprintOf, insidePoly, polysOverlap } from './poly';
import type { Skin, SkinKind } from '../presentation';
import type { WorldObject } from '../model';
import { dcos, dsin } from '../../core/detmath';
import { insideRuns } from '../shapes/mesh';
import { BOX_TRIS, ownTriangles, posePoint, partBounds } from '../shapes/parts';

/** what emit measured, for the report and class C */
export interface EmitCounts {
  colliders: number; boxes: number; trimeshes: number; trimeshTris: number;
  /** shape objects (SH2): their parts, the parts the small-part rule dropped, turned boxes, hulls (and their points),
   *  exact meshes */
  objects: number; parts: number; dropped: number; turned: number; hulls: number; hullPoints: number; meshes: number;
  navTris: number; renderTris: number; links: number; volumes: number; markers: number; bytes: number;
  /** plan size (m) and the vertical span from the lowest floor to the highest top (m) */
  planX: number; planZ: number; span: number;
}

/** the generator's report beside the model (Q2, Q12.10): never read by physics, navigation or the sim */
export interface GenReport {
  map: string;
  counts: EmitCounts;
  /** every collider's world kind, by index (the sim's physics bridge reads it: sim/meshworld.ts) */
  worldKinds: ('terrain' | 'wall' | 'deck')[];
  /** SH4 (docs/SHAPES.md 5.3, ROADMAP F203): each shape object's walkable triangles in navInput, as [first, count]
   *  (an object's parts are written one after another, so its triangles are one run). Navigation leaves a changed
   *  object's run out of its triangle soup and takes the object's new faces instead. Derived from navInput's order, which
   *  the fingerprint hashes: never hashed itself */
  objectNav: Record<string, [number, number]>;
}

/** the model, its report, and the skin list beside it (docs/tasks/G1b.md answer 3: presentation, never hashed) */
export interface Emitted { model: WorldModel; report: GenReport; skins: Skin[] }

type V3 = [number, number, number];

/** render faces, split by chunk cell and role (or liquid), welded per chunk */
class RenderSink {
  private readonly chunks = new Map<string, { cx: number; cz: number; role?: MaterialRole; liquid?: string; pos: number[]; idx: number[]; weld: Map<string, number> }>();
  tris = 0;
  /** the piece whose faces are being written (null: none recorded), and each piece's triangles per chunk key */
  owner: string | null = null;
  private readonly owned = new Map<string, Map<string, [number, number]>>();
  constructor(private readonly x0: number, private readonly z0: number) {}
  /** the chunk-grid lines strictly inside (a, b) along an axis whose grid starts at o */
  cuts(a: number, b: number, o: number): number[] {
    const out = [a];
    for (let k = Math.floor((a - o) / SURFACE_CHUNK) + 1; o + k * SURFACE_CHUNK < b; k++) if (o + k * SURFACE_CHUNK > a) out.push(o + k * SURFACE_CHUNK);
    out.push(b);
    return out;
  }
  private tri(role: MaterialRole | undefined, liquid: string | undefined, a: V3, b: V3, c: V3) {
    // a face of no area at the stored f32 corners is not drawn (a ramp side's quad whose end meets its base): it has no
    // normal, and a reader that divides by its length gets NaN (x64's -NaN panics Rapier's shape constructors)
    const f = Math.fround, ux = f(b[0]) - f(a[0]), uy = f(b[1]) - f(a[1]), uz = f(b[2]) - f(a[2]), vx = f(c[0]) - f(a[0]), vy = f(c[1]) - f(a[1]), vz = f(c[2]) - f(a[2]);
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz === 0) return;
    const cx = Math.floor(((a[0] + b[0] + c[0]) / 3 - this.x0) / SURFACE_CHUNK), cz = Math.floor(((a[2] + b[2] + c[2]) / 3 - this.z0) / SURFACE_CHUNK);
    const key = `${cx},${cz},${role ?? ''},${liquid ?? ''}`;
    let ch = this.chunks.get(key);
    if (!ch) { ch = { cx, cz, role, liquid, pos: [], idx: [], weld: new Map() }; this.chunks.set(key, ch); }
    if (this.owner !== null) {
      let o = this.owned.get(this.owner);
      if (!o) this.owned.set(this.owner, (o = new Map()));
      const r = o.get(key);
      if (r) r[1]++; else o.set(key, [ch.idx.length / 3, 1]);
    }
    for (const p of [a, b, c]) {
      const fx = Math.fround(p[0]), fy = Math.fround(p[1]), fz = Math.fround(p[2]), k = `${fx},${fy},${fz}`;
      let i = ch.weld.get(k);
      if (i === undefined) { i = ch.pos.length / 3; ch.pos.push(fx, fy, fz); ch.weld.set(k, i); }
      ch.idx.push(i);
    }
    this.tris++;
  }
  /** one triangle as given (wound outward by the caller) */
  face(role: MaterialRole, a: V3, b: V3, c: V3) { this.tri(role, undefined, a, b, c); }
  /** a planar quad p0..p3 (in order round its edge), wound so its normal points along `out` */
  quad(role: MaterialRole | undefined, liquid: string | undefined, p: [V3, V3, V3, V3], out: V3) {
    const [a, b, c, d] = p;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0) { this.tri(role, liquid, a, b, c); this.tri(role, liquid, a, c, d); }
    else { this.tri(role, liquid, a, c, b); this.tri(role, liquid, a, d, c); }
  }
  /** a horizontal rectangle at height y facing up (+1) or down (−1), split at the chunk grid */
  flat(role: MaterialRole | undefined, liquid: string | undefined, x0: number, z0: number, x1: number, z1: number, y: number, up: 1 | -1) {
    const xs = this.cuts(x0, x1, this.x0), zs = this.cuts(z0, z1, this.z0);
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
      const a = xs[i], b = xs[i + 1], c = zs[j], d = zs[j + 1];
      this.quad(role, liquid, [[a, y, c], [a, y, d], [b, y, d], [b, y, c]], [0, up, 0]);
    }
  }
  /** a vertical face along x (z = zc, facing ±z) or along z (x = xc, facing ±x) from s0 to s1, its bottom y0 and its
   *  top linear from t0 (at s0) to t1 (at s1), split at the chunk grid */
  wall(role: MaterialRole, alongX: boolean, c: number, s0: number, s1: number, y0: number, t0: number, t1: number, facing: 1 | -1) {
    const ss = this.cuts(s0, s1, alongX ? this.x0 : this.z0);
    const top = (s: number) => t0 + ((t1 - t0) * (s - s0)) / (s1 - s0);
    for (let i = 0; i + 1 < ss.length; i++) {
      const a = ss[i], b = ss[i + 1], ta = top(a), tb = top(b);
      if (!(ta > y0 || tb > y0)) continue;
      const P = (s: number, y: number): V3 => (alongX ? [s, y, c] : [c, y, s]);
      this.quad(role, undefined, [P(a, y0), P(b, y0), P(b, tb), P(a, ta)], alongX ? [0, 0, facing] : [facing, 0, 0]);
    }
  }
  /** a piece's triangles as [chunk index in chunkList's order, first triangle, count] (a piece's triangles in one chunk
   *  are contiguous: pieces are written one after another) */
  facesOf(owner: string): [number, number, number][] {
    const keys = [...this.chunks.keys()].sort(), o = this.owned.get(owner);
    if (!o) return [];
    return [...o.entries()].map(([k, [first, n]]) => [keys.indexOf(k), first, n] as [number, number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  chunkList(): SurfaceChunk[] {
    const keys = [...this.chunks.keys()].sort();
    return keys.map((k) => {
      const c = this.chunks.get(k)!;
      const out: SurfaceChunk = { cx: c.cx, cz: c.cz, material: c.liquid ? 'liquid' : 'terrain', positions: Float32Array.from(c.pos), indices: Uint32Array.from(c.idx) };
      if (c.liquid) out.liquid = c.liquid; else out.role = c.role;
      return out;
    });
  }
}

/** a terrain patch's height (m) at (x, z) inside it: the grid's triangles, the diagonal from (i, j) to (i + 1, j + 1) */
export function terrainHeight(p: TerrainPiece, m: (c: number) => number, x: number, z: number): number {
  const cm = m(p.cell), X0 = m(p.rect.x0), Z0 = m(p.rect.z0);
  let u = (x - X0) / cm, v = (z - Z0) / cm;
  const i = Math.min(p.nx - 1, Math.max(0, Math.floor(u))), j = Math.min(p.nz - 1, Math.max(0, Math.floor(v)));
  u -= i; v -= j;
  const H = (a: number, b: number) => m(p.heights[b * (p.nx + 1) + a]);
  const h00 = H(i, j), h10 = H(i + 1, j), h01 = H(i, j + 1), h11 = H(i + 1, j + 1);
  return v >= u ? h00 + (h11 - h01) * u + (h01 - h00) * v : h00 + (h10 - h00) * u + (h11 - h10) * v;
}

/** the corners of a ramp's slope: [x, z] by plan corner with its height (m) */
function rampTop(r: RampPiece, m: (c: number) => number): { x0: number; z0: number; x1: number; z1: number; h: (x: number, z: number) => number } {
  const x0 = m(r.rect.x0), z0 = m(r.rect.z0), x1 = m(r.rect.x1), z1 = m(r.rect.z1), lo = m(r.from), hi = m(r.to);
  const h = (x: number, z: number) => {
    const t = r.rise === 'n' ? (z1 - z) / (z1 - z0) : r.rise === 's' ? (z - z0) / (z1 - z0) : r.rise === 'e' ? (x - x0) / (x1 - x0) : (x1 - x) / (x1 - x0);
    return lo + (hi - lo) * t;
  };
  return { x0, z0, x1, z1, h };
}

/** a part's world geometry (metres, f64): its triangles wound outward, and its collider */
export interface PartGeometry { pos: number[]; tris: number[]; collider: Collider }

type PartBase = { material: string; role: MaterialRole; blocksShots: boolean; blocksSight: boolean; foliage: boolean; object: string };

/** A part piece's collider and world triangles (SHAPES 3.2, 3.3): an axis box when neither the pose nor the part turns
 *  it; a turned box keeps Rapier's cuboid (its yaw the pose's plus the part's) and its triangles come from that record's
 *  centre, half extents and yaw with detmath, as every reader computes them; a convex part is its exact hull; a mesh is
 *  closed. Metres are cells / (1 / lattice) as everywhere in emit */
export function partGeometry(p: PartPiece, PER: number, base: PartBase): PartGeometry {
  const q = p.part, m = (c: number) => c / PER;
  if (q.form === 'box') {
    const yaw = p.pose.yaw + (q.yaw ?? 0);
    let centre: V3, half: V3;
    if (yaw === 0) {
      // an axis box: centre and half extents from its corners, as a box piece's
      const x0 = m(p.pose.at[0] + q.min[0]), x1 = m(p.pose.at[0] + q.max[0]), z0 = m(p.pose.at[1] + q.min[2]), z1 = m(p.pose.at[1] + q.max[2]);
      const y0 = m(p.floor + q.min[1]), y1 = m(p.floor + q.max[1]);
      centre = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; half = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
    } else {
      const c = posePoint((q.min[0] + q.max[0]) / 2, 0, (q.min[2] + q.max[2]) / 2, p.pose, 1), y0 = m(p.floor + q.min[1]), y1 = m(p.floor + q.max[1]);
      centre = [m(c[0]), (y0 + y1) / 2, m(c[2])]; half = [m(q.max[0] - q.min[0]) / 2, (y1 - y0) / 2, m(q.max[2] - q.min[2]) / 2];
    }
    const pos = boxCornersOf(centre, half, yaw).flat();
    return { pos, tris: [...BOX_TRIS], collider: { shape: 'box', centre, half, yaw, ...base } };
  }
  const own = ownTriangles(q), pos: number[] = [];
  for (let i = 0; i < own.pos.length; i += 3) {
    const w = posePoint(own.pos[i], own.pos[i + 1], own.pos[i + 2], p.pose, 1);
    pos.push(m(w[0]), m(p.floor + w[1]), m(w[2]));
  }
  const positions = Float32Array.from(pos), indices = Uint32Array.from(own.tris);
  return { pos, tris: own.tris, collider: q.form === 'convex' ? { shape: 'hull', positions, indices, ...base } : { shape: 'trimesh', positions, indices, closed: true, ...base } };
}

/** a box's eight corners (metres) from its centre, half extents and yaw, with detmath; corner q: bit 0 x, bit 1 y, bit 2 z */
export function boxCornersOf(centre: readonly number[], half: readonly number[], yaw: number): V3[] {
  const c = yaw ? dcos(yaw) : 1, s = yaw ? dsin(yaw) : 0, out: V3[] = [];
  for (let q = 0; q < 8; q++) {
    const lx = q & 1 ? half[0] : -half[0], ly = q & 2 ? half[1] : -half[1], lz = q & 4 ? half[2] : -half[2];
    out.push(yaw ? [centre[0] + lx * c - lz * s, centre[1] + ly, centre[2] + lx * s + lz * c] : [centre[0] + lx, centre[1] + ly, centre[2] + lz]);
  }
  return out;
}

/** a part's world kind (GenReport.worldKinds): a deck when it stands above its floor, else a wall */
export function partKind(p: PartPiece): 'deck' | 'wall' { return partBounds(p.part)[0][1] > 0 ? 'deck' : 'wall'; }

/** a triangle's unit normal's y (0 for a degenerate one) */
export function upOf(P: readonly number[], a: number, b: number, c: number): number {
  const ux = P[3 * b] - P[3 * a], uy = P[3 * b + 1] - P[3 * a + 1], uz = P[3 * b + 2] - P[3 * a + 2];
  const vx = P[3 * c] - P[3 * a], vy = P[3 * c + 1] - P[3 * a + 1], vz = P[3 * c + 2] - P[3 * a + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  return l > 0 ? ny / l : 0;
}

export function emit(b: Built, E: Envelope, rules: Pick<Rules, 'gen' | 'nav'>): Emitted {
  const { map, pieces } = b, ir = map.ir, PER = Math.round(1 / E.lattice), m = (c: number) => c / PER;
  const fail: GenFailure[] = [];
  const bad = (gate: string, where: string, detail: string) => fail.push({ stage: 'emit', gate, where, detail });
  const bounds = { min: [m(ir.plan.x0), m(b.bottom), m(ir.plan.z0)] as V3, max: [m(ir.plan.x1), m(b.top) + 8, m(ir.plan.z1)] as V3 };
  const R = new RenderSink(bounds.min[0], bounds.min[2]);
  const colliders: Collider[] = [], kinds: GenReport['worldKinds'] = [];
  const navPos: number[] = [], navIdx: number[] = [];
  const volumes: Volume[] = [], markers: Marker[] = [];
  const breakId = new Map<string, number>(), breakables: Breakable[] = [];
  const mat = (role: MaterialRole): MaterialId => map.physical[role];
  const navQuad = (p: [V3, V3, V3, V3]) => {
    // up-facing, counter-clockwise from above: (x0, z0) → (x0, z1) → (x1, z1), as model.ts says
    const v = navPos.length / 3;
    for (const q of p) navPos.push(q[0], q[1], q[2]);
    navIdx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  };

  // what stands on a floor: every solid whose extent crosses a floor's top occupies it there, so that floor's top face is
  // neither walkable nor drawn under it (no navmesh inside a rock or under a ramp)
  const occupants: { id: string; r: R4; y0: number; y1: number }[] = [];
  for (const p of pieces) {
    // (an overhead slab is no occupant of the floor under it: its bottom is above that floor's top)
    if (p.k === 'box') occupants.push({ id: p.id, r: { x0: m(p.min[0]), z0: m(p.min[2]), x1: m(p.max[0]), z1: m(p.max[2]) }, y0: m(p.min[1]), y1: m(p.max[1]) });
    else if (p.k === 'ramp') occupants.push({ id: p.id, r: { x0: m(p.rect.x0), z0: m(p.rect.z0), x1: m(p.rect.x1), z1: m(p.rect.z1) }, y0: m(p.bottom), y1: m(Math.max(p.from, p.to)) });
  }
  // an axis-box part occupies the floor as a box does (turned boxes, hulls and meshes are kept off the navmesh by
  // navigation's inside rule instead: src/nav/build.ts)
  // SH4: an interactive object's parts are never occupants: they may move, so the floor under them stays whole and
  // navigation's inside rule keeps them off it, as for every other part form (src/nav/build.ts insideSolids)
  for (const p of pieces) {
    if (p.k !== 'part' || p.category === 'interactive' || !p.collide || p.part.form !== 'box' || p.pose.yaw !== 0 || p.part.yaw) continue;
    const q = p.part, A = p.pose.at;
    occupants.push({ id: p.id, r: { x0: m(A[0] + q.min[0]), z0: m(A[1] + q.min[2]), x1: m(A[0] + q.max[0]), z1: m(A[1] + q.max[2]) }, y0: m(p.floor + q.min[1]), y1: m(p.floor + q.max[1]) });
  }
  const topOf = (id: string, r: R4, y: number): R4[] => subtract(r, occupants.filter((o) => o.id !== id && o.y0 <= y && o.y1 > y + 1e-9 && overlaps(o.r, r)).map((o) => o.r));
  const cosWalk = dcos((E.slope.walk * Math.PI) / 180);
  /** each object's collider run, and the part geometry the backstops and the skins read */
  const runs = new Map<string, [number, number]>(), geometry = new Map<string, PartGeometry>();
  /** each object's walkable triangles in navInput (GenReport.objectNav) */
  const objectNav: Record<string, [number, number]> = {};

  for (const p of pieces) {
    R.owner = p.k === 'box' || p.k === 'ramp' || p.k === 'part' ? p.id : null;
    if (p.k === 'part') {
      const solid = p.kind === 'solid', sight = p.kind !== 'grate';
      const G = partGeometry(p, PER, { material: mat(p.side), role: p.side, blocksShots: solid, blocksSight: sight, foliage: false, object: p.object });
      geometry.set(p.id, G);
      let run = runs.get(p.object);
      if (!run) runs.set(p.object, (run = [colliders.length, 0]));
      if (p.collide) { colliders.push(G.collider); kinds.push(partKind(p)); run[1]++; }
      let nr = objectNav[p.object];
      if (!nr) objectNav[p.object] = nr = [navIdx.length / 3, 0];
      const navBefore = navIdx.length;
      const axis = G.collider.shape === 'box' && G.collider.yaw === 0;
      for (let t = 0; t < G.tris.length; t += 3) {
        const a = G.tris[t], bq = G.tris[t + 1], c = G.tris[t + 2], up = upOf(G.pos, a, bq, c);
        // an axis box's top is written as a box piece's below (less what stands on it)
        if (axis && up > 0.5) continue;
        const A: V3 = [G.pos[3 * a], G.pos[3 * a + 1], G.pos[3 * a + 2]], B3: V3 = [G.pos[3 * bq], G.pos[3 * bq + 1], G.pos[3 * bq + 2]], C3: V3 = [G.pos[3 * c], G.pos[3 * c + 1], G.pos[3 * c + 2]];
        if (p.walk && p.collide && up >= cosWalk) { const v = navPos.length / 3; navPos.push(...A, ...B3, ...C3); navIdx.push(v, v + 1, v + 2); }
        R.face(up >= cosWalk ? p.top : up < -0.7 ? p.under : p.side, A, B3, C3);
      }
      if (axis && G.collider.shape === 'box') {
        const C = G.collider, x0 = C.centre[0] - C.half[0], x1 = C.centre[0] + C.half[0], z0 = C.centre[2] - C.half[2], z1 = C.centre[2] + C.half[2], y1 = C.centre[1] + C.half[1];
        // SH4: an interactive object's top is whole (what stands on it may move; the inside rule marks what does not)
        for (const q of p.category === 'interactive' ? [{ x0, z0, x1, z1 }] : topOf(p.id, { x0, z0, x1, z1 }, y1)) {
          if (p.walk && p.collide) navQuad([[q.x0, y1, q.z0], [q.x0, y1, q.z1], [q.x1, y1, q.z1], [q.x1, y1, q.z0]]);
          R.flat(p.top, undefined, q.x0, q.z0, q.x1, q.z1, y1, 1);
        }
      }
      nr[1] += (navIdx.length - navBefore) / 3;
      continue;
    }
    if (p.k === 'box') {
      const x0 = m(p.min[0]), y0 = m(p.min[1]), z0 = m(p.min[2]), x1 = m(p.max[0]), y1 = m(p.max[1]), z1 = m(p.max[2]);
      const solid = p.kind === 'solid', sight = p.kind !== 'grate';
      const c: Collider = {
        shape: 'box', centre: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], half: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], yaw: 0,
        material: mat(p.role), role: p.role, blocksShots: solid, blocksSight: sight, foliage: false,
      };
      if (p.breakable) {
        const key = p.id.slice(0, p.id.lastIndexOf(':'));
        let id = breakId.get(key);
        if (id === undefined) { id = breakables.length; breakId.set(key, id); breakables.push({ id, archetype: p.breakable, position: [(x0 + x1) / 2, m(p.base), (z0 + z1) / 2] }); }
        c.destructible = id;
      }
      colliders.push(c); kinds.push(p.world);
      for (const q of topOf(p.id, { x0, z0, x1, z1 }, y1)) {
        if (p.walk) navQuad([[q.x0, y1, q.z0], [q.x0, y1, q.z1], [q.x1, y1, q.z1], [q.x1, y1, q.z0]]);
        R.flat(p.top, undefined, q.x0, q.z0, q.x1, q.z1, y1, 1);
      }
      const yb = m(p.base);
      if (p.under) R.flat(p.role, undefined, x0, z0, x1, z1, y0, -1);
      const bottom = p.under ? y0 : yb;
      if (y1 > bottom) {
        R.wall(p.role, true, z0, x0, x1, bottom, y1, y1, -1); R.wall(p.role, true, z1, x0, x1, bottom, y1, y1, 1);
        R.wall(p.role, false, x0, z0, z1, bottom, y1, y1, -1); R.wall(p.role, false, x1, z0, z1, bottom, y1, y1, 1);
      }
    } else if (p.k === 'ramp') {
      const T = rampTop(p, m), yb = m(p.bottom), base = m(p.base);
      const c00: V3 = [T.x0, T.h(T.x0, T.z0), T.z0], c01: V3 = [T.x0, T.h(T.x0, T.z1), T.z1], c11: V3 = [T.x1, T.h(T.x1, T.z1), T.z1], c10: V3 = [T.x1, T.h(T.x1, T.z0), T.z0];
      // the collider: a wedge over the bounds floor (top, four sides, bottom), wound outward
      const P: number[] = [], I: number[] = [];
      const vtx = (q: V3) => { P.push(q[0], q[1], q[2]); return P.length / 3 - 1; };
      const b00: V3 = [T.x0, yb, T.z0], b01: V3 = [T.x0, yb, T.z1], b11: V3 = [T.x1, yb, T.z1], b10: V3 = [T.x1, yb, T.z0];
      const face = (q: [V3, V3, V3, V3], out: V3) => {
        const [a, bq, cq, d] = q, ux = bq[0] - a[0], uy = bq[1] - a[1], uz = bq[2] - a[2], vx = cq[0] - a[0], vy = cq[1] - a[1], vz = cq[2] - a[2];
        const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], i = q.map(vtx);
        if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0) I.push(i[0], i[1], i[2], i[0], i[2], i[3]); else I.push(i[0], i[2], i[1], i[0], i[3], i[2]);
        void d;
      };
      face([c00, c01, c11, c10], [0, 1, 0]);
      face([b00, b10, c10, c00], [0, 0, -1]); face([b01, b11, c11, c01], [0, 0, 1]);
      face([b00, b01, c01, c00], [-1, 0, 0]); face([b10, b11, c11, c10], [1, 0, 0]);
      face([b00, b01, b11, b10], [0, -1, 0]);
      colliders.push({ shape: 'trimesh', positions: Float32Array.from(P), indices: Uint32Array.from(I), material: mat(p.role), role: p.role, blocksShots: true, blocksSight: true, foliage: false });
      kinds.push('terrain');
      navQuad([c00, c01, c11, c10]);
      R.quad(p.role, undefined, [c00, c01, c11, c10], [0, 1, 0]);
      R.wall(p.side, true, T.z0, T.x0, T.x1, base, c00[1], c10[1], -1); R.wall(p.side, true, T.z1, T.x0, T.x1, base, c01[1], c11[1], 1);
      R.wall(p.side, false, T.x0, T.z0, T.z1, base, c00[1], c01[1], -1); R.wall(p.side, false, T.x1, T.z0, T.z1, base, c10[1], c11[1], 1);
    } else if (p.k === 'terrain') {
      // one trimesh collider per chunk of at most rules.gen.chunk m, cut from the one grid so neighbouring chunks share
      // their edge vertices exactly (Q3b); skirts down to the bounds floor round the patch's edge; every grid triangle is
      // walkable navInput and a render face of the patch's surface role
      const cm = m(p.cell), X0 = m(p.rect.x0), Z0 = m(p.rect.z0), yb = m(p.bottom), per = Math.max(1, Math.round(rules.gen.chunk / cm));
      const V = (i: number, j: number): V3 => [X0 + i * cm, m(p.heights[j * (p.nx + 1) + i]), Z0 + j * cm];
      for (let cj = 0; cj < p.nz; cj += per) for (let ci = 0; ci < p.nx; ci += per) {
        const i1 = Math.min(p.nx, ci + per), j1 = Math.min(p.nz, cj + per), P: number[] = [], I: number[] = [];
        const vtx = (q: V3) => { P.push(q[0], q[1], q[2]); return P.length / 3 - 1; };
        const tri = (a: V3, b: V3, d: V3, out: V3) => {
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
          const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
          if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0) I.push(vtx(a), vtx(b), vtx(d)); else I.push(vtx(a), vtx(d), vtx(b));
        };
        for (let j = cj; j < j1; j++) for (let i = ci; i < i1; i++) {
          const a = V(i, j), b = V(i + 1, j), c0 = V(i, j + 1), d = V(i + 1, j + 1);
          tri(a, c0, d, [0, 1, 0]); tri(a, d, b, [0, 1, 0]);
          navQuad([a, c0, d, b]);
          R.quad(p.surface, undefined, [a, c0, d, b], [0, 1, 0]);
        }
        // skirts on the patch's own edge
        const skirt = (q0: V3, q1: V3, out: V3) => {
          const b0: V3 = [q0[0], yb, q0[2]], b1: V3 = [q1[0], yb, q1[2]];
          tri(b0, b1, q1, out); tri(b0, q1, q0, out);
          R.quad(p.side, undefined, [b0, b1, q1, q0], out);
        };
        if (cj === 0) for (let i = ci; i < i1; i++) skirt(V(i, 0), V(i + 1, 0), [0, 0, -1]);
        if (j1 === p.nz) for (let i = ci; i < i1; i++) skirt(V(i, p.nz), V(i + 1, p.nz), [0, 0, 1]);
        if (ci === 0) for (let j = cj; j < j1; j++) skirt(V(0, j), V(0, j + 1), [-1, 0, 0]);
        if (i1 === p.nx) for (let j = cj; j < j1; j++) skirt(V(p.nx, j), V(p.nx, j + 1), [1, 0, 0]);
        colliders.push({ shape: 'trimesh', positions: Float32Array.from(P), indices: Uint32Array.from(I), material: mat(p.surface), role: p.surface, blocksShots: true, blocksSight: true, foliage: false });
        kinds.push('terrain');
      }
    } else if (p.k === 'liquid') {
      const x0 = m(p.rect.x0), z0 = m(p.rect.z0), x1 = m(p.rect.x1), z1 = m(p.rect.z1), bed = m(p.bed), lev = m(p.level);
      volumes.push({ kind: 'liquid', box: { min: [x0, bed, z0], max: [x1, lev, z1] }, level: lev, element: p.element, liquid: p.liquid, bed });
      R.flat(undefined, p.liquid, x0, z0, x1, z1, lev, 1);
    } else if (p.k === 'volume') {
      const v: Volume = { kind: p.kind, box: { min: [m(p.rect.x0), m(p.y0), m(p.rect.z0)], max: [m(p.rect.x1), m(p.y1), m(p.rect.z1)] } };
      if (p.element !== undefined) v.element = p.element;
      if (p.schedule !== undefined) v.schedule = p.schedule;
      if (p.team !== undefined) v.team = p.team;
      volumes.push(v);
    } else {
      const mk: Marker = { kind: p.kind, position: [m(p.at[0]), m(p.at[1]), m(p.at[2])] };
      if (p.name !== undefined) mk.name = p.name;
      if (p.value !== undefined) mk.value = p.value;
      markers.push(mk);
    }
  }

  R.owner = null;
  const skins = skinsOf(b, m, R, geometry);

  // the space IR's projection (Q2), sorted by id (Q2b)
  const spaceRec = (s: IRSpace): Space => {
    // a formed space's polygon (SH3), else its rectangle's corners in their old order
    return {
      id: s.id, role: s.role, tags: [...s.tags].sort(), footprint: footprintOf(s).map(([x, z]) => [m(x), m(z)] as [number, number]),
      floor: m(s.floor), ceiling: s.ceiling === null ? null : m(s.ceiling), medium: s.medium,
    };
  };
  const byId = <T extends { id: string }>(a: T, c: T) => (a.id < c.id ? -1 : a.id > c.id ? 1 : 0);
  const spaces = ir.spaces.map(spaceRec).sort(byId);
  const sp = new Map(ir.spaces.map((s) => [s.id, s]));
  const portals: Portal[] = ir.portals.map((q) => {
    const a = sp.get(q.a)!, r = a.rect, t = a.enclosure?.thick ?? 0, h = E.heights[q.height];
    const along = q.edge === 'n' || q.edge === 's';
    const c = q.edge === 'n' ? r.z0 - t / 2 : q.edge === 's' ? r.z1 + t / 2 : q.edge === 'w' ? r.x0 - t / 2 : r.x1 + t / 2;
    return { id: q.id, a: q.a, b: q.b, centre: along ? [m(q.at), m(a.floor) + h / 2, m(c)] : [m(c), m(a.floor) + h / 2, m(q.at)], width: E.widths[q.width], height: h } as Portal;
  }).sort(byId);

  // surface cells (Q21.5): per space, the 1 m cells whose centre lies in its rectangle; a formed space has none (SH3: its
  // floor is shape objects' surfaces, which carry no cells yet) and cuts none from the space it lies in
  const cells: SurfaceCells[] = [...ir.spaces].filter((s) => !s.formed).sort(byId).map((s) => {
    const kids = ir.spaces.filter((c) => c !== s && !c.formed && contains(s.rect, c.rect) && !contains(c.rect, s.rect)).map((c) => c.rect);
    const inKid = (x: number, z: number) => kids.some((c) => x > m(c.x0) && x < m(c.x1) && z > m(c.z0) && z < m(c.z1));
    const r = s.rect, i0 = Math.ceil(m(r.x0) - 0.5), i1 = Math.floor(m(r.x1) - 0.5 - 1e-9), j0 = Math.ceil(m(r.z0) - 0.5), j1 = Math.floor(m(r.z1) - 0.5 - 1e-9);
    const ii: number[] = [], jj: number[] = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!inKid(i + 0.5, j + 0.5)) { ii.push(i); jj.push(j); }
    const n = ii.length, I = Int32Array.from(ii), J = Int32Array.from(jj), F = new Float32Array(n).fill(m(s.floor)), M = new Uint8Array(n);
    const T = s.terrain ? (pieces.find((q) => q.k === 'terrain' && q.id === `terrain:${s.terrain}`) as TerrainPiece | undefined) : undefined;
    if (T) for (let k = 0; k < n; k++) F[k] = terrainHeight(T, m, I[k] + 0.5, J[k] + 0.5);
    return { space: s.id, i: I, j: J, floor: F, material: M, materials: [mat(s.surface)] };
  });

  const navInput = { positions: Float32Array.from(navPos), indices: Uint32Array.from(navIdx), links: [], areas: new Uint8Array(navIdx.length / 3), routes: { nodes: [], edges: [] } };
  const model: WorldModel = {
    meta: { source: `authored:${map.id}`, id: map.id, name: map.name, seed: 0, version: WORLD_VERSION, requestedSeed: 0 },
    bounds: { min: bounds.min, max: bounds.max }, colliders, volumes, navInput, surfaces: R.chunkList(), markers,
    spaces, portals, features: [], breakables, cells,
  };

  // the shape objects (SHAPES 5.1), sorted by id: each one's pose, its collider run and the nav tiles it touches
  if (b.objects.length) model.objects = b.objects.map((o): WorldObject => {
    const run = runs.get(o.id) ?? [colliders.length, 0];
    return { id: o.id, category: o.category, pose: { x: m(o.pose.at[0]), z: m(o.pose.at[1]), y: m(o.floor), yaw: o.pose.yaw }, colliders: [run[0], run[1]], navTiles: navTilesOf(colliders.slice(run[0], run[0] + run[1]), bounds, rules.nav), state: 0 };
  }).sort(byId);

  backstops(b, E, m, bad, geometry, cosWalk);
  const counts = countsOf(model, R.tris, m(b.top) - m(Math.min(...ir.spaces.map((s) => s.floor))), b);
  const Bg = rules.gen.budgets;
  const over = (what: string, n: number, cap: number) => { if (n > cap) fail.push({ stage: 'emit', gate: 'budget', where: map.id, detail: `${what} ${n} over ${cap}` }); };
  over('colliders', counts.colliders, Bg.colliders); over('trimesh triangles', counts.trimeshTris, Bg.trimeshTris);
  over('off-mesh links', counts.links, Bg.links); over('render triangles', counts.renderTris, Bg.renderTris);
  over('plan x (m)', counts.planX, Bg.plan); over('plan z (m)', counts.planZ, Bg.plan); over('vertical span (m)', counts.span, Bg.span);
  over('bytes', counts.bytes, Bg.bytes);
  if (fail.length) throw new GenError(fail);
  return { model, report: { map: map.id, counts, worldKinds: kinds, objectNav }, skins };
}

/** a shape object's part as a skin (SH2): its bounds, and its solid (world metres) the part builder draws; `faces` its
 *  chunk triangles (none for a part placed at run time, SH4) */
export function partSkin(p: PartPiece, G: PartGeometry, faces: [number, number, number][]): Skin {
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < G.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], G.pos[i + k]); hi[k] = Math.max(hi[k], G.pos[i + k]); }
  return {
    id: p.id, kind: 'part', space: p.space, piece: p.object, part: p.index, min: lo, max: hi, base: lo[1], under: partBounds(p.part)[0][1] > 0,
    top: p.top, side: p.side, faces, solid: { pos: G.pos.slice(), tris: G.tris.slice() },
  };
}

/** The skin list (src/world/presentation.ts): one record per box and ramp piece, its space, archetype and turn read
 *  from the stable ids `build` writes ('floor:<space>:<i>', 'roof:<space>', 'wall:<space>:<edge>:<n>', 'block:<id>',
 *  'cheek:<link>:<i>', 'piece:<piece>:<i>', 'ramp:<link>', 'stairs:<link>'), with the chunk triangles it wrote */
function skinsOf(b: Built, m: (c: number) => number, R: RenderSink, geometry: Map<string, PartGeometry>): Skin[] {
  const ir = b.map.ir, out: Skin[] = [];
  const blocks = new Map(ir.blocks.map((q) => [q.id, q])), links = new Map(ir.links.map((q) => [q.id, q])), placed = new Map(ir.pieces.map((q) => [q.id, q]));
  for (const p of b.pieces) {
    if (p.k === 'part') {
      // a shape object's part (SH2): its bounds, and its solid (world metres) the part builder draws
      out.push(partSkin(p, geometry.get(p.id)!, R.facesOf(p.id)));
      continue;
    }
    if (p.k !== 'box' && p.k !== 'ramp') continue;
    const parts = p.id.split(':'), head = parts[0];
    if (p.k === 'ramp') {
      const l = links.get(parts.slice(1).join(':'))!, top = Math.max(p.from, p.to);
      out.push({
        id: p.id, kind: p.stairs ? 'stairs' : 'ramp', space: l.a, min: [m(p.rect.x0), m(p.bottom), m(p.rect.z0)], max: [m(p.rect.x1), m(top), m(p.rect.z1)],
        base: m(p.base), under: false, top: p.role, side: p.side, ramp: { rise: p.rise, from: m(p.from), to: m(p.to) }, faces: R.facesOf(p.id),
      });
      continue;
    }
    const kind: SkinKind = head === 'piece' ? 'archetype' : (head as SkinKind);
    const s: Skin = {
      id: p.id, kind, space: '', min: [m(p.min[0]), m(p.min[1]), m(p.min[2])], max: [m(p.max[0]), m(p.max[1]), m(p.max[2])],
      base: m(p.base), under: p.under, top: p.top, side: p.role, faces: R.facesOf(p.id),
    };
    if (head === 'floor' || head === 'roof' || head === 'wall') s.space = parts[1];
    else if (head === 'block') s.space = blocks.get(parts.slice(1).join(':'))!.space;
    else if (head === 'cheek') s.space = links.get(parts[1])!.a;
    else if (head === 'piece') {
      const q = placed.get(parts.slice(1, -1).join(':'))!;
      Object.assign(s, { space: q.space, archetype: q.archetype, piece: q.id, part: Number(parts[parts.length - 1]), turn: q.turn });
    }
    out.push(s);
  }
  return out;
}

/** the nav tiles (tx, tz) a run of colliders touches, with the tile border: src/nav/build.ts NavTiles.tilesTouching's
 *  rule on I3's tiling (rules.nav: tileSize × cs metres from the bounds' corner; the border the widest group's radius
 *  plus 3 cells), sorted by tile index */
export function navTilesOf(cols: readonly Collider[], bounds: { min: V3; max: V3 }, nav: Rules['nav']): [number, number][] {
  const tcs = nav.tileSize * nav.cs, pad = (Math.max(...Object.values(nav.groups).map((g) => g.radius)) + 3) * nav.cs;
  const tw = Math.max(1, Math.ceil((bounds.max[0] - bounds.min[0]) / tcs - 1e-9)), th = Math.max(1, Math.ceil((bounds.max[2] - bounds.min[2]) / tcs - 1e-9));
  const seen = new Set<number>();
  for (const c of cols) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const pts: readonly number[] = c.shape === 'box' ? boxCornersOf(c.centre, c.half, c.yaw).flat() : Array.from(c.positions);
    for (let i = 0; i < pts.length; i += 3) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); }
    const i0 = Math.max(0, Math.floor((x0 - pad - bounds.min[0]) / tcs)), i1 = Math.min(tw - 1, Math.floor((x1 + pad - bounds.min[0]) / tcs));
    const j0 = Math.max(0, Math.floor((z0 - pad - bounds.min[2]) / tcs)), j1 = Math.min(th - 1, Math.floor((z1 + pad - bounds.min[2]) / tcs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) seen.add(j * tw + i);
  }
  return [...seen].sort((a, b) => a - b).map((k) => [k % tw, Math.floor(k / tw)]);
}

function countsOf(M: WorldModel, renderTris: number, span: number, b: Built): EmitCounts {
  let boxes = 0, trimeshes = 0, trimeshTris = 0, bytes = 0, turned = 0, hulls = 0, hullPoints = 0, meshes = 0;
  for (const c of M.colliders) {
    if (c.shape === 'box') { boxes++; if (c.yaw !== 0) turned++; continue; }
    bytes += c.positions.byteLength + c.indices.byteLength;
    if (c.shape === 'hull') { hulls++; hullPoints += c.positions.length / 3; continue; }
    trimeshes++; trimeshTris += c.indices.length / 3;
    if (c.closed) meshes++;
  }
  for (const s of M.surfaces) bytes += s.positions.byteLength + s.indices.byteLength;
  bytes += M.navInput.positions.byteLength + M.navInput.indices.byteLength + M.navInput.areas.byteLength + 64 * (M.colliders.length + M.volumes.length + M.markers.length);
  const parts = b.objects.reduce((n, o) => n + o.parts.length, 0), dropped = b.objects.reduce((n, o) => n + o.dropped.length, 0);
  return {
    colliders: M.colliders.length, boxes, trimeshes, trimeshTris, objects: b.objects.length, parts, dropped, turned, hulls, hullPoints, meshes,
    navTris: M.navInput.indices.length / 3, renderTris,
    links: M.navInput.links.length, volumes: M.volumes.length, markers: M.markers.length, bytes,
    planX: M.bounds.max[0] - M.bounds.min[0], planZ: M.bounds.max[2] - M.bounds.min[2], span,
  };
}

/** a walkable face for the band check: a plan rectangle and its height there (metres; linear along a ramp) */
interface WalkFace { id: string; x0: number; z0: number; x1: number; z1: number; h: (x: number, z: number) => number; ramp: boolean }
/** a body-stopping solid for the gap check: plan rectangle and its vertical extent */
interface Solid { id: string; x0: number; z0: number; x1: number; z1: number; base: number; top: number; space?: string }

/** a walkable region of a part (its up-facing faces within the walk slope) and its rim: the edges no other walkable
 *  face of the same part shares */
interface PartWalk { id: string; pos: number[]; tris: number[]; rim: [number, number, number][]; x0: number; z0: number; x1: number; z1: number }

/** how far beyond a walkable part region's rim the band looks for the surface a body would step to (m) */
const RIM_OUT = 0.05;

/** the height (m) of a triangle soup's faces over plan point (x, z) nearest `near`, or NaN where none covers it */
function soupHeight(pos: readonly number[], tris: readonly number[], x: number, z: number, near: number): number {
  let best = NaN;
  for (let t = 0; t < tris.length; t += 3) {
    const a = 3 * tris[t], b = 3 * tris[t + 1], c = 3 * tris[t + 2];
    const ax = pos[a], az = pos[a + 2], bx = pos[b], bz = pos[b + 2], cx = pos[c], cz = pos[c + 2];
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (d === 0) continue;
    const w0 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, w1 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w2 = 1 - w0 - w1;
    if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
    const h = w0 * pos[a + 1] + w1 * pos[b + 1] + w2 * pos[c + 1];
    if (best !== best || Math.abs(h - near) < Math.abs(best - near)) best = h;
  }
  return best;
}

function backstops(b: Built, E: Envelope, m: (c: number) => number, bad: (gate: string, where: string, detail: string) => void, geometry: Map<string, PartGeometry>, cosWalk: number) {
  const walk: WalkFace[] = [], solids: Solid[] = [], overhead: Solid[] = [], solidBottom = new Map<string, number>();
  for (const p of b.pieces as Piece[]) {
    if (p.k === 'box') {
      const q = p as BoxPiece, y = m(q.max[1]);
      if (q.walk) walk.push({ id: q.id, x0: m(q.min[0]), z0: m(q.min[2]), x1: m(q.max[0]), z1: m(q.max[2]), h: () => y, ramp: false });
      solidBottom.set(q.id, m(q.min[1]));
      if (q.under) overhead.push({ id: q.id, x0: m(q.min[0]), z0: m(q.min[2]), x1: m(q.max[0]), z1: m(q.max[2]), base: m(q.min[1]), top: y });
      if (!q.under) solids.push({ id: q.id, x0: m(q.min[0]), z0: m(q.min[2]), x1: m(q.max[0]), z1: m(q.max[2]), base: m(q.floorOf ? q.floorOf.stand : q.base), top: y, space: q.floorOf?.space });
    } else if (p.k === 'ramp') {
      const T = rampTop(p, m);
      walk.push({ id: p.id, x0: T.x0, z0: T.z0, x1: T.x1, z1: T.z1, h: T.h, ramp: true });
    } else if (p.k === 'terrain') {
      const q = p;
      walk.push({ id: p.id, x0: m(p.rect.x0), z0: m(p.rect.z0), x1: m(p.rect.x1), z1: m(p.rect.z1), h: (x, z) => terrainHeight(q, m, x, z), ramp: true });
    }
  }
  const E9 = 1e-9, walkIds = new Set(walk.map((w) => w.id));
  // the step band (Q6.2) between every two walkable faces that touch or overlap in plan: sampled along their contact
  for (let i = 0; i < walk.length; i++) for (let j = i + 1; j < walk.length; j++) {
    const A = walk[i], B = walk[j];
    const ix0 = Math.max(A.x0, B.x0), ix1 = Math.min(A.x1, B.x1), iz0 = Math.max(A.z0, B.z0), iz1 = Math.min(A.z1, B.z1);
    if (ix0 > ix1 + E9 || iz0 > iz1 + E9) continue;
    if (ix1 - ix0 < E9 && iz1 - iz0 < E9) continue; // a corner touch
    // the contact: an edge segment (touching) or the inner face's outline (one inside the other)
    const pts: [number, number][] = [];
    const seg = (ax: number, az: number, bx: number, bz: number) => { for (let k = 0; k <= 16; k++) pts.push([ax + ((bx - ax) * k) / 16, az + ((bz - az) * k) / 16]); };
    if (ix1 - ix0 < E9) seg(ix0, iz0, ix0, iz1);
    else if (iz1 - iz0 < E9) seg(ix0, iz0, ix1, iz0);
    else { seg(ix0, iz0, ix1, iz0); seg(ix1, iz0, ix1, iz1); seg(ix1, iz1, ix0, iz1); seg(ix0, iz1, ix0, iz0); }
    for (const [x, z] of pts) {
      // a contact a solid stands on (a ramp's cheek, a wall) is no contact: nothing walks across it
      const hi = Math.max(A.h(x, z), B.h(x, z));
      if (solids.some((s) => !walkIds.has(s.id) && s.top >= hi && x >= s.x0 - E9 && x <= s.x1 + E9 && z >= s.z0 - E9 && z <= s.z1 + E9)) continue;
      const f = riseFault(E, A.h(x, z) - B.h(x, z));
      if (f) { bad('band', `${A.id} | ${B.id}`, `${f} at (${x.toFixed(2)}, ${z.toFixed(2)})`); break; }
    }
  }
  // clear heights of covered spaces (Q7, Q6.4), and point-wise (Q5a): over every walkable face, the clearance to the
  // first overhead solid above it is a clean rung, never within the keep-away of a body's height (a step under a deck
  // that would wedge a body: ROADMAP F74's corner cannot be built)
  for (const s of b.map.ir.spaces) {
    if (s.ceiling === null || s.medium !== 'air') continue;
    const f = heightFault(E, m(s.ceiling - s.floor));
    if (f) bad('clearance', s.id, f);
  }
  for (const w of walk) for (const o of overhead) {
    const x0 = Math.max(w.x0, o.x0), x1 = Math.min(w.x1, o.x1), z0 = Math.max(w.z0, o.z0), z1 = Math.min(w.z1, o.z1);
    if (!(x1 - x0 > E9 && z1 - z0 > E9)) continue;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const x = x0 + ((x1 - x0) * i) / 4, z = z0 + ((z1 - z0) * j) / 4, h = w.h(x, z), clear = o.base - h;
      if (!(clear > 0)) continue;
      // a solid filling the gap there (a wall under the roof) leaves no room to stand in
      if ([...solids, ...overhead].some((s) => s.id !== o.id && !walkIds.has(s.id) && x >= s.x0 - E9 && x <= s.x1 + E9 && z >= s.z0 - E9 && z <= s.z1 + E9 && (solidBottom.get(s.id) ?? s.base) <= h + E9 && s.top >= o.base - E9)) continue;
      const f = heightFault(E, clear);
      if (f) { bad('clearance', `${w.id} under ${o.id}`, `${f} at (${x.toFixed(2)}, ${z.toFixed(2)})`); i = j = 5; }
    }
  }
  // ---- over parts (SH2) ----
  const parts = b.objects.flatMap((o) => o.parts.filter((p) => p.collide));
  if (parts.length) partBackstops(parts, walk, solids, geometry, cosWalk, E, bad);
  // stacked formed spaces (SH3; docs/SHAPES.md 6.2; WORLDGEN3D Q5.3 as read by G0b C2)
  stackSolid(b, parts, solids, overhead, geometry, E, m, bad);

  // gaps (Q6.4, Q17.3): two solids that both rise a wall's height over the floor between them leave a gap clear of every
  // footprint threshold (a clean rung or sealed)
  for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
    // the floor between them: the higher of the floors they stand on (a space's floor box stands on the bounds floor)
    const A = solids[i], B = solids[j], floor = Math.max(A.base, B.base);
    // two pieces of one space's floor are apart only where a nested space has its own floor between them
    if (A.space !== undefined && A.space === B.space) continue;
    if (A.top - floor < E.step.wall - E9 || B.top - floor < E.step.wall - E9) continue;
    const gx = Math.max(A.x0 - B.x1, B.x0 - A.x1), gz = Math.max(A.z0 - B.z1, B.z0 - A.z1);
    if (gx <= E9 && gz <= E9) continue; // touching or overlapping: sealed
    const g = gx > E9 && gz > E9 ? Math.sqrt(gx * gx + gz * gz) : Math.max(gx, gz);
    if (g > E.widths.any + E.keepAway) continue;
    const f = widthFault(E, g);
    if (f) bad('gap', `${A.id} | ${B.id}`, f);
  }
}

/** The solid between two stacked formed spaces (SH3; docs/SHAPES.md 6.2): for every two formed spaces whose footprints
 *  overlap, on a STACK_STEP grid over the overlap, the solid run that holds the upper floor (just under it) is at least
 *  the slab thickness (rules.gen.slab, Q5.3's 0.6 m: the "minimum solid", measured point by point through the parts and
 *  boxes) and lies over the lower space's floor. Exported for the SH3 report (`stackReport`) */
export function stackSolid(b: Built, parts: readonly PartPiece[], solids: readonly Solid[], overhead: readonly Solid[], geometry: Map<string, PartGeometry>, E: Envelope, m: (c: number) => number, bad: (gate: string, where: string, detail: string) => void): { pair: string; min: number; samples: number }[] {
  const out: { pair: string; min: number; samples: number }[] = [];
  const F = b.map.ir.spaces.filter((s) => s.formed), PER = Math.round(1 / E.lattice);
  for (const a of F) for (const c of F) {
    if (a.id >= c.id || !polysOverlap(footprintOf(a), footprintOf(c))) continue;
    const lo = a.floor <= c.floor ? a : c, hi = lo === a ? c : a, A = footprintOf(lo), B = footprintOf(hi);
    const x0 = m(Math.max(lo.rect.x0, hi.rect.x0)), x1 = m(Math.min(lo.rect.x1, hi.rect.x1)), z0 = m(Math.max(lo.rect.z0, hi.rect.z0)), z1 = m(Math.min(lo.rect.z1, hi.rect.z1));
    const yf = m(hi.floor), ylo = m(lo.floor), nx = Math.max(1, Math.ceil((x1 - x0) / STACK_STEP)), nz = Math.max(1, Math.ceil((z1 - z0) / STACK_STEP));
    let min = Infinity, n = 0, faulted = false;
    for (let i = 0; i <= nx && !faulted; i++) for (let j = 0; j <= nz && !faulted; j++) {
      const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz;
      if (!insidePoly(A, x * PER, z * PER) || !insidePoly(B, x * PER, z * PER)) continue;
      // every solid's run over (x, z), merged
      const runs: [number, number][] = [];
      for (const q of parts) { if (!q.collide) continue; const G = geometry.get(q.id); if (G) runs.push(...insideRuns(G.pos, G.tris, x, z)); }
      for (const q of [...solids, ...overhead]) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) runs.push([q.base, q.top]);
      runs.sort((p, q) => p[0] - q[0]);
      const merged: [number, number][] = [];
      for (const r of runs) { const t = merged[merged.length - 1]; if (t && r[0] <= t[1] + 1e-6) t[1] = Math.max(t[1], r[1]); else merged.push([r[0], r[1]]); }
      const run = merged.find(([p, q]) => p < yf - 0.01 && q > yf - 0.01);
      n++;
      if (!run) { bad('stack', `${lo.id} | ${hi.id}`, `no solid under '${hi.id}'s floor at (${x.toFixed(2)}, ${z.toFixed(2)})`); faulted = true; continue; }
      if (!(run[0] > ylo + 1e-6)) { bad('stack', `${lo.id} | ${hi.id}`, `the solid under '${hi.id}' reaches '${lo.id}'s floor at (${x.toFixed(2)}, ${z.toFixed(2)})`); faulted = true; continue; }
      const t = run[1] - run[0];
      min = Math.min(min, t);
      if (t < E.slab - 1e-6) { bad('stack', `${lo.id} | ${hi.id}`, `${t.toFixed(3)} m of solid between them at (${x.toFixed(2)}, ${z.toFixed(2)}), under the ${E.slab} m minimum`); faulted = true; }
    }
    if (!n) bad('stack', `${lo.id} | ${hi.id}`, 'their footprints overlap but no sample point lies inside both');
    out.push({ pair: `${lo.id} | ${hi.id}`, min, samples: n });
  }
  return out;
}

/** the stack measure's grid (m): the point-wise clearance's */
const STACK_STEP = 0.25;

/** The backstops over parts (SH2; module header): the step band at every walkable part region's rim, and the point-wise
 *  clearance under every overhead part */
function partBackstops(parts: PartPiece[], walk: WalkFace[], solids: Solid[], geometry: Map<string, PartGeometry>, cosWalk: number, E: Envelope, bad: (gate: string, where: string, detail: string) => void) {
  const E9 = 1e-9;
  // each collide part's solid (its inside runs answer "is this point buried") and its walkable region
  const solid = parts.map((p) => ({ id: p.id, G: geometry.get(p.id)! }));
  const buried = (x: number, y: number, z: number, skip: string) =>
    solid.some((q) => q.id !== skip && insideRuns(q.G.pos, q.G.tris, x, z).some(([lo, hi]) => y > lo + 1e-6 && y < hi - 1e-6))
    || solids.some((q) => x > q.x0 + E9 && x < q.x1 - E9 && z > q.z0 + E9 && z < q.z1 - E9 && y < q.top - 1e-6 && y > q.base - 1e-6 && !walk.some((w) => w.id === q.id));
  const regions: PartWalk[] = [];
  for (const p of parts) {
    if (!p.walk) continue;
    const G = geometry.get(p.id)!, tris: number[] = [];
    for (let t = 0; t < G.tris.length; t += 3) if (upOf(G.pos, G.tris[t], G.tris[t + 1], G.tris[t + 2]) >= cosWalk) tris.push(G.tris[t], G.tris[t + 1], G.tris[t + 2]);
    if (!tris.length) continue;
    const key = (v: number) => `${G.pos[3 * v]},${G.pos[3 * v + 1]},${G.pos[3 * v + 2]}`, count = new Map<string, number>();
    const edges: [number, number, number][] = [];
    for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) {
      const u = tris[t + k], v = tris[t + ((k + 1) % 3)], e = [key(u), key(v)].sort().join('|');
      count.set(e, (count.get(e) ?? 0) + 1); edges.push([u, v, t]);
    }
    const rim = edges.filter(([u, v]) => count.get([key(u), key(v)].sort().join('|')) === 1);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const t of tris) { x0 = Math.min(x0, G.pos[3 * t]); x1 = Math.max(x1, G.pos[3 * t]); z0 = Math.min(z0, G.pos[3 * t + 2]); z1 = Math.max(z1, G.pos[3 * t + 2]); }
    regions.push({ id: p.id, pos: G.pos, tris, rim, x0, z0, x1, z1 });
  }
  /** the walkable heights over (x, z) other than region `skip`'s: rectangles, ramps, terrain and the other regions */
  const surfacesAt = (x: number, z: number, near: number, skip: string): number[] => {
    const out: number[] = [];
    for (const w of walk) if (x >= w.x0 - E9 && x <= w.x1 + E9 && z >= w.z0 - E9 && z <= w.z1 + E9) out.push(w.h(x, z));
    for (const r of regions) if (r.id !== skip && x >= r.x0 - E9 && x <= r.x1 + E9 && z >= r.z0 - E9 && z <= r.z1 + E9) { const h = soupHeight(r.pos, r.tris, x, z, near); if (h === h) out.push(h); }
    return out;
  };
  // the step band (Q6.2) at each region's rim: the rim's height against the walkable surface a body would step to beyond
  // it (RIM_OUT m out in plan; of the surfaces there no solid buries, the nearest in height), sampled every 0.1 m along
  // each rim edge. A rim under another solid is no contact, and neither is a steep side: beyond the rim of a rock's top
  // the floor lies inside the rock. A slope's open side sweeps every rise up to its height, so a slope between two levels
  // needs walls beside it (as a ramp's cheeks)
  for (const r of regions) {
    let faulted = false;
    for (const [u, v, t0] of r.rim) {
      if (faulted) break;
      const ax = r.pos[3 * u], ay = r.pos[3 * u + 1], az = r.pos[3 * u + 2], bx = r.pos[3 * v], by = r.pos[3 * v + 1], bz = r.pos[3 * v + 2];
      const L = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az));
      if (!(L > E9)) continue;
      // the outward plan normal: away from the owning triangle's centroid
      const w = r.tris[t0 + 0] === u || r.tris[t0 + 0] === v ? (r.tris[t0 + 1] === u || r.tris[t0 + 1] === v ? r.tris[t0 + 2] : r.tris[t0 + 1]) : r.tris[t0 + 0];
      let ox = (bz - az) / L, oz = -(bx - ax) / L;
      if (ox * (r.pos[3 * w] - ax) + oz * (r.pos[3 * w + 2] - az) > 0) { ox = -ox; oz = -oz; }
      const n = Math.max(1, Math.ceil(L / 0.1));
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, h = ay + (by - ay) * t;
        if (buried(x, h + 0.01, z, r.id)) continue;
        const qx = x + ox * RIM_OUT, qz = z + oz * RIM_OUT;
        const others = surfacesAt(qx, qz, h, r.id).filter((o) => !buried(qx, o + 0.01, qz, ''));
        if (!others.length) continue;
        const o = others.reduce((p, q) => (Math.abs(q - h) < Math.abs(p - h) ? q : p));
        const f = riseFault(E, h - o);
        if (f) { bad('band', `${r.id} rim`, `${f} at (${x.toFixed(2)}, ${z.toFixed(2)})`); faulted = true; break; }
      }
    }
  }
  // the point-wise clearance (Q5a, Q7) under every overhead part, a part whose lowest point is above its floor: over every
  // walkable surface under it, the gap to its underside is a clean rung (never within the keep-away of a body's height),
  // sampled on a 0.25 m grid; a surface buried in a solid, or a gap a solid fills, is no room to stand in
  for (const p of parts) {
    if (!(partBounds(p.part)[0][1] > 0)) continue;
    const G = geometry.get(p.id)!;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < G.pos.length; i += 3) { x0 = Math.min(x0, G.pos[i]); x1 = Math.max(x1, G.pos[i]); z0 = Math.min(z0, G.pos[i + 2]); z1 = Math.max(z1, G.pos[i + 2]); }
    const nx = Math.max(1, Math.ceil((x1 - x0) / 0.25)), nz = Math.max(1, Math.ceil((z1 - z0) / 0.25));
    let faulted = false;
    for (let i = 0; i <= nx && !faulted; i++) for (let j = 0; j <= nz && !faulted; j++) {
      const x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz, runs = insideRuns(G.pos, G.tris, x, z);
      if (!runs.length) continue;
      const under = runs[0][0];
      for (const h of surfacesAt(x, z, under, '')) {
        const clear = under - h;
        if (!(clear > E9) || buried(x, h + 0.01, z, p.id) || buried(x, (h + under) / 2, z, p.id)) continue;
        const f = heightFault(E, clear);
        if (f) { bad('clearance', `under ${p.id}`, `${f} at (${x.toFixed(2)}, ${z.toFixed(2)})`); faulted = true; break; }
      }
    }
  }
}
