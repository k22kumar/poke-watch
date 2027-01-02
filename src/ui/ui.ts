// DOM overlay UI in a handheld Pokémon style adapted to continuous combat.
// - Every interactive element is a real <button> (partner/mode choices are radio buttons), so
//   mouse, touch, Tab, arrow keys and a gamepad all work, with visible focus/selected/disabled.
// - Menus own the keyboard while open (Tab moves focus normally, arrows/D-pad move spatially,
//   Enter/Space/A confirm, Esc/Backspace/B go back); gameplay keys only apply during play.
// - The HUD keeps HP, EXP, level, moves, status and boss information at the screen edges.
import { capTags, compileCaps } from '../rules/capabilities';

import { BODY_KINDS, BODY_TEMPLATES } from '../rules/materials';
import { weightClass } from '../rules/species';
import { debugLine, debugTag } from '../sim/caplog';
import { CYL, PIECE, bodyFrom, loadBody } from '../sim/hitbody';
import { ELEMENT_DEFS, type Element } from '../rules/elements';
import { LOW_HEALTH_LIMITS } from '../rules/hud';
import { SPECIES, SPECIES_BY_ID, type SpeciesDef } from '../rules/species';
import { bodyOf, type SizeRules } from '../rules/sizing';
import { traversalOf, unrecruitableReason } from '../rules/profiles';
import { ACTIONS, DEFAULT_KEYS, DEFAULT_PAD, PAD_BUTTONS, RESERVED_KEYS, SLOTS, assignBinding, keyName, padName, resolveBindings, type KeyBindings, type PadBindings } from '../input/bindings';
import type { ControlReadiness } from '../sim/playability';
import { BIOMES, STAGES } from '../rules/stages';
import { MOVE_BY_KEY } from '../rules/moves';
import { MODES, TITLE_MODES } from '../mods';
import type { Mode } from '../mods/types';
import { compileMove, levelled } from '../sim/moves';
import { FEATURED, PROTOTYPE, heroKit, lineage } from '../rules/heroes';
import type { SimContext } from '../sim/types';
import { SK } from '../world/sight';
import { h, btn } from './dom';
import { TuningPanel } from './tuning';
import { RUN_ROWS, runValue, setRunValue } from './runrows';
import { HudSplit } from './hudsplit';
import { EffectClock, NO_SPLIT_FORCE, refusedPress, splitModel, type HudKeys, type SplitForce, type SplitModel } from './splitmodel';
import { tagLineOf } from '../rules/tags';
import { drawText, textWidth } from './font';
import { registry } from '../assets/registry';
import { signalSection, type SignalSettings } from './signalsettings';
import { TYPE_OF, typeBadge, itemIcon, ICON_LICENSE } from './pixicons';
import { WEIGHT_NAMES } from '../rules/species';
import { AA_CHOICES, AA_LABEL, DYN_TARGETS, RENDER_SCALES, type AaChoice } from '../rules/picture';

function outlineText(g: CanvasRenderingContext2D, t: string, x: number, y: number, color: string) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) drawText(g, t, x + dx, y + dy, '#1b1630');
  drawText(g, t, x, y, color);
}

interface UISettings extends SignalSettings { volume: number; music: number; master: number; cries: number; muted: boolean; quality: number; numbers: boolean; camera: string; shake: number; combat: 'aimed' | 'assist' | 'auto'; sens: number; invertY: boolean; fov: number; keys: KeyBindings; pad: PadBindings; graphics: 'auto' | 'compat'; renderScale: number; aa: AaChoice; dynRes: number; showFps: boolean }
interface UIHooks {
  start(mode: Mode, species: string, seed: number): void;
  /** `via`: 'click' from the Resume button (a user gesture, so the mouse can be captured in it), 'key' from Esc / Backspace
   *  in the pause menu (no user activation: browsers refuse a pointer lock from an Esc keydown) */
  resume(via: 'click' | 'key'): void;
  restart(): void;
  quit(): void;
  portrait(id: string): HTMLCanvasElement | undefined;
  /** fetch a portrait not known yet (the dev roster's rows, as they scroll into view: assets/loader.ts) */
  fetchPortrait?(id: string): Promise<HTMLCanvasElement | undefined>;
  /** the hero pick's current choice: its match's art may be fetched ahead of Start (assets/loader.ts) */
  prefetch?(mode: Mode, species: string): void;
  sound(kind: 'ui' | 'pick' | 'move' | 'back' | 'denied'): void;
  settings: UISettings;
  cry(id: string): void;
  applySettings(): void;
  resetSettings(): void;
  preview(kind: 'cry' | 'sfx' | 'music'): void;
  tuningCursor(open: boolean): void;
  camLab: boolean;
  /** the live camera values on screen (ui/camvalues.ts): the tuning panel's button reads and flips them */
  camValues: { on(): boolean; toggle(): void };
  /** the testing panel's "Lab" tab (src/ui/movelab.ts), under `npm run dev` only */
  lab?: () => HTMLElement;
  tuning(): { ctx: SimContext | null; god(on: boolean): void; killAll(): void };
  /** developer roster (docs/PLAYABILITY.md): `dev` (?dev=1) adds the All Pokémon view to the partner screen */
  dev: boolean;
  /** every species graded for player control, in registry order (sim/playability.ts plus the host's art check) */
  roster(): ControlReadiness[];
  /** the size rules of the run on screen (ctx.rules.size), the defaults before one: the developer roster's class labels */
  sizeRules(): SizeRules;
  /** restart the current run (same mode and seed) as another species; false when there is no run or it is not selectable */
  become(id: string): boolean;
  /** the 3D view draws the game (the shipped page since X1a): Settings shows the Signals section (task I2c) and the
   *  graphics choice (X1a, D50) */
  signals3d?: boolean;
}

/** Settings → Display → Graphics (task X1a; owner, 2026-12-07, D50: "Add Automatic (default) and Compatibility mode
 *  (WebGL 2) under Settings → Display. Remember the choice and apply it on page reload"). The page reads it once, at load
 *  (ui/settings.ts graphicsBackend; ?backend= overrides it), so the row says when it applies */
function graphicsRow(
  S: { graphics: 'auto' | 'compat' },
  h: (tag: string, attrs?: Record<string, unknown>, ...kids: (Node | string | null | false | undefined)[]) => HTMLElement,
  seg: (label: string, opts: [string, string | number][], get: () => string | number, set: (v: any) => void) => HTMLElement[],
): HTMLElement[] {
  const [label, group] = seg('Graphics', [['Automatic', 'auto'], ['Compatibility mode (WebGL 2)', 'compat']], () => S.graphics, (v) => { S.graphics = v; });
  return [label, group, h('small', {}, 'Applies when the page reloads')];
}

/** Settings → Display (task TW2; owner, 2026-12-17, D54 item 3: "Make these settings accessible so I can experiment
 *  with the balance during gameplay testing"): the render scale, the anti-aliasing and dynamic resolution, applied live */
