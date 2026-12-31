// The console HUD layout's pieces (task HU, docs/tasks/hud-console.md): health, Reflex and the kit as one block inset
// from the bottom-right corner, drawn from a ConsoleModel (ui/hudmodel.ts). Built once; update() touches the DOM only
// where a value changed. Sizes are in the HUD unit --u (style.css: 1 % of the view's height), so it scales with the window.
//
// One grammar: light means "press it now" (a ready tile, a charged pip), dark means "not yet", an edge that sweeps
// round means "coming back". Each state differs by face, edge and mark, so none depends on colour.
import { LOW_HEALTH_LIMITS } from '../rules/hud';
import type { ConsoleModel, TileModel } from './hudmodel';
import { glyphImg } from './pixicons';

const el = (cls: string, text = ''): HTMLDivElement => { const d = document.createElement('div'); d.className = cls; if (text) d.textContent = text; return d; };
const kbd = (text: string): HTMLElement => { const k = document.createElement('kbd'); k.textContent = text; return k; };

interface TileEls { root: HTMLElement; face: HTMLElement; secs: HTMLElement; key: HTMLElement; sig: string }

export class HudConsole {
  /** the block; the status chips (ui.ts) are moved into `chips` while this layout is on */
  readonly root = el('hc');
  readonly chips = el('hc-chips');
  private readonly prompt = el('hc-prompt hc-plate hidden');
  private readonly promptRing = document.createElement('i');
  private readonly promptKey = kbd('');
  private readonly reflex = el('hc-reflex hc-plate');
  private readonly reflexCount = document.createElement('span');
  private readonly pips = el('hc-pips');
  private readonly reflexKeys = el('hc-rk');
  private readonly health = el('hc-health hc-plate');
  private readonly hpNum = document.createElement('b');
  private readonly hpMax = document.createElement('small');
  private readonly hpFill = document.createElement('i');
  private readonly acts = el('hc-acts');
  private tiles: TileEls[] = [];
  private kit = ''; private reflexSig = ''; private keysSig = '';
  private wasLow = false; private wasReady = -1;

  constructor() {
    const label = el('hc-rl', 'REFLEX');
    label.append(this.reflexCount);
    this.reflex.append(label, this.pips, el('hc-rb'), this.reflexKeys);
    const num = el('hc-hn');
    const warn = document.createElement('span'); warn.className = 'hc-warn'; warn.textContent = '!';
    num.append(warn, this.hpNum, this.hpMax);
    const bar = el('hc-hb');
    bar.append(this.hpFill);
    this.health.append(this.chips, num, bar);
    this.prompt.append(this.promptRing, 'Hold ', this.promptKey, ' Evolve');
    const surv = el('hc-surv');
    surv.append(this.reflex, this.health);
    this.root.append(this.prompt, surv, this.acts);
    this.root.setAttribute('role', 'group');
    this.root.setAttribute('aria-label', 'Health, Reflex and moves');
  }

  update(M: ConsoleModel) {
    // health: the number to read, the bar to glance at; low adds a tag, a mark and a double edge, and pulses once
    const hp = String(M.hp), max = '/' + M.maxHp;
    if (this.hpNum.textContent !== hp) this.hpNum.textContent = hp;
    if (this.hpMax.textContent !== max) this.hpMax.textContent = max;
    this.hpFill.style.width = `${Math.max(0, Math.min(100, (M.hp / M.maxHp) * 100)).toFixed(1)}%`;
    const band = M.low ? 'lo' : M.hp / M.maxHp <= LOW_HEALTH_LIMITS.consoleYellow ? 'mid' : 'hi';
    if (this.hpFill.className !== band) this.hpFill.className = band;
    if (M.low !== this.wasLow) {
      this.health.classList.toggle('low', M.low);
      if (M.low) this.pulse(this.health);
      this.wasLow = M.low;
    }
    // Reflex: one pip per charge; one bracket ties both keys to all of them
    const R = M.reflex, sig = R.pips.length + '|' + R.ready + '|' + (R.guarding ? 1 : 0);
    if (sig !== this.reflexSig) {
      this.reflexSig = sig;
      if (this.pips.childElementCount !== R.pips.length) { this.pips.textContent = ''; for (let i = 0; i < R.pips.length; i++) { const p = el('hc-pip'); p.append(document.createElement('i')); this.pips.append(p); } }
      this.reflexCount.textContent = `${R.ready} of ${R.pips.length}`;
      this.reflex.classList.toggle('none', R.ready === 0);
      this.reflex.classList.toggle('guarding', R.guarding);
      // a charge was spent: the block pulses once
      if (this.wasReady >= 0 && R.ready < this.wasReady) this.pulse(this.reflex);
      this.wasReady = R.ready;
    }
    R.pips.forEach((v, i) => {
      const p = this.pips.children[i] as HTMLElement, on = v >= 1 - 1e-6;
      if (p.classList.contains('on') !== on) p.classList.toggle('on', on);
      (p.firstChild as HTMLElement).style.width = on ? '0' : `${(v * 100).toFixed(0)}%`;
    });
    const keys = R.dashKey + '|' + R.guardKey;
    if (keys !== this.keysSig) { this.keysSig = keys; this.reflexKeys.textContent = ''; this.reflexKeys.append(kbd(R.dashKey), ' Dash ', Object.assign(document.createElement('b'), { textContent: 'or' }), ' ', kbd(R.guardKey), ' Guard'); }
    // the kit: one tile per move, rebuilt only when the moves or their keys change
    const kit = M.tiles.map((t) => t.name + ':' + t.key + ':' + t.glyph).join('|') + '#' + (M.signature === null ? '' : 's');
    if (kit !== this.kit) { this.kit = kit; this.build(M); }
    M.tiles.forEach((t, i) => this.tile(this.tiles[i], t));
    // Evolve: a prompt, only while it is possible
    const E = M.evolve;
    this.prompt.classList.toggle('hidden', !E);
    if (E) {
      if (this.promptKey.textContent !== E.key) this.promptKey.textContent = E.key;
      this.promptRing.style.setProperty('--p', `${Math.round(E.progress * 100)}%`);
    }
  }

  private build(M: ConsoleModel) {
    this.acts.textContent = '';
    this.tiles = [];
    for (const t of M.tiles) {
      const wrap = el('hc-tw'), root = el('hc-tile'), face = el('hc-face'), secs = el('hc-secs'), key = el('hc-key', t.key), dot = el('hc-type');
      dot.style.setProperty('--tc', t.color);
      face.append(el('hc-in'), glyphImg(t.glyph, 2, 'pix glyph hc-ico'), secs);
      root.append(face, dot, key);
      wrap.append(root, el('hc-name', t.name));
      wrap.title = t.name;
      this.acts.append(wrap);
      this.tiles.push({ root, face, secs, key, sig: '' });
    }
  }

  private tile(T: TileEls | undefined, t: TileModel) {
    if (!T) return;
    const sig = t.state + '|' + t.seconds;
    if (sig !== T.sig) {
      T.sig = sig;
      T.root.className = 'hc-tile hc-' + t.state;
      T.secs.textContent = t.state === 'recovering' ? String(t.seconds) : '';
    }
    if (t.state === 'recovering') T.face.style.setProperty('--p', `${(t.progress * 100).toFixed(1)}%`);
  }

  /** one short pulse on a block whose state just got worse (skipped where the player asked for less motion: style.css) */
  private pulse(e: HTMLElement) {
    e.classList.remove('hc-pulse');
    void e.offsetWidth; // restart the animation
    e.classList.add('hc-pulse');
  }
}
