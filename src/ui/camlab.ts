// The camera lab's keys and readout (?camlab with ?render=three; docs/RENDER3D.md "Camera lab"). main.ts builds one
// only when the query asks for it, so without ?camlab nothing here runs: no element, no listener, no per-frame work.
// First comparison (owner, 2026-11-27): the game's camera (A) against the same camera with one change (B: aiming level
// does not lower the lens, render/lab/rig.ts), on a restartable exercise. Experimental: no recorded camera rule.
import { seen } from '../render/framing';
import type { LabFollow, LabFraming, LabInward, LabRig } from '../render/lab/rig';

/** a camera the lab offers: its key, what the readout calls it, and its switches on the lab's rig */
export interface LabCamera { id: string; key: string; name: string; hold: boolean; close: LabFraming | null; inward: LabInward | null }

/** put a camera's switches on a rig (`inward`: the values to use in place of the camera's own, the lab's tuned copy) */
export function applyCamera(rig: LabRig, cam: LabCamera, inward: LabInward | null = cam.inward) {
  rig.holdLens = cam.hold; rig.close = cam.close; rig.inward = inward;
}

/** The lab's cameras, each on its own key so two can be flipped between in the same fight.
 *  A is the game's rig. B changes one thing (aiming level does not lower the lens; the owner's pick, 2026-11-28).
 *  The two closer ones are B again with a LabFraming (owner, 2026-11-28: closer, the Pokémon a little farther left, its
 *  head or upper body slightly higher on screen, room at and under the crosshair; 70 % of B's distance to start, 50 %
 *  as the stronger option, B's field of view and steady height at level aim). `rise` is 0: the lens is at B's height,
 *  and the head already shows higher on screen because the camera is closer. `side`, `shoulderMax` and `wide` are tuned
 *  on frames of the size ladder (docs/tasks/camera-review.md "The closer framing").
 *  G is B closest revised (owner, 2026-11-28: "it sits too far left"): 60 % of B's distance, the Pokémon's centre
 *  37.5 % across the screen at level aim, lowered under the crosshair only where its sprite would crowd it (its top
 *  3° under, the least that clears it). The owner's crop guideline (10 % off the bottom of the screen, 15 % for the
 *  largest size class) cannot hold at 60 % for sprites this tall, so the share is shown and flagged, and the guard
 *  that backs the camera off to meet it is a key, off to start. Its values are the start and the reset of the lab's
 *  tuning keys (LAB_TUNE).
 *  T is what the check for G brought out (docs/tasks/camera-review.md "The revised closest"): at 60 % a sprite beside
 *  the crosshair, whole on screen, can come in to about 30 % across and no further (19 % for a wide sprite). T is B at
 *  60 % with the game's shoulder rule on the ordinary outline (idle and walk frames 7° left of the crosshair; no
 *  allowance for attack frames, which dissolve where they reach further): that most-inward place */
export const LAB_CAMERAS: readonly LabCamera[] = [
  { id: 'a', key: 'KeyZ', name: 'A · the recorded camera law', hold: false, close: null, inward: null },
  { id: 'b', key: 'KeyB', name: 'B · aiming level does not lower it', hold: true, close: null, inward: null },
  { id: 'c', key: 'KeyC', name: 'B close · 70 % of B\'s distance', hold: true, close: { dist: 0.7, side: 9, rise: 0, shoulderMax: 0.75, wide: 0.9 }, inward: null },
  { id: 'x', key: 'KeyX', name: 'B closest · 50 % of B\'s distance', hold: true, close: { dist: 0.5, side: 9, rise: 0, shoulderMax: 0.75, wide: 0.9 }, inward: null },
  { id: 't', key: 'KeyT', name: 'T · the game\'s camera (B closest, beside)', hold: true, close: { dist: 0.6, side: 7, rise: 0, shoulderMax: 0.75, wide: 0.9, reserve: false }, inward: null },
  { id: 'g', key: 'KeyG', name: 'B closest, revised · the Pokémon inward', hold: true, close: null, inward: { dist: 0.6, across: 0.375, under: 3, crop: 0.1, cropLarge: 0.15, guard: false, edge: 4 } },
];

/** The camera the 3D game starts in, lab or no lab (owner, 2026-11-28: "I want camera T"): T, camera B's lens rule at
 *  60 % of its distance with the ordinary outline 7° left of the crosshair. main.ts puts it on the rig whenever the
 *  three.js scene draws the game; `?cam3=law` gives the recorded law (CL, camera A) instead. The recorded camera rules,
 *  their specification tests, the framing source and the generator's clearances are NOT amended by this: that is the
 *  review's step 9, with its own approval (docs/tasks/camera-review.md) */
