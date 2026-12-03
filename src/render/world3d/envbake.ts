// The material base's per-vertex bakes (task EA2b; docs/RENDER3D.md "Environment art (EA2b)"): contact occlusion and the
// ground's blend weights. Both read the top field and the model's liquid volumes, never the sim, run at load beside the
// sky-visibility bake, and are pure (no three), so Node and the browser agree and `tests/envbake.test.ts` pins them.
// A deterministic value noise (a hash, no Math.random, no clock) breaks the blend's edges.
import type { EnvTerms, PathLine } from '../../rules/envart';
import type { TopField } from './topfield';

/** a hash to 0..1 of two integers */
function hash2(i: number, j: number): number {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** smooth value noise at (x, z) in 0..1 with the given wave length (m) */
export function valueNoise(x: number, z: number, wave: number, salt = 0): number {
  const u = x / wave, v = z / wave, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const s = (t: number) => t * t * (3 - 2 * t), a = s(fu), b = s(fv);
  const h = (di: number, dj: number) => hash2(i + di + salt * 131, j + dj + salt * 977);
  return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b;
}

const AZ = 8;
const DIRS = Array.from({ length: AZ }, (_, k) => [Math.cos((k / AZ) * Math.PI * 2), Math.sin((k / AZ) * Math.PI * 2)]);
const RADII = [0.2, 0.45, 0.8, 1.25, 1.6];
const LIFT = 0.26;

/** Contact occlusion at a surface point, 0 (a crease) to 1 (nothing near): per azimuth and radius, whether the top field
 *  rises over the point, closer samples counting more. Reaches `reach` m. Where the sky bake reads a horizon to 15 m for
 *  the ambient's blend, this is the near contact a path's edge and a wall's foot show */
export function contactAO(f: TopField, x: number, y: number, z: number, nx: number, ny: number, nz: number, reach: number): number {
  const px = x + nx * LIFT, py = y + ny * LIFT, pz = z + nz * LIFT, k = reach / RADII[RADII.length - 1];
  const hl = Math.hypot(nx, nz);
  let occ = 0, wsum = 0;
  for (const [dx, dz] of DIRS) {
    // the half of the surroundings behind a steep face does not touch it
    const facing = hl > 1e-3 ? (dx * nx + dz * nz) / hl : 0;
    const wd = Math.max(0, 0.5 + 0.5 * facing * Math.min(1, hl * 1.5));
    if (wd <= 0) continue;
    for (const r0 of RADII) {
      const r = r0 * k, h = f.at(px + dx * r, pz + dz * r) - py;
      const w = (1 - r / (reach * 1.15)) * wd;
      wsum += w;
      if (h > 0.05) occ += w * Math.min(1, h / (r * 1.1 + 0.2));
    }
  }
  return wsum > 0 ? Math.max(0, Math.min(1, 1 - occ / wsum)) : 1;
}

/** the distance (m) from a point to a polyline */
export function distToPath(p: PathLine, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < p.points.length; i++) {
    const [ax, az] = p.points[i], [bx, bz] = p.points[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Refine a surface so its vertices can carry the bakes: every triangle is cut along the world's grid lines x = k·cell and
 *  z = k·cell, each piece fan-triangulated, its height read off the triangle's own plane, so the surface does not
 *  change. Cutting by a global grid (not by the triangle's own size) makes the count follow the area, whatever slivers
 *  the triangulation has, and two triangles sharing an edge cut it at the same points, so the result has no T-junction.
 *  Vertices are welded within the chunk (1 mm). A triangle with no extent in plan (a vertical face) is kept as it is.
 *  Stops at `maxTris` triangles and reports it (the remaining triangles are kept whole) */
export function refine(P: ArrayLike<number>, I: ArrayLike<number>, cell: number, maxTris = 400000): { positions: Float32Array; indices: Uint32Array; capped: boolean } {
  const pos: number[] = [], idx: number[] = [], weld = new Map<string, number>();
  let capped = false;
  const vert = (x: number, y: number, z: number) => {
    const k = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
    let v = weld.get(k);
    if (v === undefined) { v = pos.length / 3; weld.set(k, v); pos.push(x, y, z); }
    return v;
  };
  type V = [number, number, number];
  /** clip a convex polygon (plan x, z, with y carried) to one half-plane: keep where sign * (coordinate - at) >= 0 */
  const clip = (poly: V[], axis: 0 | 2, at: number, sign: 1 | -1): V[] => {
    const out: V[] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length], dp = sign * (p[axis] - at), dq = sign * (q[axis] - at);
      if (dp >= 0) out.push(p);
      if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
    }
    return out;
  };
  for (let t = 0; t < I.length; t += 3) {
    const tri: V[] = [0, 1, 2].map((k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]] as V);
    const x0 = Math.min(tri[0][0], tri[1][0], tri[2][0]), x1 = Math.max(tri[0][0], tri[1][0], tri[2][0]);
    const z0 = Math.min(tri[0][2], tri[1][2], tri[2][2]), z1 = Math.max(tri[0][2], tri[1][2], tri[2][2]);
    const i0 = Math.floor(x0 / cell), i1 = Math.ceil(x1 / cell), j0 = Math.floor(z0 / cell), j1 = Math.ceil(z1 / cell);
    const planArea = Math.abs((tri[1][0] - tri[0][0]) * (tri[2][2] - tri[0][2]) - (tri[2][0] - tri[0][0]) * (tri[1][2] - tri[0][2]));
    const cells = (i1 - i0) * (j1 - j0);
    if (planArea < 1e-9 || cells <= 1 || idx.length / 3 + cells * 2 > maxTris) {
      if (cells > 1 && planArea >= 1e-9) capped = true;
      idx.push(vert(...tri[0]), vert(...tri[1]), vert(...tri[2]));
      continue;
    }
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      let poly: V[] = tri;
      poly = clip(poly, 0, i * cell, 1); if (poly.length < 3) continue;
      poly = clip(poly, 0, (i + 1) * cell, -1); if (poly.length < 3) continue;
      poly = clip(poly, 2, j * cell, 1); if (poly.length < 3) continue;
      poly = clip(poly, 2, (j + 1) * cell, -1); if (poly.length < 3) continue;
      const ids = poly.map((q) => vert(q[0], q[1], q[2]));
      for (let k = 1; k + 1 < ids.length; k++) if (ids[0] !== ids[k] && ids[k] !== ids[k + 1] && ids[0] !== ids[k + 1]) idx.push(ids[0], ids[k], ids[k + 1]);
    }
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx), capped };
}

