// The environment art's loader and instanced draw (task EA2b; docs/RENDER3D.md "Environment art (EA2b)"): fetches a
// family's EAM1 file (src/render/world3d/eam.ts) by the manifest the build wrote (`__ENV_ART__`), makes one geometry per
// variant, and draws a map's placed props as instanced meshes through the world material family (a prop role's lens
// dissolve and the contact-occlusion attribute included). The files are never in the page: a map with no props fetches
// nothing.
import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, type Mesh } from 'three/webgpu';
import type { PropPlacement } from '../../rules/envart';
import type { NodeMaterial } from 'three/webgpu';
import { parseEam, partsOf, variantBounds, variantOf, type EamFile } from '../world3d/eam';
import { attributeRoom, groupPlacements } from '../world3d/envbatch';
import type { TopField } from '../world3d/topfield';

/** family id → the file's path relative to the page; defined by the side file's build (scripts/build.mjs) */
declare const __ENV_ART__: Record<string, string>;
const MANIFEST: Record<string, string> = typeof __ENV_ART__ === 'undefined' ? {} : __ENV_ART__;

const cache = new Map<string, Promise<EamFile>>();

/** a family's file, fetched once */
export function loadFamily(family: string): Promise<EamFile> {
  const path = MANIFEST[family];
  if (!path) return Promise.reject(new Error(`envassets: no file for family '${family}' (known: ${Object.keys(MANIFEST).join(', ') || 'none'})`));
  let p = cache.get(path);
  if (!p) {
    p = fetch(new URL(path, location.href).href).then((r) => { if (!r.ok) throw new Error(`envassets: ${path}: ${r.status}`); return r.arrayBuffer(); }).then(parseEam);
    cache.set(path, p);
  }
  return p;
}

/** the geometries of one variant, one per part (sharing the vertex attributes), with the attributes the world material
 *  reads (open sky, no lamp, the baked occlusion, EA2c's painted shade) */
function geometriesOf(f: EamFile, k: number, fallback: string): { slot: string; geo: BufferGeometry }[] {
  const v = variantOf(f, k), n = v.positions.length / 3;
  const attrs: Record<string, BufferAttribute> = {
    position: new BufferAttribute(Float32Array.from(v.positions), 3), normal: new BufferAttribute(Float32Array.from(v.normals), 3),
    aSky: new BufferAttribute(new Float32Array(n).fill(1), 1), aLamp: new BufferAttribute(new Float32Array(n * 3), 3),
    aFacet: new BufferAttribute(new Float32Array(n), 1), aDepth: new BufferAttribute(new Float32Array(n), 1),
    aAO: new BufferAttribute(Float32Array.from(v.ao), 1), aShade: new BufferAttribute(Float32Array.from(v.shade), 1),
  };
  return partsOf(f, k, fallback).map((p) => {
    const g = new BufferGeometry();
    for (const [name, a] of Object.entries(attrs)) g.setAttribute(name, a);
    g.setIndex(new BufferAttribute((v.indices instanceof Uint32Array ? Uint32Array : Uint16Array).from(v.indices.subarray(p.ifirst, p.ifirst + p.icount)), 1));
    g.computeBoundingSphere();
    return { slot: p.slot, geo: g };
  });
}

export interface PropStats { placed: number; triangles: number; draws: number; bytes: number; families: number }

/** the meshes of a map's props, one instanced mesh per (family, variant, part), standing on the top field (or at the
 *  placement's own height, `y`). `material(family, slot)` gives a part's world material: the bench marker's is the
 *  `cover` role's, a plant part's its colour slot's (EA2c). Returns the meshes and what they cost */
export interface PropDraw {
  /** does the family cast into the sun's shadow map, and read it */
  casts?: (family: string) => boolean; receives?: (family: string) => boolean;
  /** VS: the batch cell of a family (m; 0: one batch over the map), and whether batches are culled to each view's frustum
   *  (their bounding spheres; src/rules/shadows.ts VEG_BATCHING) */
  cell?: (family: string) => number; cull?: boolean;
  /** VS: the batches' draw order (three's renderOrder; the world draws at 0) */
  order?: number;
  /** VS: the renderer's uniform buffer limit (bytes) when the batches' matrices are to be read as a vertex attribute
   *  (src/rules/shadows.ts `VegBatching.matrices`); absent, three chooses (the draw before VS) */
  uniformLimit?: number;
}

export async function buildProps(places: readonly PropPlacement[], field: TopField, material: (family: string, slot: string) => NodeMaterial, draw: PropDraw = {}): Promise<{ meshes: Mesh[]; stats: PropStats }> {
  const casts = draw.casts ?? (() => true), receives = draw.receives ?? (() => true), cellOf = draw.cell ?? (() => 0), cull = draw.cull ?? false;
  const meshes: Mesh[] = [], stats: PropStats = { placed: 0, triangles: 0, draws: 0, bytes: 0, families: 0 };
  const files = new Set<string>();
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), s = new Vector3(), t = new Vector3();
  for (const { family, variant, list } of groupPlacements(places, cellOf)) {
    const f = await loadFamily(family);
    if (!files.has(family)) { files.add(family); stats.bytes += f.meta.vertices * (f.shade ? 11 : 10) + f.meta.indices * (f.meta.index32 ? 4 : 2); }
    const k = Math.min(Number(variant), f.meta.variants.length - 1), vh = variantBounds(f, k).height;
    for (const { slot, geo } of geometriesOf(f, k, family)) {
      const room = draw.uniformLimit !== undefined ? attributeRoom(list.length, draw.uniformLimit) : list.length;
      const mesh = new InstancedMesh(geo, material(family, slot), room);
      mesh.count = list.length;
      list.forEach((p, i) => {
        const y = p.y ?? field.at(p.at[0], p.at[1]);
        t.set(p.at[0], Number.isFinite(y) ? y : 0, p.at[1]); q.setFromAxisAngle(up, p.yaw); s.setScalar(p.height !== undefined && vh > 0 ? p.height / vh : p.scale);
        mesh.setMatrixAt(i, m.compose(t, q, s));
      });
      mesh.instanceMatrix.needsUpdate = true;
      // VS: the batch's bounding sphere covers every instance (the materials move no vertex), so culling it to a view's
      // frustum never removes a drawn pixel
      mesh.computeBoundingSphere();
      mesh.castShadow = casts(family); mesh.receiveShadow = receives(family); mesh.frustumCulled = cull; mesh.renderOrder = draw.order ?? 0;
      meshes.push(mesh);
      stats.triangles += (geo.index!.count / 3) * list.length; stats.draws++;
    }
    stats.placed += list.length;
  }
  stats.families = files.size;
  return { meshes, stats };
}