function displayRows(
  S: { renderScale: number; aa: AaChoice; dynRes: number },
  h: (tag: string, attrs?: Record<string, unknown>, ...kids: (Node | string | null | false | undefined)[]) => HTMLElement,
  seg: (label: string, opts: [string, string | number][], get: () => string | number, set: (v: any) => void) => HTMLElement[],
): HTMLElement[] {
  return [
    ...seg('Render scale', RENDER_SCALES.map((k) => [`${Math.round(k * 100)}%`, k] as [string, number]), () => S.renderScale, (v) => { S.renderScale = v; }),
    ...seg('Anti-aliasing', AA_CHOICES.map((k) => [AA_LABEL[k], k] as [string, string]), () => S.aa, (v) => { S.aa = v; }),
    ...seg('Dynamic resolution', DYN_TARGETS.map((k) => [k ? `Hold ${k} fps` : 'Off', k] as [string, number]), () => S.dynRes, (v) => { S.dynRes = v; }),
    h('small', {}, 'Lower scale for speed; dynamic resolution lowers it only while frames run slow'),
  ];
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const typeName = (e: Element) => { const t = TYPE_OF[e]; return t[0].toUpperCase() + t.slice(1); };
/** the species' role in the roster (content/roster.json), for the developer roster */
const roleOf = (sp: SpeciesDef) => (sp.playable ? 'Starter' : sp.boss ? 'Boss' : sp.behaviour ? 'Wild' : 'Evolution');

function copyCanvas(src: HTMLCanvasElement | undefined, cls = ''): HTMLCanvasElement {
  const c = document.createElement('canvas');
  if (cls) c.className = cls;
  if (!src) return c;
  c.width = src.width; c.height = src.height;
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}

/** screens that take the keyboard, topmost first */
const MENU_ORDER = ['screen-bindings', 'screen-settings', 'screen-help', 'screen-credits', 'screen-pause', 'screen-end', 'screen-select', 'screen-title'];


export class UI {
  root: HTMLElement;
  private tuner!: TuningPanel;
  private screens: Record<string, HTMLElement> = {};
  private backs: Record<string, () => void> = {};
  private hud!: Record<string, HTMLElement>;
  /** the fight's HUD (docs/COMBAT_HUD.md): health and status effects, the actions and stamina */
  private split = { hud: new HudSplit(), clock: new EffectClock(), shown: null as SplitModel | null };
  /** display-only overrides of what it shows (the HUD lab): never written to the sim */
  splitForce: SplitForce = NO_SPLIT_FORCE;
  private hudKeys: HudKeys | null = null; private hudKeysOf = -1;
  private introT = 0;
  private mode: Mode = TITLE_MODES[0];
  private species = 'charmander';
  private bannerT = 0;
  private hpLagTimer = 0;
  private lastSpecies = '';
  private padPrev: boolean[] = [];
  private padRepeat = 0;
  /** Settings → Controls → Bindings: the slot waiting for a key or a pad button (null when none), and the screen to go
   *  back to */
  private capture: { action: string; dev: 'key' | 'pad'; slot: number } | null = null;
  private bindingsBack = 'screen-settings';
  fx2d: CanvasRenderingContext2D;

  constructor(private hooks: UIHooks) {
    this.root = document.getElementById('ui')!;
    const fx = document.getElementById('fx2d') as HTMLCanvasElement;
    this.fx2d = fx.getContext('2d')!;
    this.build();
    window.addEventListener('keydown', (e) => this.handleKey(e), true);
  }

  private add(name: string, el: HTMLElement) {
    el.id = name;
    el.classList.add('hidden');
    this.screens[name] = el;
    this.root.append(el);
    return el;
  }
  show(name: string, on = true) { this.screens[name]?.classList.toggle('hidden', !on); }
  hideAll() {
    for (const s of Object.values(this.screens)) s.classList.add('hidden');
    this.clearTransient();
  }
  /** things that live on #ui outside `screens` (the banner, the region plaque) and the effects canvas:
   *  every screen change (new run, title, select) must clear them, or they linger over the next screen */
  clearTransient() {
    this.bannerT = 0;
    document.getElementById('banner')?.classList.remove('show');
    clearTimeout(this.plaqueT);
    document.getElementById('plaque')?.classList.remove('show');
    this.clearFx();
  }
  /** wipe the 2D effects layer (damage numbers, objective pointer, debug overlay); it is only redrawn while a run is live */
  clearFx() { const cv = this.fx2d.canvas; this.fx2d.clearRect(0, 0, cv.width, cv.height); }
  private visible(name: string) { const s = this.screens[name]; return !!s && !s.classList.contains('hidden'); }

  // ------------------------------------------------------------ menu navigation
  /** the menu screen that currently owns the keyboard (null during play) */
  activeMenu(): string | null { return MENU_ORDER.find((n) => this.visible(n)) ?? null; }
  menuOpen() { return this.activeMenu() !== null; }
  /** the testing panel is open (over a pause too): it changes the picture at any time */
  tuningOpen() { return this.visible('tuning'); }

  private focusables(root: HTMLElement): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>('button, input, select, [tabindex="0"]')].filter((el) => !(el as HTMLButtonElement).disabled && el.offsetParent !== null && !el.closest('.hidden'));
  }
  /** focus the screen's default control (selected choice or primary button) */
  private focusDefault(name: string) {
    const run = () => {
      const root = this.screens[name];
      if (!root || root.classList.contains('hidden')) return;
      const el = root.querySelector<HTMLElement>('[aria-checked="true"]') ?? root.querySelector<HTMLElement>('.primary:not([disabled])') ?? this.focusables(root)[0];
      el?.focus({ preventScroll: false });
    };
    run();
    requestAnimationFrame(run);
  }
  /** move focus to the nearest control in a direction (spatial navigation) */
  private moveFocus(dx: number, dy: number) {
    const name = this.activeMenu();
    if (!name) return;
    const root = this.screens[name];
    const items = this.focusables(root);
    if (!items.length) return;
    let cur = document.activeElement as HTMLElement | null;
    if (!cur || !root.contains(cur)) {
      // nothing focused yet (the screen just opened): start from its default control
      cur = root.querySelector<HTMLElement>('[aria-checked="true"]') ?? root.querySelector<HTMLElement>('.primary:not([disabled])') ?? items[0];
      cur.focus();
    }
    const a = cur.getBoundingClientRect();
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best: HTMLElement | null = null, bs = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const b = el.getBoundingClientRect();
      const bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const along = (bx - ax) * dx + (by - ay) * dy;
      if (along <= 4) continue;
      const across = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
      const score = along + across * 2.2;
      if (score < bs) { bs = score; best = el; }
    }
    if (best) { best.focus(); this.hooks.sound('move'); if (best.getAttribute('role') === 'radio' && best.dataset.follow) best.click(); }
    else this.hooks.sound('denied');
  }
  private back(name: string) { const fn = this.backs[name]; if (fn) { this.hooks.sound('back'); fn(); } }

  private handleKey(e: KeyboardEvent) {
    const name = this.activeMenu();
    const t = e.target as HTMLElement;
    // the bindings screen waits for a key: it takes this one (gameplay and menu navigation never see it). Esc cancels,
    // Delete / Backspace clear the slot, Tab keeps moving focus
    if (this.capture && name === 'screen-bindings' && e.code !== 'Tab') {
      e.preventDefault(); e.stopPropagation();
      if (e.repeat) return;
      if (e.code === 'Escape') { this.capture = null; this.openBindings(this.bindingsBack); return; }
      if (this.capture.dev === 'pad' && e.code !== 'Delete' && e.code !== 'Backspace') return;
      this.bindTo(e.code === 'Delete' || e.code === 'Backspace' ? null : e.code);
      return;
    }
    const tuning = this.visible('tuning');
    if (tuning) {
      const keys = resolveBindings(DEFAULT_KEYS, this.hooks.settings.keys);
      const typing = t?.matches?.('input[type=number],input[type=search],input[type=text],textarea');
      const close = keys.tuning.includes(e.code) && (!typing || e.code === 'Backquote');
      const escape = e.code === 'Escape' && !t?.matches?.('input[type=search]:not(:placeholder-shown)');
      if (close || escape) {
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat) this.toggleTuning();
        return;
      }
      return;
    }
    if (!name) return;
    const typing = t?.tagName === 'INPUT' && (t as HTMLInputElement).type === 'text';
    const k = e.key;
    if (typing && !['Escape', 'Enter', 'Tab'].includes(k)) return;
    const dir: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (dir[k] && !(t?.tagName === 'INPUT' && (t as HTMLInputElement).type === 'range' && (k === 'ArrowLeft' || k === 'ArrowRight'))) { e.preventDefault(); e.stopPropagation(); this.moveFocus(...dir[k]); return; }
    if (k === 'Escape' || (k === 'Backspace' && !typing)) { e.preventDefault(); e.stopPropagation(); this.back(name); return; }
    if (k === 'Tab') { e.stopPropagation(); return; } // native focus order, never swallowed by gameplay
    if ((k === 'Enter' || k === ' ') && t?.tagName === 'BUTTON') e.stopPropagation(); // native activation
  }

  /** gamepad menu navigation (call every frame while a menu is open) */
  padTick(dt: number) {
    const name = this.activeMenu();
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = pads && pads[0];
    if (!p || !name) { this.padPrev = []; return; }
    const b = (i: number) => !!p.buttons[i]?.pressed;
    const edge = (i: number) => b(i) && !this.padPrev[i];
    // the bindings screen waits for a pad button: the first new press takes the slot (no navigation meanwhile)
    if (this.capture?.dev === 'pad' && name === 'screen-bindings') {
      let got = -1;
      for (let i = 0; i < PAD_BUTTONS && got < 0; i++) if (edge(i)) got = i;
      this.padPrev = p.buttons.map((x) => x.pressed);
      if (got >= 0) this.bindTo(got);
      return;
    }
    const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0;
    const dx = (b(15) ? 1 : 0) - (b(14) ? 1 : 0) || (Math.abs(ax) > 0.55 ? Math.sign(ax) : 0);
    const dy = (b(13) ? 1 : 0) - (b(12) ? 1 : 0) || (Math.abs(ay) > 0.55 ? Math.sign(ay) : 0);
    this.padRepeat -= dt;
    if ((dx || dy) && this.padRepeat <= 0) { this.moveFocus(dx, dx ? 0 : dy); this.padRepeat = this.padPrev.length && (this.padPrev[20] ?? false) ? 0.12 : 0.28; }
    if (!dx && !dy) this.padRepeat = 0;
    if (edge(0)) (document.activeElement as HTMLElement | null)?.click();
    if (edge(1)) this.back(name);
    this.padPrev = p.buttons.map((x) => x.pressed);
    this.padPrev[20] = !!(dx || dy);
  }

  // ------------------------------------------------------------ build
  private build() {
    this.add('screen-loading', h('div', { class: 'screen' }, h('div', { class: 'logo' }, 'POKE-', h('span', {}, 'WATCH')), h('div', { class: 'loadtxt' }, 'Loading Pokémon…'), h('div', { class: 'loadbar' }, h('div', { id: 'loadfill' }))));
    this.add('screen-title', h('div', { class: 'screen' }));
    this.add('screen-select', h('div', { class: 'screen' }));
    const hud = h('div', {});
    this.hud = {
      portrait: h('div', { class: 'hud-portrait' }), name: h('span', { class: 'nm' }), types: h('span', { class: 'types' }),
      hpFill: h('div', { class: 'fill' }), hpLag: h('div', { class: 'lag' }), hpText: h('div', { class: 'hptext' }),
      vignette: h('div', { class: 'vignette' }),
      squad: h('div', { class: 'squad hidden', role: 'group', 'aria-label': 'Squad' }), tagcd: h('div', { class: 'tagcd' }),
      obj: h('div', { class: 'box objbox hidden', role: 'status', 'aria-live': 'polite' }), objTitle: h('div', { class: 'ot' }), objBar: h('div', { class: 'ob' }), objTime: h('small', {}),
    };
    const H = this.hud;
    H.obj.append(h('div', { class: 'orow' }, H.objTitle, H.objTime), h('div', { class: 'obar' }, H.objBar));
    hud.append(
      H.vignette,
      // the split HUD: over the red of a hit, under every message
      this.split.hud.root,
      // the corner card shows for a few seconds at the start of a run (intro)
      h('div', { class: 'box infobox' }, H.portrait, h('div', { class: 'col' },
        h('div', { class: 'hud-name' }, H.name),
        H.types,
        h('div', { class: 'hp-line' },
          h('div', { class: 'hprow' }, h('span', { class: 'hptag' }, 'HP'), h('div', { class: 'hpbar' }, h('div', { class: 'track' }, H.hpLag, H.hpFill))),
          H.hpText))),
      H.squad,
      H.obj,
    );
    this.add('hud', hud);
    const touchControls = h('div', { id: 'touch-controls', class: 'touch-controls' },
      h('button', { type: 'button', class: 'touch-btn basic', 'data-touch-action': 'basic', 'aria-label': 'Attack' }, 'Atk'),
      h('button', { type: 'button', class: 'touch-btn moveA', 'data-touch-action': 'moveA', 'aria-label': 'Move A' }, 'A'),
      h('button', { type: 'button', class: 'touch-btn moveB', 'data-touch-action': 'moveB', 'aria-label': 'Move B' }, 'B'),
      h('button', { type: 'button', class: 'touch-btn sig', 'data-touch-action': 'sig', 'aria-label': 'Signature / Tag' }, 'Sig'),
      h('button', { type: 'button', class: 'touch-btn guard', 'data-touch-action': 'guard', 'aria-label': 'Guard' }, 'Guard'),
      h('button', { type: 'button', class: 'touch-btn jump', 'data-touch-action': 'jump', 'aria-label': 'Jump' }, 'Jump'),
      h('button', { type: 'button', class: 'touch-btn dash', 'data-touch-action': 'dash', 'aria-label': 'Dash' }, 'Dash'),
      // R6c: Descend (the `descend` action, beside Jump). Hidden: no partner can fly before R6d, which shows it for a
      // body that holds a volume capability
      h('button', { type: 'button', class: 'touch-btn descend hidden', 'data-touch-action': 'descend', 'aria-label': 'Descend' }, 'Down'),
    );
    this.root.append(touchControls);
    this.root.append(h('div', { id: 'banner', role: 'status', 'aria-live': 'polite' }), h('div', { id: 'plaque' }),
      // the frame-rate counter (task FPS): top-right, under the map name plaque; hidden until main.ts gives it a number
      h('div', { id: 'fps', class: 'hidden', 'aria-hidden': 'true' }));
    // a match waits for its art (docs/ROADMAP.md "Item 3: A1 plan"): the sim does not step until it has arrived
    this.root.append(h('div', { id: 'match-loading', class: 'box hidden', role: 'status', 'aria-live': 'polite' }, 'Loading Pokémon…'));
    this.add('overlay-evolve', h('div', { class: 'screen' }, h('div', { class: 'rays' }), h('div', { class: 'box txt', id: 'evotxt' })));
    for (const n of ['screen-pause', 'screen-end', 'screen-settings', 'screen-bindings', 'screen-help', 'screen-credits']) this.add(n, h('div', { class: 'screen dim' }));
    const tuning = this.add('tuning', h('div', { class: 'box' }));
    this.tuner = new TuningPanel(tuning, () => this.toggleTuning(), () => {
      const sp = this.hooks.tuning().ctx?.player.species;
      return sp ? { id: sp.id, name: sp.name } : undefined;
    }, this.hooks.camValues, this.hooks.lab);
  }

  /** the match's art is loading (main.ts startRun): a short line over the frozen first frame */
  matchLoading(on: boolean) { document.getElementById('match-loading')?.classList.toggle('hidden', !on); }

  loading(f: number) {
    this.show('screen-loading', f < 1);
    const el = document.getElementById('loadfill');
    if (el) el.style.width = `${Math.round(f * 100)}%`;
  }

  // ------------------------------------------------------------ title
  title() {
    this.hideAll();
    const scr = this.screens['screen-title'];
    scr.innerHTML = '';
    const modes = h('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Game mode' });
    const choose = (m: Mode, el: HTMLElement) => {
      this.mode = m; this.hooks.sound('ui');
      for (const c of modes.children) c.setAttribute('aria-checked', 'false');
      el.setAttribute('aria-checked', 'true');
    };
    for (const m of TITLE_MODES) {
      const el: HTMLElement = h('button', { type: 'button', class: 'box choice mode', role: 'radio', 'aria-checked': String(m === this.mode), 'data-follow': '1', onclick: () => choose(m, el) }, h('b', {}, m.name), h('span', {}, m.description));
      modes.append(el);
    }
    scr.append(
      h('div', { class: 'logo' }, 'POKE-', h('span', {}, 'WATCH')),
      h('div', { class: 'tagline' }, 'A Pokémon hero shooter fan game'),
      modes,
      h('div', { class: 'title-actions' },
        btn('Play', () => { this.hooks.sound('pick'); this.openSelect(); }, 'btn primary'),
        btn('Settings', () => this.openSettings('screen-title')),
        btn('How to play', () => this.openHelp('screen-title')),
        btn('Credits', () => this.openCredits('screen-title'))),
      h('div', { class: 'footnote' }, 'Independent, non-commercial fan game. Not affiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company. Pokémon © Nintendo / Creatures / GAME FREAK / The Pokémon Company.'),
    );
    this.backs['screen-title'] = () => {};
    this.show('screen-title');
    this.focusDefault('screen-title');
  }

  // ------------------------------------------------------------ partner select
  openSelect() {
    this.hideAll();
    const scr = this.screens['screen-select'];
    scr.innerHTML = '';
    const roster = h('div', { class: 'roster', role: 'radiogroup', 'aria-label': 'Hero Pokémon' });
    const seedIn = h('input', { type: 'text', inputmode: 'numeric', value: String(Math.floor(Math.random() * 1e6)), 'aria-label': 'Seed' }) as HTMLInputElement;
    // the hero pick (docs/hero-shooter-pivot.md Q13, Q35, Q46): the prototype list, the featured test lines first
    const offers = PROTOTYPE.filter((id) => SPECIES_BY_ID[id]);
    // ?dev=1: the All Pokémon view lists every species graded for player control (docs/PLAYABILITY.md), filled from the
    // registry, so a newly generated Pokémon appears here without any UI change
    let view: 'heroes' | 'all' = this.hooks.dev ? 'all' : 'heroes';
    let filter = '';
    const selectable = () => this.hooks.roster().filter((r) => r.tier !== 'unavailable').map((r) => r.id);
    const fitView = () => {
      const ok = view === 'all' ? selectable() : offers;
      if (!ok.includes(this.species)) this.species = ok[0] ?? offers[0];
    };
    fitView();
    this.hooks.prefetch?.(this.mode, this.species);
    const choose = (id: string, card: HTMLElement) => {
      this.species = id; this.hooks.sound('ui'); this.hooks.cry(id); this.hooks.prefetch?.(this.mode, id);
      for (const c of roster.querySelectorAll('.mon')) { c.setAttribute('aria-checked', 'false'); (c as any)._armed = false; }
      card.setAttribute('aria-checked', 'true'); (card as any)._armed = true;
    };
    const go = () => { this.hooks.sound('pick'); this.hooks.start(this.mode, this.species, Number(seedIn.value) || 1); };
    const TIER_TITLE = { ready: 'Ready', partial: 'Partial (plays, with known issues)', unavailable: 'Not playable yet' } as const;
    const rebuildAll = () => {
      roster.className = 'roster dev';
      roster.innerHTML = '';
      const q = filter.trim().toLowerCase();
      const all = this.hooks.roster(), size = this.hooks.sizeRules();
      for (const tier of ['ready', 'partial', 'unavailable'] as const) {
        const rows = all.filter((r) => r.tier === tier).filter((r) => {
          if (!q) return true;
          const sp = SPECIES_BY_ID[r.id];
          return [sp.id, sp.name, ...(sp.types ?? []), ...sp.elements.map(typeName), roleOf(sp), bodyOf(sp, size).className].some((s) => s.toLowerCase().includes(q));
        });
        if (!rows.length) continue;
        roster.append(h('h3', { class: 'dev-group' }, `${TIER_TITLE[tier]} · ${rows.length}`));
        for (const r of rows) roster.append(devCard(r, size));
      }
      if (!roster.querySelector('.mon')) roster.append(h('div', { class: 'dev-group' }, 'No Pokémon match the filter'));
    };
    // "All Pokémon" (owner, 2026-11-22): a row's portrait is fetched when the row scrolls into view
    const lazy = typeof IntersectionObserver === 'function' && this.hooks.fetchPortrait ? new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        const pic = en.target as HTMLElement;
        lazy!.unobserve(pic);
        void this.hooks.fetchPortrait!(pic.dataset.id!).then((c) => { if (c) pic.replaceChildren(copyCanvas(c)); });
      }
    }, { root: null, rootMargin: '200px' }) : null;
    const picOf = (id: string) => {
      const have = this.hooks.portrait(id);
      const pic = h('div', { class: 'pic' }, copyCanvas(have));
      if (!have && lazy) { pic.dataset.id = id; lazy.observe(pic); }
      return pic;
    };
    const devCard = (r: ControlReadiness, size: SizeRules) => {
      const sp = SPECIES_BY_ID[r.id];
      const off = r.tier === 'unavailable';
      const opening = r.opening ? MOVE_BY_KEY[r.opening]?.name ?? r.opening : 'nothing';
      const meta = [roleOf(sp), bodyOf(sp, size).className, traversalOf(sp).air ? 'flies' : '', `opens with ${opening}`].filter(Boolean).join(' · ');
      // listed and playable here, but the squad never recruits it in a run (SPECIES_OVERRIDES recruitable: false)
      const wildOnly = unrecruitableReason(sp.id);
      const why = [...r.reasons, ...(wildOnly ? [`Wild only: ${wildOnly}`] : [])];
      const card: HTMLElement = h('button', {
        type: 'button', class: `box choice mon dev tier-${r.tier}`, role: 'radio', 'aria-checked': String(!off && sp.id === this.species), 'aria-disabled': String(off),
        'aria-label': `${sp.name}, ${r.tier}${why.length ? ': ' + why.join('; ') : ''}`, title: why.join('\n') || 'Ready to play',
        onclick: () => {
          if (off) { this.hooks.sound('denied'); return; }
          if (this.species === sp.id && card.getAttribute('aria-checked') === 'true' && document.activeElement === card && (card as any)._armed) { go(); return; }
          choose(sp.id, card);
        },
      },
        picOf(sp.id),
        h('div', { class: 'info' },
          h('div', { class: 'mon-head' }, h('b', {}, sp.name), sp.dex ? h('span', { class: 'dex' }, `No.${String(sp.dex).padStart(3, '0')}`) : null),
          h('div', { class: 'types' }, ...sp.elements.map((e) => typeBadge(e))),
          h('div', { class: 'dev-meta' }, meta),
          why.length ? h('div', { class: 'dev-why' }, why.join(' · ')) : null),
      );
      return card;
    };
    const rebuildRoster = () => {
      if (view === 'all') { rebuildAll(); return; }
      roster.className = 'roster heroes';
      roster.innerHTML = '';
      const featured = new Set(FEATURED);
      let group = '';
      for (const id of offers) {
        const sp = SPECIES_BY_ID[id];
        const g = featured.has(id) ? 'Featured' : 'Prototype heroes';
        if (g !== group) { group = g; roster.append(h('h3', { class: 'dev-group' }, g)); }
        const kit = heroKit(sp, { fillE: this.mode.rules?.hero?.fillE });
        const nm = (k?: string) => (k ? MOVE_BY_KEY[k]?.name ?? k : '—');
        const line = lineFrom(sp);
        const card: HTMLElement = h('button', {
          type: 'button', class: `box choice mon hero${featured.has(id) ? ' featured' : ''}`, role: 'radio', 'aria-checked': String(sp.id === this.species), 'aria-label': `${sp.name}, ${sp.elements.map(typeName).join(' and ')} type`,
          onclick: () => {
            if (this.species === sp.id && card.getAttribute('aria-checked') === 'true' && document.activeElement === card && (card as any)._armed) { go(); return; }
            choose(sp.id, card);
          },
        },
          h('div', { class: 'pic' }, copyCanvas(this.hooks.portrait(sp.id))),
          h('div', { class: 'info' },
            h('div', { class: 'mon-head' }, h('b', {}, sp.name), sp.dex ? h('span', { class: 'dex' }, `No.${String(sp.dex).padStart(3, '0')}`) : null),
            h('div', { class: 'types' }, ...sp.elements.map((e) => typeBadge(e))),
            h('div', { class: 'kit' }, `${nm(kit.primary)} · ${nm(kit.q)}${kit.e ? ' · ' + nm(kit.e) : ''}`),
            line.length > 1 ? h('div', { class: 'line' }, line.map((s) => s.name).join(' → ')) : null),
        );
        roster.append(card);
      }
    };
    rebuildRoster();
    const subText = () => view === 'all'
      ? `Mode: ${this.mode.name} · developer roster: every Pokémon in the game, graded for player control (docs/PLAYABILITY.md)`
      : `Mode: ${this.mode.name} · pick a hero: primary · Ability 1${this.mode.rules?.hero?.fillE ? ' · Ability 2' : ''}`;
    const sub = h('div', { class: 'sub' }, subText());
    let devTools: HTMLElement | null = null;
    if (this.hooks.dev) {
      const toggle = btn('', () => { view = view === 'all' ? 'heroes' : 'all'; this.hooks.sound('ui'); sync(); }, 'btn small') as HTMLButtonElement;
      const search = h('input', { type: 'search', placeholder: 'Filter: name, type, role, size', 'aria-label': 'Filter Pokémon' }) as HTMLInputElement;
      search.oninput = () => { filter = search.value; rebuildRoster(); };
      const counts = this.hooks.roster().reduce((n, r) => { n[r.tier]++; return n; }, { ready: 0, partial: 0, unavailable: 0 });
      devTools = h('div', { class: 'dev-tools' }, toggle, search, h('span', { class: 'dev-count' }, `${counts.ready} ready · ${counts.partial} partial · ${counts.unavailable} not playable`));
      const sync = () => {
        fitView();
        toggle.textContent = view === 'all' ? 'Show heroes' : 'All Pokémon (dev)';
        search.style.display = view === 'all' ? '' : 'none';
        sub.textContent = subText();
        rebuildRoster();
      };
      sync();
    }
    scr.append(
      h('h2', { class: 'box heading' }, 'Choose your hero'),
      sub,
      ...(devTools ? [devTools] : []),
      roster,
      h('div', { class: 'select-actions' },
        btn('Back', () => this.title()),
        h('label', { class: 'seed' }, 'Seed ', seedIn),
        btn('Start', go, 'btn primary')),
    );
    this.backs['screen-select'] = () => this.title();
    this.show('screen-select');
    this.focusDefault('screen-select');
  }

  // ------------------------------------------------------------ HUD
  /** the corner card shows who you are for a moment, then gives the corner back */
  private intro() {
    const hud = this.screens.hud;
    hud.classList.add('intro');
    clearTimeout(this.introT);
    this.introT = setTimeout(() => hud.classList.remove('intro'), 4000) as unknown as number;
  }

  startHud(ctx: SimContext) {
    this.hideAll();
    this.show('hud');
    this.intro();
    this.lastSpecies = '';
    this.stageBanner(ctx);
  }

  stageBanner(ctx: SimContext) {
    const b = BIOMES[STAGES[ctx.stage % STAGES.length].biome];
    const el = document.getElementById('plaque')!;
    el.className = 'plaque-' + b.id;
    el.innerHTML = '';
    // the run's mode
    const mode = MODES.find((m) => m.id === ctx.rules.mode.id)?.name ?? '';
    el.append(h('span', { class: 'pname' }, b.name), h('small', {}, mode));
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(this.plaqueT);
    this.plaqueT = setTimeout(() => el.classList.remove('show'), 3400) as unknown as number;
  }
  private plaqueT = 0;

  /** the frame-rate counter (task FPS): `text` shows it with that text, null hides it. main.ts calls it every frame; the
   *  page is touched only when the text or the visibility changes (about twice a second while it shows) */
  fpsCounter(text: string | null) {
    const on = text !== null;
    if (on === this.fpsOn && (!on || text === this.fpsShown)) return;
    const el = this.fpsEl ??= document.getElementById('fps');
    if (!el) return;
    if (on !== this.fpsOn) { el.classList.toggle('hidden', !on); this.fpsOn = on; }
    if (on && text !== this.fpsShown) { el.textContent = text; this.fpsShown = text; }
  }
  private fpsEl: HTMLElement | null = null;
  private fpsOn = false;
  private fpsShown = '';

  banner(text: string, sub = '', dur = 2) {
    const el = document.getElementById('banner')!;
    el.innerHTML = '';
    el.append(text, sub ? h('small', {}, sub) : '');
    el.classList.add('show');
    this.bannerT = dur;
  }

  /** the banner's time runs on every screen, a pause too (main.ts frame) */
  bannerTick(dt: number) {
    if (this.bannerT <= 0) return;
    this.bannerT -= dt;
    if (this.bannerT <= 0) document.getElementById('banner')!.classList.remove('show');
  }

  hurt() {
    this.hud.vignette.classList.add('hurt');
    setTimeout(() => this.hud.vignette.classList.remove('hurt'), 180);
  }

  /** the station message (task G1b; owner's answer 2): a waiting station's name and why it is not active, while the
   *  player stands near it; null hides it. Text, so availability never rests on colour alone */
  stationCue(c: { name: string; label: string; reason: string } | null) {
    let el = document.getElementById('stationcue');
    if (!c) { if (el?.classList.contains('show')) el.classList.remove('show'); return; }
    if (!el) { el = h('div', { id: 'stationcue', role: 'status', 'aria-live': 'polite' }); this.root.append(el); }
    if (el.dataset.name !== c.name) {
      el.dataset.name = c.name;
      el.replaceChildren(h('b', {}, `${c.label} · not active yet`), h('small', {}, c.reason));
    }
    el.classList.add('show');
  }

  update(ctx: SimContext, dt: number, _fps: number) {
    const H = this.hud;
    const P = ctx.player;
    this.bannerTick(dt);
    if (this.lastSpecies !== P.species.id) {
      this.lastSpecies = P.species.id;
      H.portrait.innerHTML = '';
      H.portrait.append(copyCanvas(this.hooks.portrait(P.species.id)));
      H.name.textContent = P.species.name;
      this.intro();
      H.types.innerHTML = '';
      for (const e of P.species.elements) H.types.append(typeBadge(e));
    }
    const hpf = Math.max(0, P.hp / P.maxHp) * 100;
    H.hpFill.style.width = hpf + '%';
    H.hpFill.className = 'fill ' + (hpf <= LOW_HEALTH_LIMITS.cardRed * 100 ? 'lo' : hpf <= LOW_HEALTH_LIMITS.cardYellow * 100 ? 'mid' : 'hi');
    this.hpLagTimer += dt;
    if (this.hpLagTimer > 0.1) { this.hpLagTimer = 0; H.hpLag.style.width = hpf + '%'; }
    H.hpText.textContent = `${Math.ceil(P.hp)}/${Math.round(P.maxHp)}`;

    // the squad: one card per Pokémon (field one marked), with HP, grey health and what Tag will do
    this.updateSquad(ctx);

    // the split HUD draws from its own model of the same sim state (ui/splitmodel.ts); the key labels are resolved once per
    // change of the bindings, not per frame
    if (!this.hudKeys || this.hudKeysOf !== this.bindKey) {
      const K = this.keyLabels();
      this.hudKeys = { basic: K.basic, moveA: K.moveA, moveB: K.moveB, dash: K.dash, guard: K.guard, touch: K.touch };
      this.hudKeysOf = this.bindKey;
    }
    this.split.shown = splitModel(ctx, this.hudKeys, this.split.clock, this.splitForce);
    this.split.hud.update(this.split.shown, dt, `${P.species.id}|${P.m.fainted || P.respawnT > 0}`);
  }

  /** what the split HUD shows now, for its lab and its checks; null before the first match */
  get splitShown(): SplitModel | null { return this.split.shown; }
  get splitMap() { return this.split.hud.map; }

  /** a dash or a Guard was pressed (main.ts): the split HUD answers one that stamina refuses */
  actionPress(press: { dash: boolean; guard: boolean }) {
    const S = this.split, id = S.shown && refusedPress(S.shown, press);
    if (id) S.hud.refuse(id);
  }

  // ------------------------------------------------------------ squad strip
  private squadKey = '';
  private squadEls: { hp: HTMLElement; grey: HTMLElement; tag: HTMLElement | null }[] = [];
  private updateSquad(ctx: SimContext) {
    const P = ctx.player, H = this.hud;
    const key = P.squad.map((m, k) => `${m.species.id}:${m.fainted ? 1 : 0}:${k === P.active ? 1 : 0}`).join('|');
    if (key !== this.squadKey) {
      this.squadKey = key;
      H.squad.innerHTML = '';
      this.squadEls = [];
      H.squad.classList.toggle('hidden', P.squad.length < 2);
      const res = P.squad.map((_, k) => k).filter((k) => k !== P.active);
      P.squad.forEach((m, k) => {
        const field = k === P.active;
        const hp = h('div', { class: 'fill' }), grey = h('div', { class: 'grey' });
        const hint = field ? 'Field' : m.fainted ? 'Fainted' : res[0] === k ? 'Q+LMB' : 'Q+RMB';
        const tag = field || m.fainted ? null : h('span', { class: 'tagkey' }, hint);
        const card = h('div', { class: `mem${field ? ' field' : ''}${m.fainted ? ' out' : ''}`, title: `${m.species.name}${field ? ' (on the field)' : m.fainted ? ' (fainted)' : `: tap Q to swap to the last Pokémon, hold Q and press ${res[0] === k ? 'Move A' : 'Move B'} to pick this one`}` },
          h('div', { class: 'mp' }, copyCanvas(this.hooks.portrait(m.species.id))),
          h('div', { class: 'col' }, h('div', { class: 'mn' }, m.species.name), h('div', { class: 'mbar' }, grey, hp)),
          tag ?? h('span', { class: 'tagkey on' }, field ? '●' : '×'));
        this.squadEls.push({ hp, grey, tag });
        H.squad.append(card);
      });
      H.squad.append(H.tagcd);
    }
    P.squad.forEach((m, k) => {
      const el = this.squadEls[k];
      if (!el) return;
      const f = Math.max(0, m.hp / m.maxHp), g = Math.max(0, Math.min(1 - f, m.grey / m.maxHp));
      el.hp.style.width = `${f * 100}%`;
      el.grey.style.width = `${(f + g) * 100}%`;
    });
    H.tagcd.textContent = P.squad.length < 2 ? '' : P.tagCd > 0 ? `Tag ${P.tagCd.toFixed(1)} s` : 'Tag ready (Q)';
    H.tagcd.classList.toggle('ready', P.tagCd <= 0);
  }

  // ------------------------------------------------------------ evolution
  evolve(from: string, to: string) {
    document.getElementById('evotxt')!.textContent = `What? ${SPECIES_BY_ID[from].name} is evolving!`;
    this.show('overlay-evolve');
    void to;
  }
  evolveDone(id: string, from: string) {
    this.show('overlay-evolve', false);
    this.banner(`Congratulations! Your ${SPECIES_BY_ID[from]?.name ?? ''} evolved into ${SPECIES_BY_ID[id].name}!`, 'Stats up · fully healed', 3.2);
  }

  // ------------------------------------------------------------ menus
  pause(ctx: SimContext | null) {
    this.show('tuning', false);
    const scr = this.screens['screen-pause'];
    scr.innerHTML = '';
    scr.append(h('div', { class: 'box menu' },
      h('h2', {}, 'Paused'),
      ctx ? h('div', { class: 'statsgrid' }, ...this.statRows(ctx)) : null,
      btn('Resume', () => { this.hooks.sound('pick'); this.hooks.resume('click'); }, 'btn primary'),
      h('p', { class: 'pause-note hidden', id: 'pause-note', role: 'status', 'aria-live': 'polite' }),
      btn('Settings', () => this.openSettings('screen-pause')),
      btn('Controls', () => this.openHelp('screen-pause')),
      btn('Restart', () => this.hooks.restart()),
      btn('Quit to title', () => this.hooks.quit()),
      btn('Tuning panel', () => this.toggleTuning(), 'btn small'),
    ));
    this.backs['screen-pause'] = () => this.hooks.resume('key');
    this.show('screen-pause');
    this.focusDefault('screen-pause');
  }
  /** a line under Resume in the pause menu ('' hides it): why the game is still paused */
  pauseNote(text: string) {
    const el = document.getElementById('pause-note');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('hidden', !text);
  }
  unpause() { this.show('tuning', false); this.pauseNote(''); this.capture = null; this.show('screen-pause', false); this.show('screen-settings', false); this.show('screen-bindings', false); this.show('screen-help', false); this.show('screen-credits', false); }

  private statRows(ctx: SimContext) {
    const s = ctx.stats;
    const rows: [string, string][] = [
      ['Time', fmtTime(ctx.time)],
      ['KOs', s.kills.toLocaleString()], ['Damage dealt', Math.round(s.damageDealt).toLocaleString()], ['Damage taken', Math.round(s.damageTaken).toLocaleString()],
      ['Biggest hit', Math.round(s.maxHit).toLocaleString()], ['Seed', String(ctx.seed)],
    ];
    return rows.flatMap(([a, b]) => [h('span', {}, a), h('span', {}, b)]);
  }

  end(ctx: SimContext) {
    this.show('tuning', false);
    const scr = this.screens['screen-end'];
    scr.innerHTML = '';
    scr.append(h('div', { class: 'box menu end lose' },
      h('h2', {}, `${ctx.player.species.name} fainted!`),
      h('div', { class: 'endpic' }, copyCanvas(this.hooks.portrait(ctx.player.species.id))),
      h('div', { class: 'statsgrid' }, ...this.statRows(ctx)),
      // the death recap (Phase 8a): which rule decided each of the last few seconds
      ctx.recap && ctx.recap.length ? h('div', { class: 'recap' }, h('h3', {}, 'What happened'), h('ul', {}, ...ctx.recap.map((l) => h('li', {}, l)))) : null,
      btn('Try again', () => { this.hooks.sound('pick'); this.hooks.restart(); }, 'btn primary'),
      btn('Title screen', () => this.hooks.quit()),
    ));
    this.backs['screen-end'] = () => this.hooks.quit();
    this.show('screen-end');
    this.focusDefault('screen-end');
  }

  openSettings(back: string) {
    const S = this.hooks.settings;
    const scr = this.screens['screen-settings'];
    const rebuild = () => this.openSettings(back);
    scr.innerHTML = '';
    const slider = (label: string, key: 'master' | 'music' | 'volume' | 'cries') => {
      const out = h('output', {}, `${Math.round(S[key] * 100)}%`);
      const inp = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: S[key], 'aria-label': label }) as HTMLInputElement;
      inp.oninput = () => { S[key] = Number(inp.value); out.textContent = `${Math.round(S[key] * 100)}%`; this.hooks.applySettings(); };
      return [h('label', {}, label), inp, out];
    };
    const seg = (label: string, opts: [string, string | number][], get: () => string | number, set: (v: any) => void) => {
      const g = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
      for (const [name, v] of opts) {
        const b: HTMLElement = btn(name, () => { set(v); this.hooks.applySettings(); this.hooks.sound('ui'); for (const c of g.children) c.setAttribute('aria-checked', 'false'); b.setAttribute('aria-checked', 'true'); }, 'btn small', { role: 'radio', 'aria-checked': String(get() === v) });
        g.append(b);
      }
      return [h('label', {}, label), g, h('span', {})];
    };
    const toggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const b: HTMLElement = btn(get() ? 'On' : 'Off', () => { set(!get()); b.textContent = get() ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(get())); this.hooks.applySettings(); this.hooks.sound('ui'); }, 'btn small', { 'aria-pressed': String(get()) });
      return [h('label', {}, label), b, h('span', {})];
    };
    scr.append(h('div', { class: 'box menu settingsbox' },
      h('h2', {}, 'Settings'),
      h('h3', {}, 'Sound'),
      h('div', { class: 'settings' }, ...slider('Master', 'master'), ...slider('Music', 'music'), ...slider('Effects', 'volume'), ...slider('Pokémon cries', 'cries'),
        ...toggle('Mute all', () => S.muted, (v) => { S.muted = v; })),
      h('div', { class: 'row-btns' }, btn('Preview cry', () => this.hooks.preview('cry'), 'btn small'), btn('Preview effect', () => this.hooks.preview('sfx'), 'btn small'), btn('Preview music', () => this.hooks.preview('music'), 'btn small')),
      h('h3', {}, 'Controls'),
      h('div', { class: 'settings' },
        ...seg('Combat', [['Aimed', 'aimed'], ['Assist', 'assist'], ['Auto (classic)', 'auto']], () => S.combat, (v) => { S.combat = v as UISettings['combat']; }),
        h('label', {}, 'Bindings'), btn('Keys & buttons…', () => this.openBindings('screen-settings'), 'btn small'), h('span', {})),
      h('div', { class: 'settings' },
        ...seg('Look speed', [['Slow', 0.6], ['Normal', 1], ['Fast', 1.6]], () => S.sens, (v) => { S.sens = v; }),
        ...toggle('Invert look (Y)', () => S.invertY, (v) => { S.invertY = v; }),
        ...seg('Field of view', [['Narrow', -6], ['Normal', 0], ['Wide', 8]], () => S.fov, (v) => { S.fov = v; })),
      h('p', { class: 'note' }, 'Third person: the mouse (click the game to capture it) or the right stick turns the camera and aims; Esc pauses and releases the mouse. Aimed: left mouse / RT fires your basic attack along the aim (hold to repeat); Move A and Move B fire on RMB / R (LT / RB). Assist: the same buttons, but the basic attack picks the nearest enemy. Auto (classic): every move fires on its own.'),
      h('h3', {}, 'Display'),
      // the fixed views and their screen shake retired at the cutover (X1a, D4): third person is the only camera, and it
      // never shakes (its lens is where the crosshair ray starts, docs/THIRD_PERSON.md "Camera")
      h('div', { class: 'settings' },
        // the graphics choice (X1a; owner, 2026-12-07, D50): read once when the page loads
        ...(this.hooks.signals3d ? graphicsRow(S, h, seg) : []),
        ...(this.hooks.signals3d ? displayRows(S, h, seg) : []),
        ...toggle('Damage numbers', () => S.numbers, (v) => { S.numbers = v; }),
        // task FPS (owner, 2026-12-20: "keep on by default"): the frame-rate counter in the top-right corner
        ...toggle('Show FPS', () => S.showFps, (v) => { S.showFps = v; })),
      ...(this.hooks.signals3d ? signalSection(S, h, seg, (l, f, c) => btn(l, f, c), () => this.hooks.applySettings(), rebuild) : []),
      h('div', { class: 'row-btns' },
        btn('Reset to defaults', () => { this.hooks.resetSettings(); this.hooks.sound('back'); this.refreshKeys(); rebuild(); }, 'btn small'),
        btn('Done', () => { this.show('screen-settings', false); this.show(back); this.focusDefault(back); }, 'btn primary')),
    ));
    this.backs['screen-settings'] = () => { this.show('screen-settings', false); this.show(back); this.focusDefault(back); };
    this.show(back, false);
    this.show('screen-settings');
    this.focusDefault('screen-settings');
  }

  /** Settings → Controls → Bindings (R6c, input/bindings.ts): every action with two keyboard slots and two gamepad
   *  slots. Choose a slot, then press a key or a pad button: a code drives one action, so taking one from another action
   *  moves it (the note says from where). Esc cancels, Delete / Backspace clear the slot. Saved with the settings */
  openBindings(back: string, note = '') {
    this.bindingsBack = back;
    const S = this.hooks.settings;
    const scr = this.screens['screen-bindings'];
    scr.innerHTML = '';
    const keys = resolveBindings(DEFAULT_KEYS, S.keys), pad = resolveBindings(DEFAULT_PAD, S.pad);
    const cap = this.capture;
    const slot = (action: string, label: string, dev: 'key' | 'pad', i: number) => {
      const c = dev === 'key' ? keys[action][i] : pad[action][i];
      const waiting = !!cap && cap.action === action && cap.dev === dev && cap.slot === i;
      const name = waiting ? (dev === 'key' ? 'Press a key…' : 'Press a button…') : c === undefined ? '—' : dev === 'key' ? keyName(c as string) : padName(c as number);
      return btn(name, () => { this.capture = waiting ? null : { action, dev, slot: i }; this.hooks.sound('ui'); this.openBindings(back); },
        'btn small bind' + (waiting ? ' waiting' : ''), { 'data-bind': `${action}:${dev}:${i}`, 'aria-label': `${label}, ${dev === 'key' ? 'key' : 'gamepad button'} ${i + 1}: ${name}` });
    };
    const grid = h('div', { class: 'bindings', role: 'grid', 'aria-label': 'Bindings' },
      h('span', { class: 'bh' }, 'Action'), h('span', { class: 'bh' }, 'Keyboard'), h('span', { class: 'bh' }), h('span', { class: 'bh' }, 'Gamepad'), h('span', { class: 'bh' }));
    for (const a of ACTIONS) {
      grid.append(h('span', {}, a.label));
      for (let i = 0; i < SLOTS; i++) grid.append(slot(a.id, a.label, 'key', i));
      for (let i = 0; i < SLOTS; i++) grid.append(slot(a.id, a.label, 'pad', i));
    }
    scr.append(h('div', { class: 'box menu settingsbox bindingsbox' },
      h('h2', {}, 'Bindings'),
      h('p', { class: 'note' }, `Choose a slot, then press a key or a gamepad button. Esc cancels; Delete clears the slot. A key or button drives one action: taking it moves it here. ${RESERVED_KEYS.join(', ')} stays free for menus. Ctrl works, but Ctrl + W / S / D are browser shortcuts. The sticks (move, look) and menu navigation are fixed.`),
      h('p', { class: 'note bindnote', role: 'status', 'aria-live': 'polite' }, note),
      grid,
      h('div', { class: 'row-btns' },
        btn('Reset bindings', () => { this.capture = null; S.keys = {}; S.pad = {}; this.hooks.applySettings(); this.refreshKeys(); this.hooks.sound('back'); this.openBindings(back, 'Bindings reset to the defaults.'); }, 'btn small'),
        btn('Done', () => this.closeBindings(), 'btn primary')),
    ));
    this.backs['screen-bindings'] = () => this.closeBindings();
    this.show(back, false);
    this.show('screen-bindings');
    if (cap) (scr.querySelector<HTMLElement>(`[data-bind="${cap.action}:${cap.dev}:${cap.slot}"]`))?.focus();
  }
  private closeBindings() {
    this.capture = null;
    this.show('screen-bindings', false);
    this.show(this.bindingsBack);
    this.focusDefault(this.bindingsBack);
  }
  /** the waiting slot takes `code` (null clears it); saved at once */
  private bindTo(code: string | number | null) {
    const c = this.capture;
    if (!c) return;
    const S = this.hooks.settings;
    const label = (id: string) => ACTIONS.find((a) => a.id === id)?.label ?? id;
    let from: string | null;
    if (c.dev === 'key') ({ overrides: S.keys, from } = assignBinding(DEFAULT_KEYS, S.keys, c.action, c.slot, code as string | null));
    else ({ overrides: S.pad, from } = assignBinding(DEFAULT_PAD, S.pad, c.action, c.slot, code as number | null));
    this.capture = null;
    this.hooks.applySettings();
    this.refreshKeys();
    this.hooks.sound('pick');
    const name = code === null ? '' : c.dev === 'key' ? keyName(code as string) : padName(code as number);
    this.openBindings(this.bindingsBack, from ? `${name} moved from ${label(from)} to ${label(c.action)}.` : '');
    this.screens['screen-bindings'].querySelector<HTMLElement>(`[data-bind="${c.action}:${c.dev}:${c.slot}"]`)?.focus();
  }
  /** the keyboard key each action is bound to (its first code), for the HUD */
  private keyLabels(): Record<string, string> {
    const keys = resolveBindings(DEFAULT_KEYS, this.hooks.settings.keys), out: Record<string, string> = {};
    for (const [a, cs] of Object.entries(keys)) out[a] = cs.includes('ShiftLeft') && cs.includes('ShiftRight') ? 'Shift' : cs.length ? keyName(cs[0]) : '—';
    return out;
  }
  /** changes when the bindings do, so the HUD redraws its keys */
  private bindKey = 0;

  /** the bindings changed: the HUD redraws its key labels */
  refreshKeys() { this.bindKey++; }

  /** a map that could not be generated (habitat recipes report why before any match starts) */
  error(msg: string) {
    const box = h('div', { class: 'box menu', role: 'alertdialog', style: 'position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);z-index:50;max-width:520px' },
      h('h2', {}, 'Map not generated'), h('p', {}, msg),
      btn('Title screen', () => { box.remove(); this.hooks.quit(); }, 'btn primary'));
    document.body.append(box);
  }

  openHelp(back: string) {
    const scr = this.screens['screen-help'];
    scr.innerHTML = '';
    scr.append(h('div', { class: 'box menu', style: 'max-width:600px' },
      h('h2', {}, 'How to play'),
      h('div', { class: 'controls', html: `
        <p><b>Move</b> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows / left stick · <b>Jump</b> <kbd>Space</kbd> / A (onto rocks and logs; flying partners glide) · <b>Dash</b> <kbd>Shift</kbd> / B</p>
        <p><b>Primary</b> left mouse / <kbd>J</kbd> / RT (hold to keep firing) · <b>Ability 1</b> right mouse / <kbd>K</kbd> / LT · <b>Ability 2</b> <kbd>R</kbd> / RB · <b>Guard</b> <kbd>E</kbd> / LB: tap as a hit arrives to deflect or parry it, hold to brace. Dash and Guard share two Reflex charges. Your Pokémon fires where you aim; in Settings → Combat, Auto makes it attack on its own.</p>
        <p><b>Breakthrough</b>: in the training range, hold <kbd>F</kbd> (Touch) to evolve on the spot. <b>Tag</b> <kbd>Q</kbd> / Y swaps Pokémon in a mode with a loadout.</p>
        <p><b>Training range</b>: dummies, patrols and a strafer that shoots back; each comes back a few seconds after it falls, and so do you. <b>Hold</b>: on a habitat map, stand on the point for 30 s while the Raid party comes for it from the far side.</p>
        <p>Trees, rocks and cliffs block the way and block shots; climb by stairs and ledges. Water and lava can be entered: only swimmers are safe in water, and nothing is safe in lava for long.</p>
        <p>Menus: arrows / D-pad move, <kbd>Enter</kbd> / A confirm, <kbd>Esc</kbd> / B back, <kbd>Tab</kbd> also works. <kbd>Esc</kbd> / Start pauses · <kbd>M</kbd> mutes · <kbd>\`</kbd> tuning panel.</p>
        <p>These are the default keys and buttons: Settings → Controls → Bindings changes any of them.</p>` }),
      btn('Got it', () => { this.show('screen-help', false); this.show(back); this.focusDefault(back); }, 'btn primary'),
    ));
    this.backs['screen-help'] = () => { this.show('screen-help', false); this.show(back); this.focusDefault(back); };
    this.show(back, false);
    this.show('screen-help');
    this.focusDefault('screen-help');
  }

  openCredits(back: string) {
    const scr = this.screens['screen-credits'];
    scr.innerHTML = '';
    const rows = [...registry.records.values()];
    scr.append(h('div', { class: 'box menu', style: 'max-width:820px' },
      h('h2', {}, 'Credits & sources'),
      h('div', { class: 'credits', tabindex: '0' },
        h('p', {}, h('b', {}, 'Independent fan game. '), 'Poke-Watch is non-commercial and not affiliated with Nintendo, Creatures, GAME FREAK or The Pokémon Company. Pokémon names, designs, cries, items and data are © those companies.'),
        h('p', {}, h('b', {}, 'Pokémon data: '), 'PokéAPI (cross-game level-up moves, species, stats, types, evolutions, abilities and type chart). Survival balancing (damage, cooldowns, upgrade levels) is Poke-Watch\'s own and kept separate from the canonical values.'),
        h('p', {}, h('b', {}, 'Sprites & portraits: '), 'PMD SpriteCollab (CC BY-NC 4.0). Artists are credited per Pokémon below; CHUNSOFT-credited sprites come from the Pokémon Mystery Dungeon games.'),
        h('p', {}, h('b', {}, 'Cries: '), 'PokeAPI/cries, legacy recordings (the DS-era cries). Repository CC0; audio © The Pokémon Company. MP3 copies are transcodes of the same recordings.'),
        h('p', {}, h('b', {}, 'Icons: '), ICON_LICENSE + ' — Pokémon type badges and bag icons. Glyphs for EXP Shards, charms and attack shapes are original.'),
        h('p', {}, h('b', {}, 'Music: '), 'adaptive reference remix of Trainer Battle (1997–1998-M56B), composed by Junichi Masuda and arranged by Shinji Miyazaki. The original recording carries the melody; added percussion is synthesized. ', h('a', { href: 'https://www.youtube.com/watch?v=4ZrdWpWqVpQ', target: '_blank', rel: 'noopener noreferrer' }, 'Melody source'), '. This is an arrangement prototype, not a complete reorchestration. Fallback music and sound effects are original synthesis. Font: Pixelify Sans (SIL Open Font License).'),
        h('p', {}, h('b', {}, 'Game: '), 'code, arenas, environment art and effects are original; gameplay formulas are modelled on PokéBonk (no PokéBonk code or assets are used).'),
        h('table', {}, h('tr', {}, h('th', {}, 'Pokémon'), h('th', {}, 'Sprites'), h('th', {}, 'Cry'), h('th', {}, 'Animation notes')),
          ...rows.map((r) => h('tr', {}, h('td', {}, r.name), h('td', {}, r.art.source, r.art.credits.length ? h('div', {}, 'by ' + r.art.credits.join(', ')) : null),
            h('td', {}, r.cry.kind === 'sample' ? `${r.cry.era ?? ''} ${r.cry.source.split('/').pop()}`.trim() : 'none'),
            h('td', { class: r.status === 'ok' ? '' : 'warn' }, r.notes.join('; ') || 'all native')))),
      ),
      btn('Close', () => { this.show('screen-credits', false); this.show(back); this.focusDefault(back); }, 'btn primary'),
    ));
    this.backs['screen-credits'] = () => { this.show('screen-credits', false); this.show(back); this.focusDefault(back); };
    this.show(back, false);
    this.show('screen-credits');
    this.focusDefault('screen-credits');
  }

  // ------------------------------------------------------------ tuning
  toggleTuning() {
    const el = this.screens['tuning'];
    const on = el.classList.contains('hidden');
    if (on) this.tuner.open(this.buildRunControls());
    this.show('tuning', on);
    this.hooks.tuningCursor(on);
    const menu = this.activeMenu();
    if (!on && menu) this.focusDefault(menu);
  }

  private buildRunControls() {
    const T = this.hooks.tuning();
    const el = h('div', {}, h('h4', {}, 'Play as'));
    // (the panel opens only in a match: main.ts onAction)
    let group = '';
    if (T.ctx) for (const r of RUN_ROWS) {
      const ctx = T.ctx;
      if (r.group !== group) { group = r.group; el.append(h('h4', {}, group)); }
      const val = h('span', {}, String(runValue(ctx.rules, r)));
      const inp = h('input', { type: 'range', min: r.min, max: r.max, step: r.step, value: runValue(ctx.rules, r), 'aria-label': r.path }) as HTMLInputElement;
      inp.oninput = () => { setRunValue(ctx, r, Number(inp.value)); val.textContent = inp.value; };
      el.append(h('div', { class: 'row' }, h('span', {}, r.path.split('.')[1]), inp, val));
    }
    // play as another Pokémon: restarts this run (same mode and seed) as the chosen species; the list is the developer
    // roster (sim/playability.ts), so it grows with the registry
    const pick = h('select', { 'aria-label': 'Play as' }) as HTMLSelectElement;
    for (const r of this.hooks.roster()) {
      if (r.tier === 'unavailable') continue;
      const o = h('option', { value: r.id }, `${SPECIES_BY_ID[r.id].name}${r.tier === 'partial' ? ' (partial)' : ''}`) as HTMLOptionElement;
      if (r.id === T.ctx?.player.species.id) o.selected = true;
      pick.append(o);
    }
    el.firstElementChild!.after(h('div', { class: 'row play-as' }, pick, btn('Restart as', () => { if (this.hooks.become(pick.value)) this.show('tuning', false); else this.hooks.sound('denied'); }, 'btn small')),
      h('small', { class: 'tune-note' }, 'Restart with the same seed. Sliders below change this run immediately.'));
    let god = false;
    el.append(h('div', { class: 'btns' },
      btn('Clear wild', () => T.killAll(), 'btn small'),
      btn('God: off', function (this: HTMLElement) { god = !god; T.god(god); this.textContent = god ? 'God: on' : 'God: off'; }, 'btn small'),
    ));
    return el;
  }

  // ------------------------------------------------------------ damage numbers overlay
  /** the live objective: a panel under the timer, and a pointer at the screen edge when it is out of view */
  objective(ctx: SimContext, project: (x: number, y: number, z: number) => [number, number] | null, W: number, Hh: number, scale: number) {
    const H = this.hud, O = ctx.objective;
    const live = O && (O.phase === 'offer' || O.phase === 'active');
    H.obj.classList.toggle('hidden', !O);
    if (!O) return;
    const name = 'Hold the pad';
    const title = O.phase === 'done' ? 'Pad charged!' : O.phase === 'failed' ? 'Objective lost' : O.phase === 'offer' ? name + ' (step on it)' : name;
    if (H.objTitle.textContent !== title) H.objTitle.textContent = title;
    const prog = O.phase === 'done' ? 1 : O.charge;
    H.objBar.style.width = Math.round(prog * 100) + '%';
    H.obj.classList.toggle('done', O.phase === 'done');
    H.obj.classList.toggle('failed', O.phase === 'failed');
    H.objTime.textContent = live ? fmtTime(Math.max(0, O.t)) : '';
    if (!live) return;
    // where it is: the pad
    const tx = O.x, tz = O.z;
    const p = project(tx, ctx.world.height(tx, tz) + 1.6, tz);
    if (!p) return;
    // the overlay canvas is W x Hh internal pixels; project() gives display pixels (scale per internal pixel)
    const c = this.fx2d, x = p[0] / scale, y = p[1] / scale, w = W, hh = Hh, m = 14;
    const on = x > m && x < w - m && y > m + 24 && y < hh - m - 30;
    const color = '#ffd23a';
    c.save();
    c.imageSmoothingEnabled = false;
    if (on) {
      // a bobbing pointer above it
      const by = Math.round(y - 6 + Math.sin(performance.now() / 160) * 2);
      c.fillStyle = '#20283a'; c.beginPath(); c.moveTo(x - 6, by - 7); c.lineTo(x + 6, by - 7); c.lineTo(x, by + 1); c.fill();
      c.fillStyle = color; c.beginPath(); c.moveTo(x - 4, by - 6); c.lineTo(x + 4, by - 6); c.lineTo(x, by - 1); c.fill();
    } else {
      // an arrow on the screen edge, pointing at it
      const cx = w / 2, cy = hh / 2, dx = x - cx, dy = y - cy;
      const k = Math.min((w / 2 - m) / Math.max(1e-3, Math.abs(dx)), (hh / 2 - m - 20) / Math.max(1e-3, Math.abs(dy)));
      const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
      c.translate(Math.round(ax), Math.round(ay)); c.rotate(a);
      c.fillStyle = '#20283a'; c.beginPath(); c.moveTo(9, 0); c.lineTo(-6, -8); c.lineTo(-6, 8); c.fill();
      c.fillStyle = color; c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -5); c.lineTo(-4, 5); c.fill();
    }
    c.restore();
  }

  /** third person (R3, decision B): while the view has left the player's own Pokémon (looking up past ~33°), a small
   *  pale-cyan marker (the x-ray silhouette's colour) on the screen edge toward it, fading in as it leaves the frame.
   *  `cue` is Renderer.selfCue: a unit screen direction (y down) and an opacity. Drawn after objective(), on the same
   *  overlay (the view draws no proximity threat ring: the owner, 2026-12-02) */
  selfCue(cue: { dx: number; dy: number; alpha: number } | null, W: number, Hh: number, own = '#8cf2ff') {
    if (!cue || cue.alpha <= 0) return;
    const c = this.fx2d, m = 12;
    const k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(cue.dx)), (Hh / 2 - m - 34) / Math.max(1e-3, Math.abs(cue.dy)));
    c.save();
    c.imageSmoothingEnabled = false;
    c.globalAlpha = 0.85 * Math.min(1, cue.alpha);
    c.translate(Math.round(W / 2 + cue.dx * k), Math.round(Hh / 2 + cue.dy * k)); c.rotate(Math.atan2(cue.dy, cue.dx));
    // a ring with a short point: "you are this way", distinct from the hostile chevrons and the objective arrow
    c.fillStyle = '#20283a'; c.beginPath(); c.arc(-2, 0, 5, 0, Math.PI * 2); c.moveTo(7, 0); c.lineTo(0, -4); c.lineTo(0, 4); c.fill();
    c.fillStyle = own; c.beginPath(); c.arc(-2, 0, 3, 0, Math.PI * 2); c.moveTo(5, 0); c.lineTo(1, -2.5); c.lineTo(1, 2.5); c.fill();
    c.fillStyle = '#20283a'; c.beginPath(); c.arc(-2, 0, 1.2, 0, Math.PI * 2); c.fill();
    c.restore();
  }

  drawNumbers(nums: readonly { x: number; y: number; z: number; text: string; color: string; life: number; size: number }[], project: (x: number, y: number, z: number) => [number, number] | null, W: number, H: number, scale: number) {
    const c = this.fx2d;
    const cv = c.canvas;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = W * scale + 'px'; cv.style.height = H * scale + 'px'; cv.style.imageRendering = 'pixelated'; }
    c.clearRect(0, 0, W, H);
    if (!this.hooks.settings.numbers) return;
    for (const n of nums) {
      const p = project(n.x, n.y, n.z);
      if (!p) continue;
      if (n.life < 0.2 && Math.floor(n.life * 30) % 2) continue;
      const tw = textWidth(n.text);
      const x = Math.round(p[0] / scale - tw / 2), y = Math.round(p[1] / scale - 4);
      if (n.size > 1.05) {
        const tmp = this.numCanvas;
        tmp.width = tw + 2; tmp.height = 10;
        const tg = tmp.getContext('2d')!;
        tg.clearRect(0, 0, tmp.width, tmp.height);
        outlineText(tg, n.text, 1, 1, n.color);
        c.imageSmoothingEnabled = false;
        c.drawImage(tmp, x - tw / 2, y - 5, tmp.width * 2, tmp.height * 2);
      } else outlineText(c, n.text, x, y, n.color);
    }
  }
  private numCanvas = document.createElement('canvas');

  /** The testing panel's "Draw them on" (rules/hittrial.ts): what an attack along the view would meet of every Pokémon near the
   *  player and of its own, drawn over the picture: the pieces in colours, or the cylinder. `eye`: the camera */
  hitDebug(ctx: SimContext, eye: readonly number[], project: (x: number, y: number, z: number) => [number, number] | null, W: number, Hh: number, scale: number) {
    const c = this.fx2d, E = ctx.enemies, P = ctx.player;
    type Dot = [x: number, y: number, r: number];
    const line = (pts: Dot[], color: string) => {
      // the outline round two circles; round one when the other lies inside it
      let [a, b] = pts;
      if (b[2] > a[2]) [a, b] = [b, a];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]), to = Math.atan2(b[1] - a[1], b[0] - a[0]);
      c.beginPath();
      if (d <= a[2] - b[2] + 1e-6) c.arc(a[0], a[1], a[2], 0, Math.PI * 2);
      else { const q = Math.acos((a[2] - b[2]) / d); c.arc(a[0], a[1], a[2], to + q, to - q + Math.PI * 2); c.arc(b[0], b[1], b[2], to - q, to + q); c.closePath(); }
      c.globalAlpha = 0.25; c.fillStyle = color; c.fill();
      c.globalAlpha = 1; c.strokeStyle = color; c.stroke();
    };
    const one = (kind: number, id: number, x: number, y: number, z: number) => {
      const fx = x - eye[0], fz = z - eye[2], far = Math.hypot(fx, fz) || 1, sx = -fz / far, sz = fx / far;
      const dot = (px: number, py: number, pz: number, r: number): Dot | null => {
        const p = project(px, py, pz), q = project(px + sx * r, py, pz + sz * r);
        return p && q ? [p[0] / scale, p[1] / scale, Math.hypot(q[0] - p[0], q[1] - p[1]) / scale] : null;
      };
      const both = (a: Dot | null, b: Dot | null, color: string) => { if (a && b && a[0] > -W && a[0] < 2 * W && a[1] > -Hh && a[1] < 2 * Hh) line([a, b], color); };
      bodyFrom(fx, y - eye[1], fz);
      const n = loadBody(ctx, kind, id);
      if (n) {
        for (let k = 0; k < n; k++) { const q = k * 7, r = PIECE[q + 6]; both(dot(PIECE[q], PIECE[q + 1], PIECE[q + 2], r), dot(PIECE[q + 3], PIECE[q + 4], PIECE[q + 5], r), ['#ffe066', '#7fd0ff', '#ff9c5a', '#a8ff8a'][k % 4]); }
        return;
      }
      const side = [-1, 1].map((s) => [project(CYL.x + sx * CYL.r * s, CYL.y0, CYL.z + sz * CYL.r * s), project(CYL.x + sx * CYL.r * s, CYL.y1, CYL.z + sz * CYL.r * s)]);
      const [[a, b], [d, e]] = side;
      if (!a || !b || !d || !e) return;
      c.beginPath(); for (const p of [a, b, e, d]) c.lineTo(p[0] / scale, p[1] / scale); c.closePath();
      c.globalAlpha = 0.2; c.fillStyle = '#f4f0e0'; c.fill(); c.globalAlpha = 1; c.strokeStyle = '#f4f0e0'; c.stroke();
    };
    c.save();
    c.lineWidth = 1;
    for (let e = 0; e < E.hi; e++) if (E.alive[e] && Math.hypot(E.x[e] - P.x, E.z[e] - P.z) < 40) one(SK.enemy, e, E.x[e], E.y[e] + E.tall[e] / 2, E.z[e]);
    one(SK.player, ctx.players.indexOf(P), P.x, P.y + P.species.height / 2, P.z);
    c.restore();
  }

  /** pokewatch.debug('caps'): Weight badges on bodies, shots and nearby enemies, Power pips on the moves, hold
   *  tethers, and the last 3 s of capability events at the place they happened (Phase 8a). */
  capsDebug(ctx: SimContext, project: (x: number, y: number, z: number) => [number, number] | null, W: number, Hh: number, scale: number) {
    const c = this.fx2d, B = ctx.bodies, Pr = ctx.projectiles, E = ctx.enemies, P = ctx.player;
    const at = (x: number, y: number, z: number): [number, number] | null => { const p = project(x, y, z); return p ? [Math.round(p[0] / scale), Math.round(p[1] / scale)] : null; };
    const label = (t: string, x: number, y: number, z: number, color: string) => { const p = at(x, y, z); if (p && p[0] > -40 && p[0] < W + 40 && p[1] > 0 && p[1] < Hh) outlineText(c, t, p[0] - (textWidth(t) >> 1), p[1], color); };
    const team = (t: number) => (t === 1 ? '#7fd0ff' : t === 2 ? '#ff7a6a' : '#f4f0e0');
    c.save();
    c.imageSmoothingEnabled = false;
    for (let b = 0; b < B.hi; b++) {
      if (!B.alive[b]) continue;
      const T = BODY_TEMPLATES[BODY_KINDS[B.kind[b]]];
      label(`W${T.weight} ${BODY_KINDS[B.kind[b]]}${T.integrity ? ' ' + Math.max(0, Math.round(B.hp[b])) : ''}`, B.x[b], B.y[b] + T.radius * 2 + 0.6, B.z[b], team(B.team[b]));
      if (B.holdT[b] > 0) {
        const a = at(P.x, P.y + 0.8, P.z), q = at(B.x[b], B.y[b] + 0.4, B.z[b]);
        if (a && q) { c.strokeStyle = '#ffe066'; c.lineWidth = 1; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(q[0], q[1]); c.stroke(); }
        label(`held P${B.holdP[b]} ${B.holdT[b].toFixed(1)}s`, B.x[b], B.y[b] + T.radius * 2 + 1.3, B.z[b], '#ffe066');
      }
    }
    for (let i = 0; i < Pr.hi; i++) {
      if (!Pr.alive[i] || Math.abs(Pr.x[i] - P.x) > 14 || Math.abs(Pr.z[i] - P.z) > 11) continue;
      const hostile = Pr.kind[i] === 5;
      if (!hostile && !Pr.pushP[i] && !Pr.holdP[i] && Pr.heldT[i] <= 0) continue;
      label(`${Pr.weight[i]}${Pr.pushP[i] ? ' P' + Pr.pushP[i] : ''}${Pr.holdP[i] ? ' H' + Pr.holdP[i] : ''}${Pr.heldT[i] > 0 ? ' held' : ''}`, Pr.x[i], Pr.y[i] + 0.5, Pr.z[i], hostile ? '#ff7a6a' : '#7fd0ff');
    }
    for (let e = 0; e < E.hi; e++) {
      if (!E.alive[e] || Math.abs(E.x[e] - P.x) > 9 || Math.abs(E.z[e] - P.z) > 7) continue;
      const sp = ctx.speciesIndex[E.species[e]];
      label(`W${weightClass(sp)}`, E.x[e], E.y[e] + E.tall[e] + 0.5, E.z[e], '#ffb0a0');
    }
    label(`W${weightClass(P.species)} guard`, P.x, P.y + P.species.height + 0.9, P.z, '#7fd0ff');
    // recent capability events where they happened, rising as they age
    const recent = ctx.caplog.since(ctx.time - 3);
    for (const r of recent) {
      if (r.tgt === 'creature' && r.verb === 'hit') continue;
      const age = ctx.time - r.t;
      const color = r.out === 'fail' ? '#ff9c5a' : r.verb === 'intercept' || r.verb === 'deflect' ? '#a8ff8a' : r.tgt === 'player' ? '#ff6a6a' : '#ffe066';
      label(debugTag(r), r.x, ctx.world.height(r.x, r.z) + 1.2 + age * 0.6, r.z, color);
    }
    // the panel (below the info box): each move's capability tags (Power pips) and the last events as text
    let y = Math.round(Hh * 0.21);
    for (let k = 0; k < P.moves.length; k++) {
      const m = P.moves[k];
      outlineText(c, `${['basic', 'A', 'B'][k] ?? k} ${m.spec.name}: ${capTags(m.spec.caps).join(' ')}`, 6, y, '#f4f0e0'); y += 9;
    }
    y += 3;
    for (const r of recent.slice(-10)) { outlineText(c, debugLine(r, ctx.time), 6, y, r.out === 'fail' ? '#ff9c5a' : '#cfe8ff'); y += 9; }
    c.restore();
  }
}

/** the partner's evolution line, base first */
function lineFrom(sp: SpeciesDef): SpeciesDef[] {
  const out = [sp];
  let cur = sp;
  while (cur.evolvesTo && SPECIES_BY_ID[cur.evolvesTo]) { cur = SPECIES_BY_ID[cur.evolvesTo]; out.push(cur); }
  return out;
}
