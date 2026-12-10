// The sun's shadows (task VS, docs/tasks/VS.md; docs/RENDER3D.md "Shadows (VS)"): which drawn things cast into the sun's
// shadow map and receive it, by class, and the dev parameters that switch each class's casting and receiving apart, for
// attributing the frame's cost. Pure data and parsing: render/three/view.ts applies it.
import { VEG_FAMILIES } from './envart';

/** the classes the shadow work measures apart: the low plants (in reach, under the decoration limit), the tall families
 *  (beyond the play edge), the great tree's group (the tree, its knoll and rocks), the world's meshes (terrain, pieces,
 *  canopies, the bench marker) and the Pokémon's cards */
export type ShadowClass = 'low' | 'tall' | 'gt' | 'world' | 'cards';
export const SHADOW_CLASSES: readonly ShadowClass[] = ['low', 'tall', 'gt', 'world', 'cards'];

/** the great tree's group (GT): the presets, the knoll and the rocks among its roots */
const GT_GROUP = new Set(['great-tree', 'great-tree-wide', 'great-tree-tall', 'gt-knoll', 'gt-boulder']);

/** a placed family's class: the great tree's group, a vegetation family that does not cast (the low plants), any other
 *  vegetation family (the tall ones), or the world (a non-vegetation prop such as the bench marker) */
export function shadowClassOf(family: string): ShadowClass {
  if (GT_GROUP.has(family)) return 'gt';
  const f = VEG_FAMILIES[family];
  if (!f) return 'world';
  return f.castShadow === false ? 'low' : 'tall';
}

/** the dev switches (`?nocast=<class,…>`, `?norecv=<class,…>`): the classes that do not cast into, or do not read, the
 *  sun's shadow map. Neither changes what a class would do by default; both only turn it off. Unknown names are ignored */
export interface ShadowDev { noCast: ReadonlySet<ShadowClass>; noRecv: ReadonlySet<ShadowClass> }
export function shadowDevOf(q: URLSearchParams): ShadowDev {
  const set = (k: string) => new Set((q.get(k) ?? '').split(',').map((s) => s.trim()).filter((s): s is ShadowClass => (SHADOW_CLASSES as readonly string[]).includes(s)));
  return { noCast: set('nocast'), noRecv: set('norecv') };
}

/** the vegetation's batches (task VS, the optimised baseline): the placed instances of a family's variant are drawn as
 *  one instanced batch per square cell of `cell[class]` metres (0: one batch over the whole map), each with its bounding
 *  sphere, so the main view and the shadow pass draw only the cells their frustum meets. Frustum culling only: never by
 *  distance (F248). A larger cell means fewer draw calls and coarser culling. The dev parameter `vegcell=<class>:<m>,…`
 *  moves one class's cell, and `vegcull=0` draws every batch whatever the frustum (the draw before VS) */
export interface VegBatching { cell: Record<ShadowClass, number>; cull: boolean; /** the batches' draw order among the
 *  opaque world (three's renderOrder: lower draws first; the world draws at 0). The plant materials can discard (the lens
 *  dissolve), and a tile-based GPU cannot remove what lies behind a discarding draw before it runs, so where they draw
 *  relative to the world sets what is shaded twice. Opaque, depth-tested drawing gives the same pixels in any order.
 *  Dev parameter `vegorder=<n>` */ order: number;
  /** where three reads a batch's instance matrices. three 0.187 keeps them in a uniform buffer when the batch's matrix
   *  array fits the renderer's uniform buffer limit (64 KB: up to 1024 instances), and then compares the whole array,
   *  value by value, at every draw of the batch in every pass (the view's and the shadow map's), uploading it when it
   *  changed. `attribute` gives each batch room for more matrices than the limit holds (its draw count stays its own), so
   *  three reads them as an instanced vertex attribute, uploaded once: the same matrices, the same pixels. Measured on the
   *  bench (VS): the frame 6.9 → 3.1 ms, the CPU's render 5.7 → 1.9 ms. `uniform` is the draw before VS. Dev parameter
   *  `vegmatrices=uniform|attribute` */ matrices: 'attribute' | 'uniform' }
export const VEG_BATCHING: VegBatching = { cell: { low: 0, tall: 0, gt: 0, world: 0, cards: 0 }, cull: true, order: 0, matrices: 'attribute' };

