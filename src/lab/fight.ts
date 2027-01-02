// A fight of the move lab (task ML; docs/LAB.md): what it adds to a run that has just been made. The page (src/ui/movelab.ts) and the report
// (scripts/lab.ts) start their fights here. Everything random comes from the run's own streams, and both versions ask for the same draws, so
// A and B start from one state (tests/movelab.test.ts).
import { dcos, dsin } from '../core/detmath';
import type { DeepPartial } from '../core/util';
import type { Rules } from '../rules/defaults';
import { compileMove } from '../sim/moves';
import { spawnEnemy } from '../sim/enemies';
import type { MoveSlot, MoveSpec, SimContext } from '../sim/types';
import { foesOf, type FoeChoice } from './data';
import { watchRun } from './kit';
import { BUTTONS, compileVersion, versionOf, type Try, type Which } from './try';

export interface Setup {
  /** a move picked for each button (null: the Pokémon's own) */
  picks: readonly (string | null)[];
  tri: Try | null;
  which: Which;
  foes: FoeChoice;
}

/** what a fight changes in the rules before its run is made: the wind-up of the version's kind */
export function fightRules(rules: Rules, { tri, which }: Pick<Setup, 'tri' | 'which'>): DeepPartial<Rules> {
  const v = tri && versionOf(tri, which);
  return v?.windup === undefined ? {} : { feel: { windup: { [compileVersion(rules, v).archetype]: v.windup } } };
}

/** put a move on button i. A Pokémon with fewer moves gets its main attack on the buttons between */
export function putMove(ctx: SimContext, i: number, spec: MoveSpec) {
  const M = ctx.player.moves, slot = (s: MoveSpec): MoveSlot => ({ key: s.key, level: ctx.rules.hero.moveLevel, cd: 0.3, spec: s });
  while (M.length < i) M.push(slot(M[0]?.spec ?? spec));
  M[i] = slot(spec);
}

/** the button that a try's move sits on: the same for both versions */
export function buttonOf(ctx: SimContext, tri: Try): number {
  return tri.slot ? BUTTONS.indexOf(tri.slot) : Math.max(0, ctx.player.moves.findIndex((m) => m.key === tri.A.move));
}

/** Set the fight up in a fresh run. `fail` hears of an error in quick code, at most once for each fight. Returns the try's button (-1: no try) */
export function startFight(ctx: SimContext, { picks, tri, which, foes }: Setup, fail: (e: unknown) => void = () => {}): number {
  picks.forEach((key, i) => { if (key) putMove(ctx, i, compileMove(ctx.rules, key)); });
  const button = tri ? buttonOf(ctx, tri) : -1;
  if (tri) {
    let failed = false;
    const once = (e: unknown) => { if (!failed) { failed = true; fail(e); } };
    watchRun(ctx, once);
    putMove(ctx, button, compileVersion(ctx.rules, versionOf(tri, which), once));
  }
  const P = ctx.player;
  for (const row of foesOf(foes)) for (let k = 0; k < row.count; k++) {
    const a = P.facing - ((row.bearing + (k - (row.count - 1) / 2) * row.apart) * Math.PI) / 180;
    spawnEnemy(ctx, row.species, P.x + dsin(a) * row.distance, P.z + dcos(a) * row.distance);
  }
  return button;
}
