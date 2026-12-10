// The camera lab (?camlab with ?render=three; docs/RENDER3D.md "Camera lab"): a readout of the game's camera and keys
// that restart the same exercise as another Pokémon or from another start point. main.ts builds one only when the query
// asks for it, so without ?camlab nothing here runs: no element, no listener, no per-frame work.
// It changes nothing about the camera: the rig is the game's (render/rig3d.ts). The cameras it once compared are gone
// (the camera review, docs/tasks/camera-review.md: the owner chose one, and it is the game's camera).
import type { Rig3D } from '../render/rig3d';

/** where an exercise starts: metres from the map's spawn, and the view's yaw there (the view looks along (sin, cos)) */
export interface LabStation { id: string; name: string; dx: number; dz: number; yaw: number; note: string }

/** the range's start points (the 3D range's layout, src/rules/maps/range.ts; src/rules/targets.ts RANGE_TARGETS). The first two face
 *  the patrol target (Rattata walks a loop 10 to 16 m north of the spawn); a jump from flat ground reaches 1.84 m. The
 *  third is for aim near cover: looking north with a rock 3.5 m ahead and 2.2 m to the right, so it stands at or right
 *  of the crosshair's line for every body and is not behind the sprite; the Rattata walks north past that rock, 2 m to
 *  the right; the strafing Gastly is behind to the left */
export const LAB_STATIONS: readonly LabStation[] = [
  { id: 'field', name: 'Field', dx: 0, dz: 0, yaw: Math.PI, note: 'track the walking Rattata, jump, land' },
  { id: 'terrace', name: 'Terrace edge', dx: -20, dz: -20, yaw: 1.2, note: 'track the Rattata, walk off the 2 m edge ahead' },
  { id: 'cover', name: 'Rock cover', dx: -8.2, dz: -10.5, yaw: Math.PI, note: 'the Rattata passes the rock ahead; jump, get hit, shoot it' },
];

/** the Pokémon on the number keys: the owner's first test (1, 2, 3), then the two short ones (4, 5; owner, 2026-11-28) */
export const LAB_SPECIES: readonly string[] = ['tynamo', 'charmander', 'hariyama', 'diglett', 'azurill'];

/** The size ladder, shortest first: keys [ (smaller) and ] (larger). Every size class, both ends of the height range,
 *  and the unusual bodies (anatomy table heights and eyes, src/rules/anatomy.ts; owner, 2026-11-27):
 *    Tiny         tynamo 0.55 m (the lowest eye, 0.33 m; glides), diglett 0.61 (a head in the ground, eye 0.36),
 *                 azurill 0.61 (a ball on a tail, eye 0.42), magnemite 0.64 (a floating ball, eye 0.38)
 *    Small        pikachu 0.86 (quadruped), charmander 0.95 (upright)
 *    Medium       dugtrio 1.13 (wide, low), butterfree 1.28 (winged; glides)
 *    Large        tauros 1.66 (a long quadruped), charizard 1.75 (winged, upright; glides)
 *    Extra Large  snorlax 2.22 (round, wide), corviknight 2.26 (a bird; glides), hariyama 2.29 (the tallest hero),
 *                 onix 2.78 (a long serpent), wailord 3.23 (a giant with a low eye, 1.94), celesteela 3.46 (the
 *                 tallest eye, 3.12: the generator's bound; glides), eternatus 3.55 (the tallest body)
 *  A body with no art in the build is stepped over */
export const LAB_LADDER: readonly string[] = [
  'tynamo', 'diglett', 'azurill', 'magnemite', 'pikachu', 'charmander', 'dugtrio', 'butterfree', 'tauros', 'charizard',
  'snorlax', 'corviknight', 'hariyama', 'onix', 'wailord', 'celesteela', 'eternatus',
];

/** the lab's keys (none is a default binding of the game, src/input/bindings.ts) */
export const LAB_KEYS = { restart: 'KeyN', station: 'KeyH', smaller: 'BracketLeft', larger: 'BracketRight' } as const;

