// `build` (docs/WORLDGEN3D.md Q1 stage 4, Q5 kit v1; task G1a): the space IR to pieces. A piece is IR-dimensioned
// geometry or a gameplay-tier archetype proxy, in lattice cells, carrying role ids only (Q1d). `emit` turns pieces into
// the WorldModel. A builder fails loudly (Q1c): a typed failure, never a degraded piece.
//
// The kit (first version, rectangles only; owner, G1a answer 6):
//   floor     every space: one box from the bounds floor to its floor height (Q3: one floor box per room), less the
//             spaces nested in its rectangle (a pond in a field, a terrace on it: each builds its own floor there). A
//             liquid space's floor is its bed: not walkable (D10-3), with the liquid above it to the space's ceiling.
//             Two spaces overlap in plan only by nesting, or as formed spaces stacked by interval (below)
//   formed    a formed space (task SH3; docs/SHAPES.md 6.2): its floor and ceiling are shape objects' surfaces, so no
//             floor, roof or wall is built for it and it takes no part in nesting. Its footprint is its polygon (or its
//             rectangle), inside a space that is not formed. Two formed spaces whose footprints overlap have disjoint
//             [floor, ceiling] intervals; the solid between them is measured by `emit`. No portal, link, block,
//             archetype piece, terrain or enclosure in one
//   room      a space with an enclosure: wall boxes outside its rectangle on the listed edges, from the bounds floor to
//             its ceiling, with each portal cut as an opening (a lintel over it when the rung is under the ceiling; a
//             window's opening filled by a body-only grate, Q5b), and a roof slab of rules.gen.slab over it
//   roof      a space with a ceiling and no enclosure: the roof slab alone (an overhang)
//   block     a structure on a space's floor (a terrace, a jump block, a wall, a pillar)
//   ramp      a ramp or stairs link: a sloped solid (a wedge) over its rectangle; stairs collide as a slope (Q3a); with
//             its cheeks, walls along both sides to the clear height of everything (3.70 m) over the lower floor
//   proxy     an archetype's proxy boxes on a space's floor
//   volume    a hazard, kill, concealment or barrier box; a liquid space's liquid
//   object    a shape object (docs/SHAPES.md 3.1; task SH2): its parts from its generator or as given, in its own frame
//             (cells), checked against the form budgets (rules.shapes.budget) and each exact mesh closed with its reason;
//             one `part` piece per part with the object's pose and floor. The small-part rule (SHAPES 4.3) marks the
//             parts it drops (drawn, never collided)
//   marker    the spawn, throwables, target places, landmarks, and every station; one `on` an object stands on its top
// Every box but an overhead slab stands on the bounds floor (its bottom buried, as the adapter's columns: src/nav/build.ts
// then rasterises only its sides) and records `base`, the floor its visible sides start from.
import type { AuthoredMap, Edge, IRSpace, Lat, Rect } from '../ir';
import type { MaterialRole } from '../../rules/materialroles';
import type { Envelope } from '../../rules/envelope';
import { topFault } from '../../rules/envelope';
import { archetypeOf, type ArchetypeKind } from '../../rules/archetypes';
import type { MarkerKind, TeamId, VolumeKind } from '../model';
import { contains, overlaps, subtract } from './rects';
import { footprintOf, insidePoly, polyBounds, polyFault, polysOverlap } from './poly';
import { dcos, dsin } from '../../core/detmath';
import type { IRObject } from '../ir';
import type { ObjectCategory } from '../model';
import type { ShapeRules } from '../../rules/worldshapes';
import { SHAPE_RULES } from '../../rules/worldshapes';
import { generate } from '../shapes/generators';
import { convexHull, hullColumn, HullError } from '../shapes/hull';
import { closedMesh, insideRuns, meshBudget } from '../shapes/mesh';
import { boxCorners, partBounds, type Part, type Pose } from '../shapes/parts';
import { budgetReport, smallParts } from '../shapes/forms';

/** a typed generator failure (Q1c, Q6.5): which stage and gate, and where */
export interface GenFailure { stage: 'build' | 'emit' | 'validate'; gate: string; where: string; detail: string }
export class GenError extends Error {
  constructor(readonly failures: GenFailure[]) { super(failures.map((f) => `${f.stage}/${f.gate} at ${f.where}: ${f.detail}`).join('\n')); }
}

