// The move lab on the page (task ML; docs/LAB.md), under `npm run dev` only: the "Lab" tab of the testing panel, the line at the top of the
// screen that says which version is on, the key for the other version, and the try file, read again when it is saved. main.ts builds one only
// when the dev server sets `__LAB__`; the build fails when a page for players holds it (scripts/lib/threebundle.mjs assertNoLab).
import { Bench } from '../lab/bench';
import { FOE_CHOICES, READY_TRIES, foesOf, type FoeChoice } from '../lab/data';
import { BUTTONS, errorText, nameOf, type Which } from '../lab/try';
import { MOVE_BY_KEY } from '../rules/moves';
import { SPECIES_BY_ID } from '../rules/species';
import type { SimContext } from '../sim/types';
import { onLabTry } from './balancelive';
import { btn, h } from './dom';

/** the key for the other version: no action of the game has it (input/bindings.ts) */
export const FLIP_KEY = 'KeyC';
const BUTTON_NAMES = ['Left mouse', 'Right mouse', 'R'];
const FOE_NAMES: Record<FoeChoice, string> = { none: 'None', shooters: 'Two shooters', chargers: 'Two chargers', both: 'Shooters and chargers' };

export interface MoveLabHooks {
  /** a run is on, nothing waits, no menu or panel is open and it is not paused: a fight can start */
  free(): boolean;
  /** the same run from its start (mode and seed), as `species` (null: the same Pokémon) */
  restart(species: string | null): boolean;
  ctx(): SimContext | null;
}

