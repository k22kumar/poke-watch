// `build` (docs/WORLDGEN3D.md Q1 stage 4, Q5 kit v1; task G1a): the space IR to pieces. A piece is IR-dimensioned
// geometry or a gameplay-tier archetype proxy, in lattice cells, carrying role ids only (Q1d). `emit` turns pieces into
// the WorldModel. A builder fails loudly (Q1c): a typed failure, never a degraded piece.
//
// The kit (first version, rectangles only; owner, G1a answer 6):
//   floor     every space: one box from the bounds floor to its floor height (Q3: one floor box per room), less the
//             spaces nested in its rectangle (a pond in a field, a terrace on it: each builds its own floor there). A
//             liquid space's floor is its bed: not walkable (D10-3), with the liquid above it to the space's ceiling.
//             Two spaces overlap in plan only by nesting (stacked spaces are not in the first kit)
//   room      a space with an enclosure: wall boxes outside its rectangle on the listed edges, from the bounds floor to
//             its ceiling, with each portal cut as an opening (a lintel over it when the rung is under the ceiling; a
//             window's opening filled by a body-only grate, Q5b), and a roof slab of rules.gen.slab over it
//   roof      a space with a ceiling and no enclosure: the roof slab alone (an overhang)
//   block     a structure on a space's floor (a terrace, a jump block, a wall, a pillar)
//   ramp      a ramp or stairs link: a sloped solid (a wedge) over its rectangle; stairs collide as a slope (Q3a); with
//             its cheeks, walls along both sides to the clear height of everything (3.70 m) over the lower floor
//   proxy     an archetype's proxy boxes on a space's floor
//   volume    a hazard, kill, concealment or barrier box; a liquid space's liquid
//   marker    the spawn, throwables, target places, landmarks, and every station
// Every box but an overhead slab stands on the bounds floor (its bottom buried, as the adapter's columns: src/nav/build.ts
// then rasterises only its sides) and records `base`, the floor its visible sides start from.
import type { AuthoredMap, Edge, IRSpace, Lat, Rect } from '../ir';
import type { MaterialRole } from '../../rules/materialroles';
import type { Envelope } from '../../rules/envelope';
import { topFault } from '../../rules/envelope';
import { archetypeOf, type ArchetypeKind } from '../../rules/archetypes';
import type { MarkerKind, TeamId, VolumeKind } from '../model';
import { contains, overlaps, subtract } from './rects';
import { dcos, dsin } from '../../core/detmath';
import { convexHull, HullError } from './hull';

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

/** SPIKE G0b: one convex part of an IRShape, its hull in absolute lattice cells */
export interface ConvexPiece {
  k: 'convex'; id: string; pts: [Lat, Lat, Lat][]; tris: number[];
  role: MaterialRole; top: MaterialRole; kind: ArchetypeKind; walk: boolean; as: 'hull' | 'mesh';
}

/** SPIKE SH0: a turned box in metres (centre, half extents, yaw about +y): Rapier's cuboid with a rotation */
export interface TBoxPiece {
  k: 'tbox'; id: string; centre: [number, number, number]; half: [number, number, number]; yaw: number;
  role: MaterialRole; top: MaterialRole; kind: ArchetypeKind; walk: boolean;
}

export type Piece = BoxPiece | RampPiece | LiquidPiece | VolumePiece | MarkerPiece | TerrainPiece | ConvexPiece | TBoxPiece;

export interface Built {
  map: AuthoredMap;
  pieces: Piece[];
  /** the bounds floor (cells): a metre under the lowest floor */
  bottom: Lat;
  /** the highest top any piece reaches (cells) */
  top: Lat;
}

const cells = (E: Envelope, m: number) => Math.round(m / E.lattice);
const isInt = (n: number) => Number.isInteger(n);

