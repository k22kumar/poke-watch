// Live testing only. Edits belong to one preset for the lifetime of the page. Leave the built-in
// values, saved settings and the simulation alone when comparing cameras.
import { CAMX, CAMX_PRESETS, CAMX_ROWS, applyCamxPreset, camxPreset } from '../rules/camx';
import { TESTING_ROWS, type TestingRow } from '../rules/picture';
import type { KeyBindings } from '../input/bindings';
import { h, btn } from './dom';

type Numeric = Extract<TestingRow, { kind: 'number' }>;
const [enable, preset, ...cameraRows] = CAMX_ROWS;
const pictureRows = TESTING_ROWS.filter((r) => r.kind === 'colour' || !CAMX_ROWS.includes(r));
const searchText = (s: string) => s.toLowerCase().trim().replace(/center(ed)?/g, (_, ed) => ed ? 'centred' : 'centre')
  .replace(/\bfov\b/g, 'field of view');

export function dialValue(r: Numeric, value: number) {
  const steps = Math.round((value - r.min) / r.step);
  return Math.max(r.min, Math.min(r.max, Number((r.min + steps * r.step).toFixed(6))));
}

export class CameraEdits {
  private edits = new Map<number, Map<Numeric, { base: number; value: number }>>();
  previous = camxPreset() === 5 ? 6 : 5;
  get active() { return camxPreset(); }
  count(i = this.active) { return this.edits.get(i)?.size ?? 0; }
  original(r: Numeric) { return this.edits.get(this.active)?.get(r)?.base; }

  select(i: number) {
    if (!CAMX_PRESETS[i]) return;
    if (i !== this.active) {
      this.previous = this.active;
      applyCamxPreset(i);
      for (const [r, edit] of this.edits.get(i) ?? []) r.set(edit.value);
    }
    enable.set(1);
  }

  change(r: Numeric, value: number) {
    const base = this.original(r) ?? r.get();
    r.set(value);
    if (!this.edits.has(this.active)) this.edits.set(this.active, new Map());
    const edits = this.edits.get(this.active)!;
    if (base === r.get()) edits.delete(r);
    else edits.set(r, { base, value: r.get() });
  }

  reset() {
    this.edits.delete(this.active);
    applyCamxPreset(this.active);
  }
}

/** The camera lab owns the number keys for changing species. A player's binding always wins. */
export function cameraKey(code: string, bindings: KeyBindings, lab: boolean, previous: number): number | null {
  if (Object.values(bindings).some((keys) => keys.includes(code))) return null;
  if (code === 'KeyC') return previous;
  if (lab || !/^Digit[0-9]$/.test(code)) return null;
  const i = Number(code.slice(-1));
  return CAMX_PRESETS[i] ? i : null;
}

function toggle(name: string, change: () => void) {
  const el = btn('', change, 'tune-switch', { role: 'switch', 'aria-label': name });
  return { el, show(on: boolean) { el.setAttribute('aria-checked', String(on)); el.textContent = on ? 'On' : 'Off'; } };
}

/** Keep the focused control mounted when switching presets. A number can be typed or nudged
 *  with its arrow keys. Commit partial text on blur, and never write NaN to the rig. */
