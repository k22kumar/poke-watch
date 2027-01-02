// The balance rule file (task BR, D28: "Plain rule file + live reload"): one plain text file, one rule per block, read
// into a RuleSet (src/rules/balance.ts). The format, judged by how easily a non-programmer reads and edits it, is BR's
// D10 choice (docs/tasks/BR.md "Record"); the how-to is docs/BALANCE_RULES.md. A line the reader does not understand
// names itself in plain words and skips its rule; reading never throws.
//
//   # a note (anything after # on a line)
//   reload: now                      (or: restart; when a saved file reaches a running match)
//
//   rule: Light Pokémon run faster
//     when: weight under 20 kg
//     run speed × by weight 0: 1.15, 20: 1.0
//
//   rule: Babies get an extra dash
//     off                            (the rule stays in the file and does nothing)
//     when: baby
//     dash count + 1
import { PARAM_BY_NAME, type BalanceParam, type BalanceRule, type Cmp, type Cond, type Curve, type Effect, type EffectOp, type NameAttr, type NumAttr, type Reload, type RuleSet } from './balance';
import { SPECIES, SPECIES_BY_ID } from './species';
import { lineageOf } from './lineage';
import { LINEAGE_ROWS } from '../content/lineage';
import { defaultRules } from './defaults';

export interface Problem {
  /** 1-based line in the file */
  line: number;
  /** the rule's name, when the line belongs to one */
  rule?: string;
  message: string;
}

export interface ParsedRules {
  set: RuleSet;
  problems: Problem[];
  /** names of the rules skipped because one of their lines could not be read */
  skipped: string[];
}

// ------------------------------------------------------------------------------------------------ vocabularies

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'.:]/g, '').replace(/[\s_]+/g, '-');

const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];
const SHAPES = ['ball', 'squiggle', 'fish', 'arms', 'blob', 'upright', 'legs', 'quadruped', 'wings', 'tentacles', 'heads', 'humanoid', 'bug-wings', 'armor'];
const SIZES = defaultRules.size.classes.map((c) => c.id);
const SIZE_ALIAS: Record<string, string> = { 'extra-large': 'xl', 'extralarge': 'xl', 'x-large': 'xl' };
const WHO = ['player', 'enemy', 'target', 'raider', 'wild'];
const FAMILIES = new Set(LINEAGE_ROWS.map((r) => r[3]));

/** species by normalised id and by normalised display name */
const SPECIES_NAMES = new Map<string, string>();
for (const s of SPECIES) { SPECIES_NAMES.set(norm(s.id), s.id); SPECIES_NAMES.set(norm(s.name), s.id); }

const PARAM_ALIASES: Record<string, string> = {
  speed: 'run speed', 'move speed': 'run speed', 'movement speed': 'run speed', 'running speed': 'run speed', 'walk speed': 'run speed',
  dashes: 'dash count', 'dash charges': 'dash count', 'reflex charges': 'dash count',
  'dash cooldown': 'dash recharge', 'jump velocity': 'jump speed', hp: 'health', 'max hp': 'health', 'max health': 'health',
  'sp atk': 'sp. atk', 'special attack': 'sp. atk', 'sp def': 'sp. def', 'special defense': 'sp. def', 'special defence': 'sp. def', defence: 'defense',
  regen: 'regeneration', damage: 'hit damage',
};

export function nearest(word: string, options: Iterable<string>): string | null {
  let best: string | null = null, bestD = 3;
  for (const o of options) {
    const d = editDistance(word, o);
    if (d < bestD || (d === bestD && best === null && d <= 2)) { best = o; bestD = d; }
  }
  return bestD <= 2 || (best && bestD <= 3 && word.length > 6) ? best : null;
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 3) return 99;
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length];
}

const didYouMean = (s: string | null) => (s ? ` Did you mean "${s}"?` : '');

// ------------------------------------------------------------------------------------------------ tokens

class ReadError extends Error {}

