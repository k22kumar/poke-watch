// Environment art, trees and plants (task EA2c; docs/RENDER3D.md "Environment art (EA2c)"). Invariants and experiment
// probes, never a look value: the cards' light in sun is exactly the card before EA2c unless the environment base asks;
// the bench starts neutral (D35); the colour influence and the sun gain are their own parameters; the shipped values stay
// inside the camouflage lint in sun and in shade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BENCH_ID } from '../src/rules/maps/artbench';
import { ENV_LIGHTS, envArtOf } from '../src/rules/envart';
import { ACTOR_LIGHT, ACTOR_LIGHT_PRESETS, cardLight, cardSunTint, shadeTint } from '../src/rules/actorlight';
import { CONCEPT_VARIANTS, camouflage, spritePixels } from '../scripts/lib/rangelint';
import { lightAt } from '../src/render/world3d/lighting';

const Q = (s: string) => new URLSearchParams(s);

test('the card in sun: exactly as before EA2c without the base, and with today\'s light', () => {
  for (const sun of [[1, 1, 1], [1.2, 0.9, 0.6], [0.3, 0.3, 0.5]]) {
    assert.deepEqual(cardSunTint(sun, ENV_LIGHTS.today.cardColour, ENV_LIGHTS.today.cardSun), [1, 1, 1]);
  }
  const R = envArtOf(Q('envart=1'), 'range', 'meadow')!;
  assert.equal(R.light.cardSun, 1); assert.equal(R.light.cardColour, 0);
  // cardLight with no sun tint is EA2a's: 1 in sun
  const A = ACTOR_LIGHT_PRESETS[ACTOR_LIGHT.default];
  assert.deepEqual(cardLight(A, [0.9, 0.95, 1.1], 1), [1, 1, 1]);
});

test('D35: the bench starts on the concept sun with neutral cards, brighter in sun; influence and gain are their own parameters', () => {
  const B = envArtOf(Q(''), BENCH_ID, 'basin')!;
  assert.equal(B.lightName, 'concept');
  assert.equal(B.light.cardColour, 0, 'neutral: the Pokémon keep their own colours');
  assert.equal(B.light.cardNeutral, true);
  assert.ok(B.light.cardSun > 1, 'brighter in sun than the card before EA2c');
  const warm = ENV_LIGHTS.concept.override!.sunColour!;
  const t0 = cardSunTint(warm, 0, B.light.cardSun);
  assert.ok(Math.abs(t0[0] - t0[2]) < 1e-12, 'neutral: no colour cast');
  const t1 = cardSunTint(warm, 1, 1);
  assert.ok(t1[0] > t1[2], 'influence 1: the key light\'s warm colour');
  assert.ok(Math.abs(0.2126 * t1[0] + 0.7152 * t1[1] + 0.0722 * t1[2] - 1) < 1e-9, 'the colour at luminance 1: the gain alone sets the brightness');
  const P = envArtOf(Q('envcardk=0.4&envcardsun=1.25'), BENCH_ID, 'basin')!.light;
  assert.equal(P.cardColour, 0.4); assert.equal(P.cardSun, 1.25); assert.equal(P.cardNeutral, false);
  assert.equal(envArtOf(Q('envcard=world'), BENCH_ID, 'basin')!.light.cardColour, 1);
  assert.equal(envArtOf(Q('envcard=neutral'), BENCH_ID, 'basin')!.light.cardColour, 0);
  assert.equal(envArtOf(Q('envcardk=7'), BENCH_ID, 'basin')!.light.cardColour, 1, 'clamped');
  // the light override itself is untouched by the card's values
  assert.deepEqual(envArtOf(Q('envcardsun=1.3'), BENCH_ID, 'basin')!.light.override, ENV_LIGHTS.concept.override);
});

test('D35 and F208: the bench\'s shipped card light passes the camouflage lint in sun and in full shade, and clips little colour in sun', () => {
  const C0 = CONCEPT_VARIANTS['b-colour'](), L0 = ENV_LIGHTS.concept;
  const L = lightAt({ ...C0.S.time, light: L0.override! }, C0.S.time.hour), C = { ...C0, L };
  const A = ACTOR_LIGHT_PRESETS[ACTOR_LIGHT.default], tint = shadeTint(L.ambOpen, A.ambient);
  const sunTint = cardSunTint(L.sun, L0.cardColour, L0.cardSun);
  for (const species of [undefined, ['tynamo', 'charmander', 'hariyama', 'eternatus']]) {
    const sun = camouflage(C, { light: cardLight(A, tint, 1, sunTint), species });
    assert.deepEqual(sun.rows.filter((x) => !x.pass), [], 'in sun');
    const shade = camouflage(C, { light: cardLight(A, tint, 0, sunTint), L: { ...L, sun: [0, 0, 0] }, species });
    assert.deepEqual(shade.rows.filter((x) => !x.pass), [], 'in full shade');
    // "retain their recognizable colours": the gain pushes few sprite pixels past white
    let clipped = 0, n = 0;
    for (const sp of sun.species) {
      for (const p of spritePixels(sp)) {
        const a = p.map((x, i) => x * C.S.actor[i]), b = a.map((x, i) => x * sunTint[i]);
        if (b.some((x) => x > 1) && !a.some((x) => x > 1)) clipped++;
        n++;
      }
    }
    assert.ok(clipped / n < 0.02, `${((100 * clipped) / n).toFixed(2)} % of the sprite pixels newly clipped in sun`);
  }
});
