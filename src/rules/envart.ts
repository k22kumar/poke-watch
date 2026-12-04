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
//   ENV_LIGHTS      the light's presets (EA2b-R): the sun's height and turn, its colour and strength, the shade's colour
//                   and strength, each a dev parameter
import type { LightOverride } from './styles/timeofday';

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
  /** EA2c: does it cast into the sun's shadow map (default true)? Low plants do not: under the decoration limit their
   *  shadows hardly show, and the shadow pass would draw them all again (the frame budget, the sheet's mark 1) */
  castShadow?: boolean;
}


/** EA2c: the vegetation families (docs/ENVIRONMENT_ART.md 6.2; docs/RENDER3D.md "Environment art (EA2c)"). One Blender
 *  script writes them all (`tools/blender/ea2c_vegetation.py`, Blender 5.3.0), one EAM2 file each, every variant inside.
 *  `placement` is where the bench puts it: `piece` (drawn over a gameplay piece's proxy, fitted within its tolerance),
 *  `low` (in reach, under the decoration limit), `beyond` (where no body reaches: beyond the play edge), `backdrop` */
const VEG = 'tools/blender/ea2c_vegetation.py', B53 = 'Blender 5.3.0';
const veg = (id: string, seeds: number[], budget: number, roles: string[], placement: string, castShadow = true): FamilyRecord =>
  ({ id, generator: 'blender', script: VEG, tool: B53, seeds, budget, roles, placement, states: false, file: `content/env/${id}.eam`, castShadow });
export const VEG_FAMILIES: Record<string, FamilyRecord> = {
  'tree-broadleaf': veg('tree-broadleaf', [101, 102, 103, 104, 105, 106], 1500, ['bark', 'leaf'], 'piece: the tree archetype (trunk solid to 3.70 m, the canopy above reach); beyond'),
  'tree-berry': veg('tree-berry', [201, 202, 203], 1200, ['bark', 'leaf', 'berry'], 'beyond (its canopy is below reach)'),
  'bush-berry': veg('bush-berry', [301, 302, 303], 600, ['leaf', 'berry'], 'beyond'),
  'bush-broadleaf': veg('bush-broadleaf', [311, 312, 313], 600, ['leaf-low'], 'beyond'),
  bamboo: veg('bamboo', [401, 402, 403], 800, ['bamboo', 'bamboo-leaf'], 'beyond'),
  tuft: veg('tuft', [501, 502, 503, 504], 60, ['grass'], 'low', false),
  'leaf-clump': veg('leaf-clump', [511, 512, 513, 514], 60, ['leaf-low'], 'low', false),
  fern: veg('fern', [521, 522, 523, 524], 60, ['leaf-low'], 'low (scaled under the limit); beyond at full size', false),
  daisy: veg('daisy', [531, 532, 533, 534], 60, ['stem', 'petal-white', 'petal-yellow'], 'low', false),
  foxglove: veg('foxglove', [541, 542, 543, 544], 60, ['stem', 'leaf-low', 'petal-pink'], 'beyond'),
  reed: veg('reed', [551, 552, 553, 554], 60, ['reed'], 'beyond'),
  stump: veg('stump', [601, 602], 200, ['bark', 'endgrain'], 'piece: the stump archetype (0.80 × 0.80 × 0.45 m)'),
  log: veg('log', [611, 612], 200, ['bark', 'endgrain'], 'beyond (lying, taller than the decoration limit)'),
  // the great tree (GT): one file per preset of the design reference (balanced, a wider crown, taller and open); a map
  // fetches only the one it places. Its ground and the rocks among its roots are families of their own
  'great-tree': veg('great-tree', [701], 28000, ['gt-bark', 'gt-leaf', 'gt-leaves', 'gt-moss'], 'backdrop: beyond the play edge until its solid roots stand on the shape system (EA2d) and the pool basin places it (EA2f)'),
  'great-tree-wide': veg('great-tree-wide', [702], 28000, ['gt-bark', 'gt-leaf', 'gt-leaves', 'gt-moss'], 'as great-tree: the wider-crown preset'),
  'great-tree-tall': veg('great-tree-tall', [703], 28000, ['gt-bark', 'gt-leaf', 'gt-leaves', 'gt-moss'], 'as great-tree: the taller, open preset'),
  'gt-knoll': veg('gt-knoll', [801], 2000, ['gt-turf', 'gt-soil'], 'bench only, beyond the edge: temporary ground under the great tree (GT); the pool basin\'s terrain replaces it', false),
  'gt-boulder': veg('gt-boulder', [811, 812, 813, 814], 120, ['gt-rock', 'gt-moss'], 'bench only, beyond the edge: rocks among the great tree\'s roots (GT)'),
};

