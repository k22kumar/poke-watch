// Shape objects that change at run time (task SH4; docs/SHAPES.md 5.1–5.4, D32 item 2). The map's shape objects keep
// their identity for the whole run; a change gives one a new pose (moved, turned), a new shape (another part list or
// generator parameters), a new state (a part list per state; a state with none is gone) or removes it, without
// rebuilding the map.
//
// The command: objectChange(ctx, id, change) queues a change; step() applies the queued changes at the start of the next
// tick (a tick boundary), in object id order (several for one object in the order asked). Inside the tick, per change:
//   1 the parts   the object's parts at its new pose or shape, by build's rules (src/world/gen/objectgeom.ts); a change
//                 the map's build would refuse is refused (no change, an event with `refused`)
//   2 the carry   a Pokémon standing on the object (its support under its axis is one of the object's colliders) goes
//                 with it: moved and turned about the object's origin as the object is (rules.objects.carry); its facing
//                 never turns. Where nothing is left under it, it falls on its own next move
//   3 physics     the object's colliders replaced (PhysicsWorld.replaceColliders): every ray, sweep, support and move on
//                 this tick meets the new shape (sight and shots read the same colliders)
//   4 the push    a Pokémon the new shape overlaps goes the shortest way out: up onto the shape's top, or sideways onto
//                 ground it fits on, the nearest (rules.objects.push*)
//   5 navigation  the soup takes the object's new faces (F203: only its triangles) and the union of its old and new tiles
//                 joins the queue: per width group (narrow, large, xl) its polygons on each of those tiles, then its graph
//                 read again, one step a tick (rules.objects.navSteps) from the next tick on. A group's routes keep its old
//                 graph until its re-read: an enemy routing into a moved rock slides along it
//   6 the event   objectChanged { id, revision }: the renderer rebuilds the object's node, the camera re-indexes its props
// A static object that changes becomes interactive for the rest of the run (SHAPES 5.2; never demoted). Its floor cut
// stays (ROADMAP F299): only an interactive object's floor is whole under it.
//
// Determinism: every step is a pure function of the state and the commands: lattice poses (cells) and detmath, Rapier's
// handles reused in order, the queue in tile order, counted in ticks, never milliseconds. The state is in replayHash
// (src/sim/checksum.ts) once anything changed, so a map that never changes hashes as before.
//
// Inert with the shape switch off (rules.world.shapes): the run has no object state and objectChange refuses.
import type { SimContext } from './types';
import type { Collider, WorldObject } from '../world/model';
import type { ShapeSource } from '../world/ir';
import type { Pose } from '../world/shapes/parts';
import { mapById } from '../rules/maps';
import { envelope } from '../rules/envelope';
import { objectGeometry, irObject, type ObjectGeometry } from '../world/gen/objectgeom';
import { dcos, dsin } from '../core/detmath';
import { SK, RayHit } from '../world/sight';
import { MOVE_KINDS, STOPS, type PhysicsWorld } from '../physics/world';
import type { ChangedObject } from '../nav/world';
import { worldOf } from './worldquery';
import { partnerFootprint, partnerHeight, partnerRadius } from '../rules/sizing';

/** a change: any of a new plan position (m, rounded to the lattice), a new yaw (radians), a new shape source, a new
 *  state ('' is the base state), or removal */
export interface ObjectChange { at?: [number, number]; yaw?: number; shape?: ShapeSource; state?: string; remove?: true }

/** one object's run-time state (SHAPES 5.1) */
export interface ObjectRec {
  id: string;
  /** its category now: a static object that changed is interactive (SHAPES 5.2) */
  category: WorldObject['category'];
  /** its pose now (cells, radians) */
  pose: Pose;
  /** its state's name ('' the base), its shape source now (null: gone) */
  state: string;
  shape: ShapeSource | null;
  exists: boolean;
  /** changes applied (0: as the map started) */
  revision: number;
  /** its collider ids now (physics) */
  ids: number[];
  /** its collider ids and navInput run as the map started (navigation leaves them out once it changed) */
  cols0: number[];
  walk0: [number, number] | undefined;
  /** its geometry now, once it changed (null: as the map started) */
  geo: ObjectGeometry | null;
  /** plan bounds (m) of its colliders now: [x0, z0, x1, z1] (null: none) */
  rect: [number, number, number, number] | null;
}

/** the run's objects, its queued commands and its navigation tile queue */
export interface ObjectState {
  list: ObjectRec[];
  byId: Map<string, ObjectRec>;
  pending: { id: string; change: ObjectChange; n: number }[];
  /** navigation steps waiting, ascending (navStep: a group's tiles, then its graph read again; tile index tz × tw + tx) */
  queue: number[];
  /** counters: changes applied, refused, tiles rebuilt, Pokémon carried and pushed */
  stats: { applied: number; refused: number; tiles: number; carried: number; pushed: number };
  /** ms spent applying changes and rebuilding tiles (perf only, with a clock; never in the output) */
  ms: { change: number; tiles: number };
  /** commands asked (their order among one object's) */
  asked: number;
}

