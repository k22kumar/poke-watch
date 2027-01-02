// A try of the move lab (task ML; docs/LAB.md): versions A and B of a move. What a try may hold, the check that names a mistake in plain
// words, and how a version becomes the spec that a slot casts. The simulation is not changed: a version is the game's own compiled move
// with other numbers, and quick code is a function beside the kind's own cast.
import { clamp } from '../core/util';
import { nearest } from '../rules/balancefile';
import { compileCaps, type Cap, type CapVerb } from '../rules/capabilities';
import { defaultRules, type Rules } from '../rules/defaults';
import { ELEMENTS } from '../rules/elements';
import { MOVE_BY_KEY, archetypeOverrides, type MoveData } from '../rules/moves';
import { SPECIES_BY_ID } from '../rules/species';
import { AILMENTS } from '../sim/combat';
import { ARCHETYPES, compileMove } from '../sim/moves';
import type { MoveSpec, SimContext } from '../sim/types';
import { FOE_CHOICES, type FoeChoice } from './data';
import type { Kit } from './kit';

/** the buttons a move can sit on, in slot order */
export const BUTTONS = ['left', 'right', 'R'] as const;
export type Button = typeof BUTTONS[number];

/** the numbers of a move that a version may set or multiply, each with its least value (what each one does: docs/LAB.md) */
export const NUMBERS = {
  dmg: 0, cd: 0, range: 0.1, speed: 0.1, count: 1, radius: 0.01, pierce: -1, duration: 0.01, knock: 0, tick: 0.02, ailmentChance: 0, drain: 0,
  spread: 0, coatDepth: 0, selfRoot: 0, landHeat: 0, bramble: 0, ccT: 0, trailHeat: 0,
} as const satisfies Partial<Record<keyof MoveSpec, number>>;
/** the most of a number that the simulation's pools or codes can take; the other numbers have no limit */
const MOST: Partial<Record<keyof typeof NUMBERS, number>> = { count: 60, pierce: 60, coatDepth: 2, trailHeat: 40 };
const WHOLE = ['count', 'pierce', 'coatDepth'];
const SWITCHES = ['fixedPierce', 'single', 'lasso'] as const;
/** the fields of a move's data row that a version may change */
const ROW_FIELDS = ['name', 'element', 'cls', 'power', 'accuracy', 'priority', 'ailment', 'ailmentChance', 'drain', 'hits', 'statusKind'] as const;
type NumberField = keyof typeof NUMBERS;

/** Quick code for one use of the move: `base()` does what the move's kind does, with the numbers of `s` as they are then, and says whether
 *  it fired. Return false when nothing was done: the move is then ready again at once. `slot` is the button (0, 1, 2);
 *  `ctx.player.moves[slot]` is a place to remember things between uses, empty again at each start */
export type QuickCast = (ctx: SimContext, s: MoveSpec, slot: number, base: () => boolean) => boolean | void;

export interface Version {
  /** the move it starts from: its key, with its picture, its sound and its place of origin */
  move: string;
  name?: string;
  /** another attack kind (rules.archetypes), with all the numbers of that kind */
  as?: string;
  /** numbers that stay the move's own when `as` changes the kind */
  keep?: readonly NumberField[];
  row?: Partial<Pick<MoveData, typeof ROW_FIELDS[number]>>;
  set?: Partial<Record<NumberField, number> & Record<typeof SWITCHES[number], boolean>>;
  /** multiplied after `set` */
  times?: Partial<Record<NumberField, number>>;
  /** s from the press to the attack. The game holds it for each kind, so the player's other moves of the same kind take it too */
  windup?: number;
  caps?: { add?: readonly Cap[]; remove?: readonly CapVerb[] };
  cast?: QuickCast;
}
export interface Try {
  title: string;
  /** who plays it (none: whoever is played) */
  species?: string;
  /** the button (none: the one that holds the move already, else the left mouse button) */
  slot?: Button;
  foes?: FoeChoice;
  A: Version;
  B?: Version;
}
export type Which = 'A' | 'B';
export const versionOf = (t: Try, which: Which): Version => (which === 'B' && t.B) || t.A;

// ---------------------------------------------------------------- reading a try

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** `what` named, with the nearest name that exists */
function unknown(what: string, name: unknown, options: Iterable<string>): string {
  const near = nearest(String(name), options);
  return `there is no ${what} "${String(name)}"${near ? `. Did you mean "${near}"?` : ''}`;
}

/** Read what a try file exports: the try itself, or a function that takes the kit and returns it. With a problem there is no try: the lab keeps
 *  the last good one. Never throws */
