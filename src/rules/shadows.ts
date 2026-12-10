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

/** the vegetation's batches (task VS, the optimised baseline). Cells per batch culled to each view's frustum, and the
 *  batches' draw order, were measured and removed: neither changed the cost (docs/looksheet/2026-12-04-vegshadow) */
export interface VegBatching {
  /** where three reads a batch's instance matrices. three 0.187 keeps them in a uniform buffer when the batch's matrix
   *  array fits the renderer's uniform buffer limit (64 KB: up to 1024 instances), and then compares the whole array,
   *  value by value, at every draw of the batch in every pass (the view's and the shadow map's), uploading it when it
   *  changed. `attribute` gives each batch room for more matrices than the limit holds (its draw count stays its own), so
   *  three reads them as an instanced vertex attribute, uploaded once: the same matrices, the same pixels. Measured on the
   *  bench (VS): the frame interval 7.0 → 3.2 ms on the orbit (docs/looksheet/2026-12-04-vegshadow). `uniform` is the draw before VS. Dev parameter
   *  `vegmatrices=uniform|attribute` */
  matrices: 'attribute' | 'uniform';
}
export const VEG_BATCHING: VegBatching = { matrices: 'attribute' };

export function vegBatchingOf(q: URLSearchParams): VegBatching {
  const mx = q.get('vegmatrices');
  return { matrices: mx === 'uniform' || mx === 'attribute' ? mx : VEG_BATCHING.matrices };
}

/** the sun's shadow (task VS): `box` is the shadow before VS, one map of `box.size`² texels over a square of ±`box.extent`
 *  metres about the player (render/three/view.ts SHADOW_EXTENT, SHADOW_SIZE); `csm` is three's cascaded shadow maps
 *  (`CSMShadowNode`): `cascades` maps of `size`² texels, each fitted to a slice of the camera's view up to `far` metres
 *  (texel-snapped bounding spheres, so a shadow stays still while the camera moves), the slices split by `split`
 *  (three's `practical`, `uniform` or `logarithmic`), with blend bands between them when `fade`. One cascade is a single
 *  map fitted to the view. `margin` (m) reaches back toward the sun for casters outside the view. The default is the box
 *  until the owner approves a visible change (D44). The owner kept the box (2026-12-10, after the cascades' sheet
 *  docs/looksheet/2026-12-04-vegshadow/cascades: "Keep today's shadow"); the cascades stay a dev switch for a map larger
 *  than the box, two by default: three and four went over the frame's 4.0 ms GPU p95 on the walk, four on the orbit too (VS). Dev parameters: `shadowmode=box|csm`, `cascades=<1..4>`,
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
  csm: { cascades: 2, size: 2048, far: 80, split: 'practical', fade: true, margin: 60 },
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