const PUNCT = '<>=(),:×*÷/+%';
function tokenize(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  const flush = () => { if (cur) { out.push(cur); cur = ''; } };
  const t = text.replace(/−/g, '-');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (/\s/.test(c)) { flush(); continue; }
    if (PUNCT.includes(c)) {
      flush();
      if ((c === '<' || c === '>') && t[i + 1] === '=') { out.push(c + '='); i++; } else out.push(c);
      continue;
    }
    cur += c;
  }
  flush();
  return out.map((w) => w.toLowerCase());
}

const NUM = /^-?(\d+\.?\d*|\.\d+)$/;
/** a number token, with a unit glued on allowed ("20kg", "1.5m") */
function numOf(tok: string | undefined): number | null {
  if (tok === undefined) return null;
  const m = /^(-?(?:\d+\.?\d*|\.\d+))(kg|m|s|hp|m\/s)?$/.exec(tok);
  return m ? Number(m[1]) : null;
}
const UNITS = new Set(['kg', 'm', 's', 'hp', 'm/s', 'metres', 'meters', 'seconds', 'charges', 'charge']);

class Cursor {
  i = 0;
  constructor(readonly t: string[]) {}
  peek(k = 0) { return this.t[this.i + k]; }
  next() { return this.t[this.i++]; }
  eat(w: string) { if (this.t[this.i] === w) { this.i++; return true; } return false; }
  done() { return this.i >= this.t.length; }
  skipUnits() { while (!this.done() && UNITS.has(this.peek())) this.i++; }
}

// ------------------------------------------------------------------------------------------------ conditions

const NAME_ATTRS: Record<string, NameAttr> = { species: 'species', pokemon: 'species', 'pokémon': 'species', type: 'type', family: 'family', shape: 'shape', 'body': 'shape', size: 'size', who: 'who' };
const NUM_ATTRS: Record<string, NumAttr> = { weight: 'weight', height: 'height', stage: 'stage', slot: 'slot' };

function parseCond(c: Cursor): Cond {
  const a = [parseAnd(c)];
  while (c.eat('or')) a.push(parseAnd(c));
  return a.length === 1 ? a[0] : { k: 'or', a };
}
function parseAnd(c: Cursor): Cond {
  const a = [parseUnary(c)];
  while (c.eat('and')) a.push(parseUnary(c));
  return a.length === 1 ? a[0] : { k: 'and', a };
}
function parseUnary(c: Cursor): Cond {
  if (c.eat('not')) return { k: 'not', a: parseUnary(c) };
  if (c.eat('(')) {
    const x = parseCond(c);
    if (!c.eat(')')) throw new ReadError('a "(" has no matching ")".');
    return x;
  }
  return parseAtom(c);
}

function parseAtom(c: Cursor): Cond {
  const w = c.next();
  if (w === undefined) throw new ReadError('the condition ends too early.');
  if (w === 'all' || w === 'everyone' || w === 'anyone') return { k: 'all' };
  if (w === 'every' || w === 'any') { c.eat('pokemon') || c.eat('pokémon'); return { k: 'all' }; }
  if (w === 'baby' || w === 'babies') return { k: 'flag', flag: 'baby' };
  if (w === 'final' || w === 'fully') { if (w === 'fully' && !c.eat('evolved')) throw new ReadError('"fully" must be followed by "evolved".'); return { k: 'flag', flag: 'final' }; }
  if (w === 'legendary') return { k: 'flag', flag: 'legendary' };
  if (w === 'mythical') return { k: 'flag', flag: 'mythical' };
  if (WHO.includes(w)) return { k: 'is', attr: 'who', values: [w] };
  if (w in NUM_ATTRS) return parseCompare(c, NUM_ATTRS[w]);
  if (w in NAME_ATTRS) return parseIs(c, NAME_ATTRS[w]);
  const all = [...Object.keys(NAME_ATTRS), ...Object.keys(NUM_ATTRS), 'baby', 'fully evolved', 'legendary', 'mythical', 'every pokemon', ...WHO];
  throw new ReadError(`"${w}" is not something a rule can select on.${didYouMean(nearest(w, all))} Use species, type, family, shape, size, weight, height, stage, baby, fully evolved, legendary, mythical, or who.`);
}

