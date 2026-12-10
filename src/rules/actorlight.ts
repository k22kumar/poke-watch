// How Pokémon stand in the 3D world's light (task EA2a; docs/RENDER3D.md "Pokémon in the world's light"; the owner's
// EA1 answer 2, 2026-12-03, docs/ENVIRONMENT_ART.md part 11): the card's own cast shadow, light in shade (ROADMAP F190),
// the contact darkening under the feet and where the oval stays. Every value is here, as named presets. Every 3D view
// draws `ACTOR_LIGHT.default`, `shade` (the owner's verdict, 2026-12-03: "the recommended shade one", "Make it the
// default"; task EA2a-P). The other presets are dev comparisons: `?actorlight=<preset>` picks one, and the `al*`
// parameters move one value of the picked preset, or of the default, for a comparison.
//
// The sprite art is never changed: its pixels, outline, colours, resolution and nearest filtering stay as drawn. In sun
// the card is lit exactly as before EA2a (the actor light); only shadow (the sun's, read from the world's shadow map) darkens it.

import { dhypot } from '../core/detmath';

/** one treatment: every number the comparison moves */
export interface ActorLight {
  /** the card casts the shadow of its own pixel silhouette (a sun-facing copy in the sun's shadow pass) */
  cast: boolean;
  /** the share of the silhouette's texels that cast, as an ordered dither in the shadow map (1: solid; under 1 the
   *  world's shadow filter blends it to a lighter shadow) */
  castStrength: number;
  /** the sun shadow's filter radius in shadow-map texels (three's PCF `shadow.radius`; 2 before EA2a). One shadow map
   *  serves the world and the cards, so this softens or sharpens every shadow in the scene */
  softness: number;
  /** the oval (the blob decal, the only shadow before EA2a): `keep` everywhere, or `outside` only where the sun's shadow map does not reach (beyond
   *  `ACTOR_LIGHT.shadowReach` of the player, or with `?shadow=0`) */
  blob: 'keep' | 'outside';
  /** the share of the card's light that full shadow removes (0: as bright in shade as in sun, the card before EA2a) */
  shade: number;
  /** how far the light left in shade takes the sky's colour (0: neutral, 1: the sky's ambient colour at luminance 1) */
  ambient: number;
  /** the contact darkening's opacity at its centre (0: none); drawn only where the oval is not */
  contact: number;
  /** the contact darkening's radius as a share of the card's width */
  contactSize: number;
}

export type ActorLightPreset = 'cast' | 'shade' | 'world';

/** the presets, in the order a sheet shows them. `shade` is the default (ACTOR_LIGHT.default); `cast` and `world` are
 *  dev comparisons. EA2a's control `today` (an unlit card and the oval everywhere) went with EA2a-P */
export const ACTOR_LIGHT_PRESETS: Record<ActorLightPreset, ActorLight & { label: string }> = {
  cast: { label: 'its own shadow only (EA1 "cast")', cast: true, castStrength: 1, softness: 2, blob: 'outside', shade: 0, ambient: 0, contact: 0, contactSize: 0.4 },
  // provisional values (D10, EA2a; docs/RENDER3D.md "Pokémon in the world's light"): the world in shade keeps 0.35 of
  // its light on open ground and 0.67 on a wall facing the sun (the range at 11:00, meadow and basin; tones.ts faceTone
  // with the sun removed). `world` darkens a card as the ground; `shade` as far as the roster camouflage lint passes in
  // full shade on both bindings (0.25: at 0.30 Snorlax on a shaded station plate is 53.5 % camouflaged, the line 50 %;
  // tests/actorlight.test.ts gates the default preset). The owner kept `shade` as it is (2026-12-03, EA2a-P). `world`
  // fails that lint and is a dev comparison only
  shade: { label: 'its own shadow, a quarter darker in shade, a contact shadow (the default)', cast: true, castStrength: 1, softness: 2, blob: 'outside', shade: 0.25, ambient: 0.5, contact: 0.3, contactSize: 0.4 },
  world: { label: 'its own shadow, as dark in shade as the ground, a contact shadow (fails the camouflage lint in shade)', cast: true, castStrength: 1, softness: 2, blob: 'outside', shade: 0.65, ambient: 1, contact: 0.3, contactSize: 0.4 },
};