/** a profiling clock (scripts/shapechange.ts sets it); the output never reads it */
export const objectClock: { now: (() => number) | null } = { now: null };

const SK_OF = { terrain: SK.terrain, wall: SK.wall, deck: SK.deck } as const;
const HIT = new RayHit();

/** the plan bounds of colliders (m), or null for none */
function rectOf(cols: readonly Collider[]): [number, number, number, number] | null {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const c of cols) {
    if (c.shape === 'box') {
      const cs = c.yaw ? dcos(c.yaw) : 1, sn = c.yaw ? dsin(c.yaw) : 0, ex = Math.abs(c.half[0] * cs) + Math.abs(c.half[2] * sn), ez = Math.abs(c.half[0] * sn) + Math.abs(c.half[2] * cs);
      x0 = Math.min(x0, c.centre[0] - ex); x1 = Math.max(x1, c.centre[0] + ex); z0 = Math.min(z0, c.centre[2] - ez); z1 = Math.max(z1, c.centre[2] + ez);
    } else for (let v = 0; v < c.positions.length; v += 3) { x0 = Math.min(x0, c.positions[v]); x1 = Math.max(x1, c.positions[v]); z0 = Math.min(z0, c.positions[v + 2]); z1 = Math.max(z1, c.positions[v + 2]); }
  }
  return x0 <= x1 ? [x0, z0, x1, z1] : null;
}

/** the run's object state at map entry (null: the shape switch is off, or the map has no objects) */
export function initObjects(ctx: SimContext): ObjectState | null {
  const W = worldOf(ctx), M = W.mesh.model;
  if (!ctx.rules.world.shapes || !M.objects?.length) return null;
  const map = mapById(ctx.rules.world.map);
  if (!map) return null;
  const list: ObjectRec[] = M.objects.map((o) => {
    const r = irObject(map, o.id)!;
    const ids: number[] = [];
    for (let k = 0; k < o.colliders[1]; k++) ids.push(o.colliders[0] + k);
    return {
      id: o.id, category: o.category, pose: { at: [r.o.at[0], r.o.at[1]], yaw: r.o.yaw }, state: '', shape: r.o.shape, exists: true, revision: 0,
      ids, cols0: ids.slice(), walk0: W.mesh.objectNav?.[o.id], geo: null, rect: rectOf(ids.map((i) => M.colliders[i])),
    };
  });
  return { list, byId: new Map(list.map((o) => [o.id, o])), pending: [], queue: [], stats: { applied: 0, refused: 0, tiles: 0, carried: 0, pushed: 0 }, ms: { change: 0, tiles: 0 }, asked: 0 };
}

/** queue a change of object `id` for the next tick boundary (false: no such object, or the shape switch is off) */
export function objectChange(ctx: SimContext, id: string, change: ObjectChange): boolean {
  const S = ctx.objects;
  if (!S || !S.byId.has(id)) return false;
  S.pending.push({ id, change, n: S.asked++ });
  return true;
}

/** the queued changes, then this tick's turn of the tile queue (step() calls it at the start of every tick) */
export function objectTick(ctx: SimContext): void {
  const S = ctx.objects;
  if (!S || (!S.pending.length && !S.queue.length)) return;
  const clock = objectClock.now;
  if (S.pending.length) {
    const t0 = clock ? clock() : 0;
    const todo = S.pending.splice(0).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.n - b.n));
    let any = false;
    for (const c of todo) any = applyChange(ctx, S, S.byId.get(c.id)!, c.change) || any;
    if (any) { navObjects(ctx, S); forgetGroundRays(ctx); }
    if (clock) S.ms.change += clock() - t0;
    // a tick that applied a change takes no navigation step: the queue starts on the next tick (one heavy job a tick)
    if (any) return;
  }
  if (S.queue.length) {
    const t0 = clock ? clock() : 0, N = ctx.nav.navFor(worldOf(ctx));
    const T = N.tileCount;
    for (let k = 0; k < ctx.rules.objects.navSteps && S.queue.length; k++) {
      // a step's code: group × (tiles + 1) + tile, or + tiles for the group's re-read (after its tiles: navStep)
      const q = S.queue.shift()!, g = Math.floor(q / (T + 1)), t = q % (T + 1);
      if (t === T) { N.rereadGroup(g); forgetGroundRays(ctx); } else N.rebuildGroupTile(t, g);
      S.stats.tiles++;
    }
    if (clock) S.ms.tiles += clock() - t0;
  }
}