function parseCompare(c: Cursor, attr: NumAttr): Cond {
  let op: Cmp | null = null;
  const w = c.next();
  if (w === '<' || w === 'under' || w === 'below' || w === 'less') { op = '<'; c.eat('than'); }
  else if (w === '>' || w === 'over' || w === 'above' || w === 'more' || w === 'greater') { op = '>'; c.eat('than'); }
  else if (w === '<=') op = '<=';
  else if (w === '>=') op = '>=';
  else if (w === '=' || w === 'is') {
    op = '=';
    if (c.eat('at')) { const m = c.next(); op = m === 'least' ? '>=' : m === 'most' ? '<=' : null; }
    else if (c.eat('under') || c.eat('below')) op = '<';
    else if (c.eat('over') || c.eat('above')) op = '>';
  } else if (w === 'at') { const m = c.next(); op = m === 'least' ? '>=' : m === 'most' ? '<=' : null; }
  if (!op) throw new ReadError(`after "${attr}" write a comparison, for example "${attr} under 20" or "${attr} >= 2".`);
  const v = numOf(c.next());
  if (v === null) throw new ReadError(`"${attr}" needs a number to compare with.`);
  c.skipUnits();
  return { k: 'cmp', attr, op, v };
}

function parseIs(c: Cursor, attr: NameAttr): Cond {
  let negate = false;
  if (c.eat('is') || c.eat('are') || c.eat('=')) {
    if (c.eat('not')) negate = true;
    if (c.eat('one')) c.eat('of');
  } else if (c.eat('in')) { /* species in a, b */ } else if (c.eat('not')) { c.eat('in'); negate = true; }
  const values: string[] = [];
  for (;;) {
    const words: string[] = [];
    while (!c.done() && c.peek() !== ',' && c.peek() !== 'and' && c.peek() !== 'or' && c.peek() !== ')') words.push(c.next());
    if (!words.length) throw new ReadError(`"${attr} is" needs a name after it.`);
    values.push(resolveName(attr, words.join(' ')));
    if (!c.eat(',')) break;
  }
  const is: Cond = { k: 'is', attr, values };
  return negate ? { k: 'not', a: is } : is;
}

function resolveName(attr: NameAttr, raw: string): string {
  const n = norm(raw);
  switch (attr) {
    case 'species': {
      const id = SPECIES_NAMES.get(n) ?? [...SPECIES_BY_ID_KEYS].find((k) => k.startsWith(n + '-') && [...SPECIES_BY_ID_KEYS].filter((x) => x.startsWith(n + '-')).length === 1);
      if (id) return id;
      throw new ReadError(`there is no Pokémon called "${raw}" in the game.${didYouMean(nearest(n, SPECIES_NAMES.keys()))}`);
    }
    case 'type': {
      if (TYPES.includes(n)) return n;
      throw new ReadError(`"${raw}" is not a type.${didYouMean(nearest(n, TYPES))} Types are: ${TYPES.join(', ')}.`);
    }
    case 'shape': {
      if (SHAPES.includes(n)) return n;
      throw new ReadError(`"${raw}" is not a body shape.${didYouMean(nearest(n, SHAPES))} Shapes are: ${SHAPES.join(', ')}.`);
    }
    case 'size': {
      const s = SIZE_ALIAS[n] ?? n;
      if (SIZES.includes(s)) return s;
      throw new ReadError(`"${raw}" is not a size.${didYouMean(nearest(n, SIZES))} Sizes are: ${SIZES.join(', ')} (or "extra large").`);
    }
    case 'who': {
      if (WHO.includes(n)) return n;
      throw new ReadError(`"${raw}" is not a kind of Pokémon a rule knows.${didYouMean(nearest(n, WHO))} Use: ${WHO.join(', ')}.`);
    }
    case 'family': {
      if (FAMILIES.has(n)) return n;
      const id = SPECIES_NAMES.get(n);
      const fam = id ? lineageOf(SPECIES_BY_ID[id].dex)?.family : undefined;
      if (fam) return fam;
      throw new ReadError(`there is no Pokémon family called "${raw}" (name any Pokémon of the line).${didYouMean(nearest(n, SPECIES_NAMES.keys()))}`);
    }
  }
}
const SPECIES_BY_ID_KEYS = new Set(Object.keys(SPECIES_BY_ID));