/** the world kind a collider is to the sim's queries (world/sight.ts SK): ground, a wall, an overhead deck */
export type WorldKind = 'terrain' | 'wall' | 'deck';

export interface BoxPiece {
  k: 'box';
  id: string;
  min: [Lat, Lat, Lat]; max: [Lat, Lat, Lat];
  /** the collider's (dominant) role, and its sides' */
  role: MaterialRole;
  /** the top face's role */
  top: MaterialRole;
  kind: ArchetypeKind;
  world: WorldKind;
  /** its top is walkable navmesh */
  walk: boolean;
  /** the visible sides start here (cells); an overhead slab shows its underside */
  base: Lat;
  under: boolean;
  /** a breakable's archetype and tier (Q21.13) */
  breakable?: string;
  /** a space's floor box: the space, and the floor it rises from (its parent's: the gap check's floor) */
  floorOf?: { space: string; stand: Lat };
}

export interface RampPiece {
  k: 'ramp';
  id: string;
  rect: Rect;
  /** it climbs toward this edge, from `from` at the opposite edge to `to` there (cells) */
  rise: Edge;
  from: Lat; to: Lat;
  /** its sides' bottom (the bounds floor) and where they show from (the lower floor) */
  bottom: Lat; base: Lat;
  role: MaterialRole;
  side: MaterialRole;
  stairs: boolean;
}

export interface LiquidPiece { k: 'liquid'; id: string; rect: Rect; bed: Lat; level: Lat; liquid: string; element: string }
export interface VolumePiece { k: 'volume'; id: string; kind: VolumeKind; rect: Rect; y0: Lat; y1: Lat; element?: string; schedule?: string; team?: TeamId }
export interface MarkerPiece { k: 'marker'; kind: MarkerKind; at: [Lat, Lat, Lat]; name?: string; value?: number }
/** a terrain patch (Q3: open ground is a height grid cut into trimesh chunks of at most rules.gen.chunk m): `nx` × `nz`
 *  cells of `cell` lattice cells, heights per vertex, skirts down to the bounds floor round its edge */
export interface TerrainPiece { k: 'terrain'; id: string; rect: Rect; nx: number; nz: number; cell: Lat; heights: Lat[]; surface: MaterialRole; side: MaterialRole; bottom: Lat }

/** One part of a shape object (SHAPES 3.1): the part in the object's own frame (cells, heights above `floor`), placed by
 *  the object's pose. `collide` false: the small-part rule dropped it (drawn detail only, SHAPES 4.3) */
export interface PartPiece {
  k: 'part';
  /** 'object:<object id>:<part index>' */
  id: string;
  object: string; index: number; space: string;
  category: ObjectCategory;
  part: Part;
  pose: Pose;
  /** the object's space's floor (cells): every part height adds to it */
  floor: Lat;
  top: MaterialRole; side: MaterialRole; under: MaterialRole;
  kind: ArchetypeKind;
  walk: boolean;
  collide: boolean;
}

export type Piece = BoxPiece | RampPiece | LiquidPiece | VolumePiece | MarkerPiece | TerrainPiece | PartPiece;

/** a shape object as built: its parts' pieces in order, and the parts the small-part rule dropped (class C reports them) */
export interface BuiltObject { id: string; category: ObjectCategory; space: string; pose: Pose; floor: Lat; parts: PartPiece[]; dropped: number[] }

export interface Built {
  map: AuthoredMap;
  pieces: Piece[];
  /** the shape objects, in the IR's order (emit sorts them by id) */
  objects: BuiltObject[];
  /** the bounds floor (cells): a metre under the lowest floor */
  bottom: Lat;
  /** the highest top any piece reaches (cells) */
  top: Lat;
}

const cells = (E: Envelope, m: number) => Math.round(m / E.lattice);
const isInt = (n: number) => Number.isInteger(n);

/** an object's parts from its shape source (throws the generator's or the hull's error) */
export function partsOf(o: Pick<IRObject, 'shape'>): Part[] {
  return 'gen' in o.shape ? generate(o.shape.gen, o.shape.params, o.shape.seed) : o.shape.parts;
}

/**
 * One shape object's parts as built (SHAPES 3.1, 3.2, 3.4, 4.3), at a pose and from a shape source: the generator's or
 * the given parts, each checked (whole-cell boxes, exact hulls, closed meshes with their reason), the form budgets, and
 * the small-part rule's drops; one part piece per part. `build` places every object of the IR through it at the map's
 * start, and a run-time change (task SH4, SHAPES 5.3) places an object at its new pose or shape through it: one rule for
 * both. `built` is null when a check failed (the failures say which); `meshes` are its exact meshes (the map's budget).
 */
