// The 3D rig's view of the world (render/rig3d.ts RigProbe), from the sim's world seam (sim/worldquery.ts worldOf: the
// tile World, or Rapier with rules.physics.engine 'rapier') and the map's WorldModel. Reads, never writes; no World
// reads (ROADMAP F31: the camera's tile reads go with I2b's rig).
//
// What stops the lens (as today's rig, render/chaseinput.ts): terrain, walls, deck undersides, liquid surfaces and the
// map edge. Props never stop it (owner, 2026-11-18): a ray that meets one is continued past it, and the scene dissolves
// props between the lens and the Pokémon instead (render/three/worldmat.ts). A prop is a collider whose role is in
// FRAMING.lensPasses. The lens keeps FRAMING.lensClear from every solid along the six axes, as today's P1 test does.
import { FRAMING } from '../rules/framing';
import type { SimContext } from '../sim/types';
import { worldOf, type WorldQuery } from '../sim/worldquery';
import { QF, RayHit, SK } from '../world/sight';
import type { Collider, WorldModel } from '../world/model';
import type { RigProbe } from './rig3d';

/** the world kinds that stop the lens */
const LENS_MASK = SK.bounds | SK.wall | SK.deck | SK.terrain | SK.liquid;
/** wall props are solid only up to their top on the tile World (bare walls stay infinite), as everywhere they are drawn */
const LENS_FLAGS = QF.tops;
const CELL = 4;

/** the prop boxes of a model (the colliders whose role the lens passes), bucketed on a CELL m grid */
export class PropIndex {
  private readonly cells = new Map<number, number[]>();
  private readonly boxes: { c: [number, number, number]; h: [number, number, number]; cs: number; sn: number }[] = [];
  constructor(model: WorldModel, roles: readonly string[] = FRAMING.lensPasses) {
    const pass = new Set(roles);
    model.colliders.forEach((c: Collider) => {
      if (!pass.has(c.role) || c.shape !== 'box') return;
      const id = this.boxes.length, r = Math.hypot(c.half[0], c.half[2]);
      this.boxes.push({ c: c.centre, h: c.half, cs: Math.cos(c.yaw), sn: Math.sin(c.yaw) });
      for (let i = Math.floor((c.centre[0] - r) / CELL); i <= Math.floor((c.centre[0] + r) / CELL); i++)
        for (let j = Math.floor((c.centre[2] - r) / CELL); j <= Math.floor((c.centre[2] + r) / CELL); j++) {
          const k = i * 65536 + j, l = this.cells.get(k);
          if (l) l.push(id); else this.cells.set(k, [id]);
        }
    });
  }
  get size() { return this.boxes.length; }
  /** is the point inside (within `tol` m of) a prop box? */
  has(x: number, y: number, z: number, tol = 0.02): boolean {
    const l = this.cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL));
    if (!l) return false;
    for (const id of l) {
      const b = this.boxes[id], dx = x - b.c[0], dz = z - b.c[2];
      const lx = dx * b.cs - dz * b.sn, lz = dx * b.sn + dz * b.cs;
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
  constructor(private W: WorldQuery, readonly props: PropIndex, private clear = FRAMING.lensClear) {}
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

  /** is a lens at the point closer than the clearance to a solid along any axis? */
  near(x: number, y: number, z: number): boolean {
    for (const a of AX) if (this.ray(x, y, z, a[0], a[1], a[2], this.clear) < this.clear) return true;
    return false;
  }

  free(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number {
    if (!(len > 0)) return 0;
    let t = this.ray(ox, oy, oz, dx, dy, dz, len);
    if (t < len) t = Math.max(0, t - this.clear);
    // back off in 5 cm steps from a point still within the clearance of something beside it (at most 1 m, then bisect)
    if (t > 0 && this.near(ox + dx * t, oy + dy * t, oz + dz * t)) {
      let lo = 0, hi = t, found = false;
      for (let s = t - 0.05; s > 0 && t - s <= 1; s -= 0.05) if (!this.near(ox + dx * s, oy + dy * s, oz + dz * s)) { lo = s; found = true; break; }
      if (!found) return 0;
      hi = Math.min(t, lo + 0.05);
      for (let k = 0; k < 4; k++) { const q = (lo + hi) / 2; if (this.near(ox + dx * q, oy + dy * q, oz + dz * q)) hi = q; else lo = q; }
      t = lo;
    }
    return t;
  }

  up(ox: number, oy: number, oz: number, len: number): number {
    this.rays++;
    return this.W.raycast(ox, oy, oz, 0, 1, 0, len, LENS_MASK | SK.wall, HIT, 0, 0, LENS_FLAGS) ? HIT.t : len;
  }
}

/** a probe for this run's world (cached per model), or null while there is none */
const byModel = new WeakMap<WorldModel, PropIndex>();
export function rigWorldFor(ctx: SimContext, model: WorldModel, reuse?: RigWorld | null): RigWorld {
  let p = byModel.get(model);
  if (!p) byModel.set(model, (p = new PropIndex(model)));
  if (reuse && reuse.props === p) { reuse.setWorld(worldOf(ctx)); return reuse; }
  return new RigWorld(worldOf(ctx), p);
}