export class MoveLab {
  readonly bench = new Bench();
  /** the try file was read once (or there is none) */
  readonly ready: Promise<void>;
  private line = h('div', { role: 'status', style: 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:11;max-width:min(760px,90vw);padding:5px 12px;border-radius:8px;background:rgba(14,18,30,.82);color:#f4f6fa;font:600 14px/1.45 system-ui,sans-serif;text-align:center;white-space:pre-wrap;pointer-events:none;display:none' });
  private shown = '';

  constructor(private hooks: MoveLabHooks) {
    document.body.append(this.line);
    window.addEventListener('keydown', (e) => {
      if (e.code !== FLIP_KEY || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !hooks.free()) return;
      if (this.bench.flip()) e.preventDefault();
    });
    this.ready = new Promise((done) => {
      onLabTry(async ({ text, error }) => {
        let source: unknown, wrong = error;
        // null: the file exports nothing. undefined: there is no file
        if (text && !wrong) try { source = await load(text) ?? null; } catch (e) { wrong = errorText(e); }
        this.bench.file(source, wrong);
        this.draw();
        done();
      });
    });
  }

  /** start the fight that is due, when one can start; true: it did */
  update(): boolean {
    this.draw();
    if (!this.bench.due || !this.hooks.free()) return false;
    const want = this.bench.species;
    this.bench.due = false;
    if (!(want && want !== this.hooks.ctx()?.player.species.id && this.hooks.restart(want)) && !this.hooks.restart(null)) return false;
    this.draw();
    return true;
  }

  /** the species that this fight adds to the match, for its art */
  shows(): string[] { return foesOf(this.bench.foes).map((r) => r.species); }

  private draw() {
    const { tri, trouble, which, foes, picks } = this.bench, name = (w: Which) => `${w === which ? '▶ ' : ''}${w}: ${nameOf(tri!, w)}`;
    const on = [
      tri ? (tri.B ? `${name('A')}     ${name('B')}     C: the other version` : name('A')) : '',
      tri ? '' : picks.flatMap((k, i) => (k ? [`${BUTTON_NAMES[i]}: ${MOVE_BY_KEY[k].name}`] : [])).join('   '),
      foes === 'none' ? '' : `Against: ${FOE_NAMES[foes].toLowerCase()}`,
      trouble && `⚠ ${trouble}${!tri ? '' : this.bench.broke ? '\nThe move goes on without its code.' : '\nThe last version that worked is on.'}`,
    ].filter(Boolean).join('\n');
    const text = this.hooks.ctx() || trouble ? on : '';
    if (text === this.shown) return;
    this.shown = text;
    this.line.textContent = text;
    this.line.style.display = text ? 'block' : 'none';
    this.line.style.boxShadow = trouble ? '0 0 0 2px #ff8a6b' : 'none';
  }

  /** the testing panel's "Lab" tab, as the choices are now */
  pane(): HTMLElement {
    const el = h('div', {}), again = () => { el.replaceChildren(...this.rows(again)); this.draw(); };
    again();
    return el;
  }

  private rows(again: () => void): HTMLElement[] {
    const B = this.bench, M = this.hooks.ctx()?.player.moves ?? [];
    const row = (name: string, ...kids: HTMLElement[]) => h('div', { class: 'tune-dial' }, h('div', { class: 'tune-line' }, h('strong', {}, name), ...kids));
    const note = (text: string) => h('small', { class: 'tune-note' }, text);
    const select = (label: string, options: readonly (readonly [string, string])[], now: string, pick: (v: string) => void) => {
      const s = h('select', { 'aria-label': label, style: 'max-width:215px' }, ...options.map(([v, text]) => h('option', { value: v, selected: v === now }, text))) as HTMLSelectElement;
      s.onchange = () => { pick(s.value); again(); };
      return s;
    };
    const moves = h('datalist', { id: 'lab-moves' }, ...choices().map((c) => h('option', { value: c })));
    const buttons = BUTTONS.map((_, i) => {
      const field = h('input', { type: 'search', list: 'lab-moves', 'aria-label': `Move on ${BUTTON_NAMES[i]}`, value: label(B.picks[i]), placeholder: M[i]?.spec.name ?? 'No move', style: 'width:190px' }) as HTMLInputElement;
      field.onchange = () => {
        const key = keyOf(field.value);
        if (key === undefined) { field.setCustomValidity('There is no such move'); field.reportValidity(); return; }
        B.pick(i, key); again();
      };
      field.oninput = () => field.setCustomValidity('');
      return row(BUTTON_NAMES[i], field);
    });
    const tries: [string, string][] = [['', 'None'], ...(B.from === 'file' ? [['file', `File: ${B.tri!.title}`] as [string, string]] : []), ...READY_TRIES.map((t) => [t.id, t.title] as [string, string])];
    const ready = READY_TRIES.find((t) => t.id === B.from);
    const version = (w: Which) => btn(`${w}: ${nameOf(B.tri!, w)}`, () => { if (B.which !== w) B.flip(); again(); }, 'tune-btn', { 'aria-pressed': String(B.which === w) });
    return [
      moves,
      h('h4', {}, 'Moves'), ...buttons, note('Any move on any button: type a part of its name and pick it. Empty gives the Pokémon\'s own move back.'),
      h('h4', {}, 'Versions'),
      row('Try', select('Try', tries, B.from, (v) => { const t = READY_TRIES.find((q) => q.id === v); if (t) B.take(t, t.id); else B.off(); })),
      ...(B.tri ? [h('div', { class: 'tune-filter' }, version('A'), ...(B.tri.B ? [version('B')] : []))] : []),
      note(ready ? `${SPECIES_BY_ID[ready.species!].name}. Version B: ${ready.says}` : 'A try file (lab/try.mjs) is on as soon as it is saved. In play, C starts the same fight with the other version.'),
      h('h4', {}, 'Opponents that hit back'),
      row('Opponents', select('Opponents', FOE_CHOICES.map((c) => [c, FOE_NAMES[c]] as const), B.foes, (v) => B.opponents(v as FoeChoice))),
      note('The fight starts again with these choices when you close this panel.'),
    ];
  }
}

/** a move as the picker writes it; two moves can share a name, so the key stands behind it */
const label = (key: string | null) => (key ? `${MOVE_BY_KEY[key].name} (${key})` : '');
const choices = () => Object.keys(MOVE_BY_KEY).map(label).sort();
/** what the picker's text means: a move's key, null for an empty field, undefined for no move */
function keyOf(text: string): string | null | undefined {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  return Object.keys(MOVE_BY_KEY).find((k) => [k, label(k).toLowerCase(), MOVE_BY_KEY[k].name.toLowerCase()].includes(t));
}

/** what the try file exports. The name keeps the file's line in an error */
async function load(text: string): Promise<unknown> {
  const url = URL.createObjectURL(new Blob([`${text}\n//# sourceURL=lab/try.mjs`], { type: 'text/javascript' }));
  try { return (await import(url)).default; } finally { URL.revokeObjectURL(url); }
}
