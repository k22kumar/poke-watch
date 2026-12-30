// Live testing only. Edits belong to one preset for the lifetime of the page. Leave the built-in
// values, saved settings and the simulation alone when comparing cameras.
import { CAMX, CAMX_PRESETS, CAMX_ROWS, applyCamxPreset, applyCamxValues, camxDiff, camxPreset, camxQuery, camxShareFrom, type CamxValue } from '../rules/camx';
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
  /** the active preset's edits, in the panel's order */
  list() {
    const edits = this.edits.get(this.active);
    return cameraRows.flatMap((r) => { const e = edits?.get(r); return e ? [{ label: r.label, ...e }] : []; });
  }

  constructor() {
    // values a link set at load (`?cam=`) count as edits of its preset
    const diff = camxDiff(this.active);
    if (diff.length) { applyCamxPreset(this.active); this.adopt(diff); }
  }

  /** set shared values over the active preset and record each row they move as an edit (snapped to the row's range) */
  private adopt(values: readonly CamxValue[]) {
    const before = cameraRows.map((r) => r.get());
    applyCamxValues(values);
    // every row is written back through its own setter: a switch held as a number (`conceal`, `wall.swap`) becomes 0 or
    // 1, and a number off its row's range or step is snapped, even where the row reads the same (preset values are on
    // the rows' grid, so they do not move)
    cameraRows.forEach((r, i) => {
      r.set(dialValue(r, r.get()));
      if (r.get() !== before[i]) this.record(r, before[i]);
    });
  }

  /** load a shared camera: its preset fresh, then its values as edits. Earlier edits of that preset are replaced */
  load(preset: number, values: readonly CamxValue[]) {
    if (preset !== this.active) this.previous = this.active;
    this.edits.delete(preset);
    applyCamxPreset(preset);
    this.adopt(values);
    enable.set(1);
  }

  private record(r: Numeric, base: number) {
    if (!this.edits.has(this.active)) this.edits.set(this.active, new Map());
    const edits = this.edits.get(this.active)!;
    if (base === r.get()) edits.delete(r);
    else edits.set(r, { base, value: r.get() });
  }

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
    this.record(r, base);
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

/** A tester's report: the camera in words, their notes, and a link that opens the same camera. Plain text, so it pastes
 *  into any chat */
export function cameraReport(o: {
  /** null: the experiment camera is off (the game's camera) */
  preset: number | null; edits: { label: string; base: number; value: number }[]; species?: string; notes: string; link: string;
}): string {
  const n = o.edits.length;
  const lines = [o.preset === null ? 'Camera: the game\'s camera (experiment camera off)'
    : `Camera: ${o.preset} · ${CAMX_PRESETS[o.preset].name}${n ? `, ${n} change${n > 1 ? 's' : ''}` : ', no changes'}`];
  for (const e of o.edits) lines.push(`  ${e.label}: ${e.base} → ${e.value}`);
  if (o.species) lines.push(`Pokémon: ${o.species}`);
  if (o.notes.trim()) lines.push(`Notes: ${o.notes.trim()}`);
  lines.push(`Open it: ${o.link}`);
  return lines.join('\n');
}

