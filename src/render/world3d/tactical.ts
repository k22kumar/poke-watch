// Task TW3 (D61 item 2; docs/RENDER3D.md "The fade between the lens and the Pokémon"): what each drawn vertex of the
// world does in play, for the fade. A face fades by the gameplay properties of the collider it is drawn for
// (rules/camera.ts obstructionOf), never by its material role or its object:
//   - a vertex inside (or on) a collider of its own role takes that collider's class (the most tactical when several);
//   - a role with an open triangle collider (terrain) is solid there;
//   - a vertex of a role drawn only (a cut trunk's top) takes the class of the collider it is part of;
//   - a face with no collider of its own (dressing, a part the small-part rule dropped) is `conceal` inside a concealment
//     volume (it hides, and stops no shot), else `clear`.
// A shape object that moved or changed is classed by its colliders now (`sync`; F332).
// Pure: no three, no DOM, so it runs under Node (tests/camera-rules.test.ts).
import type { Aabb, Collider, WorldModel } from '../../world/model';
import { OBSTRUCTION_CODE, obstructionOf } from '../../rules/camera';
import { insideRuns } from '../../world/shapes/mesh';

const CELL = 4;
/** a vertex this close to a collider's surface (m) belongs to it */
const TOL = 0.05;

export class ObstructionIndex {
  private readonly cells = new Map<number, number[]>();
  private readonly cols: (Collider | null)[] = [];
  private readonly code: number[] = [];
  /** the roles that have an open triangle collider (terrain): solid wherever they are drawn without a closed collider */
  private readonly open = new Set<string>();
  /** the roles some collider of which is not `retract` (their faces may fade) */
  private readonly soft = new Set<string>();
  private readonly conceal: Aabb[];

  /** each shape object's colliders (indices into cols) and the revision they show */
  private readonly owned = new Map<string, { rev: number; ids: number[] }>();

  constructor(private readonly model: WorldModel) {
    for (const c of model.colliders) this.add(c);
    this.conceal = model.volumes.filter((v) => v.kind === 'concealment').map((v) => v.box);
  }

  private add(c: Collider): void {
    const code = OBSTRUCTION_CODE[obstructionOf(c.blocksShots, c.blocksSight)];
    if (code !== OBSTRUCTION_CODE.retract) this.soft.add(c.role);
    if (c.shape === 'trimesh' && !c.closed) { this.open.add(c.role); return; }
    let x0: number, z0: number, x1: number, z1: number;
    if (c.shape === 'box') {
      const r = Math.hypot(c.half[0], c.half[2]);
      x0 = c.centre[0] - r; x1 = c.centre[0] + r; z0 = c.centre[2] - r; z1 = c.centre[2] + r;
    } else if (c.shape === 'hull' || c.shape === 'trimesh') {
      x0 = z0 = Infinity; x1 = z1 = -Infinity;
      for (let v = 0; v < c.positions.length; v += 3) { x0 = Math.min(x0, c.positions[v]); x1 = Math.max(x1, c.positions[v]); z0 = Math.min(z0, c.positions[v + 2]); z1 = Math.max(z1, c.positions[v + 2]); }
    } else return;
    const id = this.cols.length;
    this.cols.push(c); this.code.push(code);
    for (let i = Math.floor((x0 - TOL) / CELL); i <= Math.floor((x1 + TOL) / CELL); i++)
      for (let j = Math.floor((z0 - TOL) / CELL); j <= Math.floor((z1 + TOL) / CELL); j++) {
        const k = i * 65536 + j, l = this.cells.get(k);
        if (l) l.push(id); else this.cells.set(k, [id]);
      }
    if (c.object !== undefined) { let o = this.owned.get(c.object); if (!o) this.owned.set(c.object, (o = { rev: 0, ids: [] })); o.ids.push(id); }
  }

