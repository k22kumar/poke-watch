// The environment art's loader and instanced draw (task EA2b; docs/RENDER3D.md "Environment art (EA2b)"): fetches a
// family's EAM1 file (src/render/world3d/eam.ts) by the manifest the build wrote (`__ENV_ART__`), makes one geometry per
// variant, and draws a map's placed props as instanced meshes through the world material family (a prop role's lens
// dissolve and the contact-occlusion attribute included). The files are never in the page: a map with no props fetches
// nothing.
import { BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, Quaternion, Vector3, type Mesh } from 'three/webgpu';
import type { PropPlacement } from '../../rules/envart';
import type { NodeMaterial } from 'three/webgpu';
import { parseEam, variantOf, type EamFile } from '../world3d/eam';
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

/** a geometry of one variant, with the attributes the world material reads (open sky, no lamp, the baked occlusion) */
function geometryOf(f: EamFile, k: number): BufferGeometry {
  const v = variantOf(f, k), n = v.positions.length / 3, g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(v.positions), 3));
  g.setAttribute('normal', new BufferAttribute(Float32Array.from(v.normals), 3));
  g.setAttribute('aSky', new BufferAttribute(new Float32Array(n).fill(1), 1));
  g.setAttribute('aLamp', new BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aFacet', new BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aDepth', new BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aAO', new BufferAttribute(Float32Array.from(v.ao), 1));
  g.setIndex(new BufferAttribute(Uint16Array.from(v.indices), 1));
  g.computeBoundingSphere();
  return g;
}

export interface PropStats { placed: number; triangles: number; draws: number; bytes: number }

/** the meshes of a map's props, one instanced mesh per (family, variant), standing on the top field. `material` is the
 *  prop role's world material. Returns the meshes and what they cost */
export async function buildProps(places: readonly PropPlacement[], field: TopField, material: NodeMaterial): Promise<{ meshes: Mesh[]; stats: PropStats }> {
  const meshes: Mesh[] = [], stats: PropStats = { placed: 0, triangles: 0, draws: 0, bytes: 0 };
  const groups = new Map<string, PropPlacement[]>();
  for (const p of places) { const k = `${p.family}|${p.variant}`; (groups.get(k) ?? groups.set(k, []).get(k)!).push(p); }
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), s = new Vector3(), t = new Vector3();
  for (const [key, list] of groups) {
    const [family, variant] = key.split('|');
    const f = await loadFamily(family), geo = geometryOf(f, Number(variant));
    const mesh = new InstancedMesh(geo, material, list.length);
    list.forEach((p, i) => {
      const y = field.at(p.at[0], p.at[1]);
      t.set(p.at[0], Number.isFinite(y) ? y : 0, p.at[1]); q.setFromAxisAngle(up, p.yaw); s.setScalar(p.scale);
      mesh.setMatrixAt(i, m.compose(t, q, s));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    meshes.push(mesh);
    stats.placed += list.length; stats.triangles += (geo.index!.count / 3) * list.length; stats.draws++;
    stats.bytes = Math.max(stats.bytes, f.meta.vertices * 10 + f.meta.indices * 2);
  }
  return { meshes, stats };
}
