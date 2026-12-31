// The HUD's values (docs/COMBAT_HUD.md; docs/DATA.md section 3): the low-health limits every display and the music read,
// and the HUD's sizes, colours, times and switches (tasks HC and HC-P; D71, D73, D77). Display only: nothing here reaches the sim.
// Sizes are in px at a view 1080 px high; the page scales them with the view's height. The reference for each value is the
// approved mockup, docs/tasks/combat-hud/v2.1.html, but for the status badges (D77). The testing panel's "HUD" tab edits them live
// (HUD_ROWS below); a new page starts on the values here.
import type { TestingRow } from './picture';
import { AG, COAT_NAMES } from './reactions';

/** Shares of full health at or under which a display changes. Three rules with their own limits, held together (data audit
 *  A14, D72): making them agree is the owner's decision, not a clean-up */
export const LOW_HEALTH_LIMITS = {
  /** the HUD's low-health cue: the red bar and the "!" */
  cue: 0.2,
  /** the corner card at the start of a run: its bar turns red, and yellow */
  cardRed: 0.2,
  cardYellow: 0.5,
  /** the music counts you as in danger strictly under this, with an enemy near */
  music: 0.3,
};

/** The HUD: health and status effects left of the Pokémon, the actions with stamina under them on the
 *  right. "Left" and "right" are measured from the centre of the screen, "bottom" from its lower edge */
export const SPLIT = {
  layout: {
    /** free ground on each side of the centre, for the Pokémon and its ring; it never shrinks */
    clear: 206,
    /** the lower edge of both groups */
    bottom: 34,
    /** both groups end this far inside the screen: a narrower screen shrinks them toward the Pokémon */
    edge: 20,
    /** no text is smaller than this, whatever the groups' scale */
    text: 18,
  },
  health: {
    width: 372, height: 36,
    /** the number's height, the maximum's, and their distance from the bar */
    number: 46, max: 20, gap: 15,
    /** a darker shadow behind the maximum, for bright ground (snow). Off is the mockup */
    maxShade: false,
  },
  status: {
    /** a badge's width, the distance between two, and the row's height over the health bar */
    badge: 42, pitch: 64, gap: 12,
    /** the name over a badge: its distance from the most room the badge takes, one stack away (ui/splitfit.ts nameBottom) */
    nameOver: 5.5,
    /** the places of the room (docs/STATUS.md R19) */
    places: 3,
    /** empty places show, faintly */
    empty: true,
    /** seconds a status effect's name shows (R44a, T2) */
    nameTime: 2,
  },
  actions: {
    /** the tiles of Dash and Guard, and of the moves; the distance from one to the next */
    small: 60, smallPitch: 83, tile: 78, pitch: 118,
    /** a cooldown shows its seconds from this length on */
    secondsFrom: 1.5,
    /** a shorter cooldown dims the icon too, to this brightness (1: not at all). A longer one dims it to `dimLong` */
    dimShort: true, dimShortTo: 0.42, dimLong: 0.24,
    /** the dot that names a move's type: the game's type colour, this far toward white so it reads on the dark tile */
    typeLight: 0.4,
    names: true,
    /** long names: the least room between two, and the narrowest a row is squeezed before a name gives its first word as
     *  one letter */
    nameGap: 8, nameFloor: 0.84,
  },
  stamina: {
    height: 17,
    /** how much stamina one Reflex charge reads as. The rules hold charges until STM gives stamina its own prices */
    perCharge: 4,
    /** marks at each price of a dash */
    marks: true,
  },
  price: {
    on: true, height: 4,
    /** over the lower edge of the stamina bar */
    bottom: 22,
  },
  /** the Evolve prompt over the moves */
  evolve: { gap: 17 },
  /** the map's place (task HM draws it): kept free, nothing is drawn. Beside the health group where it fits with `beside`
   *  px to spare, or else above it */
  map: { size: 180, bottom: 26, beside: 14 },
  colours: {
    paper: '#f4f7f8', health: '#93d0a9', stamina: '#b4d1e0', critical: '#ff8e79', lost: '#eed4ad',
    /** a status effect one stack away */
    near: '#ffc24a',
  },
  signals: {
    /** 1 full, 0.5 half, 0 off: how far every signal moves and lights. States always show */
    strength: 1,
    /** what was just lost stays bright this long, then shrinks away over `shrink` s */
    hold: 0.3, shrink: 0.3,
    /** the health bar kicks for a loss of at least this share of full health */
    kickFrom: 0.05, kick: 0.2,
    /** two pulses as health turns critical */
    critical: 0.8,
    /** a dash or a Guard asked without the stamina; enough stamina again */
    refused: 0.2, enough: 0.35,
    /** a stack arrives: the badge grows to `popTo` and back. One stack away: it stays at `nearTo` and breathes once a
     *  `breathe` s. A trigger: one flash */
    pop: 0.2, popTo: 1.22, nearTo: 1.15, breathe: 1, trigger: 0.4,
  },
};
/** the shape without the literal types, for a copy that a test or the panel changes */
export type Split = typeof SPLIT;

