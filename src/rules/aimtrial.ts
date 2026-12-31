// The aiming switch of the testing panel (task TW4; D66 item 2: "The testing panel has a switch, so the owner can compare
// with and without"). Live testing only: the page copies it into the run it is playing (main.ts sampleInput), it is never
// saved, and a new page starts on the shipped rule. Beside rules/picture.ts and not in it, because that file's values
// never reach the sim (D54 item 4).

import { defaultRules } from './defaults';
import type { TestingRow } from './picture';

export const AIM_TRIAL = { distance: defaultRules.aim.distance.on };

export const AIM_ROWS: TestingRow[] = [
  { group: 'Aiming', label: 'Aim distance rule on', help: 'aim close to an enemy your Pokémon can see and the shot is set for that enemy\'s distance. Off: the shot goes to whatever is under the crosshair, so a shot aimed just ahead of a jumping enemy passes under it',
    kind: 'number', min: 0, max: 1, step: 1, get: () => (AIM_TRIAL.distance ? 1 : 0), set: (v) => { AIM_TRIAL.distance = v >= 0.5; } },
];