/** the families the pipeline has built so far. EA2b builds one, the bench marker: a proof of the pipeline and a scale
 *  reference on the bench. Rocks, cliffs and roots are EA2d's, water EA2e's; EA2c adds the vegetation (VEG_FAMILIES) */
export const ASSET_FAMILIES: Record<string, FamilyRecord> = {
  'bench-marker': {
    id: 'bench-marker', generator: 'blender', script: 'tools/blender/ea2b_marker.py', tool: 'Blender 5.3.0',
    seeds: [11, 23, 37], budget: 160, roles: ['cover'], placement: 'bench only: a scale reference, never in the range', states: false,
    file: 'content/env/bench-marker.eam',
  },
  ...VEG_FAMILIES,
};

/** EA2c: a colour slot of the vegetation: the style role it shades as (its ramp, shadow tint and ink), a colour of its own
 *  (sRGB 0..1; absent: the role's), how strongly the script's per-vertex shade paints it (0..1), the leaf wrap (0..1:
 *  how far the key light reaches round a leaf cluster), and whether it reads the ground field (moss and damp at its foot).
 *  Provisional colours, picked from concept 02 by eye (D10, EA2c): the owner judges them on the round's sheet */
export interface SlotStyle { role: string; colour?: [number, number, number]; shade: number; wrap: number; field: boolean }
const rgb = (h: string): [number, number, number] => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
export const ENV_SLOTS: Record<string, SlotStyle> = {
  bark: { role: 'trunk', colour: rgb('a26a48'), shade: 1, wrap: 0, field: true },
  endgrain: { role: 'endgrain', shade: 1, wrap: 0, field: false },
  leaf: { role: 'foliage', colour: rgb('7cbf34'), shade: 1, wrap: 0.5, field: false },
  'leaf-low': { role: 'foliage', colour: rgb('6aae36'), shade: 1, wrap: 0.4, field: false },
  berry: { role: 'foliage', colour: rgb('d43a2c'), shade: 0.4, wrap: 0, field: false },
  grass: { role: 'foliage', colour: rgb('7fbd3c'), shade: 1, wrap: 0.35, field: false },
  stem: { role: 'foliage', colour: rgb('5c9a34'), shade: 0.6, wrap: 0.3, field: false },
  'petal-white': { role: 'foliage', colour: rgb('f2efe2'), shade: 0.3, wrap: 0.2, field: false },
  'petal-yellow': { role: 'foliage', colour: rgb('f0c02c'), shade: 0.3, wrap: 0, field: false },
  'petal-pink': { role: 'foliage', colour: rgb('b874d6'), shade: 0.6, wrap: 0.2, field: false },
  bamboo: { role: 'trunk', colour: rgb('a8c45a'), shade: 0.8, wrap: 0, field: true },
  'bamboo-leaf': { role: 'foliage', colour: rgb('86bf3e'), shade: 1, wrap: 0.5, field: false },
  reed: { role: 'foliage', colour: rgb('a4b458'), shade: 0.8, wrap: 0.3, field: false },
  moss: { role: 'foliage', colour: rgb('8cbf3a'), shade: 0.8, wrap: 0, field: false },
  // GT: the great tree's own colours, from the owner's design reference (2026-12-03): warm orange-brown bark, bright
  // yellow-green leaves and moss; its knoll's grass is the basin's ground, its soil the basin's; its rocks the basin's stone
  'gt-bark': { role: 'trunk', colour: rgb('c8875a'), shade: 1, wrap: 0, field: false },
  'gt-leaf': { role: 'foliage', colour: rgb('b6e04a'), shade: 1, wrap: 0.5, field: false },
  // GT round 5 (D41): the leaf sprays on the crown's shell, a touch lighter and yellower than the shell, so the leaves
  // read against the masses they grow from
  'gt-leaves': { role: 'foliage', colour: rgb('c2e352'), shade: 1, wrap: 0.5, field: false },
  'gt-moss': { role: 'foliage', colour: rgb('b4d846'), shade: 0.8, wrap: 0, field: false },
  'gt-turf': { role: 'ground', colour: rgb('aecb38'), shade: 0.6, wrap: 0, field: false },
  'gt-soil': { role: 'soil', colour: rgb('c98a5a'), shade: 0.6, wrap: 0, field: false },
  'gt-rock': { role: 'rock', shade: 0.6, wrap: 0, field: false },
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
  /** the ground's vertex spacing once refined to carry the bakes (m); 0 refines nothing */
  groundCell: number;

  // ---- round 2 (task EA2b-R, D33): the ground's distribution from a map-wide field, per pixel. Each term at 0 builds
  // no node; `field` at 0 keeps round 1's per-vertex blend. Colours are sRGB 0..1 ----
  /** the field texture's spacing (m): distances to the paths, the water and the walls' feet, broad occlusion, height */
  field: number;
  /** a path's edge: half-widths of the sharp and the soft transition (m), the share of the edge that goes soft, the
   *  ragged edge's reach (m), and the width's change along the path (± m, over `pathWidthWave` m) */
  pathEdge: number; pathSoft: number; pathSoftShare: number; pathRagged: number; pathWidthVar: number; pathWidthWave: number;
  /** exposed soil: its colour, the worn colour it varies toward, and how much it varies */
  dirtColour: [number, number, number]; dirtDeep: [number, number, number]; dirtVar: number;
  /** grass by its surroundings: the lush, cool green it leans to near water, at a wall's foot and where the broad
   *  occlusion closes in, away from the binding's own (dry, sunny) grass; how far water's moisture reaches (m); the lean
   *  per metre of height (higher ground drier); a slow break-up across the meadow (share) */
  grassField: number; grassLush: [number, number, number]; moistReach: number; elevLean: number; grassBreak: number;
  /** a wall's foot: the contact darkening at the meeting line (share of the light it removes, on the ground and the
   *  wall's base) and its reach (m); moss on the wall's own lower face (share) up to `wallMossHeight` m; the damp band
   *  (a multiplier colour) on the ground out to `dampReach` m and on the wall's base */
  contact: number; contactReach: number; wallMoss: number; wallMossHeight: number;
  damp: number; dampReach: number; dampColour: [number, number, number];
  /** a bank: wet soil at the water's edge out to `bankWet` m, then exposed soil for `bankDry` m, the edges ragged by
   *  `bankRagged` m */
  bankSoil: [number, number, number]; bankDamp: [number, number, number]; bankWet: number; bankDry: number; bankRagged: number;
}

