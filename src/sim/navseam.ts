// The sim's navigation bridge (task I3; docs/OVERHAUL_3D.md "Navigation (I3)", "Actors (I1c)"): the seam's navigation
// members (setNavGoal, navDir, navReached, navDist), its placement and its point probes answer from src/nav's navmeshes
// and the physics bridge. worldOf returns the NavSeam over the run's mesh world; every other member is forwarded.
//
// The navmeshes are built from the run's generated model (WorldQuery.mesh) at map entry, with drop links checked on
// Rapier (I1c). A shape object's run-time change (task SH4, sim/objects.ts) rebuilds the tiles it touches from a queue,
// one width group's tile or graph a tick; the drop checks' answers are kept until a change reaches them
// (invalidateDrops). The other run-time changes are I4's (D15).
//
// The seam's answers (agents by width group: wide ? (diag ? large : xl) : narrow; `tall` is not read, each group has one
// agent height, rules.nav.groups):
//   setNavGoal   the player's point; each group's player field is recomputed when the player's polygon changes
//   navDir       corridor following along the field: 1 with the direction to the first corner; 0 on the goal's
//                polygon (straight is clear); no route: 0 for a narrow agent, -1 (hold) for a wide one
//   navReached   on a polygon of the agent's group the player's field reaches
//   navDist      the narrow group's route length to the player (m), Infinity where there is none
//
// Ownership: the bridge owns its NavWorld; reset() and dispose() free it (sim/run.ts disposeRun, map changes).

import { NavWorld, type DropOptions } from '../nav/world';
import { NONE } from '../nav/graph';
import { DIAG_R } from '../rules/sizing';
import type { PhysicsBridge } from './physseam';
import type { PhysicsWorld } from '../physics/world';
import { recast, recastReady } from '../nav/recast';
import type { Rules } from '../rules/defaults';
import { RayHit } from '../world/sight';
import type { MeshSource, NavGoal, RefY, WorldQuery } from './worldquery';

/** group index by agent (the NavWorld's ascending-height order: narrow, large, xl) */
const groupOf = (wide: boolean | undefined, diag: boolean | undefined) => (wide ? (diag ? 1 : 2) : 0);

/** The bridge every run carries (SimContext.nav). */
export class NavBridge {
  /** `phys`, the run's physics bridge: the graphs carry drop links checked on Rapier, and the seam's placement and
   *  probes answer from the navmesh and Rapier (I1c) */
  constructor(readonly rules: Rules, readonly phys: PhysicsBridge) {
    if (!recastReady()) recast(); // throws the init message: recast-navigation loads once, asynchronously, before createRun
  }
  /** the physics world of world w */
  physFor(w: WorldQuery): PhysicsWorld { return this.phys.worldFor(w); }
  /** I1c: drop candidates checked, and refused by the check (map entry) */
  dropChecks = 0; dropRefused = 0;
  private readonly hit = new RayHit();