/** the ranks of docs/STATUS.md R20; `self` holds what helps you and what is only around you */
export type StatusRank = 'major' | 'damage' | 'minor' | 'self';
export const STATUS_RANKS: readonly StatusRank[] = ['major', 'damage', 'minor', 'self'];

/** One row per status effect the HUD can show: its name, its rank, its drawing (src/ui/statusart.ts) and its colour, on
 *  the icon only (R44b). The first block is what the game has today; task ST replaces it with the second, which only the
 *  HUD lab shows until then. A coat's name is the reaction table's, and its row's key is that name in small letters. The order
 *  of the rows means nothing: within a rank the room keeps the order in which ui/splitmodel.ts lists the effects */
export const STATUS_ROWS: Record<string, { name: string; rank: StatusRank; art: string; colour: string }> = {
  paralysis: { name: 'Paralysis', rank: 'minor', art: 'bolt', colour: '#ffd84a' },
  scorched: { name: COAT_NAMES[AG.heat], rank: 'minor', art: 'flame', colour: '#ff9a5a' },
  soaked: { name: COAT_NAMES[AG.wet], rank: 'minor', art: 'drop', colour: '#6fa8ff' },
  chilled: { name: COAT_NAMES[AG.cold], rank: 'minor', art: 'flake', colour: '#8fe0ee' },
  charged: { name: COAT_NAMES[AG.charge], rank: 'minor', art: 'surge', colour: '#ffe07a' },
  pinch: { name: 'Ability', rank: 'self', art: 'star', colour: '#ff8f70' },
  boost: { name: 'Boost', rank: 'self', art: 'up', colour: '#ffb066' },
  rain: { name: 'Rain', rank: 'self', art: 'rain', colour: '#7fb2ff' },
  sun: { name: 'Harsh sun', rank: 'self', art: 'sun', colour: '#ffc04d' },
  weather: { name: 'Weather', rank: 'self', art: 'cloud', colour: '#d9def0' },

  stun: { name: 'Stun', rank: 'major', art: 'bolt', colour: '#ffd84a' },
  sleep: { name: 'Sleep', rank: 'major', art: 'sleep', colour: '#aab4de' },
  root: { name: 'Root', rank: 'major', art: 'root', colour: '#9fd36a' },
  burn: { name: 'Burn', rank: 'damage', art: 'flame', colour: '#ff7a3d' },
  poison: { name: 'Poison', rank: 'damage', art: 'bubbles', colour: '#c77dff' },
  slow: { name: 'Slow', rank: 'minor', art: 'slow', colour: '#6fa8ff' },
  confusion: { name: 'Confusion', rank: 'minor', art: 'spiral', colour: '#ff8cc8' },
};

/** counts the changes made on the panel, so the page lays the HUD out again only after one */
export let splitEdits = 0;

type Block = { [k: string]: number | boolean | string };
const row = (group: string, block: Block, key: string, label: string, help: string, min = 0, max = 1, step = 1): TestingRow => ({
  group: `HUD: ${group}`, label, help, kind: 'number', min, max, step,
  get: () => Number(block[key]),
  set: (v) => { block[key] = typeof block[key] === 'boolean' ? v >= 0.5 : v; splitEdits++; },
});
const colour = (key: keyof Split['colours'], label: string): TestingRow => {
  const shipped = SPLIT.colours[key];
  return { group: 'HUD: colours', label, help: `the game's own is ${shipped}`, kind: 'colour', clear: 'Shipped', get: () => SPLIT.colours[key], set: (v) => { SPLIT.colours[key] = v || shipped; splitEdits++; } };
};
const L = SPLIT.layout, H = SPLIT.health, S = SPLIT.status, A = SPLIT.actions, T = SPLIT.stamina, C = SPLIT.price, G = SPLIT.signals;