/** round 2's terms, all off: round 1 (EA2b) is the base with these */
const ROUND2_OFF = {
  field: 0, pathEdge: 0, pathSoft: 0, pathSoftShare: 0, pathRagged: 0, pathWidthVar: 0, pathWidthWave: 1,
  dirtColour: [0, 0, 0], dirtDeep: [0, 0, 0], dirtVar: 0,
  grassField: 0, grassLush: [0, 0, 0], moistReach: 1, elevLean: 0, grassBreak: 0,
  contact: 0, contactReach: 1, wallMoss: 0, wallMossHeight: 0, damp: 0, dampReach: 1, dampColour: [1, 1, 1],
  bankSoil: [0, 0, 0], bankDamp: [0, 0, 0], bankWet: 0, bankDry: 0, bankRagged: 0,
} satisfies Omit<EnvTerms, keyof RoundOne>;
type RoundOne = Pick<EnvTerms, 'ao' | 'aoDirect' | 'aoReach' | 'litTop' | 'litTint' | 'varValue' | 'varHue' | 'varLong' | 'varShort' | 'blend' | 'blendEdge' | 'mossColour' | 'bankReach' | 'mossReach' | 'groundCell'>;

/** round 1 (EA2b): the per-vertex base the owner reviewed on 2026-12-03 (docs/looksheet/2026-12-03-envbase), kept for
 *  the before-and-after comparison (`envround=1`) */
