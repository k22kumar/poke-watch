// Environment art: the pipeline's data and the material base's terms (task EA2b; docs/ENVIRONMENT_ART.md 6.1, 6.3, 6.4;
// docs/RENDER3D.md "Environment art (EA2b)"). Presentation only: nothing here is hashed, and nothing here changes a frame
// unless the page asks for it (`?envart=1`, or the art bench, which asks for it by default). Every number a comparison
// moves is a field of `EnvArtLayer`, so a treatment can be switched and compared (EA1 answer 2).
//
// Three parts:
//   ASSET_FAMILIES  the specification of each asset family as data (the pipeline's step 1): its generator, its pinned
//                   tool, its seeds, its triangle budget, its palette roles, its placement rule, the states it has
//   ENV_TERMS       the material base: baked contact occlusion, the lit-top tint, world-space colour variation and the
//                   ground's blend weights (grass, dirt, moss, bank), with their defaults
//   ATMOSPHERE      light and air values per art key, as data (the fixed hour, the fog's reach)

/** how an asset family is made */
export interface FamilyRecord {
  id: string;
  /** `blender`: an offline script writes one file with every variant; `code`: a generator runs at load */
  generator: 'blender' | 'code';
  /** the repository script and the version the outputs are pinned to (blender only) */
  script?: string;
  tool?: string;
  /** one seed per variant: the same seeds give the same file */
  seeds: number[];
  /** triangles per variant, at most (docs/ENVIRONMENT_ART.md 6.2) */
  budget: number;
  /** the style roles the piece is coloured by: it draws with the world material of the first (palette, never a texture) */
  roles: string[];
  /** where it may stand (the decoration rules of docs/WORLDGEN3D.md R6/R7 still apply to anything near a body) */
  placement: string;
  /** does a gameplay state change how it looks (burn, freeze, break)? false until a family has one (6.6) */
  states: boolean;
  /** the committed file (content/env/), copied to dist/art/env/ with its content hash by the build */
  file: string;
}

/** the families the pipeline has built so far. EA2b builds one, the bench marker: a proof of the pipeline and a scale
 *  reference on the bench. Rocks, cliffs and roots are EA2d's, trees and plants EA2c's, water EA2e's */
export const ASSET_FAMILIES: Record<string, FamilyRecord> = {
  'bench-marker': {
    id: 'bench-marker', generator: 'blender', script: 'tools/blender/ea2b_marker.py', tool: 'Blender 5.3.0',
    seeds: [11, 23, 37], budget: 160, roles: ['cover'], placement: 'bench only: a scale reference, never in the range', states: false,
    file: 'content/env/bench-marker.eam',
  },
};

/** where the build copies the files, relative to the page (fetched at load, never inside dist/index.html) */
export const ENV_ASSET_DIR = 'art/env/';

/** the loader's file format (docs/RENDER3D.md "Environment art (EA2b)": the D10 choice, its numbers) */
export const EAM = {
  magic: 'EAM1',
  /** positions: 16-bit over the piece's own bounds; normals: 8-bit per axis; occlusion: 8-bit */
  positionBits: 16, normalBits: 8, aoBits: 8,
} as const;

/** the material base's terms. Each is a strength, 0 builds no node (the family's own rule for paint terms) */
export interface EnvTerms {
  /** the contact occlusion's share of the ambient it removes (baked per vertex at load from the top field) */
  ao: number;
  /** the share of the occlusion that also darkens the key light's diffuse (a painted contact shadow: under a high sun the
   *  ambient alone hardly shows it, 0.03 of the frame's lightness at a wall's foot in the first round) */
  aoDirect: number;
  /** how far from a vertex a surface counts as touching (m) */
  aoReach: number;
  /** up-facing faces lean toward the role's lit colour: the share, and the warm tint it leans to (sRGB 0..1) */
  litTop: number;
  litTint: [number, number, number];
  /** world-space colour variation: value (a share of the colour), hue (a push toward warm or cool), the two fields' wave
   *  lengths (m) */
  varValue: number;
  varHue: number;
  varLong: number;
  varShort: number;
  /** the ground's blend of grass, dirt, moss and bank, with the width of a noise-broken edge (m) and the moss colour
   *  (sRGB 0..1). Off with `blend` 0 */
  blend: number;
  blendEdge: number;
  mossColour: [number, number, number];
  /** how far a bank's soil reaches from the water's edge, and how far moss climbs from a wall's foot (m) */
  bankReach: number;
  mossReach: number;
  /** the ground's vertex spacing once refined to carry the bakes (m) */
  groundCell: number;
}

export const ENV_TERMS: EnvTerms = {
  ao: 0.8, aoDirect: 0.6, aoReach: 1.6,
  litTop: 0.3, litTint: [1, 0.86, 0.66],
  varValue: 0.18, varHue: 0.08, varLong: 14, varShort: 3.2,
  blend: 1, blendEdge: 0.8, mossColour: [0.40, 0.55, 0.30],
  bankReach: 2.4, mossReach: 1.2, groundCell: 0.75,
};

