// The camera's subject outlines (render/framing.ts): a Pokémon with no measured art is framed from its size class, and
// the capture-only giants' fixture (scripts/lib/giants.ts, read by scripts/lib/silhouette.ts) holds only species the game
// does not have. X1b-2 (D52): the tile chase rig's composition criteria (A, B, C4, the look range and the fixed combat
// allowance of docs/THIRD_PERSON_IMPLEMENTATION.md §25) went with that rig and scripts/camframe.ts; the 3D rig's
// framing is tests/rig3d.test.ts' and tests/camlaw.test.ts' subject.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classOutline } from '../src/render/framing';
import { bodyOf } from '../src/rules/sizing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { framedSpecies, spriteOutline } from '../scripts/lib/silhouette';
import { FRAME_GIANTS, fixtureOnly } from '../scripts/lib/giants';

const ROSTER = framedSpecies();

test('the capture-only giants: in the fixture only while they are not game species', () => {
  assert.ok(fixtureOnly().length >= 2 || ['wailord', 'eternatus'].every((id) => SPECIES_BY_ID[id]), 'Wailord and Eternatus are checked: from the fixture or as game species');
  for (const id of Object.keys(FRAME_GIANTS)) assert.ok(!SPECIES_BY_ID[id], `${id} is a game species now (S2): switch to it and delete tests/fixtures/giants-frame.json`);
});

test('a subject with no measured art is framed from its size class: the medians of the measured roster', () => {
  const tops: number[] = [], reach: number[] = [];
  for (const id of ROSTER) { const o = spriteOutline(id)!.outline, v = bodyOf(SPECIES_BY_ID[id]).visualM; tops.push(o.top / v); reach.push(o.right / v); }
  const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1], c = classOutline(1);
  assert.ok(Math.abs(med(tops) - c.top) < 0.1 && Math.abs(med(reach) - c.right) < 0.1, `roster medians ${med(tops).toFixed(2)} / ${med(reach).toFixed(2)} of the visible core, fallback ${c.top} / ${c.right}`);
});