/** Build the pieces of an authored map's space IR (Q22.1: the range enters the pipeline here). Throws GenError. */
export function build(map: AuthoredMap, E: Envelope): Built {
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
  for (const a of ir.spaces) for (const c of ir.spaces) {
    if (a === c || !overlaps(a.rect, c.rect)) continue;
    if (a.id < c.id && contains(a.rect, c.rect) && contains(c.rect, a.rect)) bad('overlap', `${a.id} | ${c.id}`, 'two spaces on one rectangle');
    else if (a.id < c.id && !contains(a.rect, c.rect) && !contains(c.rect, a.rect)) bad('overlap', `${a.id} | ${c.id}`, 'spaces overlap in plan without nesting');
  }
  /** the spaces nested in s's rectangle */
  const nested = (s: IRSpace) => ir.spaces.filter((c) => c !== s && contains(s.rect, c.rect) && !contains(c.rect, s.rect));
  /** the smallest space s is nested in */
  const parentOf = (s: IRSpace): IRSpace | null => {
    let parent: IRSpace | null = null;
    for (const p of ir.spaces) if (p !== s && contains(p.rect, s.rect) && !contains(s.rect, p.rect) && (!parent || contains(parent.rect, p.rect))) parent = p;
    return parent;
  };
  // a nested space raised over the space around it is a solid's top there (Q15.5): a legal top
  for (const s of ir.spaces) {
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
  for (const p of ir.portals) { space(p.a, p.id); space(p.b, p.id); }

  // blocks
  for (const b of ir.blocks) {
    const s = space(b.space, b.id);
    rectOk(b.rect, b.id);
    const f = topFault(E, b.top * E.lattice);
    if (f) bad('top', b.id, f);
    const over = b.bottom !== undefined && b.bottom > 0;
    if (over && !(b.top > b.bottom!)) bad('block', b.id, 'its top is not above its bottom');
    keep({ k: 'box', id: `block:${b.id}`, min: [b.rect.x0, over ? s.floor + b.bottom! : B, b.rect.z0], max: [b.rect.x1, s.floor + b.top, b.rect.z1], role: b.side, top: b.surface, kind: 'solid', world: over ? 'deck' : 'terrain', walk: !!b.walk, base: over ? s.floor + b.bottom! : s.floor, under: over });
  }

  // ramps and stairs
  for (const l of ir.links) {
    space(l.a, l.id); space(l.b, l.id);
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

  // SPIKE G0b: convex-part shapes (no top rule: the spike measures what the restrictions guard)
  for (const sh of ir.shapes ?? []) {
    const s = space(sh.space, sh.id);
    if (sh.mesh) {
      // SPIKE SH0: the exact-mesh fallback: a closed mesh as given (heights above the floor)
      const pts = sh.mesh.pts.map(([x, y, z]) => [x, s.floor + y, z] as [Lat, Lat, Lat]);
      keep({ k: 'convex', id: `shape:${sh.id}:mesh`, pts, tris: sh.mesh.tris.slice(), role: sh.role, top: sh.top ?? sh.role, kind: sh.kind, walk: !!sh.walk, as: 'mesh' });
      highest = Math.max(highest, ...pts.map((p) => p[1]));
    }
    sh.parts.forEach((part, i) => {
      const abs = part.map(([x, y, z]) => [x, s.floor + y, z] as [Lat, Lat, Lat]);
      if (sh.as === 'tbox') {
        // SPIKE SH0: the part's bounding box in its own turned frame (metres, f64, detmath): a turned box collider
        const yaw = sh.yaws?.[i] ?? 0, cs = dcos(yaw), sn = dsin(yaw), L = E.lattice;
        let cx = 0, cz = 0;
        for (const p of abs) { cx += p[0] * L; cz += p[2] * L; }
        cx /= abs.length; cz /= abs.length;
        let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const p of abs) {
          const x = p[0] * L - cx, z = p[2] * L - cz, lx = x * cs + z * sn, lz = -x * sn + z * cs;
          a0 = Math.min(a0, lx); a1 = Math.max(a1, lx); b0 = Math.min(b0, lz); b1 = Math.max(b1, lz); y0 = Math.min(y0, p[1] * L); y1 = Math.max(y1, p[1] * L);
        }
        const ox = (a0 + a1) / 2, oz = (b0 + b1) / 2;
        keep({ k: 'tbox', id: `shape:${sh.id}:${i}`, centre: [cx + ox * cs - oz * sn, (y0 + y1) / 2, cz + ox * sn + oz * cs], half: [(a1 - a0) / 2, (y1 - y0) / 2, (b1 - b0) / 2], yaw, role: sh.role, top: sh.top ?? sh.role, kind: sh.kind, walk: !!sh.walk });
        highest = Math.max(highest, Math.round(y1 / L));
        return;
      }
      if (sh.as === 'box') {
        const xs = abs.map((p) => p[0]), ys = abs.map((p) => p[1]), zs = abs.map((p) => p[2]);
        const y0 = Math.min(...ys);
        keep({ k: 'box', id: `shape:${sh.id}:${i}`, min: [Math.min(...xs), y0 <= s.floor ? B : y0, Math.min(...zs)], max: [Math.max(...xs), Math.max(...ys), Math.max(...zs)], role: sh.role, top: sh.top ?? sh.role, kind: sh.kind, world: 'wall', walk: !!sh.walk, base: Math.max(y0, s.floor), under: y0 > s.floor });
        return;
      }
      try {
        const H = convexHull(abs);
        keep({ k: 'convex', id: `shape:${sh.id}:${i}`, pts: H.pts, tris: H.tris, role: sh.role, top: sh.top ?? sh.role, kind: sh.kind, walk: !!sh.walk, as: sh.as ?? 'hull' });
        highest = Math.max(highest, ...H.pts.map((p) => p[1]));
      } catch (e) { if (e instanceof HullError) bad('hull', `${sh.id}/${i}`, e.message); else throw e; }
    });
  }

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
    keep({ k: 'marker', kind: m.kind, at: [m.at[0], floorAt(s, m.at[0], m.at[1]), m.at[1]], name: m.name, value: m.value });
  }
  for (const st of ir.stations) {
    const s = space(st.space, st.id);
    if (ids.has(st.id)) bad('ids', st.id, 'a second station or marker with this name');
    ids.add(st.id);
    keep({ k: 'marker', kind: 'station', at: [st.at[0], floorAt(s, st.at[0], st.at[1]), st.at[1]], name: st.id });
  }
  if (!ir.markers.some((m) => m.kind === 'spawn')) bad('markers', map.id, 'no spawn marker');

  if (fail.length) throw new GenError(fail);
  return { map, pieces: out, bottom: B, top: highest };
}
