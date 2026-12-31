// Balance rules in a run (task BR, D28; docs/BALANCE_RULES.md). A rule set (src/rules/balance.ts) is an input to the run,
// like its seed: createRun takes it (RunOptions.balance), the run records its fingerprint, and a reloaded file reaches the
// run only through setBalance at a tick boundary, which records the tick and the new fingerprint. Every Pokémon is
// reached (the owner, 2026-12-02: "Every Pokémon now"): a player's members through their derived values and per-member
// overlays on rules.player and rules.combat, enemies through their spawn values and their guard.
//
// With no rule on (the shipped file), nothing here changes a number: members keep `bal = null` and read the run's rules,
// enemies keep `bal = -1` and the values their spawn wrote. Every replay hash stays as recorded.
import { activeRules, applyParam, attrsOf, EMPTY_RULES, fingerprint, matchRules, PARAM_BY_ID, type Applied, type BalanceAttrs, type BalanceRule, type BalanceWho, type ParamId, type RuleSet } from '../rules/balance';
import type { Rules } from '../rules/defaults';
import { guardOf, heroHealth, statMult, topSpeed, type Channel } from '../rules/stats';
import { traversalOf } from '../rules/profiles';
import type { LedgeRule } from '../rules/traversal';
import { baseMass } from '../rules/collision';
import type { SpeciesDef } from '../rules/species';
import { ROLE } from './pools';
import type { Derived, Member, SimContext } from './types';

/** a member's values under the rules: overlays on the run's rule blocks the body reads (only what a rule changed is its own) */
export interface MemberBalance {
  /** rules.player with this member's movement, dash and regeneration values */
  player: Rules['player'];
  /** rules.combat with this member's Reflex and Guard values */
  combat: Rules['combat'];
  /** this member's ledge rule, or null for its traversal's own (D30) */
  ledge: LedgeRule | null;
  /** the rules that matched, in file order */
  matched: BalanceRule[];
  attrs: BalanceAttrs;
}

interface EnemyEntry { matched: BalanceRule[]; attrs: BalanceAttrs }

export interface BalanceState {
  set: RuleSet;
  /** any rule on: false keeps every reader on its base path */
  active: boolean;
  fp: string;
  /** every rule set the run has played under: the first at tick 0, then each reload with its tick */
  log: { tick: number; fp: string; set: RuleSet }[];
  /** matched rules per enemy kind (species index × target × raider), filled at first spawn */
  enemyKey: Map<number, number>;
  entries: EnemyEntry[];
}

export function initBalance(set: RuleSet = EMPTY_RULES): BalanceState {
  const fp = fingerprint(set);
  return { set, active: activeRules(set).length > 0, fp, log: [{ tick: 0, fp, set }], enemyKey: new Map(), entries: [] };
}

// ------------------------------------------------------------------------------------------------ players

/** a member's derived values from the canon curve with no rules (src/rules/stats.ts): levels add nothing
 *  (docs/hero-shooter-pivot.md Q12, Q25) */
export function baseDerived(rules: Rules, species: SpeciesDef): Derived {
  const s = species.stats;
  return {
    maxHp: heroHealth(s.hp, rules), atk: statMult(s.atk, rules), spa: statMult(s.spa, rules), def: statMult(s.def, rules),
    spd: statMult(s.spd, rules), speed: topSpeed(s.spe, rules), haste: 1, area: 1, crit: rules.damage.critChance,
  };
}

export const PLAYER_PARAMS: readonly ParamId[] = ['runSpeed', 'health', 'attack', 'spAtk', 'defense', 'spDef', 'acceleration', 'airControl', 'jumpSpeed', 'gravity', 'glideFallSpeed', 'regen', 'dashSpeed', 'dashDistance', 'dashCount', 'dashRecharge', 'guardWindow', 'braceSpeed', 'ledgeCatch', 'ledgeRise', 'ledgeIntent', 'mass', 'resistance'];

/** a member's base value of every player parameter: what it has with no rules */
export function memberBases(rules: Rules, species: SpeciesDef, d: Derived): Record<ParamId, number> {
  const R = rules.player, C = rules.combat, L = traversalOf(species, rules).ledge;
  const out = {} as Record<ParamId, number>;
  out.runSpeed = d.speed; out.health = d.maxHp; out.attack = d.atk; out.spAtk = d.spa; out.defense = d.def; out.spDef = d.spd;
  out.acceleration = R.groundAccel; out.airControl = R.airAccel; out.jumpSpeed = R.jumpVelocity; out.gravity = R.gravity;
  out.glideFallSpeed = R.glideFallSpeed; out.regen = R.regenPerSec; out.dashSpeed = R.dashSpeed; out.dashDistance = R.dashSpeed * R.dashTime;
  out.dashCount = C.reflexCharges; out.dashRecharge = C.reflexRecharge; out.guardWindow = C.guardWindow; out.braceSpeed = C.braceSpeed;
  out.ledgeCatch = L.catch === 'intent' ? 1 : 0; out.ledgeRise = L.rise; out.ledgeIntent = L.intent;
  out.mass = baseMass(species, rules.collision); out.resistance = 1; // Pokémon collision (task PC; sim/contacts.ts)
  return out;
}