  /** a shape object's colliders as the run has them now: at a new revision its old ones go and `colliders` come in
   *  (revision 0: the map's own, a new run on the same map) */
  sync(object: string, revision: number, colliders: readonly Collider[]): void {
    const o = this.owned.get(object);
    if (revision === (o?.rev ?? 0)) return;
    if (o) for (const id of o.ids) this.cols[id] = null;
    this.owned.set(object, { rev: revision, ids: [] });
    for (const c of revision > 0 ? colliders : this.model.colliders.filter((q) => q.object === object)) this.add(c);
  }

  /** may a face of `role` fade at all (a collider of that role is not solid to shots)? */
  roleMayFade(role: string): boolean { return this.soft.has(role); }

  /** the class code (rules/camera.ts OBSTRUCTION_CODE) of a point drawn as `role`; `dressing`: a face with no collider */
  at(x: number, y: number, z: number, role: string, dressing: boolean): number {
    if (!dressing) {
      // a collider of its own role first; else any collider it is part of (a role drawn only, as a cut trunk's top)
      let best = -1, other = -1;
      const l = this.cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL));
      if (l) for (const id of l) {
        const c = this.cols[id];
        if (!c) continue;
        const own = c.role === role;
        if ((own ? this.code[id] <= best : this.code[id] <= other) || !inside(c, x, y, z)) continue;
        if (own) best = this.code[id]; else other = this.code[id];
      }
      if (best >= 0) return best;
      if (this.open.has(role)) return OBSTRUCTION_CODE.retract;
      if (other >= 0) return other;
    }
    for (const b of this.conceal) if (x >= b.min[0] && x <= b.max[0] && y >= b.min[1] && y <= b.max[1] && z >= b.min[2] && z <= b.max[2]) return OBSTRUCTION_CODE.conceal;
    return OBSTRUCTION_CODE.clear;
  }

  /** the class code of every vertex of a drawn mesh (`positions` xyz; `m`: its world matrix, column-major, or none) */
  classify(positions: ArrayLike<number>, role: string, dressing: boolean, m?: ArrayLike<number>): Float32Array {
    const n = positions.length / 3, out = new Float32Array(n);
    for (let v = 0; v < n; v++) {
      let x = positions[3 * v], y = positions[3 * v + 1], z = positions[3 * v + 2];
      if (m) { const X = x, Y = y, Z = z; x = m[0] * X + m[4] * Y + m[8] * Z + m[12]; y = m[1] * X + m[5] * Y + m[9] * Z + m[13]; z = m[2] * X + m[6] * Y + m[10] * Z + m[14]; }
      out[v] = this.at(x, y, z, role, dressing);
    }
    return out;
  }
}

/** is the point inside (within TOL of) the collider? A box in its own turned frame; a hull or closed mesh by its inside
 *  runs on the vertical line through the point (rigworld.ts PropIndex.has's test) */
function inside(c: Collider, x: number, y: number, z: number): boolean {
  if (c.shape === 'box') {
    const dx = x - c.centre[0], dz = z - c.centre[2], cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    const lx = dx * cs + dz * sn, lz = -dx * sn + dz * cs;
    return Math.abs(lx) <= c.half[0] + TOL && Math.abs(y - c.centre[1]) <= c.half[1] + TOL && Math.abs(lz) <= c.half[2] + TOL;
  }
  if (c.shape === 'hull' || c.shape === 'trimesh') {
    for (const [lo, hi] of insideRuns(c.positions, c.indices, x, z)) if (y >= lo - TOL && y <= hi + TOL) return true;
    // a vertex on a near-vertical face: the line through it may miss the shape by a hair; look a little inside
    for (const [ox, oz] of [[TOL, 0], [-TOL, 0], [0, TOL], [0, -TOL]]) for (const [lo, hi] of insideRuns(c.positions, c.indices, x + ox, z + oz)) if (y >= lo - TOL && y <= hi + TOL) return true;
  }
  return false;
}
