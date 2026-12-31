// What the HUD shows of a run, as plain data (task HC, docs/COMBAT_HUD.md section 0): read from the sim, never written to it.
// No DOM here, so it runs in Node (tests/hudsplit.test.ts); src/ui/hudsplit.ts draws it. `SplitForce` is what the HUD lab
// puts in place of the real readings (ui/splitlab.ts): display only.
import { ABILITIES, abilityOf } from '../rules/abilities';
import { ELEMENT_DEFS } from '../rules/elements';
import { LOW_HEALTH_LIMITS, SPLIT, STATUS_RANKS, STATUS_ROWS, type Split } from '../rules/hud';
import { COAT_NAMES } from '../rules/reactions';
import { memberCombat } from '../sim/balance';
import { pinchActive } from '../sim/combat';
import { canBreakthrough } from '../sim/evolution';
import { slotSpec } from '../sim/moves';
import type { SimContext } from '../sim/types';
import { lighter, staminaMarks } from './splitfit';

/** the labels of the inputs the HUD names, as bound (ui.ts keyLabels) */
export interface HudKeys { basic: string; moveA: string; moveB: string; dash: string; guard: string; touch: string }

/** an action's state. "Cannot pay" stands beside it (`short`), because both can hold at once */
export type ActionState = 'ready' | 'cooling' | 'locked' | 'use';
export interface ActionModel {
  id: 'dash' | 'guard' | 'move';
  name: string; key: string;
  /** the drawing: a move's key, '@dash' or '@guard' (ui/actionart.ts); and the move's shape, for one without a drawing */
  art: string; glyph: string;
  /** the type's colour, moves only */
  colour: string;
  state: ActionState;
  /** cooling: the share of the cooldown gone by, 0 to 1; the whole seconds left, or 0 for a cooldown too short to count */
  gone: number; seconds: number;
  /** cooling: the cooldown is shorter than `secondsFrom` */
  brief: boolean;
  /** what it costs in stamina, 0: nothing */
  price: number;
  /** there is less stamina than that */
  short: boolean;
}

export interface EffectModel {
  /** a row of STATUS_ROWS */
  id: string; name: string; colour: string;
  /** building: stacks so far, of `of`. Null once it runs */
  stacks: number | null; of: number;
  /** running: the share of its time left; null where the sim holds no time */
  left: number | null;
  /** the one that a new effect of its rank pushes out of a full room (docs/STATUS.md R43): the sim says so, from ST on */
  next: boolean;
}
export interface ShieldModel { axis: 'movement' | 'action' | 'sight'; left: number }

export interface SplitModel {
  hp: number; maxHp: number; low: boolean;
  /** `max` 0: this Pokémon has no stamina. `unit`: the price every line and mark is measured against */
  stamina: { value: number; max: number; unit: number; marks: number[]; short: boolean };
  actions: ActionModel[];
  effects: EffectModel[];
  shields: ShieldModel[];
  evolve: { key: string; progress: number } | null;
}

/** What the HUD lab forces; null or absent: the real reading. Never written to the sim */
export interface SplitForce {
  hp?: { value: number; max: number } | null;
  stamina?: { value: number; max: number } | null;
  /** a dash's price, a Guard's, and the moves' in slot order. A null dash: this Pokémon cannot dash */
  prices?: { dash?: number | null; guard?: number | null; moves?: number[] } | null;
  effects?: EffectModel[] | null; shields?: ShieldModel[] | null;
  /** per action (Dash, Guard, the moves): the share of its cooldown gone by and the cooldown's length, or null */
  cooling?: ({ gone: number; seconds: number } | null)[] | null;
  /** per action: locked, in use, or as it is */
  states?: ('locked' | 'use' | 'ready' | null)[] | null;
  /** the moves by name, drawing and colour, in place of the kit */
  kit?: { name: string; art: string; colour: string }[] | null;
  evolve?: boolean | null;
}
export const NO_SPLIT_FORCE: SplitForce = {};