/** the testing panel's "HUD" tab, the HUD's own. The first group is what the owner compared in play (HC) */
export const HUD_ROWS: TestingRow[] = [
  row('compare', A, 'dimShort', 'Dim fast cooldowns', 'a move that comes back in under 1.5 s dims while it does. Off: only its edge goes round'),
  row('compare', C, 'on', 'Price lines', 'a line under each action that costs stamina; a dash is as wide as its tile'),
  row('compare', A, 'names', 'Move names', 'the names under the actions'),
  row('compare', T, 'marks', 'Stamina marks', 'a mark at each price of a dash'),
  row('compare', H, 'maxShade', 'Darker shadow behind maximum health', 'it reads better on snow; the approved picture has it off'),
  row('compare', G, 'strength', 'Signal strength', '1 full, 0.5 half, 0 off. Every state still shows when it is off', 0, 1, 0.5),

  row('places', L, 'clear', 'Free ground each side (px)', 'from the centre of the screen to each group', 100, 400, 2),
  row('places', L, 'bottom', 'Height over the bottom edge (px)', 'the lower edge of both groups', 0, 200, 1),
  row('places', L, 'edge', 'Room at the screen edge (px)', 'a narrow screen shrinks the groups until they end this far inside it', 0, 80, 1),
  row('places', L, 'text', 'Smallest text (px)', 'at a view 1080 px high', 14, 26, 1),
  row('places', SPLIT.evolve, 'gap', 'Evolve over the moves (px)', '', 0, 60, 1),
  row('places', SPLIT.map, 'size', 'Map place (px)', 'kept free for the map; nothing is drawn', 100, 300, 5),
  row('places', SPLIT.map, 'bottom', 'Map height over the bottom edge (px)', 'where it stands beside the health group', 0, 100, 1),
  row('places', SPLIT.map, 'beside', 'Map room beside health (px)', 'with less, the map stands above the health group', 0, 60, 1),

  row('health', H, 'width', 'Health bar width (px)', '', 200, 600, 2),
  row('health', H, 'height', 'Health bar height (px)', '', 16, 60, 1),
  row('health', H, 'number', 'Health number (px)', '', 24, 72, 1),
  row('health', H, 'max', 'Maximum health (px)', '', 14, 40, 1),
  row('health', H, 'gap', 'Number to bar (px)', '', 0, 40, 1),

  row('status', S, 'badge', 'Badge size (px)', '', 20, 60, 1),
  row('status', S, 'pitch', 'Badge distance (px)', 'from the middle of one to the middle of the next', 30, 90, 1),
  row('status', S, 'gap', 'Over the health bar (px)', '', 0, 40, 1),
  row('status', S, 'nameOver', 'Name over a badge (px)', 'from the largest the badge gets, one stack away', 0, 40, 0.5),
  row('status', S, 'places', 'Places', 'how many status effects show at once', 1, 5, 1),
  row('status', S, 'empty', 'Empty places', 'a faint ring for each free place'),
  row('status', S, 'nameTime', 'Name shows for (s)', 'when a status effect arrives or triggers', 0, 6, 0.25),

  row('actions', A, 'small', 'Dash and Guard tile (px)', '', 36, 90, 1),
  row('actions', A, 'smallPitch', 'Dash and Guard distance (px)', '', 50, 130, 1),
  row('actions', A, 'tile', 'Move tile (px)', '', 48, 120, 1),
  row('actions', A, 'pitch', 'Move distance (px)', '', 70, 170, 1),
  row('actions', A, 'secondsFrom', 'Seconds from (s)', 'a cooldown this long or longer shows its seconds', 0, 10, 0.25),
  row('actions', A, 'dimShortTo', 'Fast cooldown brightness', '', 0, 1, 0.02),
  row('actions', A, 'dimLong', 'Long cooldown brightness', '', 0, 1, 0.02),
  row('actions', A, 'typeLight', 'Type dot, toward white', '0 is the type colour of the game', 0, 1, 0.05),
  row('actions', A, 'nameGap', 'Room between names (px)', '', 0, 30, 1),
  row('actions', A, 'nameFloor', 'Narrowest names', 'below this a long name shortens its first word to a letter', 0.6, 1, 0.01),

  row('stamina', T, 'height', 'Stamina bar height (px)', '', 6, 40, 1),
  row('stamina', T, 'perCharge', 'Stamina per charge', 'how much one dash charge reads as; the rules do not change', 1, 20, 1),
  row('stamina', C, 'height', 'Price line height (px)', '', 1, 12, 1),
  row('stamina', C, 'bottom', 'Price line over the bottom (px)', '', 17, 40, 1),

  row('signal times', G, 'hold', 'Lost part stays (s)', '', 0, 2, 0.05),
  row('signal times', G, 'shrink', 'Lost part shrinks over (s)', '', 0, 2, 0.05),
  row('signal times', G, 'kickFrom', 'Kick from a loss of', 'as a share of full health', 0, 1, 0.01),
  row('signal times', G, 'kick', 'Kick (s)', '', 0.05, 1, 0.05),
  row('signal times', G, 'critical', 'Critical pulses (s)', 'two pulses as health turns critical', 0.7, 3, 0.05),
  row('signal times', G, 'refused', 'Refused shake (s)', 'a dash or a Guard asked without the stamina', 0.05, 1, 0.05),
  row('signal times', G, 'enough', 'Enough again (s)', '', 0.05, 1, 0.05),
  row('signal times', G, 'pop', 'Stack arrives (s)', '', 0.05, 1, 0.05),
  row('signal times', G, 'popTo', 'Stack arrives: size', '', 1, 1.6, 0.01),
  row('signal times', G, 'nearTo', 'One away: size', '', 1, 1.5, 0.01),
  row('signal times', G, 'breathe', 'One away: breathes every (s)', '', 0.4, 4, 0.1),
  row('signal times', G, 'trigger', 'Trigger flash (s)', '', 0.35, 2, 0.05),

  colour('health', 'Health'), colour('stamina', 'Stamina'), colour('critical', 'Critical health'), colour('lost', 'What was just lost'), colour('near', 'One stack away'), colour('paper', 'Text and rings'),
];
