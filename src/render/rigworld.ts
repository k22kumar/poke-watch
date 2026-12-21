// The 3D rig's view of the world (render/rig3d.ts RigProbe), from the sim's world seam (sim/worldquery.ts worldOf: Rapier
// and the navmesh) and the map's WorldModel. Reads, never writes (ROADMAP F31: the camera's tile reads went with I2b's
// rig, the tile World at X1b-3).
//
// What stops the lens (as today's rig, render/chaseinput.ts): terrain, walls, deck undersides, liquid surfaces and the
// map edge. Props never stop it (owner, 2026-11-18): a ray that meets one is continued past it, and the scene dissolves
// props between the lens and the Pokémon instead (render/three/worldmat.ts). A prop is a collider whose role is in
// FRAMING.lensPasses. The lens keeps FRAMING.lensClear from every solid along the six axes, as today's P1 test does.
// Task TW3's experiment camera (?camx=1, rules/camx.ts) builds its index by gameplay properties instead (PropIndex
// 'tactical'): it passes only colliders that do not stop shots, so solid cover, logs and trunks stop its lens (D61).
import { FRAMING } from '../rules/framing';
import type { SimContext } from '../sim/types';
import { worldOf, type WorldQuery } from '../sim/worldquery';
import { QF, RayHit, SK } from '../world/sight';
import type { Collider, WorldModel } from '../world/model';
import type { RigProbe } from './rig3d';
import { insideRuns } from '../world/shapes/mesh';
import { obstructionOf } from '../rules/camx';

/** the world kinds that stop the lens */
const LENS_MASK = SK.bounds | SK.wall | SK.deck | SK.terrain | SK.liquid;
/** wall props are solid only up to their top on the tile World (bare walls stay infinite), as everywhere they are drawn */
const LENS_FLAGS = QF.tops;
const CELL = 4;
/** free(): past the first metre of back-off, the search steps this far down the arm (m; task CT) */
const FAR_STEP = 0.25;
/** reach(): the shoulder's hand stops this short of a solid (m; task CT) */
const REACH_MARGIN = 0.1;

/** the props of a model (the colliders whose role the lens passes), bucketed on a CELL m grid: boxes (axis or turned)
 *  and, since SH2 (ROADMAP F165), a shape object's hulls and closed meshes */
