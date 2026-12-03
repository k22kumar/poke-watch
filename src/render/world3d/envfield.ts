// The environment base's ground field (task EA2b-R; docs/RENDER3D.md "Environment art (EA2b-R)"): one map-wide grid,
// baked at load from the model, that the ground's material samples per pixel. Round 1 carried its blend in the ground's
// vertices (0.75 m apart, interpolated), so no edge could be sharper than the grid and the paths read as gradients (the
// owner, 2026-12-03, D33). The field holds distances, not colours: the shader turns them into sharp, ragged material
// edges with noise at the pixel, so one bake serves any look.
//
// Channels, per texel (metres unless said):
//   path   the signed distance to the nearest path's edge: negative inside the path (the centre line minus half the width)
//   water  the plan distance to the nearest liquid's footprint, for ground near the liquid's level (0 inside it)
//   foot   the plan distance to the foot of the nearest wall on the same level: the bottom edge of a steep face that rises
//          at least `FOOT_RISE` over the ground beside it (terrace walls, rocks, any steep side), on the face's low side
//   ao     broad contact occlusion of the ground (0 crease .. 1 open), from the top field (envbake.ts contactAO)
//   height the lowest surface over the texel (the ground a wall stands on, even in a cell the wall straddles: moss on a
//          wall's base reads it)
// Pure (no three), deterministic, a function of the model and the terms: Node and the browser agree.
import type { EnvTerms, PathLine } from '../../rules/envart';
import type { TopField } from './topfield';
import { contactAO, distToPath, type Pool } from './envbake';

/** a face counts as a wall when it rises this much over the ground at its foot (m) */
export const FOOT_RISE = 0.4;
/** the distances are kept to this (m): past it nothing in the material reads them */
export const FIELD_REACH = 8;

export interface EnvField {
  x0: number; z0: number; cell: number; nx: number; nz: number;
  /** nx × nz × 4: path, water, foot, ao (row-major, z rows) */
  data: Float32Array;
  /** nx × nz: the top field's height (−1000 where nothing is drawn) */
  height: Float32Array;
  /** the walls' feet found (plan segments) */
  feet: number;
  ms: number;
}

/** a wall's foot: a plan segment, the side its low ground lies on (unit), the ground's height there */
interface Foot { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; y: number }

/** The feet of the steep faces among the chunks' triangles: a triangle whose normal is within ~17° of horizontal and
 *  that rises `FOOT_RISE` over the ground on one side. The low side is read off the top field (the side whose ground is
 *  at the face's bottom), so the faces' winding does not matter (F104). Its plan segment is its bottom edge's */
export function wallFeet(f: TopField, chunks: readonly { positions: ArrayLike<number>; indices: ArrayLike<number> }[]): Foot[] {
  const feet: Foot[] = [], seen = new Set<string>();
  for (const c of chunks) {
    const P = c.positions, I = c.indices;
    for (let t = 0; t < I.length; t += 3) {
      const v = [0, 1, 2].map((k) => [P[I[t + k] * 3], P[I[t + k] * 3 + 1], P[I[t + k] * 3 + 2]]);
      const ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-9) continue;
      nx /= nl; ny /= nl; nz /= nl;
      if (Math.abs(ny) > 0.3) continue;
      const ylo = Math.min(v[0][1], v[1][1], v[2][1]), yhi = Math.max(v[0][1], v[1][1], v[2][1]);
      if (yhi - ylo < FOOT_RISE * 0.5) continue;
      // the bottom edge: the vertices within 2 cm of the lowest
      const low = v.filter((p) => p[1] - ylo < 0.02);
      if (low.length < 2) continue;
      const hl = Math.hypot(nx, nz), sx = nx / hl, sz = nz / hl;
      const mx = (low[0][0] + low[1][0]) / 2, mz = (low[0][2] + low[1][2]) / 2;
      // the low side: the face reaches down to the ground there (a cliff's skirt may go below it) and rises over it
      let side = 0, gy = 0;
      for (const s of [1, -1]) {
        const g = f.lowAt(mx + sx * s * 0.3, mz + sz * s * 0.3);
        if (Number.isFinite(g) && ylo <= g + 0.05 && yhi - g >= FOOT_RISE) { side = s; gy = g; break; }
      }
      if (!side) continue;
      const key = [low[0][0], low[0][2], low[1][0], low[1][2]].map((q) => Math.round(q * 100)).sort().join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      feet.push({ ax: low[0][0], az: low[0][2], bx: low[1][0], bz: low[1][2], nx: sx * side, nz: sz * side, y: gy });
    }
  }
  return feet;
}

const segDist = (px: number, pz: number, s: Foot) => {
  const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - s.ax) * dx + (pz - s.az) * dz) / l2)) : 0;
  return Math.hypot(px - (s.ax + dx * t), pz - (s.az + dz * t));
};

/** Bake the field over the top field's plan at `T.field` m a texel. `chunks`: the terrain the walls' feet are read from */
export function bakeField(f: TopField, chunks: readonly { positions: ArrayLike<number>; indices: ArrayLike<number> }[], T: EnvTerms, paths: readonly PathLine[], pools: readonly Pool[]): EnvField {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const cell = T.field, x0 = f.x0, z0 = f.z0;
  const nx = Math.max(1, Math.ceil((f.nx * f.cell) / cell)), nz = Math.max(1, Math.ceil((f.nz * f.cell) / cell));
  const data = new Float32Array(nx * nz * 4), height = new Float32Array(nx * nz);
  const R = FIELD_REACH;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, k = j * nx + i, top = f.at(x, z), y = Number.isFinite(top) ? top : 0;
    const lo = f.lowAt(x, z);
    height[k] = Number.isFinite(lo) ? lo : -1000;
    let p = R;
    for (const pl of paths) p = Math.min(p, distToPath(pl, x, z) - pl.width / 2);
    let w = R;
    for (const q of pools) {
      if (y > q.top + 1.2) continue;
      const dx = Math.max(q.x0 - x, 0, x - q.x1), dz = Math.max(q.z0 - z, 0, z - q.z1);
      w = Math.min(w, Math.hypot(dx, dz));
    }
    data[k * 4] = Math.max(-R, Math.min(R, p));
    data[k * 4 + 1] = w;
    data[k * 4 + 2] = R;
    data[k * 4 + 3] = Number.isFinite(top) ? contactAO(f, x, y, z, 0, 1, 0, T.aoReach) : 1;
  }
  // the walls' feet: each segment writes the texels within reach on its low side, on its own level
  const feet = wallFeet(f, chunks);
  for (const s of feet) {
    const i0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - R - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((Math.max(s.ax, s.bx) + R - x0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(s.az, s.bz) - R - z0) / cell)), j1 = Math.min(nz - 1, Math.ceil((Math.max(s.az, s.bz) + R - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * nx + i, x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
      if ((x - s.ax) * s.nx + (z - s.az) * s.nz < -cell * 0.5) continue;
      if (Math.abs(height[k] - s.y) > 0.3) continue;
      const d = segDist(x, z, s);
      if (d < data[k * 4 + 2]) data[k * 4 + 2] = d;
    }
  }
  return { x0, z0, cell, nx, nz, data, height, feet: feet.length, ms: (typeof performance !== 'undefined' ? performance.now() : 0) - t0 };
}
