// Live testing only. The camera's edits last for the lifetime of the page (and travel in the address and in a shared
// link); the shipped values, the saved settings and the simulation are left alone.
import { CAMERA_ROWS, applyCameraValues, cameraDiff, cameraQuery, cameraShareFrom, resetCamera, type CameraValue } from '../rules/camera';
import { HUD_ROWS } from '../rules/hud';
import { TESTING_ROWS, type TestingRow } from '../rules/picture';
import { AIM_ROWS } from '../rules/aimtrial';
import { hitRows } from '../rules/hittrial';
import { h, btn } from './dom';

type Numeric = Extract<TestingRow, { kind: 'number' }>;
const cameraRows: readonly Numeric[] = CAMERA_ROWS;
const pictureRows = [...AIM_ROWS, ...TESTING_ROWS.filter((r) => r.kind === 'colour' || !cameraRows.includes(r))];
const searchText = (s: string) => s.toLowerCase().trim().replace(/center(ed)?/g, (_, ed) => ed ? 'centred' : 'centre')
  .replace(/\bfov\b/g, 'field of view');

export function dialValue(r: Numeric, value: number) {
  const steps = Math.round((value - r.min) / r.step);
  return Math.max(r.min, Math.min(r.max, Number((r.min + steps * r.step).toFixed(6))));
}

/** The changes made to the game's camera on this page: each moved row with its shipped value */
export class CameraEdits {
  private edits = new Map<Numeric, { base: number; value: number }>();
  count() { return this.edits.size; }
  /** the row's shipped value while it is changed */
  original(r: Numeric) { return this.edits.get(r)?.base; }
  /** the edits, in the panel's order */
  list() { return cameraRows.flatMap((r) => { const e = this.edits.get(r); return e ? [{ label: r.label, ...e }] : []; }); }

  constructor() {
    // values a link set at load (`?cam=`) count as edits
    const diff = cameraDiff();
    if (diff.length) this.load(diff);
  }

  /** load a shared camera: the shipped camera, then its values as edits (snapped to their rows' ranges). Earlier edits
   *  are replaced */
  load(values: readonly CameraValue[]) {
    this.reset();
    const before = cameraRows.map((r) => r.get());
    applyCameraValues(values);
    // every row is written back through its own setter: a switch held as a number (`conceal`) becomes 0 or 1, and a number
    // off its row's range or step is snapped, even where the row reads the same (the shipped values are on the rows' grid,
    // so they do not move)
    cameraRows.forEach((r, i) => {
      r.set(dialValue(r, r.get()));
      if (r.get() !== before[i]) this.record(r, before[i]);
    });
  }

  private record(r: Numeric, base: number) {
    if (base === r.get()) this.edits.delete(r);
    else this.edits.set(r, { base, value: r.get() });
  }

  change(r: Numeric, value: number) {
    const base = this.original(r) ?? r.get();
    r.set(value);
    this.record(r, base);
  }

  reset() { this.edits.clear(); resetCamera(); }
}

/** A tester's report: the camera in words, their notes, and a link that opens the same camera. Plain text, so it pastes
 *  into any chat */
export function cameraReport(o: {
  edits: { label: string; base: number; value: number }[]; species?: string; notes: string; link: string;
}): string {
  const n = o.edits.length;
  const lines = [`Camera: the game's camera, ${n ? `${n} change${n > 1 ? 's' : ''}` : 'no changes'}`];
  for (const e of o.edits) lines.push(`  ${e.label}: ${e.base} → ${e.value}`);
  if (o.species) lines.push(`Pokémon: ${o.species}`);
  if (o.notes.trim()) lines.push(`Notes: ${o.notes.trim()}`);
  lines.push(`Open it: ${o.link}`);
  return lines.join('\n');
}

/** `search` with the camera's changed values (`camera`: rules/camera.ts cameraQuery, empty for the shipped camera) in
 *  place of the old ones; the retired `camx` and `campreset` go too */
