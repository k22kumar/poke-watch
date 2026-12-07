// Balance rules (task BR; owner D28, 2026-12-02): rules over a Pokémon's attributes that change its per-Pokémon values.
// A rule set is data (parsed from the plain rule file by src/rules/balancefile.ts); this module holds the parameter
// registry, the attributes a rule selects on, the selectors, the effects and their fixed stacking order. Pure: no sim
// state, runs in Node. The sim applies a rule set through src/sim/balance.ts. The how-to: docs/BALANCE_RULES.md.
//
// Stacking order (fixed; BR's D10 choice, docs/tasks/BR.md "Record"). For one parameter of one Pokémon, over the rules
// that match it, in file order:
//   1. set       the last `=` wins (the base is replaced)
//   2. add       every `+` and `-` (in metres, seconds …) is summed onto it
//   3. multiply  every `×`, `÷`, `+ n%`, `- n%` and curve multiplies it
//   4. limit     every `at least` and `at most`, in file order
//   5. bounds    the registry's bounds, then whole numbers for counts and 0 / 1 for switches
// A parameter no rule touches keeps its base value exactly (no arithmetic is done on it), so an empty rule set changes
// nothing and every replay hash stays as recorded.
import type { SpeciesDef } from './species';
import type { Rules } from './defaults';
import { bodyOf, type SizeClassId } from './sizing';
import { lineageOf } from './lineage';

// ------------------------------------------------------------------------------------------------ the registry

/** who a parameter reaches today (the owner, 2026-12-02: "Every Pokémon now") */
export type Side = 'player' | 'enemy';

export interface BalanceParam {
  /** the id the sim reads */
  readonly id: ParamId;
  /** the words the rule file uses (lower case) */
  readonly name: string;
  readonly unit: string;
  /** the Pokémon it reaches: a rule on a parameter that does not reach a Pokémon changes nothing for it */
  readonly sides: readonly Side[];
  /** where the value is read (for the record and the "why" view) */
  readonly read: string;
  /** the value is kept inside these after the rules (a base outside them is never clamped: no rule, no change) */
  readonly min: number;
  readonly max: number;
  /** a count: rounded to a whole number after the rules */
  readonly integer?: boolean;
  /** an on / off switch: 1 on, 0 off (`= on`, `= off` in the file) */
  readonly switch?: boolean;
  readonly about: string;
}

/** Every per-Pokémon value a rule may change. A later system adds a row here (and its reader) without changing the
 *  engine: task PC adds mass and resistance. The values left out, and why: docs/BALANCE_RULES.md "Values rules do not
 *  reach". */
