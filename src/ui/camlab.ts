// The camera lab's keys and readout (?camlab with ?render=three; docs/RENDER3D.md "Camera lab"). main.ts builds one
// only when the query asks for it, so without ?camlab nothing here runs: no element, no listener, no per-frame work.
// First comparison (owner, 2026-11-27): the game's camera (A) against the same camera with one change (B: aiming level
// does not lower the lens, render/lab/rig.ts), on a restartable exercise. Experimental: no recorded camera rule.
import type { LabRig } from '../render/lab/rig';

/** where an exercise starts: metres from the map's spawn, and the view's yaw there (the view looks along (sin, cos)) */
export interface LabStation { id: string; name: string; dx: number; dz: number; yaw: number; note: string }

/** the range's start points (src/world/arenas.ts buildRange; src/rules/targets.ts RANGE_TARGETS). Both face the patrol
 *  target (Rattata walks a loop 10 to 16 m north of the spawn); a jump from flat ground reaches 1.84 m */
export const LAB_STATIONS: readonly LabStation[] = [
  { id: 'field', name: 'Field', dx: 0, dz: 0, yaw: Math.PI, note: 'track the walking Rattata, jump, land' },
  { id: 'terrace', name: 'Terrace edge', dx: -20, dz: -20, yaw: 1.2, note: 'track the Rattata, walk off the 2 m edge ahead' },
];

/** the Pokémon of the owner's first test, smallest first: keys 1, 2, 3 */
export const LAB_SPECIES: readonly string[] = ['tynamo', 'charmander', 'hariyama'];

export interface LabHooks {
  rig: LabRig;
  /** the run's engines, as the URL set them (shown, so play and the measured tracks can be matched) */
  physics: string; nav: string;
  /** a run is on, no menu is open and it is not paused */
  playing(): boolean;
  /** the run's species id, or null with no run */
  species(): string | null;
  /** the map is the training range (the start points beyond the first exist only there) */
  onRange(): boolean;
  /** restart the run (same mode, same seed) as `species` (null: as it is) and put the Pokémon at `station` */
  restart(species: string | null, station: LabStation): void;
}

const R2D = 180 / Math.PI;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export class CamLab {
  private readonly el: HTMLPreElement;
  private station = 0;
  private n = 0;
  private last = '';

  constructor(private readonly h: LabHooks) {
    const el = (this.el = document.createElement('pre'));
    el.id = 'camlab';
    el.style.cssText = 'position:fixed;top:6px;left:50%;transform:translateX(-50%);margin:0;padding:6px 10px;z-index:60;pointer-events:none;'
      + 'font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;color:#fff;background:rgba(10,12,20,.72);border-radius:6px;white-space:pre;text-align:center';
    document.body.appendChild(el);
    window.addEventListener('keydown', (e) => this.key(e));
    this.update(true);
  }

  private stations(): readonly LabStation[] { return this.h.onRange() ? LAB_STATIONS : LAB_STATIONS.slice(0, 1); }

  private key(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyB') { this.h.rig.holdLens = !this.h.rig.holdLens; this.update(true); return; }
    if (!this.h.playing()) return;
    const S = this.stations();
    if (e.code === 'KeyN') this.h.restart(null, S[this.station % S.length]);
    else if (e.code === 'KeyH') { this.station = (this.station + 1) % S.length; this.h.restart(null, S[this.station]); }
    else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') this.h.restart(LAB_SPECIES[Number(e.code.slice(5)) - 1], S[this.station % S.length]);
    else return;
    this.update(true);
  }

  /** once a drawn frame: the readout, rewritten about six times a second */
  update(now = false) {
    if (!now && this.n++ % 10) return;
    const r = this.h.rig, S = this.stations(), st = S[this.station % S.length], sp = this.h.species();
    const p = r.viewPitch * R2D, look = Math.abs(p) < 0.5 ? 'level' : `${Math.abs(p).toFixed(0)}° ${p > 0 ? 'down' : 'up'}`;
    const stack = this.h.physics === 'rapier' && this.h.nav === 'navmesh' ? '3D stack' : this.h.physics === 'tiles' && this.h.nav === 'flow' ? 'as first played' : 'mixed';
    const text = [
      r.holdLens ? 'CAMERA B · same camera, but aiming level does not lower it' : 'CAMERA A · today\'s camera',
      `lens ${(r.eye[1] - r.py).toFixed(2)} m above the feet · looking ${look}`,
      `${sp ? cap(sp) : 'no run'} · start: ${st.name} (${st.note})`,
      `physics ${this.h.physics} · paths ${this.h.nav} (${stack})`,
      'B camera A/B · N restart exercise · H other start · 1 Tynamo  2 Charmander  3 Hariyama',
    ].join('\n');
    if (text !== this.last) { this.el.textContent = text; this.last = text; }
  }
}
