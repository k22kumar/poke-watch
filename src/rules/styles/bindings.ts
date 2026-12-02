// Biome bindings (docs/WORLDGEN3D.md Q18.1): one record per biome art key, the visual half of Q16.3 (role → style
// material), plus the sky and the light rig's keyframes (Q18.7). Render data, never hashed.
//
// Transcribed, not designed (I2a): every colour is today's, read off the four tables the bindings replace (Q18.1):
// role bases from ART_DIRECTION ground palettes, BIOME_ART ground and cliff palettes and the tileart prop ramps; liquids
// from BIOME_ART water (and its `waterGlow`); sky and fog from render/sky.ts SKY; the world and actor light from
// ART_DIRECTION / BIOME_ART tint; the vignette from ART_DIRECTION. The old tables go at X1b (Q18.10). Roles the tile
// adapter never writes (bed, wall, roof, trim, objective, hazard: ROADMAP F54) take the nearest written role's colour.
// How the light rig turns these into keyframes is src/rules/styles/timeofday.ts.
import type { MaterialRole } from '../materialroles';

/** an sRGB colour as '#rrggbb' (data); the renderer converts to linear */
export type Hex = string;

/** Render-side roles: not MaterialRoles (the model's union, Q16) but faces the renderer picks out itself. None since
 *  G1a: `endgrain` (the cut-wood top of a stump or log, owner 2026-11-27, docs/looksheet "Endgrain") became a model role
 *  (MODEL_VERSION 3); the renderer still splits it out of adapter maps' trunk chunks (src/render/world3d/mesh.ts
 *  withEndgrain), which carry no endgrain of their own.
 *  G1b's dressing and cues (presentation only, never a model role): `blossom` (a ground-cover tuft's flower), `grass`
 *  (tall grass over a concealment volume), `plate` and `glyph` (a waiting station's ground plate and its icon).
 *  G1c's concept language (presentation only; drawn only by the concept builders, src/render/world3d/concept.ts): `moss`
 *  (a cap or a lip on a rock or cliff top, bamboo stalks), `petal` (a daisy's petals), `worn` (bare ground where feet go:
 *  a decal on walkable ground), `foam` (a shore's foam line, ripples, a waterfall's splash, clouds, snow), `fall` (a
 *  waterfall's sheet and the stream it feeds, in the backdrop), `far` (a far mountain), `ruin` (ruined built stone, in
 *  the backdrop) and `berry` (a berry tree's fruit) */
export const RENDER_ROLES = ['blossom', 'grass', 'plate', 'glyph', 'moss', 'petal', 'worn', 'foam', 'fall', 'far', 'ruin', 'berry'] as const;
export type RenderRole = (typeof RENDER_ROLES)[number];
/** every role the world style shades */
export type StyleRole = MaterialRole | RenderRole;
/** the endgrain colour on every binding: pale cut wood (proposed by Claude, 2026-11-27; the owner checks it by eye) */
export const ENDGRAIN: Hex = '#d8c09a';
/** G1b's provisional cue and dressing colours on every binding (proposed by Claude, 2026-12-01; the owner checks them by
 *  eye from the station frames): a warm flower, and a plate in a restrained, desaturated stone with a dark icon */
export const BLOSSOM: Hex = '#f0d070';
export const PLATE_TONE: Hex = '#7d8590';
export const GLYPH_TONE: Hex = '#34323a';

/** the concept roles' colours on a transcribed binding (G1c: the concept builders may draw on any binding, as the
 *  sheet's c-shape variant does on `meadow`); a designed binding sets its own. `moss` on a world surface and `worn` are
 *  drawn only where the binding chooses them as a top treatment (below), so a transcribed binding's `worn` tone is
 *  never seen */
export const CONCEPT_TONES: Pick<Record<RenderRole, Hex>, 'moss' | 'petal' | 'worn' | 'foam' | 'fall' | 'far' | 'ruin' | 'berry'> = {
  moss: '#7fae4a', petal: '#f8f6ea', worn: '#d9c08a', foam: '#eef4fc', fall: '#7fb6ea', far: '#93a0c0', ruin: '#b4b0a8', berry: '#d3462d',
};

export interface LiquidLook {
  colour: Hex;
  /** 0..1: self-lit share (lava, glowing water: today's `waterGlow`) */
  emissive: number;
  /** G1c: the colour where the liquid is shallow, and the depth (m) at which it reaches `colour`; absent: one colour */
  shallow?: { colour: Hex; depth: number };
}

