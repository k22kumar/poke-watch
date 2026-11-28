// The HUD lab's keys and line (?hudlab; task HU, docs/tasks/hud-console.md). main.ts builds one only when the query asks
// for it, so without ?hudlab nothing here runs. It flips the gameplay HUD's layout in a running fight and forces what
// the console shows, so a state can be judged without waiting for the fight to produce it. What it forces is display
// only: the sim is never written (ui/hudmodel.ts HudForce).
import type { HudForce } from './hudmodel';
import type { HudLayout } from './ui';

/** the lab's keys: none is a default binding or a camera-lab key */
export const HUD_LAB_KEYS = { layout: 'KeyY', low: 'KeyI', reflex: 'KeyO' } as const;

/** the next forced Reflex reading: the real one, then one charge short of full, down to none, then the real one again */
export function nextReflex(cur: number | null, max: number): number | null {
  return cur === null ? Math.max(0, max - 1) : cur > 0 ? cur - 1 : null;
}

export interface HudLabHooks {
  layout(): HudLayout;
  setLayout(l: HudLayout): void;
  force(): HudForce;
  setForce(f: HudForce): void;
  /** the run's Reflex charges at full (rules.combat.reflexCharges), 2 with no run */
  reflexMax(): number;
}

export class HudLab {
  private readonly el: HTMLPreElement;
  private last = '';

  constructor(private readonly h: HudLabHooks) {
    const el = (this.el = document.createElement('pre'));
    el.id = 'hudlab';
    document.body.appendChild(el);
    window.addEventListener('keydown', (e) => this.key(e));
    this.update();
  }

  private key(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    const K = HUD_LAB_KEYS, f = this.h.force();
    if (e.code === K.layout) this.h.setLayout(this.h.layout() === 'console' ? 'classic' : 'console');
    else if (e.code === K.low) this.h.setForce({ ...f, lowHealth: !f.lowHealth });
    else if (e.code === K.reflex) this.h.setForce({ ...f, reflex: nextReflex(f.reflex, this.h.reflexMax()) });
    else return;
    this.update();
  }

  update() {
    const f = this.h.force(), con = this.h.layout() === 'console', n = this.h.reflexMax();
    const note = con ? '' : ' (shown in the console layout)';
    const text = [
      'HUD LAB',
      `Y layout: ${con ? 'console' : 'today\'s'}`,
      `I low health: ${f.lowHealth ? 'FORCED' : 'real'}${f.lowHealth ? note : ''}`,
      `O Reflex: ${f.reflex === null ? 'real' : `FORCED ${f.reflex} of ${n}`}${f.reflex === null ? '' : note}`,
      f.lowHealth || f.reflex !== null ? 'forced = what the HUD shows; the game is unchanged' : '',
    ].filter(Boolean).join('\n');
    if (text !== this.last) { this.el.textContent = text; this.last = text; }
  }
}
