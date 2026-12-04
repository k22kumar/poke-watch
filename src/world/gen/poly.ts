// Plan polygons for formed spaces (task SH3; src/world/ir.ts IRSpace.poly): the footprint of a space as (x, z) corners,
// in lattice cells (exact integers) or metres. Every test is exact on integers (products stay far under 2^53 inside the
// plan budget). "Inside" is strict: a point on an edge is neither inside nor outside, so two polygons that only touch
// along an edge do not overlap.
import type { Lat, Rect } from '../ir';

export type Poly = readonly (readonly [number, number])[];

/** the rectangle's corners as a polygon (counter-clockwise in x right, z down: the order of model footprints) */
export const rectPoly = (r: Rect): [Lat, Lat][] => [[r.x0, r.z0], [r.x0, r.z1], [r.x1, r.z1], [r.x1, r.z0]];

/** the footprint of a space: its polygon, else its rectangle */
export const footprintOf = (s: { rect: Rect; poly?: [Lat, Lat][] }): [Lat, Lat][] => s.poly ?? rectPoly(s.rect);

/** twice the signed area */
export function area2(P: Poly): number {
  let a = 0;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1];
  return a;
}

const cross = (o: readonly [number, number], a: readonly [number, number], b: readonly [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** do segments ab and cd cross at a point inside both (not at an end, not collinear)? */
function properCross(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], d: readonly [number, number]): boolean {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** is (x, z) on an edge of P? */
function onEdge(P: Poly, x: number, z: number): boolean {
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[j], b = P[i];
    if (cross(a, b, [x, z]) !== 0) continue;
    if (x >= Math.min(a[0], b[0]) && x <= Math.max(a[0], b[0]) && z >= Math.min(a[1], b[1]) && z <= Math.max(a[1], b[1])) return true;
  }
  return false;
}

/** is (x, z) strictly inside P (even-odd; false on an edge)? */
export function insidePoly(P: Poly, x: number, z: number): boolean {
  if (onEdge(P, x, z)) return false;
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** why P is not a simple polygon of at least 3 corners with an area, or null */
export function polyFault(P: Poly): string | null {
  if (P.length < 3) return 'fewer than 3 corners';
  const n = P.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (P[i][0] === P[j][0] && P[i][1] === P[j][1]) return 'a repeated corner';
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    if (properCross(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return 'its edges cross';
  }
  if (area2(P) === 0) return 'no area';
  return null;
}

/** the polygon's bounding rectangle */
export function polyBounds(P: Poly): Rect {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x0, z0, x1, z1 };
}

/** do two simple polygons share area? (a corner of one strictly inside the other, two edges crossing, or one's centroid
 *  inside the other: equal polygons). Touching along an edge or at a corner is no overlap. */
export function polysOverlap(A: Poly, B: Poly): boolean {
  for (const [x, z] of A) if (insidePoly(B, x, z)) return true;
  for (const [x, z] of B) if (insidePoly(A, x, z)) return true;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (properCross(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
  const mid = (P: Poly): [number, number] => [P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length];
  const [ax, az] = mid(A), [bx, bz] = mid(B);
  return insidePoly(B, ax, az) || insidePoly(A, bx, bz);
}
