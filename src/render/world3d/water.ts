// The look of water's load-time half (task EA2e; docs/RENDER3D.md "Environment art (EA2e)"): pure, no three, so Node tests
// run it. It reads a WorldModel's liquid volumes and its drawn surfaces, never the sim, and returns what the scene draws:
//   bodies   one per liquid volume: its liquid, its level and its outline (today a box's rectangle; the water step's
//            natural volumes give any simple polygon: nothing here assumes four sides; D43)
//   falls    found where a body's edge spills over a drop into a lower body within reach: the lip, the face the water
//            leaves from, where it lands (D43: falling water is a drawn effect until the water step makes it physical)
//   fields   one per body, on a grid of `cell` m: the distance to the nearest shore (land standing out of the water: a
//            bank, a rock, an island), the depth to the bed, and the flow (m/s) toward the lips and away from landings
//   geometry the fall sheets, the splash's solid puffs and the mist's cards, with the attributes their materials animate
// Deterministic: the same model and look give the same bytes (no clock, no Math.random).
import type { WorldModel } from '../../world/model';
import type { WaterLook } from '../../rules/envwater';
import { TopField } from './topfield';

export type Pt = [number, number];

export interface WaterBody {
  index: number;
  /** the liquids-registry id ('water', 'lava', …): the look draws only water */
  liquid: string;
  /** the surface's height (m) */
  level: number;
  /** the outline in plan (x, z), either winding */
  poly: Pt[];
  min: Pt; max: Pt;
}

/** one fall: from body `from` over the run of its edge between `a` and `b` (plan points on the edge) into body `to`.
 *  `n` is the outward unit normal; the water crosses the rim to `face` m out, leaves it, and lands `land` m out */
export interface Fall {
  from: number; to: number;
  a: Pt; b: Pt; n: Pt;
  face: number; land: number;
  top: number; bottom: number;
}

export interface WaterField {
  body: number;
  x0: number; z0: number; cell: number; nx: number; nz: number;
  /** RGBA per cell: shore distance (m), depth (m), flow x, flow z (m/s) */
  data: Float32Array;
}

export interface Geometry { positions: Float32Array; indices: Uint32Array; attributes: Record<string, { size: number; data: Float32Array }> }

// ---- bodies ----------------------------------------------------------------------------------------------------

export function waterBodies(model: WorldModel): WaterBody[] {
  const out: WaterBody[] = [];
  for (const v of model.volumes) {
    if (v.kind !== 'liquid') continue;
    const x0 = v.box.min[0], z0 = v.box.min[2], x1 = v.box.max[0], z1 = v.box.max[2];
    const poly: Pt[] = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
    out.push({ index: out.length, liquid: v.liquid ?? 'water', level: v.level ?? v.box.max[1], poly, min: [x0, z0], max: [x1, z1] });
  }
  return out;
}

