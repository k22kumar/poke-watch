// Exact meshes (docs/SHAPES.md 3.4; task SH1): the closed-mesh check, the exact-mesh budget, and the inside runs.
//
// closedMesh   a mesh part is closed and outward: every edge is shared by exactly two triangles, in opposite directions,
//              and the enclosed volume is positive (exact: integer arithmetic in BigInt)
// meshBudget   the map's exact meshes against the budget (rules.budget.meshesPerMap, trisPerMesh): the validator's check
// insideRuns   for a closed mesh and a vertical line at plan point (x, z), the sorted (enter, leave) height runs where the
//              line is inside. SH2 calls it from navigation (the inside rule for a non-convex mesh: SHAPES 3.4)
import type { ShapeRules } from '../../rules/worldshapes';
import type { MeshPart } from './parts';

export type MeshFailure = 'off-lattice' | 'bad-index' | 'degenerate' | 'open' | 'inward' | 'over-budget';

export interface MeshCheck { ok: boolean; failures: { reason: MeshFailure; detail: string }[] }

/** a mesh part closed and outward, within its triangle budget */
export function closedMesh(m: Pick<MeshPart, 'pts' | 'tris'>, rules: ShapeRules): MeshCheck {
  const failures: MeshCheck['failures'] = [];
  const fail = (reason: MeshFailure, detail: string) => failures.push({ reason, detail });
  const n = m.pts.length, T = m.tris.length / 3;
  for (const p of m.pts) if (p.length !== 3 || !p.every(Number.isInteger)) fail('off-lattice', `a point off the lattice (${p.join(', ')})`);
  if (m.tris.length % 3 !== 0) fail('bad-index', `${m.tris.length} indices is not a whole number of triangles`);
  if (T > rules.budget.trisPerMesh) fail('over-budget', `${T} triangles, budget ${rules.budget.trisPerMesh}`);
  for (const i of m.tris) if (!Number.isInteger(i) || i < 0 || i >= n) { fail('bad-index', `index ${i} outside 0..${n - 1}`); break; }
  if (failures.length) return { ok: false, failures };
  const edges = new Map<string, number>();
  for (let t = 0; t < T; t++) {
    const a = m.tris[3 * t], b = m.tris[3 * t + 1], c = m.tris[3 * t + 2];
    if (a === b || b === c || a === c) { fail('degenerate', `triangle ${t} repeats a corner`); continue; }
    for (const [u, v] of [[a, b], [b, c], [c, a]]) edges.set(`${u}>${v}`, (edges.get(`${u}>${v}`) ?? 0) + 1);
  }
  for (const [e, k] of edges) {
    const [u, v] = e.split('>');
    const back = edges.get(`${v}>${u}`) ?? 0;
    if (k !== 1 || back !== 1) { fail('open', `edge ${u}-${v}: ${k} one way, ${back} the other (want 1 and 1)`); break; }
  }
  if (failures.length) return { ok: false, failures };
  // six times the signed volume, exact: Σ a · (b × c) over the triangles, relative to the first point
  const o = m.pts[0].map(BigInt);
  const rel = (i: number) => m.pts[i].map((v, k) => BigInt(v) - o[k]);
  let vol = 0n;
  for (let t = 0; t < T; t++) {
    const a = rel(m.tris[3 * t]), b = rel(m.tris[3 * t + 1]), c = rel(m.tris[3 * t + 2]);
    vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  if (vol <= 0n) fail('inward', vol === 0n ? 'the mesh encloses no volume' : 'the triangles wind inward');
  return { ok: failures.length === 0, failures };
}

/** a map's exact meshes against the budget: their count and each one's triangles */
export function meshBudget(meshes: readonly Pick<MeshPart, 'tris'>[], rules: ShapeRules): MeshCheck {
  const failures: MeshCheck['failures'] = [];
  if (meshes.length > rules.budget.meshesPerMap) failures.push({ reason: 'over-budget', detail: `${meshes.length} exact meshes, budget ${rules.budget.meshesPerMap}` });
  meshes.forEach((m, i) => {
    const T = m.tris.length / 3;
    if (T > rules.budget.trisPerMesh) failures.push({ reason: 'over-budget', detail: `mesh ${i}: ${T} triangles, budget ${rules.budget.trisPerMesh}` });
  });
  return { ok: failures.length === 0, failures };
}

/**
 * The inside runs of a closed mesh along the vertical line at plan point (x, z): sorted [enter, leave] heights.
 *
 * `pos` holds x, y, z per vertex (any unit; the runs come back in it). A triangle is met when (x, z) lies inside its plan
 * projection. A line through an edge or a vertex counts exactly once: the point is taken as moved by (ε, ε²) in (x, z),
 * and each edge is evaluated in one canonical vertex order, so the two triangles that share an edge read it the same,
 * bit for bit. Vertical triangles (no plan area) are never met. A closed mesh is met an even number of times; an odd
 * count (an open mesh) throws.
 */
export function insideRuns(pos: ArrayLike<number>, tris: ArrayLike<number>, x: number, z: number): [number, number][] {
  const hits: number[] = [];
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const ax = pos[3 * a], az = pos[3 * a + 2], bx = pos[3 * b], bz = pos[3 * b + 2], cx = pos[3 * c], cz = pos[3 * c + 2];
    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (area === 0) continue;
    const sg = area > 0 ? 1 : -1;
    if (side(pos, a, b, x, z) !== sg || side(pos, b, c, x, z) !== sg || side(pos, c, a, x, z) !== sg) continue;
    // the height at (x, z) on the triangle's plane (barycentric, unperturbed)
    const w0 = ((bx - x) * (cz - z) - (bz - z) * (cx - x)) / area, w1 = ((cx - x) * (az - z) - (cz - z) * (ax - x)) / area;
    hits.push(w0 * pos[3 * a + 1] + w1 * pos[3 * b + 1] + (1 - w0 - w1) * pos[3 * c + 1]);
  }
  if (hits.length % 2) throw new Error(`insideRuns: the line at (${x}, ${z}) meets the mesh ${hits.length} times (an open mesh)`);
  hits.sort((p, q) => p - q);
  const out: [number, number][] = [];
  for (let h = 0; h < hits.length; h += 2) out.push([hits[h], hits[h + 1]]);
  return out;
}

/** which side of the directed plan edge u→v the perturbed point lies on (+1 left, −1 right), never 0 for a real edge */
function side(pos: ArrayLike<number>, u: number, v: number, x: number, z: number): number {
  // canonical order: evaluate from the smaller vertex (by x, then z, then index), flip for the other direction
  const ux = pos[3 * u], uz = pos[3 * u + 2], vx = pos[3 * v], vz = pos[3 * v + 2];
  const swap = ux > vx || (ux === vx && (uz > vz || (uz === vz && u > v)));
  const px = swap ? vx : ux, pz = swap ? vz : uz, qx = swap ? ux : vx, qz = swap ? uz : vz;
  // E = (q − p) × (s − p) in plan, at s = (x + ε, z + ε²)
  const E = (qx - px) * (z - pz) - (qz - pz) * (x - px);
  let s = E > 0 ? 1 : E < 0 ? -1 : 0;
  if (s === 0) s = -(qz - pz) > 0 ? 1 : -(qz - pz) < 0 ? -1 : qx - px > 0 ? 1 : qx - px < 0 ? -1 : 0;
  return swap ? -s : s;
}