/** the player's number (from 1) of the trainer whose squad holds `m` */
function slotOf(ctx: SimContext, m: Member): number {
  const k = ctx.players.findIndex((p) => p.squad.includes(m));
  return k < 0 ? 1 : k + 1;
}

/** apply the run's rules to a member whose base derived values are `d` (sim/progression.ts recomputeMember). Writes the
 *  rules' values into `d` and sets `m.bal`; with no rule on it leaves `d` alone and sets `m.bal = null` */
export function balanceMember(ctx: SimContext, m: Member, d: Derived) {
  const B = ctx.balance;
  if (!B?.active) { m.bal = null; return; }
  const attrs = attrsOf(m.species, { side: 'player', slot: slotOf(ctx, m) }, ctx.rules);
  const matched = matchRules(B.set, attrs);
  if (!matched.length) { m.bal = null; return; }
  const base = memberBases(ctx.rules, m.species, d);
  const v = (id: ParamId) => applyParam(matched, id, base[id], attrs);
  d.speed = v('runSpeed'); d.maxHp = v('health'); d.atk = v('attack'); d.spa = v('spAtk'); d.def = v('defense'); d.spd = v('spDef');
  const R = ctx.rules.player, C = ctx.rules.combat;
  // the member's blocks are overlays on the run's own (prototype links): only a value a rule changed is the member's;
  // every other field reads the run's rules live, so a setting changed during the match (the combat mode, the dev
  // tuning panel) reaches it as before
  const player = Object.create(R) as Rules['player'], combat = Object.create(C) as Rules['combat'];
  const put = <T extends object>(o: T, k: keyof T, id: ParamId) => { const x = v(id); if (x !== base[id]) (o as Record<keyof T, number>)[k] = x; };
  put(player, 'groundAccel', 'acceleration'); put(player, 'airAccel', 'airControl'); put(player, 'jumpVelocity', 'jumpSpeed');
  put(player, 'gravity', 'gravity'); put(player, 'glideFallSpeed', 'glideFallSpeed'); put(player, 'regenPerSec', 'regen');
  const dashSpeed = v('dashSpeed'), dashDistance = v('dashDistance');
  // the dash keeps its own time unless its speed or distance changed: then time = distance ÷ speed
  if (dashSpeed !== base.dashSpeed || dashDistance !== base.dashDistance) { player.dashSpeed = dashSpeed; player.dashTime = dashSpeed > 0 ? dashDistance / dashSpeed : 0; }
  put(combat, 'reflexCharges', 'dashCount'); put(combat, 'reflexRecharge', 'dashRecharge'); put(combat, 'guardWindow', 'guardWindow'); put(combat, 'braceSpeed', 'braceSpeed');
  const lc = v('ledgeCatch'), lr = v('ledgeRise'), li = v('ledgeIntent');
  const ledge = lc === base.ledgeCatch && lr === base.ledgeRise && li === base.ledgeIntent ? null : { catch: lc >= 0.5 ? 'intent' as const : 'rollOff' as const, rise: lr, intent: li };
  m.bal = { player, combat, ledge, matched, attrs };
}

/** the movement, dash and regeneration numbers a member's body reads */
export const memberPlayer = (ctx: SimContext, m: Member): Rules['player'] => m.bal?.player ?? ctx.rules.player;
/** the Reflex and Guard numbers a member reads */
export const memberCombat = (ctx: SimContext, m: Member): Rules['combat'] => m.bal?.combat ?? ctx.rules.combat;

// ------------------------------------------------------------------------------------------------ enemies

function enemyEntry(ctx: SimContext, sp: SpeciesDef, speciesIndex: number, roles: number): number {
  const B = ctx.balance;
  const target = (roles & ROLE.target) !== 0, raider = (roles & ROLE.raider) !== 0;
  const key = speciesIndex * 4 + (target ? 1 : 0) + (raider ? 2 : 0);
  let k = B.enemyKey.get(key);
  if (k === undefined) {
    const who: BalanceWho = { side: 'enemy', target, raider };
    const attrs = attrsOf(sp, who, ctx.rules);
    const matched = matchRules(B.set, attrs);
    k = matched.length ? B.entries.push({ matched, attrs }) - 1 : -1;
    B.enemyKey.set(key, k);
  }
  return k;
}

/** Called after an enemy's spawn values are written (spawnEnemy, and again by a mode that sets its own values after it:
 *  training targets, the Hold's raiders). Keeps the values as the enemy's base and writes the rules' values over them */