/** a worn path as a polyline on the ground and its width (m): the dirt weight rises toward its centre line */
export interface PathLine { points: [number, number][]; width: number }

/** light and air per art key (docs/ENVIRONMENT_ART.md 6.4). A field absent leaves the binding's own value */
export interface Atmosphere {
  /** the fixed hour of the map (D12): the sun's height is the light's, F206 */
  hour?: number;
  /** a multiple of the binding's fog distances (aerial perspective tuned on the map's own distances) */
  fogScale?: number;
}

export const ATMOSPHERE: Record<string, Atmosphere> = {
  basin: { fogScale: 1 },
};

/** what a page asks for: terms (the defaults with the page's overrides), or null when it asks for nothing */
export interface EnvArtLayer { terms: EnvTerms; paths: PathLine[]; atmosphere: Atmosphere }

/** a map's own paths (worn ground between places, docs/ENVIRONMENT_ART.md 6.5 rule 3). Data here, not registered by the
 *  map's file: the scene's side file imports this file and never the maps. The bench's: spawn to the pond's bank, and a
 *  branch to the terrace's stairs (metres) */
export const ENV_PATHS: Record<string, PathLine[]> = {
  artbench: [
    { points: [[0, 14], [3, 10], [8, 9], [13, 12], [15, 14]], width: 2.2 },
    { points: [[3, 10], [-4, 4], [-12, -1], [-20, 0], [-27, -1.5]], width: 1.8 },
  ],
};

/** the maps that draw with the base unless `?envart=0` says otherwise: the art bench (EA2b) */
export const ENV_ON_BY_DEFAULT: ReadonlySet<string> = new Set(['artbench']);

/** an asset placed on a map: the family, a variant index, the plan point (m), the turn (rad) and a uniform scale. The
 *  piece stands on the top field at its point. Presentation only: no collider, so it obeys the decoration rules where a
 *  body can reach it (the bench's markers stand beside the walking lines, not on them) */
export interface PropPlacement { family: string; variant: number; at: [number, number]; yaw: number; scale: number }
/** the 1 m markers of the bench: a scale reference at each place the contact sheet reads (beside the path, at the bank, at
 *  the wall's foot), neighbours of different variants so the variants' differences show */
export const ENV_PROPS: Record<string, PropPlacement[]> = {
  artbench: [
    { family: 'bench-marker', variant: 0, at: [5.6, 12.4], yaw: 0.4, scale: 1 },
    { family: 'bench-marker', variant: 1, at: [6.4, 12.8], yaw: 2.1, scale: 1 },
    { family: 'bench-marker', variant: 2, at: [12.4, 13.8], yaw: 4.0, scale: 1 },
    { family: 'bench-marker', variant: 0, at: [-23.5, -4.9], yaw: 1.2, scale: 1 },
    { family: 'bench-marker', variant: 1, at: [-21.0, -4.9], yaw: 3.3, scale: 1.4 },
    { family: 'bench-marker', variant: 2, at: [-4.2, 17.5], yaw: 5.2, scale: 1 },
  ],
};

/** `?envart=1` turns the base on (the bench turns it on itself; `envart=0` turns it off there for a comparison).
 *  Overrides, each a strength: `envao`, `envlit`, `envvar`, `envhue`, `envblend`, `envreach` (the occlusion's reach, m),
 *  `envedge`; `envfog` (the fog's scale) and `envhour`. `mapId` selects the map's own paths */
export function envArtOf(q: URLSearchParams, mapId: string, artKey: string): EnvArtLayer | null {
  const flag = q.get('envart'), onByDefault = ENV_ON_BY_DEFAULT.has(mapId);
  if (flag === '0' || (flag === null && !onByDefault)) return null;
  const num = (k: string): number | undefined => { const v = q.get(k); if (v === null || v === '') return undefined; const n = Number(v); return Number.isFinite(n) ? n : undefined; };
  const t: EnvTerms = { ...ENV_TERMS, litTint: [...ENV_TERMS.litTint], mossColour: [...ENV_TERMS.mossColour] };
  const set = <K extends keyof EnvTerms>(k: K, v: number | undefined) => { if (v !== undefined) (t[k] as number) = Math.max(0, v); };
  set('ao', num('envao')); set('aoDirect', num('envaodirect')); set('litTop', num('envlit')); set('varValue', num('envvar')); set('varHue', num('envhue'));
  set('blend', num('envblend')); set('aoReach', num('envreach')); set('blendEdge', num('envedge'));
  const atmosphere: Atmosphere = { ...(ATMOSPHERE[artKey] ?? {}) };
  const fog = num('envfog'), hour = num('envhour');
  if (fog !== undefined && fog > 0) atmosphere.fogScale = fog;
  if (hour !== undefined) atmosphere.hour = hour;
  return { terms: t, paths: ENV_PATHS[mapId] ?? [], atmosphere };
}
