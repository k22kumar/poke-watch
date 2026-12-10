// The mesh world (task G1a; docs/OVERHAUL_3D.md "Migration rules"; ROADMAP D15): the sim's WorldQuery on a generated
// WorldModel (src/world/gen). Since X1b-3 the only world: the run's physics bridge builds its Rapier world from this
// model and the navigation bridge its navmeshes, and worldOf returns the navigation seam over this world.
//
// Answers:
//   heights      Rapier's support for what stops a body (liquids at their surface: D15, F25), from one step over the
//                feet down; GROUND reads from the bounds' top down (the highest surface)
//   liquids      the model's liquid volumes: contact within rules.hazards.contact of the surface, never through a bed
//                (no depth rule until I4: Q9's wade, swim and dive are I4's)
//   bodies       the partner on the character controller (`mover`); point probes, fits and the footprint move on Rapier
//                sweeps and overlaps; no wall-top crossing (R1b's `over` has no driver before R6d)
//   rays         the physics bridge's
//   navigation   the navigation seam answers it (the navmesh); this world's own members are inert fallbacks
//   ground       the ground grid of surface states (sim/cells.ts): 1 m cells over the plan, all open ground
// The breakable and timed-hazard stations and the tall grass's burning are inert until I4 (D15). The throwables are the
// model's `body` markers (sim/bodies.ts seedBodies).
import type { WorldModel } from '../world/model';
import type { GenReport } from '../world/gen';
import { SK, SK_WORLD, RayHit } from '../world/sight';
import type { BiomeDef } from '../rules/stages';
import type { Rules } from '../rules/defaults';
import { CellField } from './cells';
import type { PhysicsBridge } from './physseam';
import type { PhysicsWorld } from '../physics/world';
import { GROUND, type BodyMover, type MeshSource, type NavGoal, type RefY, type WorldQuery } from './worldquery';

const SK_OF = { terrain: SK.terrain, wall: SK.wall, deck: SK.deck } as const;

/** wet ground stays wet this long (s); badlands ground dries sooner */
const WET_TIME = 30, WET_TIME_BADLANDS = 8;

const HIT = new RayHit();

/** The sim's world on a generated model. */
export class MeshWorld implements WorldQuery {
  readonly mesh: MeshSource;
  readonly cells: CellField;
  readonly bound: number;
  readonly killY: number;
  readonly spawn: [number, number];
  readonly anchors: [number, number][] = [];
  private readonly step: number;
  private readonly top: number;
  private readonly liquids: WorldModel['volumes'];
  constructor(rules: Rules, readonly model: WorldModel, readonly report: GenReport, readonly biome: BiomeDef, readonly physics: PhysicsBridge) {
    this.mesh = { model, kinds: Uint8Array.from(report.worldKinds, (k) => SK_OF[k]), objectNav: report.objectNav };
    const b = model.bounds, ext = Math.max(-b.min[0], b.max[0], -b.min[2], b.max[2]), half = Math.ceil(ext);
    this.cells = new CellField(2 * half, half, biome.id === 'badlands' ? WET_TIME_BADLANDS : WET_TIME);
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

  // ---- the page's reads (task G1b, ROADMAP F147): what the page renderer and the HUD read off the run's world. No sim
  // system calls them (the sim reads worldOf: tests/worldseam.test.ts); they never change the run
  /** the surface under (x, z): from `ref` (feet, a shot) down when given, else the highest one */
  height(x: number, z: number, ref?: number): number { return this.surfaceAt(x, ref === undefined ? GROUND : ref, z); }
  /** the support under feet at `ref`, or −Infinity */
  support(x: number, z: number, ref?: number): number { return this.supportAt(x, ref === undefined ? GROUND : ref, z); }
  /** inside a concealment volume's plan (the tall grass: the page draws the sprite in it) */
  inTallGrass(x: number, z: number): boolean {
    for (const v of this.model.volumes) if (v.kind === 'concealment' && x >= v.box.min[0] && x < v.box.max[0] && z >= v.box.min[2] && z < v.box.max[2]) return true;
    return false;
  }

  /** the liquid volume over (x, z), or null */
  liquidVolumeAt(x: number, z: number): WorldModel['volumes'][number] | null {
    for (const v of this.liquids) if (x >= v.box.min[0] && x < v.box.max[0] && z >= v.box.min[2] && z < v.box.max[2]) return v;
    return null;
  }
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
  liquidLevel(x: number, z: number): number { const v = this.liquidVolumeAt(x, z); return v ? v.level! : -Infinity; }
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
  get mover(): BodyMover { return this.physics.moverFor(this); }

  // ---- rays (the physics bridge's)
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