export const ACTOR_LIGHT = {
  /** the URL parameter that picks a dev comparison preset */
  param: 'actorlight',
  /** the preset every 3D view draws without the parameter: the owner's pick (2026-12-03, EA2a-P); the readability tests
   *  gate it */
  default: 'shade' as ActorLightPreset,
  /** metres from the player inside which the shadow map reaches every card: the sun's box is ±40 m about the player
   *  (render/three/view.ts SHADOW_EXTENT), so a sphere of 40 m fits it; 2 m kept for the largest oval */
  shadowReach: 38,
  /** metres a card's shade sample moves toward the sun beyond its half-width, so it never reads its own cast shadow */
  selfMargin: 0.15,
  /** the largest shadow filter radius an override may ask for (texels; PCF's five taps spread wider only blur) */
  maxSoftness: 8,
  /** the URL parameters that move one value of the picked preset, or of the default */
  overrides: { alcast: 'castStrength', alsoft: 'softness', alshade: 'shade', alambient: 'ambient', alcontact: 'contact', alcsize: 'contactSize' } as const,
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** the treatment a page's parameters pick: the named preset, or the default without the parameter or with a name that
 *  is no preset; the `al*` overrides then move one value of it */
export function actorLightOf(params: { get(k: string): string | null }): ActorLight & { preset: ActorLightPreset } {
  const named = params.get(ACTOR_LIGHT.param);
  const id = named && Object.keys(ACTOR_LIGHT_PRESETS).includes(named) ? (named as ActorLightPreset) : ACTOR_LIGHT.default;
  const { label: _label, ...base } = ACTOR_LIGHT_PRESETS[id];
  const out: ActorLight & { preset: ActorLightPreset } = { ...base, preset: id };
  for (const [k, field] of Object.entries(ACTOR_LIGHT.overrides)) {
    const v = params.get(k);
    if (v === null || v === '' || !Number.isFinite(Number(v))) continue;
    const n = Number(v);
    out[field] = field === 'contactSize' ? Math.max(0.05, n) : field === 'softness' ? Math.min(ACTOR_LIGHT.maxSoftness, Math.max(0, n)) : clamp01(n);
  }
  if (params.get('alblob') === 'keep' || params.get('alblob') === 'outside') out.blob = params.get('alblob') as 'keep' | 'outside';
  return out;
}

type V3 = [number, number, number];

/** the colour the light left in shade takes: the sky's ambient (the open set's up face and its four sides, the up face
 *  weighted as the side faces together, as EA1's `lit` sample), at luminance 1, mixed from white by `ambient` */
export function shadeTint(ambOpen: ArrayLike<number>, ambient: number): V3 {
  const up = [ambOpen[6], ambOpen[7], ambOpen[8]];
  const side = [0, 1, 2].map((c) => (ambOpen[c] + ambOpen[3 + c] + ambOpen[12 + c] + ambOpen[15 + c]) / 4);
  const a = [0, 1, 2].map((c) => 0.5 * up[c] + 0.5 * side[c]);
  const y = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  return [0, 1, 2].map((c) => 1 + ((y > 0 ? a[c] / y : 1) - 1) * ambient) as V3;
}

/** the card's light multiplier at sun visibility `vis` (1 in sun, 0 in full shadow), over the actor light: `sun` in sun
 *  (exactly 1 unless the environment base asks, EA2c: cardSunTint); `(1 − shade) × tint` in full shadow. The shader
 *  (render/three/billboard.ts) computes the same */
export function cardLight(A: Pick<ActorLight, 'shade'>, tint: V3, vis: number, sun: V3 = [1, 1, 1]): V3 {
  return [0, 1, 2].map((c) => vis * sun[c] + (1 - vis) * (1 - A.shade) * tint[c]) as V3;
}

/** EA2c (D35 item 1): the card's light in sun over the actor light, from the environment base's light: the sun gain
 *  (`gain`, 1 is the card before EA2c; more is brighter in sun) times the key light's colour at luminance 1 mixed from
 *  white by the environment's influence (`influence`, 0: the key light's brightness only, the Pokémon's own colours; 1:
 *  the key light's full colour). `sunColour` is the key light's colour (any luminance) */
export function cardSunTint(sunColour: readonly number[], influence: number, gain: number): V3 {
  const y = 0.2126 * sunColour[0] + 0.7152 * sunColour[1] + 0.0722 * sunColour[2];
  const k = Math.min(1, Math.max(0, influence));
  return [0, 1, 2].map((c) => gain * (1 + ((y > 0 ? sunColour[c] / y : 1) - 1) * k)) as V3;
}

/** the sun's horizontal right-hand axis for a card that faces the sun (any axis under a sun straight overhead) */
export function sunRight(sunDir: readonly number[]): V3 {
  const h = dhypot(sunDir[0], sunDir[2]);
  if (h < 1e-6) return [1, 0, 0];
  return [-sunDir[2] / h, 0, sunDir[0] / h];
}

/** whether a blob shadow at (x, z) is drawn: always with `keep` or without shadows; with `outside` only past the reach
 *  of the shadow map from (px, pz) (VS: the reach and its centre come from the sun's shadow, rules/shadows.ts
 *  `shadowReachOf`; the default is the box's, about the player) */
export function blobDrawn(A: Pick<ActorLight, 'blob'>, shadows: boolean, x: number, z: number, px: number, pz: number, reach: number = ACTOR_LIGHT.shadowReach): boolean {
  if (A.blob === 'keep' || !shadows) return true;
  return dhypot(x - px, z - pz) > reach;
}