function dial(r: TestingRow, camera?: CameraEdits, update?: (editing: boolean) => void) {
  const name = `${r.group}: ${r.label}`;
  const help = h('small', { class: 'tune-help' }, r.help);
  const caption = h('strong', {}, r.label.replace(/ on$| \(1\) \/ .+\(0\)$/g, ''));
  const line = h('div', { class: 'tune-line' }, caption);
  const root = h('div', { class: 'tune-dial' }, line);
  let sync: () => void;
  if (r.kind === 'colour') {
    const color = h('input', { type: 'color', 'aria-label': name }) as HTMLInputElement;
    const reset = btn('Team colour', () => { r.set(''); sync(); }, 'tune-btn');
    color.oninput = () => { r.set(color.value); sync(); };
    line.append(color, reset);
    sync = () => { color.value = r.get() || '#8cf2ff'; };
  } else {
    const change = (v: number, editing = false) => {
      if (camera) camera.change(r, v); else r.set(v);
      sync();
      update?.(editing);
    };
    const reset = btn('↶', () => {
      const base = camera?.original(r);
      if (base !== undefined) change(base);
    }, 'tune-undo', { 'aria-label': 'Reset ' + name }) as HTMLButtonElement;
    if (camera) line.append(reset);
    let show: () => void;
    if (r.step === 1 && r.min === 0 && r.max === 1) {
      const control = toggle(name, () => change(1 - r.get()));
      line.append(control.el);
      show = () => control.show(!!r.get());
    } else {
      const attrs = { min: r.min, max: r.max, step: r.step };
      const slider = h('input', { type: 'range', ...attrs, 'aria-label': name, title: r.help }) as HTMLInputElement;
      const field = h('input', { type: 'number', ...attrs, 'aria-label': name + ' value', inputmode: 'decimal' }) as HTMLInputElement;
      slider.oninput = () => change(slider.valueAsNumber, true);
      slider.onchange = () => update?.(false);
      field.onblur = () => {
        if (Number.isFinite(field.valueAsNumber)) change(dialValue(r, field.valueAsNumber));
        else { sync(); update?.(false); }
      };
      field.onkeydown = (e) => { if (e.key === 'Enter') field.blur(); };
      field.oninput = () => {
        if (field.validity.valid && Number.isFinite(field.valueAsNumber)) change(field.valueAsNumber, true);
      };
      line.append(field);
      root.append(slider);
      show = () => {
        slider.value = String(r.get());
        if (document.activeElement !== field) field.value = slider.value;
      };
    }
    sync = () => {
      show();
      const original = camera?.original(r);
      reset.hidden = reset.disabled = original === undefined;
      if (!reset.hidden) reset.title = 'Restore ' + original;
      root.classList.toggle('changed', !reset.hidden);
    };
  }
  root.append(help);
  sync();
  return { root, sync };
}

const tabs = ['Camera', 'Picture', 'Run'] as const;
type Tab = typeof tabs[number];

export class TuningPanel {
  private camera = new CameraEdits();
  private tab: Tab = 'Camera';
  private panes = { Camera: h('div', {}), Picture: h('div', {}), Run: h('div', {}) };
  private sync = () => {};
  private toast = h('div', { class: 'preset-toast hidden', role: 'status' });
  private timeout?: number;

  constructor(private root: HTMLElement, close: () => void, private lab: boolean) {
    root.setAttribute('aria-label', 'Live tuning');
    root.setAttribute('role', 'region');
    const nav = h('div', { class: 'tune-tabs', role: 'group', 'aria-label': 'Settings category' });
    const buttons = tabs.map((name) => btn(name, () => this.show(name), 'tune-btn'));
    const exit = btn('×', close, 'tune-close', { 'aria-label': 'Close tuning', title: 'Close tuning' });
    nav.append(...buttons, exit);
    root.append(nav, ...Object.values(this.panes));
    // Let native controls use arrows and Space without moving or firing in the game.
    root.onkeydown = (e) => e.stopPropagation();
    root.after(this.toast);
  }

  private show(tab: Tab) {
    this.tab = tab;
    tabs.forEach((name, i) => {
      this.panes[name].hidden = name !== tab;
      this.root.firstElementChild!.children[i].setAttribute('aria-pressed', String(name === tab));
    });
  }

  open(run: HTMLElement) {
    if (!this.panes.Camera.childElementCount) {
      this.buildCamera();
      const picture = this.panes.Picture;
      picture.className = 'tune-scroll';
      let group = '';
      for (const r of pictureRows) {
        if (r.group !== group) { group = r.group; picture.append(h('h4', {}, group)); }
        picture.append(dial(r).root);
      }
      this.panes.Run.className = 'tune-scroll';
    }
    this.panes.Run.replaceChildren(run);
    this.show(this.tab);
    this.sync();
    this.toast.classList.add('hidden');
  }

  shortcut(e: KeyboardEvent, bindings: KeyBindings): boolean {
    if (!CAMX.on || e.repeat || e.metaKey || e.altKey || e.ctrlKey || e.isComposing) return false;
    const t = e.target as HTMLElement | null;
    if (t?.matches?.('textarea,select,input:not([type=range]),[contenteditable=true]')) return false;
    const i = cameraKey(e.code, bindings, this.lab, this.camera.previous);
    if (i === null) return false;
    this.choose(i);
    return true;
  }

  private choose(i: number) {
    this.camera.select(i);
    if (!this.root.classList.contains('hidden')) {
      this.sync();
      if (this.tab === 'Camera') return;
    }
    this.toast.textContent = `${i} · ${CAMX_PRESETS[i].name}${this.camera.count() ? ' · Edited' : ''}`;
    this.toast.classList.remove('hidden');
    window.clearTimeout(this.timeout);
    this.timeout = window.setTimeout(() => this.toast.classList.add('hidden'), 1400);
  }

