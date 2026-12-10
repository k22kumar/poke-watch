// One material table for the world (Procedural Pokémon World Blueprint, section 6): the materials a WorldModel's
// colliders and surfaces name (src/world/model.ts). The tile game's reaction table (REACTIONS), its prop materials
// (PROP_MATERIALS, PropMaterial, flammable) and the props they ran (sim/props.ts) went at X1b-3; I4 redesigns surface
// states and destructibles on the 3D stack (read them from `git show 7ec40b4:src/rules/surfaces.ts`).
import type { Element } from './elements';

export type MaterialId = 'grass' | 'leaf' | 'wood' | 'stone' | 'water' | 'ice';

interface Material {
  /** Pokémon type it takes damage as (type chart) */
  type: Element;
  /** seconds it burns (0 = does not burn) */
  burn: number;
  /** what it leaves when it burns out: grass → ash then regrows, leaf → nothing, wood → stump */
  burnsInto: 'ash' | 'gone' | 'stump' | null;
  /** blocks ground shots when it stands as a prop */
  blocksShots: boolean;
}

export const MATERIALS: Record<MaterialId, Material> = {
  grass: { type: 'bloom', burn: 4, burnsInto: 'ash', blocksShots: false },
  leaf: { type: 'bloom', burn: 3, burnsInto: 'gone', blocksShots: false },
  wood: { type: 'bloom', burn: 6, burnsInto: 'stump', blocksShots: true },
  stone: { type: 'stone', burn: 0, burnsInto: null, blocksShots: true },
  water: { type: 'tide', burn: 0, burnsInto: null, blocksShots: false },
  ice: { type: 'frost', burn: 0, burnsInto: null, blocksShots: false },
};
