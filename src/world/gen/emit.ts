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
// Backstops: the step band between touching walkable faces, ramps against the faces beside them, clear heights of
// covered spaces, the gap between any two body-stopping solids (no gap within the keep-away of a footprint), and the
// class C counts (Q20.1).
import type { Built, GenFailure, Piece, BoxPiece, RampPiece, TerrainPiece, ConvexPiece, TBoxPiece } from './build';
import { dcos, dsin } from '../../core/detmath';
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
import type { Skin, SkinKind } from '../presentation';

/** what emit measured, for the report and class C */
export interface EmitCounts {
  colliders: number; boxes: number; trimeshes: number; trimeshTris: number;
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
  /** SPIKE G0b: one triangle as given (wound outward by the caller) */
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

export function emit(b: Built, E: Envelope, rules: Pick<Rules, 'gen'>): Emitted {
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
  const topOf = (id: string, r: R4, y: number): R4[] => subtract(r, occupants.filter((o) => o.id !== id && o.y0 <= y && o.y1 > y + 1e-9 && overlaps(o.r, r)).map((o) => o.r));

  for (const p of pieces) {
    R.owner = p.k === 'box' || p.k === 'ramp' ? p.id : null;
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
    } else if (p.k === 'convex') {
      emitConvex(p, m, E, colliders, kinds, navPos, navIdx, R, mat);
    } else if (p.k === 'tbox') {
      emitTBox(p, E, colliders, kinds, navPos, navIdx, R, mat);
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
  const skins = skinsOf(b, m, R);

  // the space IR's projection (Q2), sorted by id (Q2b)
  const spaceRec = (s: IRSpace): Space => {
    const r = s.rect;
    return {
      id: s.id, role: s.role, tags: [...s.tags].sort(), footprint: [[m(r.x0), m(r.z0)], [m(r.x0), m(r.z1)], [m(r.x1), m(r.z1)], [m(r.x1), m(r.z0)]],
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

  // surface cells (Q21.5): per space, the 1 m cells whose centre lies in its rectangle
  const cells: SurfaceCells[] = [...ir.spaces].sort(byId).map((s) => {
    const kids = ir.spaces.filter((c) => c !== s && contains(s.rect, c.rect) && !contains(c.rect, s.rect)).map((c) => c.rect);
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

  backstops(b, E, m, bad);
  const counts = countsOf(model, R.tris, m(b.top) - m(Math.min(...ir.spaces.map((s) => s.floor))));
  const Bg = rules.gen.budgets;
  const over = (what: string, n: number, cap: number) => { if (n > cap) fail.push({ stage: 'emit', gate: 'budget', where: map.id, detail: `${what} ${n} over ${cap}` }); };
  over('colliders', counts.colliders, Bg.colliders); over('trimesh triangles', counts.trimeshTris, Bg.trimeshTris);
  over('off-mesh links', counts.links, Bg.links); over('render triangles', counts.renderTris, Bg.renderTris);
  over('plan x (m)', counts.planX, Bg.plan); over('plan z (m)', counts.planZ, Bg.plan); over('vertical span (m)', counts.span, Bg.span);
  over('bytes', counts.bytes, Bg.bytes);
  if (fail.length) throw new GenError(fail);
  return { model, report: { map: map.id, counts, worldKinds: kinds }, skins };
}

/** SPIKE G0b: a convex part: one collider (a Rapier hull, or a closed trimesh), its up-facing faces within the walk slope
 *  as navInput when it is walkable, every face as a render face (up-facing ones in its top role) */
function emitConvex(p: ConvexPiece, m: (c: number) => number, E: Envelope, colliders: Collider[], kinds: GenReport['worldKinds'], navPos: number[], navIdx: number[], R: RenderSink, mat: (r: MaterialRole) => MaterialId) {
  const P: number[] = [];
  for (const q of p.pts) P.push(m(q[0]), m(q[1]), m(q[2]));
  const solid = p.kind === 'solid', sight = p.kind !== 'grate';
  const base = { material: mat(p.role), role: p.role, blocksShots: solid, blocksSight: sight, foliage: false };
  colliders.push(p.as === 'mesh' ? { shape: 'trimesh', positions: Float32Array.from(P), indices: Uint32Array.from(p.tris), closed: true, ...base } : { shape: 'hull', positions: Float32Array.from(P), indices: Uint32Array.from(p.tris), ...base });
  kinds.push('wall');
  const cosWalk = Math.cos((E.slope.walk * Math.PI) / 180);
  for (let t = 0; t < p.tris.length; t += 3) {
    const a = p.pts[p.tris[t]], b = p.pts[p.tris[t + 1]], c = p.pts[p.tris[t + 2]];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    const A: V3 = [m(a[0]), m(a[1]), m(a[2])], B: V3 = [m(b[0]), m(b[1]), m(b[2])], C: V3 = [m(c[0]), m(c[1]), m(c[2])];
    const up = ny / len;
    if (p.walk && up >= cosWalk) {
      // navInput faces wind counter-clockwise from above (up-facing): the outward winding already is
      const v = navPos.length / 3;
      navPos.push(...A, ...B, ...C); navIdx.push(v, v + 1, v + 2);
    }
    R.face(up > 0.7 ? p.top : p.role, A, B, C);
  }
}

/** SPIKE SH0: a turned box's eight corners (metres, detmath), corner q: bit 0 x, bit 1 y, bit 2 z */
export function tboxCorners(centre: readonly number[], half: readonly number[], yaw: number): V3[] {
  const cs = dcos(yaw), sn = dsin(yaw), out: V3[] = [];
  for (let q = 0; q < 8; q++) {
    const lx = q & 1 ? half[0] : -half[0], ly = q & 2 ? half[1] : -half[1], lz = q & 4 ? half[2] : -half[2];
    out.push([centre[0] + lx * cs - lz * sn, centre[1] + ly, centre[2] + lx * sn + lz * cs]);
  }
  return out;
}
/** SPIKE SH0: a turned box's twelve triangles, wound outward (indices into tboxCorners) */
export const TBOX_TRIS = [0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3];

/** SPIKE SH0: a turned box: one BoxCollider with its yaw (Rapier's cuboid), its top as navInput when walkable, its faces
 *  drawn. The corners come from detmath, so every engine draws and rasterises the same box */
function emitTBox(p: TBoxPiece, E: Envelope, colliders: Collider[], kinds: GenReport['worldKinds'], navPos: number[], navIdx: number[], R: RenderSink, mat: (r: MaterialRole) => MaterialId) {
  const solid = p.kind === 'solid', sight = p.kind !== 'grate';
  colliders.push({ shape: 'box', centre: [...p.centre], half: [...p.half], yaw: p.yaw, material: mat(p.role), role: p.role, blocksShots: solid, blocksSight: sight, foliage: false });
  kinds.push('wall');
  const C = tboxCorners(p.centre, p.half, p.yaw);
  for (let t = 0; t < TBOX_TRIS.length; t += 3) {
    const A = C[TBOX_TRIS[t]];
    let B = C[TBOX_TRIS[t + 1]], Cc = C[TBOX_TRIS[t + 2]];
    { // wind outward: the normal points away from the centre
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = Cc[0] - A[0], vy = Cc[1] - A[1], vz = Cc[2] - A[2];
      const n0 = uy * vz - uz * vy, n1 = uz * vx - ux * vz, n2 = ux * vy - uy * vx;
      if (n0 * (A[0] - p.centre[0]) + n1 * (A[1] - p.centre[1]) + n2 * (A[2] - p.centre[2]) < 0) { const T = B; B = Cc; Cc = T; }
    }
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = Cc[0] - A[0], vy = Cc[1] - A[1], vz = Cc[2] - A[2];
    const ny = uz * vx - ux * vz, len = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx), up = ny / len;
    if (p.walk && up > 0.99) { const v = navPos.length / 3; navPos.push(...A, ...B, ...Cc); navIdx.push(v, v + 1, v + 2); }
    R.face(up > 0.7 ? p.top : p.role, A, B, Cc);
  }
  void E;
}

/** The skin list (src/world/presentation.ts): one record per box and ramp piece, its space, archetype and turn read
 *  from the stable ids `build` writes ('floor:<space>:<i>', 'roof:<space>', 'wall:<space>:<edge>:<n>', 'block:<id>',
 *  'cheek:<link>:<i>', 'piece:<piece>:<i>', 'ramp:<link>', 'stairs:<link>'), with the chunk triangles it wrote */
function skinsOf(b: Built, m: (c: number) => number, R: RenderSink): Skin[] {
  const ir = b.map.ir, out: Skin[] = [];
  const blocks = new Map(ir.blocks.map((q) => [q.id, q])), links = new Map(ir.links.map((q) => [q.id, q])), placed = new Map(ir.pieces.map((q) => [q.id, q]));
  for (const p of b.pieces) {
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

function countsOf(M: WorldModel, renderTris: number, span: number): EmitCounts {
  let boxes = 0, trimeshes = 0, trimeshTris = 0, bytes = 0;
  for (const c of M.colliders) if (c.shape === 'box') boxes++; else { trimeshes++; trimeshTris += c.indices.length / 3; bytes += c.positions.byteLength + c.indices.byteLength; }
  for (const s of M.surfaces) bytes += s.positions.byteLength + s.indices.byteLength;
  bytes += M.navInput.positions.byteLength + M.navInput.indices.byteLength + M.navInput.areas.byteLength + 64 * (M.colliders.length + M.volumes.length + M.markers.length);
  return {
    colliders: M.colliders.length, boxes, trimeshes, trimeshTris, navTris: M.navInput.indices.length / 3, renderTris,
    links: M.navInput.links.length, volumes: M.volumes.length, markers: M.markers.length, bytes,
    planX: M.bounds.max[0] - M.bounds.min[0], planZ: M.bounds.max[2] - M.bounds.min[2], span,
  };
}

/** a walkable face for the band check: a plan rectangle and its height there (metres; linear along a ramp) */
interface WalkFace { id: string; x0: number; z0: number; x1: number; z1: number; h: (x: number, z: number) => number; ramp: boolean }
/** a body-stopping solid for the gap check: plan rectangle and its vertical extent */
interface Solid { id: string; x0: number; z0: number; x1: number; z1: number; base: number; top: number; space?: string }

function backstops(b: Built, E: Envelope, m: (c: number) => number, bad: (gate: string, where: string, detail: string) => void) {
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