export function readTry(source: unknown, kit: Kit): { tri: Try | null; problems: string[] } {
  const problems: string[] = [], say = (m: string) => { problems.push(m); };
  let t = source;
  if (typeof t === 'function') {
    try { t = t(kit); } catch (e) { return { tri: null, problems: [`The function that makes the versions stopped: ${errorText(e)}`] }; }
  }
  if (!isRecord(t)) return { tri: null, problems: ['The file must say "export default { A: { move: … }, B: { … } }"'] };
  only(t, ['title', 'species', 'slot', 'foes', 'A', 'B'], 'The try', say);
  if (t.species !== undefined && !SPECIES_BY_ID[t.species as string]) say(unknown('Pokémon called', t.species, Object.keys(SPECIES_BY_ID)));
  if (t.slot !== undefined && !BUTTONS.includes(t.slot as Button)) say(`slot is one of ${BUTTONS.join(', ')}, not "${String(t.slot)}"`);
  if (t.foes !== undefined && !FOE_CHOICES.includes(t.foes as FoeChoice)) say(`foes is one of ${FOE_CHOICES.join(', ')}, not "${String(t.foes)}"`);
  if (t.A === undefined) say('There is no version A');
  for (const which of ['A', 'B'] as const) if (t[which] !== undefined) {
    const before = problems.length, who = `Version ${which}`;
    checkVersion(t[which], who, say);
    if (problems.length === before) try { compileVersion(defaultRules, t[which] as unknown as Version); } catch (e) { say(`${who}: the game cannot build this move. ${errorText(e)}`); }
  }
  return problems.length ? { tri: null, problems } : { tri: { ...t, title: String(t.title ?? 'A try') } as unknown as Try, problems };
}

function only(o: Record<string, unknown>, names: readonly string[], who: string, say: (m: string) => void) {
  for (const k of Object.keys(o)) if (!names.includes(k)) say(`${who}: ${unknown('setting', k, names)}`);
}

function checkVersion(v: unknown, who: string, say: (m: string) => void) {
  if (!isRecord(v)) { say(`${who} must be { move: … }`); return; }
  const part = (name: string, names: readonly string[]): Record<string, unknown> => {
    const o = v[name];
    if (o === undefined) return {};
    if (!isRecord(o)) { say(`${who}: ${name} must be { … }`); return {}; }
    only(o, names, `${who}, ${name}`, say);
    return o;
  };
  const numbers = Object.keys(NUMBERS);
  only(v, ['move', 'name', 'as', 'keep', 'row', 'set', 'times', 'windup', 'caps', 'cast'], who, say);
  if (!MOVE_BY_KEY[v.move as string]) { say(`${who}: ${unknown('move', v.move, Object.keys(MOVE_BY_KEY))}`); return; }
  const row = part('row', ROW_FIELDS), set = part('set', [...numbers, ...SWITCHES]), times = part('times', numbers), caps = part('caps', ['add', 'remove']);
  if (v.as !== undefined && !(ARCHETYPES[v.as as string] && defaultRules.archetypes[v.as as string])) say(`${who}: ${unknown('attack kind', v.as, Object.keys(ARCHETYPES))}`);
  if (v.as !== undefined && (row.cls ?? MOVE_BY_KEY[v.move as string].cls) === 'status') say(`${who}: a status move has no attack kind. Add row: { cls: 'special', power: 40 }, or start from another move`);
  if (row.element !== undefined && !ELEMENTS.includes(row.element as never)) say(`${who}: ${unknown('element', row.element, ELEMENTS)}. The elements: ${ELEMENTS.join(', ')}`);
  if (row.cls !== undefined && !['physical', 'special', 'status'].includes(row.cls as string)) say(`${who}: cls is physical, special or status, not "${String(row.cls)}"`);
  if (row.ailment !== undefined && !AILMENTS.includes(row.ailment as never)) say(`${who}: ${unknown('ailment', row.ailment, AILMENTS)}. The ailments: ${AILMENTS.join(', ')}`);
  if (row.statusKind !== undefined && !['buff', 'weather', 'trap'].includes(row.statusKind as string)) say(`${who}: statusKind is buff, weather or trap, not "${String(row.statusKind)}"`);
  for (const k of ['power', 'priority', 'ailmentChance', 'drain', 'hits']) if (row[k] !== undefined && !Number.isFinite(row[k])) say(`${who}: row.${k} must be a number`);
  for (const [name, list] of [['keep', v.keep], ['caps.add', caps.add], ['caps.remove', caps.remove]] as const) if (list !== undefined && !Array.isArray(list)) say(`${who}: ${name} must be a list [ … ]`);
  for (const k of Array.isArray(v.keep) ? v.keep : []) if (!numbers.includes(k)) say(`${who}, keep: ${unknown('number', k, numbers)}`);
  for (const [name, o] of [['set', set], ['times', times]] as const) for (const [k, n] of Object.entries(o)) {
    if (!numbers.includes(k)) continue;
    if (!Number.isFinite(n)) say(`${who}: ${name}.${k} must be a number`);
    else if (name === 'times' && (n as number) < 0) say(`${who}: times.${k} must not be below 0`);
  }
  if (v.windup !== undefined && !(Number.isFinite(v.windup) && (v.windup as number) >= 0)) say(`${who}: windup is a number of seconds from 0`);
  for (const one of Array.isArray(caps.add) ? caps.add : []) {
    const c = (isRecord(one) ? one : {}) as { verb?: string; power?: number; agent?: string };
    const known = c.verb === 'push' || c.verb === 'hold' ? [1, 2, 3, 4].includes(c.power!) : c.verb === 'apply' ? ['heat', 'wet', 'cold', 'charge'].includes(c.agent!) : ['hit', 'create'].includes(c.verb!);
    if (!known) say(`${who}: caps.add does not know "${c.verb ?? String(one)}" as it is written. Examples: { verb: 'push', power: 2 }, { verb: 'apply', agent: 'wet', depth: 1 }`);
  }
  if (v.cast !== undefined && typeof v.cast !== 'function') say(`${who}: cast must be a function`);
}

