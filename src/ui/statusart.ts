// The status badges of the HUD (task HC): the look the owner picked (docs/STATUS.md R44b, D73), as SVG text. Solid
// icons with a dark keyline, colour on the icon only, one round frame with a dark band behind it. The drawings are the
// approved mockup's, with six more for what the game has today; all of them are placeholders. Pure: no DOM.
import { SPLIT, STATUS_ROWS } from '../rules/hud';
import type { EffectModel, ShieldModel } from './splitmodel';

/** icon paths in a 24 x 24 box; the ones in SOLID are filled */
const ART: Record<string, string> = {
  bolt: 'M13 2 L4 14 H11 L9 22 L20 9 H13 Z', sleep: 'M3 8H11L3 18H11 M13 3H20L13 11H20', root: 'M3 4H21 M7 4V10L5 15 M12 4V12L10 18 M12 12L15 17 M17 4V9L19 14',
  flame: 'M12 2C13 7 18 9 18 15A6 6 0 0 1 6 15C6 11 9 10 9 6C11 8 11 10 12 11C13 8 12 5 12 2Z', bubbles: 'M8.6 7.6a6 6 0 1 0 .02 0Z M18.6 2.6a3 3 0 1 0 .02 0Z M19.6 15.2a1.7 1.7 0 1 0 .02 0Z',
  slow: 'M5 5L12 11L19 5 M5 12L12 18L19 12', spiral: 'M12 12m-1 0a1.5 1.5 0 1 1 3 0a3.5 3.5 0 1 1 -7 0a5.5 5.5 0 1 1 11 0a7.5 7.5 0 1 1 -15 0',
  // what the game has today, until ST
  drop: 'M12 3C9 8 6 11 6 15A6 6 0 0 0 18 15C18 11 15 8 12 3Z', flake: 'M12 3V21 M4.2 7.5L19.8 16.5 M19.8 7.5L4.2 16.5', surge: 'M2 13H7L10 5L14 19L17 11H22',
  star: 'M12 3L14 10L21 12L14 14L12 21L10 14L3 12L10 10Z', up: 'M5 12L12 5L19 12 M5 19L12 12L19 19', sun: 'M12 8a4 4 0 1 0 .02 0Z M12 2V3 M12 21V22 M2 12H3 M21 12H22 M5 5L5.7 5.7 M18.3 18.3L19 19 M19 5L18.3 5.7 M5.7 18.3L5 19',
  cloud: 'M7 17A4 4 0 0 1 7.5 9A5 5 0 0 1 17 10.5A3.3 3.3 0 0 1 17 17Z', rain: 'M7 13A4 4 0 0 1 7.5 5A5 5 0 0 1 17 6.5A3.3 3.3 0 0 1 17 13Z M8 17L7 21 M12.5 17L11.5 21 M17 17L16 21',
  // marks
  lock: 'M7 11V8a5 5 0 0 1 10 0V11 M5 11H19V21H5Z',
  // the axes of docs/STATUS.md 7.1
  movement: 'M3 12H16 M12 7L17 12L12 17 M3 7L6 12L3 17', action: 'M12 3L14 10L21 12L14 14L12 21L10 14L3 12L10 10Z', sight: 'M2 12Q12 3 22 12Q12 21 2 12Z M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
};
const SOLID = new Set(['bolt', 'flame', 'bubbles', 'star', 'drop', 'sun', 'cloud', 'rain', 'action']);
const SHIELD = 'M12 2L20 5V11C20 16 16 20 12 22C8 20 4 16 4 11V5Z';
/** every drawing a status row may name */
export const STATUS_ART: readonly string[] = Object.keys(ART);

const INK = 'rgba(10,12,20,.88)', BAND = 'rgba(12,17,27,.8)', PLATE = 'rgba(14,18,30,.96)';
const LIGHT = 'rgba(244,246,250,.96)', DIM = 'rgba(244,246,250,.32)';
const f1 = (v: number) => v.toFixed(1), f2 = (v: number) => v.toFixed(2);