/** The sim holds how much of an effect's time is left, not how long it was. The clock takes the time at which it was last
 *  topped up as its whole length */
export class EffectClock {
  private at = new Map<string, { whole: number; left: number }>();
  /** the share left of effect `id` with `left` s to go. Call once a drawn frame for each; `end` forgets the others */
  share(id: string, left: number): number {
    const c = this.at.get(id);
    if (!c || left > c.left + 1e-6) this.at.set(id, { whole: left, left });
    else c.left = left;
    return Math.max(0, Math.min(1, left / Math.max(1e-6, this.at.get(id)!.whole)));
  }
  end(live: readonly string[]) { for (const id of this.at.keys()) if (!live.includes(id)) this.at.delete(id); }
}

/** today's effects on your Pokémon (ST replaces them). A running one drains where the sim holds a time */
function todaysEffects(ctx: SimContext, clock: EffectClock): EffectModel[] {
  const P = ctx.player, out: EffectModel[] = [];
  const add = (id: string, t: number | null, name = STATUS_ROWS[id].name, colour = STATUS_ROWS[id].colour) => out.push({ id, name, colour, stacks: null, of: 0, left: t === null ? null : clock.share(id, t), next: false });
  if (P.paraT > 0) add('paralysis', P.paraT);
  if (P.m.coat) { const name = COAT_NAMES[P.m.coat]; add(name.toLowerCase(), P.m.coatT, name + (P.m.coatDeep === 2 ? '' : ' (light)')); }
  const ab = abilityOf(P.species);
  if (ab && pinchActive(ctx)) add('pinch', null, ABILITIES[ab].name);
  if (P.buffT > 0) add('boost', P.buffT);
  const w = ctx.weather.element;
  if (w) {
    const id = w === 'tide' ? 'rain' : w === 'blaze' ? 'sun' : 'weather';
    add(id, ctx.weather.t, id === 'weather' ? ELEMENT_DEFS[w].name + ' weather' : undefined, id === 'weather' ? ELEMENT_DEFS[w].color : undefined);
  }
  clock.end(out.map((e) => e.id));
  return out;
}

const rankOf = (e: EffectModel) => STATUS_RANKS.indexOf(STATUS_ROWS[e.id].rank);
/** the room: the first `places` by rank; within a rank, in the order they came in the list */
export const roomOf = (effects: readonly EffectModel[], places: number) => effects.map((e, i) => ({ e, i })).sort((a, b) => rankOf(a.e) - rankOf(b.e) || a.i - b.i).slice(0, places).map((x) => x.e);

