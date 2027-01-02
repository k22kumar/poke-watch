// The testing panel's switch for the hit bodies (task HB2; src/rules/hitbodies.ts says what the three settings are), and its link
// parameter. Live testing only, as rules/aimtrial.ts: the page copies it into the run it is playing (main.ts sampleInput), it is
// never saved, and a new page starts on the shipped setting.
//
//   ?hits=today | fixed | moving    starts the page on that setting; &hitview=1 draws the bodies too
//   ?hits=1 | 2                     the two pages of the owner's comparison (docs/tasks/HB-V.md part B, tests B1 and B2). They
//                                   are the fixed and the moving bodies. The page does not say which, and has no rows for it
// To whoever runs that comparison: do not tell the owner which page is which before both tests are answered.

import { defaultRules } from './defaults';
import type { HitShape } from './hitbodies';
import type { TestingRow } from './picture';

const SHAPES: readonly HitShape[] = ['today', 'fixed', 'moving'];
const PAGES: Readonly<Record<string, HitShape>> = { 1: 'moving', 2: 'fixed' };

/** `view`: draw the bodies over the picture. `secret`: a page of the comparison */
export const HIT_TRIAL = { shape: defaultRules.hitBody.shape as HitShape, view: false, secret: false };

/** read the page's parameters */
export function hitTrialFrom(q: URLSearchParams): void {
  const v = q.get('hits') ?? '';
  HIT_TRIAL.secret = v in PAGES;
  HIT_TRIAL.shape = PAGES[v] ?? SHAPES.find((s) => s === v) ?? defaultRules.hitBody.shape;
  HIT_TRIAL.view = !HIT_TRIAL.secret && q.get('hitview') === '1';
}

/** the panel's rows: none on a page of the comparison */
export const hitRows = (): TestingRow[] => (HIT_TRIAL.secret ? [] : [
  { group: 'Hit bodies', label: 'Today (0), fixed (1), moving (2)', help: 'what attacks hit on Corviknight, Eelektrik, Azurill, Chandelure and Charmeleon. Today: one upright round post. Fixed: a few rounded pieces that stay still. Moving: rounded pieces that follow the animation',
    kind: 'number', min: 0, max: 2, step: 1, get: () => SHAPES.indexOf(HIT_TRIAL.shape), set: (v) => { HIT_TRIAL.shape = SHAPES[Math.round(v)] ?? 'today'; } },
  { group: 'Hit bodies', label: 'Draw them on', help: 'draws what attacks hit, as your shots from here meet it: on every Pokémon near you and on your own',
    kind: 'number', min: 0, max: 1, step: 1, get: () => (HIT_TRIAL.view ? 1 : 0), set: (v) => { HIT_TRIAL.view = v >= 0.5; } },
]);
