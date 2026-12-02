// The mesh world (task G1a; docs/OVERHAUL_3D.md "Migration rules": rules.world.source = 'mesh'; ROADMAP D15): the
// sim's WorldQuery on a generated WorldModel (src/world/gen), with no tile map. Valid only on the 3D stack (both flags:
// is3D): the run's physics bridge builds its Rapier world from this model and the navigation bridge its navmeshes, and
// worldOf returns the navigation seam over this world as on the tile 3D stack.
//
// Answers:
//   heights      Rapier's support for what stops a body (liquids at their surface, as on the tile model: D15, F25), from
//                one step over the feet down; GROUND reads from the bounds' top down (the highest surface)
//   liquids      the model's liquid volumes with the tile model's rule: contact within rules.hazards.contact of the
//                surface, never through a bed (no depth rule until I4: Q9's wade, swim and dive are I4's)
//   bodies       the partner on the character controller (World.mover); point probes, fits and the footprint move on
//                Rapier sweeps and overlaps; no wall-top crossing (R1b's `over` has no driver before R6d)
//   rays         the physics bridge's, as the tile World's ray members on the flag
//   navigation   the navigation seam answers it (the navmesh); this world's own members are inert fallbacks
// Tile extensions (TileExt) are inert: no surface states that spread (every cell is stone to CellField, so nothing burns
// or freezes), no prop overlay (breakables never break), no tide, no vents, no habitat meta. That is D15's inert list
// at the cutover: the tall grass's burning, the breakable and the timed-hazard stations wait for I4. The throwables are
// the model's `body` markers on a synthetic grid the size of the plan (seedBodies reads ArenaMap.throwables).
import type { WorldModel } from '../world/model';
import type { GenReport } from '../world/gen';
import { SK, SK_WORLD, RayHit } from '../world/sight';
import { T, type ArenaMap } from '../world/tiles';
import type { BiomeDef } from '../rules/stages';
import type { Rules } from '../rules/defaults';
import { CellField } from './cells';
import type { PhysicsBridge } from './physseam';
import type { PhysicsWorld } from '../physics/world';
import { GROUND, type BodyMover, type NavGoal, type RefY, type TileExt, type WorldQuery } from './worldquery';

/** what the physics and navigation bridges build a mesh world's runtime structures from */
export interface MeshSource {
  model: WorldModel;
  /** every collider's SK kind, by index (the report's world kinds) */
  kinds: Uint8Array;
}

const SK_OF = { terrain: SK.terrain, wall: SK.wall, deck: SK.deck } as const;

/** a synthetic ArenaMap over the plan: all stone (inert to CellField), the throwables from the model's body markers */
function inertMap(model: WorldModel, side: number, half: number): ArenaMap {
  const n = side * side;
  const throwables: [number, number][] = model.markers.filter((m) => m.kind === 'body').map((m) => [Math.round(m.position[0] + half - 0.5), Math.round(m.position[2] + half - 0.5)]);
  const spawn = model.markers.find((m) => m.kind === 'spawn')!.position;
  const st: [number, number] = [Math.round(spawn[0] + half - 0.5), Math.round(spawn[2] + half - 0.5)];
  return {
    id: model.meta.id, name: model.meta.name, w: side, h: side,
    terrain: new Uint8Array(n).fill(T.stone), elev: new Float32Array(n), stairs: new Uint8Array(n), dots: new Uint8Array(n),
    ledge: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), props: [],
    spawn: st, bossSpot: st, chestSpots: [], landmarks: [], throwables,
  };
}

