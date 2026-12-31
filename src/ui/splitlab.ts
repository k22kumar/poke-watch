// The HUD's lab (?hudlab; task HC): keys that force what the HUD shows, so that each state can be judged
// without waiting for the fight to produce it, and the five scenes of the approved mockup, to compare the two side by side.
// Display only: the sim is never written (ui/splitmodel.ts SplitForce). main.ts builds it only when the address asks.
import { HUD_ROWS, STATUS_ROWS } from '../rules/hud';
import { NO_SPLIT_FORCE, type EffectModel, type ShieldModel, type SplitForce } from './splitmodel';

/** the lab's keys: none is a default binding or a camera-lab key */
export const SPLIT_LAB_KEYS = { scene: 'KeyC', low: 'KeyI', stamina: 'KeyO', prices: 'KeyU', status: 'KeyY', cooldown: 'KeyG', lock: 'KeyB', real: 'KeyX' } as const;

const effect = (id: string, o: { n?: number; left?: number | null; next?: boolean } = {}): EffectModel => ({ id, name: STATUS_ROWS[id].name, colour: STATUS_ROWS[id].colour, stacks: o.n ?? null, of: o.n === undefined ? 0 : 5, left: o.n === undefined ? o.left ?? null : null, next: !!o.next });
const shield = (axis: ShieldModel['axis'], left: number): ShieldModel => ({ axis, left });

/** the status row's steps: a lock builds, stands one stack away, triggers, runs, and leaves its protection */
export const STATUS_STEPS: { name: string; effects: EffectModel[]; shields?: ShieldModel[] }[] = [
  { name: 'building', effects: [effect('stun', { n: 2 }), effect('burn', { left: 0.85 }), effect('slow', { n: 2, next: true })] },
  { name: 'one away', effects: [effect('stun', { n: 4 }), effect('burn', { left: 0.66 }), effect('slow', { n: 2, next: true })] },
  { name: 'running', effects: [effect('stun', { left: 0.68 }), effect('burn', { left: 0.48 }), effect('slow', { n: 2, next: true })] },
  { name: 'protected', effects: [effect('burn', { left: 0.24 }), effect('slow', { n: 2 })], shields: [shield('movement', 0.68), shield('action', 0.68)] },
];

const POOL = { max: 12, dash: 4, guard: 4, moves: [1, 2, 3] };
const st = (value: number) => ({ stamina: { value, max: POOL.max }, prices: { dash: POOL.dash, guard: POOL.guard, moves: POOL.moves } });
const cd = (...m: ([number, number] | 0)[]) => ({ cooling: [null, null, ...m.map((x) => (x ? { gone: x[0], seconds: x[1] } : null))] });
const kit = (...m: [string, string, string][]) => ({ kit: m.map(([name, art, colour]) => ({ name, art, colour })) });

/** the approved mockup's five scenes (docs/tasks/combat-hud/v2.1.html `forms`, `configs`), its bar of 60 read as 12 */
export const SCENES: { name: string; hero: string; force: SplitForce }[] = [
  { name: 'Ready', hero: 'charmander', force: { hp: { value: 208, max: 208 }, ...st(12), ...cd(0, 0, 0), ...kit(['Ember', 'ember', '#ff9c59'], ['Scratch', 'scratch', '#e2d8b4'], ['Dragon Breath', 'dragon_breath', '#bb96f2']), states: ['ready', 'ready', 'ready', 'ready', 'ready'], effects: [], shields: [], evolve: true } },
  { name: 'Pressure', hero: 'tauros', force: { hp: { value: 158, max: 245 }, ...st(5.4), ...cd([0.41, 1.87], 0, [0.64, 1.08]), ...kit(['Tackle', 'tackle', '#dfd9c6'], ['Rage', 'rage', '#dfd9c6'], ['Wrap', 'wrap', '#dfd9c6']), states: [null, null, null, null, null], effects: [effect('stun', { n: 4 }), effect('burn', { left: 0.65 }), effect('slow', { n: 2, next: true })], shields: [], evolve: false } },
  { name: 'Critical', hero: 'corviknight', force: { hp: { value: 39, max: 267 }, ...st(2.6), ...cd(0, [0.35, 11.88], [0.63, 11.88]), ...kit(['Steel Wing', 'steel_wing', '#bec9ea'], ['Hone Claws', 'hone_claws', '#b98872'], ['Iron Defense', 'iron_defense', '#bec9ea']), states: [null, null, null, null, null], effects: [effect('burn', { left: 0.38 })], shields: [], evolve: false } },
  { name: 'Guard', hero: 'hariyama', force: { hp: { value: 247, max: 308 }, ...st(6.8), ...cd(0, 0, [0.41, 2.81]), ...kit(['Arm Thrust', 'arm_thrust', '#ff806a'], ['Brine', 'brine', '#81bcff'], ['Tackle', 'tackle', '#dbd4b8']), states: ['locked', 'use', null, null, null], effects: [effect('poison'), effect('slow', { n: 3 })], shields: [shield('movement', 0.7)], evolve: false } },
  { name: 'Rooted', hero: 'charmeleon', force: { hp: { value: 119, max: 228 }, ...st(9.4), ...cd([0.65, 0.59], 0, 0), ...kit(['Ember', 'ember', '#ff9c59'], ['Scratch', 'scratch', '#e2d8b4'], ['Dragon Breath', 'dragon_breath', '#bb96f2']), states: ['locked', null, null, null, null], effects: [effect('root', { left: 0.55 }), effect('burn', { left: 0.7 })], shields: [], evolve: false } },
];