export function inside(poly: Pt[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** the heights of every drawn surface that is not a liquid, over a plan box: the bed under the water, the banks round
 *  it, a rock standing out of it */
export function solidTops(model: WorldModel, x0: number, z0: number, x1: number, z1: number, cell: number): TopField {
  const f = new TopField(cell, x0, z0, x1, z1);
  for (const c of model.surfaces) if (c.material !== 'liquid') f.add(c);
  return f;
}

// ---- falls ------------------------------------------------------------------------------------------------------

const SAMPLE = 0.25, MARCH = 0.05;

/** every fall of the model's water: each edge of each body sampled every 0.25 m, marched outward until the ground
 *  drops (the face) and a lower body begins (the landing), within `L.reach` of the face. Runs of samples that land in
 *  the same body are one fall */
export function findFalls(bodies: WaterBody[], tops: TopField, L: WaterLook): Fall[] {
  const falls: Fall[] = [];
  for (const U of bodies) {
    const P = U.poly;
    for (let e = 0; e < P.length; e++) {
      const a = P[e], b = P[(e + 1) % P.length];
      const ex = b[0] - a[0], ez = b[1] - a[1], len = Math.sqrt(ex * ex + ez * ez);
      if (len < 1e-6) continue;
      const ux = ex / len, uz = ez / len;
      // outward: the side of the edge away from the body
      let nx = uz, nz = -ux;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (inside(P, mx + nx * 0.01, mz + nz * 0.01)) { nx = -nx; nz = -nz; }
      const k = Math.max(1, Math.round(len / SAMPLE));
      let run: { to: number; i0: number; i1: number; face: number; land: number; n: number } | null = null;
      const flush = () => {
        if (!run) return;
        const t0 = run.i0 / k, t1 = (run.i1 + 1) / k;
        falls.push({
          from: U.index, to: run.to, a: [a[0] + ex * t0, a[1] + ez * t0], b: [a[0] + ex * t1, a[1] + ez * t1], n: [nx, nz],
          face: run.face / run.n, land: run.land / run.n, top: U.level, bottom: bodies[run.to].level,
        });
        run = null;
      };
      for (let i = 0; i < k; i++) {
        const t = (i + 0.5) / k, px = a[0] + ex * t, pz = a[1] + ez * t;
        let face = -1, hit: { to: number; s: number } | null = null;
        for (let s = MARCH; s <= L.reach + 3 + 1e-9; s += MARCH) {
          const qx = px + nx * s, qz = pz + nz * s;
          const lower = bodies.find((V) => V !== U && V.level <= U.level - L.minDrop && inside(V.poly, qx, qz));
          if (lower) { hit = { to: lower.index, s }; break; }
          const h = tops.at(qx, qz);
          if (face < 0) {
            if (!(h > U.level + 0.05) && h > U.level - L.minDrop) continue; // the rim, level with the water: crossing it
            if (h > U.level + 0.05) break; // a bank higher than the water holds it
            face = s; // the ground fell away
          }
          if (s - face > L.reach) break;
        }
        if (!hit) { flush(); continue; }
        const fc = face < 0 ? hit.s : face;
        if (run && run.to === hit.to && run.i1 === i - 1) { run.i1 = i; run.face += fc; run.land += hit.s; run.n++; }
        else { flush(); run = { to: hit.to, i0: i, i1: i, face: fc, land: hit.s, n: 1 }; }
      }
      flush();
    }
  }
  return falls;
}

// ---- the field --------------------------------------------------------------------------------------------------

/** squared Euclidean distance transform of a 1D row (Felzenszwalb and Huttenlocher), in place over f with scratch */
function edt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}

const BIG = 1e12;

/** the distance (m) from each cell to the nearest land cell, exact on the grid */
export function distanceToLand(land: Uint8Array, nx: number, nz: number, cell: number): Float32Array {
  const g = new Float64Array(nx * nz);
  for (let i = 0; i < g.length; i++) g[i] = land[i] ? 0 : BIG;
  const n = Math.max(nx, nz), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) f[j] = g[j * nx + i];
    edt1(f, nz, d, v, z);
    for (let j = 0; j < nz; j++) g[j * nx + i] = d[j];
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) f[i] = g[j * nx + i];
    edt1(f, nx, d, v, z);
    for (let i = 0; i < nx; i++) g[j * nx + i] = d[i];
  }
  const out = new Float32Array(nx * nz);
  for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(g[i]) * cell;
  return out;
}

/** the nearest point of segment p0–p1 to (x, z) */
function nearestOn(p0: Pt, p1: Pt, x: number, z: number): Pt {
  const ex = p1[0] - p0[0], ez = p1[1] - p0[1], l2 = ex * ex + ez * ez;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - p0[0]) * ex + (z - p0[1]) * ez) / l2)) : 0;
  return [p0[0] + ex * t, p0[1] + ez * t];
}

/** a body's field: land is anything outside the body (unless another body lies at the same level there, or a fall's
 *  rim crosses it) and any surface inside it at or above the water. Depth is the level less the highest solid surface
 *  under it (no bed: twice the look's deep depth). Flow runs toward each lip at `lipSpeed`, easing with distance, and
 *  away from each landing at `landSpeed`, fading out by `landReach`; it eases to nothing at the shore */