/** The tile extensions of a mesh world: inert (see the header) */
export class MeshTiles implements TileExt {
  readonly w: number; readonly h: number; readonly half: number;
  readonly map: ArenaMap;
  readonly cells: CellField;
  readonly los = true;
  readonly hazards: boolean;
  readonly geoGen = 0;
  readonly over = null;
  readonly burnCost: number;
  readonly propField = null;
  readonly tide = null;
  readonly tideHigh = false;
  readonly hab = null;
  readonly hazard = null;
  constructor(private readonly owner: MeshWorld, rules: Rules, readonly biome: BiomeDef, readonly mesh: MeshSource) {
    const b = mesh.model.bounds, ext = Math.max(-b.min[0], b.max[0], -b.min[2], b.max[2]);
    this.half = Math.ceil(ext); this.w = this.h = 2 * this.half;
    this.map = inertMap(mesh.model, this.w, this.half);
    this.cells = new CellField(this.map);
    this.hazards = rules.hazards.enabled;
    this.burnCost = Math.max(1, Math.round(rules.caps.burnNavCost));
  }
  tile(x: number, z: number): number {
    const i = Math.floor(x + this.half), j = Math.floor(z + this.half);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
  node(x: number, z: number): number { return this.tile(x, z); }
  habitatAt(): number { return 0; }
  /** a wall in the column at standing height over the ground there */
  solid(x: number, z: number): boolean { return this.owner.columnSolid(x, z); }
  wallAt(x: number, z: number): boolean { return this.owner.columnSolid(x, z); }
  waterAt(x: number, z: number): number { const v = this.owner.liquidVolumeAt(x, z); return v ? v.level! : -Infinity; }
  shore(): [number, number] | null { return null; }
  isVoid(): boolean { return false; }
  burningAt(): boolean { return false; }
  refreshNav(): void {}
  refreshFlow(): void {}
  setBlock(): void {}
  reachableCount(): number { return 0; }
  setTide(): void {}
  tidalAt(): boolean { return false; }
  hazardAt(): boolean { return false; }
}

const HIT = new RayHit();

/** The sim's world on a generated model (rules.world.source 'mesh'). */
export class MeshWorld implements WorldQuery {
  readonly tiles: MeshTiles;
  readonly bound: number;
  readonly killY: number;
  readonly spawn: [number, number];
  readonly anchors: [number, number][] = [];
  private readonly step: number;
  private readonly top: number;
  private readonly liquids: WorldModel['volumes'];
  constructor(rules: Rules, readonly model: WorldModel, readonly report: GenReport, biome: BiomeDef, readonly physics: PhysicsBridge) {
    this.tiles = new MeshTiles(this, rules, biome, { model, kinds: Uint8Array.from(report.worldKinds, (k) => SK_OF[k]) });
    const b = model.bounds;
    this.bound = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2 - 0.5;
    this.top = b.max[1];
    this.step = rules.player.stepHeight;
    this.liquids = model.volumes.filter((v) => v.kind === 'liquid');
    let low = Infinity;
    for (const s of model.spaces) low = Math.min(low, s.floor);
    this.killY = rules.hazards.enabled ? (low === Infinity ? 0 : low) - rules.hazards.killDepth : -Infinity;
    const sp = model.markers.find((m) => m.kind === 'spawn');
    if (!sp) throw new Error(`meshworld: ${model.meta.id} has no spawn marker`);
    this.spawn = [sp.position[0], sp.position[2]];
  }
  private get P(): PhysicsWorld { return this.physics.worldFor(this); }

  // ---- the page's reads (task G1b, ROADMAP F147): what the page renderer and the HUD read off a tile World (the run's
  // ctx.world), answered on the mesh. No sim system calls them (the sim reads worldOf: tests/worldseam.test.ts); they
  // never change the run. The tile-only reads answer inert: no surface states, no prop overlay, no habitat
  get map(): ArenaMap { return this.tiles.map; }
  get biome(): BiomeDef { return this.tiles.biome; }
  get half(): number { return this.tiles.half; }
  get hazards(): boolean { return this.tiles.hazards; }
  get cells(): CellField { return this.tiles.cells; }
  readonly propField = null;
  readonly hab = null;
  /** the surface under (x, z): from `ref` (feet, a shot) down when given, else the highest one */
  height(x: number, z: number, ref?: number): number { return this.surfaceAt(x, ref === undefined ? GROUND : ref, z); }
  /** the support under feet at `ref`, or −Infinity (World.support) */
  support(x: number, z: number, ref?: number): number { return this.supportAt(x, ref === undefined ? GROUND : ref, z); }
  /** inside a concealment volume's plan (the tall grass: the page draws the sprite in it, as on the tile range) */
  inTallGrass(x: number, z: number): boolean {
    for (const v of this.model.volumes) if (v.kind === 'concealment' && x >= v.box.min[0] && x < v.box.max[0] && z >= v.box.min[2] && z < v.box.max[2]) return true;
    return false;
  }

  /** the liquid volume over (x, z), or null */
  liquidVolumeAt(x: number, z: number): WorldModel['volumes'][number] | null {
    for (const v of this.liquids) if (x >= v.box.min[0] && x < v.box.max[0] && z >= v.box.min[2] && z < v.box.max[2]) return v;
    return null;
  }
  /** a body-stopping solid in the column from a step over the ground to 1.6 m over it (TileExt.solid's meaning) */
  columnSolid(x: number, z: number): boolean {
    const g = this.surfaceAt(x, GROUND, z);
    return this.P.bodyOverlap(x, g + this.step + 0.05, g + 1.6, z, 0.01) > 0;
  }

  // ---- support and medium
  surfaceAt(x: number, y: RefY, z: number): number {
    const s = this.supportAt(x, y, z);
    return s === -Infinity ? this.model.bounds.min[1] : s;
  }
  supportAt(x: number, y: RefY, z: number): number {
    return y === undefined ? this.P.bodySupportBelow(x, this.top, z, 1e3) : this.P.bodySupportBelow(x, y + this.step, z, 1e3);
  }
  liquidContact(x: number, y: number, z: number, contact: number): number {
    const v = this.liquidVolumeAt(x, z);
    if (!v || y > v.level! + contact || y < v.box.min[1] - contact) return 0;
    return v.element === 'blaze' ? 2 : 1;
  }
  headroomOver(x: number, y: number, z: number, r: number): number {
    const hh = 0.05, oy = y + this.step + hh;
    return this.P.bodySweep(x, oy, z, 0, 1, 0, 64, Math.max(0.01, r - 0.02), hh, HIT) ? oy + HIT.t + hh : Infinity;
  }

