// A designed binding's own look layer (task G1c; docs/WORLDGEN3D.md Q18.1: profile ← biome binding ← map look ← overlay).
// A transcribed binding has none: it takes the profile's values. A designed binding (bindings.ts DESIGNED_BINDINGS) may
// set the per-role values the profile leaves provisional (docs/RENDER3D.md "Look values": the shadow tint, the ramp, the
// normal mode). It never sets a value the owner picked (the hour, the key share, the facet tone, the paint set, the
// ink): the concept sheet shows those as named variables through the dev layer.
//
// Presentation only: never hashed, never read by the sim.
import { WEAR } from './concept';
import type { LookLayer } from './resolve';

type Tint = [number, number, number];
/** `basin`'s shadow tints (STYLE_NOTES "Colour" 1: every shadow moves toward blue-violet and is never grey): each
 *  multiplies the ambient fill on its roles, so it colours shadowed and side faces and leaves a lit top almost alone.
 *  Stone turns violet, plants a deep cool green, earth and wood stay warm. Provisional: the owner picks from the sheet */
const STONE: Tint = [0.97, 0.9, 1.2], GREEN: Tint = [0.72, 1, 0.8], EARTH: Tint = [1.22, 0.93, 0.8], WOOD: Tint = [1.12, 0.92, 0.84];
const tint = (shadowTint: Tint) => ({ shadowTint });

export const BINDING_LOOKS: Record<string, LookLayer> = {
  basin: {
    roles: {
      rock: tint(STONE), cliff: tint(STONE), cover: tint(STONE), wall: tint(STONE), roof: tint(STONE), floor: tint(STONE), bed: tint(STONE), ruin: tint(STONE),
      ground: tint(GREEN), foliage: tint(GREEN), grass: tint(GREEN), moss: tint(GREEN),
      path: tint(EARTH), soil: tint(EARTH), worn: tint(EARTH), objective: tint(EARTH), hazard: tint(EARTH),
      trunk: tint(WOOD), endgrain: tint(WOOD), trim: tint(WOOD),
    },
  },
};

/**
 * Dev look presets (task G1c): `?look=<id>` stands for a set of dev parameters, so a sheet's variant is one word to type.
 * A preset only adds the keys the address does not give itself, and it changes nothing a player gets without it:
 * `concept` is the concept sheet's d-concept (docs/looksheet/2026-12-02-concept): the `basin` binding, the `concept`
 * shape language at the whole envelope, and wear marks at their ceiling.
 */
export const LOOK_PRESETS: Record<string, Record<string, string>> = {
  concept: { art: 'basin', shapes: 'concept', irr: '1', strokes: String(WEAR.ceiling) },
};

/** the page's parameters with a `look` preset's keys added (the same object when it names none) */
export function withLook(q: URLSearchParams): URLSearchParams {
  const preset = LOOK_PRESETS[q.get('look') ?? ''];
  if (!preset) return q;
  for (const [k, v] of Object.entries(preset)) if (!q.has(k)) q.set(k, v);
  return q;
}