export function cameraSearch(search: string, camera: string, species?: string): string {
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

/** Keep the focused control mounted when the camera is reset or loaded. A number can be typed or nudged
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
    const reset = btn(r.clear ?? 'Team colour', () => { r.set(''); sync(); }, 'tune-btn');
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

const TABS = ['Camera', 'Picture', 'HUD', 'Run'] as const;
type Tab = typeof TABS[number] | 'Lab';

export class TuningPanel {
  private camera = new CameraEdits();
  private tab: Tab = 'Camera';
  private tabs: readonly Tab[];
  private panes = { Camera: h('div', {}), Picture: h('div', {}), HUD: h('div', {}), Run: h('div', {}), Lab: h('div', {}) };
  private sync = () => {};
  private urlTimer?: number;

  /** `species`: the Pokémon played now, for the report and its link. `values`: the live values on screen. `lab`: the move lab's tab, made anew
   *  each time the panel opens (docs/LAB.md; under `npm run dev` only) */
  constructor(private root: HTMLElement, close: () => void,
    private species: () => { id: string; name: string } | undefined = () => undefined,
    private values?: { on(): boolean; toggle(): void },
    private lab?: () => HTMLElement) {
    this.tabs = lab ? [...TABS, 'Lab'] : TABS;
    root.setAttribute('aria-label', 'Live tuning');
    root.setAttribute('role', 'region');
    const nav = h('div', { class: 'tune-tabs', role: 'group', 'aria-label': 'Settings category' });
    const buttons = this.tabs.map((name) => btn(name, () => this.show(name), 'tune-btn'));
    const exit = btn('×', close, 'tune-close', { 'aria-label': 'Close tuning', title: 'Close tuning' });
    nav.append(...buttons, exit);
    root.append(nav, ...this.tabs.map((name) => this.panes[name]));
    // Let native controls use arrows and Space without moving or firing in the game.
    root.onkeydown = (e) => e.stopPropagation();
  }

  private show(tab: Tab) {
    this.tab = tab;
    this.tabs.forEach((name, i) => {
      this.panes[name].hidden = name !== tab;
      this.root.firstElementChild!.children[i].setAttribute('aria-pressed', String(name === tab));
    });
  }

  open(run: HTMLElement) {
    if (!this.panes.Camera.childElementCount) {
      this.buildCamera();
      for (const [pane, rows] of [[this.panes.Picture, [...hitRows(), ...pictureRows]], [this.panes.HUD, HUD_ROWS]] as const) {
        pane.className = 'tune-scroll';
        let group = '';
        for (const r of rows) {
          if (r.group !== group) { group = r.group; pane.append(h('h4', {}, group)); }
          pane.append(dial(r).root);
        }
      }
      this.panes.Run.className = this.panes.Lab.className = 'tune-scroll';
    }
    this.panes.Run.replaceChildren(run);
    if (this.lab) this.panes.Lab.replaceChildren(this.lab());
    this.show(this.tab);
    this.sync();
  }

  /** Keep the address bar on the camera in use, so a reload keeps it and the address is a link to it. Waits until the
   *  dials rest: browsers throttle frequent address changes */
  private remember() {
    window.clearTimeout(this.urlTimer);
    this.urlTimer = window.setTimeout(() => {
      const search = cameraSearch(location.search, cameraQuery());
      if (search !== location.search) history.replaceState(history.state, '', location.pathname + search + location.hash);
    }, 400);
  }

  /** the tester's report for the camera in use, with a link that opens the same camera as the same Pokémon */
  report(notes = '') {
    const sp = this.species();
    const link = location.origin + location.pathname + cameraSearch('go=1', cameraQuery(), sp?.id);
    return cameraReport({ edits: this.camera.list(), species: sp?.name, notes, link });
  }

  private buildCamera() {
    const pane = this.panes.Camera, camera = this.camera;
    pane.className = 'tune-camera';
    const name = h('strong', {}, 'The game\'s camera');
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
      const got = cameraShareFrom(paste.value);
      if (!got) { said.textContent = 'No camera found. Paste the whole report or its link.'; return; }
      camera.load(got.values);
      this.sync(); this.remember();
      const sp = got.species && got.species !== this.species()?.id ? ` It was made with ${got.species}: Run → Play as to match.` : '';
      said.textContent = `Loaded: ${camera.count()} change${camera.count() === 1 ? '' : 's'} to the game's camera.${sp}`;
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
      h('div', { class: 'tune-line' }, name, ...(valuesBtn ? [valuesBtn] : []), shareBtn), share,
      bar);
    pane.append(header, list);
    let editedOnly = false;
    const groups = new Map<string, HTMLDetailsElement>();
    const items = cameraRows.map((r) => {
      let group = groups.get(r.group);
      if (!group) {
        const heading = r.group === 'Camera' ? 'Basics' : r.group.slice('Camera: '.length);
        group = h('details', { open: groups.size < 3 }, h('summary', {}, heading[0].toUpperCase() + heading.slice(1))) as HTMLDetailsElement;
        groups.set(r.group, group);
        list.append(group);
      }
      const control = dial(r, camera, (editing) => {
        status();
        // An intermediate digit can equal the shipped value. Leave the field in place until blur.
        if (editedOnly && !editing) filter();
      });
      group.append(control.root);
      return { ...control, r, text: searchText(r.label + ' ' + r.group) };
    });
    const empty = h('p', { class: 'tune-empty' });
    list.append(empty, h('small', { class: 'tune-note' }, 'Your changes stay in the page\'s address. Reset edits puts the game\'s camera back.'));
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
      reset.disabled = !camera.count();
      reset.title = 'Put the game\'s camera back';
      changes.textContent = 'Edited ' + camera.count();
      this.remember();
    };
    this.sync = () => { for (const item of items) item.sync(); status(); filter(); };
  }
}