  /** I1c: the drop options of a build over world w. A candidate is kept when its fall path is clear for the group's
   *  agent (its radius, 2 cm under, and height): a sweep straight out from the edge at the top floor plus
   *  rules.nav.drops.lift, then straight down onto the landing floor, met first there; and no liquid at the landing */
  private dropOptions(w: WorldQuery): DropOptions {
    const R = this.rules.nav, D = R.drops, H = this.hit;
    const agents = [R.groups.narrow.radius, R.groups.large.radius, R.groups.xl.radius].map((r) => r * R.cs);
    const heights = [R.groups.narrow.height, R.groups.large.height, R.groups.xl.height].map((h) => h * R.ch);
    return {
      rules: D,
      check: (g, x0, y0, z0, nx, nz, d, y1) => {
        // SH4: a check's answer depends only on its arguments and the world's colliders, so an answer is kept until a
        // shape object changes within its reach (invalidateDrops); a graph read again after a change checks only the
        // candidates the change can affect
        const key = `${g}|${x0}|${y0}|${z0}|${nx}|${nz}|${d}|${y1}`, kept = this.dropCache.get(key);
        if (kept) { this.dropCached++; return kept.ok; }
        this.dropChecks++;
        const P = this.physFor(w);
        const r = agents[g] - 0.02, hh = (heights[g] - D.lift) / 2, cy = y0 + D.lift + hh;
        const x1 = x0 + nx * d, z1 = z0 + nz * d, fall = y0 + D.lift - y1;
        const ok = !P.bodySweep(x0, cy, z0, nx, 0, nz, d, r, hh, H)
          && (!P.bodySweep(x1, cy, z1, 0, -1, 0, fall + 0.05, r, hh, H) || H.t >= fall - 0.05)
          && P.liquidAt(x1, y1 + 0.01, z1) === 0;
        if (!ok) this.dropRefused++;
        this.dropCache.set(key, { ok, box: [Math.min(x0, x1) - r, Math.min(z0, z1) - r, Math.max(x0, x1) + r, Math.max(z0, z1) + r] });
        return ok;
      },
    };
  }
  /** SH4: drop checks answered from the cache, and the cache (each answer with the plan box its sweeps reach) */
  dropCached = 0;
  private dropCache = new Map<string, { ok: boolean; box: [number, number, number, number] }>();
  /** SH4: forget the drop checks whose sweeps reach any of the plan rectangles (a shape object changed there; m) */
  invalidateDrops(rects: readonly { x0: number; z0: number; x1: number; z1: number }[]): void {
    const M = 0.05;
    for (const [k, v] of this.dropCache) if (rects.some((r) => v.box[2] >= r.x0 - M && v.box[0] <= r.x1 + M && v.box[3] >= r.z0 - M && v.box[1] <= r.z1 + M)) this.dropCache.delete(k);
  }
  /** the current map's navigation (null until the first query, and after reset or dispose) */
  nav: NavWorld | null = null;
  private M: MeshSource | null = null;
  private seam: NavSeam | null = null;
  private base: WorldQuery | null = null;
  /** the player's point (the 'player' goal) */
  px = 0; py: RefY = undefined; pz = 0;
  /** full builds (map entries) */
  builds = 0;
  /** a profiling clock (perf-sim sets it): time spent in navigation, builds included; never in the output */
  static clock: (() => number) | null = null;
  /** ms in navigation (with the clock), and each full build's time */
  ms = 0; buildMs: number[] = [];
  /** I1c: ms in the enemy moves (sim/enemy3d.ts, with the clock; its Rapier queries are in physics' share too) */
  actorMs = 0;
  /** what the seam answered: navDir by result, the 1s that turned more than 30° off the straight line to the goal,
   *  navReached and navDist calls (tests/navseam.test.ts reads them) */
  answers = { dir1: 0, dir0: 0, dirHold: 0, turned: 0, reached: 0, dist: 0 };

  /** the navigation of world w, built once per map (its model's navmeshes) */
  navFor(w: WorldQuery): NavWorld {
    const m = w.mesh;
    if (m !== this.M || !this.nav) {
      this.nav?.dispose(); this.dropCache.clear();
      const t0 = NavBridge.clock ? NavBridge.clock() : 0;
      this.nav = NavWorld.build(m.model, this.rules, [], this.dropOptions(w));
      if (NavBridge.clock) this.buildMs.push(NavBridge.clock() - t0);
      this.M = m;
      this.builds++;
    }
    return this.nav;
  }

  /** the WorldQuery the systems see over w (worldOf) */
  seamFor(w: WorldQuery): WorldQuery {
    if (w !== this.base || !this.seam) { this.seam = new NavSeam(w, this); this.base = w; }
    return this.seam;
  }

  /** the player's field for group g (null where the goal has no polygon near it) */
  fieldOf(w: WorldQuery, _goal: NavGoal, g: number) {
    const N = this.navFor(w), R = this.rules.nav;
    return N.field(g, 'player', this.px, this.py, this.pz, R.goalSnap);
  }

  /**
   * ROADMAP F2 on the navmesh: where a body in a liquid it is not safe in heads for (hazards.ts). The nearest point
   * within rules.nav.shoreReach of its group's navmesh that the player's field reaches (so never a pocket), its floor
   * within the layer tolerance of the body's feet. Bounded: NavGraph.nearest reads at most
   * (2 * ceil(shoreReach / 2) + 1)² = 289 locate buckets (shoreReach 16 m). Null when there is none.
   */
  shoreFor(w: WorldQuery, x: number, y: number, z: number, wide: boolean, diag: boolean): [number, number] | null {
    const t0 = NavBridge.clock ? NavBridge.clock() : 0, g = groupOf(wide, diag), F = this.fieldOf(w, 'player', g), P = this.shorePt;
    const found = this.nav!.nearestReached(g, F, x, y, z, this.rules.nav.shoreReach, P);
    this.shoreSearches++;
    if (NavBridge.clock) this.ms += NavBridge.clock() - t0;
    return found ? [P[0], P[2]] : null;
  }
  private shorePt = new Float64Array(3);
  /** shore searches answered (perf-sim and the F2 test count them) */
  shoreSearches = 0;

