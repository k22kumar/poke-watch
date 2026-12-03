// The form choice and the budget report (docs/SHAPES.md 3.2), and the small-part rule (4.3). Task SH1.
//
// chooseForm   gives a generated part its lowest form: points whose hull is an axis box become `box`; a box at a quarter
//              turn becomes an axis box; a box at another yaw stays `box` with its yaw; any other point set is `convex`;
//              `mesh` only when the caller names the reason
// budgetReport an object's parts and points against rules.budget
// smallParts   the parts the small-part rule drops from the collider list (kept as drawn detail only)
import type { ShapeRules } from '../../rules/worldshapes';
import { convexHull, hullColumn, HullError, type Hull, type P3 } from './hull';
import { closedMesh } from './mesh';
import { boxCorners, partBounds, partPoints, type BoxPart, type Part } from './parts';

export type FormInput =
  | { from: 'box'; min: [number, number, number]; max: [number, number, number]; yaw?: number }
  | { from: 'points'; pts: readonly (readonly number[])[] }
  | { from: 'mesh'; pts: [number, number, number][]; tris: number[]; why: string };

/** a yaw within this of a quarter turn is that quarter turn (radians; far below one lattice cell over any plan) */
const QUARTER_EPS = 1e-12;

/** the lowest form that keeps the input's shape exactly */
export function chooseForm(input: FormInput, rules: ShapeRules): Part {
  if (input.from === 'mesh') {
    if (!input.why.trim()) throw new Error('chooseForm: an exact mesh needs its reason (SHAPES 3.2 rule 3)');
    const check = closedMesh(input, rules);
    if (!check.ok) throw new Error(`chooseForm: the mesh is refused: ${check.failures.map((f) => f.detail).join('; ')}`);
    return { form: 'mesh', pts: input.pts.map((p) => [p[0], p[1], p[2]]), tris: [...input.tris], why: input.why };
  }
  if (input.from === 'box') return boxForm(input.min, input.max, input.yaw ?? 0);
  return pointsForm(input.pts);
}

/** a lattice point set's lowest form: an axis box when its hull is one, otherwise a convex part of the hull's vertices */
export function pointsForm(pts: readonly (readonly number[])[]): BoxPart | { form: 'convex'; pts: P3[] } {
  const h = convexHull(pts);
  return axisBoxOf(h) ?? { form: 'convex', pts: h.pts };
}

export function boxForm(min: [number, number, number], max: [number, number, number], yaw: number): BoxPart {
  if (![...min, ...max].every(Number.isInteger)) throw new HullError('off-lattice', `chooseForm: a box corner off the lattice (${min}, ${max})`);
  if (!(min[0] < max[0] && min[1] < max[1] && min[2] < max[2])) throw new Error(`chooseForm: an empty box (${min}, ${max})`);
  const q = Math.round(yaw / (Math.PI / 2)), rest = yaw - q * (Math.PI / 2);
  if (Math.abs(rest) > QUARTER_EPS) return { form: 'box', min: [...min], max: [...max], yaw };
  if (q % 2 === 0) return { form: 'box', min: [...min], max: [...max] };
  // a quarter turn about the plan centre swaps the plan extents; an axis box when the new corners stay on the lattice
  const sx = min[0] + max[0], sz = min[2] + max[2], w = max[0] - min[0], d = max[2] - min[2];
  if ((sx - d) % 2 === 0 && (sz - w) % 2 === 0) return { form: 'box', min: [(sx - d) / 2, min[1], (sz - w) / 2], max: [(sx + d) / 2, max[1], (sz + w) / 2] };
  return { form: 'box', min: [...min], max: [...max], yaw };
}

/** the hull as an axis box, when it is one: eight vertices and six axis faces */
function axisBoxOf(h: Hull): BoxPart | null {
  if (h.pts.length !== 8 || h.planes.length !== 6) return null;
  for (const { n } of h.planes) if ((n[0] !== 0 ? 1 : 0) + (n[1] !== 0 ? 1 : 0) + (n[2] !== 0 ? 1 : 0) !== 1) return null;
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of h.pts) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
  return { form: 'box', min, max };
}

export interface BudgetReport {
  ok: boolean;
  parts: number;
  /** points per part, in the order given */
  points: number[];
  meshes: number;
  over: string[];
}

