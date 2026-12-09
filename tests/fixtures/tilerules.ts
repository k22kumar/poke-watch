// The tile game's rules (X1b-1, D52): the rule defaults as they were before X1b-1 made them the shipped game. Since then
// the defaults are the 3D game, so a test of tile code that makes no run (a tile World, a tile generator, the tile
// spatial queries) builds its World from these, and keeps testing the tile path until X1b-3 deletes that code and this
// file with it. Never pass these to createRun: every run a test makes is a run of the 3D game (docs/tasks/X1b-1.md).
import { deepMerge } from '../../src/core/util';
import { defaultRules, type Rules } from '../../src/rules/defaults';

export const TILE_RULES: Rules = deepMerge(defaultRules, {
  world: { source: 'tiles' },
  physics: { engine: 'tiles' },
  nav: { engine: 'flow' },
  aim: { viewSight: false, crosshairLine: false },
} as never) as Rules;
