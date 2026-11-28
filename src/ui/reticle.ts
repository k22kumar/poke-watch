// The crosshair's shapes (third person; main.ts shows one at the view's centre). One set per HUD layout (UI.layout):
//   classic   today's four ticks and a dot; blocked by cover adds a red cross
//   console   a ring and a dot; blocked by cover, the ring opens into four corners and a bar crosses it: a change of
//             shape, so the signal does not depend on the red (task HU, docs/tasks/hud-console.md)
// "far" (what the crosshair is on is past the shot's reach) is the clear shape, dimmed by main.ts. Pure strings: no DOM.
import type { HudLayout } from './ui';

export type ReticleState = 'clear' | 'blocked' | 'far';

const TICKS = '<svg width="28" height="28" viewBox="-14 -14 28 28" fill="none" stroke-linecap="round"><path d="M-10 0H-5M5 0H10M0-10V-5M0 5V10" stroke="#20283a" stroke-width="4.5"/><path d="M-10 0H-5M5 0H10M0-10V-5M0 5V10" stroke="#fff" stroke-width="2"/><circle r="1.5" fill="#fff" stroke="#20283a" stroke-width="1"/></svg>';
const TICKS_BLOCKED = '<svg width="28" height="28" viewBox="-14 -14 28 28" fill="none" stroke-linecap="round"><path d="M-10 0H-5M5 0H10M0-10V-5M0 5V10M-4-4L4 4M4-4L-4 4" stroke="#20283a" stroke-width="4.5"/><path d="M-10 0H-5M5 0H10M0-10V-5M0 5V10" stroke="#ff6b5e" stroke-width="2"/><path d="M-4-4L4 4M4-4L-4 4" stroke="#ff6b5e" stroke-width="2"/></svg>';
/** a console shape: `d` drawn twice, a dark edge under a light line, and the centre dot */
const ring = (d: string, col: string) => `<svg width="100%" height="100%" viewBox="-30 -30 60 60" fill="none" stroke-linecap="round">${d.replaceAll('ATTR', 'stroke="#10141f" stroke-width="5"')}${d.replaceAll('ATTR', `stroke="${col}" stroke-width="2.4"`)}<circle r="2.6" fill="${col}" stroke="#10141f" stroke-width="1.2"/></svg>`;
const RING = ring('<circle r="15" ATTR/>', '#fff');
const RING_BLOCKED = ring([22, 112, 202, 292].map((a) => `<path d="M 16 0 A 16 16 0 0 1 11.3 11.3" transform="rotate(${a})" ATTR/>`).join('') + '<path d="M -13 13 L 13 -13" ATTR/>', '#ff6a5a');

/** the crosshair's markup for a layout and a state */
export function reticleSvg(layout: HudLayout, state: ReticleState): string {
  const blocked = state === 'blocked';
  return layout === 'console' ? (blocked ? RING_BLOCKED : RING) : blocked ? TICKS_BLOCKED : TICKS;
}

/** the crosshair's box (a CSS length): today's is 28 px; the console's scales with the view's height */
export function reticleSize(layout: HudLayout): string { return layout === 'console' ? 'max(30px, 4.6vh)' : '28px'; }