  // ---- bodies
  moveFootprint(x: number, y: number, z: number, dx: number, dz: number, step: number, r: number, out: [number, number], _stop?: (x: number, z: number) => boolean, tall?: number): void {
    const L = Math.sqrt(dx * dx + dz * dz);
    out[0] = x; out[1] = z;
    if (!(L > 1e-9)) return;
    const y0 = y + step + 0.01, y1 = y + (tall !== undefined && tall > step + 0.06 ? tall : step + 0.06), hh = (y1 - y0) / 2, cy = y0 + hh, rr = Math.max(0.01, r - 0.01);
    const P = this.P;
    if (!P.bodySweep(x, cy, z, dx / L, 0, dz / L, L, rr, hh, HIT, true)) { out[0] = x + dx; out[1] = z + dz; return; }
    const t = Math.max(0, HIT.t - 1e-3);
    let nx = x + (dx / L) * t, nz = z + (dz / L) * t;
    // one slide along each axis with what is left
    const rx = dx - (nx - x), rz = dz - (nz - z);
    if (Math.abs(rx) > 1e-9 && !P.bodySweep(nx, cy, nz, Math.sign(rx), 0, 0, Math.abs(rx), rr, hh, HIT, true)) nx += rx;
    if (Math.abs(rz) > 1e-9 && !P.bodySweep(nx, cy, nz, 0, 0, Math.sign(rz), Math.abs(rz), rr, hh, HIT, true)) nz += rz;
    out[0] = nx; out[1] = nz;
  }
  solidFor(x: number, y: number, z: number, step: number, tall?: number): boolean {
    const y0 = y + step + 1e-3, y1 = tall !== undefined && y + tall > y0 + 0.05 ? y + tall : y0 + 0.05;
    return this.P.bodyOverlap(x, y0, y1, z, 0.01) > 0;
  }
  blockedFor(x: number, y: number, z: number, step: number, tall?: number): boolean {
    if (this.solidFor(x, y, z, step, tall)) return true;
    const s = this.P.bodySupportBelow(x, y + step, z);
    if (s === -Infinity || s < this.killY) return true;
    return this.P.liquidAt(x, s - 1e-3, z) !== 0;
  }
  fitsAt(x: number, y: number, z: number, r: number, step = 0.6, tall?: number): boolean {
    return this.P.bodyOverlap(x, y + step + 1e-3, y + (tall ?? step + 0.4), z, Math.max(0.01, r - 0.01)) === 0;
  }
  topBelow(): number { return -Infinity; }
  insideRock(x: number, y: number, z: number): boolean { return this.P.bodyOverlap(x, y + 0.2, y + 0.4, z, 0.01) > 0; }
  get mover(): BodyMover | null { return this.physics.moverFor(this); }

  // ---- rays (the physics bridge's, as the tile World's ray members on the flag)
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number, mask: number, hit: RayHit, r?: number, h?: number, flags?: number): boolean {
    return this.physics.castWorld(this, ox, oy, oz, dx, dy, dz, maxT, r ?? 0, h ?? 0, mask, flags ?? 0, hit);
  }
  segmentClear(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mask?: number, flags?: number): boolean {
    return this.physics.segmentClear(this, x0, y0, z0, x1, y1, z1, mask ?? SK_WORLD, flags ?? 0);
  }
  solidAt(x: number, y: number, z: number, mask?: number, flags?: number): number { return this.physics.solidAt(this, x, y, z, mask ?? SK_WORLD, flags ?? 0); }
  sight(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean { return this.physics.sight(this, x0, y0, z0, x1, y1, z1); }

  // ---- navigation: the navigation seam's (sim/navseam.ts); these are inert fallbacks it may call
  walkableAt(x: number, y: RefY, z: number): boolean {
    const s = this.supportAt(x, y, z);
    return s !== -Infinity && this.P.liquidAt(x, s - 1e-3, z) === 0;
  }
  nearestWalkableAt(x: number, _y: RefY, z: number): [number, number] { return [x, z]; }
  place(x: number, _y: RefY, z: number): [number, number] { return [x, z]; }
  setNavGoal(): void {}
  navDir(_g: NavGoal, _x: number, _y: RefY, _z: number, out: [number, number]): -1 | 0 | 1 { out[0] = out[1] = 0; return 0; }
  navReached(): boolean { return false; }
  navDist(): number { return Infinity; }
}