export function splitModel(ctx: SimContext, K: HudKeys, clock: EffectClock, F: SplitForce = NO_SPLIT_FORCE, X: Split = SPLIT): SplitModel {
  const P = ctx.player, C = memberCombat(ctx, P.m), auto = ctx.rules.combat.mode === 'auto';
  const maxHp = F.hp ? F.hp.max : Math.max(1, Math.round(P.maxHp)), hp = F.hp ? F.hp.value : Math.max(0, Math.min(maxHp, Math.ceil(P.hp)));

  // stamina: today's charges, `perCharge` each. A dash and the start of a Guard take one charge (sim/player.ts); a pool
  // under one charge can pay for neither
  const per = X.stamina.perCharge, charges = Math.max(0, C.reflexCharges);
  const max = F.stamina ? F.stamina.max : charges * per, value = F.stamina ? F.stamina.value : Math.max(0, Math.min(max, P.reflex * per));
  const real = charges >= 1 ? per : null, given = <T>(v: T | undefined, or: T) => (v === undefined ? or : v);
  const dash = given(F.prices?.dash, real), guard = given(F.prices?.guard, real), unit = dash ?? guard ?? 0;
  const short = (price: number) => value < price - 1e-6;

  // out: knocked out (with a next Pokémon coming, down until the respawn on the range, or the run over) or evolving
  const out = P.m.fainted || P.faintT >= 0 || P.respawnT > 0 || P.breakT > 0 || ctx.state !== 'play';
  const actions: ActionModel[] = [];
  const add = (a: Pick<ActionModel, 'id' | 'name' | 'key' | 'art' | 'glyph' | 'colour' | 'price'>, state: ActionState, whole: number, gone: number) => {
    const i = actions.length, cool = F.cooling?.[i], forced = F.states?.[i];
    if (F.cooling) { state = cool ? 'cooling' : state === 'cooling' ? 'ready' : state; whole = cool?.seconds ?? 0; gone = cool?.gone ?? 0; }
    if (forced) state = forced;
    const cooling = state === 'cooling', brief = whole < X.actions.secondsFrom;
    // an action in use is paid for
    actions.push({ ...a, state, gone: cooling ? gone : 0, seconds: cooling && !brief ? Math.ceil((1 - gone) * whole - 1e-6) : 0, brief: cooling && brief, short: state !== 'use' && a.price > 0 && short(a.price) });
  };
  const bracing = P.guardT > C.guardWindow;
  const guarding = F.states ? F.states[1] === 'use' : P.guardT >= 0;
  if (dash !== null) add({ id: 'dash', name: 'Dash', key: K.dash, art: '@dash', glyph: '', colour: '', price: dash }, out || guarding || P.guardLock > 0 ? 'locked' : P.dashT > 0 && P.reflexDash ? 'use' : 'ready', 0, 0);
  if (guard !== null) add({ id: 'guard', name: F.states ? (guarding ? 'Bracing' : 'Guard') : bracing ? 'Bracing' : 'Guard', key: K.guard, art: '@guard', glyph: '', colour: '', price: guard }, out || P.guardLock > 0 ? 'locked' : P.guardT >= 0 ? 'use' : 'ready', 0, 0);
  const keys = auto ? ['AUTO', 'AUTO', 'AUTO'] : ['LMB', 'RMB', K.moveB];
  P.moves.slice(0, 3).forEach((m, i) => {
    const whole = Math.max(1e-6, slotSpec(ctx, i).cd), left = m.windup ? 0 : Math.max(0, m.cd), kit = F.kit?.[i];
    // a move is in use while it winds up and while its volley is under way
    const state: ActionState = out || (P.carrying && i > 0) ? 'locked' : m.windup || P.volley?.slot === i ? 'use' : left > 0 ? 'cooling' : 'ready';
    add({ id: 'move', name: kit?.name ?? m.spec.name, key: keys[i], art: kit?.art ?? m.spec.key, glyph: m.spec.archetype, colour: kit?.colour ?? lighter(ELEMENT_DEFS[m.spec.element].color, X.actions.typeLight), price: F.prices?.moves?.[i] ?? 0 }, state, whole, Math.max(0, Math.min(1, 1 - left / whole)));
  });

  const E = ctx.rules.evolution, may = F.evolve ?? (E.freeTrigger && canBreakthrough(ctx));
  return {
    // by the numbers it shows, so that the number agrees with the colour
    hp, maxHp, low: hp / maxHp <= LOW_HEALTH_LIMITS.cue,
    stamina: { value, max, unit, marks: X.stamina.marks ? staminaMarks(max, unit) : [], short: unit > 0 && short(unit) },
    actions,
    effects: roomOf(F.effects ?? todaysEffects(ctx, clock), X.status.places),
    shields: F.shields ?? [],
    evolve: may ? { key: K.touch, progress: Math.max(0, Math.min(1, P.touchT / Math.max(1e-6, E.holdTime))) } : null,
  };
}

/** A dash or a Guard was asked for and only stamina stood in the way: which one, or null. `M` is what the HUD shows, so
 *  the answer to the press agrees with it */
export function refusedPress(M: SplitModel, press: { dash: boolean; guard: boolean }): 'dash' | 'guard' | null {
  for (const id of ['dash', 'guard'] as const) if (press[id] && M.actions.some((a) => a.id === id && a.short && a.state === 'ready')) return id;
  return null;
}
