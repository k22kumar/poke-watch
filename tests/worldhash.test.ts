// The golden map fingerprints (docs/WORLDGEN3D.md Q19.6, Q19.7, Q22.2; task G1a): every authored map regenerates to the
// gameplayHash recorded in tests/fixtures/worldhashes.json, beside the versions it was recorded under. A moved golden is
// a stop (Q19.6), never re-recorded to pass: a planned change bumps a version and says why (scripts/hashrule.ts).
// Recorded once Node and headless Chromium agreed (scripts/worldhash.ts, owner, G1a answer 7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { defaultRules } from '../src/rules/defaults';
import { generateAuthored, WORLD_VERSION } from '../src/world/gen';
import { gameplayHash } from '../src/world/hash';
import { MODEL_VERSION } from '../src/world/model';

const golden = JSON.parse(readFileSync('tests/fixtures/worldhashes.json', 'utf8')) as Record<string, { gameplayHash: string; modelVersion: number; worldVersion: number; requirementsHash: string | null }>;

test('worldhash: every authored map has its golden fingerprint, under today\'s versions', () => {
  assert.deepEqual(Object.keys(golden).sort(), Object.keys(AUTHORED_MAPS).sort());
  for (const [id, map] of Object.entries(AUTHORED_MAPS)) {
    const g = golden[id];
    assert.equal(g.modelVersion, MODEL_VERSION, `${id}: recorded under MODEL_VERSION ${g.modelVersion}`);
    assert.equal(g.worldVersion, WORLD_VERSION, `${id}: recorded under WORLD_VERSION ${g.worldVersion}`);
    assert.equal(gameplayHash(generateAuthored(map, defaultRules).model), g.gameplayHash, `${id}: its gameplayHash`);
  }
});