export function balanceEnemy(ctx: SimContext, i: number) {
  const E = ctx.enemies, B = ctx.balance;
  E.bSpeed[i] = E.speed[i]; E.bHp[i] = E.maxHp[i]; E.bDmg[i] = E.dmg[i];
  if (!B?.active) { E.bal[i] = -1; return; }
  const sp = ctx.speciesIndex[E.species[i]];
  E.bal[i] = enemyEntry(ctx, sp, E.species[i], E.roles[i]);
  applyEnemy(ctx, i);
}

/** write enemy i's values from its base under its matched rules; health keeps its share */
function applyEnemy(ctx: SimContext, i: number) {
  const E = ctx.enemies, k = E.bal[i];
  if (k < 0) {
    if (E.speed[i] !== E.bSpeed[i] || E.maxHp[i] !== E.bHp[i] || E.dmg[i] !== E.bDmg[i]) {
      const share = E.maxHp[i] > 0 ? E.hp[i] / E.maxHp[i] : 1;
      E.speed[i] = E.bSpeed[i]; E.maxHp[i] = E.bHp[i]; E.hp[i] = E.bHp[i] * share; E.dmg[i] = E.bDmg[i];
    }
    return;
  }
  const { matched, attrs } = ctx.balance.entries[k];
  const share = E.maxHp[i] > 0 ? E.hp[i] / E.maxHp[i] : 1;
  E.speed[i] = applyParam(matched, 'runSpeed', E.bSpeed[i], attrs);
  E.maxHp[i] = applyParam(matched, 'health', E.bHp[i], attrs);
  E.hp[i] = E.maxHp[i] * share;
  E.dmg[i] = applyParam(matched, 'hitDamage', E.bDmg[i], attrs);
}

/** the guard enemy e divides incoming damage of a channel by: guardOf, under its rules (defense, sp. def) */
export function enemyGuard(ctx: SimContext, e: number, cls: Channel): number {
  const E = ctx.enemies, g = guardOf(ctx.speciesIndex[E.species[e]], cls, ctx.rules), k = E.bal[e];
  if (k < 0 || !ctx.balance?.active) return g;
  const { matched, attrs } = ctx.balance.entries[k];
  return applyParam(matched, cls === 'special' ? 'spDef' : 'defense', g, attrs);
}

// ------------------------------------------------------------------------------------------------ reload

/** Work out every member's values again from the run's rules and balance rules, health keeping its share: after a reload,
 *  and after the tuning panel changes a rule that a member's values come from (src/ui/runrows.ts) */
export function reapplyMembers(ctx: SimContext) {
  for (const p of ctx.players) {
    for (const m of p.squad) {
      const share = m.maxHp > 0 ? m.hp / m.maxHp : 1;
      const d = baseDerived(ctx.rules, m.species);
      balanceMember(ctx, m, d);
      m.derived = d; m.maxHp = d.maxHp; m.hp = m.maxHp * share;
    }
    p.reflex = Math.min(p.reflex, memberCombat(ctx, p.m).reflexCharges);
  }
}

/** A new rule set reaches a running match (the file was saved with `reload: now`). Recorded with the tick; every
 *  member and every live enemy takes its new values at once, health keeping its share */
export function setBalance(ctx: SimContext, set: RuleSet) {
  const fp = fingerprint(set);
  ctx.balance = { set, active: activeRules(set).length > 0, fp, log: [...ctx.balance.log, { tick: ctx.tick, fp, set }], enemyKey: new Map(), entries: [] };
  reapplyMembers(ctx);
  const E = ctx.enemies;
  for (let i = 0; i < E.hi; i++) {
    if (!E.alive[i]) continue;
    E.bal[i] = ctx.balance.active ? enemyEntry(ctx, ctx.speciesIndex[E.species[i]], E.species[i], E.roles[i]) : -1;
    applyEnemy(ctx, i);
  }
}

// ------------------------------------------------------------------------------------------------ the "why" view

export interface WhyRow { id: ParamId; name: string; unit: string; base: number; value: number; applied: Applied[] }
export interface WhyView { species: string; fingerprint: string; rules: string[]; rows: WhyRow[] }

/** For the dev overlay and the console (pokewatch.balance()): each rule that matched the field Pokémon, and every player
 *  value against its base */
export function whyOf(ctx: SimContext): WhyView {
  const m = ctx.player.m, B = ctx.balance;
  const attrs = m.bal?.attrs ?? attrsOf(m.species, { side: 'player', slot: slotOf(ctx, m) }, ctx.rules);
  const matched = B.active ? matchRules(B.set, attrs) : [];
  // the base derived values: recomputed without rules
  const base = memberBases(ctx.rules, m.species, baseDerived(ctx.rules, m.species));
  const rows = PLAYER_PARAMS.map((id) => {
    const applied: Applied[] = [];
    const value = applyParam(matched, id, base[id], attrs, applied);
    const P = PARAM_BY_ID[id];
    return { id, name: P.name, unit: P.unit, base: base[id], value, applied };
  });
  return { species: m.species.name, fingerprint: B.fp, rules: matched.map((r) => r.name), rows };
}

