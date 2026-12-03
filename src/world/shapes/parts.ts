// The part forms of the shape system (docs/SHAPES.md 3.1, 3.2, 3.3; task SH1).
//
// A part lives in its object's own frame: lattice cells, heights above its space's floor. The object's pose (a plan
// origin on the lattice and a yaw) places it in the world; every sine and cosine comes from detmath (src/core/detmath.ts),
// so the world coordinates are the same in every engine (D2). Readers take the triangles they need from here:
//   ownTriangles   a part's closed surface in its own frame (cells; turned boxes in f64), wound outward
//   worldTriangles the same surface posed and scaled to metres (f64): the collider's and the navmesh's solids
//   worldTriangles64 the controller's 64-bit triangles (ROADMAP F70): the same f64 positions as a Float64Array soup
//
// Nothing in the game calls this yet (SH2 wires it into `build` and `emit`).
import { dcos, dsin } from '../../core/detmath';
import type { Lat } from '../ir';
import { convexHull, type P3 } from './hull';

/** an axis box, or a turned box when `yaw` is set (radians about the box's own plan centre, from +x toward +z) */
export interface BoxPart { form: 'box'; min: [Lat, Lat, Lat]; max: [Lat, Lat, Lat]; yaw?: number }
/** a convex part: its points are the exact integer hull's vertices */
export interface ConvexPart { form: 'convex'; pts: [Lat, Lat, Lat][] }
/** an exact closed mesh, wound outward (SHAPES 3.4); `why` names the relationship convex parts could not keep */
export interface MeshPart { form: 'mesh'; pts: [Lat, Lat, Lat][]; tris: number[]; why: string }
export type Part = BoxPart | ConvexPart | MeshPart;
export type PartForm = Part['form'];

/** an object's world placement: its plan origin on the lattice and a yaw (radians, from +x toward +z) */
export interface Pose { at: [Lat, Lat]; yaw: number }

/** a triangle soup: positions (x, y, z per vertex) and triangles (three indices each), wound outward */
export interface Soup { pos: number[]; tris: number[] }

/** a box's twelve triangles, wound outward, over corner q: bit 0 x, bit 1 y, bit 2 z (0 = min side) */
export const BOX_TRIS: readonly number[] = [
  0, 4, 6, 0, 6, 2, // -x
  1, 3, 7, 1, 7, 5, // +x
  0, 1, 5, 0, 5, 4, // -y
  2, 6, 7, 2, 7, 3, // +y
  0, 2, 3, 0, 3, 1, // -z
  4, 5, 7, 4, 7, 6, // +z
];

/** a box's eight corners in its own frame (cells): a turned box turns about its plan centre with detmath */
export function boxCorners(p: BoxPart): [number, number, number][] {
  const cx = (p.min[0] + p.max[0]) / 2, cz = (p.min[2] + p.max[2]) / 2;
  const hx = (p.max[0] - p.min[0]) / 2, hz = (p.max[2] - p.min[2]) / 2;
  const yaw = p.yaw ?? 0, c = yaw ? dcos(yaw) : 1, s = yaw ? dsin(yaw) : 0;
  const out: [number, number, number][] = [];
  for (let q = 0; q < 8; q++) {
    const lx = q & 1 ? hx : -hx, y = q & 2 ? p.max[1] : p.min[1], lz = q & 4 ? hz : -hz;
    out.push(yaw ? [cx + lx * c - lz * s, y, cz + lx * s + lz * c] : [cx + lx, y, cz + lz]);
  }
  return out;
}

/** a part's closed surface in its own frame (cells), wound outward */
export function ownTriangles(p: Part): Soup {
  if (p.form === 'box') return { pos: boxCorners(p).flat(), tris: [...BOX_TRIS] };
  if (p.form === 'mesh') return { pos: p.pts.flat(), tris: [...p.tris] };
  const h = convexHull(p.pts);
  return { pos: h.pts.flat(), tris: h.tris };
}

/** a point of the object's frame (cells) posed into the world (metres): turned by the yaw, moved to the origin, scaled */
export function posePoint(x: number, y: number, z: number, pose: Pose, cell: number): P3 {
  const c = pose.yaw ? dcos(pose.yaw) : 1, s = pose.yaw ? dsin(pose.yaw) : 0;
  return [(pose.at[0] + x * c - z * s) * cell, y * cell, (pose.at[1] + x * s + z * c) * cell];
}

/** a part's surface in the world, metres (f64), wound outward (a yaw keeps the winding: it is a proper rotation) */
export function worldTriangles(p: Part, pose: Pose, cell: number): Soup {
  const own = ownTriangles(p), pos: number[] = [];
  for (let i = 0; i < own.pos.length; i += 3) pos.push(...posePoint(own.pos[i], own.pos[i + 1], own.pos[i + 2], pose, cell));
  return { pos, tris: own.tris };
}

/** the controller's 64-bit triangles (F70): one Float64Array of 9 numbers per triangle (a, b, c), metres */
export function worldTriangles64(p: Part, pose: Pose, cell: number): Float64Array {
  const { pos, tris } = worldTriangles(p, pose, cell), out = new Float64Array(tris.length * 3);
  for (let t = 0; t < tris.length; t++) for (let k = 0; k < 3; k++) out[t * 3 + k] = pos[tris[t] * 3 + k];
  return out;
}

/** a part's own-frame bounds (cells): [min, max] */
export function partBounds(p: Part): [P3, P3] {
  const pts: readonly (readonly number[])[] = p.form === 'box' ? boxCorners(p) : p.pts;
  const lo: P3 = [Infinity, Infinity, Infinity], hi: P3 = [-Infinity, -Infinity, -Infinity];
  for (const q of pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
  return [lo, hi];
}

/** the points a part counts against the points budget: a box 8, a convex part its vertices, a mesh its points */
export const partPoints = (p: Part): number => (p.form === 'box' ? 8 : p.pts.length);
