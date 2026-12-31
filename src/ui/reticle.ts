// The crosshair (third person; main.ts shows one at the view's centre): what each state of the aim looks like, as data,
// and how long a state stays (task TW4, D66 item 1, D70). The state is the sim's (ctx.aim.state, src/sim/attackcheck.ts):
// what the attack would do now. Red means one thing, an enemy the attack reaches with nothing in the way; a blocked shot
// has its own shape and is not red. Every state differs from every other in shape or in brightness, so none depends on the
// colour (HU). The shapes are placeholders until the reticle task (TW7). Pure: no DOM.

import type { AttackState } from '../sim/types';

export type ReticleState = AttackState;

interface Look {
  /** the shape's lines, drawn twice: a dark edge under a light line */
  lines: string;
  colour: string;
  opacity: number;
}

const WHOLE = '<circle r="15" ATTR/>';
const turned = (d: string) => [0, 90, 180, 270].map((a) => `<path d="${d}" transform="rotate(${a})" ATTR/>`).join('');

export const RETICLE: Record<ReticleState, Look> = {
  /** empty space, a wall the player aims at on purpose, a move with no path */
  plain: { lines: WHOLE, colour: '#fff', opacity: 1 },
  /** the ring closes in and four ticks point at the enemy */
  target: { lines: '<circle r="10" ATTR/>' + turned('M 0 -21 L 0 -14.5'), colour: '#ff5a4a', opacity: 1 },
  /** the ring opens into four corners and a bar crosses it */
  blocked: { lines: [22, 112, 202, 292].map((a) => `<path d="M 16 0 A 16 16 0 0 1 11.3 11.3" transform="rotate(${a})" ATTR/>`).join('') + '<path d="M -13 13 L 13 -13" ATTR/>', colour: '#fff', opacity: 1 },
  /** the plain ring, dimmed */
  far: { lines: WHOLE, colour: '#fff', opacity: 0.55 },
};

/** the crosshair's markup for a state */
export function reticleSvg(state: ReticleState): string {
  const { lines, colour } = RETICLE[state];
  return `<svg width="100%" height="100%" viewBox="-30 -30 60 60" fill="none" stroke-linecap="round">${lines.replaceAll('ATTR', 'stroke="#10141f" stroke-width="5"')}${lines.replaceAll('ATTR', `stroke="${colour}" stroke-width="2.4"`)}<circle r="2.6" fill="${colour}" stroke="#10141f" stroke-width="1.2"/></svg>`;
}

/** the crosshair's box (a CSS length): it scales with the view's height */
export function reticleSize(): string { return 'max(30px, 4.6vh)'; }

/** Seconds a state stays after the aim has left it (docs/research/attack-feedback.md "Starting numbers"): a thin pole
 *  between the Pokémon and its target passes in less */
export const RETICLE_HOLD = 0.06;

/** The state on screen. A new state shows on the frame it comes, unless the one on screen was the aim's own state less
 *  than RETICLE_HOLD ago; so no state is on screen for less than that, and a short interruption is not shown. Leaving
 *  plain needs only that plain has been up that long. */
export class ReticleHold {
  shown: ReticleState = 'plain';
  /** seconds the shown state has been up, and seconds since the aim was last in it */
  private up = Infinity;
  private gone = 0;
  next(state: ReticleState, dt: number): ReticleState {
    this.up += dt;
    if (state === this.shown) { this.gone = 0; return state; }
    this.gone += dt;
    if ((this.shown === 'plain' ? this.up : this.gone) < RETICLE_HOLD - 1e-9) return this.shown;
    this.shown = state; this.up = 0; this.gone = 0;
    return state;
  }
}
