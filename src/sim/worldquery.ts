// The sim's world seam (task WS; decisions in docs/OVERHAUL_3D.md "World seam"). Every sim system asks the world its
// questions through WorldQuery: at a 3D point, y up, metres, (x, y, z) argument order. Since X1b-3 one world implements
// it: the mesh world (sim/meshworld.ts), a generated WorldModel on Rapier (the physics bridge, sim/physseam.ts), with
// the navigation seam (sim/navseam.ts) over it answering navigation, placement and the point probes from the navmesh.
//
// Systems read the world only through worldOf(ctx), the one swap point (tests/worldseam.test.ts enforces it, and that no
// sim file outside the allow-list names the MeshWorld type). The actor queries (sim/spatial.ts sweeps and overlaps) ask
// the physics bridge for their world half.
//
// Beside the questions, the seam carries what the run's world is built from (`mesh`: the model and each collider's
// world kind, which the physics and navigation bridges build from) and the ground grid of surface states (`cells`,
// sim/cells.ts: wet ground, ice, brambles, rubble; the tile extensions that X1b-3 deleted kept it under W.tiles).

import type { RayHit } from '../world/sight';
import type { CellField } from './cells';
import type { WorldModel } from '../world/model';

/** The explicit "no reference height" argument. A call that passes it is a column question (the highest surface at
 *  (x, z)); every one is visible at its call site so a later task can give it a real y (ROADMAP F30, G2a). */
export const GROUND = undefined;
/** a reference height, or GROUND */
export type RefY = number | typeof GROUND;

/** navigation goals: the player's field */
export type NavGoal = 'player';

/** what the physics and navigation bridges build a run's world from */
export interface MeshSource {
  readonly model: WorldModel;
  /** every collider's SK kind, by index (the generator report's world kinds) */
  readonly kinds: Uint8Array;
  /** SH4: each shape object's walkable triangles in navInput (the generator report's objectNav); absent: none */
  readonly objectNav?: Readonly<Record<string, [number, number]>>;
}

export interface WorldQuery {
  // ---- frame and markers -------------------------------------------------------------------------------------------
  /** |x| and |z| stay within this */
  readonly bound: number;
  /** an actor below this height has fallen out of the world */
  readonly killY: number;
  /** where the trainer starts (x, z) */
  readonly spawn: [number, number];
  /** where enemies enter (cave mouths, forest gates, tunnels), (x, z) */
  readonly anchors: [number, number][];
  /** the model the run plays and its colliders' kinds (the physics and navigation bridges build from it; its markers
   *  place the training targets and the Hold) */
  readonly mesh: MeshSource;
  /** the ground grid of surface states (sim/cells.ts) */
  readonly cells: CellField;

  // ---- support and medium ------------------------------------------------------------------------------------------
  /** the surface a body with its feet at y stands on at (x, z), or lands on */
  surfaceAt(x: number, y: RefY, z: number): number;
  /** as surfaceAt, but -Infinity where nothing supports feet at y (open air) */
  supportAt(x: number, y: RefY, z: number): number;
  /** the liquid feet at y are in contact with: 0 none, 1 water, 2 lava (`contact`: how far above the surface counts) */
  liquidContact(x: number, y: number, z: number, contact: number): number;
  /** the surface of the liquid over (x, z), -Infinity where there is none */
  liquidLevel(x: number, z: number): number;
  /** the lowest ceiling over a footprint of radius r above feet at y, Infinity where there is none */
  headroomOver(x: number, y: number, z: number, r: number): number;
  /** a body-stopping solid in the column at (x, z), from a step over the ground there to standing height */
  columnSolid(x: number, z: number): boolean;

  // ---- bodies ------------------------------------------------------------------------------------------------------
  /** move a footprint of radius r, feet at y, by (dx, dz) with step height `step`, into out (`tall`: the body's
   *  height; `stop` and `over` are not read: no wall-top crossing before R6d) */
  moveFootprint(x: number, y: number, z: number, dx: number, dz: number, step: number, r: number, out: [number, number],
    stop?: (x: number, z: number) => boolean, tall?: number, over?: boolean): void;
  /** solid geometry in the way of feet at y at (x, z): walls, faces higher than `step`, slabs a head would hit */
  solidFor(x: number, y: number, z: number, step: number, tall?: number, over?: boolean): boolean;
  /** solidFor, or ground not to be walked into on one's own (open liquid, open air) */
  blockedFor(x: number, y: number, z: number, step: number, tall?: number, over?: boolean): boolean;
  /** does a footprint of radius r stand clear at (x, z) with its feet at y? (step default 0.6) */
  fitsAt(x: number, y: number, z: number, r: number, step?: number, tall?: number, over?: boolean): boolean;
  /** R1b: the highest crossable top under a footprint of radius r that feet at y are at or above, -Infinity where there
   *  is none (the mesh world has none before R6d) */
  topBelow(x: number, y: number, z: number, r: number): number;
  /** R1b: is a body with its feet at y inside rock? */
  insideRock(x: number, y: number, z: number, over?: boolean): boolean;
  /** I1b: the character controller a partner's body moves through (sim/physseam.ts PhysicsMover; docs/LOCOMOTION.md
   *  "Resolvers"). Enemies and bodies never ask it (I1c) */
  readonly mover: BodyMover;

