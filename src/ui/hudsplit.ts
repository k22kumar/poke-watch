// The game's HUD (tasks HC and HC-P; docs/COMBAT_HUD.md sections 0 and 5): health and status effects left of the
// Pokémon, the actions with stamina under them on the right, drawn from a SplitModel (ui/splitmodel.ts). The reference is
// the approved mockup, docs/tasks/combat-hud/v2.1.html; the styles are the `.sp` rules of ui/style.css, its sizes, colours
// and times SPLIT (rules/hud.ts). Built once; update() touches the page only where something changed.
//
// It is laid out at a view 1080 px high and scaled to the window's height, so a size here is a share of the height.
import { SPLIT, splitEdits } from '../rules/hud';
import { ACTION_ART, artSvg } from './actionart';
import { glyphImg } from './pixicons';
import { BREATH, SHIELD, SHIELD_FIRST, SHIELD_STEP, actionPlaces, actionsLeft, fitNames, groupScale, healthReach, mapPlace, nameBottom, nameHeight, priceLine, rowMiddle, textSize } from './splitfit';
import type { ActionModel, ShieldModel, SplitModel } from './splitmodel';
import { badgeSvg, drain, placeSvg, shieldBar, shieldSvg } from './statusart';

const FONT = '"HUD Sans", system-ui, sans-serif';
/** the view's height everything is laid out at, and the least window height it is still scaled down for */
const VIEW = 1080, LEAST = 600;