export function bakeWaterField(model: WorldModel, bodies: WaterBody[], falls: Fall[], B: WaterBody, L: WaterLook): WaterField {
  const cell = L.cell, m = 2 * cell;
  const x0 = Math.floor((B.min[0] - m) / cell) * cell, z0 = Math.floor((B.min[1] - m) / cell) * cell;
  const nx = Math.ceil((B.max[0] + m - x0) / cell), nz = Math.ceil((B.max[1] + m - z0) / cell);
  const tops = solidTops(model, x0, z0, x0 + nx * cell, z0 + nz * cell, cell);
  const lips = falls.filter((f) => f.from === B.index), lands = falls.filter((f) => f.to === B.index);
  const rims = lips.map((f) => [f.a, f.b, [f.b[0] + f.n[0] * f.face, f.b[1] + f.n[1] * f.face], [f.a[0] + f.n[0] * f.face, f.a[1] + f.n[1] * f.face]] as Pt[]);
  const peers = bodies.filter((V) => V !== B && Math.abs(V.level - B.level) < 0.02);
  const land = new Uint8Array(nx * nz), depth = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, k = j * nx + i, h = tops.at(x, z);
    const inB = inside(B.poly, x, z);
    const water = inB ? !(h >= B.level - 0.02) : peers.some((V) => inside(V.poly, x, z)) || rims.some((r) => inside(r, x, z));
    land[k] = water ? 0 : 1;
    depth[k] = inB && water ? (Number.isFinite(h) ? Math.max(0, B.level - h) : 2 * L.deepDepth) : 0;
  }
  const shore = distanceToLand(land, nx, nz, cell);
  const data = new Float32Array(nx * nz * 4);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, k = j * nx + i;
    let vx = 0, vz = 0;
    for (const f of lips) {
      const [qx, qz] = nearestOn(f.a, f.b, x, z), dx = qx - x, dz = qz - z, d = Math.sqrt(dx * dx + dz * dz);
      // toward the lip; at the lip itself, outward over it
      const s = L.lipSpeed / (1 + d / 2);
      if (d > 1e-4) { vx += (dx / d) * s; vz += (dz / d) * s; } else { vx += f.n[0] * s; vz += f.n[1] * s; }
    }
    for (const f of lands) {
      const p0: Pt = [f.a[0] + f.n[0] * f.land, f.a[1] + f.n[1] * f.land], p1: Pt = [f.b[0] + f.n[0] * f.land, f.b[1] + f.n[1] * f.land];
      const [qx, qz] = nearestOn(p0, p1, x, z), dx = x - qx, dz = z - qz, d = Math.sqrt(dx * dx + dz * dz);
      const w = Math.max(0, 1 - d / L.landReach), s = L.landSpeed * w * w;
      if (d > 1e-4) { vx += (dx / d) * s; vz += (dz / d) * s; } else { vx += f.n[0] * s; vz += f.n[1] * s; }
    }
    const ease = Math.min(1, shore[k] / 0.6);
    data[k * 4] = shore[k]; data[k * 4 + 1] = depth[k]; data[k * 4 + 2] = vx * ease; data[k * 4 + 3] = vz * ease;
  }
  return { body: B.index, x0, z0, cell, nx, nz, data };
}

// ---- the surface ------------------------------------------------------------------------------------------------