export function objectParts(o: Pick<IRObject, 'id' | 'category' | 'kind' | 'roles' | 'walk'>, pose: Pose, shape: IRObject['shape'], s: { id: string; floor: Lat }, S: ShapeRules, E: Pick<Envelope, 'lattice'>): { built: BuiltObject | null; failures: { gate: string; where: string; detail: string }[]; meshes: Extract<Part, { form: 'mesh' }>[] } {
  const failures: { gate: string; where: string; detail: string }[] = [], meshes: Extract<Part, { form: 'mesh' }>[] = [];
  const bad = (gate: string, where: string, detail: string) => failures.push({ gate, where, detail });
  let parts: Part[];
  try { parts = partsOf({ shape }); } catch (e) { bad('object', o.id, e instanceof Error ? e.message : String(e)); return { built: null, failures, meshes }; }
  if (!parts.length) { bad('object', o.id, 'no parts'); return { built: null, failures, meshes }; }
  const B = budgetReport(parts, S);
  for (const over of B.over) bad('budget', o.id, over);
  let ok = true;
  parts.forEach((p, i) => {
    try {
      if (p.form === 'box') {
        if (![...p.min, ...p.max].every(isInt) || !(p.min[0] < p.max[0] && p.min[1] < p.max[1] && p.min[2] < p.max[2])) throw new Error('a box part is not a box of whole cells');
      } else if (p.form === 'convex') convexHull(p.pts);
      else {
        if (!p.why || !p.why.trim()) throw new Error('an exact mesh without its reason (SHAPES 3.2 rule 3)');
        const m = closedMesh(p, S);
        if (!m.ok) throw new Error(`an exact mesh refused: ${m.failures.map((f) => f.detail).join('; ')}`);
        meshes.push(p);
      }
    } catch (e) { ok = false; bad(e instanceof HullError ? 'hull' : 'part', `${o.id}/${i}`, e instanceof Error ? e.message : String(e)); }
  });
  if (!ok) return { built: null, failures, meshes };
  // the small-part rule's envelope: the object's walk-against ceiling (SHAPES 4.2 term 3), the tolerance a part may
  // stand outside the part it sits on and still be drawn detail
  const dropped = smallParts(parts, S, E.lattice, S.fit.ceiling.walkAgainst).map((q) => q.index);
  const built: BuiltObject = { id: o.id, category: o.category, space: s.id, pose, floor: s.floor, parts: [], dropped };
  parts.forEach((part, i) => {
    built.parts.push({
      k: 'part', id: `object:${o.id}:${i}`, object: o.id, index: i, space: s.id, category: o.category, part, pose, floor: s.floor,
      top: o.roles.top, side: o.roles.side, under: o.roles.under ?? o.roles.side, kind: o.kind, walk: !!o.walk, collide: !dropped.includes(i),
    });
  });
  return { built, failures, meshes };
}

/** the top (cells, the object's frame: above its floor) of an object's parts over the world plan point (x, z) (cells),
 *  or -Infinity where none covers it. The pose is inverted with detmath */
export function objectTopAt(parts: readonly Part[], pose: Pose, x: number, z: number): number {
  const c = pose.yaw ? dcos(pose.yaw) : 1, s = pose.yaw ? dsin(pose.yaw) : 0, dx = x - pose.at[0], dz = z - pose.at[1];
  const ox = dx * c + dz * s, oz = -dx * s + dz * c;
  let top = -Infinity;
  for (const p of parts) {
    if (p.form === 'box') {
      // a turned box: the point in the box's own turned frame about its plan centre
      const C = boxCorners(p), [lo, hi] = partBounds(p);
      if (p.yaw) {
        const ux = [C[1][0] - C[0][0], C[1][2] - C[0][2]], uz = [C[4][0] - C[0][0], C[4][2] - C[0][2]];
        const px = ox - C[0][0], pz = oz - C[0][2], a = (px * ux[0] + pz * ux[1]) / (ux[0] * ux[0] + ux[1] * ux[1]), b = (px * uz[0] + pz * uz[1]) / (uz[0] * uz[0] + uz[1] * uz[1]);
        if (a >= 0 && a <= 1 && b >= 0 && b <= 1) top = Math.max(top, hi[1]);
      } else if (ox >= lo[0] && ox <= hi[0] && oz >= lo[2] && oz <= hi[2]) top = Math.max(top, hi[1]);
    } else if (p.form === 'convex') {
      const col = hullColumn(convexHull(p.pts), ox, oz);
      if (col) top = Math.max(top, col[1]);
    } else {
      const runs = insideRuns(p.pts.flat(), p.tris, ox, oz);
      if (runs.length) top = Math.max(top, runs[runs.length - 1][1]);
    }
  }
  return top;
}