// ------------------------------------------------------------------------------------------------ effects

function findParam(t: string[]): [BalanceParam, number] | null {
  for (let k = Math.min(4, t.length); k >= 1; k--) {
    const words = t.slice(0, k).join(' ');
    const p = PARAM_BY_NAME.get(words) ?? PARAM_BY_NAME.get(PARAM_ALIASES[words] ?? '');
    if (p) return [p, k];
  }
  return null;
}

function parseEffect(t: string[], line: number): Effect[] {
  const found = findParam(t);
  if (!found) {
    const guess = t.slice(0, 2).join(' ');
    throw new ReadError(`"${t.join(' ')}" does not start with a value a rule can change.${didYouMean(nearest(guess, [...PARAM_BY_NAME.keys(), ...Object.keys(PARAM_ALIASES)]))} The values are listed in docs/BALANCE_RULES.md.`);
  }
  const [P, k] = found;
  const c = new Cursor(t.slice(k));
  // "ledge rise: 0.4" reads as "ledge rise = 0.4"
  if (c.eat(':') && (numOf(c.peek()) !== null || c.peek() === 'on' || c.peek() === 'off' || c.peek() === 'by')) c.t.splice(c.i, 0, '=');
  const w = c.next();
  let op: EffectOp, sign = 1, inverse = false;
  if (w === '=' || w === 'to' || w === 'is') op = 'set';
  else if (w === 'set') { c.eat('to'); op = 'set'; }
  else if (w === '+' || w === 'plus') op = 'add';
  else if (w === '-' || w === 'minus') { op = 'add'; sign = -1; }
  else if (w === '×' || w === '*' || w === 'x' || w === 'times') op = 'mul';
  else if (w === '÷' || w === '/') { op = 'mul'; inverse = true; }
  else if (w === 'at') { const m = c.next(); if (m === 'most') op = 'atMost'; else if (m === 'least') op = 'atLeast'; else throw new ReadError(`write "at most" or "at least" after "${P.name}".`); }
  else if (w === 'between') {
    const lo = numOf(c.next()); c.skipUnits();
    if (!c.eat('and')) throw new ReadError(`write "${P.name} between 4 and 8".`);
    const hi = numOf(c.next()); c.skipUnits();
    if (lo === null || hi === null) throw new ReadError(`"between" needs two numbers, for example "${P.name} between 4 and 8".`);
    return [{ param: P.id, op: 'atLeast', value: Math.min(lo, hi), line }, { param: P.id, op: 'atMost', value: Math.max(lo, hi), line }];
  } else if (w !== undefined && NUM.test(w) && w.startsWith('-')) { op = 'add'; c.i--; }
  else throw new ReadError(`after "${P.name}" write how it changes: = 7, + 1, - 0.5, × 1.1, + 10%, at most 8, at least 4, or × by weight 0: 1.2, 50: 1.0.`);

  // on / off for a switch
  if (P.switch && (c.peek() === 'on' || c.peek() === 'off')) {
    if (op !== 'set') throw new ReadError(`"${P.name}" is a switch: write "${P.name} = on" or "${P.name} = off".`);
    const v = c.next() === 'on' ? 1 : 0;
    if (!c.done()) throw new ReadError(`unexpected "${c.peek()}" after "${P.name} = on/off".`);
    return [{ param: P.id, op, value: v, line }];
  }
  if (c.eat('by') || c.eat('over')) {
    const attrWord = c.next();
    const attr = attrWord && NUM_ATTRS[attrWord];
    if (!attr || attr === 'slot') throw new ReadError(`a curve goes "by weight", "by height" or "by stage", not by "${attrWord ?? ''}".`);
    c.skipUnits(); c.eat(':');
    const pts: [number, number][] = [];
    for (;;) {
      const x = numOf(c.next()); c.skipUnits();
      if (x === null || !c.eat(':')) throw new ReadError(`a curve is a list of points "x: value", for example "by ${attr} 0: 1.2, 50: 1.0".`);
      const y = numOf(c.next());
      if (y === null) throw new ReadError(`a curve point needs a value after ":".`);
      c.skipUnits();
      pts.push([x, sign * y]);
      if (!c.eat(',')) break;
    }
    if (!c.done()) throw new ReadError(`unexpected "${c.peek()}" in the curve.`);
    pts.sort((a, b) => a[0] - b[0]);
    const value: Curve = { attr, pts: inverse ? pts.map(([x, y]) => [x, 1 / y]) : pts };
    return [{ param: P.id, op, value, line }];
  }
  const n = numOf(c.next());
  if (n === null) throw new ReadError(`"${P.name}" needs a number${P.switch ? ' (or on / off)' : ''}.`);
  let v = n * sign;
  if (c.eat('%')) {
    if (op === 'add') { op = 'mul'; v = 1 + v / 100; }
    else if (op === 'mul') v = v / 100;
    else throw new ReadError(`a percentage goes with + or - ("+ 10%") or × ("× 110%").`);
  }
  c.skipUnits();
  if (!c.done()) throw new ReadError(`unexpected "${c.peek()}" at the end of the line.`);
  if (inverse) { if (v === 0) throw new ReadError('cannot divide by 0.'); v = 1 / v; }
  return [{ param: P.id, op, value: v, line }];
}

