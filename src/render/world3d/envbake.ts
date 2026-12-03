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

/** Refine a flat surface so its vertices can carry the bakes: every triangle whose longest edge passes `maxEdge` splits
 *  into four on its edge midpoints, again until none does. A midpoint is computed from the edge's two ends alone, so
 *  triangles sharing an edge put the same vertex on it. The vertices are not welded (the mesh builder keys them by
 *  index and normal). Stops at `maxTris` triangles and reports it */
export function refine(P: ArrayLike<number>, I: ArrayLike<number>, maxEdge: number, maxTris = 400000): { positions: Float32Array; indices: Uint32Array; capped: boolean } {
  const pos: number[] = [], idx: number[] = [];
  let capped = false;
  const push = (a: number[], b: number[], c: number[]) => { const n = pos.length / 3; pos.push(...a, ...b, ...c); idx.push(n, n + 1, n + 2); };
  const mid = (a: number[], b: number[]): number[] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const edge = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const split = (a: number[], b: number[], c: number[]) => {
    if (idx.length / 3 >= maxTris) { capped = true; push(a, b, c); return; }
    if (Math.max(edge(a, b), edge(b, c), edge(c, a)) <= maxEdge) { push(a, b, c); return; }
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    split(a, ab, ca); split(ab, b, bc); split(ca, bc, c); split(ab, bc, ca);
  };
  for (let t = 0; t < I.length; t += 3) {
    const v = (k: number) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]];
    split(v(0), v(1), v(2));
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