/** Top treatments (docs/WORLDGEN3D.md Q23.3): what an exposed top of a role carries so it reads apart from its sides,
 *  "chosen per biome and role, from a closed list that includes `none`". `moss` (G1c): a moss cap on a rock's top and
 *  a moss lip over a stone ledge's edge, drawn by the concept builders. A treatment is a binding's choice because its
 *  tone must clear mark 1 against that binding's stone (on `meadow`'s pale rock no green does). `worn` (G1c): bare
 *  ground where feet go, drawn on `ground`. It too is a binding's choice: its tone must read apart from that binding's
 *  soft soil (the affordance lint checks worn ground against soil on its own, with no exemption), and on `meadow`,
 *  whose soil, path and floor are one beige family (ROADMAP F151), a dirt tone reads as soil, so none is drawn there */
export const TOP_TREATMENTS = ['none', 'moss', 'worn'] as const;
export type TopTreatment = (typeof TOP_TREATMENTS)[number];

export interface BiomeBinding {
  id: string;
  /** role → base colour (a lit, open-sky top shows this colour at the map's fixed time) */
  roles: Record<MaterialRole, Hex>;
  /** render-side role → base colour */
  renderRoles: Record<RenderRole, Hex>;
  /** liquids-registry id → look; an id with no entry draws as `water` */
  liquids: Record<string, LiquidLook>;
  /** today's third-person sky gradient and fog (render/sky.ts) */
  sky: { hor: Hex; zen: Hex; fogNear: number; fogFar: number; fog: number };
  /** the light on the world and on actors (ART_DIRECTION world / actor, BIOME_ART tint) */
  world: [number, number, number];
  actor: [number, number, number];
  vignette: { amount: number; colour: [number, number, number] };
  /** the anchor's light class: how the key light splits from the ambient fill at the map's fixed time */
  light: 'day' | 'night' | 'cave';
  /** G1c, designed bindings: how much the side ambient leans. [toward, across]: a side facing the key light's bearing
   *  takes 1 + toward of the side fill, one facing away 1 − toward, and the two sides across it 1 ± across, so facets at
   *  different bearings take different tones (STYLE_NOTES 3: a face differs from its neighbour by which way it faces).
   *  The up colour is untouched, so an open top still shows its base colour. Absent: every side takes the same fill */
  ambientLean?: [number, number];
  /** G1c: the top treatment of each role that has one (absent: `none`) */
  topTreatment?: Partial<Record<MaterialRole, TopTreatment>>;
}

interface Src {
  ground: Hex; path: Hex; soil: Hex; rock: Hex; cliff: Hex; floor: Hex; cover: Hex; foliage: Hex; trunk: Hex;
  water: Hex; glow: boolean; hor: Hex; zen: Hex; fogNear: number; fogFar: number; fogK: number;
  world: [number, number, number]; actor: [number, number, number]; vignette: number; vignetteCol: [number, number, number];
  light: BiomeBinding['light'];
}

/** lava wherever a map names it: Cinder Crater's lava (BIOME_ART.volcano water) */
const LAVA: LiquidLook = { colour: '#ff6a20', emissive: 1 };

const bind = (id: string, s: Src): BiomeBinding => ({
  id,
  roles: {
    ground: s.ground, path: s.path, soil: s.soil, rock: s.rock, cliff: s.cliff, bed: s.soil,
    floor: s.floor, wall: s.cliff, roof: s.cliff, trim: s.floor,
    cover: s.cover, foliage: s.foliage, trunk: s.trunk, endgrain: ENDGRAIN,
    objective: s.path, hazard: s.soil,
  },
  renderRoles: { blossom: BLOSSOM, grass: s.foliage, plate: PLATE_TONE, glyph: GLYPH_TONE, ...CONCEPT_TONES },
  liquids: { water: { colour: s.water, emissive: s.glow ? 0.6 : 0 }, lava: LAVA },
  sky: { hor: s.hor, zen: s.zen, fogNear: s.fogNear, fogFar: s.fogFar, fog: s.fogK },
  world: s.world, actor: s.actor, vignette: { amount: s.vignette, colour: s.vignetteCol }, light: s.light,
});