export function vegBatchingOf(q: URLSearchParams): VegBatching {
  const cell = { ...VEG_BATCHING.cell };
  for (const kv of (q.get('vegcell') ?? '').split(',')) {
    const [k, v] = kv.split(':'), m = Number(v);
    if ((SHADOW_CLASSES as readonly string[]).includes(k) && Number.isFinite(m) && m >= 0 && m <= 1000) cell[k as ShadowClass] = m;
  }
  const o = Number(q.get('vegorder'));
  const mx = q.get('vegmatrices');
  return {
    cell, cull: q.get('vegcull') !== '0' && VEG_BATCHING.cull, order: q.get('vegorder') !== null && Number.isInteger(o) && Math.abs(o) <= 10 ? o : VEG_BATCHING.order,
    matrices: mx === 'uniform' || mx === 'attribute' ? mx : VEG_BATCHING.matrices,
  };
}

/** the sun's shadow (task VS): `box` is the shadow before VS, one map of `box.size`² texels over a square of ±`box.extent`
 *  metres about the player (render/three/view.ts SHADOW_EXTENT, SHADOW_SIZE); `csm` is three's cascaded shadow maps
 *  (`CSMShadowNode`): `cascades` maps of `size`² texels, each fitted to a slice of the camera's view up to `far` metres
 *  (texel-snapped bounding spheres, so a shadow stays still while the camera moves), the slices split by `split`
 *  (three's `practical`, `uniform` or `logarithmic`), with blend bands between them when `fade`. One cascade is a single
 *  map fitted to the view. `margin` (m) reaches back toward the sun for casters outside the view. The default is the box
 *  until the owner approves a visible change (D44). Dev parameters: `shadowmode=box|csm`, `cascades=<1..4>`,
 *  `shadowsize=<texels>`, `shadowfar=<m>`, `csmsplit=<mode>`, `csmfade=0|1` */
export type CsmSplit = 'practical' | 'uniform' | 'logarithmic';
export interface SunShadow {
  mode: 'box' | 'csm';
  /** the filter: `pcf` (three's percentage-closer filter, its taps spread by the filter radius: before VS) or `basic`
   *  (one comparison a pixel). Dev parameter `shadowtype=pcf|basic` */
  filter: 'pcf' | 'basic';
  box: { extent: number; size: number };
  csm: { cascades: number; size: number; far: number; split: CsmSplit; fade: boolean; margin: number };
}
export const SUN_SHADOW: SunShadow = {
  mode: 'box',
  filter: 'pcf',
  box: { extent: 40, size: 2048 },
  csm: { cascades: 3, size: 2048, far: 80, split: 'practical', fade: true, margin: 60 },
};

/** how far the shadow map reaches every card (EA2a's oval stands in beyond it, rules/actorlight.ts `blobDrawn`), and from
 *  where: the box covers a square of ±extent about the player, so a circle of `extent − 2` m about the player fits it (2 m
 *  kept for the largest oval: EA2a's 38 m); the cascades cover the view to `far` metres of depth from the camera, so a
 *  circle of `far − 2` m about the eye in plan lies inside it unless the card stands over 2·√far metres above or below the
 *  eye (18 m at 80) */
export function shadowReachOf(S: SunShadow): { from: 'player' | 'eye'; reach: number } {
  return S.mode === 'csm' ? { from: 'eye', reach: S.csm.far - 2 } : { from: 'player', reach: S.box.extent - 2 };
}

const clampN = (v: string | null, lo: number, hi: number, d: number) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function sunShadowOf(q: URLSearchParams): SunShadow {
  const C = SUN_SHADOW.csm, m = q.get('shadowmode');
  const mode = m === 'csm' || m === 'box' ? m : SUN_SHADOW.mode;
  const split = (['practical', 'uniform', 'logarithmic'] as const).find((s) => s === q.get('csmsplit')) ?? C.split;
  return {
    mode,
    filter: q.get('shadowtype') === 'basic' ? 'basic' : q.get('shadowtype') === 'pcf' ? 'pcf' : SUN_SHADOW.filter,
    box: { ...SUN_SHADOW.box, size: Math.round(clampN(q.get('shadowsize'), 256, 4096, SUN_SHADOW.box.size)) },
    csm: {
      cascades: Math.round(clampN(q.get('cascades'), 1, 4, C.cascades)), size: Math.round(clampN(q.get('shadowsize'), 256, 4096, C.size)),
      far: clampN(q.get('shadowfar'), 10, 240, C.far), split, fade: q.has('csmfade') ? q.get('csmfade') !== '0' : C.fade, margin: C.margin,
    },
  };
}