/** one object's parts and points against the budget (the map's mesh count is meshBudget's) */
export function budgetReport(parts: readonly Part[], rules: ShapeRules): BudgetReport {
  const B = rules.budget, over: string[] = [];
  if (parts.length > B.partsPerObject) over.push(`${parts.length} parts, budget ${B.partsPerObject}`);
  const points = parts.map(partPoints);
  points.forEach((n, i) => { if (parts[i].form === 'convex' && n > B.pointsPerPart) over.push(`part ${i}: ${n} points, budget ${B.pointsPerPart}`); });
  parts.forEach((p, i) => { if (p.form === 'mesh' && p.tris.length / 3 > B.trisPerMesh) over.push(`part ${i}: ${p.tris.length / 3} triangles, budget ${B.trisPerMesh}`); });
  return { ok: over.length === 0, parts: parts.length, points, meshes: parts.filter((p) => p.form === 'mesh').length, over };
}

// ---- the small-part rule (SHAPES 4.3) --------------------------------------------------------------------------------

/** the planes of a box or convex part, own frame (cells), outward: n · p ≤ d inside. A mesh has none (never a support) */
export function planesOf(p: Part): { n: number[]; d: number }[] | null {
  if (p.form === 'mesh') return null;
  if (p.form === 'convex') return convexHull(p.pts).planes;
  if (!p.yaw) return [
    { n: [1, 0, 0], d: p.max[0] }, { n: [-1, 0, 0], d: -p.min[0] },
    { n: [0, 1, 0], d: p.max[1] }, { n: [0, -1, 0], d: -p.min[1] },
    { n: [0, 0, 1], d: p.max[2] }, { n: [0, 0, -1], d: -p.min[2] },
  ];
  // a turned box: its corners from detmath, its side normals the turned axes (unit length)
  const C = boxCorners(p), ax: P3 = [C[1][0] - C[0][0], 0, C[1][2] - C[0][2]], az: P3 = [C[4][0] - C[0][0], 0, C[4][2] - C[0][2]];
  const unit = (v: P3): P3 => { const l = Math.sqrt(v[0] * v[0] + v[2] * v[2]); return [v[0] / l, 0, v[2] / l]; };
  const ux = unit(ax), uz = unit(az), d = (n: number[], q: number[]) => n[0] * q[0] + n[1] * q[1] + n[2] * q[2];
  return [
    { n: ux, d: d(ux, C[1]) }, { n: [-ux[0], 0, -ux[2]], d: -d(ux, C[0]) },
    { n: [0, 1, 0], d: p.max[1] }, { n: [0, -1, 0], d: -p.min[1] },
    { n: uz, d: d(uz, C[4]) }, { n: [-uz[0], 0, -uz[2]], d: -d(uz, C[0]) },
  ];
}

const len = (n: number[]) => Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);

export interface SmallPart { index: number; support: number; height: number; thick: number }

/**
 * The parts the small-part rule drops (SHAPES 4.3): a part lower than `rules.small.height` above the face it stands on, or
 * thinner in plan than `rules.small.thick`, that lies inside the envelope of the part it sits on (that part grown by
 * `grow`, the object's tolerance in metres). Its support is the box or convex part with the highest top under the part's
 * plan centre that is below the part's own top (a part may sit buried in its support). A part on the ground (no support part) is never dropped: the ground is
 * not a part. `cell` is the lattice (m per cell).
 */
export function smallParts(parts: readonly Part[], rules: ShapeRules, cell: number, grow: number): SmallPart[] {
  const out: SmallPart[] = [];
  const planes = parts.map(planesOf), bounds = parts.map(partBounds);
  parts.forEach((p, i) => {
    const [lo, hi] = bounds[i], x = (lo[0] + hi[0]) / 2, z = (lo[2] + hi[2]) / 2;
    let support = -1, top = -Infinity;
    parts.forEach((_, j) => {
      const pl = planes[j];
      if (j === i || !pl) return;
      const col = hullColumn({ planes: pl as { n: P3; d: number }[] }, x, z);
      if (col && col[1] < hi[1] && col[1] > top) { support = j; top = col[1]; }
    });
    if (support < 0) return;
    const height = (hi[1] - top) * cell, thick = Math.min(hi[0] - lo[0], hi[2] - lo[2]) * cell;
    if (!(height < rules.small.height || thick < rules.small.thick)) return;
    const pts: readonly (readonly number[])[] = p.form === 'box' ? boxCorners(p) : p.pts, g = grow / cell;
    const inside = pts.every((q) => planes[support]!.every(({ n, d }) => n[0] * q[0] + n[1] * q[1] + n[2] * q[2] <= d + g * len(n) + 1e-9));
    if (inside) out.push({ index: i, support, height, thick });
  });
  return out;
}