// generated once from the old tables (I2a); see the header
export const BIOME_BINDINGS: Record<string, BiomeBinding> = {
  meadow: bind('meadow', { ground: '#96ca6e', path: '#dcc596', soil: '#c8ae80', rock: '#d8d4c8', cliff: '#b8966c', floor: '#e8c890', cover: '#b8b0a0', foliage: '#4ea83e', trunk: '#7a5838', water: '#3c8ce0', glow: false, hor: '#cfe6d2', zen: '#6fb2e8', fogNear: 30, fogFar: 130, fogK: 0.85, world: [0.98, 0.98, 0.96], actor: [1.04, 1.03, 1], vignette: 0.16, vignetteCol: [0.06, 0.12, 0.1], light: 'day' }),
  badlands: bind('badlands', { ground: '#cfa26e', path: '#76625a', soil: '#9a6a48', rock: '#c8b0a0', cliff: '#8a5a44', floor: '#e8c890', cover: '#b87860', foliage: '#d0b060', trunk: '#7a5838', water: '#ff7a28', glow: true, hor: '#f0cfa0', zen: '#d98a62', fogNear: 26, fogFar: 115, fogK: 0.9, world: [1, 0.96, 0.9], actor: [1.04, 1, 0.96], vignette: 0.18, vignetteCol: [0.16, 0.06, 0.04], light: 'day' }),
  frost: bind('frost', { ground: '#dbe5ef', path: '#aebdce', soil: '#a8b8c8', rock: '#d8e0ea', cliff: '#8ea4bc', floor: '#e8c890', cover: '#b8c8d8', foliage: '#b8dce8', trunk: '#7a5838', water: '#5aa0d8', glow: false, hor: '#e4eef8', zen: '#9cb8dc', fogNear: 22, fogFar: 95, fogK: 0.95, world: [0.95, 0.97, 1.02], actor: [1, 1, 1.02], vignette: 0.14, vignetteCol: [0.1, 0.14, 0.24], light: 'day' }),
  dusk: bind('dusk', { ground: '#4a8052', path: '#9a8a6e', soil: '#86785e', rock: '#8e8c9c', cliff: '#6a6478', floor: '#e8c890', cover: '#787090', foliage: '#3a8448', trunk: '#5e4836', water: '#4a5ad8', glow: true, hor: '#4a5a86', zen: '#141a3a', fogNear: 20, fogFar: 85, fogK: 0.95, world: [0.86, 0.9, 1.05], actor: [1.06, 1.02, 1], vignette: 0.24, vignetteCol: [0.03, 0.04, 0.1], light: 'night' }),
  forest: bind('forest', { ground: '#7cb662', path: '#b89a6e', soil: '#a88a62', rock: '#d8d4c8', cliff: '#8a7a62', floor: '#e8c890', cover: '#969e8a', foliage: '#4ea83e', trunk: '#7a5838', water: '#4c94e8', glow: false, hor: '#a8cfa0', zen: '#4f8a6a', fogNear: 18, fogFar: 80, fogK: 0.95, world: [0.9, 0.96, 0.9], actor: [1.04, 1.03, 1], vignette: 0.24, vignetteCol: [0.03, 0.08, 0.05], light: 'day' }),
  moon: bind('moon', { ground: '#5c5a52', path: '#a48c6c', soil: '#8a7660', rock: '#6e6866', cliff: '#625a54', floor: '#e8c890', cover: '#82786e', foliage: '#d0b060', trunk: '#7a5838', water: '#3a4a7a', glow: false, hor: '#3a3440', zen: '#0c0a12', fogNear: 16, fogFar: 70, fogK: 1, world: [0.82, 0.8, 0.86], actor: [1.08, 1.04, 1], vignette: 0.25, vignetteCol: [0.02, 0.02, 0.04], light: 'cave' }),
  chargestone: bind('chargestone', { ground: '#3a4658', path: '#5a6a84', soil: '#56607a', rock: '#4a5a70', cliff: '#38445a', floor: '#e8c890', cover: '#58688a', foliage: '#b8dce8', trunk: '#7a5838', water: '#2a6ab0', glow: true, hor: '#1c3450', zen: '#060c18', fogNear: 16, fogFar: 72, fogK: 1, world: [0.84, 0.9, 1.04], actor: [1.06, 1.04, 1.02], vignette: 0.25, vignetteCol: [0.01, 0.03, 0.08], light: 'cave' }),
  volcano: bind('volcano', { ground: '#5a4c48', path: '#8a6e5e', soil: '#6a5650', rock: '#54484a', cliff: '#4a3e3e', floor: '#e8c890', cover: '#5a4c4a', foliage: '#d0b060', trunk: '#7a5838', water: '#ff6a20', glow: true, hor: '#7a4a3a', zen: '#2a1a1e', fogNear: 24, fogFar: 100, fogK: 0.95, world: [0.92, 0.86, 0.84], actor: [1.06, 1.02, 0.98], vignette: 0.24, vignetteCol: [0.08, 0.03, 0.02], light: 'day' }),
  tropic: bind('tropic', { ground: '#58b04c', path: '#cfae72', soil: '#b08a5a', rock: '#d8d4c8', cliff: '#93805f', floor: '#e8c890', cover: '#b8b0a0', foliage: '#4ea83e', trunk: '#7a5838', water: '#27b6c4', glow: false, hor: '#d6efe0', zen: '#5fb4e6', fogNear: 28, fogFar: 125, fogK: 0.85, world: [1.02, 1.03, 0.98], actor: [1, 1, 1], vignette: 0, vignetteCol: [0, 0, 0], light: 'day' }),
};