export const ENV_TERMS: EnvTerms = {
  ao: 0.8, aoDirect: 0.6, aoReach: 1.6,
  litTop: 0.3, litTint: [1, 0.86, 0.66],
  varValue: 0.18, varHue: 0.08, varLong: 14, varShort: 3.2,
  blend: 1, blendEdge: 0.8, mossColour: [0.40, 0.55, 0.30],
  bankReach: 2.4, mossReach: 1.2, groundCell: 0.75,
  ...ROUND2_OFF,
};

/** round 2 (EA2b-R, D33): the ground from the field, per pixel; no refined ground. The values are the sheet's
 *  (docs/looksheet/2026-12-03-envbase2), every one a dev parameter */
export const ENV_TERMS_R2: EnvTerms = {
  ...ENV_TERMS,
  // the per-vertex blend and its refinement give way to the field; the random variation shrinks to a break-up
  blend: 0, groundCell: 0, varValue: 0.05, varHue: 0.03, litTop: 0.15, ao: 0.5,
  field: 0.25,
  pathEdge: 0.04, pathSoft: 0.3, pathSoftShare: 0.25, pathRagged: 0.35, pathWidthVar: 0.6, pathWidthWave: 3.5,
  dirtColour: [0.84, 0.58, 0.36], dirtDeep: [0.66, 0.43, 0.27], dirtVar: 0.5,
  grassField: 0.8, grassLush: [0.30, 0.56, 0.20], moistReach: 5, elevLean: 0.12, grassBreak: 0.8,
  mossColour: [0.46, 0.64, 0.24], mossReach: 1.1,
  contact: 0.4, contactReach: 0.8, wallMoss: 0.85, wallMossHeight: 0.6,
  damp: 0.8, dampReach: 0.9, dampColour: [0.70, 0.76, 0.72],
  bankSoil: [0.66, 0.50, 0.34], bankDamp: [0.40, 0.32, 0.25], bankWet: 0.45, bankDry: 0.9, bankRagged: 0.35,
};

/** the base's rounds, by `envround` (the bench's default: the newest) */
export const ENV_ROUNDS: Record<string, EnvTerms> = { 1: ENV_TERMS, 2: ENV_TERMS_R2 };
export const ENV_ROUND_DEFAULT = '2';

/** the light as data (EA2b-R, D33 answer 1): each value independent, applied through the one time-of-day path
 *  (rules/styles/timeofday.ts `LightOverride`); `today` changes nothing.
 *  The Pokémon's cards in sun (EA2c, D35 item 1: "Use the new warm sunlight with neutral-coloured Pokémon as the starting
 *  configuration", "darker in shade and brighter in sunlight", "Make the strength of environmental colour influence
 *  independently configurable"; rules/actorlight.ts cardSunTint):
 *    `cardColour`  the environment's colour influence on them, 0 (the key light's brightness only: their own colours) to
 *                  1 (the key light's full colour)
 *    `cardSun`     the gain in sun over the card before EA2c (1). The shade is EA2a's (`shade`, inside the camouflage lint)
 *    `cardNeutral` true when `cardColour` is 0 (EA2b-R's switch, kept as its reading)
 *  Before EA2c the card in sun took the binding's actor light alone, whatever the key light's colour, so EA2b-R's
 *  `envcard=neutral` and `world` drew the same card (F242) */