const el = (cls: string, text = ''): HTMLDivElement => { const d = document.createElement('div'); d.className = cls; if (text) d.textContent = text; return d; };
const tag = <K extends keyof HTMLElementTagNameMap>(name: K, cls = '', text = '') => { const e = document.createElement(name); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const setText = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
const setStyle = (e: HTMLElement | SVGElement, k: string, v: string) => { if (e.style.getPropertyValue(k) !== v) e.style.setProperty(k, v); };

/** what was just lost: it stays for `hold` s after the last loss, then shrinks away over `shrink` s. Shares of the bar */
export class Trail {
  value = 0; shown = 0;
  private wait = 0; private rate = 0;
  reset(v: number) { this.value = this.shown = v; this.wait = this.rate = 0; }
  next(v: number, dt: number, hold: number, shrink: number): number {
    if (v < this.value - 1e-6) { this.wait = hold; this.rate = 0; }
    this.value = v;
    if (this.shown <= v) { this.shown = v; return v; }
    if (this.wait > 0) { this.wait -= dt; return this.shown; }
    if (!this.rate) this.rate = (this.shown - v) / Math.max(1e-3, shrink);
    this.shown = Math.max(v, this.shown - this.rate * dt);
    return this.shown;
  }
}

class Rail {
  readonly root: HTMLElement;
  private readonly lost = tag('s'); private readonly fill = tag('i');
  readonly trail = new Trail();
  private marks = '';
  constructor(cls: string) { this.root = el('sp-rail ' + cls); const inner = el('sp-in'); inner.append(this.lost, this.fill); this.root.append(inner); }
  draw(share: number, lost: number, marks: readonly number[]) {
    setStyle(this.fill, 'width', `${(share * 100).toFixed(2)}%`);
    setStyle(this.lost, 'width', `${(lost * 100).toFixed(2)}%`);
    const sig = marks.map((m) => (m * 100).toFixed(3)).join();
    if (sig === this.marks) return;
    this.marks = sig;
    this.root.firstElementChild!.replaceChildren(this.lost, this.fill, ...marks.map((m) => { const e = tag('em'); e.style.left = `${(m * 100).toFixed(3)}%`; return e; }));
  }
}

interface Tile { root: HTMLElement; face: HTMLElement; edge: SVGElement | null; seconds: HTMLElement; name: HTMLElement; line: HTMLElement; sig: string }
interface Badge { root: HTMLElement; svg: SVGSVGElement; sig: string; stacks: number | null; near: boolean }

export class HudSplit {
  readonly root = el('sp');
  private readonly view = el('sp-view');
  private readonly health = el('sp-health');
  private readonly status = el('sp-status');
  private readonly pill = el('sp-pill');
  private readonly number = tag('b'); private readonly most = tag('span');
  private readonly hpBar = new Rail('sp-hp'); private readonly stBar = new Rail('sp-st');
  private readonly acts = el('sp-acts');
  private readonly evolve = el('sp-evolve hidden'); private readonly evolveKey = tag('kbd');
  private tiles: Tile[] = [];
  private kit = ''; private fitted = ''; private laid = '';
  private places: number[] = []; private scale = 1;
  private readonly badges = new Map<string, Badge>();
  private free: SVGSVGElement[] = [];
  private pillLeft = 0; private pillOf = ''; private breath = 0;
  private low = false; private short = false; private who = '';
  private size = [0, 0]; private fonts = 0;
  private readonly pen = document.createElement('canvas').getContext('2d')!;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor() {
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Health, status effects, moves and stamina');
    const read = el('sp-read');
    read.append(tag('i', 'sp-alert', '!'), this.number, this.most);
    this.health.append(this.status, read, this.hpBar.root);
    this.status.append(this.pill);
    this.evolve.append('Hold ', this.evolveKey, ' Evolve');
    this.view.append(this.health, this.acts);
    this.root.append(this.view);
    const resize = () => { this.size = [window.innerWidth, window.innerHeight]; };
    window.addEventListener('resize', resize);
    resize();
    // the names are fitted by their real widths: again once the letters are there
    const ready = () => { this.fonts++; };
    document.fonts?.load(`660 18px ${FONT}`).then(ready, ready);
  }

  private wide(text: string, size: number, weight: number, spacing: number): number {
    this.pen.font = `${weight} ${size}px ${FONT}`;
    this.pen.letterSpacing = `${spacing}px`;
    return this.pen.measureText(text).width;
  }

  /** sizes, places and the groups' scale: only after a resize, a change on the panel, a change of the kit's length or of
   *  the digits of full health */
  private layout(M: SplitModel) {
    const small = M.actions.filter((a) => a.id !== 'move').length, moves = M.actions.length - small, digits = Math.max(3, String(M.maxHp).length);
    const sig = [...this.size, splitEdits, this.fonts, small, moves, digits].join();
    if (sig === this.laid) return;
    this.laid = sig;
    const X = SPLIT, H = X.health, zoom = Math.max(LEAST, this.size[1]) / VIEW, width = this.size[0] / zoom;
    const text = (s: string, size: number, weight: number, spacing: number) => this.wide(s, size, weight, spacing);
    // the number is widest full, or one digit shorter with the "!" beside it
    const num = (n: number) => text('8'.repeat(n), H.number, 800, -1.9);
    const reach = healthReach(X, Math.max(num(digits), num(digits - 1) + 32) + 7 + text('8'.repeat(digits), H.max, 640, -0.7) + text('/', H.max - 1, 640, -0.7));
    this.scale = groupScale(X, width, reach, small, moves);
    this.places = actionPlaces(X, small, moves);
    const px = (v: number) => `${v}px`, A = X.actions, V: Record<string, string> = {
      '--clear': px(X.layout.clear), '--acts': px(actionsLeft(X)), '--bottom': px(X.layout.bottom), '--k': this.scale.toFixed(4), '--tx': px(textSize(X, this.scale)),
      '--hp-w': px(H.width), '--hp-h': px(H.height), '--num': px(H.number), '--max': px(H.max), '--num-gap': px(H.gap),
      '--row': px(rowMiddle(X)), '--name-b': px(nameBottom(X)), '--name-h': px(nameHeight(textSize(X, this.scale))),
      '--small': px(A.small), '--small-col': px(A.smallPitch - 18), '--tile': px(A.tile), '--col': px(A.pitch - 18), '--dim-short': String(A.dimShort ? A.dimShortTo : 0.88), '--dim-long': String(A.dimLong),
      '--st-h': px(X.stamina.height), '--price-h': px(X.price.height), '--price-b': px(X.price.bottom), '--evolve-gap': px(X.evolve.gap),
      '--paper': X.colours.paper, '--health': X.colours.health, '--stamina': X.colours.stamina, '--critical': X.colours.critical, '--lost': X.colours.lost,
    };
    for (const [k, v] of Object.entries(V)) this.view.style.setProperty(k, v);
    this.view.style.width = px(width);
    this.view.style.transform = `scale(${zoom})`;
    this.view.classList.toggle('nonames', !A.names);
    this.view.classList.toggle('shaded', H.maxShade);
    // the place kept for the map (task HM), for the tools that check it: nothing is drawn
    this.map = mapPlace(X, width, reach, this.scale);
    this.fitted = '';
    for (const b of this.badges.values()) b.root.remove();
    this.badges.clear(); // drawn again at their size
    for (const f of this.free) f.remove();
    this.free = [];
  }
  map = { left: 0, bottom: 0, size: 0 };

  /** @param dt seconds since the last drawn frame, 0 while the game stands still
   *  @param who changes when another Pokémon takes over: its bars start as they are, with nothing "just lost" */
  update(M: SplitModel, dt: number, who = '') {
    this.layout(M);
    const G = SPLIT.signals, fresh = who !== this.who;
    this.who = who;
    // health
    const hp = Math.max(0, Math.min(1, M.hp / Math.max(1, M.maxHp))), before = this.hpBar.trail.value;
    if (fresh) this.hpBar.trail.reset(hp);
    setText(this.number, String(M.hp)); setText(this.most, String(M.maxHp));
    this.hpBar.draw(hp, this.hpBar.trail.next(hp, dt, G.hold, this.calm.matches ? 0 : G.shrink), [0.25, 0.5, 0.75]);
    if (!fresh && before - hp >= G.kickFrom - 1e-6) this.move(this.hpBar.root, 'kick');
    if (M.low !== this.low) { this.low = M.low; this.view.classList.toggle('low', M.low); if (M.low && !fresh) this.move(this.hpBar.root, 'critical'); }
    // the actions, then stamina under them
    this.drawActions(M);
    const T = M.stamina, st = T.max > 0 ? Math.max(0, Math.min(1, T.value / T.max)) : 0;
    this.stBar.root.classList.toggle('hidden', T.max <= 0);
    if (fresh) this.stBar.trail.reset(st);
    this.stBar.draw(st, this.stBar.trail.next(st, dt, G.hold, this.calm.matches ? 0 : G.shrink), T.marks);
    if (T.short !== this.short) { this.short = T.short; this.stBar.root.classList.toggle('short', T.short); if (!T.short && !fresh) this.move(this.stBar.root, 'enough'); }
    this.drawStatus(M, dt, fresh);
    // Evolve: only while it is possible; the plate fills while the key is held
    this.evolve.classList.toggle('hidden', !M.evolve);
    if (M.evolve) { setText(this.evolveKey, M.evolve.key); setStyle(this.evolve, '--p', `${Math.round(M.evolve.progress * 100)}%`); }
  }

  /** a dash or a Guard was pressed without the stamina for it */
  refuse(id: 'dash' | 'guard') {
    this.move(this.stBar.root, 'refused');
    const t = this.tiles[this.kit.split('|').findIndex((k) => k.startsWith(id + ':'))];
    if (t) this.move(t.face, 'refused');
  }

  private drawActions(M: SplitModel) {
    const kit = M.actions.map((a) => `${a.id}:${a.art}:${a.key}:${a.glyph}:${a.colour}`).join('|');
    if (kit !== this.kit) {
      this.kit = kit; this.fitted = '';
      this.tiles = M.actions.map((a) => this.tile(a));
      this.acts.replaceChildren(...this.tiles.map((t) => t.root), this.evolve, this.stBar.root, ...this.tiles.map((t) => t.line));
      const small = M.actions.filter((a) => a.id !== 'move').length;
      if (small && small < this.tiles.length) this.tiles[small - 1].root.classList.add('sp-divide');
    }
    const names = M.actions.map((a) => a.name), sig = names.join('|');
    if (sig !== this.fitted) {
      this.fitted = sig;
      const size = textSize(SPLIT, this.scale), fit = fitNames(names, this.places, SPLIT, (s) => this.wide(s, size, 660, -0.35));
      this.tiles.forEach((t, i) => { setText(t.name, fit.names[i]); t.name.style.transform = fit.squeeze < 1 ? `scaleX(${fit.squeeze.toFixed(3)})` : ''; });
    }
    M.actions.forEach((a, i) => {
      const t = this.tiles[i], state = `${a.state}|${a.brief}|${a.short}|${a.seconds}`;
      if (state !== t.sig) {
        t.sig = state;
        const small = a.id !== 'move';
        t.root.className = `sp-act ${small ? 'sp-small' : 'sp-move'}${a.state === 'use' ? (small ? ' on' : ' press') : ''}${t.root.classList.contains('sp-divide') ? ' sp-divide' : ''}`;
        t.face.className = 'sp-face' + (a.state === 'locked' ? ' locked' : a.state === 'cooling' ? (a.brief ? ' brief' : ' cool') : a.short ? ' poor' : '') + (a.short ? ' nopay' : '');
        setText(t.seconds, a.state === 'cooling' && a.seconds ? String(a.seconds) : '');
        t.edge?.classList.toggle('hidden', a.state !== 'cooling');
      }
      if (a.state === 'cooling' && t.edge) { const d = `${(a.gone * 100).toFixed(1)} 100`; if (t.edge.getAttribute('stroke-dasharray') !== d) t.edge.setAttribute('stroke-dasharray', d); }
      const w = SPLIT.price.on ? priceLine(SPLIT, a.price, M.stamina.unit) : 0;
      t.line.className = 'sp-cost' + (w ? '' : ' hidden') + (M.stamina.value < a.price - 1e-6 ? ' no' : '');
      if (w) { setStyle(t.line, 'left', `${(this.places[i] - w / 2).toFixed(1)}px`); setStyle(t.line, 'width', `${w.toFixed(1)}px`); }
    });
  }

  private tile(a: ActionModel): Tile {
    const root = el('sp-act'), face = el('sp-face'), seconds = tag('b'), name = el('sp-name'), art = ACTION_ART[a.art];
    if (a.colour) face.style.setProperty('--type', a.colour);
    if (art) face.innerHTML = artSvg(art, 'sp-sigil'); else face.append(glyphImg(a.glyph, 3, 'pix glyph sp-sigil sp-pix'));
    let edge: SVGElement | null = null;
    if (a.id === 'move') {
      const T = SPLIT.actions.tile;
      face.insertAdjacentHTML('beforeend', `<svg class="sp-edge" viewBox="0 0 ${T} ${T}" aria-hidden="true"><rect class="hidden" x="2.5" y="2.5" width="${T - 5}" height="${T - 5}" rx="12.5" stroke="#d4e4ee" stroke-width="3" fill="none" stroke-linecap="round" pathLength="100" stroke-dasharray="0 100" stroke-dashoffset="-11"/></svg>`);
      edge = face.lastElementChild!.firstElementChild as SVGElement;
    }
    face.append(seconds, tag('span', 'sp-key', a.key));
    root.append(face, name);
    return { root, face, edge, seconds, name, line: el('sp-cost hidden'), sig: '' };
  }

  // ---------------------------------------------------------------- status effects
  private svg(r: number, cls: string): SVGSVGElement {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', cls); s.setAttribute('viewBox', `${-r} ${-r} ${2 * r} ${2 * r}`); s.setAttribute('width', String(2 * r)); s.setAttribute('height', String(2 * r));
    return s;
  }

  private drawStatus(M: SplitModel, dt: number, fresh: boolean) {
    const S = SPLIT.status, G = SPLIT.signals, r = S.badge / 2, places = S.empty ? Math.max(S.places, M.effects.length) : M.effects.length;
    const xOf = (j: number) => (j - (places - 1) / 2) * S.pitch;
    // the free places
    const free = S.empty ? places - M.effects.length : 0;
    while (this.free.length < free) { const f = this.svg(r, 'sp-free'); f.innerHTML = placeSvg(r); this.status.append(f); this.free.push(f); }
    this.free.forEach((f, i) => { f.classList.toggle('hidden', i >= free); if (i < free) setStyle(f, 'left', `${xOf(M.effects.length + i)}px`); });
    // one element per effect, from its first stack to its end
    const live = new Set<string>();
    // (two at once: the more urgent one says its name, and the row is sorted by rank)
    let said: { id: string; text: string; x: number } | null = null, repeating: SVGSVGElement | null = null;
    M.effects.forEach((e, j) => {
      live.add(e.id);
      const b = this.badge(e.id), first = !b.sig, near = e.stacks !== null && e.of - e.stacks === 1, x = xOf(j);
      setStyle(b.root, 'left', `${x}px`);
      const sig = `${e.stacks}|${e.of}|${e.left === null}|${e.next}|${e.colour}`;
      if (sig !== b.sig) {
        const triggered = !first && b.stacks !== null && e.stacks === null, grew = e.stacks !== null && (first || e.stacks > (b.stacks ?? 0));
        b.svg.innerHTML = badgeSvg(e, r);
        b.sig = sig; b.stacks = e.stacks;
        if (!fresh) {
          if (triggered) this.move(b.root, 'trigger'); else if (grew) this.move(b.root, 'pop');
          if (!said && (first || triggered || (near && !b.near))) said = { id: e.id, text: e.name + (e.stacks !== null ? ' +1' : ''), x };
        }
        b.near = near;
      }
      if (e.left !== null && e.stacks === null) { const d = drain(e.left), c = b.svg.querySelector('.drain')!; if (c.getAttribute('stroke-dasharray') !== d) c.setAttribute('stroke-dasharray', d); }
      // one stack away: larger, and only the most urgent one breathes (the row is sorted by rank)
      const breathes = near && !repeating;
      if (breathes) repeating = b.svg;
      const wave = breathes && !this.calm.matches ? BREATH * G.strength * Math.sin((2 * Math.PI * this.breath) / G.breathe) : 0;
      setStyle(b.svg, 'transform', near ? `scale(${(G.nearTo + wave).toFixed(3)})` : 'none');
    });
    this.breath = repeating ? (this.breath + dt) % G.breathe : 0;
    // the shields stand before the first place
    const shielded = M.shields.map((s) => `shield-${s.axis}`), R = r * SHIELD;
    M.shields.forEach((s, j) => {
      const id = shielded[j], b = this.badge(id), first = !b.sig;
      live.add(id);
      setStyle(b.root, 'left', `${(-S.pitch * ((S.places - 1) / 2 + SHIELD_FIRST + j * SHIELD_STEP)).toFixed(2)}px`);
      if (first) {
        b.svg.innerHTML = shieldSvg(s, R); b.sig = 'on';
        if (!fresh) said = { id, text: shieldName(M.shields), x: 0 };
      }
      b.svg.querySelector('.drain')!.setAttribute('width', (shieldBar(R) * Math.max(0, Math.min(1, s.left))).toFixed(1));
    });
    for (const [id, b] of this.badges) if (!live.has(id)) { b.root.remove(); this.badges.delete(id); }
    // the name on arrival, one at a time; it goes with its status effect
    if (said) this.say(said);
    else if (this.pillLeft > 0) this.pillLeft = live.has(this.pillOf) ? this.pillLeft - dt : 0;
    this.pill.classList.toggle('hidden', this.pillLeft <= 0);
    const label = M.effects.map((e) => `${e.name} ${e.stacks !== null ? `${e.stacks} of ${e.of}` : 'active'}`).concat(M.shields.length ? [shieldName(M.shields)] : []).join(', ') || 'No status effects';
    if (this.status.getAttribute('aria-label') !== label) this.status.setAttribute('aria-label', label);
  }

  private badge(id: string): Badge {
    let b = this.badges.get(id);
    if (!b) {
      const root = el('sp-badge'), svg = this.svg(SPLIT.status.badge / 2, '');
      root.append(svg); root.dataset.status = id;
      this.status.insertBefore(root, this.pill);
      this.badges.set(id, (b = { root, svg, sig: '', stacks: null, near: false }));
    }
    return b;
  }

  private say(said: { id: string; text: string; x: number }) {
    this.pillOf = said.id;
    const size = textSize(SPLIT, this.scale), w = said.text.length * size * 0.58 + 22;
    setText(this.pill, said.text);
    this.pill.style.width = `${w}px`;
    this.pill.style.left = `${Math.max(-172, said.x - w / 2)}px`;
    this.pillLeft = SPLIT.status.nameTime;
  }

  /** the short signals of docs/COMBAT_HUD.md section 5: one change of light and shape each. With reduced motion a state
   *  still shows, and nothing moves */
  private move(e: HTMLElement, kind: 'kick' | 'critical' | 'refused' | 'enough' | 'pop' | 'trigger') {
    const G = SPLIT.signals, m = G.strength;
    if (!m || this.calm.matches || !e.animate) return;
    const slide = (x: number) => ({ transform: `translateX(${(x * m).toFixed(1)}px)` }), grow = (to: number) => ({ transform: `scale(${(1 + (to - 1) * m).toFixed(3)})` }), light = (b: number) => ({ filter: `brightness(${(1 + b * m).toFixed(2)})` });
    const still = { transform: 'none' }, plain = { filter: 'brightness(1)' };
    const [frames, seconds, times]: [Keyframe[], number, number] = kind === 'kick' ? [[still, slide(-5), slide(2), still], G.kick, 1]
      : kind === 'critical' ? [[{ ...plain, ...still }, { ...light(0.6), ...grow(1.03) }, { ...plain, ...still }], G.critical / 2, 2]
      : kind === 'refused' ? [[still, slide(-5), slide(5), slide(-3), still], G.refused, 1]
      : kind === 'enough' ? [[plain, light(0.55), plain], G.enough, 1]
      : kind === 'pop' ? [[still, grow(G.popTo), still], G.pop, 1]
      : [[{ ...plain, ...still }, { ...light(1.1), ...grow(G.popTo) }, { ...plain, ...still }], G.trigger, 1];
    e.getAnimations().forEach((a) => a.cancel());
    e.animate(frames, { duration: seconds * 1000, iterations: times, easing: 'ease-out' });
  }
}

const AXIS = { movement: 'Movement', action: 'Action', sight: 'Sight' };
const shieldName = (s: readonly ShieldModel[]) => s.map((x, i) => (i ? AXIS[x.axis].toLowerCase() : AXIS[x.axis])).join(' and ') + ' protected';
