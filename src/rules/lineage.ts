// A species' lineage facts from the pinned PokéAPI snapshot (src/content/lineage.ts, generated): baby, evolution stage,
// family and whether it is fully evolved. Read by the balance rules' selectors (src/rules/balance.ts, task BR). Kept apart
// from SpeciesDef so the species registry, and every replay hash, does not move.
import { LINEAGE_ROWS } from '../content/lineage';

export interface Lineage {
  /** the snapshot flags it a baby Pokémon (pokemon_species.is_baby): Pichu, Cleffa, Munchlax … */
  readonly baby: boolean;
  /** 1 + the evolves-from steps back to the line's first species (Pichu 1, Pikachu 2, Raichu 3) */
  readonly stage: number;
  /** the identifier of the line's first species (Pikachu's family is `pichu`) */
  readonly family: string;
  /** nothing evolves from it in the snapshot */
  readonly final: boolean;
}

const BY_DEX = new Map<number, Lineage>(LINEAGE_ROWS.map(([dex, baby, stage, family, final]) => [dex, { baby: baby === 1, stage, family, final: final === 1 }]));

/** a species' lineage by national dex number; null for a species the snapshot does not list (no dex) */
export const lineageOf = (dex: number | undefined): Lineage | null => (dex === undefined ? null : BY_DEX.get(dex) ?? null);