export interface EnvLight { override: LightOverride | null; cardNeutral: boolean; cardColour: number; cardSun: number }
export const ENV_LIGHTS: Record<string, EnvLight> = {
  today: { override: null, cardNeutral: true, cardColour: 0, cardSun: 1 },
  /** the concept's light: a lower sun (long shadows), warm, over a cool blue-violet shade. Shade at about 0.63 of the
   *  sun's lightness on the same ground (the concept's 09 and 04 measure 0.63 and 0.64: docs/looksheet/2026-12-03-envbase2).
   *  The cards neutral (D35) and 1.1 brighter in sun (D10, EA2c: the camouflage lint passes in sun at every gain from 1 to
   *  1.4; colours newly clipped to white are 0.8 % of the roster's sprite pixels at 1.1, 2.6 % from 1.15, Metapod 11.8 %:
   *  docs/RENDER3D.md "Environment art (EA2c)") */
  concept: { override: { sunHeight: 40, sunTurn: -35, sunColour: [1, 0.84, 0.62], sunK: 1.1, shadeColour: [0.8, 0.84, 1], ambK: 1.2 }, cardNeutral: true, cardColour: 0, cardSun: 1.1 },
};
/** the bench's default light; any other map with the base on (`?envart=1`) takes `today` unless `envlight` asks (D33 answer 1:
 *  "Do not change the training range until the visual direction is approved") */
export const ENV_LIGHT_DEFAULT = 'concept';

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
/** `plants` (EA2c): the vegetation draws (the planting rules, the families on gameplay pieces); `envplants=0` turns it
 *  off for a comparison, and the map's pieces and dressing draw as before EA2c */
export interface EnvArtLayer { terms: EnvTerms; paths: PathLine[]; atmosphere: Atmosphere; light: EnvLight; round: string; lightName: string; plants: boolean;
  /** GT: dev parameter `envskip=<family,…>`: families left out of the placements (cost attribution; none by default) */
  skip: ReadonlySet<string> }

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
export interface PropPlacement { family: string; variant: number; at: [number, number]; yaw: number; scale: number; /** the height it stands at (m); absent: the top field's at its point (EA2c: beyond the play edge) */ y?: number; /** EA2c: the height to draw it at (m), which sets its scale from the variant's own height; absent: `scale` */ height?: number }
/** GT: the bench's great tree as a group of independent pieces: the tree (a preset's family), the knoll it stands on and
 *  the rocks among its roots, each placed on its own. `at` the group's plan point (m): beyond the east edge (x 48) and the
 *  camera keep-out (9.3 m) by the knoll's reach; `base` the tree's ground over the bench's (m), the knoll's top at its
 *  centre; each rock's `at` relative to the group, its `y` on the knoll's surface less a sink. The knoll is temporary
 *  context for the bench: the pool basin (EA2f) places the tree on its own terrain, and nothing in the tree depends on
 *  it. tests/envplants.test.ts checks the fit (the roots under the knoll's surface, the rocks on it, the keep-out) */
export const GREAT_TREE = {
  at: [81, 14] as [number, number],
  base: 1.2,
  tree: { family: 'great-tree', yaw: 2.4 },
  knoll: { family: 'gt-knoll', yaw: 0 },
  rocks: [
    { variant: 0, at: [-3.9, -8.7], y: 0.7, yaw: 0.7, scale: 4.2 },
    { variant: 1, at: [7.9, -8.3], y: 0.8, yaw: 2.2, scale: 3.4 },
    { variant: 2, at: [8.5, 2.3], y: 0.76, yaw: 4.1, scale: 4.8 },
    { variant: 3, at: [3.2, 12.1], y: 0.8, yaw: 5.0, scale: 3.0 },
    { variant: 0, at: [-7.5, 6.9], y: 0.72, yaw: 3.3, scale: 3.8 },
    { variant: 1, at: [-13.3, -2.3], y: 0.82, yaw: 1.1, scale: 2.6 },
  ] as { variant: number; at: [number, number]; y: number; yaw: number; scale: number }[],
};
const G = GREAT_TREE;
const greatTreeProps = (): PropPlacement[] => [
  { family: G.knoll.family, variant: 0, at: G.at, y: 0, yaw: G.knoll.yaw, scale: 1 },
  { family: G.tree.family, variant: 0, at: G.at, y: G.base, yaw: G.tree.yaw, scale: 1 },
  ...G.rocks.map((r) => ({ family: 'gt-boulder', variant: r.variant, at: [G.at[0] + r.at[0], G.at[1] + r.at[1]] as [number, number], y: r.y, yaw: r.yaw, scale: r.scale })),
];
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
    // EA2c, GT: the great tree on its knoll among rocks, beyond the east edge, past the camera keep-out, seen over the pond
    // (concept 02, 03); its solid roots come on the shape system's parts (EA2d), its place in play with the pool basin (EA2f)
    ...greatTreeProps(),
  ],
};