export const GAME_CAMERA: LabCamera = LAB_CAMERAS.find((c) => c.id === 't')!;

/** The tuning keys of a camera with an `inward` framing (camera G): each pair moves one of its values by `step` inside
 *  [`min`, `max`]; Backslash turns the crop guard on and off; Slash puts the camera's own values back. `under` steps
 *  through "not lowered" (null: the lens at camera B's height) and then the whole degrees from `min` to `max` under the
 *  crosshair */
export const LAB_TUNE = {
  across: { less: 'Comma', more: 'Period', step: 0.01, min: 0.15, max: 0.48 },
  under: { less: 'Semicolon', more: 'Quote', step: 1, min: 3, max: 14 },
  dist: { less: 'Minus', more: 'Equal', step: 0.05, min: 0.4, max: 1 },
  guard: 'Backslash', reset: 'Slash',
} as const;

/** The follow-through the U key turns on (owner, 2026-11-28: "a subtle camera catch-up on big jumps, hard landings, and
 *  strong shoves, with a quick settle and responsive aim"; off to start). With these a full jump's take-off or landing
 *  (10.5 m/s) trails the camera by 0.11 m at most and a hit's knockback (9 m/s, 7.9 when first drawn) by 0.10 m, and it
 *  is within 1 cm of the Pokémon again 0.4 s later; a drop under 0.6 m and a push under 4 m/s do nothing (tests/riglab.test.ts) */
export const LAB_FOLLOW: LabFollow = { gain: 0.9, settle: 0.15, jumpFrom: 6, shoveFrom: 4, capUp: 0.3, capSide: 0.12 };
export const LAB_FOLLOW_KEY = 'KeyU';

/** one press of a tuning key on a camera's inward values: the new values, or null when the key is not a tuning key */
export function tuneInward(v: LabInward, start: LabInward, code: string): LabInward | null {
  const T = LAB_TUNE, r = (x: number) => Math.round(x * 1000) / 1000, cl = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
  if (code === T.reset) return { ...start };
  if (code === T.guard) return { ...v, guard: !v.guard };
  if (code === T.across.less || code === T.across.more) return { ...v, across: cl(r(v.across + (code === T.across.more ? 1 : -1) * T.across.step), T.across.min, T.across.max) };
  if (code === T.dist.less || code === T.dist.more) return { ...v, dist: cl(r(v.dist + (code === T.dist.more ? 1 : -1) * T.dist.step), T.dist.min, T.dist.max) };
  // higher on screen (less): toward the crosshair, and past `min` not lowered at all; lower on screen (more): further under it
  if (code === T.under.less) return { ...v, under: v.under === null || v.under <= T.under.min ? null : cl(Math.round(v.under) - 1, T.under.min, T.under.max) };
  if (code === T.under.more) return { ...v, under: v.under === null ? T.under.min : cl(Math.round(v.under) + 1, T.under.min, T.under.max) };
  return null;
}

/** where an exercise starts: metres from the map's spawn, and the view's yaw there (the view looks along (sin, cos)) */
export interface LabStation { id: string; name: string; dx: number; dz: number; yaw: number; note: string }

/** the range's start points (src/world/arenas.ts buildRange; src/rules/targets.ts RANGE_TARGETS). The first two face
 *  the patrol target (Rattata walks a loop 10 to 16 m north of the spawn); a jump from flat ground reaches 1.84 m. The
 *  third is for aim near cover (owner, 2026-11-28: "shooting a close target near cover during the catch-up"): looking
 *  north with a rock 3.5 m ahead and 2.2 m to the right, so it stands at or right of the crosshair's line for every
 *  body and is not behind the sprite; the Rattata walks north past that rock, 2 m to the right; the strafing Gastly is
 *  behind to the left, and its hits are the shoves */
export const LAB_STATIONS: readonly LabStation[] = [
  { id: 'field', name: 'Field', dx: 0, dz: 0, yaw: Math.PI, note: 'track the walking Rattata, jump, land' },
  { id: 'terrace', name: 'Terrace edge', dx: -20, dz: -20, yaw: 1.2, note: 'track the Rattata, walk off the 2 m edge ahead' },
  { id: 'cover', name: 'Rock cover', dx: -8.2, dz: -10.5, yaw: Math.PI, note: 'the Rattata passes the rock ahead; jump, get hit, shoot it' },
];