export const BALANCE_PARAMS = [
  // movement
  { id: 'runSpeed', name: 'run speed', unit: 'm/s', sides: ['player', 'enemy'], read: 'player: Derived.speed (sim/progression.ts, the canon speed band); enemy: EnemyPool.speed at spawn (its own speed formula, pivot Q36)', min: 0, max: 20, about: 'top running speed on the ground' },
  { id: 'acceleration', name: 'acceleration', unit: '1/s', sides: ['player'], read: 'rules.player.groundAccel (sim/locomotion.ts)', min: 0.5, max: 80, about: 'how fast the body reaches its running speed and stops on the ground (it glides speed ÷ this after letting go)' },
  { id: 'airControl', name: 'air control', unit: '1/s', sides: ['player'], read: 'rules.player.airAccel (sim/locomotion.ts)', min: 0, max: 80, about: 'how fast the body changes its planar speed in the air' },
  { id: 'jumpSpeed', name: 'jump speed', unit: 'm/s', sides: ['player'], read: 'rules.player.jumpVelocity (sim/locomotion.ts)', min: 0, max: 25, about: 'the upward speed a jump starts with (jump height = jump speed² ÷ (2 × gravity))' },
  { id: 'gravity', name: 'gravity', unit: 'm/s²', sides: ['player'], read: 'rules.player.gravity (sim/locomotion.ts, physics/controller.ts)', min: 5, max: 80, about: 'how fast the body falls; lower is floatier' },
  { id: 'glideFallSpeed', name: 'glide fall speed', unit: 'm/s', sides: ['player'], read: 'rules.player.glideFallSpeed (a glide template only)', min: 0, max: 15, about: 'the fall speed a gliding Pokémon holds while Jump is held' },
  // dash and guard (Reflex)
  { id: 'dashCount', name: 'dash count', unit: 'charges', sides: ['player'], read: 'rules.combat.reflexCharges (sim/player.ts; the HUD pips)', min: 0, max: 6, integer: true, about: 'Reflex charges; Dash and Guard spend them' },
  { id: 'dashRecharge', name: 'dash recharge', unit: 's per charge', sides: ['player'], read: 'rules.combat.reflexRecharge (sim/player.ts)', min: 0.1, max: 20, about: 'seconds to refill one Reflex charge' },
  { id: 'dashSpeed', name: 'dash speed', unit: 'm/s', sides: ['player'], read: 'rules.player.dashSpeed (sim/player.ts, sim/bot.ts)', min: 2, max: 80, about: 'how fast a dash travels; the distance stays the same (the dash gets shorter in time)' },
  { id: 'dashDistance', name: 'dash distance', unit: 'm', sides: ['player'], read: 'rules.player.dashTime = dash distance ÷ dash speed (sim/player.ts)', min: 0, max: 30, about: 'how far one dash goes' },
  { id: 'guardWindow', name: 'guard window', unit: 's', sides: ['player'], read: 'rules.combat.guardWindow (sim/player.ts)', min: 0, max: 2, about: 'the deflect and parry window at the start of a Guard' },
  { id: 'braceSpeed', name: 'brace speed', unit: '×', sides: ['player'], read: 'rules.combat.braceSpeed (sim/player.ts)', min: 0, max: 1, about: 'the share of running speed kept while bracing (holding Guard)' },
  // edges (D30; ROADMAP F183)
  { id: 'ledgeCatch', name: 'ledge catch', unit: 'on / off', sides: ['player'], read: 'traversalOf(species).ledge.catch (physics/controller.ts rule 5)', min: 0, max: 1, switch: true, about: "on: a jump that just fails to clear a top rides up onto it while you push toward it; off: it rolls back off" },
  { id: 'ledgeRise', name: 'ledge rise', unit: 'm', sides: ['player'], read: 'traversalOf(species).ledge.rise', min: 0, max: 0.6, about: 'the highest edge above the feet a ledge catch rides onto (never above the step, 0.6 m)' },
  { id: 'ledgeIntent', name: 'ledge intent', unit: 'cosine', sides: ['player'], read: 'traversalOf(species).ledge.intent', min: 0, max: 1, about: 'how straight you must push at the edge for a ledge catch (0 any push toward it, 1 straight at it)' },
  // bodies (task PC, D27: read on the 3D stack, where Pokémon collide; task PC-P)
  { id: 'mass', name: 'mass', unit: 'kg', sides: ['player', 'enemy'], read: 'canon.weightKg, else rules.collision.defaultMass (sim/contacts.ts massOf: who shoves whom)', min: 0.1, max: 10000, about: 'how heavy the body is when Pokémon collide: a heavier body is harder to shove and shoves harder' },
  { id: 'resistance', name: 'resistance', unit: '×', sides: ['player', 'enemy'], read: '1 (sim/contacts.ts resistanceOf): a shove\'s speed is divided by it', min: 0.05, max: 100, about: 'resistance to being shoved when Pokémon collide (2 halves every shove it takes)' },
  // stats
  { id: 'health', name: 'health', unit: 'HP', sides: ['player', 'enemy'], read: 'player: Derived.maxHp (heroHealth); enemy: EnemyPool.maxHp at spawn', min: 1, max: 10000, about: 'maximum health' },
  { id: 'attack', name: 'attack', unit: '×', sides: ['player'], read: 'Derived.atk (statMult of Attack): physical moves', min: 0, max: 10, about: 'the multiplier on physical moves' },
  { id: 'spAtk', name: 'sp. atk', unit: '×', sides: ['player'], read: 'Derived.spa (statMult of Sp. Atk): special moves', min: 0, max: 10, about: 'the multiplier on special moves' },
  { id: 'defense', name: 'defense', unit: '×', sides: ['player', 'enemy'], read: 'player: Derived.def; enemy: guardOf at each hit (sim/combat.ts)', min: 0.05, max: 10, about: 'physical damage taken is divided by this' },
  { id: 'spDef', name: 'sp. def', unit: '×', sides: ['player', 'enemy'], read: 'player: Derived.spd; enemy: guardOf at each hit (sim/combat.ts)', min: 0.05, max: 10, about: 'special damage taken is divided by this' },
  { id: 'hitDamage', name: 'hit damage', unit: 'HP', sides: ['enemy'], read: 'EnemyPool.dmg at spawn: contact, shots, slams and throws', min: 0, max: 1000, about: "an enemy's base hit damage (a hero's damage comes from attack and sp. atk)" },
  { id: 'regen', name: 'regeneration', unit: 'HP/s', sides: ['player'], read: 'rules.player.regenPerSec (sim/player.ts)', min: 0, max: 100, about: 'health regained every second' },
] as const satisfies readonly (Omit<BalanceParam, 'id'> & { id: string })[];