/** EA2c: a planting rule (src/render/world3d/envplace.ts reads them): which family grows where two things meet.
 *  `where`: `wall-foot` (the field's distance to a steep face's foot: terrace walls, rocks, trunks, stumps), `bank` (to a
 *  liquid's edge), `path-edge` (outside a path's edge), `open` (in clumps of a slow noise, so open ground stays mostly
 *  open), `beyond` (a band beyond the play edge, `reach` metres past the camera keep-out). `reach` the band of that distance
 *  (m); `spacing` the candidate lattice (m) and `density` the share of its points that grow; `height` the drawn height's
 *  range (m), capped in reach by the decoration limit and the drop beside it; `minHeight` the least worth drawing;
 *  `pathClear` how far outside a path's edge it keeps (m); `clump`/`clumpCut` the noise's wave length (m) and cut */
export interface PlantRule {
  id: string; family: string; variants: number; where: 'wall-foot' | 'bank' | 'path-edge' | 'open' | 'beyond';
  reach: [number, number]; spacing: number; density: number; height: [number, number]; minHeight: number; pathClear: number;
  clump?: number; clumpCut?: number;
}
/** a map's planting: a seed, the rules, the drop rule's reach (G1c's 5 m), the height beyond the play edge, and points kept
 *  clear [x, z, radius] (the spawn, the targets, the stations; beyond the edge, the great tree's foot) */
