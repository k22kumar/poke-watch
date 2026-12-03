// World meshes from a WorldModel's render chunks (docs/RENDER3D.md "World meshes"; WORLDGEN3D Q16.4 as extended by
// Q23): a chunk carries welded positions, indices and a role, and no normals or colour. The renderer computes the
// normals here, across chunk borders, by each role's normal mode (`flat`, `crease` at the profile's crease angle,
// `smooth`), and bakes the per-vertex channels the world material reads: sky visibility, the lamp channel, a facet
// tone and the depth below the local top. Pure arrays, no three: src/render/three wraps them in geometry.
import { MATERIAL_ROLES as MODEL_ROLES, type MaterialRole } from '../../rules/materialroles';
import type { StyleRole } from '../../rules/styles/bindings';
import type { NormalMode } from '../../rules/styles/profiles';
import type { SurfaceChunk, WorldModel } from '../../world/model';
import { isAdapterModel } from '../../world/adapter';
import { LAMP_EPS, lampFalloff, skyVisibility, type LampEmitter } from './bake';
import { TopField } from './topfield';
import { contactAO, groundBlend, refine, type Pool } from './envbake';
import { bakeField, type EnvField } from './envfield';
import type { EnvTerms, PathLine } from '../../rules/envart';
import type { Skin } from '../../world/presentation';
import type { Layer, Part, Variant } from './builders';

export interface BuiltChunk {
  kind: 'terrain' | 'liquid';
  role?: StyleRole;
  liquid?: string;
  cx: number; cz: number;
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
  /** per vertex: sky visibility 0..1 */
  sky: Float32Array;
  /** per vertex: baked lamp light, linear RGB before the time-of-day strength */
  lamp: Float32Array;
  /** per vertex: a facet's tone seed in −1..1 (the same on every vertex of a plane) */
  facet: Float32Array;
  /** per vertex: m below the top of the column the face belongs to (0 on tops) */
  depth: Float32Array;
  /** G1b: how it is drawn (world casts shadows; dressing and cues receive them; the backdrop neither) and its colour
   *  variant (a waiting station's muted surfaces, strokes); the model's own chunks are 'world', 'base' */
  layer: Layer;
  variant: Variant;
  /** G1c: a chunk outside the world layer that casts shadows all the same (a tree's canopy) */
  cast?: boolean;
  /** EA2b, only when the build asked for the material base (`BuildOptions.env`): per vertex contact occlusion 0..1 (1 =
   *  open), and on ground chunks the blend weights [grass, dirt, moss, bank] */
  ao?: Float32Array;
  blend?: Float32Array;
}

export interface WorldBuild {
  chunks: BuiltChunk[];
  field: TopField;
  /** EA2b-R: the ground's field (envfield.ts), when the base asks for it (`terms.field` > 0) */
  envField?: EnvField;
  stats: {
    triangles: number; vertices: number; inputVertices: number;
    /** load-time cost, ms (performance.now when present, else 0). `parts` (G1c): the skins' chunk triangles removed
     *  and the builders' parts made; `normals`: everything after that but the bakes (face and vertex normals, the
     *  chunks' arrays). The four add up to the build. Until G1c `normals` started later and the builders' time was in
     *  no field: a `normals` figure recorded before then (docs/tasks/G1b.md) holds no builder time */
    ms: { field: number; parts: number; normals: number; bake: number };
    lamps: number;
    /** the most emitters reaching one vertex (Q20(c) as restated: docs/RENDER3D.md "Local light") */
    maxLampOverlap: number;
  };
}