/** an icon `size` px wide around (x, y): heavy strokes, closed shapes filled, a dark keyline round all of it */
function icon(art: string, x: number, y: number, size: number, colour: string): string {
  const k = size / 24, w = Math.max(2.4, size / 7.5), solid = SOLID.has(art), d = ART[art] ?? ART.star;
  const line = (stroke: string, fill: string, px: number) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${f2(px / k)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<g transform="translate(${f1(x - size / 2)} ${f1(y - size / 2)}) scale(${k.toFixed(3)})">${line(INK, solid ? INK : 'none', w + 3)}${line(colour, solid ? colour : 'none', w)}</g>`;
}
const ring = (r: number, stroke: string, w: number, more = '') => `<circle r="${f2(r)}" fill="none" stroke="${stroke}" stroke-width="${f1(w)}"${more}/>`;
const at = (r: number, a: number) => `${f1(r * Math.cos(a))} ${f1(r * Math.sin(a))}`;

/** the dash pattern of the ring of a running status effect with `left` (0 to 1) of its time to go */
export const drain = (left: number) => (left <= 0.002 ? '0 200' : `${(Math.min(1, left) * 100).toFixed(1)} 100`);

/** the width of the dark band behind a badge's ring */
const band = (r: number) => r * 0.24 + Math.max(3, r * 0.26);
/** how far a badge's ring reaches from its middle, its dark band with it; and the double ring's, of an effect with no time */
export const badgeReach = (r: number) => ({ ring: r + band(r) / 2, double: r * 1.22 + 2.2 });

/** A badge around (0, 0). Building: a ring of parts, one a stack. Running: a solid ring that drains (its circle has the
 *  class `drain`). With no time to show: a double ring. `next`: the one a new status effect pushes out */
export function badgeSvg(e: EffectModel, r: number): string {
  const row = STATUS_ROWS[e.id], one = e.stacks !== null && e.of - e.stacks === 1, w = r * 0.24, near = SPLIT.colours.near;
  let s = `<circle r="${f1(r * 0.8)}" fill="rgba(14,18,30,.74)"/>` + ring(r, BAND, band(r));
  if (e.stacks !== null) {
    const step = (2 * Math.PI) / e.of, gap = Math.min(0.14, step / 5);
    for (let i = 0; i < e.of; i++) {
      const a = -Math.PI / 2 + i * step + gap, b = -Math.PI / 2 + (i + 1) * step - gap;
      s += `<path d="M${at(r, a)} A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(r, b)}" fill="none" stroke="${i < e.stacks ? (one ? near : LIGHT) : DIM}" stroke-width="${f1(w)}" stroke-linecap="round"/>`;
    }
  } else if (e.left !== null) {
    s += ring(r, DIM, w) + ring(r, LIGHT, w, ` class="drain" pathLength="100" stroke-dasharray="${drain(e.left)}" stroke-linecap="round" transform="rotate(-90)"`);
  } else {
    s += ring(r * 1.22, BAND, 4.4) + ring(r, LIGHT, w) + ring(r * 1.22, LIGHT, 1.4, ' stroke-dasharray="2 3"');
  }
  s += icon(row.art, 0, 0, r * 1.02, e.colour);
  // a running lock carries a lock
  if (row.rank === 'major' && e.stacks === null) {
    const c = r * 0.86;
    s += `<rect x="${f1(r * 0.34)}" y="${f1(-r * 1.22)}" width="${f1(c)}" height="${f1(c)}" rx="${f1(c / 2)}" fill="${PLATE}" stroke="${LIGHT}"/>` + icon('lock', r * 0.77, -r * 0.79, r * 0.56, LIGHT);
  }
  if (e.next) s += `<path d="M${f1(-r * 1.42)} ${f1(-r * 0.44)}v${f1(r * 0.88)}l${f1(r * 0.52)} ${f1(-r * 0.44)}Z" fill="${near}" stroke="${INK}" stroke-width="1.2"/>`;
  return s;
}

/** a free place of the room */
export const placeSvg = (r: number) => `<circle r="${f1(r * 0.78)}" fill="rgba(14,18,30,.18)" stroke="rgba(244,246,250,.28)" stroke-width="1.2" stroke-dasharray="3 4"/>`;

/** a protected axis: a shield with the axis's icon, and its time as a bar (the class `drain`; full width SHIELD_BAR(r)) */
export function shieldSvg(e: ShieldModel, r: number): string {
  const k = (2 * r) / 24, w = shieldBar(r), y = r * 1.2;
  return `<path d="${SHIELD}" transform="translate(${f1(-r)} ${f1(-r * 1.08)}) scale(${k.toFixed(3)})" fill="rgba(14,18,30,.9)" stroke="${LIGHT}" stroke-width="${f2(1.8 / k)}" stroke-linejoin="round"/>`
    + icon(e.axis, 0, -r * 0.06, r, LIGHT)
    + `<rect x="${f1(-w / 2 - 2)}" y="${f1(y - 2)}" width="${f1(w + 4)}" height="8" rx="4" fill="${BAND}"/><rect x="${f1(-w / 2)}" y="${f1(y)}" width="${f1(w)}" height="4" rx="2" fill="${DIM}"/>`
    + `<rect class="drain" x="${f1(-w / 2)}" y="${f1(y)}" width="${f1(w * Math.max(0, Math.min(1, e.left)))}" height="4" rx="2" fill="${LIGHT}"/>`;
}
export const shieldBar = (r: number) => r * 1.7;
