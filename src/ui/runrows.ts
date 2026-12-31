// The sliders of the tuning panel's Run tab (task DA1; docs/DATA.md section 7): one row per value of the running match's
// rules. tests/runrows.test.ts checks that each path is in the defaults and that each slider changes a value the game
// reads. DA3a replaces these rows with the panel's metadata rows.
import { reapplyMembers } from '../sim/balance';
import type { SimContext } from '../sim/types';

export interface RunRow {
  /** where the value is in the run's rules (`hero.topSpeed`) */
  path: string;
  group: string;
  min: number; max: number; step: number;
  /** the Pokémon keep a value worked out from this one, always or while a balance rule changes it: a change works it out
   *  again */
  derived?: true;
}

export const RUN_ROWS: readonly RunRow[] = [
  { path: 'hero.topSpeed', group: 'Player', min: 3, max: 15, step: 0.1, derived: true },
  { path: 'player.regenPerSec', group: 'Player', min: 0, max: 5, step: 0.05, derived: true },
  { path: 'damage.playerMult', group: 'Player', min: 0.2, max: 6, step: 0.1 },
  { path: 'damage.critChance', group: 'Player', min: 0, max: 1, step: 0.01, derived: true },
  { path: 'damage.stab', group: 'Player', min: 1, max: 3, step: 0.05 },
  { path: 'enemy.steerRate', group: 'Enemies', min: 1, max: 30, step: 0.5 },
  { path: 'enemy.knockDecay', group: 'Enemies', min: 1, max: 20, step: 0.5 },
  { path: 'sim.hitstopScale', group: 'Feel', min: 0, max: 1, step: 0.01 },
  { path: 'feel.hitstopPlayerHurt', group: 'Feel', min: 0, max: 0.5, step: 0.01 },
];

type Tree = { [k: string]: Tree | number };

export const runValue = (rules: object, r: RunRow): number =>
  r.path.split('.').reduce<unknown>((o, k) => (o as Tree | undefined)?.[k], rules) as number;

/** A slider moved: the running match reads the new value at once */
export function setRunValue(ctx: SimContext, r: RunRow, v: number) {
  const keys = r.path.split('.'), last = keys.pop()!;
  (keys.reduce<unknown>((o, k) => (o as Tree)[k], ctx.rules) as Tree)[last] = v;
  if (r.derived) reapplyMembers(ctx);
}