export interface BuildOptions {
  /** by model role: a render-side role takes the normals of the model role it was split from (endgrain: trunk) */
  normalMode: (role: MaterialRole) => NormalMode;
  /** degrees */
  creaseAngle: number;
  lamps?: LampEmitter[];
  /** G1b, generated maps: the skins whose chunk triangles the builders replace, and the builders' parts (built once the
   *  top field exists: what a kit edge is exposed to) */
  skins?: Skin[];
  parts?: (field: TopField) => Part[];
  /** EA2b: bake the material base's channels (docs/RENDER3D.md "Environment art (EA2b)"); absent, none are made */
  env?: { terms: EnvTerms; paths: readonly PathLine[] };
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
/** positions within this distance are one vertex across chunk borders */
const Q = 1000;
const key = (x: number, y: number, z: number) => `${Math.round(x * Q)},${Math.round(y * Q)},${Math.round(z * Q)}`;
const srgbLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** a deterministic −1..1 tone from a plane (its normal and offset), so every face of one plane shares it */
function planeTone(nx: number, ny: number, nz: number, d: number): number {
  let h = Math.imul(Math.round(nx * 64) + 97, 73856093) ^ Math.imul(Math.round(ny * 64) + 89, 19349663) ^ Math.imul(Math.round(nz * 64) + 83, 83492791) ^ Math.imul(Math.round(d * 8), 2654435761);
  h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

/** a terrain chunk with the role the renderer draws it as (a model role, or a render-side role) */
type StyledChunk = Omit<SurfaceChunk, 'role'> & { role?: StyleRole; from?: MaterialRole; layer?: Layer; variant?: Variant; cast?: boolean };

/** a model's chunks less the triangles the skins name (src/world/presentation.ts Skin.faces): what the builders replace */
export function unskinned(model: WorldModel, skins: Skin[]): SurfaceChunk[] {
  const drop = new Map<number, [number, number][]>();
  for (const s of skins) for (const [c, first, n] of s.faces) { let l = drop.get(c); if (!l) drop.set(c, (l = [])); l.push([first, n]); }
  return model.surfaces.map((c, i) => {
    const d = drop.get(i);
    if (!d) return c;
    const gone = new Uint8Array(c.indices.length / 3);
    for (const [first, n] of d) gone.fill(1, first, first + n);
    const keep: number[] = [];
    for (let t = 0; t < gone.length; t++) if (!gone[t]) keep.push(c.indices[t * 3], c.indices[t * 3 + 1], c.indices[t * 3 + 2]);
    return { ...c, indices: Uint32Array.from(keep) };
  }).filter((c) => c.indices.length > 0);
}

/**
 * The render-side endgrain role (owner, 2026-11-27; docs/RENDER3D.md "Look values"): the up-facing faces of a `trunk`
 * chunk that lie on the top of a raised trunk box (a stump or a log: a box collider of role `trunk` standing above the
 * model's floor, where a tree's box stands on it) are drawn as `endgrain`; every other trunk face stays `trunk`. The
 * model and the adapter are not touched: a trunk chunk is split into two chunks over the same positions. Adapter maps
 * only (owner, 2026-11-28, G1a answer 5): since MODEL_VERSION 3 `endgrain` is a model role, and a generated model's
 * stumps and logs carry it in their own chunks, so its chunks are drawn as they are.
 */
export function withEndgrain(model: WorldModel): StyledChunk[] {
  if (!isAdapterModel(model)) return model.surfaces;
  const floor = model.bounds.min[1], tops: [number, number, number, number, number][] = [];
  for (const c of model.colliders) {
    if (c.shape !== 'box' || c.role !== 'trunk' || !(c.centre[1] - c.half[1] > floor + 1e-6)) continue;
    tops.push([c.centre[0] - c.half[0], c.centre[0] + c.half[0], c.centre[2] - c.half[2], c.centre[2] + c.half[2], c.centre[1] + c.half[1]]);
  }
  const out: StyledChunk[] = [];
  for (const c of model.surfaces) {
    if (c.material === 'liquid' || c.role !== 'trunk' || !tops.length) { out.push(c); continue; }
    const P = c.positions, I = c.indices, keep: number[] = [], grain: number[] = [];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
      const x = (P[a] + P[b] + P[d]) / 3, y = (P[a + 1] + P[b + 1] + P[d + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[d + 2]) / 3;
      // facing up (either winding: the adapter's faces are not consistently wound, F104) and on a raised trunk top
      const up = l > 0 && Math.abs(ny) / l > 0.5 && tops.some((q) => x > q[0] && x < q[1] && z > q[2] && z < q[3] && Math.abs(y - q[4]) < 1e-3);
      (up ? grain : keep).push(I[t], I[t + 1], I[t + 2]);
    }
    if (!grain.length) { out.push(c); continue; }
    out.push({ ...c, indices: Uint32Array.from(keep) }, { ...c, role: 'endgrain', from: 'trunk', indices: Uint32Array.from(grain) });
  }
  return out;
}

export function buildWorld(model: WorldModel, o: BuildOptions): WorldBuild {
  const t0 = now();
  const field = TopField.of(model);
  const t1 = now();
  const lamps = o.lamps ?? [];
  const cosCrease = Math.cos((o.creaseAngle * Math.PI) / 180);
  const env = o.env, ePools: Pool[] = env ? model.volumes.filter((v) => v.kind === 'liquid').map((v) => ({ x0: v.box.min[0], z0: v.box.min[2], x1: v.box.max[0], z1: v.box.max[2], top: v.box.max[1] })) : [];

  // face normals (unnormalised: their length is twice the area) of every terrain triangle, and the corners at each
  // distinct position across every terrain chunk with their angle: a vertex normal is the corner-angle-weighted mean
  // of the faces it keeps, so it does not depend on how a surface was split into triangles or chunks
  const tb0 = now();
  const base: StyledChunk[] = o.skins ? unskinned(model, o.skins) : withEndgrain(model);
  const extra: StyledChunk[] = (o.parts?.(field) ?? []).filter((p) => p.idx.length).map((p) => ({
    cx: 0, cz: 0, material: 'terrain', role: p.role, layer: p.layer, variant: p.variant, positions: Float32Array.from(p.pos), indices: Uint32Array.from(p.idx), ...(p.cast ? { cast: true } : {}),
  }));
  const tb1 = now();
  // EA2b: the ground's vertices carry the bakes, so a ground chunk is refined to `groundCell` first (one plane, so its
  // shape does not change)
  const gcell = o.env?.terms.groundCell ?? 0;
  const terrain = [...base.filter((c) => c.material !== 'liquid'), ...extra].map((c): StyledChunk => {
    if (!(gcell > 0) || (c.role ?? 'ground') !== 'ground' || (c.layer ?? 'world') !== 'world' || (c.variant ?? 'base') !== 'base') return c;
    const r = refine(c.positions, c.indices, gcell);
    return { ...c, positions: r.positions, indices: r.indices };
  });
  const liquids = base.filter((c) => c.material === 'liquid');
  const faceN: Float32Array[] = [];
  const corners = new Map<string, number[]>(); // position → [chunk, face, corner angle, …] triples
  const modeOf = (c: StyledChunk): NormalMode => { const role = c.role ?? 'ground'; return (MODEL_ROLES as readonly string[]).includes(c.from ?? role) ? o.normalMode(c.from ?? (role as MaterialRole)) : 'flat'; };
  // the corner table is read only by the crease and smooth modes: a map whose every role is flat (the shipped profile)
  // does not build it (G1c: the concept look draws about three times the triangles; the result is the same either way)
  const needCorners = terrain.some((c) => modeOf(c) !== 'flat');
  terrain.forEach((c, ci) => {
    const P = c.positions, I = c.indices, F = new Float32Array(I.length);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
      F[t] = uy * vz - uz * vy; F[t + 1] = uz * vx - ux * vz; F[t + 2] = ux * vy - uy * vx;
      if (needCorners) for (let k = 0; k < 3; k++) {
        const v = I[t + k] * 3, p = I[t + ((k + 1) % 3)] * 3, q = I[t + ((k + 2) % 3)] * 3, kk = key(P[v], P[v + 1], P[v + 2]);
        const ax = P[p] - P[v], ay = P[p + 1] - P[v + 1], az = P[p + 2] - P[v + 2], bx = P[q] - P[v], by = P[q + 1] - P[v + 1], bz = P[q + 2] - P[v + 2];
        const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
        const angle = la > 0 && lb > 0 ? Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by + az * bz) / (la * lb)))) : 0;
        let list = corners.get(kk);
        if (!list) corners.set(kk, (list = []));
        list.push(ci, t, angle);
      }
    }
    faceN.push(F);
  });

  const chunks: BuiltChunk[] = [];
  const SKY_REACH = 15.3, fx0 = field.x0 - SKY_REACH, fz0 = field.z0 - SKY_REACH, fx1 = field.x0 + field.nx * field.cell + SKY_REACH, fz1 = field.z0 + field.nz * field.cell + SKY_REACH;
  let triangles = 0, vertices = 0, inputVertices = 0, maxOverlap = 0;
  let bakeMs = 0;
  terrain.forEach((c, ci) => {
    const role = c.role ?? 'ground', mode = modeOf(c);
    const P = c.positions, I = c.indices, F = faceN[ci];
    inputVertices += P.length / 3;
    const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
    const seen = new Map<string, number>();
    for (let t = 0; t < I.length; t += 3) {
      const fl = Math.hypot(F[t], F[t + 1], F[t + 2]);
      if (fl < 1e-12) continue; // degenerate
      const fx = F[t] / fl, fy = F[t + 1] / fl, fz = F[t + 2] / fl;
      for (let k = 0; k < 3; k++) {
        const vi = I[t + k], v = vi * 3;
        let nx = fx, ny = fy, nz = fz;
        if (mode !== 'flat') {
          nx = ny = nz = 0;
          const list = corners.get(key(P[v], P[v + 1], P[v + 2]))!;
          for (let q = 0; q < list.length; q += 3) {
            const G = faceN[list[q]], g = list[q + 1], w = list[q + 2];
            const gl = Math.hypot(G[g], G[g + 1], G[g + 2]);
            if (gl < 1e-12) continue;
            if (mode === 'crease' && (G[g] * fx + G[g + 1] * fy + G[g + 2] * fz) / gl < cosCrease) continue;
            nx += (G[g] / gl) * w; ny += (G[g + 1] / gl) * w; nz += (G[g + 2] / gl) * w;
          }
          const l = Math.hypot(nx, ny, nz) || 1;
          nx /= l; ny /= l; nz /= l;
        }
        // corners share a vertex when their normals agree: in flat mode the faces of one plane, never two planes
        const kk = `${vi}|${Math.round(nx * 1e4)},${Math.round(ny * 1e4)},${Math.round(nz * 1e4)}`;
        let out = seen.get(kk);
        if (out === undefined) {
          out = pos.length / 3;
          seen.set(kk, out);
          pos.push(P[v], P[v + 1], P[v + 2]); nrm.push(nx, ny, nz);
        }
        idx.push(out);
      }
    }
    const n = pos.length / 3;
    const b0 = now();
    const sky = new Float32Array(n), lamp = new Float32Array(n * 3), facet = new Float32Array(n), depth = new Float32Array(n);
    const ao = env ? new Float32Array(n).fill(1) : undefined, blend = env && role === 'ground' && !(env.terms.field > 0) ? new Float32Array(n * 4) : undefined;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
      if (env && ao && !(x < fx0 || x > fx1 || z < fz0 || z > fz1)) {
        ao[i] = contactAO(field, x, y, z, nx, ny, nz, env.terms.aoReach);
        if (blend) groundBlend(field, env.terms, env.paths, ePools, x, y, z, blend, i * 4);
      } else if (blend) blend[i * 4] = 1;
      // past the field's edge by more than the horizon search reaches, nothing rises over a point: open sky, exactly
      // what the search returns there (G1c: the backdrop's vertices)
      sky[i] = x < fx0 || x > fx1 || z < fz0 || z > fz1 ? 1 : skyVisibility(field, x, y, z, nx, ny, nz);
      facet[i] = planeTone(nx, ny, nz, nx * x + ny * y + nz * z);
      // the column behind a steep face is the solid it belongs to
      const hl = Math.hypot(nx, nz), top = hl > 0.5 ? field.at(x - (nx / hl) * 0.26, z - (nz / hl) * 0.26) : y;
      depth[i] = Math.max(0, (Number.isFinite(top) ? top : y) - y);
      let overlap = 0;
      for (const L of lamps) {
        const w = lampFalloff(field, L, x, y, z, nx, ny, nz);
        if (w <= 0) continue;
        if (w * L.intensity > LAMP_EPS) overlap++;
        const k = w * L.intensity;
        lamp[i * 3] += srgbLin(L.colour[0]) * k; lamp[i * 3 + 1] += srgbLin(L.colour[1]) * k; lamp[i * 3 + 2] += srgbLin(L.colour[2]) * k;
      }
      if (overlap > maxOverlap) maxOverlap = overlap;
    }
    bakeMs += now() - b0;
    triangles += idx.length / 3; vertices += n;
    chunks.push({ kind: 'terrain', role, cx: c.cx, cz: c.cz, positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx), sky, lamp, facet, depth, layer: c.layer ?? 'world', variant: c.variant ?? 'base', ...(c.cast ? { cast: true } : {}), ...(ao ? { ao } : {}), ...(blend ? { blend } : {}) });
  });

  // liquids: flat, facing up (a liquid surface is level); open sky unless something is drawn over it. The depth channel
  // holds the liquid's depth under the vertex (G1c: a binding may draw its shallows lighter; a material with no shallow
  // colour never reads it): the shallowest of the model's liquid volumes that reach the vertex
  const pools = model.volumes.filter((v) => v.kind === 'liquid');
  for (const c of liquids) {
    const P = c.positions, n = P.length / 3;
    inputVertices += n;
    const nrm = new Float32Array(n * 3), sky = new Float32Array(n), lamp = new Float32Array(n * 3), deep = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let dmin = Infinity;
      for (const v of pools) if (P[i * 3] >= v.box.min[0] - 1e-3 && P[i * 3] <= v.box.max[0] + 1e-3 && P[i * 3 + 2] >= v.box.min[2] - 1e-3 && P[i * 3 + 2] <= v.box.max[2] + 1e-3 && Math.abs(P[i * 3 + 1] - v.box.max[1]) < 0.05) dmin = Math.min(dmin, v.box.max[1] - v.box.min[1]);
      deep[i] = Number.isFinite(dmin) ? dmin : 0;
      nrm[i * 3 + 1] = 1;
      sky[i] = skyVisibility(field, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0, 1, 0);
      for (const L of lamps) {
        const k = lampFalloff(field, L, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], 0, 1, 0) * L.intensity;
        lamp[i * 3] += srgbLin(L.colour[0]) * k; lamp[i * 3 + 1] += srgbLin(L.colour[1]) * k; lamp[i * 3 + 2] += srgbLin(L.colour[2]) * k;
      }
    }
    triangles += c.indices.length / 3; vertices += n;
    chunks.push({ kind: 'liquid', liquid: c.liquid ?? 'water', cx: c.cx, cz: c.cz, positions: P, normals: nrm, indices: c.indices, sky, lamp, facet: new Float32Array(n), depth: deep, layer: 'world', variant: 'base' });
  }
  // EA2b-R: the ground's field, from the terrain the walls' feet are read from
  const envField = env && env.terms.field > 0 ? bakeField(field, terrain, env.terms, env.paths, ePools) : undefined;
  const t3 = now();
  return { chunks, field, ...(envField ? { envField } : {}), stats: { triangles, vertices, inputVertices, ms: { field: t1 - t0, parts: tb1 - tb0, normals: t3 - tb1 - bakeMs - (envField?.ms ?? 0), bake: bakeMs + (envField?.ms ?? 0) }, lamps: lamps.length, maxLampOverlap: maxOverlap } };
}