type Prop = { kind: 'box'; c: [number, number, number]; h: [number, number, number]; cs: number; sn: number } | { kind: 'solid'; pos: Float32Array; idx: Uint32Array };
export class PropIndex {
  private readonly cells = new Map<number, number[]>();
  private readonly props: (Prop | null)[] = [];
  private readonly passes: (c: Collider) => boolean;
  /** SH4: each shape object's props (indices into props) and the revision they show */
  private readonly owned = new Map<string, { rev: number; ids: number[] }>();
  /** `roles`: the material roles the lens passes (today's rule, FRAMING.lensPasses), or 'tactical': task TW3's experiment
   *  camera, which passes a collider by its gameplay properties alone (rules/camx.ts obstructionOf): everything that does
   *  not stop shots, so walls, terrain, solid cover, logs and trunks stop the lens (D61 item 2) */
  constructor(model: WorldModel, roles: readonly string[] | 'tactical' = FRAMING.lensPasses) {
    if (roles === 'tactical') this.passes = (c) => obstructionOf(c.blocksShots, c.blocksSight) !== 'retract';
    else { const pass = new Set(roles); this.passes = (c) => pass.has(c.role); }
    for (const c of model.colliders) this.add(c);
  }
  private index(id: number, x0: number, z0: number, x1: number, z1: number) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = i * 65536 + j, l = this.cells.get(k);
        if (l) l.push(id); else this.cells.set(k, [id]);
      }
  }
  /** index a collider whose role the lens passes; its prop's index, or -1 */
  private add(c: Collider): number {
    if (!this.passes(c)) return -1;
    const id = this.props.length;
    if (c.shape === 'box') {
      const r = Math.hypot(c.half[0], c.half[2]);
      this.props.push({ kind: 'box', c: c.centre, h: c.half, cs: Math.cos(c.yaw), sn: Math.sin(c.yaw) });
      this.index(id, c.centre[0] - r, c.centre[2] - r, c.centre[0] + r, c.centre[2] + r);
    } else if (c.shape === 'hull' || (c.shape === 'trimesh' && c.closed)) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let v = 0; v < c.positions.length; v += 3) { x0 = Math.min(x0, c.positions[v]); x1 = Math.max(x1, c.positions[v]); z0 = Math.min(z0, c.positions[v + 2]); z1 = Math.max(z1, c.positions[v + 2]); }
      this.props.push({ kind: 'solid', pos: c.positions, idx: c.indices });
      this.index(id, x0, z0, x1, z1);
    } else return -1;
    if (c.object !== undefined) { let o = this.owned.get(c.object); if (!o) this.owned.set(c.object, (o = { rev: 0, ids: [] })); o.ids.push(id); }
    return id;
  }
  /** SH4 (docs/SHAPES.md 5.3 step 6): re-index each shape object whose revision moved: its old props go, its colliders
   *  now come in (the objectChanged event's revision, read off the run) */
  sync(objects: NonNullable<SimContext['objects']>): void {
    for (const rec of objects.list) {
      const o = this.owned.get(rec.id);
      if (rec.revision === (o?.rev ?? 0)) continue;
      if (o) for (const id of o.ids) this.props[id] = null;
      this.owned.set(rec.id, { rev: rec.revision, ids: [] });
      // (each collider names its object: add() files its prop under it)
      for (const c of rec.geo?.colliders ?? []) this.add(c);
    }
  }
  get size() { return this.props.filter((p) => p).length; }
  /** is the point inside (within `tol` m of) a prop? A box is tested in its own turned frame; a hull or closed mesh by its
   *  inside runs on the vertical line through the point (within `tol` in height) */
  has(x: number, y: number, z: number, tol = 0.02): boolean {
    const l = this.cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL));
    if (!l) return false;
    for (const id of l) {
      const b = this.props[id];
      if (!b) continue;
      if (b.kind === 'solid') { if (insideRuns(b.pos, b.idx, x, z).some(([lo, hi]) => y >= lo - tol && y <= hi + tol)) return true; continue; }
      // the box's own frame: the inverse of its yaw (a corner is centre + (lx cos − lz sin, lx sin + lz cos))
      const dx = x - b.c[0], dz = z - b.c[2];
      const lx = dx * b.cs + dz * b.sn, lz = -dx * b.sn + dz * b.cs;
      if (Math.abs(lx) <= b.h[0] + tol && Math.abs(y - b.c[1]) <= b.h[1] + tol && Math.abs(lz) <= b.h[2] + tol) return true;
    }
    return false;
  }
}

const HIT = new RayHit();
const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;

/** the lens probe over a world seam and its model's props */
export class RigWorld implements RigProbe {
  /** rays cast this frame (a diagnostic) */
  rays = 0;
  constructor(private W: WorldQuery, readonly props: PropIndex, private clear: number = FRAMING.lensClear) {}
  setWorld(W: WorldQuery) { this.W = W; }

  /** the first solid along the ray within len that is not a prop (props are passed), or len */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number {
    let t0 = 0, flags: number = LENS_FLAGS;
    for (let n = 0; n < 8; n++) {
      this.rays++;
      if (!this.W.raycast(ox + dx * t0, oy + dy * t0, oz + dz * t0, dx, dy, dz, len - t0, LENS_MASK, HIT, 0, 0, flags)) return len;
      const t = t0 + HIT.t;
      // a prop: carry on from just inside it, ignoring the solid that holds the start (QF.skipInitialWorld)
      if (HIT.kind === SK.wall && this.props.has(HIT.x + dx * 0.01, HIT.y + dy * 0.01, HIT.z + dz * 0.01)) { t0 = t + 0.01; flags = LENS_FLAGS | QF.skipInitialWorld; if (t0 >= len) return len; continue; }
      return t;
    }
    return t0;
  }

  /** the view the next near() tests are for (rig3d.ts compose): forward, right, up and the half-angle tangents */
  private V: number[] | null = null;
  view(f: readonly number[], r: readonly number[], u: readonly number[], tanV: number, tanH: number, near: number) {
    this.V = [f[0], f[1], f[2], r[0], r[1], r[2], u[0], u[1], u[2], tanV, tanH];
    this.clear = near;
  }

