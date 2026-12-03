// 64-bit triangle meshes for the controller (ROADMAP F70, task G1a): on a generated map the floor height, the height of
// what a cast meets and the capsule's fit test are the world model's triangles in 64-bit, as a box's are its f64 bounds
// (I1b). Rapier's geometry is f32 and its intersection test reports touching at gaps up to a centimetre. The tile
// adapter's meshes (the stair ramps) keep Rapier's answers (D10-2 in docs/tasks/G1a.md), so no replay moves.
//
// A mesh keeps its vertices (the model's f32 values, read as f64) and a plan grid of 2 m buckets listing the triangles
// whose plan bounds meet each bucket. Only + − × ÷ and Math.sqrt.

export interface ExactMesh {
  pos: Float64Array;
  idx: Uint32Array;
  x0: number; z0: number; nx: number; nz: number;
  /** CSR: triangles per bucket */
  off: Int32Array; list: Int32Array;
}

const BUCKET = 2;

export function exactMesh(positions: Float32Array | Float64Array, indices: Uint32Array): ExactMesh {
  const pos = Float64Array.from(positions), n = indices.length / 3;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let v = 0; v < pos.length; v += 3) { x0 = Math.min(x0, pos[v]); x1 = Math.max(x1, pos[v]); z0 = Math.min(z0, pos[v + 2]); z1 = Math.max(z1, pos[v + 2]); }
  const nx = Math.max(1, Math.ceil((x1 - x0) / BUCKET) + 1), nz = Math.max(1, Math.ceil((z1 - z0) / BUCKET) + 1);
  const lists: number[][] = Array.from({ length: nx * nz }, () => []);
  for (let t = 0; t < n; t++) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let q = 0; q < 3; q++) { const v = indices[3 * t + q] * 3; a0 = Math.min(a0, pos[v]); a1 = Math.max(a1, pos[v]); b0 = Math.min(b0, pos[v + 2]); b1 = Math.max(b1, pos[v + 2]); }
    const i0 = Math.floor((a0 - x0) / BUCKET), i1 = Math.floor((a1 - x0) / BUCKET), j0 = Math.floor((b0 - z0) / BUCKET), j1 = Math.floor((b1 - z0) / BUCKET);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) lists[j * nx + i].push(t);
  }
  const off = new Int32Array(nx * nz + 1);
  for (let k = 0; k < lists.length; k++) off[k + 1] = off[k] + lists[k].length;
  const list = new Int32Array(off[nx * nz]);
  lists.forEach((l, k) => list.set(l, off[k]));
  return { pos, idx: indices, x0, z0, nx, nz, off, list };
}

/** the triangles whose plan bounds may meet the plan box [ax, bx] × [az, bz], once each */
function forTris(M: ExactMesh, ax: number, az: number, bx: number, bz: number, f: (t: number) => boolean | void): void {
  const i0 = Math.max(0, Math.floor((ax - M.x0) / BUCKET)), i1 = Math.min(M.nx - 1, Math.floor((bx - M.x0) / BUCKET));
  const j0 = Math.max(0, Math.floor((az - M.z0) / BUCKET)), j1 = Math.min(M.nz - 1, Math.floor((bz - M.z0) / BUCKET));
  if (i0 > i1 || j0 > j1) return;
  const seen = i0 === i1 && j0 === j1 ? null : new Set<number>();
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * M.nx + i;
    for (let q = M.off[k]; q < M.off[k + 1]; q++) {
      const t = M.list[q];
      if (seen) { if (seen.has(t)) continue; seen.add(t); }
      if (f(t) === false) return;
    }
  }
}

/** The height at (x, z) of the mesh's triangle there nearest `near` (a cast's f32 answer) and not above `below`, within
 *  `tol` of `near`; NaN when no non-vertical triangle covers (x, z) there */
export function meshHeight(M: ExactMesh, x: number, z: number, near: number, below: number, tol = 0.02): number {
  let best = NaN, bd = Infinity;
  const P = M.pos, I = M.idx;
  forTris(M, x, z, x, z, (t) => {
    const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, c = I[3 * t + 2] * 3;
    const ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2], cx = P[c], cz = P[c + 2];
    const d = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (d === 0) return;
    // barycentric coordinates of (x, z) in the triangle's plan, closed
    const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / d, v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / d;
    if (u < -1e-12 || v < -1e-12 || u + v > 1 + 1e-12) return;
    const h = P[a + 1] + u * (P[b + 1] - P[a + 1]) + v * (P[c + 1] - P[a + 1]);
    const e = Math.abs(h - near);
    if (h <= below + 1e-9 && e <= tol && e < bd) { bd = e; best = h; }
  });
  return best;
}

// ---- the capsule's fit: a vertical segment against the triangles, in 64-bit (Ericson, Real-Time Collision Detection 5.1)

const dot = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => ax * bx + ay * by + az * bz;