export type ParamId = (typeof BALANCE_PARAMS)[number]['id'];
export const PARAM_BY_ID: Readonly<Record<ParamId, BalanceParam>> = Object.fromEntries(BALANCE_PARAMS.map((p) => [p.id, p as BalanceParam])) as Record<ParamId, BalanceParam>;
export const PARAM_BY_NAME: ReadonlyMap<string, BalanceParam> = new Map(BALANCE_PARAMS.map((p) => [p.name, p as BalanceParam]));

// ------------------------------------------------------------------------------------------------ attributes

/** the attributes a rule selects on, for one Pokémon in one run */
export interface BalanceAttrs {
  readonly species: string;
  /** official type names (fire, water …) */
  readonly types: readonly string[];
  readonly stage: number;
  /** the line's first species */
  readonly family: string;
  /** official body shape (canon.shape), '' when unknown */
  readonly shape: string;
  /** the size class (rules.size) */
  readonly size: SizeClassId;
  /** kg (canon.weightKg); NaN when unknown, so no comparison matches */
  readonly weight: number;
  /** m, the listed height (canon.heightM); NaN when unknown */
  readonly height: number;
  readonly baby: boolean;
  readonly final: boolean;
  readonly legendary: boolean;
  readonly mythical: boolean;
  readonly side: Side;
  /** a training target / a Hold raider (enemies only) */
  readonly target: boolean;
  readonly raider: boolean;
  /** the player's number, from 1; 0 for enemies */
  readonly slot: number;
}

/** who a rule is about, besides the species: the individual Pokémon (D28: "the player's Pokémon, or one bot slot") */
export interface BalanceWho { side: Side; slot?: number; target?: boolean; raider?: boolean }

export function attrsOf(sp: SpeciesDef, who: BalanceWho, rules: Pick<Rules, 'size'>): BalanceAttrs {
  const lin = lineageOf(sp.dex);
  return {
    species: sp.id,
    types: sp.types ?? [],
    stage: lin?.stage ?? 1,
    family: lin?.family ?? sp.id,
    shape: sp.canon?.shape ?? '',
    size: bodyOf(sp, rules.size).sizeClass,
    weight: sp.canon?.weightKg ?? NaN,
    height: sp.canon?.heightM ?? NaN,
    baby: lin?.baby ?? false,
    final: lin?.final ?? !sp.evolvesTo,
    legendary: sp.canon?.special === 'legendary',
    mythical: sp.canon?.special === 'mythical',
    side: who.side,
    target: who.side === 'enemy' && !!who.target,
    raider: who.side === 'enemy' && !!who.raider,
    slot: who.side === 'player' ? who.slot ?? 1 : 0,
  };
}

// ------------------------------------------------------------------------------------------------ selectors

/** attributes compared with numbers */
export type NumAttr = 'weight' | 'height' | 'stage' | 'slot';
/** attributes matched by name */
export type NameAttr = 'species' | 'type' | 'family' | 'shape' | 'size' | 'who';
export type FlagAttr = 'baby' | 'final' | 'legendary' | 'mythical';
export type Cmp = '<' | '<=' | '>' | '>=' | '=';

export type Cond =
  | { k: 'all' }
  | { k: 'and'; a: Cond[] }
  | { k: 'or'; a: Cond[] }
  | { k: 'not'; a: Cond }
  | { k: 'is'; attr: NameAttr; values: string[] }
  | { k: 'cmp'; attr: NumAttr; op: Cmp; v: number }
  | { k: 'flag'; flag: FlagAttr };

export function matches(c: Cond, a: BalanceAttrs): boolean {
  switch (c.k) {
    case 'all': return true;
    case 'and': return c.a.every((x) => matches(x, a));
    case 'or': return c.a.some((x) => matches(x, a));
    case 'not': return !matches(c.a, a);
    case 'flag': return a[c.flag];
    case 'cmp': {
      const x = a[c.attr];
      return c.op === '<' ? x < c.v : c.op === '<=' ? x <= c.v : c.op === '>' ? x > c.v : c.op === '>=' ? x >= c.v : x === c.v;
    }
    case 'is':
      switch (c.attr) {
        case 'species': return c.values.includes(a.species);
        case 'type': return a.types.some((t) => c.values.includes(t));
        case 'family': return c.values.includes(a.family);
        case 'shape': return c.values.includes(a.shape);
        case 'size': return c.values.includes(a.size);
        case 'who': return c.values.some((w) => w === a.side || (w === 'target' && a.target) || (w === 'raider' && a.raider) || (w === 'wild' && a.side === 'enemy' && !a.target && !a.raider));
      }
  }
}