export interface LabHooks {
  /** the game's rig (read only: the lab changes nothing on it) */
  rig: Rig3D;
  /** the run's engines, as the URL set them (shown, so play and the measured tracks can be matched) */
  physics: string; nav: string;
  /** a run is on, no menu is open and it is not paused */
  playing(): boolean;
  /** the run's species id, or null with no run */
  species(): string | null;
  /** the run's body for the readout: its size class, height and eye height (m, the anatomy table) and the far bound of
   *  its camera's distance (m, rules/framing.ts cameraDistance), or null */
  body(): { cls: string; height: number; eye: number; far: number } | null;
  /** the Pokémon's sprite as drawn this frame: its top and bottom as shares of the frame's height from the top, and
   *  the dissolve it is drawn with (0: solid), or null */
  drawn(): { top: number; bottom: number; fade: number } | null;
  /** the map is the training range (the start points beyond the first exist only there) */
  onRange(): boolean;
  /** restart the run (same mode, same seed) as `species` (null: as it is) and put the Pokémon at `station`. False:
   *  that Pokémon cannot be played in this build (no art), nothing changed */
  restart(species: string | null, station: LabStation): boolean;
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
      + 'font:11px/1.4 ui-monospace,Menlo,Consolas,monospace;color:#fff;background:rgba(10,12,20,.72);border-radius:6px;white-space:pre;text-align:center';
    document.body.appendChild(el);
    window.addEventListener('keydown', (e) => this.key(e));
    this.update(true);
  }

  private stations(): readonly LabStation[] { return this.h.onRange() ? LAB_STATIONS : LAB_STATIONS.slice(0, 1); }

  private key(e: KeyboardEvent) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
    if (!this.h.playing()) return;
    const S = this.stations(), digit = /^Digit([1-9])$/.exec(e.code), sp = digit ? LAB_SPECIES[Number(digit[1]) - 1] : undefined;
    if (e.code === LAB_KEYS.restart) this.h.restart(null, S[this.station % S.length]);
    else if (e.code === LAB_KEYS.station) { this.station = (this.station + 1) % S.length; this.h.restart(null, S[this.station]); }
    else if (sp) this.h.restart(sp, S[this.station % S.length]);
    else if (e.code === LAB_KEYS.smaller || e.code === LAB_KEYS.larger) this.step(e.code === LAB_KEYS.larger ? 1 : -1, S[this.station % S.length]);
    else return;
    this.update(true);
  }

  /** the next body up (`dir` 1) or down (−1) the size ladder from the run's; one the build cannot play is stepped over.
   *  From a Pokémon that is not on the ladder: its first rung (up) or its last (down) */
  private step(dir: 1 | -1, st: LabStation) {
    const at = LAB_LADDER.indexOf(this.h.species() ?? '');
    for (let i = at < 0 ? (dir > 0 ? 0 : LAB_LADDER.length - 1) : at + dir; i >= 0 && i < LAB_LADDER.length; i += dir)
      if (this.h.restart(LAB_LADDER[i], st)) return;
  }

  /** once a drawn frame: the readout, rewritten about six times a second */
  update(now = false) {
    if (!now && this.n++ % 10) return;
    const r = this.h.rig, b = this.h.body();
    const S = this.stations(), st = S[this.station % S.length], sp = this.h.species();
    const rung = LAB_LADDER.indexOf(sp ?? '');
    const who = sp ? `${cap(sp)}${b ? ` · ${b.cls} · ${b.height.toFixed(2)} m tall, eye ${b.eye.toFixed(2)} m` : ''}${rung >= 0 ? ` · size ${rung + 1} of ${LAB_LADDER.length}` : ''}` : 'no run';
    const p = r.viewPitch * R2D, look = Math.abs(p) < 0.5 ? 'level' : `${Math.abs(p).toFixed(0)}° ${p > 0 ? 'down' : 'up'}`;
    const stack = this.h.physics === 'rapier' && this.h.nav === 'navmesh' ? '3D stack' : this.h.physics === 'tiles' && this.h.nav === 'flow' ? 'as first played' : 'mixed';
    // the share of the far bound this body is framed at (a wide body is held farther back, rules/framing.ts followDistance)
    const share = b && b.far > 0 ? ` (${((r.backWant / b.far) * 100).toFixed(0)} % of its far bound)` : '';
    const lines = [
      'THE GAME\'S CAMERA',
      `lens ${(r.eye[1] - r.py).toFixed(2)} m above the feet, ${r.boomUsed.toFixed(2)} m back${share}${r.pulled ? ' · pulled in' : ''} · looking ${look}`,
    ];
    // the sprite as drawn now: how much of it is off the bottom of the screen, and whether the game is dissolving it
    // (it is inside the crosshair's keep-out, or the lens is on it)
    const d = this.h.drawn();
    if (d) {
      const off = Math.max(0, d.bottom - 1) / Math.max(1e-6, d.bottom - d.top);
      lines.push(`on screen now: ${(off * 100).toFixed(0)} % of it off the bottom${d.fade > 0.01 ? ` · DISSOLVING ${(d.fade * 100).toFixed(0)} %` : ''}`);
    }
    lines.push(
      who,
      `start: ${st.name} · physics ${this.h.physics}, paths ${this.h.nav} (${stack})`,
      'N restart · H start · 1 Tynamo 2 Charmander 3 Hariyama 4 Diglett 5 Azurill · [ smaller ] larger',
    );
    const text = lines.join('\n');
    if (text !== this.last) { this.el.textContent = text; this.last = text; }
  }
}
