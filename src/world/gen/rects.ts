// Rectangle sets for the kit (task G1a): a rectangle less a set of holes, as a few rectangles. Deterministic: the grid
// of every edge coordinate, its free cells merged greedily (along x first, then down z), in a fixed order. Works in any
// unit (the kit uses lattice cells, emit metres).

export interface R4 { x0: number; z0: number; x1: number; z1: number }

const uniq = (a: number[]) => [...new Set(a)].sort((p, q) => p - q);

/** does a contain b (closed)? */
export const contains = (a: R4, b: R4) => b.x0 >= a.x0 && b.x1 <= a.x1 && b.z0 >= a.z0 && b.z1 <= a.z1;
/** do a and b overlap with positive area? */
export const overlaps = (a: R4, b: R4) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

/** r less every hole, as rectangles covering exactly the rest (none when the holes cover it) */
export function subtract(r: R4, holes: readonly R4[]): R4[] {
  const hs = holes.filter((h) => overlaps(r, h));
  if (!hs.length) return [r];
  const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
  const xs = uniq([r.x0, r.x1, ...hs.flatMap((h) => [clamp(h.x0, r.x0, r.x1), clamp(h.x1, r.x0, r.x1)])]);
  const zs = uniq([r.z0, r.z1, ...hs.flatMap((h) => [clamp(h.z0, r.z0, r.z1), clamp(h.z1, r.z0, r.z1)])]);
  const nx = xs.length - 1, nz = zs.length - 1, free = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
    free[j * nx + i] = hs.some((h) => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1) ? 0 : 1;
  }
  const out: R4[] = [], used = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (!free[k] || used[k]) continue;
    let i1 = i;
    while (i1 + 1 < nx && free[j * nx + i1 + 1] && !used[j * nx + i1 + 1]) i1++;
    let j1 = j;
    grow: while (j1 + 1 < nz) {
      for (let a = i; a <= i1; a++) if (!free[(j1 + 1) * nx + a] || used[(j1 + 1) * nx + a]) break grow;
      j1++;
    }
    for (let b = j; b <= j1; b++) for (let a = i; a <= i1; a++) used[b * nx + a] = 1;
    out.push({ x0: xs[i], z0: zs[j], x1: xs[i1 + 1], z1: zs[j1 + 1] });
  }
  return out;
}