/** Build the pieces of an authored map's space IR (Q22.1: the range enters the pipeline here). Throws GenError. */
export function build(map: AuthoredMap, E: Envelope, S: ShapeRules = SHAPE_RULES): Built {
  const ir = map.ir, out: Piece[] = [], fail: GenFailure[] = [];
  const bad = (gate: string, where: string, detail: string) => fail.push({ stage: 'build', gate, where, detail });
  const spaces = new Map<string, IRSpace>();
  const rectOk = (r: Rect, where: string) => {
    if (![r.x0, r.z0, r.x1, r.z1].every(isInt) || !(r.x0 < r.x1 && r.z0 < r.z1)) bad('rect', where, 'not a rectangle of whole lattice cells');
    else if (r.x0 < ir.plan.x0 || r.z0 < ir.plan.z0 || r.x1 > ir.plan.x1 || r.z1 > ir.plan.z1) bad('plan', where, 'outside the plan bounds');
  };
  for (const s of ir.spaces) {
    if (spaces.has(s.id)) bad('ids', s.id, 'a second space with this id');
    spaces.set(s.id, s);
    rectOk(s.rect, s.id);
  }
  // formed spaces (SH3): a simple footprint inside the rectangle, inside a space that is not formed, open or covered air
  for (const s of ir.spaces) {
    if (s.poly && !s.formed) bad('formed', s.id, 'a polygon footprint is for a formed space only in this kit');
    if (!s.formed) continue;
    if (s.poly) {
      const f = polyFault(s.poly);
      if (f) bad('formed', s.id, `its polygon: ${f}`);
      else if (!s.poly.every(([x, z]) => isInt(x) && isInt(z))) bad('formed', s.id, 'its polygon is off the lattice');
      else { const b = polyBounds(s.poly); if (b.x0 !== s.rect.x0 || b.z0 !== s.rect.z0 || b.x1 !== s.rect.x1 || b.z1 !== s.rect.z1) bad('formed', s.id, 'its rectangle is not its polygon\'s bounds'); }
    }
    if (s.medium !== 'air' || s.terrain || s.enclosure) bad('formed', s.id, 'a formed space is air, with no terrain and no enclosure');
    if (s.ceiling !== null && !(s.ceiling > s.floor)) bad('formed', s.id, 'its ceiling is not above its floor');
    if (!ir.spaces.some((p) => !p.formed && contains(p.rect, s.rect))) bad('formed', s.id, 'it lies in no space that is not formed');
  }
  for (const a of ir.spaces) for (const c of ir.spaces) {
    if (a.id >= c.id || !a.formed || !c.formed || !overlaps(a.rect, c.rect) || !polysOverlap(footprintOf(a), footprintOf(c))) continue;
    const lo = a.floor <= c.floor ? a : c, hi = lo === a ? c : a;
    if (lo.ceiling === null || lo.ceiling > hi.floor) bad('stack', `${a.id} | ${c.id}`, 'formed spaces overlap in plan with overlapping [floor, ceiling] intervals');
  }
  for (const a of ir.spaces) for (const c of ir.spaces) {
    if (a === c || a.formed || c.formed || !overlaps(a.rect, c.rect)) continue;
    if (a.id < c.id && contains(a.rect, c.rect) && contains(c.rect, a.rect)) bad('overlap', `${a.id} | ${c.id}`, 'two spaces on one rectangle');
    else if (a.id < c.id && !contains(a.rect, c.rect) && !contains(c.rect, a.rect)) bad('overlap', `${a.id} | ${c.id}`, 'spaces overlap in plan without nesting');
  }
  /** the spaces nested in s's rectangle */
  const nested = (s: IRSpace) => ir.spaces.filter((c) => c !== s && !c.formed && contains(s.rect, c.rect) && !contains(c.rect, s.rect));
  /** the smallest space s is nested in */
  const parentOf = (s: IRSpace): IRSpace | null => {
    let parent: IRSpace | null = null;
    for (const p of ir.spaces) if (p !== s && !p.formed && contains(p.rect, s.rect) && !contains(s.rect, p.rect) && (!parent || contains(parent.rect, p.rect))) parent = p;
    return parent;
  };
  // a nested space raised over the space around it is a solid's top there (Q15.5): a legal top
  for (const s of ir.spaces) {
    if (s.formed) continue;
    const parent = parentOf(s);
    if (parent && s.medium === 'air' && s.floor > parent.floor) { const f = topFault(E, (s.floor - parent.floor) * E.lattice); if (f) bad('top', s.id, f); }
  }
  const space = (id: string, where: string): IRSpace => {
    const s = spaces.get(id);
    if (!s) { bad('ids', where, `no space '${id}'`); return ir.spaces[0]; }
    return s;
  };
  let lowest = Infinity, highest = -Infinity;
  for (const s of ir.spaces) { lowest = Math.min(lowest, s.floor); highest = Math.max(highest, s.ceiling ?? s.floor); }
  const B = lowest - cells(E, 1), slab = cells(E, E.slab);
  const keep = (p: Piece) => { out.push(p); if (p.k === 'box') highest = Math.max(highest, p.max[1]); if (p.k === 'ramp') highest = Math.max(highest, p.to, p.from); };

  // terrain patches (Q3, Q6.3): whole terrain cells, heights on the lattice, every triangle walkable (≤ the slope band's
  // walk angle: a blocking face is an explicit vertical face, never a stretched cell)
  const patches = new Map(ir.terrain.map((t) => [t.id, t]));
  const tc = cells(E, E.terrainCell), wa = (E.slope.walk * Math.PI) / 180, tanWalk = dsin(wa) / dcos(wa);
  for (const s of ir.spaces) {
    if (!s.terrain) continue;
    const T = patches.get(s.terrain);
    if (!T) { bad('terrain', s.id, `no terrain patch '${s.terrain}'`); continue; }
    const R = T.rect, nx = (R.x1 - R.x0) / tc, nz = (R.z1 - R.z0) / tc;
    if (R.x0 !== s.rect.x0 || R.z0 !== s.rect.z0 || R.x1 !== s.rect.x1 || R.z1 !== s.rect.z1) bad('terrain', s.id, 'the patch does not cover its space\'s rectangle');
    if (!isInt(nx) || !isInt(nz) || R.x0 % tc || R.z0 % tc) { bad('terrain', T.id, 'not on whole terrain cells'); continue; }
    if (T.heights.length !== (nx + 1) * (nz + 1) || !T.heights.every(isInt)) { bad('terrain', T.id, `needs ${(nx + 1) * (nz + 1)} whole-cell heights`); continue; }
    if (Math.min(...T.heights) !== s.floor) bad('terrain', s.id, 'its floor is not the patch\'s lowest height');
    const h = (i: number, j: number) => T.heights[j * (nx + 1) + i];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      // the cell's two triangles (the diagonal from (i, j) to (i + 1, j + 1)): the steepest of their gradients
      const ux = h(i + 1, j + 1) - h(i, j + 1), uz = h(i, j + 1) - h(i, j), vx = h(i + 1, j) - h(i, j), vz = h(i + 1, j + 1) - h(i + 1, j);
      const g1 = Math.sqrt(ux * ux + uz * uz), g2 = Math.sqrt(vx * vx + vz * vz);
      if (Math.max(g1, g2) / tc > tanWalk + 1e-9) { bad('slope', `${T.id}(${i}, ${j})`, `steeper than ${E.slope.walk}°`); break; }
    }
    keep({ k: 'terrain', id: `terrain:${T.id}`, rect: R, nx, nz, cell: tc, heights: T.heights, surface: T.surface, side: s.side ?? 'cliff', bottom: B });
    highest = Math.max(highest, ...T.heights);
  }

  // floors, liquids, rooms and roofs
  for (const s of ir.spaces) {
    if (s.formed) continue;
    const R = s.rect, liquid = s.medium !== 'air';
    if (!s.terrain) subtract(R, nested(s).map((c) => c.rect)).forEach((q, i) => keep({
      k: 'box', id: `floor:${s.id}:${i}`, min: [q.x0, B, q.z0], max: [q.x1, s.floor, q.z1], role: s.side ?? 'cliff', top: s.surface, kind: 'solid', world: 'terrain', walk: !liquid, base: B, under: false,
      floorOf: { space: s.id, stand: parentOf(s)?.floor ?? B },
    }));
    if (liquid) {
      if (s.ceiling === null || !(s.ceiling > s.floor)) { bad('liquid', s.id, 'a liquid space needs its surface above its bed'); continue; }
      const element = map.liquids[s.medium];
      if (!element) bad('liquid', s.id, `liquid '${s.medium}' is not in the map's liquids`);
      keep({ k: 'liquid', id: `liquid:${s.id}`, rect: R, bed: s.floor, level: s.ceiling, liquid: s.medium, element: element ?? 'tide' });
      continue;
    }
    // an open-sky enclosure (a pen) has walls to everything's clear height and no roof
    if (s.ceiling === null && !s.enclosure) continue;
    const ceil = s.ceiling ?? s.floor + cells(E, E.heights.all);
    if (!(ceil > s.floor)) { bad('kit', s.id, 'its ceiling is not above its floor'); continue; }
    const en = s.enclosure, t = en ? en.thick : 0;
    if (s.ceiling !== null) keep({ k: 'box', id: `roof:${s.id}`, min: [R.x0 - t, ceil, R.z0 - t], max: [R.x1 + t, ceil + slab, R.z1 + t], role: en?.roof ?? 'roof', top: en?.roof ?? 'roof', kind: 'solid', world: 'deck', walk: false, base: ceil, under: true });
    if (!en) continue;
    for (const e of en.walls) {
      // the wall strip outside the rectangle: n and s walls run over the corners, e and w between them
      const along = e === 'n' || e === 's';
      const a0 = along ? R.x0 - t : R.z0, a1 = along ? R.x1 + t : R.z1;
      const c0 = e === 'n' ? R.z0 - t : e === 's' ? R.z1 : e === 'w' ? R.x0 - t : R.x1, c1 = c0 + t;
      const cuts = ir.portals.filter((p) => p.a === s.id && p.edge === e).map((p) => {
        const w = cells(E, E.widths[p.width]), h = cells(E, E.heights[p.height]);
        if (w % 2) bad('portal', p.id, 'an odd width in cells puts its jambs off the lattice');
        if (!(p.at - w / 2 >= (along ? R.x0 : R.z0) && p.at + w / 2 <= (along ? R.x1 : R.z1))) bad('portal', p.id, 'the opening runs past its wall');
        if (s.floor + h > ceil) bad('portal', p.id, `its ${p.height} rung is taller than the room`);
        return { p, lo: p.at - w / 2, hi: p.at + w / 2, h };
      }).sort((x, y) => x.lo - y.lo);
      const strip = (lo: number, hi: number, y0: number, y1: number, suffix: string, kind: ArchetypeKind = 'solid', role: MaterialRole = en.wall) => {
        if (!(hi > lo) || !(y1 > y0)) return;
        const min: [Lat, Lat, Lat] = along ? [lo, y0, c0] : [c0, y0, lo], max: [Lat, Lat, Lat] = along ? [hi, y1, c1] : [c1, y1, hi];
        keep({ k: 'box', id: `wall:${s.id}:${e}:${suffix}`, min, max, role, top: role, kind, world: 'wall', walk: false, base: y0 === B ? s.floor : y0, under: y0 > s.floor });
      };
      let at = a0, n = 0;
      for (const c of cuts) {
        strip(at, c.lo, B, ceil, String(n++));
        if (c.p.kind === 'window') strip(c.lo, c.hi, s.floor, s.floor + c.h, `glass${n}`, 'grate', 'trim');
        strip(c.lo, c.hi, s.floor + c.h, ceil, `lintel${n}`);
        at = c.hi;
      }
      strip(at, a1, B, ceil, String(n));
    }
  }
  /** a formed space takes no kit piece (SH3) */
  const noFormed = (s: IRSpace, what: string, where: string) => { if (s.formed) bad('formed', where, `a ${what} in formed space '${s.id}'`); };
  for (const p of ir.portals) { noFormed(space(p.a, p.id), 'portal', p.id); noFormed(space(p.b, p.id), 'portal', p.id); }

  // blocks
  for (const b of ir.blocks) {
    const s = space(b.space, b.id);
    noFormed(s, 'block', b.id);
    rectOk(b.rect, b.id);
    const f = topFault(E, b.top * E.lattice);
    if (f) bad('top', b.id, f);
    const over = b.bottom !== undefined && b.bottom > 0;
    if (over && !(b.top > b.bottom!)) bad('block', b.id, 'its top is not above its bottom');
    keep({ k: 'box', id: `block:${b.id}`, min: [b.rect.x0, over ? s.floor + b.bottom! : B, b.rect.z0], max: [b.rect.x1, s.floor + b.top, b.rect.z1], role: b.side, top: b.surface, kind: 'solid', world: over ? 'deck' : 'terrain', walk: !!b.walk, base: over ? s.floor + b.bottom! : s.floor, under: over });
  }

  // ramps and stairs
  for (const l of ir.links) {
    noFormed(space(l.a, l.id), 'link', l.id); noFormed(space(l.b, l.id), 'link', l.id);
    if (l.kind !== 'ramp' && l.kind !== 'stairs') continue;
    if (!l.rect || !l.rise || l.from === undefined || l.to === undefined) { bad('link', l.id, 'a ramp needs a rectangle, a rise edge and its two heights'); continue; }
    rectOk(l.rect, l.id);
    const run = l.rise === 'n' || l.rise === 's' ? l.rect.z1 - l.rect.z0 : l.rect.x1 - l.rect.x0, grade = (l.to - l.from) / run;
    const max = l.kind === 'stairs' ? E.grade.stairs : E.grade.ramp;
    if (!(grade > 0) || grade > max + 1e-9) bad('grade', l.id, `grade ${grade.toFixed(3)} is outside (0, ${max}]`);
    const lo = space(l.a, l.id);
    keep({ k: 'ramp', id: `${l.kind}:${l.id}`, rect: l.rect, rise: l.rise, from: l.from, to: l.to, bottom: B, base: lo.floor, role: l.surface ?? 'path', side: 'cliff', stairs: l.kind === 'stairs' });
    if (l.cheeks !== false) {
      const r = l.rect, t = cells(E, 0.4), top = lo.floor + cells(E, E.heights.all), ns = l.rise === 'n' || l.rise === 's';
      const sides: [number, number, number, number][] = ns ? [[r.x0 - t, r.z0, r.x0, r.z1], [r.x1, r.z0, r.x1 + t, r.z1]] : [[r.x0, r.z0 - t, r.x1, r.z0], [r.x0, r.z1, r.x1, r.z1 + t]];
      sides.forEach(([x0, z0, x1, z1], i) => keep({ k: 'box', id: `cheek:${l.id}:${i}`, min: [x0, B, z0], max: [x1, top, z1], role: 'wall', top: 'wall', kind: 'solid', world: 'wall', walk: false, base: lo.floor, under: false }));
    }
  }

  // archetype proxies
  for (const p of ir.pieces) {
    const s = space(p.space, p.id), A = archetypeOf(p.archetype);
    noFormed(s, 'archetype piece', p.id);
    const ex = A.exaggeration ?? E.exaggeration;
    A.proxy.forEach((q, i) => {
      // plan extents scaled and rounded up to an even cell count, so the box's faces stay on the lattice about its centre
      const scale = (m: number) => { const c = Math.ceil(cells(E, m * ex) / 2 - 1e-9) * 2; return Math.max(2, c); };
      let w = scale(q.w), d = scale(q.d), dx = cells(E, q.dx), dz = cells(E, q.dz);
      if (p.turn % 2) { [w, d] = [d, w]; }
      for (let t = 0; t < p.turn; t++) [dx, dz] = [-dz, dx];
      const h = cells(E, q.h), y = cells(E, q.y ?? 0);
      const f = topFault(E, q.h);
      if (f) bad('top', `${p.id}/${i}`, f);
      const cx = p.at[0] + dx, cz = p.at[1] + dz;
      keep({
        k: 'box', id: `piece:${p.id}:${i}`, min: [cx - w / 2, y > 0 ? s.floor + y : B, cz - d / 2], max: [cx + w / 2, s.floor + h, cz + d / 2],
        role: A.side, top: A.top, kind: A.kind, world: 'wall', walk: false, base: s.floor + y, under: y > 0, breakable: A.breakable ? p.archetype : undefined,
      });
    });
  }

  // shape objects (SHAPES 3.1, 3.2, 3.4, 4.3): parts in the object's own frame, checked, one piece each
  const objects: BuiltObject[] = [], objIds = new Set<string>(), meshes: { tris: number[] }[] = [];
  for (const o of ir.objects ?? []) {
    const s = space(o.space, o.id);
    if (objIds.has(o.id)) bad('ids', o.id, 'a second object with this id');
    objIds.add(o.id);
    if (!isInt(o.at[0]) || !isInt(o.at[1])) bad('object', o.id, 'its origin is off the lattice');
    const r = objectParts(o, { at: [o.at[0], o.at[1]], yaw: o.yaw }, o.shape, s, S, E);
    for (const f of r.failures) bad(f.gate, f.where, f.detail);
    meshes.push(...r.meshes);
    if (!r.built) continue;
    for (const p of r.built.parts) { keep(p); highest = Math.max(highest, s.floor + partBounds(p.part)[1][1]); }
    objects.push(r.built);
  }
  const MB = meshBudget(meshes, S);
  for (const f of MB.failures) bad('budget', map.id, f.detail);
  const objectById = new Map(objects.map((o) => [o.id, o]));
  /** a marker or station standing on an object: the object's top over its plan point, in whole cells at or above it */
  const onTop = (on: string, at: [Lat, Lat], where: string): Lat | null => {
    const o = objectById.get(on);
    if (!o) { bad('ids', where, `no object '${on}'`); return null; }
    const t = objectTopAt(o.parts.filter((q) => q.collide).map((q) => q.part), o.pose, at[0], at[1]);
    if (t === -Infinity) { bad('object', where, `not over object '${on}'`); return null; }
    return o.floor + Math.ceil(t - 1e-9);
  };

  // volumes
  for (const v of ir.volumes) { rectOk(v.rect, v.id); keep({ k: 'volume', id: v.id, kind: v.kind, rect: v.rect, y0: v.y0, y1: v.y1, element: v.element, schedule: v.schedule, team: v.team }); }

  // markers and stations, on their space's floor (on a terrain patch, the patch's height there, in whole cells)
  const ids = new Set<string>();
  const floorAt = (s: IRSpace, x: Lat, z: Lat): Lat => {
    const T = s.terrain ? patches.get(s.terrain) : undefined;
    if (!T) return s.floor;
    const nx = (T.rect.x1 - T.rect.x0) / tc, u = (x - T.rect.x0) / tc, v = (z - T.rect.z0) / tc;
    const i = Math.min(nx - 1, Math.max(0, Math.floor(u))), j = Math.min((T.rect.z1 - T.rect.z0) / tc - 1, Math.max(0, Math.floor(v))), fu = u - i, fv = v - j;
    const H = (a: number, b: number) => T.heights[b * (nx + 1) + a];
    const h = fv >= fu ? H(i, j) + (H(i + 1, j + 1) - H(i, j + 1)) * fu + (H(i, j + 1) - H(i, j)) * fv : H(i, j) + (H(i + 1, j) - H(i, j)) * fu + (H(i + 1, j + 1) - H(i + 1, j)) * fv;
    return Math.round(h);
  };
  for (const m of ir.markers) {
    const s = space(m.space, m.name ?? m.kind);
    if (m.name !== undefined) { if (ids.has(m.name)) bad('ids', m.name, 'a second marker with this name'); ids.add(m.name); }
    const y = m.on !== undefined ? onTop(m.on, m.at, m.name ?? m.kind) : floorAt(s, m.at[0], m.at[1]);
    if (y !== null) keep({ k: 'marker', kind: m.kind, at: [m.at[0], y, m.at[1]], name: m.name, value: m.value });
  }
  for (const st of ir.stations) {
    const s = space(st.space, st.id);
    if (s.formed && !insidePoly(footprintOf(s), st.at[0], st.at[1])) bad('formed', st.id, `outside formed space '${s.id}'s footprint`);
    if (ids.has(st.id)) bad('ids', st.id, 'a second station or marker with this name');
    ids.add(st.id);
    const y = st.on !== undefined ? onTop(st.on, st.at, st.id) : floorAt(s, st.at[0], st.at[1]);
    if (y !== null) keep({ k: 'marker', kind: 'station', at: [st.at[0], y, st.at[1]], name: st.id });
  }
  if (!ir.markers.some((m) => m.kind === 'spawn')) bad('markers', map.id, 'no spawn marker');

  if (fail.length) throw new GenError(fail);
  return { map, pieces: out, objects, bottom: B, top: highest };
}
