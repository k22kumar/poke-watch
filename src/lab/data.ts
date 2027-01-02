// The move lab's two tables (task ML; docs/LAB.md): its opponents, and the tries that are ready to play. Data only. Not game data: only
// `npm run dev` and the scripts read it, and the build fails when the page holds any of src/lab/ (scripts/lib/threebundle.mjs assertNoLab).
import type { Try } from './try';

/** Opponents that hit back, added when a fight starts with the game's own `spawnEnemy` (src/sim/enemies.ts). What one does comes from its species'
 *  behaviour: `shooter` is the species behaviour 'ranged', `charger` is 'charger' (tests/movelab.test.ts holds each row to it). Both are Normal
 *  types of medium size that walk on the ground, so a move's type and the body's size do not decide a comparison */
export interface FoeRow {
  id: 'shooters' | 'chargers'; species: string; kind: 'shooter' | 'charger'; count: number;
  /** metres from the player */
  distance: number;
  /** degrees from the way the player looks at the start (+ is to the right), and the degrees between two of them */
  bearing: number; apart: number;
}
export const LAB_FOES: readonly FoeRow[] = [
  { id: 'shooters', species: 'porygon', kind: 'shooter', count: 2, distance: 12, bearing: 30, apart: 25 },
  { id: 'chargers', species: 'raticate', kind: 'charger', count: 2, distance: 9, bearing: -30, apart: 25 },
];
export const FOE_CHOICES = ['none', 'shooters', 'chargers', 'both'] as const;
export type FoeChoice = typeof FOE_CHOICES[number];
export const foesOf = (choice: FoeChoice): readonly FoeRow[] => LAB_FOES.filter((r) => choice === 'both' || r.id === choice);

/** The five old upgrades that do what they promise (the build layer's transforms, deleted at pivot step 9): A is the move as it is, B has the
 *  upgrade, with its old numbers. `says`: the gain, then the cost, next to the move as it is today.
 *  Nobody on the pick screen has Flame Wheel or Seed Bomb: those two name a button, so that the Pokémon keeps its main attack */
export const READY_TRIES: readonly (Try & { id: string; says: string })[] = [
  {
    id: 'pressure_jet', title: 'Water Gun or Pressure Jet', species: 'squirtle',
    says: 'A 10 m beam that pushes harder and rolls rocks. You cannot walk for 0.3 s each time it fires.',
    A: { move: 'water_gun' },
    B: {
      move: 'water_gun', name: 'Pressure Jet', as: 'beam', keep: ['dmg', 'cd'], set: { range: 10, radius: 0.55, duration: 0.25, pierce: -1, knock: 6, selfRoot: 0.3 },
      times: { dmg: 1.5, cd: 1.5 }, caps: { add: [{ verb: 'push', power: 2 }] },
    },
  },
  {
    id: 'scatter', title: 'Water Gun or Scatter', species: 'squirtle',
    says: 'Three shots in a fan, and each leaves a light wet coat. No push; each shot stops at the first enemy and hits for half.',
    A: { move: 'water_gun' },
    B: {
      move: 'water_gun', name: 'Scatter', set: { count: 3, spread: 0.35, pierce: 0, fixedPierce: true, coatDepth: 1 }, times: { dmg: 0.5 },
      caps: { remove: ['push', 'apply'], add: [{ verb: 'apply', agent: 'wet', depth: 1 }] },
    },
  },
  {
    id: 'searing', title: 'Ember or Searing', species: 'charmander',
    says: 'Always leaves a deep heat coat, also as the main attack. Goes through one enemy (Ember: two) and reaches 30 % less far.',
    A: { move: 'ember' },
    B: { move: 'ember', name: 'Searing', set: { pierce: 1, fixedPierce: true, coatDepth: 2 }, times: { range: 0.7 } },
  },
  {
    id: 'ram', title: 'Flame Wheel or Ram', species: 'cyndaquil', slot: 'right',
    says: 'Pushes hard enough to roll a boulder alone. The dash is 25 % shorter.',
    A: { move: 'flame_wheel' },
    B: { move: 'flame_wheel', name: 'Ram', times: { duration: 0.75 }, caps: { add: [{ verb: 'push', power: 3 }] } },
  },
  {
    id: 'burrow', title: 'Seed Bomb or Burrow', species: 'bulbasaur', slot: 'right',
    says: 'Leaves a grass patch for 10 s that slows enemies and can burn. The blast is 30 % narrower and 20 % weaker.',
    A: { move: 'seed_bomb' },
    B: { move: 'seed_bomb', name: 'Burrow', set: { bramble: 2.2 }, times: { radius: 0.7, dmg: 0.8 }, caps: { add: [{ verb: 'create', template: 'bramble' }] } },
  },
];
