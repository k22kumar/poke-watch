// Where the HUD's pieces stand (task HC; docs/COMBAT_HUD.md section 0): the actions' places, how long names fit, how
// far the groups shrink on a narrow screen, and the place kept for the map. Pure: no DOM. Lengths are in px at a view 1080
// px high, so `view` is the view's width at that height (1920 at 16:9).
import type { Split } from '../rules/hud';
import { badgeReach } from './statusart';

/** the space between two actions' columns; a column is a pitch less this wide */
export const COLUMN_GAP = 18;
/** the actions stand this much farther from the centre than the health bar */
const ACTIONS_IN = 2;
/** the room a move's name may take on each side of its tile's middle: the widest name of the roster is 126 px */
const NAME_HALF = 63;
/** the space the divider between Guard and the moves adds */
export const DIVIDER_GAP = 7;
/** the stamina bar's ends, inside the actions' */
export const BAR_IN = { left: 2, right: 11 };

/** the middle of each action, from the group's left edge: Dash and Guard (or neither, one, or both), then the moves */
export function actionPlaces(X: Split, small: number, moves: number): number[] {
  const A = X.actions, out: number[] = [];
  let x = 0;
  for (let i = 0; i < small; i++) { out.push(x + (A.smallPitch - COLUMN_GAP) / 2); x += A.smallPitch; }
  if (small) x += DIVIDER_GAP;
  for (let i = 0; i < moves; i++) { out.push(x + (A.pitch - COLUMN_GAP) / 2); x += A.pitch; }
  return out;
}
/** the group's width */
export const actionsWidth = (X: Split, small: number, moves: number) => (small ? small * X.actions.smallPitch + DIVIDER_GAP : 0) + moves * X.actions.pitch - (small + moves ? COLUMN_GAP : 0);

/** Long names. One squeeze for the whole row, so that neighbours look alike; the letters keep their height. Where the row
 *  would go under `nameFloor`, the longest name gives its first word as one letter. `wide` measures a name in px */
export function fitNames(names: readonly string[], places: readonly number[], X: Split, wide: (s: string) => number): { names: string[]; squeeze: number } {
  const out = names.slice();
  for (;;) {
    const w = out.map(wide);
    let k = 1;
    for (let i = 1; i < out.length; i++) k = Math.min(k, (2 * (places[i] - places[i - 1] - X.actions.nameGap)) / (w[i] + w[i - 1]));
    let long = -1;
    out.forEach((n, i) => { if (/^\w{2,}[ -]/.test(n) && (long < 0 || w[i] > w[long])) long = i; });
    if (k >= X.actions.nameFloor || long < 0) return { names: out, squeeze: Math.min(1, k) };
    out[long] = out[long].replace(/^(\w)\w*[ -]/, '$1. ');
  }
}

/** how far the health group reaches from the centre; `number` is the width of the widest reading, so that the group does
 *  not move as health changes */
export const healthReach = (X: Split, number: number) => X.layout.clear + X.health.width + X.health.gap + number;

/** the scale of both groups: 1, or what lets the wider one end `edge` px inside the screen. The free ground at the centre
 *  keeps its size. Never under a half: a window that narrow is no screen shape the game is played on */
export function groupScale(X: Split, view: number, reach: number, small: number, moves: number): number {
  const places = actionPlaces(X, small, moves), L = X.layout;
  const right = L.clear + ACTIONS_IN + Math.max(actionsWidth(X, small, moves), (places.at(-1) ?? 0) + NAME_HALF);
  return Math.max(0.5, Math.min(1, (view / 2 - L.edge - L.clear) / (Math.max(reach, right) - L.clear)));
}
export const actionsLeft = (X: Split) => X.layout.clear + ACTIONS_IN;

/** the text's size inside a group drawn at `scale`, so that it never shows smaller than `text` */
export const textSize = (X: Split, scale: number) => X.layout.text / scale;

/** the shields' size, as a share of a badge's; the first one's middle left of the first place's, and from one to the next, as
 *  shares of the badges' distance */
export const SHIELD = 0.78, SHIELD_FIRST = 0.92, SHIELD_STEP = 0.81;
/** the middle of the status row over the health bar: a badge stands `gap` over it, with 5 px for its ring's outer half */
export const rowMiddle = (X: Split) => X.status.gap + X.status.badge / 2 + 5;
/** a badge one stack away breathes: this much of its size, both ways */
export const BREATH = 0.05;
/** The lower edge of the name over a badge, from the badge's middle: `nameOver` px over the most room a badge takes while
 *  it stands (one stack away and breathing, or the double ring). So a name clears its badge at every badge size */
export function nameBottom(X: Split): number {
  const R = badgeReach(X.status.badge / 2);
  return Math.max(R.ring * (X.signals.nearTo + BREATH), R.double) + X.status.nameOver;
}
/** the name's height, for a text of `size` px */
export const nameHeight = (size: number) => size + 12;

/** the place kept for the map (task HM), from the screen's lower left corner */
export function mapPlace(X: Split, view: number, reach: number, scale: number): { left: number; bottom: number; size: number } {
  const L = X.layout, M = X.map, beside = scale === 1 && view / 2 - reach >= L.edge + M.size + M.beside;
  // above: the health group's own height, its status row, and the room of a name over a badge
  return { left: L.edge, bottom: beside ? M.bottom : Math.round(L.bottom + scale * (X.health.height + rowMiddle(X) + nameBottom(X) + nameHeight(textSize(X, scale)) + OVER_NAME)), size: M.size };
}
/** the room between a name over a badge and the map */
const OVER_NAME = 19;

/** The marks of the stamina bar, as shares of it: one price of a dash after the other, from the empty end. The last part
 *  is shorter where the price does not divide the bar */
export function staminaMarks(max: number, price: number): number[] {
  const out: number[] = [];
  if (price > 0) for (let v = price; v < max - 1e-6 && out.length < 40; v += price) out.push(v / max);
  return out;
}

/** the length of an action's price line: a dash is as wide as its tile, every other price is measured against it */
export const priceLine = (X: Split, price: number, unit: number) => (unit > 0 ? (price / unit) * X.actions.small : 0);

/** a colour `#rrggbb` moved toward white: 0 as it is, 1 white */
export const lighter = (hex: string, share: number) => '#' + [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * share).toString(16).padStart(2, '0'); }).join('');