/** the body's surface: its outline triangulated (ear clipping; any simple polygon) at its level, facing up */
export function surfaceGeometry(B: WaterBody): Geometry {
  const P = B.poly, n = P.length, idx: number[] = [], rest = P.map((_, i) => i);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  // signed area: the ears' convexity is read against the outline's own turning
  let area = 0;
  for (let i = 0; i < n; i++) area += cross([0, 0], P[i], P[(i + 1) % n]);
  const sign = Math.sign(area) || 1;
  let guard = 0;
  while (rest.length > 3 && guard++ < 10000) {
    let cut = false;
    for (let r = 0; r < rest.length; r++) {
      const i0 = rest[(r + rest.length - 1) % rest.length], i1 = rest[r], i2 = rest[(r + 1) % rest.length];
      if (cross(P[i0], P[i1], P[i2]) * sign <= 0) continue;
      const tri = [P[i0], P[i1], P[i2]];
      if (rest.some((q) => q !== i0 && q !== i1 && q !== i2 && inside(tri, P[q][0], P[q][1]))) continue;
      idx.push(i0, i1, i2); rest.splice(r, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (rest.length === 3) idx.push(rest[0], rest[1], rest[2]);
  // three's front faces wind counter-clockwise seen from the normal (+y): in (x, z) seen from above that is clockwise
  for (let t = 0; t < idx.length; t += 3) {
    const a = P[idx[t]], b = P[idx[t + 1]], c = P[idx[t + 2]];
    if (cross(a, b, c) > 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
  }
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = P[i][0]; pos[i * 3 + 1] = B.level; pos[i * 3 + 2] = P[i][1]; }
  return { positions: pos, indices: Uint32Array.from(idx), attributes: {} };
}

// ---- falls, splash and mist -------------------------------------------------------------------------------------

const G = 9.81;

/** the sheet's outward offset (m) from the face `y` m below the lip: thrown at `throwSpeed`, a parabola */
export const throwAt = (y: number, L: WaterLook) => 0.04 + L.throwSpeed * Math.sqrt((2 * Math.max(0, y)) / G);

/** every fall's sheet, one geometry: across the run every 0.25 m; along the water's path, the rim (level, just over the
 *  ground) then the drop (rows closer near the lip, where the curve bends). Attributes: `aV` the path's length from the
 *  face (m; negative on the rim), `aU` the distance across (m), `aLen` the drop's path length, `aWidth` the run's width */
export function fallsGeometry(falls: Fall[], L: WaterLook): Geometry {
  const pos: number[] = [], idx: number[] = [], aV: number[] = [], aU: number[] = [], aLen: number[] = [], aW: number[] = [], nrm: number[] = [];
  for (const f of falls) {
    const H = f.top - f.bottom, wx = f.b[0] - f.a[0], wz = f.b[1] - f.a[1], W = Math.sqrt(wx * wx + wz * wz);
    const cols = Math.max(1, Math.round(W / 0.25));
    // the path in the fall's own plane: (s out from the edge, y)
    const path: [number, number][] = [];
    if (f.face > 0.02) { path.push([0, f.top + 0.015]); path.push([f.face, f.top + 0.015]); }
    const rows = Math.max(4, Math.ceil(H / 0.3) + 2);
    for (let r = 0; r <= rows; r++) {
      const t = r / rows, y = H * t * t + 0.08 * t; // closer rows near the lip; 8 cm under the lower surface at the end
      path.push([f.face + throwAt(y, L), f.top - y]);
    }
    const arc: number[] = [0];
    for (let p = 1; p < path.length; p++) { const dx = path[p][0] - path[p - 1][0], dy = path[p][1] - path[p - 1][1]; arc.push(arc[p - 1] + Math.sqrt(dx * dx + dy * dy)); }
    const faceAt = f.face > 0.02 ? arc[1] : 0; // the rim's end is where the drop starts
    const len = arc[arc.length - 1] - faceAt, base = pos.length / 3;
    for (let p = 0; p < path.length; p++) {
      // the normal: across the path, toward the outside
      const q0 = path[Math.max(0, p - 1)], q1 = path[Math.min(path.length - 1, p + 1)];
      const ds = q1[0] - q0[0], dy = q1[1] - q0[1], dl = Math.sqrt(ds * ds + dy * dy) || 1;
      const ns = dy / dl, ny = -ds / dl; // (ds, dy) turned: outward and up on the rim, outward on the drop
      const sgn = ns < -1e-6 || (Math.abs(ns) < 1e-6 && ny < 0) ? -1 : 1;
      for (let c = 0; c <= cols; c++) {
        const t = c / cols;
        pos.push(f.a[0] + wx * t + f.n[0] * path[p][0], path[p][1], f.a[1] + wz * t + f.n[1] * path[p][0]);
        nrm.push(f.n[0] * ns * sgn, ny * sgn, f.n[1] * ns * sgn);
        aV.push(arc[p] - faceAt); aU.push(W * t); aLen.push(len); aW.push(W);
      }
    }
    for (let p = 0; p < path.length - 1; p++) for (let c = 0; c < cols; c++) {
      const i0 = base + p * (cols + 1) + c, i1 = i0 + 1, i2 = i0 + cols + 1, i3 = i2 + 1;
      idx.push(i0, i2, i1, i1, i2, i3);
    }
  }
  return {
    positions: Float32Array.from(pos), indices: Uint32Array.from(idx),
    attributes: { normal: { size: 3, data: Float32Array.from(nrm) }, aV: { size: 1, data: Float32Array.from(aV) }, aU: { size: 1, data: Float32Array.from(aU) }, aLen: { size: 1, data: Float32Array.from(aLen) }, aWidth: { size: 1, data: Float32Array.from(aW) } },
  };
}

/** a deterministic 0..1 hash of two integers (the fall and the puff) */
function hash(a: number, b: number): number {
  let h = (Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** an icosahedron's 12 corners and 20 faces, split once: 80 faces, a chunky ball */
function ball(): { v: number[][]; f: number[][] } {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (p: number[]) => { const l = Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]); return [p[0] / l, p[1] / l, p[2] / l]; };
  v = v.map(norm);
  const mid = new Map<string, number>(), m = (a: number, b: number) => {
    const k = a < b ? `${a},${b}` : `${b},${a}`; let i = mid.get(k);
    if (i === undefined) { i = v.length; v.push(norm([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2])); mid.set(k, i); }
    return i;
  };
  f = f.flatMap(([a, b, c]) => { const ab = m(a, b), bc = m(b, c), ca = m(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]; });
  return { v, f };
}
const BALL = ball();

/** the radius (m) of a fall's splash puffs */
export const splashRadius = (f: Fall, L: WaterLook) => Math.min(L.splashMax, L.splashR + L.splashPerDrop * Math.max(0, f.top - f.bottom - 1));

/** the splash at each fall's foot: solid puffs along the landing, a second smaller row further out, each a little
 *  squashed and turned. Flat faces (each triangle its own corners). `aCentre` the puff's centre, `aPhase` 0..1 */
export function splashGeometry(falls: Fall[], L: WaterLook): Geometry {
  const pos: number[] = [], nrm: number[] = [], cen: number[] = [], ph: number[] = [];
  falls.forEach((f, fi) => {
    const wx = f.b[0] - f.a[0], wz = f.b[1] - f.a[1], W = Math.sqrt(wx * wx + wz * wz), R = splashRadius(f, L);
    const out = f.face + throwAt(f.top - f.bottom, L);
    const count = Math.max(1, Math.round(W * L.splashPerM));
    const puffs: [number, number, number, number][] = []; // along (0..1), out (m), radius, salt
    for (let i = 0; i < count; i++) puffs.push([(i + 0.5) / count, out + (hash(fi, i) - 0.3) * R * 0.8, R * (0.75 + 0.5 * hash(fi, i + 100)), i]);
    const second = Math.max(0, Math.round(count * 0.6));
    for (let i = 0; i < second; i++) puffs.push([(i + 0.5 + 0.5 * hash(fi, i + 300)) / (second + 0.5), out + R * (1.3 + 0.5 * hash(fi, i + 200)), R * (0.5 + 0.3 * hash(fi, i + 400)), i + 1000]);
    for (const [t, s, r, salt] of puffs) {
      const cx = f.a[0] + wx * t + f.n[0] * s, cz = f.a[1] + wz * t + f.n[1] * s, cy = f.bottom + r * 0.25;
      const sq = 0.75 + 0.2 * hash(fi, salt + 500), turn = hash(fi, salt + 600) * Math.PI * 2, c = Math.cos(turn), sn = Math.sin(turn);
      const phase = hash(fi, salt + 700);
      const at = (p: number[]) => { const x = p[0] * c - p[2] * sn, z = p[0] * sn + p[2] * c; return [cx + x * r, cy + p[1] * r * sq, cz + z * r]; };
      for (const tri of BALL.f) {
        const P = tri.map((q) => at(BALL.v[q]));
        const ux = P[1][0] - P[0][0], uy = P[1][1] - P[0][1], uz = P[1][2] - P[0][2], vx = P[2][0] - P[0][0], vy = P[2][1] - P[0][1], vz = P[2][2] - P[0][2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
        // outward: away from the centre
        const ox = P[0][0] - cx, oy = P[0][1] - cy, oz = P[0][2] - cz, flip = ox * nx + oy * ny + oz * nz < 0;
        const order = flip ? [0, 2, 1] : [0, 1, 2];
        for (const o of order) { pos.push(...P[o]); nrm.push(flip ? -nx : nx, flip ? -ny : ny, flip ? -nz : nz); cen.push(cx, cy, cz); ph.push(phase); }
      }
    }
  });
  const n = pos.length / 3;
  return {
    positions: Float32Array.from(pos), indices: Uint32Array.from({ length: n }, (_, i) => i),
    attributes: { normal: { size: 3, data: Float32Array.from(nrm) }, aCentre: { size: 3, data: Float32Array.from(cen) }, aPhase: { size: 1, data: Float32Array.from(ph) } },
  };
}

/** the mist over each tall fall's foot: square cards the material turns to the camera and lifts. `aCentre` the card's
 *  base, `aCorner` its corner (±1, ±1), `aPhase` 0..1 */
export function mistGeometry(falls: Fall[], L: WaterLook): Geometry {
  const pos: number[] = [], cen: number[] = [], cor: number[] = [], ph: number[] = [], idx: number[] = [];
  falls.forEach((f, fi) => {
    const H = f.top - f.bottom;
    if (H < L.mistFrom || L.mistPerM <= 0) return;
    const wx = f.b[0] - f.a[0], wz = f.b[1] - f.a[1], W = Math.sqrt(wx * wx + wz * wz), out = f.face + throwAt(H, L);
    const count = Math.max(1, Math.round(W * L.mistPerM));
    for (let i = 0; i < count; i++) {
      const t = (i + hash(fi, i + 900)) / count, s = out + (hash(fi, i + 800) - 0.2) * 1.2;
      const cx = f.a[0] + wx * t + f.n[0] * s, cz = f.a[1] + wz * t + f.n[1] * s, cy = f.bottom + 0.1;
      const base = pos.length / 3;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(cx, cy, cz); cen.push(cx, cy, cz); cor.push(u, v); ph.push(hash(fi, i + 1100)); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  });
  return {
    positions: Float32Array.from(pos), indices: Uint32Array.from(idx),
    attributes: { aCentre: { size: 3, data: Float32Array.from(cen) }, aCorner: { size: 2, data: Float32Array.from(cor) }, aPhase: { size: 1, data: Float32Array.from(ph) } },
  };
}

/** everything the scene draws for a model's water, with the counts the report prints */
export interface WaterBuild {
  bodies: WaterBody[]; falls: Fall[]; fields: WaterField[];
  surfaces: Geometry[]; sheets: Geometry; splash: Geometry; mist: Geometry;
  stats: { bodies: number; falls: number; triangles: number; ms: number };
}

/** the model's water for the look: every body of `water` (other liquids keep today's drawing), its falls and fields */
export function buildWater(model: WorldModel, L: WaterLook, now: () => number = () => 0): WaterBuild {
  const t0 = now();
  const all = waterBodies(model), bodies = all.filter((b) => b.liquid === 'water');
  if (!bodies.length) return { bodies, falls: [], fields: [], surfaces: [], sheets: empty(), splash: empty(), mist: empty(), stats: { bodies: 0, falls: 0, triangles: 0, ms: 0 } };
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const b of bodies) { x0 = Math.min(x0, b.min[0]); z0 = Math.min(z0, b.min[1]); x1 = Math.max(x1, b.max[0]); z1 = Math.max(z1, b.max[1]); }
  const pad = L.reach + 4, tops = solidTops(model, x0 - pad, z0 - pad, x1 + pad, z1 + pad, MARCH);
  // the water bodies are numbered among themselves: a fall and a field name a body by its place in `bodies`
  const indexed = bodies.map((b, i) => ({ ...b, index: i }));
  const falls = findFalls(indexed, tops, L);
  const fields = indexed.map((b) => bakeWaterField(model, indexed, falls, b, L));
  const surfaces = indexed.map(surfaceGeometry), sheets = fallsGeometry(falls, L), splash = splashGeometry(falls, L), mist = mistGeometry(falls, L);
  const triangles = [...surfaces, sheets, splash, mist].reduce((n, g) => n + g.indices.length / 3, 0);
  return { bodies: indexed, falls, fields, surfaces, sheets, splash, mist, stats: { bodies: indexed.length, falls: falls.length, triangles, ms: now() - t0 } };
}

function empty(): Geometry { return { positions: new Float32Array(0), indices: new Uint32Array(0), attributes: {} }; }