/** `search` with the shared camera's parameters put in place of the old ones (none when the experiment is off) */
export function cameraSearch(search: string, camera: string | null, species?: string): string {
  const q = new URLSearchParams(search);
  for (const k of ['camx', 'campreset', 'cam']) q.delete(k);
  if (species) q.set('species', species);
  let out = q.toString().replace(/%3A/gi, ':').replace(/%2C/gi, ',');
  if (camera) out += (out ? '&' : '') + camera;
  return out ? '?' + out : '';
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
  private urlTimer?: number;

  /** `species`: the Pokémon played now, for the report and its link. `values`: the live values on screen */
  constructor(private root: HTMLElement, close: () => void, private lab: boolean,
    private species: () => { id: string; name: string } | undefined = () => undefined,
    private values?: { on(): boolean; toggle(): void }) {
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

  /** Keep the address bar on the camera in use, so a reload keeps it and the address is a link to it. Waits until the
   *  dials rest: browsers throttle frequent address changes */
  private remember() {
    window.clearTimeout(this.urlTimer);
    this.urlTimer = window.setTimeout(() => {
      const search = cameraSearch(location.search, CAMX.on ? camxQuery(this.camera.active) : null);
      if (search !== location.search) history.replaceState(history.state, '', location.pathname + search + location.hash);
    }, 400);
  }

  /** the tester's report for the camera in use, with a link that opens the same camera as the same Pokémon */
  report(notes = '') {
    const sp = this.species(), on = CAMX.on;
    const link = location.origin + location.pathname + cameraSearch('go=1', on ? camxQuery(this.camera.active) : null, sp?.id);
    return cameraReport({ preset: on ? this.camera.active : null, edits: on ? this.camera.list() : [], species: sp?.name, notes, link });
  }

  private choose(i: number) {
    this.camera.select(i);
    this.remember();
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
    // Share: copy a report with notes and a link, or load one a friend sent
    const notes = h('textarea', { rows: 2, placeholder: 'Notes (optional): what felt good or bad, which Pokémon, where', 'aria-label': 'Notes for your report' }) as HTMLTextAreaElement;
    const said = h('small', { class: 'tune-note', role: 'status', 'aria-live': 'polite' });
    const manual = h('textarea', { rows: 5, readonly: true, hidden: true, 'aria-label': 'Your report' }) as HTMLTextAreaElement;
    const copy = btn('Copy report', () => {
      const text = this.report(notes.value);
      const fallback = () => {
        manual.value = text; manual.hidden = false; manual.focus(); manual.select();
        said.textContent = 'Copy this text (Ctrl+C or ⌘C) and send it.';
      };
      manual.hidden = true;
      if (!navigator.clipboard?.writeText) { fallback(); return; }
      navigator.clipboard.writeText(text).then(() => { said.textContent = 'Copied. Paste it into a message.'; }, fallback);
    }, 'tune-btn tune-main');
    const paste = h('input', { type: 'text', placeholder: 'Paste a report or link', 'aria-label': 'Paste a camera report or link' }) as HTMLInputElement;
    const load = btn('Load', () => {
      const got = camxShareFrom(paste.value);
      if (!got) { said.textContent = 'No camera found. Paste the whole report or its link.'; return; }
      camera.load(got.preset ?? camera.active, got.values);
      this.sync(); this.remember();
      const sp = got.species && got.species !== this.species()?.id ? ` It was made with ${got.species}: Run → Play as to match.` : '';
      said.textContent = `Loaded ${camera.active} · ${CAMX_PRESETS[camera.active].name}, ${camera.count()} change${camera.count() === 1 ? '' : 's'}.${sp}`;
      paste.value = '';
    }, 'tune-btn');
    paste.onkeydown = (e) => { if (e.key === 'Enter') load.click(); };
    const share = h('div', { class: 'tune-share', hidden: true },
      notes, h('div', { class: 'tune-line' }, copy, paste, load), manual, said);
    const shareBtn = btn('Share', () => {
      share.hidden = !share.hidden;
      shareBtn.setAttribute('aria-pressed', String(!share.hidden));
      said.textContent = ''; manual.hidden = true;
      if (!share.hidden) notes.focus();
    }, 'tune-btn', { 'aria-pressed': 'false', title: 'Copy your camera for a friend, or load theirs' });
    const V = this.values;
    const valuesBtn = V && btn('Values', () => {
      V.toggle();
      valuesBtn!.setAttribute('aria-pressed', String(V.on()));
    }, 'tune-btn', { 'aria-pressed': String(V.on()), title: 'Show the camera\'s live numbers on screen while you play' });
    const header = h('div', { class: 'tune-camera-head' },
      h('div', { class: 'tune-line' }, name, ...(valuesBtn ? [valuesBtn] : []), shareBtn, master.el), strip, share,
      h('small', { class: 'tune-note' }, this.lab ? 'C swaps views. Number keys change Pokémon in the lab.' : 'In play, press 0–9 to pick or C to swap views.'),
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
      this.remember();
    };
    this.sync = () => { for (const item of items) item.sync(); status(); filter(); };
  }
}
