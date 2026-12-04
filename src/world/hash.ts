// The map fingerprint (docs/WORLDGEN3D.md Q19.4, Q19(d); owner, G1a answer 7, 2026-11-28): a 64-bit FNV-1a hash
// (src/core/hash64.ts) of MODEL_VERSION, the generator's version and the canonical bytes of the gameplay model.
//
// Covered, in this order: the bounds; the colliders (since MODEL_VERSION 4, SH2: a hull's positions and indices, a
// trimesh's `closed` flag, each collider's object); the volumes; navInput (positions, indices, areas, off-mesh links and
// the volume-routing graph); the markers (their names are the stable keys stations and targets are found by); the spaces,
// the portals, the features, the breakables, the shape objects (id, category, pose, collider run, nav tiles, state) and
// the surface cells. Not covered: meta (the display name, the source label,
// the seeds), the render chunks, Dressing, a recipe's look, lighting. The requirements stamp (requirementsHash) is kept
// beside the fingerprint in the golden record, not inside it (Q19(d)).
//
// Canonical form: arrays with ids sorted by id (spaces, portals, features, breakables, cells by space); arrays without ids
// (colliders, volumes, markers) in emit order, which is a pure function of the map. Every value at the precision the model
// stores and gameplay reads (answer 7): a plain number as its f64 pattern (box centres and half extents are read in f64 by
// the controller, ROADMAP F70), a typed array's elements at their own width (f32 positions, u32 indices, u8 areas);
// little-endian; −0 as +0; a non-finite value is refused. Strings as UTF-8 with their length; an absent optional field is a
// 0 byte, a present one a 1 byte and the value.
import { Hash64 } from '../core/hash64';
import type { AuthoredMap } from './ir';
import { MODEL_VERSION, type Aabb, type Collider, type Marker, type OffMeshLink, type Volume, type When, type WorldModel } from './model';

const opt = <T>(h: Hash64, v: T | undefined, f: (v: T) => void) => { if (v === undefined) h.byte(0); else { h.byte(1); f(v); } };
const v3 = (h: Hash64, v: readonly number[]) => { h.f64(v[0]).f64(v[1]).f64(v[2]); };
const box = (h: Hash64, b: Aabb) => { v3(h, b.min); v3(h, b.max); };
const strs = (h: Hash64, a: readonly string[] | undefined) => opt(h, a, (x) => { h.u32(x.length); for (const s of x) h.str(s); });
const when = (h: Hash64, w: When | undefined) => opt(h, w, (x) => { if ('feature' in x) h.byte(1).str(x.feature).f64(x.state); else h.byte(2).str(x.env); });
const byId = <T extends { id: string | number }>(a: readonly T[]) => [...a].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));

function collider(h: Hash64, c: Collider) {
  h.str(c.shape).str(c.material).str(c.role).bool(c.blocksShots).bool(c.blocksSight).bool(c.foliage);
  opt(h, c.destructible, (d) => h.f64(d));
  when(h, c.when);
  opt(h, c.object, (o) => h.str(o));
  if (c.shape === 'box') { v3(h, c.centre); v3(h, c.half); h.f64(c.yaw); }
  else { h.f32s(c.positions); h.u32s(c.indices); if (c.shape === 'trimesh') h.bool(!!c.closed); }
}

function volume(h: Hash64, v: Volume) {
  h.str(v.kind); box(h, v.box);
  opt(h, v.level, (x) => h.f64(x)); opt(h, v.element, (x) => h.str(x)); opt(h, v.liquid, (x) => h.str(x));
  opt(h, v.levels, (x) => { h.u32(x.length); for (const l of x) h.str(l.env).f64(l.level); });
  opt(h, v.bed, (x) => h.f64(x)); opt(h, v.schedule, (x) => h.str(x)); opt(h, v.exposure, (x) => box(h, x));
  opt(h, v.team, (x) => h.str(x)); when(h, v.when);
}

function link(h: Hash64, l: OffMeshLink) { v3(h, l.a); v3(h, l.b); h.str(l.kind).bool(l.bidirectional); strs(h, l.needs); when(h, l.when); }

function marker(h: Hash64, m: Marker) {
  h.str(m.kind); v3(h, m.position);
  opt(h, m.name, (x) => h.str(x)); opt(h, m.radius, (x) => h.f64(x)); opt(h, m.height, (x) => h.f64(x)); opt(h, m.value, (x) => h.f64(x));
}

