// The camera lab's data (src/ui/camlab.ts; ?camlab): the size ladder and the Pokémon on its keys. The lab changes
// nothing about the camera; the camera's own tests are tests/rig3d.test.ts and tests/rig3d-aim.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf } from '../src/rules/sizing';
import { controlRoster } from '../src/sim/playability';
import { defaultRules } from '../src/rules/defaults';
import { DEFAULT_KEYS, RESERVED_KEYS } from '../src/input/bindings';
import { LAB_KEYS, LAB_LADDER, LAB_SPECIES, LAB_STATIONS } from '../src/ui/camlab';

test('the lab\'s size ladder: every size class, shortest first, each body playable, the first test\'s three on it', () => {
  const tiers = new Map(controlRoster(defaultRules, []).map((r) => [r.id, r.tier]));
  const classes = new Set<string>();
  let last = 0;
  for (const id of LAB_LADDER) {
    const sp = SPECIES_BY_ID[id];
    assert.ok(sp, `${id} is a species`);
    assert.notEqual(tiers.get(id), 'unavailable', `${id} can be played`);
    const h = anatomyOf(sp).height;
    assert.ok(h >= last, `${id} (${h.toFixed(2)} m) stands after a taller body (${last.toFixed(2)} m)`);
    last = h;
    classes.add(bodyOf(sp, defaultRules.size).sizeClass);
  }
  assert.deepEqual([...classes], defaultRules.size.classes.map((c) => c.id), 'every size class, in order');
  for (const id of LAB_SPECIES) assert.ok(LAB_LADDER.includes(id), `${id} is on the ladder`);
  // the short ones the owner named (2026-11-28), on keys 4 and 5
  assert.deepEqual(LAB_SPECIES.slice(3), ['diglett', 'azurill']);
  assert.equal(LAB_LADDER.length, 17);
  // the ends the review needs: the lowest eye and the tallest eye the roster has ready
  assert.equal(LAB_LADDER[0], 'tynamo');
  assert.ok(anatomyOf(SPECIES_BY_ID.celesteela).eye.up > 3.1);
});

test('the lab\'s keys are none of the game\'s default bindings; its start points are distinct', () => {
  const game = new Set<string>([...Object.values(DEFAULT_KEYS).flat(), ...RESERVED_KEYS]);
  const keys = [...Object.values(LAB_KEYS), ...LAB_SPECIES.map((_, i) => `Digit${i + 1}`)];
  assert.equal(new Set(keys).size, keys.length, 'one key each');
  for (const k of keys) assert.ok(!game.has(k), `${k} is a game key`);
  assert.equal(new Set(LAB_STATIONS.map((s) => s.id)).size, LAB_STATIONS.length);
});