  // ---- rays (on the physics bridge; the actor sweeps and overlaps stay in spatial.ts) ------------------------------
  /** first world contact along o + d·t, 0 ≤ t ≤ maxT */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, mask: number, hit: RayHit,
    r?: number, h?: number, flags?: number): boolean;
  /** is the open segment clear of the world kinds in mask? */
  segmentClear(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mask?: number, flags?: number): boolean;
  /** the solid kind at a point, 0 where open */
  solidAt(x: number, y: number, z: number, mask?: number, flags?: number): number;
  /** enemy line of sight: the exact segment, every wall solid and foliage solid */
  sight(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean;

  // ---- navigation and placement ------------------------------------------------------------------------------------
  /** ground walkers can stand here and reach the player from here */
  walkableAt(x: number, y: RefY, z: number): boolean;
  /** the nearest walkable point to (x, z) */
  nearestWalkableAt(x: number, y: RefY, z: number): [number, number];
  /** where a body of footprint r is put down near (x, z) (spawn, relocation, rescue); `wide` routes on the wide group,
   *  `reach` (default true) keeps it on ground the player's field reaches */
  place(x: number, y: RefY, z: number, r: number, wide: boolean, reach?: boolean, tall?: number): [number, number];
  /** the player moved: navigation toward the player follows */
  setNavGoal(x: number, y: RefY, z: number): void;
  /** unit steering toward a goal into out: 1 a direction, 0 none (steer straight, or no route for a narrow agent), -1
   *  hold (a wide agent with no route). `wide`: footprint ≥ heavyRadius; `diag`: footprint under DIAG_R; `tall`: height */
  navDir(goal: NavGoal, x: number, y: RefY, z: number, out: [number, number], wide?: boolean, diag?: boolean, tall?: number): -1 | 0 | 1;
  /** wide agents: is (x, z) on the player's wide field (a route to the player, and back)? */
  navReached(goal: 'player', x: number, y: RefY, z: number, diag?: boolean, tall?: number): boolean;
  /** route length to the player (m), Infinity where there is none */
  navDist(goal: 'player', x: number, y: RefY, z: number): number;
}

/** what worldOf asks for the navigation seam (sim/navseam.ts NavBridge) */
export interface SeamSwap { seamFor(w: WorldQuery): WorldQuery }

/** I1b: one tick's move of a body through the character controller (physics/controller.ts CharacterMove): feet and the
 *  desired translation in, where it ends and what it met out. Caller-owned scratch */
export interface BodyMove {
  x: number; y: number; z: number;
  dx: number; dy: number; dz: number;
  /** footprint radius; the body's height on every map (ROADMAP F72: required, no size-class fallback) */
  r: number; h: number;
  /** m: the rise the step rule may climb (0: none) */
  stepUp: number;
  /** supported at the start of the tick and not taking off */
  supported: boolean;
  onGround: boolean; ceiling: boolean; stepped: boolean;
  /** out (task TW1): a ledge's edge held the falling body this tick, the roll-off at its most per tick
   *  (rules.physics.controller.step.rollOff): its fall this tick is all it fell */
  held?: boolean;
  /** the ledge rule (D30, src/rules/traversal.ts LedgeRule) as the controller reads it: the planar wish this tick (a
   *  unit vector, or 0), the highest caught edge above the feet ridden onto (m; 0 or absent: never, the roll-off) and
   *  the least cosine between the wish and the direction to the edge */
  wx?: number; wz?: number; catchRise?: number; catchIntent?: number;
}

/** I1b: the character controller's resolver (sim/physseam.ts PhysicsMover) */
export interface BodyMover { move(io: BodyMove): void }

/** The one way sim systems reach the world: the navigation seam (sim/navseam.ts) over the run's mesh world. Hoist it
 *  once per function, at entry or before the first loop, never inside a loop body. */
export function worldOf(ctx: { readonly world: WorldQuery; readonly nav: SeamSwap }): WorldQuery {
  return ctx.nav.seamFor(ctx.world);
}