/** stamina as shares of a dash's price: enough for one, not enough, none */
const STAMINA: { name: string; dashes: number }[] = [{ name: 'one dash', dashes: 1.2 }, { name: 'under a dash', dashes: 0.6 }, { name: 'none', dashes: 0 }];
/** test prices for the moves: ones that divide a bar of 12, and ones that do not. Not balance values */
const PRICES = [[1, 2, 3], [1.7, 2.9, 5]];
const COOLDOWNS: { name: string; cooling: NonNullable<SplitForce['cooling']> }[] = [
  { name: 'fast', cooling: [null, null, { gone: 0.4, seconds: 0.9 }, { gone: 0.4, seconds: 0.9 }, { gone: 0.4, seconds: 0.9 }] },
  { name: 'long', cooling: [null, null, { gone: 0.4, seconds: 12 }, { gone: 0.4, seconds: 12 }, { gone: 0.4, seconds: 12 }] },
];

/** where each key's cycle stands: 0 is the real reading */
export interface SplitLabState { scene: number; low: number; stamina: number; prices: number; status: number; cooldown: number; lock: number }
export const REAL: SplitLabState = { scene: 0, low: 0, stamina: 0, prices: 0, status: 0, cooldown: 0, lock: 0 };
const LENGTH: Record<keyof SplitLabState, number> = { scene: SCENES.length, low: 1, stamina: STAMINA.length, prices: PRICES.length, status: STATUS_STEPS.length, cooldown: COOLDOWNS.length, lock: 1 };
/** one press of a key: the next step of its cycle, back to the real reading after the last */
export const nextStep = (s: SplitLabState, k: keyof SplitLabState): SplitLabState => ({ ...s, [k]: (s[k] + 1) % (LENGTH[k] + 1) });

/** what a state forces: a scene, then each other key over it. `dash` is a dash's price and `max` the bar, as shown now */
export function forceOf(s: SplitLabState, now: { maxHp: number; dash: number; max: number }): SplitForce {
  const F: SplitForce = s.scene ? { ...SCENES[s.scene - 1].force } : { ...NO_SPLIT_FORCE };
  if (s.low) { const max = F.hp?.max ?? now.maxHp; F.hp = { value: Math.max(1, Math.round(max * 0.15)), max }; }
  if (s.stamina) { const max = F.stamina?.max ?? now.max; F.stamina = { value: Math.min(max, STAMINA[s.stamina - 1].dashes * (F.prices?.dash ?? now.dash)), max }; }
  if (s.prices) F.prices = { ...F.prices, moves: PRICES[s.prices - 1] };
  if (s.status) { const e = STATUS_STEPS[s.status - 1]; F.effects = e.effects; F.shields = e.shields ?? []; }
  if (s.cooldown) F.cooling = COOLDOWNS[s.cooldown - 1].cooling;
  if (s.lock) F.states = ['locked', 'locked', 'locked', 'locked', 'locked'];
  return F;
}

export interface SplitLabHooks { press(p: { dash: boolean; guard: boolean }): void; now(): { maxHp: number; dash: number; max: number }; set(f: SplitForce): void; /** the place kept for the map, in px of the laid-out view */ map(): { left: number; bottom: number; size: number } | null }

export class SplitLab {
  state = { ...REAL };
  private readonly el = document.createElement('pre');

  /** for tools/hudsplit.mjs: the map's place, which draws nothing */
  get map() { return this.h.map(); }
  /** for the same tool: a force of its own, and a press as the game reports one */
  force(f: SplitForce) { this.h.set(f); }
  press(p: { dash: boolean; guard: boolean }) { this.h.press(p); }
  /** and a slider of the testing panel's HUD tab, by its label */
  tune(label: string, v: number) { const r = HUD_ROWS.find((x) => x.label === label); if (r?.kind !== 'number') throw new Error(`no slider "${label}"`); r.set(v); }

  constructor(private readonly h: SplitLabHooks) {
    this.el.id = 'hudlab';
    document.body.appendChild(this.el);
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && ['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName)) return;
      if (e.code === SPLIT_LAB_KEYS.real) { this.go(REAL); return; }
      const k = (Object.keys(REAL) as (keyof SplitLabState)[]).find((x) => SPLIT_LAB_KEYS[x] === e.code);
      if (k) this.go(nextStep(this.state, k));
    });
    this.go(REAL);
  }

  go(s: Partial<SplitLabState>) {
    this.state = { ...REAL, ...s };
    const S = this.state, on = Object.values(S).some((v) => v > 0);
    this.h.set(on ? forceOf(S, this.h.now()) : NO_SPLIT_FORCE);
    const line = (key: string, name: string, step: number, steps: string[]) => `${key} ${name}: ${step ? steps[step - 1] : 'real'}`;
    this.el.textContent = ['HUD LAB', line('C', 'mockup scene', S.scene, SCENES.map((x) => `${x.name} (${x.hero})`)), line('I', 'health', S.low, ['critical']), line('O', 'stamina', S.stamina, STAMINA.map((x) => x.name)),
      line('U', 'prices of the moves', S.prices, PRICES.map((x) => x.join(', '))), line('Y', 'status effects', S.status, STATUS_STEPS.map((x) => x.name)), line('G', 'cooldowns', S.cooldown, COOLDOWNS.map((x) => x.name)), line('B', 'actions', S.lock, ['locked']),
      'X back to the real readings', ...(on ? ['forced = what the HUD shows; the game is unchanged'] : [])].join('\n');
  }
}