/** the enemies' kept ground rays go (sim/enemy3d.ts, the owner's ray budget: a walker reuses its last support while it
 *  stays on the same flat polygon over the same box): a change moves the boxes, and a graph read again numbers its
 *  polygons anew, so every walker casts again ("any geometry change casts again", docs/OVERHAUL_3D.md) */
function forgetGroundRays(ctx: SimContext): void { ctx.enemies.rayPoly.fill(-1); }

/** the soup of every changed object, given to navigation (F203) */
function navObjects(ctx: SimContext, S: ObjectState): void {
  const changed: ChangedObject[] = S.list.filter((o) => o.revision > 0).map((o) => ({ id: o.id, walk: o.walk0, cols: o.cols0, faces: o.geo?.walk ?? [], colliders: o.geo?.colliders ?? [] }));
  const W = worldOf(ctx);
  ctx.nav.navFor(W).setObjects(changed, W.mesh.model.bounds);
}

/** a body the change may carry or push: where it stands, its footprint radius and height, and how to move it */
interface Body { x: number; y: number; z: number; r: number; h: number; set: (x: number, y: number, z: number) => void }

function bodies(ctx: SimContext): Body[] {
  const out: Body[] = [];
  for (const P of ctx.players) {
    const r = partnerFootprint(P.species, ctx.rules) || partnerRadius(P.species, ctx.rules);
    out.push({ x: P.x, y: P.y, z: P.z, r, h: partnerHeight(P.species, ctx.rules), set: (x, y, z) => { P.x = x; P.y = y; P.z = z; } });
  }
  const E = ctx.enemies;
  for (let i = 0; i < E.hi; i++) {
    if (!E.alive[i]) continue;
    const r = E.foot[i] > 0 ? E.foot[i] : E.radius[i];
    out.push({ x: E.x[i], y: E.y[i], z: E.z[i], r, h: E.tall[i], set: (x, y, z) => { E.x[i] = x; E.y[i] = y; E.z[i] = z; } });
  }
  return out;
}

/** apply one change to object o (false: refused or nothing changed) */
function applyChange(ctx: SimContext, S: ObjectState, o: ObjectRec, ch: ObjectChange): boolean {
  const map = mapById(ctx.rules.world.map)!, E = envelope(ctx.rules), base = irObject(map, o.id)!.o;
  const PER = Math.round(1 / E.lattice);
  // the new pose, state and shape source
  const pose: Pose = { at: ch.at ? [Math.round(ch.at[0] * PER), Math.round(ch.at[1] * PER)] : [o.pose.at[0], o.pose.at[1]], yaw: ch.yaw ?? o.pose.yaw };
  let state = o.state, shape = o.shape, exists = o.exists;
  if (ch.state !== undefined) {
    if (ch.state !== '' && !(base.states && ch.state in base.states)) { refuse(ctx, S, o, `no state '${ch.state}'`); return false; }
    state = ch.state; shape = ch.state === '' ? base.shape : base.states![ch.state];
    exists = shape !== null;
  }
  if (ch.shape) { shape = ch.shape; exists = true; }
  if (ch.remove) { exists = false; shape = null; }
  let geo: ObjectGeometry;
  try { geo = objectGeometry(map, o.id, pose, exists ? shape : null, E, ctx.rules.shapes); } catch (e) { refuse(ctx, S, o, e instanceof Error ? e.message : String(e)); return false; }
  const P = ctx.physics.worldFor(worldOf(ctx)), R = ctx.rules.objects;
  // 2 the carry: who stands on the object now
  const B = bodies(ctx), ids = new Set(o.ids), carried: Body[] = [];
  if (R.carry && o.exists) for (const b of B) {
    if (P.cast(b.x, b.y + 0.05, b.z, 0, -1, 0, 0.25, MOVE_KINDS & ~SK.liquid, 0, STOPS.bodies, HIT) && ids.has(HIT.id)) carried.push(b);
  }
  const oldRect = o.rect;
  // 3 physics
  o.ids = P.replaceColliders(o.ids, geo.colliders, geo.kinds.map((k) => SK_OF[k]));
  // the carry's move: about the object's plan origin, by its move and turn
  if (carried.length) {
    const ox0 = o.pose.at[0] / PER, oz0 = o.pose.at[1] / PER, ox1 = pose.at[0] / PER, oz1 = pose.at[1] / PER;
    const c0 = dcos(o.pose.yaw), s0 = dsin(o.pose.yaw), c1 = dcos(pose.yaw), s1 = dsin(pose.yaw);
    for (const b of carried) {
      // the inverse of the old pose (a point is origin + (lx cos − lz sin, lx sin + lz cos)), then the new pose
      const dx = b.x - ox0, dz = b.z - oz0, lx = dx * c0 + dz * s0, lz = -dx * s0 + dz * c0;
      b.x = ox1 + lx * c1 - lz * s1; b.z = oz1 + lx * s1 + lz * c1;
      b.set(b.x, b.y, b.z);
      S.stats.carried++;
    }
  }
  // 4 the push: the shortest way out of the new shape
  if (geo.colliders.length) {
    const own = new Set(o.ids), rect = rectOf(geo.colliders)!;
    let top = -Infinity;
    for (const c of geo.colliders) top = Math.max(top, c.shape === 'box' ? c.centre[1] + c.half[1] : maxY(c.positions));
    for (const b of B) {
      if (b.x + b.r < rect[0] || b.x - b.r > rect[2] || b.z + b.r < rect[1] || b.z - b.r > rect[3]) continue;
      if (!overlapsOwn(P, b.x, b.y, b.z, b.r, b.h, own)) continue;
      const out = pushOut(ctx, P, b, own, top);
      if (out) { b.set(out[0], out[1], out[2]); S.stats.pushed++; }
    }
  }
  o.pose = pose; o.state = state; o.shape = shape; o.exists = exists; o.geo = geo; o.rect = rectOf(geo.colliders);
  if (o.category === 'static') o.category = 'interactive';
  o.revision++;
  S.stats.applied++;
  // 5 navigation: the union of the old and new tiles joins the queue
  const N = ctx.nav.navFor(worldOf(ctx)), rects = [oldRect, o.rect].filter((r): r is [number, number, number, number] => !!r).map((r) => ({ x0: r[0], z0: r[1], x1: r[2], z1: r[3] }));
  ctx.nav.invalidateDrops(rects);
  const q = new Set(S.queue), G = N.graphs.length, T = N.tileCount;
  for (let g = 0; g < G; g++) { for (const t of N.tilesOf(rects)) q.add(navStep(g, t, T)); q.add(navStep(g, T, T)); }
  S.queue = [...q].sort((a, b) => a - b);
  // 6 the event
  ctx.events.push({ t: 'objectChanged', id: o.id, revision: o.revision });
  return true;
}

