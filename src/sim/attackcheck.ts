// The crosshair's state before the player fires (tasks TW4 and HB2; D66, D70, D81; docs/THIRD_PERSON.md "Aiming and
// attacks"). It follows the attack by the attack's own trace (sim/attacktrace.ts predict) and says what would happen:
//   target    it would hit at least one enemy that counts (sim/aim.ts enemyCounts), wherever the middle line goes: a hit at
//             the edge of the attack counts
//   blocked   it would hit no such enemy, and the world or a body stops it before the enemy the crosshair is on, or short of
//             the aim point by more than rules.aim.blocked
//   far       it would hit no such enemy, and the one the crosshair is on is past the move's reach with nothing in the way
//             before that
//   plain     everything else: empty space, a wall aimed at on purpose, a shot that passes the enemy (beside a much nearer
//             one), a move with no path (a buff) or one whose path is not aimed yet (thrown and placed moves: TW5)
// A volley, a fan and a cone report the share of the attack that is blocked (`share`; its look is TW7's). One is on target
// when any of its shots is, and blocked when at least half of it is.
//
// Two answers, for two readers: `state` and `hits` (whom it would hit) are for the crosshair; `acquired` (it would hit the
// very enemy the crosshair is on) is for a move that fires only at a target (moves.ts, rules needs.target).

import { Outcome, predict, reachOf } from './attacktrace';
import { hitReach, middleOf } from './hitbody';
import { SK } from './spatial';
import type { AimState, MoveSpec, SimContext } from './types';

/** made at the first check: the sim's modules import each other, and this one may load before sim/attacktrace.ts has */
let LAST: Outcome | null = null;

/** Give the resolved aim `A` of move `s` its crosshair state (the header's table): A.state, hits, acquired, share, reach,
 *  blocked and what blocks it. Reads only */
export function checkAttack(ctx: SimContext, s: MoveSpec, A: AimState): void {
  const R = ctx.rules.aim.blocked, X = A.hitKind === SK.enemy ? A.hitId : -1, reach = reachOf(ctx, s), OUT = LAST ??= new Outcome();
  A.reach = reach; A.state = 'plain'; A.acquired = false; A.hits.length = 0; A.share = 0; A.blocked = false; A.blockKind = 0; A.bx = A.by = A.bz = 0;
  // how far the attack has to go: to T, or past X where T is not on it (beside a nearer enemy: sim/aim.ts)
  let need = A.dist;
  if (X >= 0) { const m = middleOf(ctx, X); need = Math.max(need, (m.x - A.ox) * A.ux + (m.y - A.oy) * A.uy + (m.z - A.oz) * A.uz + hitReach(ctx, X)); }
  OUT.reset(X, A.hitKind === SK.body ? A.hitId : -1, X >= 0 ? need : A.dist - Math.max(R.short, R.share * A.dist));
  if (!predict(ctx, s, A, OUT)) return; // no aimed path: plain
  for (const e of OUT.hits) A.hits.push(e);
  A.acquired = X >= 0 && A.hits.includes(X);
  if (OUT.paths > 1) A.share = OUT.stops / OUT.paths;
  if (OUT.stops) { A.blockKind = OUT.kind; A.bx = OUT.x; A.by = OUT.y; A.bz = OUT.z; }
  if (A.hits.length) { A.state = 'target'; return; }
  if (OUT.stops * 2 >= OUT.paths && OUT.stops > 0) { A.state = 'blocked'; A.blocked = true; return; }
  if (X >= 0 && !OUT.stops && reach < need) A.state = 'far';
}