/** the gameplay model's canonical bytes, fed to a hash (exported for the precision test) */
export function hashModel(h: Hash64, M: WorldModel): Hash64 {
  h.u32(MODEL_VERSION).u32(M.meta.version);
  box(h, M.bounds);
  h.u32(M.colliders.length); for (const c of M.colliders) collider(h, c);
  h.u32(M.volumes.length); for (const v of M.volumes) volume(h, v);
  const N = M.navInput;
  h.f32s(N.positions).u32s(N.indices).u8s(N.areas);
  h.u32(N.links.length); for (const l of N.links) link(h, l);
  h.u32(N.routes.nodes.length); for (const n of N.routes.nodes) v3(h, n.position);
  h.u32(N.routes.edges.length);
  for (const e of N.routes.edges) { h.u32(e.a).u32(e.b).str(e.medium).f64(e.radius); strs(h, e.needs); when(h, e.when); }
  h.u32(M.markers.length); for (const m of M.markers) marker(h, m);
  const spaces = byId(M.spaces);
  h.u32(spaces.length);
  for (const s of spaces) {
    h.str(s.id).str(s.role); strs(h, s.tags);
    h.u32(s.footprint.length); for (const [x, z] of s.footprint) h.f64(x).f64(z);
    h.f64(s.floor); opt(h, s.ceiling ?? undefined, (c) => h.f64(c)); h.str(s.medium);
  }
  const portals = byId(M.portals);
  h.u32(portals.length); for (const p of portals) { h.str(p.id).str(p.a).str(p.b); v3(h, p.centre); h.f64(p.width).f64(p.height); }
  const features = byId(M.features);
  h.u32(features.length);
  for (const f of features) {
    h.str(f.id).str(f.kind).u32(f.states); v3(h, f.position);
    h.u32(f.navTiles.length); for (const st of f.navTiles) { h.u32(st.length); for (const [tx, tz] of st) h.f64(tx).f64(tz); }
  }
  const breakables = byId(M.breakables);
  h.u32(breakables.length); for (const b of breakables) { h.f64(b.id).str(b.archetype); v3(h, b.position); }
  const objects = byId(M.objects ?? []);
  h.u32(objects.length);
  for (const o of objects) {
    h.str(o.id).str(o.category).f64(o.pose.x).f64(o.pose.z).f64(o.pose.y).f64(o.pose.yaw);
    h.u32(o.colliders[0]).u32(o.colliders[1]);
    h.u32(o.navTiles.length); for (const [tx, tz] of o.navTiles) h.f64(tx).f64(tz);
    h.f64(o.state);
  }
  const cells = [...M.cells].sort((a, b) => (a.space < b.space ? -1 : a.space > b.space ? 1 : 0));
  h.u32(cells.length);
  for (const c of cells) { h.str(c.space).u32s(c.i).u32s(c.j).f32s(c.floor).u8s(c.material); strs(h, c.materials); }
  return h;
}

/** The map fingerprint: 16 hex digits */
export function gameplayHash(M: WorldModel): string {
  return hashModel(new Hash64(), M).hex();
}

/** The requirements stamp of an authored map (task SH3; Q19(d): a validation stamp kept beside the fingerprint in the
 *  golden record, never inside it). A generated map's stamp is its compiled requirements (Q14.5); an authored map's is
 *  what its gates are told to check: each station's id, space, plan point, the object it stands on, the width groups it
 *  must reach and must refuse, the capabilities it needs and the task it waits for, sorted by id. A planned layout
 *  change that adds or changes stations therefore changes the stamp, which scripts/hashrule.ts accepts with the reason
 *  line (Q19.6(b) as adjusted by (d)); a geometry change under unchanged stations still needs a version bump.
 *  tests/worldhash.test.ts checks every golden record's stamp against this. */
export function requirementsStamp(map: AuthoredMap): string {
  const h = new Hash64();
  h.str('authored-requirements').u32(map.ir.stations.length);
  for (const s of byId(map.ir.stations)) {
    h.str(s.id).str(s.space).f64(s.at[0]).f64(s.at[1]);
    opt(h, s.on, (o) => h.str(o));
    strs(h, s.reach); strs(h, s.refuse); strs(h, s.needs);
    opt(h, s.waits, (w) => h.str(w));
  }
  return h.hex();
}
