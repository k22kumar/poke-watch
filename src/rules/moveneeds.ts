// What a move needs to be used (rules.aim.needs, needsBy; task TW4, D53 items 5 and 6): the body part it leaves from, the
// room its path needs from the world, whether it needs a target, whether the world stops it. One lookup for the attack,
// the crosshair's check and the tests, so no system names a move or a species.
import type { MoveNeeds, Rules } from './defaults';

const cache = new WeakMap<Rules['aim'], Map<string, MoveNeeds>>();

/** the needs of move `key` of kind `archetype`: `any`, then the kind's row, then the move's own row */
export function needsOf(rules: Pick<Rules, 'aim'>, key: string, archetype: string): MoveNeeds {
  const A = rules.aim;
  let m = cache.get(A);
  if (!m) cache.set(A, (m = new Map()));
  const id = archetype + '|' + key, hit = m.get(id);
  if (hit) return hit;
  const out = { ...A.needs.any, ...A.needs[archetype], ...A.needsBy[key] } as MoveNeeds;
  m.set(id, out);
  return out;
}