/** squared distance from point p to triangle abc */
function pointTri2(px: number, py: number, pz: number, P: Float64Array, a: number, b: number, c: number): number {
  const ax = P[a], ay = P[a + 1], az = P[a + 2];
  const abx = P[b] - ax, aby = P[b + 1] - ay, abz = P[b + 2] - az, acx = P[c] - ax, acy = P[c + 1] - ay, acz = P[c + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = dot(abx, aby, abz, apx, apy, apz), d2 = dot(acx, acy, acz, apx, apy, apz);
  let qx: number, qy: number, qz: number;
  if (d1 <= 0 && d2 <= 0) { qx = ax; qy = ay; qz = az; }
  else {
    const bpx = px - P[b], bpy = py - P[b + 1], bpz = pz - P[b + 2];
    const d3 = dot(abx, aby, abz, bpx, bpy, bpz), d4 = dot(acx, acy, acz, bpx, bpy, bpz);
    const cpx = px - P[c], cpy = py - P[c + 1], cpz = pz - P[c + 2];
    const d5 = dot(abx, aby, abz, cpx, cpy, cpz), d6 = dot(acx, acy, acz, cpx, cpy, cpz);
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) { qx = P[b]; qy = P[b + 1]; qz = P[b + 2]; }
    else if (d6 >= 0 && d5 <= d6) { qx = P[c]; qy = P[c + 1]; qz = P[c + 2]; }
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); qx = ax + v * abx; qy = ay + v * aby; qz = az + v * abz; }
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); qx = ax + w * acx; qy = ay + w * acy; qz = az + w * acz; }
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      qx = P[b] + w * (P[c] - P[b]); qy = P[b + 1] + w * (P[c + 1] - P[b + 1]); qz = P[b + 2] + w * (P[c + 2] - P[b + 2]);
    } else {
      const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
      qx = ax + abx * v + acx * w; qy = ay + aby * v + acy * w; qz = az + abz * v + acz * w;
    }
  }
  return (px - qx) * (px - qx) + (py - qy) * (py - qy) + (pz - qz) * (pz - qz);
}

/** squared distance between the vertical segment (x, y0..y1, z) and segment pq */
function vsegSeg2(x: number, y0: number, y1: number, z: number, P: Float64Array, p: number, q: number): number {
  // segment 1: s(t) = (x, y0 + t (y1 − y0), z); segment 2: r(u) = p + u (q − p); Ericson 5.1.9
  const d1x = 0, d1y = y1 - y0, d1z = 0, d2x = P[q] - P[p], d2y = P[q + 1] - P[p + 1], d2z = P[q + 2] - P[p + 2];
  const rx = x - P[p], ry = y0 - P[p + 1], rz = z - P[p + 2];
  const a = d1y * d1y, e = d2x * d2x + d2y * d2y + d2z * d2z, f = dot(d2x, d2y, d2z, rx, ry, rz);
  let s: number, t: number;
  if (a <= 1e-18 && e <= 1e-18) { s = t = 0; }
  else if (a <= 1e-18) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = dot(d1x, d1y, d1z, rx, ry, rz);
    if (e <= 1e-18) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = dot(d1x, d1y, d1z, d2x, d2y, d2z), den = a * e - b * b;
      s = den !== 0 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
      else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  const cx = x - (P[p] + d2x * t), cy = y0 + d1y * s - (P[p + 1] + d2y * t), cz = z - (P[p + 2] + d2z * t);
  return cx * cx + cy * cy + cz * cz;
}

/** does the vertical segment (x, y0..y1, z) cross triangle abc? */
function vsegCrosses(x: number, y0: number, y1: number, z: number, P: Float64Array, a: number, b: number, c: number): boolean {
  const ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2], cx = P[c], cz = P[c + 2];
  const d = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (d === 0) return false;
  const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / d, v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / d;
  if (u < 0 || v < 0 || u + v > 1) return false;
  const h = P[a + 1] + u * (P[b + 1] - P[a + 1]) + v * (P[c + 1] - P[a + 1]);
  return h >= y0 && h <= y1;
}

/** Is the capsule (vertical core from y − half to y + half at (x, z), radius r) clear of every triangle of the mesh? */
export function meshClear(M: ExactMesh, x: number, y: number, z: number, r: number, half: number): boolean {
  const y0 = y - half, y1 = y + half, r2 = r * r, P = M.pos, I = M.idx;
  let clear = true;
  forTris(M, x - r, z - r, x + r, z + r, (t) => {
    const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, c = I[3 * t + 2] * 3;
    if (vsegCrosses(x, y0, y1, z, P, a, b, c)
      || pointTri2(x, y0, z, P, a, b, c) < r2 || pointTri2(x, y1, z, P, a, b, c) < r2
      || vsegSeg2(x, y0, y1, z, P, a, b) < r2 || vsegSeg2(x, y0, y1, z, P, b, c) < r2 || vsegSeg2(x, y0, y1, z, P, c, a) < r2) { clear = false; return false; }
  });
  return clear;
}
