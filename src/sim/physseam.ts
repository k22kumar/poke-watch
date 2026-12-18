// The sim's physics bridge (task I1a; docs/OVERHAUL_3D.md "World seam" Q14, "Physics"): src/physics (Rapier) answers
// the world half of every ray, sweep, line of sight and overlap sight line, and the partner's body moves through its
// character controller (PhysicsMover, the world's `mover`; physics/controller.ts; I1b). The mesh world (sim/meshworld.ts)
// holds this bridge and asks it for its heights, probes and rays; sim/spatial.ts's sweeps and overlaps call castWorld.
//
// The physics world is built from the run's generated model (WorldQuery.mesh: the model and each collider's world
// kind). Its only run-time change is a shape object's (task SH4, sim/objects.ts: PhysicsWorld.replaceColliders, with the
// shape switch on); the breakables and the other run-time geometry changes are I4's (D15).
//
// Ownership: the bridge owns its PhysicsWorld; reset() and dispose() free it (sim/run.ts disposeRun; S1 O7).

import { PhysicsWorld, STOPS } from '../physics/world';
import type { ControllerRules } from '../physics/controller';
import { defaultRules, type Rules } from '../rules/defaults';
import { rapier, rapierReady } from '../physics/rapier';
import { SK_WORLD, QF_WORLD, type RayHit } from '../world/sight';
import type { BodyMove, BodyMover, MeshSource, WorldQuery } from './worldquery';

/** a cast with Infinity as its length goes this far (m) */
const FAR = 1e4;

/** The bridge every run carries (SimContext.physics; the run's mesh world holds it too). */
export class PhysicsBridge {
  /** the controller's numbers (rules.physics.controller) */
  private readonly ctl: ControllerRules;
  constructor(rules: Rules = defaultRules) {
    if (!rapierReady()) rapier(); // throws the init message: Rapier loads once, asynchronously, before createRun
    this.ctl = rules.physics.controller;
  }
  private mover: PhysicsMover | null = null;
  private M: MeshSource | null = null;
  /** the current physics world (null until the first query, and after reset or dispose) */
  physics: PhysicsWorld | null = null;
  /** physics worlds built (map entries) */
  rebuilds = 0;

  /** the physics world of world w (the mesh world or the navigation seam over it), built at a new map */
  worldFor(w: WorldQuery): PhysicsWorld {
    // keyed by the model the world plays, not the receiver: the mesh world and the navigation seam over it share it,
    // and a build at map entry through either serves both
    const m = w.mesh;
    if (m !== this.M || !this.physics) {
      this.physics?.dispose();
      this.physics = PhysicsWorld.build(m.model, { kinds: m.kinds });
      this.rebuilds++;
      this.M = m;
    }
    return this.physics;
  }

  /** the character controller for world w (WorldQuery.mover) */
  moverFor(w: WorldQuery): BodyMover {
    if (!this.mover || this.mover.w !== w) this.mover = new PhysicsMover(this, w);
    return this.mover;
  }

  /** the controller's numbers */
  get controller(): ControllerRules { return this.ctl; }

  /** a harness check (scripts/lib/meshwalk.ts): is the capsule of a body (footprint r, height h, feet at x, y, z)
   *  shrunk by `shrink` clear of what stops bodies? */
  bodyClear(w: WorldQuery, x: number, y: number, z: number, r: number, h: number, shrink: number): boolean {
    return this.worldFor(w).characterClear(x, y, z, r, h, shrink, this.ctl);
  }

  /** segmentClear on physics (sight stops it) */
  segmentClear(w: WorldQuery, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mask: number = SK_WORLD, flags = 0): boolean {
    return this.worldFor(w).clear(x0, y0, z0, x1, y1, z1, mask & SK_WORLD, flags & QF_WORLD, STOPS.sight);
  }
  /** solidAt on physics (shots stop it) */
  solidAt(w: WorldQuery, x: number, y: number, z: number, mask: number = SK_WORLD, flags = 0): number {
    return this.worldFor(w).solidAt(x, y, z, mask & SK_WORLD, flags & QF_WORLD, STOPS.shots);
  }
  /** enemy line of sight: the exact segment (F12: the 0.5 m samples saw through wall corners), every wall infinite
   *  (no QF.tops) and foliage solid, as World.sight */
  sight(w: WorldQuery, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
    return this.worldFor(w).clear(x0, y0, z0, x1, y1, z1, SK_WORLD, 0, STOPS.sight);
  }

  /** sim/spatial.ts's world contact: the cast in (o, d, maxT, r, h) against w's physics (shots stop it) */
  castWorld(w: WorldQuery, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, r: number, h: number, mask: number, flags: number, hit: RayHit, stops: number = STOPS.shots): boolean {
    if (maxT === Infinity) maxT = FAR;
    return this.worldFor(w).cast(ox, oy, oz, dx, dy, dz, maxT, mask & SK_WORLD, flags, stops, hit, r, h);
  }

  /** the physics world's state as bytes (S1 O8; tests/physics.test.ts round-trips it) */
  snapshot(): Uint8Array {
    if (!this.physics) throw new Error('physics: no world to snapshot');
    return this.physics.snapshot();
  }

  /** replace the current physics world with one restored from `bytes` (a snapshot of the same map and geometry) */
  restore(bytes: Uint8Array): void {
    const old = this.physics;
    if (!old) throw new Error('physics: no world to restore over');
    this.physics = PhysicsWorld.restore(bytes, old);
    old.dispose();
  }

  /** free the physics world (a map change; the next query builds the new one) */
  reset(): void {
    this.physics?.dispose();
    this.physics = null; this.M = null; this.mover = null;
  }

  dispose(): void { this.reset(); }
}

/** The partner's character controller over world w's physics (WorldQuery.mover; docs/LOCOMOTION.md "Resolvers"). A
 *  body's capsule is its own height on every map (ROADMAP F72); a body that gives none takes its footprint's size class
 *  height. */
export class PhysicsMover implements BodyMover {
  private readonly io = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, r: 0, h: 0, stepUp: 0, supported: false, onGround: false, ceiling: false, stepped: false, held: false, wx: 0, wz: 0, catchRise: 0, catchIntent: 0 };
  constructor(private readonly bridge: PhysicsBridge, readonly w: WorldQuery) {}
  move(b: BodyMove): void {
    const io = this.io, B = this.bridge;
    io.x = b.x; io.y = b.y; io.z = b.z; io.dx = b.dx; io.dy = b.dy; io.dz = b.dz;
    io.r = b.r; io.h = b.h;
    io.stepUp = b.stepUp; io.supported = b.supported;
    io.wx = b.wx ?? 0; io.wz = b.wz ?? 0; io.catchRise = b.catchRise ?? 0; io.catchIntent = b.catchIntent ?? 0;
    B.worldFor(this.w).moveCharacter(io, B.controller);
    b.x = io.x; b.y = io.y; b.z = io.z; b.onGround = io.onGround; b.ceiling = io.ceiling; b.stepped = io.stepped; b.held = io.held;
  }
}