export interface Planting { seed: number; rules: PlantRule[]; dropReach: number; beyondY: number; keepClear: [number, number, number][] }
const LOW = { minHeight: 0.05, pathClear: 0.25 };
export const ENV_PLANTING: Record<string, Planting> = {
  artbench: {
    seed: 7, dropReach: 5, beyondY: 0,
    keepClear: [[0, 12, 1.6], [0, -6, 1.2], [8, -2, 1.2], [-6, -12, 1.2], [-14, 2, 1.2], [-26, -14, 1.2], [GREAT_TREE.at[0], GREAT_TREE.at[1], 24]],
    rules: [
      // in reach: under the decoration limit, gathered where two things meet
      { id: 'foot-clumps', family: 'leaf-clump', variants: 4, where: 'wall-foot', reach: [0.1, 1.0], spacing: 0.35, density: 0.85, height: [0.14, 0.23], ...LOW },
      { id: 'foot-ferns', family: 'fern', variants: 4, where: 'wall-foot', reach: [0.15, 1.4], spacing: 0.5, density: 0.6, height: [0.16, 0.23], ...LOW },
      { id: 'foot-tufts', family: 'tuft', variants: 4, where: 'wall-foot', reach: [0.2, 1.6], spacing: 0.4, density: 0.35, height: [0.12, 0.22], ...LOW },
      { id: 'bank-tufts', family: 'tuft', variants: 4, where: 'bank', reach: [0.3, 1.8], spacing: 0.4, density: 0.45, height: [0.1, 0.2], ...LOW },
      { id: 'path-tufts', family: 'tuft', variants: 4, where: 'path-edge', reach: [0.25, 0.9], spacing: 0.45, density: 0.4, height: [0.1, 0.2], ...LOW },
      { id: 'path-daisies', family: 'daisy', variants: 4, where: 'path-edge', reach: [0.4, 1.6], spacing: 0.6, density: 0.25, height: [0.1, 0.18], ...LOW },
      { id: 'open-tufts', family: 'tuft', variants: 4, where: 'open', reach: [0, 0], spacing: 0.6, density: 0.3, height: [0.1, 0.2], clump: 7, clumpCut: 0.68, ...LOW },
      { id: 'open-daisies', family: 'daisy', variants: 4, where: 'open', reach: [0, 0], spacing: 0.7, density: 0.22, height: [0.1, 0.18], clump: 9, clumpCut: 0.74, ...LOW },
      // beyond the play edge, past the camera keep-out: the tall families
      { id: 'beyond-trees', family: 'tree-broadleaf', variants: 6, where: 'beyond', reach: [1, 9], spacing: 7, density: 0.55, height: [7, 10], minHeight: 0, pathClear: 0 },
      { id: 'beyond-berry', family: 'tree-berry', variants: 3, where: 'beyond', reach: [0.5, 5], spacing: 9, density: 0.4, height: [3.5, 5], minHeight: 0, pathClear: 0 },
      { id: 'beyond-bamboo', family: 'bamboo', variants: 3, where: 'beyond', reach: [0.5, 6], spacing: 4, density: 0.4, height: [4, 6.5], minHeight: 0, pathClear: 0, clump: 16, clumpCut: 0.62 },
      { id: 'beyond-bushes', family: 'bush-broadleaf', variants: 3, where: 'beyond', reach: [0, 4], spacing: 4, density: 0.4, height: [0.9, 1.5], minHeight: 0, pathClear: 0 },
      { id: 'beyond-berrybush', family: 'bush-berry', variants: 3, where: 'beyond', reach: [0, 4], spacing: 5, density: 0.35, height: [0.8, 1.2], minHeight: 0, pathClear: 0 },
      { id: 'beyond-foxglove', family: 'foxglove', variants: 4, where: 'beyond', reach: [0, 2.5], spacing: 1.2, density: 0.35, height: [0.6, 1.0], minHeight: 0, pathClear: 0, clump: 6, clumpCut: 0.6 },
      { id: 'beyond-ferns', family: 'fern', variants: 4, where: 'beyond', reach: [0, 3], spacing: 1, density: 0.12, height: [0.35, 0.6], minHeight: 0, pathClear: 0 },
      { id: 'beyond-reeds', family: 'reed', variants: 4, where: 'beyond', reach: [0, 2], spacing: 0.9, density: 0.4, height: [0.6, 1.1], minHeight: 0, pathClear: 0, clump: 8, clumpCut: 0.65 },
      { id: 'beyond-logs', family: 'log', variants: 2, where: 'beyond', reach: [0, 3], spacing: 12, density: 0.3, height: [0.45, 0.6], minHeight: 0, pathClear: 0 },
    ],
  },
};

/** EA2c: the families that draw a map's gameplay pieces in place of their builder (the piece keeps its proxy: the drawn
 *  asset is fitted to it within the archetype's tolerance), by archetype; the variant is picked from the piece's id */
export const ENV_PIECE_FAMILY: Record<string, Record<string, string>> = {
  artbench: { tree: 'tree-broadleaf', stump: 'stump' },
};

/** `?envart=1` turns the base on (the bench turns it on itself; `envart=0` turns it off there for a comparison).
 *  `envround=1|2` picks the round (default 2); `envlight=today|concept` the light (default: concept on the bench, today
 *  elsewhere). Overrides, each a
 *  strength or a length: round 1's `envao`, `envaodirect`, `envlit`, `envvar`, `envhue`, `envblend`, `envreach`,
 *  `envedge`; round 2's `envfield` (0: round 1's per-vertex blend), `envpath` (the ragged edge, m), `envwidth` (the
 *  width's change, m), `envpathedge` (the sharp half-width, m), `envgrass`, `envcontact`, `envwallmoss`, `envdamp`,
 *  `envbank` (the dry soil band, m; `envbank=0` turns both bands off); the light's `envsunh` and `envsunturn` (degrees),
 *  `envsunk`, `envamb`, `envsun` and `envshade` (six-digit hex colours), `envcard=neutral|world` (the cards' colour
 *  influence 0 or 1), `envcardk` (that influence, 0..1) and `envcardsun` (the cards' gain in sun, 0.5..2); `envplants=0` (EA2c: no
 *  vegetation); `envfog` (the fog's
 *  scale) and `envhour`. `mapId` selects the map's own paths */