// ------------------------------------------------------------------------------------------------ effects

/** a piecewise-linear table over an attribute: flat before the first point and after the last */
export interface Curve { attr: NumAttr; pts: [number, number][] }
export type EffectOp = 'set' | 'add' | 'mul' | 'atMost' | 'atLeast';
export interface Effect { param: ParamId; op: EffectOp; value: number | Curve; /** the line in the file */ line: number }

export interface BalanceRule {
  name: string;
  /** the line `rule:` is on */
  line: number;
  on: boolean;
  when: Cond;
  effects: Effect[];
}

/** when a saved file reaches a running match (the owner's "decide later", 2026-12-02): at once, or at the next match */
export type Reload = 'now' | 'restart';

export interface RuleSet {
  rules: BalanceRule[];
  reload: Reload;
}

export const EMPTY_RULES: RuleSet = Object.freeze({ rules: [], reload: 'now' }) as RuleSet;

/** the rules that are on (a switched-off rule is kept in the file and does nothing) */
export const activeRules = (set: RuleSet): BalanceRule[] => set.rules.filter((r) => r.on && r.effects.length > 0);

export function curveAt(c: Curve, a: BalanceAttrs): number {
  const x = a[c.attr], p = c.pts;
  if (!(x === x)) return NaN; // an unknown attribute: the effect is skipped
  if (x <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0]) {
      const [x0, y0] = p[i - 1], [x1, y1] = p[i];
      return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return p[p.length - 1][1];
}

const valueOf = (e: Effect, a: BalanceAttrs): number => (typeof e.value === 'number' ? e.value : curveAt(e.value, a));

/** one applied effect, for the "why" view */
export interface Applied { rule: string; line: number; op: EffectOp; value: number }

/** the rules of a set that match a Pokémon, in file order */
export function matchRules(set: RuleSet, a: BalanceAttrs): BalanceRule[] {
  const out: BalanceRule[] = [];
  for (const r of set.rules) if (r.on && matches(r.when, a)) out.push(r);
  return out;
}

/** one parameter's value after the matched rules (the stacking order above). `trace`, when given, receives each
 *  effect that applied. With no effect on the parameter the base comes back unchanged (the same number) */
export function applyParam(matched: readonly BalanceRule[], id: ParamId, base: number, a: BalanceAttrs, trace?: Applied[]): number {
  const P = PARAM_BY_ID[id];
  if (!P.sides.includes(a.side)) return base;
  let set: number | undefined, add = 0, mul = 1, touched = false;
  const limits: Effect[] = [];
  for (const r of matched) {
    for (const e of r.effects) {
      if (e.param !== id) continue;
      const v = valueOf(e, a);
      if (!(v === v)) continue;
      touched = true;
      trace?.push({ rule: r.name, line: e.line, op: e.op, value: v });
      if (e.op === 'set') set = v;
      else if (e.op === 'add') add += v;
      else if (e.op === 'mul') mul *= v;
      else limits.push(e);
    }
  }
  if (!touched) return base;
  let x = ((set ?? base) + add) * mul;
  for (const e of limits) { const v = valueOf(e, a); x = e.op === 'atMost' ? Math.min(x, v) : Math.max(x, v); }
  x = Math.min(P.max, Math.max(P.min, x));
  if (P.switch) x = x >= 0.5 ? 1 : 0;
  else if (P.integer) x = Math.round(x);
  return x;
}

// ------------------------------------------------------------------------------------------------ fingerprint

/** FNV-1a 32 over a canonical form of the rules that are on: two files that differ only in comments, spacing or
 *  switched-off rules have the same fingerprint. The run records it (sim/balance.ts) */
export function fingerprint(set: RuleSet): string {
  const canon = JSON.stringify(activeRules(set).map((r) => [r.when, r.effects.map((e) => [e.param, e.op, e.value])]));
  let h = 0x811c9dc5;
  for (let i = 0; i < canon.length; i++) { h ^= canon.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}