/** the Pokémon on the number keys: the owner's first test (1, 2, 3), then the two short ones added for the revised
 *  framing (4, 5; owner, 2026-11-28: "include Charmander, Tynamo, Diglett, and Azurill in the test") */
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

export interface LabHooks {
  rig: LabRig;
  /** the run's engines, as the URL set them (shown, so play and the measured tracks can be matched) */
  physics: string; nav: string;
  /** a run is on, no menu is open and it is not paused */
  playing(): boolean;
  /** the run's species id, or null with no run */
  species(): string | null;
  /** the run's body for the readout: its size class (`large`: the largest one), height and eye height (m, the anatomy
   *  table) and camera B's follow distance for it (m, CL-Q8's), or null */
  body(): { cls: string; large: boolean; height: number; eye: number; dist: number } | null;
  /** the drawn view's width / height */
  aspect(): number;
  /** the Pokémon's sprite as drawn this frame: its top and bottom as shares of the frame's height from the top, and
   *  the dissolve it is drawn with (0: solid), or null */
  drawn(): { top: number; bottom: number; fade: number } | null;
  /** the body's motion for the follow-through: the knock velocity a hit gave it (m/s) and its vertical velocity
   *  (m/s), from the sim; null with no run */
  motion(): { kx: number; kz: number; vy: number } | null;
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
  /** the camera in use (LAB_CAMERAS) */
  camera: LabCamera = GAME_CAMERA;
  /** the tuned inward values per camera id (LAB_TUNE), kept while the page lives so a switch away and back keeps them */
  private tuned = new Map<string, LabInward>();

  /** `start`: the id of the camera to begin with (?camlab=b), the game's (GAME_CAMERA) when absent or unknown */
  constructor(private readonly h: LabHooks, start = '') {
    this.use(LAB_CAMERAS.find((c) => c.id === start) ?? GAME_CAMERA);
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
    const cam = LAB_CAMERAS.find((c) => c.key === e.code);
    if (cam) { this.use(cam); this.update(true); return; }
    // the follow-through: on or off, with any camera
    if (e.code === LAB_FOLLOW_KEY) { this.h.rig.follow = this.h.rig.follow ? null : LAB_FOLLOW; this.update(true); return; }
    // the tuning keys act on the camera in use, where it has an inward framing
    if (this.camera.inward) {
      const v = tuneInward(this.inward()!, this.camera.inward, e.code);
      if (v) { this.tuned.set(this.camera.id, v); this.use(this.camera); this.update(true); return; }
    }
    if (!this.h.playing()) return;
    const S = this.stations(), digit = /^Digit([1-9])$/.exec(e.code), sp = digit ? LAB_SPECIES[Number(digit[1]) - 1] : undefined;
    if (e.code === 'KeyN') this.h.restart(null, S[this.station % S.length]);
    else if (e.code === 'KeyH') { this.station = (this.station + 1) % S.length; this.h.restart(null, S[this.station]); }
    else if (sp) this.h.restart(sp, S[this.station % S.length]);
    else if (e.code === 'BracketLeft' || e.code === 'BracketRight') this.step(e.code === 'BracketRight' ? 1 : -1, S[this.station % S.length]);
    else return;
    this.update(true);
  }

  /** the inward values in use for the camera in use: the tuned ones, else its own; null for a camera without */
  inward(): LabInward | null { return this.camera.inward ? this.tuned.get(this.camera.id) ?? this.camera.inward : null; }

  /** put a camera's switches on the rig: in place, the Pokémon and the view stay where they are */
  use(cam: LabCamera) { this.camera = cam; applyCamera(this.h.rig, cam, this.inward()); }

  /** the next body up (`dir` 1) or down (−1) the size ladder from the run's; one the build cannot play is stepped over.
   *  From a Pokémon that is not on the ladder: its first rung (up) or its last (down) */
  private step(dir: 1 | -1, st: LabStation) {
    const at = LAB_LADDER.indexOf(this.h.species() ?? '');
    for (let i = at < 0 ? (dir > 0 ? 0 : LAB_LADDER.length - 1) : at + dir; i >= 0 && i < LAB_LADDER.length; i += dir)
      if (this.h.restart(LAB_LADDER[i], st)) return;
  }