  /** solidFor on Rapier: a body-stopping collider in the column of radius 1 cm from feet + step (+1 mm) to the head */
  solid3(w: WorldQuery, x: number, y: number, z: number, step: number, tall?: number): boolean {
    const y0 = y + step + 1e-3, y1 = tall !== undefined && y + tall > y0 + 0.05 ? y + tall : y0 + 0.05;
    return this.physFor(w).bodyOverlap(x, y0, y1, z, 0.01) > 0;
  }
  /** blockedFor on Rapier: solid3, or nothing to stand on within rules.hazards' drop below (a chasm), or a liquid there */
  blocked3(w: WorldQuery, x: number, y: number, z: number, step: number, tall?: number): boolean {
    if (this.solid3(w, x, y, z, step, tall)) return true;
    const P = this.physFor(w), s = P.bodySupportBelow(x, y + step, z);
    if (s === -Infinity || s < w.killY) return true;
    return P.liquidAt(x, s - 1e-3, z) !== 0;
  }
  /** the group of a body of footprint r (wide: navWide), the NavSeam's agent rule */
  groupOf(r: number, wide: boolean): number { return groupOf(wide, r < DIAG_R); }
  /** walkableAt on the navmesh: on a narrow polygon the player's field reaches */
  walkable3(w: WorldQuery, x: number, y: RefY, z: number): boolean {
    const F = this.fieldOf(w, 'player', 0);
    return this.nav!.reaches(0, F, x, y, z, 0);
  }
  /** place / nearestWalkableAt on the navmesh: the nearest point of group(r, wide)'s navmesh within 20 m that the
   *  player's field reaches (all of it without `reach`), its floor within the layer of the ground there; a body with a
   *  footprint must also fit (Rapier: its cylinder clear from 2 cm above the floor to its head). Falls back to the
   *  world's own answer (where it was asked) where the navmesh has none */
  place3(w: WorldQuery, x: number, y: RefY, z: number, r: number, wide: boolean, reach: boolean, tall?: number): [number, number] {
    const g = this.groupOf(r, wide), F = this.fieldOf(w, 'player', g), N = this.nav!, Pt = this.placePt;
    const feet = y === undefined ? w.surfaceAt(x, y, z) : y;
    const ok = reach && F ? N.graphs[g].nearest(x, feet, z, 20, (p) => F.cost[p] < Infinity, Pt) : N.graphs[g].nearest(x, feet, z, 20, () => true, Pt);
    this.placements++;
    if (ok === NONE) { this.placeFallbacks++; return r > 0 ? w.place(x, y, z, r, wide, reach, tall) : w.nearestWalkableAt(x, y, z); }
    if (r > 0 && this.physFor(w).bodyOverlap(Pt[0], Pt[1] + 0.02, Pt[1] + (tall ?? 1), Pt[2], r - 0.02) > 0) { this.placeFallbacks++; return w.place(x, y, z, r, wide, reach, tall); }
    return [Pt[0], Pt[2]];
  }
  private placePt = new Float64Array(3);
  /** placements answered on the navmesh, and those that fell back to the world's own answer */
  placements = 0; placeFallbacks = 0;

  /** free the navigation (a map change; the next query builds the new one) */
  reset(): void {
    this.nav?.dispose();
    this.nav = null; this.M = null; this.seam = null; this.base = null; this.dropCache.clear();
  }

  dispose(): void { this.reset(); }
}

/** A WorldQuery with its navigation members, placement and point probes on the navmesh and Rapier: every other member
 *  is forwarded unchanged. */