/** a navigation step's code (ObjectState.queue): group g's polygons on tile t, or with t = T (the tile count) group g's
 *  graph read again. Ascending codes run each group's tiles in tile order, then its re-read, group by group (narrow,
 *  large, xl) */
export function navStep(g: number, t: number, T: number): number { return g * (T + 1) + t; }

function refuse(ctx: SimContext, S: ObjectState, o: ObjectRec, why: string): void {
  S.stats.refused++;
  ctx.events.push({ t: 'objectChanged', id: o.id, revision: o.revision, refused: why });
}

function maxY(p: Float32Array): number { let t = -Infinity; for (let v = 1; v < p.length; v += 3) t = Math.max(t, p[v]); return t; }

const OVL = new Int32Array(64);
/** does a body's cylinder (feet 2 cm up to its head) meet one of the object's colliders? */
function overlapsOwn(P: PhysicsWorld, x: number, y: number, z: number, r: number, h: number, own: Set<number>): boolean {
  const n = P.bodyOverlapIds(x, y + 0.02, y + Math.max(h, 0.05), z, r, OVL);
  for (let k = 0; k < Math.min(n, OVL.length); k++) if (own.has(OVL[k])) return true;
  return false;
}

/** the nearest place a body fits out of the object: up onto its top over the body's axis, or on a ring of headings at
 *  growing reach onto ground within a step of its feet; null when none within rules.objects.pushReach */
function pushOut(ctx: SimContext, P: PhysicsWorld, b: Body, own: Set<number>, top: number): [number, number, number] | null {
  const R = ctx.rules.objects, step = ctx.rules.player.stepHeight;
  const fits = (x: number, y: number, z: number) => P.bodyOverlap(x, y + 0.02, y + Math.max(b.h, 0.05), z, b.r) === 0;
  let best: [number, number, number] | null = null, bd = Infinity;
  // up: the top of what stands over the axis, from just above the object's top
  const s = P.bodySupportBelow(b.x, top + 0.01, b.z, top + 0.01 - b.y);
  if (s > b.y && fits(b.x, s, b.z)) { best = [b.x, s, b.z]; bd = s - b.y; }
  // sideways: rings at growing reach, the first ring with a place
  for (let rr = R.pushStep; rr <= R.pushReach + 1e-9 && rr < bd; rr += R.pushStep) {
    let found = false;
    for (let k = 0; k < R.pushHeadings; k++) {
      const a = (2 * Math.PI * k) / R.pushHeadings, x = b.x + rr * dsin(a), z = b.z + rr * dcos(a);
      const g = P.bodySupportBelow(x, b.y + step + 0.01, z, step + 1);
      if (g === -Infinity || !fits(x, g, z)) continue;
      const d = Math.sqrt(rr * rr + (g - b.y) * (g - b.y));
      if (d < bd) { bd = d; best = [x, g, z]; found = true; }
    }
    if (found) break;
  }
  void own;
  return best;
}
