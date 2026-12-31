// What the console HUD layout shows, as plain data (task HU, docs/tasks/hud-console.md): read from the sim, never
// written to it. No DOM here, so it runs under Node (tests/hudmodel.test.ts); src/ui/hudconsole.ts draws it.
//
// The layout is a list of pieces fed by this model: a kit of any number of ability tiles (one per move the Pokémon
// has), a Reflex meter of any number of charges, health, and prompts that exist only while their action is possible.
// A piece with nothing to show is absent from the model, so nothing is reserved on screen for it.
import { ELEMENT_DEFS } from '../rules/elements';
import { LOW_HEALTH_LIMITS } from '../rules/hud';
import { canBreakthrough } from '../sim/evolution';
import { slotSpec } from '../sim/moves';
import { memberCombat } from '../sim/balance';
import type { SimContext } from '../sim/types';

/** an ability tile's state: told on screen by its face, its edge and a mark, never by colour alone */
export type TileState = 'ready' | 'recovering' | 'unavailable';

export interface TileModel {
  /** the kit slot (0 primary, 1 Ability 1, 2 Ability 2) */
  slot: number;
  name: string;
  /** the move's shape glyph (ui/pixicons.ts glyphImg) and its type's colour (an accent, not a state) */
  glyph: string; color: string;
  state: TileState;
  /** recovering: whole seconds left (1 = under a second) and the share recovered, 0..1 */
  seconds: number; progress: number;
  /** the input's label, as bound */
  key: string;
}

export interface ConsoleModel {
  hp: number; maxHp: number;
  /** health is in the red: the corner cue is on (LOW_HEALTH) */
  low: boolean;
  /** Reflex: one value per charge, 1 = ready, less = the share recovered; Dash and Guard each spend one */
  reflex: { pips: number[]; ready: number; guarding: boolean; dashKey: string; guardKey: string };
  tiles: TileModel[];
  /** the Signature's charge, 0..100, or null: no kit has one yet, and then no place is drawn for it */
  signature: number | null;
  /** Evolve, only where the mode lets the player trigger it and this Pokémon can evolve now: the hold's progress 0..1 */
  evolve: { key: string; progress: number } | null;
}

/** health at or under this share of its maximum is "low": the bar is red and the corner cue is on (the HUD's red-bar
 *  line, as in the series) */
export const LOW_HEALTH = LOW_HEALTH_LIMITS.cue;

/** Display-only overrides for the HUD lab (ui/hudlab.ts): what the HUD shows, never what the sim holds. `lowHealth`:
 *  health reads 15 % of its maximum. `reflex`: that many charges read as ready and the rest as empty (null: the real ones) */
export interface HudForce { lowHealth: boolean; reflex: number | null }
export const NO_FORCE: HudForce = { lowHealth: false, reflex: null };

/** the labels of the inputs the console names (ui.ts keyLabels) */
export interface ConsoleKeys { basic: string; moveA: string; moveB: string; dash: string; guard: string; touch: string }

/** the kit's inputs as the player presses them: the mouse buttons for the first two, the key for the third */
const SLOT_KEY = (K: ConsoleKeys, auto: boolean) => (auto ? ['AUTO', 'AUTO', 'AUTO'] : ['LMB', 'RMB', K.moveB]);

export function consoleModel(ctx: SimContext, K: ConsoleKeys, force: HudForce = NO_FORCE): ConsoleModel {
  // the field Pokémon's Reflex charges (balance rules); the combat mode is the run's, which the settings change live
  const P = ctx.player, C = memberCombat(ctx, P.m), auto = ctx.rules.combat.mode === 'auto', keys = SLOT_KEY(K, auto);
  const maxHp = Math.max(1, Math.round(P.maxHp)), hp = force.lowHealth ? Math.max(1, Math.round(maxHp * 0.15)) : Math.max(0, Math.ceil(P.hp));
  // a move cannot be used at all: in a Breakthrough, knocked out, or (Ability 1 and 2) while carrying
  const out = P.breakT > 0 || P.faintT >= 0;
  const tiles: TileModel[] = P.moves.slice(0, 3).map((m, i) => {
    // the slot's full cooldown and what is left of it, as the strip of today's HUD reads them
    const full = Math.max(1e-6, slotSpec(ctx, i).cd), left = m.windup ? 0 : Math.max(0, m.cd);
    const state: TileState = out || (P.carrying && i > 0) ? 'unavailable' : left > 0 ? 'recovering' : 'ready';
    return { slot: i, name: m.spec.name, glyph: m.spec.archetype, color: ELEMENT_DEFS[m.spec.element].color, state, seconds: Math.ceil(left), progress: Math.max(0, Math.min(1, 1 - left / full)), key: keys[i] };
  });
  const n = Math.max(0, Math.round(C.reflexCharges)), r = force.reflex === null ? P.reflex : Math.max(0, Math.min(n, force.reflex));
  const pips = Array.from({ length: n }, (_, i) => Math.max(0, Math.min(1, r - i)));
  const E = ctx.rules.evolution;
  return {
    hp, maxHp, low: hp / maxHp <= LOW_HEALTH,
    reflex: { pips, ready: pips.filter((p) => p >= 1 - 1e-6).length, guarding: P.guardT >= 0, dashKey: K.dash, guardKey: K.guard },
    tiles,
    signature: null,
    evolve: E.freeTrigger && canBreakthrough(ctx) ? { key: K.touch, progress: Math.max(0, Math.min(1, P.touchT / Math.max(1e-6, E.holdTime))) } : null,
  };
}