export const errorText = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}${lineOf(e)}` : String(e));
/** where in the try file an error came from, as its stack names it */
function lineOf(e: Error): string {
  const m = /try\.mjs[^:\s)]*:(\d+)/.exec(e.stack ?? '');
  return m ? ` (line ${m[1]})` : '';
}

// ---------------------------------------------------------------- a version as a spec

const CODE: unique symbol = /* @__PURE__ */ Symbol('quick code');
interface Code { cast: QuickCast; fail(e: unknown): void; off: boolean }
type Coded = MoveSpec & { [CODE]?: Code };

/** The spec of a version: the game's own compiler on the changed row, then `keep`, `set`, `times` and the capabilities. `fail` hears of an error in
 *  its quick code; from then on that spec casts without the code */
export function compileVersion(rules: Rules, v: Version, fail: (e: unknown) => void = () => {}): MoveSpec {
  const own = compileRow(rules, v.move, v.row), spec = (v.as ? compileRow(rules, v.move, v.row, v.as) : { ...own }) as Coded;
  for (const k of v.keep ?? []) spec[k] = own[k] ?? 0;
  const touched = new Set<string>([...Object.keys(v.set ?? {}), ...Object.keys(v.times ?? {})]);
  Object.assign(spec, v.set);
  for (const [k, n] of Object.entries(v.times ?? {}) as [NumberField, number][]) spec[k] = (spec[k] ?? 0) * n;
  for (const k of Object.keys(NUMBERS) as NumberField[]) if (touched.has(k)) spec[k] = clamp(WHOLE.includes(k) ? Math.round(spec[k]!) : spec[k]!, NUMBERS[k], MOST[k] ?? Infinity);
  if (v.name) spec.name = v.name;
  const add = v.caps?.add ?? [], remove = v.caps?.remove ?? [];
  spec.caps = [...compileCaps(spec).filter((c) => !remove.includes(c.verb) && !add.some((a) => a.verb === c.verb)), ...add];
  if (v.cast) { listen(); spec[CODE] = { cast: v.cast, fail, off: false }; }
  return spec;
}

/** the game's compiler (sim/moves.ts compileMove) on a changed data row and kind. It finds both in its tables by the move's key, so they stand there
 *  for this one call; the copy of the rules keeps its cache apart from the run's */
function compileRow(rules: Rules, key: string, row: Version['row'], as?: string): MoveSpec {
  const m = MOVE_BY_KEY[key], kind = archetypeOverrides[key];
  try {
    MOVE_BY_KEY[key] = { ...m, ...row, key };
    if (as) archetypeOverrides[key] = as;
    return compileMove({ ...rules }, key);
  } finally {
    MOVE_BY_KEY[key] = m;
    if (kind === undefined) delete archetypeOverrides[key]; else archetypeOverrides[key] = kind;
  }
}

let listening = false;
/** Every kind's cast, once, asks the spec for quick code first. A spec without any casts as before. (A spec is copied for each use, and a copy
 *  takes the code along: sim/moves.ts slotSpec) */
function listen() {
  if (listening) return;
  listening = true;
  for (const kind of Object.values(ARCHETYPES)) {
    const cast = kind.cast;
    kind.cast = (ctx, s, slot) => {
      const code = (s as Coded)[CODE];
      if (!code || code.off) return cast(ctx, s, slot);
      let fired: boolean | null = null;
      try { return code.cast(ctx, s, slot, () => (fired = cast(ctx, s, slot))) !== false; } catch (e) {
        code.off = true;
        code.fail(e);
        return fired ?? cast(ctx, s, slot);
      }
    };
  }
}

/** a version's name on screen and in the report */
export function nameOf(t: Try, which: Which): string {
  const v = versionOf(t, which);
  return v.name ?? v.row?.name ?? MOVE_BY_KEY[v.move].name;
}