/**
 * Designed bindings (task G1c): art keys whose colours were chosen from frames, not transcribed from the tile tables, so
 * they stand beside BIOME_BINDINGS (which holds one transcription per old art key, tests/styles.test.ts) and no tile map
 * names one. `basin` is the 3D training range's concept look: every colour is read off the owner's concept art
 * (docs/reference/range-concept; docs/looksheet/2026-12-02-concept/STYLE_NOTES.md "Colour") as the tone a lit, open top
 * shows. Provisional until the owner picks from the concept sheet; the range still names `meadow` (src/rules/maps/range.ts)
 * and reaches this binding by the dev parameter `art=basin`.
 */
export const DESIGNED_BINDINGS: Record<string, BiomeBinding> = {
  basin: {
    id: 'basin',
    roles: {
      // one mauve stone in three depths (the rock sheet's lit top, the scenes' ledges and their far cliffs)
      rock: '#e3bdac', cliff: '#caa5a2', cover: '#d8b2aa', wall: '#c4a0a6', roof: '#cfaaa8', floor: '#ecd0bc', bed: '#c8b8a2',
      // yellow-green grass, warm light dirt, and a redder, deeper earth for soft soil (the art's middle dirt tone): it
      // reads apart from the grass, the paths and worn ground, and its top still reads apart from the stone beside it
      ground: '#aecb38', path: '#efc080', soil: '#dc9462', objective: '#efc080', hazard: '#dc9462',
      foliage: '#7dae2b', trunk: '#d0905a', endgrain: '#f3d9a4', trim: '#b98456',
    },
    renderRoles: {
      // (the plate is a pale blue-grey here: G1b's slate sits inside the mauve stone's side tones)
      blossom: '#f9c10e', grass: '#4f8f3a', plate: '#bccbe0', glyph: GLYPH_TONE,
      moss: '#a3c43a', petal: '#fbfaf0', worn: '#f0cd92', foam: '#eef4fc', fall: '#9ad4f6', far: '#8d95c3', ruin: '#b9aeb8', berry: '#d3462d',
    },
    liquids: { water: { colour: '#1088ae', emissive: 0, shallow: { colour: '#19bcc0', depth: 1.6 } }, lava: LAVA },
    // a clear blue sky with haze at the horizon; the haze, not white, is what far things fade to
    sky: { hor: '#a4cffa', zen: '#267aee', fogNear: 70, fogFar: 240, fog: 0.5 },
    world: [1, 0.86, 0.64], actor: [1.03, 1.01, 0.97], vignette: { amount: 0, colour: [0, 0, 0] }, light: 'day',
    ambientLean: [0.24, 0.1],
    topTreatment: { rock: 'moss', cliff: 'moss', ground: 'worn' },
  },
};

export const bindingFor = (artKey: string): BiomeBinding => BIOME_BINDINGS[artKey] ?? DESIGNED_BINDINGS[artKey] ?? BIOME_BINDINGS.meadow;
/** is `artKey` a binding's own key (a transcribed or a designed one)? */
export const isArtKey = (artKey: string | null | undefined): artKey is string => !!artKey && (Object.prototype.hasOwnProperty.call(BIOME_BINDINGS, artKey) || Object.prototype.hasOwnProperty.call(DESIGNED_BINDINGS, artKey));

/** '#rrggbb' → 0..1 sRGB */
export const hexRgb = (h: Hex): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