/** a liquid's footprint and surface height (m), what the bank weight reads */
export interface Pool { x0: number; z0: number; x1: number; z1: number; top: number }

/** the ground blend at a vertex: [grass, dirt, moss, bank], summing to 1. Dirt along the map's paths, bank soil round
 *  the pools' edges (near the water's level), moss where a wall stands within reach; every edge broken by noise */
export function groundBlend(f: TopField, T: EnvTerms, paths: readonly PathLine[], pools: readonly Pool[], x: number, y: number, z: number, out: Float32Array | number[], o = 0): void {
  const e = Math.max(0.05, T.blendEdge), n = valueNoise(x, z, e * 2.2, 3) - 0.5, n2 = valueNoise(x, z, e * 5, 7) - 0.5, jitter = (n + n2 * 0.6) * e;
  let dirt = 0;
  for (const p of paths) dirt = Math.max(dirt, 1 - smooth(-e * 0.5, e * 0.5, distToPath(p, x, z) - p.width / 2 + jitter));
  let bank = 0;
  for (const p of pools) {
    if (y > p.top + 1.2) continue;
    const dx = Math.max(p.x0 - x, 0, x - p.x1), dz = Math.max(p.z0 - z, 0, z - p.z1);
    bank = Math.max(bank, 1 - smooth(0, T.bankReach, Math.hypot(dx, dz) + jitter * 1.4));
  }
  // moss at the foot of a wall: the share of the surrounding directions where a top stands well over the point
  let moss = 0;
  if (T.mossReach > 0) {
    let hit = 0;
    for (const [dx, dz] of DIRS) for (const r of [0.4, T.mossReach * 0.6, T.mossReach]) if (f.at(x + dx * r, z + dz * r) - y > 0.5) { hit += 1 - r / (T.mossReach * 1.3); break; }
    moss = Math.min(1, (hit / AZ) * 3 + Math.max(0, jitter * 0.4)) * Math.min(1, hit * 2) * 0.85;
  }
  bank = Math.min(1, bank); dirt = Math.min(1, dirt * (1 - bank * 0.5));
  moss *= 1 - Math.max(dirt, bank);
  const grass = Math.max(0, 1 - dirt - bank - moss), sum = grass + dirt + moss + bank || 1;
  out[o] = grass / sum; out[o + 1] = dirt / sum; out[o + 2] = moss / sum; out[o + 3] = bank / sum;
}

/** EA2b-R: a tiling value-noise tile for the material base's per-pixel breaks (the shader samples it once where the hash
 *  noise cost four sines: the round's frame budget). `size` texels square, `cells` lattice cells across, four independent
 *  channels (RGBA, 0..255), smoothstep-interpolated, wrapping at the tile's edge so it repeats without a seam.
 *  Deterministic (the same hash as `valueNoise`) */
export function noiseTile(size = 256, cells = 16): Uint8Array {
  const out = new Uint8Array(size * size * 4), per = size / cells;
  const s = (t: number) => t * t * (3 - 2 * t);
  for (let ch = 0; ch < 4; ch++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / per, v = y / per, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j);
    const h = (di: number, dj: number) => hash2(((i + di) % cells) + ch * 1013, ((j + dj) % cells) + ch * 7919);
    const n = (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b;
    out[(y * size + x) * 4 + ch] = Math.round(n * 255);
  }
  return out;
}
