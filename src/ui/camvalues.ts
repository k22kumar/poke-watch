// Live camera values on screen while testing (?values=1, or "Values" in the tuning panel's Camera tab;
// docs/CAMERA_GUIDE.md "See the camera's numbers while you play"). Read only: it changes nothing about the camera or
// the run. While it is off main.ts gathers nothing and the page holds no element for it.
import type { Rig3D } from '../render/rig3d';
import { h } from './dom';

export type RigView = Pick<Rig3D, 'eye' | 'origin' | 'py' | 'yaw' | 'viewPitch' | 'userPitch' | 'fov' | 'backWant' | 'boomUsed' | 'distanceBy'>;
export interface CamValuesInput {
  rig: RigView;
  /** the own Pokémon's sprite as drawn (render/renderer.ts subjectBox): its edges in degrees from the crosshair (+ above, + right),
   *  its top and bottom as shares of the screen's height from the top, its dissolve (0: solid); null while not drawn */
  drawn: { top: number; left: number; right: number; screen: { top: number; bottom: number }; fade: number } | null;
  /** the Pokémon's speed over the ground (m/s) */
  speed: number;
}

const R2D = 180 / Math.PI;
/** `v` to one decimal with a word for its side, so no reader has to know a sign convention */
const sided = (v: number, plus: string, minus: string, unit = '°') => {
  const s = Math.abs(v).toFixed(1);
  return s === '0.0' ? '0.0' + unit : `${s}${unit} ${v > 0 ? plus : minus}`;
};
const m = (v: number) => v.toFixed(2) + ' m';

/** the rows, label and value */
export function camValues({ rig: r, drawn: d, speed }: CamValuesInput): [string, string][] {
  const dx = r.eye[0] - r.origin[0], dy = r.eye[1] - r.origin[1], dz = r.eye[2] - r.origin[2];
  // north is −z and east +x; the view looks along (sin yaw, cos yaw)
  const compass = (Math.round(Math.atan2(Math.sin(r.yaw), -Math.cos(r.yaw)) * R2D) + 360) % 360;
  return [
    ['Looking', sided(r.viewPitch * R2D, 'down', 'up')],
    ['From start angle', sided(r.userPitch, 'down', 'up')],
    ['Facing', `${compass}° ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(compass / 45) % 8]}`],
    ['Camera angle from eyes', sided(Math.atan2(dy, Math.hypot(dx, dz)) * R2D, 'above', 'below')],
    ['Camera height from eyes', sided(dy, 'above', 'below', ' m')],
    ['Camera height from feet', sided(r.eye[1] - r.py, 'above', 'below', ' m')],
    ['Distance from eyes', m(Math.hypot(dx, dy, dz))],
    // the rig's `pulled` is also set when only the shoulder is cut, so the two distances as printed decide
    ['Follow distance', m(r.boomUsed) + (r.boomUsed < r.backWant && m(r.boomUsed) !== m(r.backWant) ? ` (wants ${r.backWant.toFixed(2)})` : '')],
    ['Distance set by', r.distanceBy ?? '–'],
    ['Field of view', (r.fov * R2D).toFixed(0) + '°'],
    ['Pokémon on screen', d ? `${((d.screen.bottom - d.screen.top) * 100).toFixed(0)}% of height` : 'not drawn'],
    ['Its top from crosshair', d ? sided(d.top, 'above', 'below') : '–'],
    ['Its middle from crosshair', d ? sided((d.left + d.right) / 2, 'right', 'left') : '–'],
    ['See-through', d ? (d.fade * 100).toFixed(0) + '%' : '–'],
    ['Speed', speed.toFixed(1) + ' m/s'],
  ];
}

/** `search` with the readout's parameter set or taken out; the rest of the address is kept as it is */
export function valuesSearch(search: string, on: boolean): string {
  const rest = search.replace(/^\?/, '').split('&').filter((p) => p && !/^values(=|$)/.test(p));
  if (on) rest.push('values=1');
  return rest.length ? '?' + rest.join('&') : '';
}

export class CamValues {
  on: boolean;
  private el: HTMLElement | null = null;
  private cells: HTMLElement[] = [];
  private next = 0;

  constructor(private readonly root: HTMLElement, search: string) { this.on = new URLSearchParams(search).get('values') === '1'; }

  /** the address keeps the choice, so a reload does too */
  toggle() {
    this.on = !this.on;
    history.replaceState(history.state, '', location.pathname + valuesSearch(location.search, this.on) + location.hash);
    if (!this.on) this.hide();
  }

  private hide() { this.el?.remove(); this.el = null; this.next = 0; }

  /** once a drawn frame; `read` runs only when the text is due, ten times a second. null: no run on screen */
  update(now: number, read: (() => CamValuesInput) | null) {
    if (!this.on || !read) { if (this.el) this.hide(); return; }
    if (now < this.next) return;
    this.next = now + 100;
    const rows = camValues(read());
    if (!this.el) {
      this.cells = rows.map(() => h('dd'));
      this.el = h('dl', { id: 'camvalues', 'aria-hidden': 'true' }, ...rows.flatMap(([label], i) => [h('dt', {}, label), this.cells[i]]));
      this.root.append(this.el);
    }
    rows.forEach(([, v], i) => { if (this.cells[i].textContent !== v) this.cells[i].textContent = v; });
  }
}