  private buildCamera() {
    const pane = this.panes.Camera, camera = this.camera;
    pane.className = 'tune-camera';
    const master = toggle(enable.label, () => { enable.set(1 - enable.get()); this.sync(); });
    const name = h('strong', { 'aria-live': 'polite' });
    const strip = h('div', { class: 'tune-presets', role: 'group', 'aria-label': preset.label });
    const choices = CAMX_PRESETS.map((p, i) => {
      const label = p.name.replace(' at eye height', '').replace('Balanced centred', 'Centred').replace('tight + swap', 'swap');
      return btn([h('b', {}, String(i)), label], () => this.choose(i), 'tune-choice', { title: p.name, 'aria-label': `${i} ${p.name}` });
    });
    const last = h('span');
    const compare = btn([h('b', {}, 'C'), last], () => this.choose(camera.previous), 'tune-choice compare', { title: 'Switch between the last two presets' });
    strip.append(choices[0], compare, ...choices.slice(1));
    const search = h('input', { type: 'search', placeholder: 'Find a setting', 'aria-label': 'Find a camera setting' }) as HTMLInputElement;
    const reset = btn('Reset edits', () => { camera.reset(); this.sync(); }, 'tune-btn') as HTMLButtonElement;
    const list = h('div', { class: 'tune-scroll' });
    const changes = btn('Edited', () => { editedOnly = !editedOnly; filter(); list.scrollTop = 0; }, 'tune-btn');
    const tips = btn('Tips', () => {
      tips.setAttribute('aria-pressed', String(!list.classList.toggle('compact')));
    }, 'tune-btn', { 'aria-pressed': 'true', title: 'Show explanations below each setting' });
    const bar = h('div', { class: 'tune-filter' }, search, changes, tips, reset);
    const header = h('div', { class: 'tune-camera-head' },
      h('div', { class: 'tune-line' }, name, master.el), strip,
      h('small', { class: 'tune-note' }, this.lab ? 'C swaps views. Number keys change Pokémon in the lab.' : 'In play, press 0–6 to pick or C to swap views.'),
      bar);
    pane.append(header, list);
    let editedOnly = false;
    const groups = new Map<string, HTMLDetailsElement>();
    const items = cameraRows.map((r) => {
      let group = groups.get(r.group);
      if (!group) {
        const heading = r.group === 'Camera' ? 'Basics' : r.group.slice('Camera: '.length);
        group = h('details', { open: groups.size < 2 }, h('summary', {}, heading[0].toUpperCase() + heading.slice(1))) as HTMLDetailsElement;
        groups.set(r.group, group);
        list.append(group);
      }
      const control = dial(r, camera, (editing) => {
        status();
        // An intermediate digit can equal the preset value. Leave the field in place until blur.
        if (editedOnly && !editing) filter();
      });
      group.append(control.root);
      return { ...control, r, text: searchText(r.label + ' ' + r.group) };
    });
    const empty = h('p', { class: 'tune-empty' });
    list.append(empty, h('small', { class: 'tune-note' }, 'Edits stay with each preset until you reload.'));
    const filter = () => {
      const query = searchText(search.value);
      const showing = new Set<string>();
      for (const { root, r, text } of items) {
        root.hidden = !text.includes(query) || (editedOnly && camera.original(r) === undefined);
        if (!root.hidden) showing.add(r.group);
      }
      for (const [key, group] of groups) {
        group.hidden = !showing.has(key);
        if (!group.hidden && (query || editedOnly)) group.open = true;
      }
      changes.setAttribute('aria-pressed', String(editedOnly));
      empty.hidden = !!showing.size;
      empty.textContent = editedOnly ? 'No matching edits. Turn off Edited to see all settings.' : 'No settings found. Try a shorter name.';
    };
    search.oninput = () => { filter(); list.scrollTop = 0; };
    const status = () => {
      const i = camera.active;
      const title = CAMX.on ? `${i} · ${CAMX_PRESETS[i].name}` : 'Game camera · Pick a preset';
      if (name.textContent !== title) name.textContent = title;
      master.show(CAMX.on);
      last.textContent = 'Swap to ' + camera.previous;
      choices.forEach((button, j) => {
        button.setAttribute('aria-pressed', String(CAMX.on && i === j));
        button.classList.toggle('edited', camera.count(j) > 0);
      });
      reset.disabled = !camera.count();
      reset.title = 'Restore preset ' + i;
      changes.textContent = 'Edited ' + camera.count();
      list.hidden = bar.hidden = !CAMX.on;
    };
    this.sync = () => { for (const item of items) item.sync(); status(); filter(); };
  }
}