export function envArtOf(q: URLSearchParams, mapId: string, artKey: string): EnvArtLayer | null {
  const flag = q.get('envart'), onByDefault = ENV_ON_BY_DEFAULT.has(mapId);
  if (flag === '0' || (flag === null && !onByDefault)) return null;
  const num = (k: string): number | undefined => { const v = q.get(k); if (v === null || v === '') return undefined; const n = Number(v); return Number.isFinite(n) ? n : undefined; };
  const hex = (k: string): [number, number, number] | undefined => { const v = q.get(k); return v && /^[0-9a-f]{6}$/i.test(v) ? [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255) as [number, number, number] : undefined; };
  const roundAsked = q.get('envround') ?? '', round = ENV_ROUNDS[roundAsked] ? roundAsked : ENV_ROUND_DEFAULT, base = ENV_ROUNDS[round];
  const t: EnvTerms = structuredClone(base);
  const set = <K extends keyof EnvTerms>(k: K, v: number | undefined) => { if (v !== undefined) (t[k] as number) = Math.max(0, v); };
  set('ao', num('envao')); set('aoDirect', num('envaodirect')); set('litTop', num('envlit')); set('varValue', num('envvar')); set('varHue', num('envhue'));
  set('blend', num('envblend')); set('aoReach', num('envreach')); set('blendEdge', num('envedge'));
  set('field', num('envfield')); set('pathRagged', num('envpath')); set('pathWidthVar', num('envwidth')); set('pathEdge', num('envpathedge'));
  set('grassField', num('envgrass')); set('contact', num('envcontact')); set('wallMoss', num('envwallmoss')); set('damp', num('envdamp'));
  const bank = num('envbank');
  if (bank !== undefined) { t.bankDry = Math.max(0, bank); if (bank <= 0) t.bankWet = 0; }
  // with the field off, round 1's per-vertex blend and its refined ground come back
  if (t.field <= 0 && base.field > 0) { t.blend = ENV_TERMS.blend; t.groundCell = ENV_TERMS.groundCell; }
  const atmosphere: Atmosphere = { ...(ATMOSPHERE[artKey] ?? {}) };
  const fog = num('envfog'), hour = num('envhour');
  if (fog !== undefined && fog > 0) atmosphere.fogScale = fog;
  if (hour !== undefined) atmosphere.hour = hour;
  const lightAsked = q.get('envlight') ?? '', lightName = ENV_LIGHTS[lightAsked] ? lightAsked : onByDefault ? ENV_LIGHT_DEFAULT : 'today', L0 = ENV_LIGHTS[lightName];
  const o: LightOverride = structuredClone(L0.override ?? {});
  const sh = num('envsunh'), st = num('envsunturn'), sk = num('envsunk'), am = num('envamb'), sc = hex('envsun'), sd = hex('envshade');
  if (sh !== undefined) o.sunHeight = Math.max(5, Math.min(89, sh));
  if (st !== undefined) o.sunTurn = st;
  if (sk !== undefined) o.sunK = Math.max(0, sk);
  if (am !== undefined) o.ambK = Math.max(0, am);
  if (sc) o.sunColour = sc;
  if (sd) o.shadeColour = sd;
  const card = q.get('envcard'), ck = num('envcardk'), cs = num('envcardsun');
  const cardColour = ck !== undefined ? Math.min(1, Math.max(0, ck)) : card === 'neutral' ? 0 : card === 'world' ? 1 : L0.cardColour;
  const cardSun = cs !== undefined ? Math.min(2, Math.max(0.5, cs)) : L0.cardSun;
  const light: EnvLight = { override: Object.keys(o).length ? o : null, cardNeutral: cardColour === 0, cardColour, cardSun };
  const skip = new Set((q.get('envskip') ?? '').split(',').map((x) => x.trim()).filter(Boolean));
  return { terms: t, paths: ENV_PATHS[mapId] ?? [], atmosphere, light, round, lightName, plants: q.get('envplants') !== '0', skip };
}
