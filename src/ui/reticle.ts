// The crosshair's shapes (third person; main.ts shows one at the view's centre): a ring and a dot; blocked by cover, the
// ring opens into four corners and a bar crosses it: a change of shape, so the signal does not depend on the red (task
// HU, docs/tasks/hud-console.md). "far" (what the crosshair is on is past the shot's reach) is the clear shape, dimmed
// by main.ts. The old HUD's ticks went with it at X1b-2 (F139). Pure strings: no DOM.

export type ReticleState = 'clear' | 'blocked' | 'far';

/** a shape: `d` drawn twice, a dark edge under a light line, and the centre dot */
const ring = (d: string, col: string) => `<svg width="100%" height="100%" viewBox="-30 -30 60 60" fill="none" stroke-linecap="round">${d.replaceAll('ATTR', 'stroke="#10141f" stroke-width="5"')}${d.replaceAll('ATTR', `stroke="${col}" stroke-width="2.4"`)}<circle r="2.6" fill="${col}" stroke="#10141f" stroke-width="1.2"/></svg>`;
const RING = ring('<circle r="15" ATTR/>', '#fff');
const RING_BLOCKED = ring([22, 112, 202, 292].map((a) => `<path d="M 16 0 A 16 16 0 0 1 11.3 11.3" transform="rotate(${a})" ATTR/>`).join('') + '<path d="M -13 13 L 13 -13" ATTR/>', '#ff6a5a');

/** the crosshair's markup for a state */
export function reticleSvg(state: ReticleState): string {
  return state === 'blocked' ? RING_BLOCKED : RING;
}

/** the crosshair's box (a CSS length): it scales with the view's height */
export function reticleSize(): string { return 'max(30px, 4.6vh)'; }