// ------------------------------------------------------------------------------------------------ the file

/** Read a rule file. Never throws: every line it cannot read becomes a problem, and its rule is skipped. */
export function parseRules(text: string): ParsedRules {
  const problems: Problem[] = [];
  const rules: BalanceRule[] = [];
  const skipped: string[] = [];
  let reload: Reload = 'now';
  let cur: (BalanceRule & { bad: boolean; whens: Cond[] }) | null = null;
  const close = () => {
    if (!cur) return;
    if (cur.bad) skipped.push(cur.name);
    else {
      cur.when = cur.whens.length === 0 ? { k: 'all' } : cur.whens.length === 1 ? cur.whens[0] : { k: 'and', a: cur.whens };
      if (cur.effects.length === 0) problems.push({ line: cur.line, rule: cur.name, message: `rule "${cur.name}" changes nothing (it has no value line).` });
      rules.push({ name: cur.name, line: cur.line, on: cur.on, when: cur.when, effects: cur.effects });
    }
    cur = null;
  };
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    const raw = lines[i].replace(/#.*/, '').trim();
    if (!raw) continue;
    const head = /^(\w+)\s*:?\s*(.*)$/.exec(raw);
    const key = head?.[1].toLowerCase() ?? '';
    try {
      if (key === 'reload') {
        const v = head![2].trim().toLowerCase();
        if (v === 'now' || v === 'restart') reload = v;
        else throw new ReadError(`"reload" is "now" or "restart", not "${v}". The game uses "now".`);
        continue;
      }
      if (key === 'rule') {
        close();
        const name = head![2].trim() || `rule on line ${n}`;
        cur = { name, line: n, on: true, when: { k: 'all' }, effects: [], bad: false, whens: [] };
        continue;
      }
      if (!cur) throw new ReadError('this line is outside a rule. Start a rule with "rule: <a name>".');
      if (key === 'off' && !head![2]) { cur.on = false; continue; }
      if (key === 'on' && !head![2]) { cur.on = true; continue; }
      if (key === 'when' || key === 'if') {
        const c = new Cursor(tokenize(head![2]));
        const cond = parseCond(c);
        if (!c.done()) throw new ReadError(`unexpected "${c.peek()}" in the condition (join conditions with "and" or "or").`);
        cur.whens.push(cond);
        continue;
      }
      cur.effects.push(...parseEffect(tokenize(raw), n));
    } catch (e) {
      if (!(e instanceof ReadError)) throw e;
      const rule: string | undefined = (cur as { name: string } | null)?.name;
      problems.push({ line: n, rule, message: e.message });
      if (cur) cur.bad = true;
    }
  }
  close();
  return { set: { rules, reload }, problems, skipped };
}

/** one problem as one plain line, for the screen and the console */
export const problemText = (p: Problem) => `Balance rules, line ${p.line}${p.rule ? ` (rule "${p.rule}")` : ''}: ${p.message}${!p.rule || p.message.includes('changes nothing') ? '' : ' The rule is skipped.'}`;