export class NavSeam implements WorldQuery {
  constructor(private readonly w: WorldQuery, private readonly bridge: NavBridge) {}
  get bound() { return this.w.bound; }
  get killY() { return this.w.killY; }
  get spawn() { return this.w.spawn; }
  get anchors() { return this.w.anchors; }
  get mesh() { return this.w.mesh; }
  get cells() { return this.w.cells; }
  /** I1b: the partner's character controller (the world's) */
  get mover() { return this.w.mover; }
  surfaceAt(x: number, y: RefY, z: number): number { return this.w.surfaceAt(x, y, z); }
  supportAt(x: number, y: RefY, z: number): number { return this.w.supportAt(x, y, z); }
  liquidContact(x: number, y: number, z: number, contact: number): number { return this.w.liquidContact(x, y, z, contact); }
  liquidLevel(x: number, z: number): number { return this.w.liquidLevel(x, z); }
  headroomOver(x: number, y: number, z: number, r: number): number { return this.w.headroomOver(x, y, z, r); }
  columnSolid(x: number, z: number): boolean { return this.w.columnSolid(x, z); }
  moveFootprint(x: number, y: number, z: number, dx: number, dz: number, step: number, r: number, out: [number, number], stop?: (x: number, z: number) => boolean, tall?: number, over?: boolean): void {
    this.w.moveFootprint(x, y, z, dx, dz, step, r, out, stop, tall, over);
  }
  // I1c: the point probes (the bot's, the bodies', steering's) ask Rapier. solidFor: something that stops a body in the
  // column from one step above the feet to the head (`tall`; without it a 5 cm slice over the step). blockedFor: that,
  // or no support within rules.hazards' reach below the step (open air), or a liquid at the support
  solidFor(x: number, y: number, z: number, step: number, tall?: number): boolean { return this.bridge.solid3(this.w, x, y, z, step, tall); }
  blockedFor(x: number, y: number, z: number, step: number, tall?: number): boolean { return this.bridge.blocked3(this.w, x, y, z, step, tall); }
  fitsAt(x: number, y: number, z: number, r: number, step?: number, tall?: number, over?: boolean): boolean { return this.w.fitsAt(x, y, z, r, step, tall, over); }
  topBelow(x: number, y: number, z: number, r: number): number { return this.w.topBelow(x, y, z, r); }
  insideRock(x: number, y: number, z: number, over?: boolean): boolean { return this.w.insideRock(x, y, z, over); }
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, mask: number, hit: RayHit, r?: number, h?: number, flags?: number): boolean {
    return this.w.raycast(ox, oy, oz, dx, dy, dz, maxT, mask, hit, r, h, flags);
  }
  segmentClear(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mask?: number, flags?: number): boolean { return this.w.segmentClear(x0, y0, z0, x1, y1, z1, mask, flags); }
  solidAt(x: number, y: number, z: number, mask?: number, flags?: number): number { return this.w.solidAt(x, y, z, mask, flags); }
  sight(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean { return this.w.sight(x0, y0, z0, x1, y1, z1); }
  // I1c (ROADMAP F83): placement on the navmesh. walkableAt: on a narrow polygon the player's field reaches;
  // nearestWalkableAt: the nearest such point; place: the nearest point of the body's own group's navmesh (the
  // field-reached part with `reach`), then a fit test on Rapier
  walkableAt(x: number, y: RefY, z: number): boolean { return this.bridge.walkable3(this.w, x, y, z); }
  nearestWalkableAt(x: number, y: RefY, z: number): [number, number] { return this.bridge.place3(this.w, x, y, z, 0, false, true); }
  place(x: number, y: RefY, z: number, r: number, wide: boolean, reach?: boolean, tall?: number): [number, number] {
    return this.bridge.place3(this.w, x, y, z, r, wide, reach ?? true, tall);
  }
  // ---- on the navmesh
  setNavGoal(x: number, y: RefY, z: number): void {
    this.w.setNavGoal(x, y, z);
    const B = this.bridge, t0 = NavBridge.clock ? NavBridge.clock() : 0;
    B.px = x; B.py = y; B.pz = z;
    B.navFor(this.w);
    if (NavBridge.clock) B.ms += NavBridge.clock() - t0;
  }
  navDir(goal: NavGoal, x: number, y: RefY, z: number, out: [number, number], wide?: boolean, diag?: boolean, _tall?: number): -1 | 0 | 1 {
    const B = this.bridge, t0 = NavBridge.clock ? NavBridge.clock() : 0, g = groupOf(wide, diag), F = B.fieldOf(this.w, goal, g);
    const r = B.nav!.steer(g, F, x, y, z, B.rules.nav.snap, out), A = B.answers;
    if (NavBridge.clock) B.ms += NavBridge.clock() - t0;
    if (r === 1) {
      A.dir1++;
      const gx = F!.gx - x, gz = F!.gz - z, L = Math.sqrt(gx * gx + gz * gz);
      if (L > 1e-6 && (out[0] * gx + out[1] * gz) / L < 0.866) A.turned++;
    } else if (r === 0) A.dir0++; else A.dirHold++;
    return r < 0 && !wide ? 0 : r;
  }
  navReached(_goal: 'player', x: number, y: RefY, z: number, diag?: boolean, _tall?: number): boolean {
    const B = this.bridge, g = groupOf(true, diag);
    B.answers.reached++;
    const t0 = NavBridge.clock ? NavBridge.clock() : 0, ok = B.nav!.reaches(g, B.fieldOf(this.w, 'player', g), x, y, z, B.rules.nav.reachSnap);
    if (NavBridge.clock) B.ms += NavBridge.clock() - t0;
    return ok;
  }
  navDist(_goal: 'player', x: number, y: RefY, z: number): number {
    const B = this.bridge;
    B.answers.dist++;
    const t0 = NavBridge.clock ? NavBridge.clock() : 0, d = B.nav!.distance(0, B.fieldOf(this.w, 'player', 0), x, y, z, B.rules.nav.snap);
    if (NavBridge.clock) B.ms += NavBridge.clock() - t0;
    return d;
  }
}
