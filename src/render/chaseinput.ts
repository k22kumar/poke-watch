// What the third-person rig is told about the subject when its art is not measured: the active Pokémon's size class
// (render/renderer.ts gives the 3D rig its fallback outline from it). Reads the sim, never writes it. The tile game's
// world probes for its chase rig went at X1b-2.
import { bodyOf } from '../rules/sizing';
import type { SimContext } from '../sim/types';

/** The size class of the active Pokémon (rules/sizing.ts bodyOf): only the fallback outline reads it, for a subject whose
 *  art is not measured */
export function chaseSubject(ctx: SimContext): { visual: number; height: number } {
  const b = bodyOf(ctx.player.species, ctx.rules.size);
  return { visual: b.visualM, height: b.height };
}