  /** before a frame is drawn: what the follow-through reads of the body this frame */
  feed() { const m = this.h.motion(); if (m) this.h.rig.motion = m; }

  /** once a drawn frame: the readout, rewritten about six times a second */
  update(now = false) {
    // what the inward rule reads of the view and the body, every frame
    const r = this.h.rig, b = this.h.body();
    r.aspect = this.h.aspect(); r.large = !!b?.large;
    if (!now && this.n++ % 10) return;
    const S = this.stations(), st = S[this.station % S.length], sp = this.h.species();
    const rung = LAB_LADDER.indexOf(sp ?? '');
    const who = sp ? `${cap(sp)}${b ? ` · ${b.cls} · ${b.height.toFixed(2)} m tall, eye ${b.eye.toFixed(2)} m` : ''}${rung >= 0 ? ` · size ${rung + 1} of ${LAB_LADDER.length}` : ''}` : 'no run';
    const p = r.viewPitch * R2D, look = Math.abs(p) < 0.5 ? 'level' : `${Math.abs(p).toFixed(0)}° ${p > 0 ? 'down' : 'up'}`;
    const stack = this.h.physics === 'rapier' && this.h.nav === 'navmesh' ? '3D stack' : this.h.physics === 'tiles' && this.h.nav === 'flow' ? 'as first played' : 'mixed';
    // a closer camera: the share of B's distance this body is framed at (a wide body is held farther back, LabFraming.wide)
    const I = this.inward(), want = this.camera.close?.dist ?? I?.dist ?? 0, k = want && b ? r.backWant / b.dist : 0;
    const why = !I ? 'a wide body gets more room' : r.use.held === 'crop' ? 'backed off by the crop limit' : 'a wide body gets room at the left edge';
    const share = k ? ` (${(k * 100).toFixed(0)} % of B's${k > want + 0.02 ? ': ' + why : ''})` : '';
    const lines = [
      `CAMERA ${this.camera.name}`,
      `lens ${(r.eye[1] - r.py).toFixed(2)} m above the feet, ${r.boomUsed.toFixed(2)} m back${share} · looking ${look}`,
    ];
    if (I) {
      // where the Pokémon's centre is on screen now (it moves with the aim and a pull-in), and what the rule did
      const s = seen(r, r.px, r.py, r.pz), tanH = Math.tan(r.fov / 2) * r.aspect, at = 0.5 + Math.tan(s[0] * (Math.PI / 180)) / (2 * tanH);
      const height = I.under === null ? 'not lowered (set: it may cover the crosshair)' : !r.use.lowered ? 'not lowered (the crosshair is clear)'
        : `top ${r.use.under.toFixed(0)}° under the crosshair at level aim`;
      lines.push(`centre ${(at * 100).toFixed(0)} % across (set ${(I.across * 100).toFixed(1)} %) · ${height} · crop limit ${I.guard ? 'ON' : 'off'}`);
    }
    // the sprite as drawn now: how much of it is off the bottom of the screen (the owner's guide: 10 %, 15 % for the
    // largest), and whether the game is dissolving it (it is inside the crosshair's keep-out, or the lens is on it)
    const d = this.h.drawn();
    if (d && this.camera.id !== 'a') {
      const off = Math.max(0, d.bottom - 1) / Math.max(1e-6, d.bottom - d.top), guide = b?.large ? 15 : 10;
      lines.push(`on screen now: ${(off * 100).toFixed(0)} % of it off the bottom${off * 100 > guide + 0.5 ? ` (over the ${guide} % guide)` : ''}${d.fade > 0.01 ? ` · DISSOLVING ${(d.fade * 100).toFixed(0)} %` : ''}`);
    }
    lines.push(
      who,
      `start: ${st.name} · physics ${this.h.physics}, paths ${this.h.nav} (${stack})`,
      'cameras: Z A (recorded law) · B B · C B close · X B closest · T the game\'s · G under the crosshair',
    );
    if (I) lines.push('G only: , . left right · ; \' higher lower · - = closer farther · \\ crop limit · / reset');
    lines.push(`U follow-through: ${r.follow ? 'ON (the camera trails a big jump, a hard landing, a shove, then catches up)' : 'off (the camera is locked to the Pokémon)'}`);
    lines.push('N restart · H start · 1 Tynamo 2 Charmander 3 Hariyama 4 Diglett 5 Azurill · [ smaller ] larger');
    const text = lines.join('\n');
    if (text !== this.last) { this.el.textContent = text; this.last = text; }
  }
}
