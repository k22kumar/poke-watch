// The tidal habitat (Shoal Grotto, `tidal-cave`; docs/HABITATS.md "Tide"): the recipe launches through the regular map
// flow, replays validated seeds, and its lower hall opens and closes with the tide while both dry approaches stay viable.
// The live checks are scripts/habtide.ts (npx tsx scripts/habtide.ts 1 2 7 prints the same lines).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { generateHabitat, HABITATS } from '../src/world/habitat';
import { mapChecksum } from '../src/world/maps';
import { RECIPE, staticChecks} from '../scripts/habtide';

const SEEDS = [1, 2, 7];

test('validated seeds replay: same layout and checksum twice, every gate on the first attempt, both water states', () => {
  for (const s of [...SEEDS, 3, 4, 5, 101, 102, 103, ...HABITATS[RECIPE].fallbackSeeds]) {
    const a = generateHabitat({ recipe: RECIPE, seed: s }), b = generateHabitat({ recipe: RECIPE, seed: s }), H = a.gen!.hab!;
    assert.equal(mapChecksum(a), mapChecksum(b), `seed ${s}: the same map twice`);
    assert.deepEqual(H.tide!.tiles, b.gen!.hab!.tide!.tiles, `seed ${s}: the same tidal floor`);
    assert.equal(H.attempts, 1, `seed ${s}: accepted on its first attempt (${H.rejections.map((r) => r.failed.join('+')).join('; ')})`);
    assert.deepEqual(H.gates.filter((g) => !g.ok).map((g) => `${g.id}: ${g.value}`), [], `seed ${s}`);
    for (const id of ['reach:base', 'reach:flooded', 'independent:base', 'independent:flooded', 'tide:dry', 'tide:exit', 'tide:shortcut', 'tide:swim']) assert.ok(H.gates.some((g) => g.id === id && g.ok), `seed ${s}: ${id}`);
  }
});

test('more seeds: the static route and gate checks', () => {
  for (const s of [3, 4, 5, 6, 8, 9, 10]) for (const c of staticChecks(s)) assert.ok(c.ok, `seed ${s} ${c.id}: ${c.detail}`);
});