  /** Would a lens at the point clip a solid? What the clearance protects is the near plane (FRAMING.lensClear): the
   *  slice of the view between the lens and it must be empty. Tested with five rays from the lens, to the near plane's
   *  centre and its four corners (a point inside a solid fails them all). Before a view is set: the six axes, the old
   *  rig's test (render/camera.ts ChaseRig.blocked). Decided without asking (docs/RENDER3D.md "The 3D rig"): the axis
   *  test pulled the lowest eyes (0.33 m) in over any ground 3 cm higher behind them */
  near(x: number, y: number, z: number): boolean {
    const V = this.V, n = this.clear;
    if (!V) {
      for (const a of AX) if (this.ray(x, y, z, a[0], a[1], a[2], n) < n) return true;
      return false;
    }
    for (let k = 0; k < 5; k++) {
      const sv = k === 0 ? 0 : k < 3 ? 1 : -1, sh = k === 0 ? 0 : k % 2 ? 1 : -1;
      const dx = V[0] + V[6] * sv * V[9] + V[3] * sh * V[10], dy = V[1] + V[7] * sv * V[9] + V[4] * sh * V[10], dz = V[2] + V[8] * sv * V[9] + V[5] * sh * V[10];
      const L = Math.hypot(dx, dy, dz), len = n * L;
      if (this.ray(x, y, z, dx / L, dy / L, dz / L, len) < len) return true;
    }
    return false;
  }

  free(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number {
    if (!(len > 0)) return 0;
    let t = this.ray(ox, oy, oz, dx, dy, dz, len);
    if (t < len) t = Math.max(0, t - this.clear);
    // back off from a point still within the clearance of something beside it: in 5 cm steps for the first metre, then
    // in FAR_STEP steps down the rest of the arm, then bisect. (Until task CT the search stopped after 1 m and gave
    // 0: an arm running along a slope or a wall for its last metre came all the way in to the eye, however much of it
    // was clear)
    if (t > 0 && this.near(ox + dx * t, oy + dy * t, oz + dz * t)) {
      let lo = 0, hi = t, found = false, st = 0.05;
      for (let s = t - st; s > 0; s -= st) {
        if (!this.near(ox + dx * s, oy + dy * s, oz + dz * s)) { lo = s; found = true; break; }
        if (t - s >= 1) st = FAR_STEP;
      }
      if (!found) return 0;
      hi = Math.min(t, lo + st);
      for (let k = 0; k < 4; k++) { const q = (lo + hi) / 2; if (this.near(ox + dx * q, oy + dy * q, oz + dz * q)) hi = q; else lo = q; }
      t = lo;
    }
    return t;
  }

  /** the eye's reach along a ray: the first solid that is not a prop, less REACH_MARGIN (rig3d.ts RigProbe.reach) */
  reach(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number {
    if (!(len > 0)) return 0;
    const t = this.ray(ox, oy, oz, dx, dy, dz, len);
    return t < len ? Math.max(0, t - REACH_MARGIN) : len;
  }

  /** does the eye see the point: no solid that stops the lens between them (props are passed; rig3d.ts RigProbe.sees,
   *  task CE) */
  sees(ox: number, oy: number, oz: number, x: number, y: number, z: number): boolean {
    const dx = x - ox, dy = y - oy, dz = z - oz, d = Math.hypot(dx, dy, dz);
    return d < 1e-6 || this.ray(ox, oy, oz, dx / d, dy / d, dz / d, d) >= d - 1e-3;
  }

  up(ox: number, oy: number, oz: number, len: number): number {
    this.rays++;
    return this.W.raycast(ox, oy, oz, 0, 1, 0, len, LENS_MASK | SK.wall, HIT, 0, 0, LENS_FLAGS) ? HIT.t : len;
  }
}

/** a probe for this run's world (cached per model), or null while there is none */
const byModel = [new WeakMap<WorldModel, PropIndex>(), new WeakMap<WorldModel, PropIndex>()];
/** SH4: a run whose shape objects can change has its own index (the model's is shared by every run of the map) */
const byRun = [new WeakMap<object, PropIndex>(), new WeakMap<object, PropIndex>()];
/** `tactical`: task TW3's experiment camera (the lens passes by gameplay properties: PropIndex) */
export function rigWorldFor(ctx: SimContext, model: WorldModel, reuse?: RigWorld | null, tactical = false): RigWorld {
  let p: PropIndex | undefined;
  const k = tactical ? 1 : 0, make = () => new PropIndex(model, tactical ? 'tactical' : FRAMING.lensPasses);
  if (ctx.objects) {
    p = byRun[k].get(ctx.objects);
    if (!p) byRun[k].set(ctx.objects, (p = make()));
    p.sync(ctx.objects);
  } else {
    p = byModel[k].get(model);
    if (!p) byModel[k].set(model, (p = make()));
  }
  if (reuse && reuse.props === p) { reuse.setWorld(worldOf(ctx)); return reuse; }
  return new RigWorld(worldOf(ctx), p);
}
