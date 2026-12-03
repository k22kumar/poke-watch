// Pokémon in the world's light (task EA2a; src/rules/actorlight.ts; docs/RENDER3D.md "Pokémon in the world's light"):
// the default is `shade` (the owner's pick, EA2a-P), the card keeps its drawn colours in sun, the per-frame lists, and
// the default preset's readability on the 3D range in sun and in full shade (the roster camouflage lint, Q18.6, with
// the lit sprite colours: docs/ENVIRONMENT_ART.md 6.7).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACTOR_LIGHT, ACTOR_LIGHT_PRESETS, actorLightOf, blobDrawn, cardLight, shadeTint, sunRight, type ActorLightPreset } from '../src/rules/actorlight';
import { blobsFiltered, contactList } from '../src/render/world3d/actorlists';
import { CONCEPT_VARIANTS, camouflage, rangeLintCtx } from '../scripts/lib/rangelint';

const P = (q: string) => new URLSearchParams(q);
const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('actor light: no parameter or an unknown preset gives the default, `shade`', () => {
  const { label: _label, ...shade } = ACTOR_LIGHT_PRESETS.shade;
  assert.deepEqual(actorLightOf(P('')), { ...shade, preset: 'shade' });
  assert.deepEqual(actorLightOf(P('actorlight=today')), { ...shade, preset: 'shade' });
  assert.deepEqual(actorLightOf(P('actorlight=nope')), { ...shade, preset: 'shade' });
  for (const name of ['toString', 'constructor', '__proto__', 'hasOwnProperty'])
    assert.deepEqual(actorLightOf(P(`actorlight=${name}`)), { ...shade, preset: 'shade' }, `${name}: a name inherited from the object prototype is no preset`);
  assert.deepEqual(actorLightOf(P('mesh=range&alshade=0.2')), { ...shade, shade: 0.2, preset: 'shade' }, 'an override alone moves the default');
  assert.equal(ACTOR_LIGHT.default, 'shade', 'the owner\'s pick (2026-12-03, EA2a-P)');
});

test('actor light: a preset with its overrides, each clamped', () => {
  const a = actorLightOf(P('actorlight=shade'))!;
  assert.equal(a.preset, 'shade');
  assert.equal(a.shade, ACTOR_LIGHT_PRESETS.shade.shade);
  const b = actorLightOf(P('actorlight=shade&alshade=0.2&alambient=2&alcontact=-1&alcast=0.5&alcsize=0&alblob=keep'))!;
  assert.deepEqual([b.shade, b.ambient, b.contact, b.castStrength, b.contactSize, b.blob], [0.2, 1, 0, 0.5, 0.05, 'keep']);
  assert.equal(actorLightOf(P('actorlight=world&alshade=x'))!.shade, ACTOR_LIGHT_PRESETS.world.shade, 'a bad number is ignored');
  // softness: the sun shadow's filter radius in texels, 0 to ACTOR_LIGHT.maxSoftness
  assert.equal(actorLightOf(P('actorlight=cast&alsoft=3.5'))!.softness, 3.5);
  assert.equal(actorLightOf(P('actorlight=cast&alsoft=99'))!.softness, ACTOR_LIGHT.maxSoftness);
  assert.equal(actorLightOf(P('actorlight=cast&alsoft=-1'))!.softness, 0);
  assert.ok(/sun\.shadow\.radius = AL\.softness;/.test(readFileSync('src/render/three/view.ts', 'utf8')), 'the view applies it');
  assert.ok(ACTOR_LIGHT.default in ACTOR_LIGHT_PRESETS);
});

test('actor light: in sun every preset keeps the drawn colours; full shade keeps 1 − shade of the light', () => {
  const C = rangeLintCtx();
  for (const id of Object.keys(ACTOR_LIGHT_PRESETS) as ActorLightPreset[]) {
    const A = ACTOR_LIGHT_PRESETS[id], t = shadeTint(C.L.ambOpen, A.ambient);
    assert.deepEqual(cardLight(A, t, 1), [1, 1, 1], `${id}: in sun`);
    assert.ok(Math.abs(lum(cardLight(A, t, 0)) - (1 - A.shade)) < 1e-9, `${id}: in shade`);
  }
  assert.deepEqual(shadeTint(C.L.ambOpen, 0), [1, 1, 1], 'no sky colour: neutral');
  const sky = shadeTint(C.L.ambOpen, 1);
  assert.ok(Math.abs(lum(sky) - 1) < 1e-9 && sky[2] > sky[0], 'the sky\'s colour at luminance 1, cooler than neutral (meadow)');
});

test('actor light: the cast faces the sun: its right axis is level and square to the sun', () => {
  for (const d of [[0.259, 0.966, 0], [0.5, 0.8, 0.3], [-0.2, 0.7, -0.6]]) {
    const r = sunRight(d);
    assert.equal(r[1], 0);
    assert.ok(Math.abs(Math.hypot(...r) - 1) < 1e-12);
    assert.ok(Math.abs(r[0] * d[0] + r[2] * d[2]) < 1e-12);
  }
  assert.deepEqual(sunRight([0, 1, 0]), [1, 0, 0], 'a sun overhead: any level axis');
});

test('actor light: the oval stays only where the shadow map does not reach, or everywhere without shadows', () => {
  const out = { ...ACTOR_LIGHT_PRESETS.shade }, keep = { ...out, blob: 'keep' as const };
  const R = ACTOR_LIGHT.shadowReach;
  assert.equal(blobDrawn(out, true, R - 1, 0, 0, 0), false);
  assert.equal(blobDrawn(out, true, R + 1, 0, 0, 0), true);
  assert.equal(blobDrawn(out, false, 0, 0, 0, 0), true, '?shadow=0');
  assert.equal(blobDrawn(keep, true, 0, 0, 0, 0), true);
  // the reach fits the sun's shadow box about the player (render/three/view.ts SHADOW_EXTENT)
  const ext = Number(/SHADOW_EXTENT = (\d+(?:\.\d+)?)/.exec(readFileSync('src/render/three/view.ts', 'utf8'))![1]);
  assert.ok(R < ext, `${R} < ${ext}`);
  // the decal list: blobs (kind 0) near the player go, other kinds and far blobs stay, in order
  const d = (x: number, kind: number) => [x, 0, 0, 0.5, 0, 0, 0, 0.4, kind, 0, 0, 0];
  const src = { data: new Float32Array([...d(1, 0), ...d(2, 1), ...d(R + 5, 0), ...d(3, 0)]), count: 4 };
  const f = blobsFiltered(out, true, 0, 0, src, { data: new Float32Array(0), count: 0 })!;
  assert.deepEqual([f.count, f.data[0], f.data[8], f.data[12]], [2, 2, 1, R + 5]);
  assert.equal(blobsFiltered(keep, true, 0, 0, src, { data: new Float32Array(0), count: 0 }), src, 'keep: the list itself');
});

test('actor light: one contact disc per card inside the reach, sized by the card, fading with it', () => {
  const card = (x: number, w: number, scale: number, dissolve: number) => { const a = new Array(20).fill(0); a[0] = x; a[1] = 2; a[3] = scale; a[4] = w; a[13] = dissolve; return a; };
  const l = { data: new Float32Array([...card(0, 32, 1, 0), ...card(100, 32, 1, 0), ...card(1, 16, 2, 0.25)]), count: 3 };
  const o = contactList(ACTOR_LIGHT_PRESETS.shade, true, 0, 0, [l], { data: new Float32Array(0), count: 0 });
  assert.equal(o.count, 2, 'the far card keeps its oval and takes no disc');
  // 32 texels at 16 per metre: a 2 m card, its radius the preset's share of that width (a feel value, read from the data)
  const r = +(2 * ACTOR_LIGHT_PRESETS.shade.contactSize).toFixed(4);
  assert.deepEqual([...o.data.subarray(0, 5)].map((x) => +x.toFixed(4)), [0, 2.02, 0, r, 1]);
  assert.deepEqual([...o.data.subarray(8, 13)].map((x) => +x.toFixed(4)), [1, 2.02, 0, r, 0.75]);
  assert.equal(contactList(ACTOR_LIGHT_PRESETS.shade, false, 0, 0, [l], { data: new Float32Array(0), count: 0 }).count, 0, 'no shadows: every oval stays, no disc');
});

/** the brief's small and large Pokémon beyond the range's roster: Tynamo (Tiny), Hariyama (Extra Large, 2.6 m),
 *  Eternatus (Extra Large, 4.0 m, the largest drawn); Charmander is a featured hero */
const BRIEF_SPECIES = ['tynamo', 'hariyama', 'eternatus'];

test('actor light: the default preset leaves no range target, featured hero or the brief\'s small and large Pokémon camouflaged, in sun or in full shade, on the range\'s binding and the concept\'s', () => {
  for (const [name, C] of [['meadow', rangeLintCtx()], ['basin (d-concept)', CONCEPT_VARIANTS['d-concept']()]] as const) {
    const A = ACTOR_LIGHT_PRESETS[ACTOR_LIGHT.default], t = shadeTint(C.L.ambOpen, A.ambient);
    for (const species of [undefined, BRIEF_SPECIES]) {
      const sun = camouflage(C, { light: cardLight(A, t, 1), species });
      assert.deepEqual(sun.rows.filter((x) => !x.pass), [], `${name}: in sun`);
      const shade = camouflage(C, { light: cardLight(A, t, 0), L: { ...C.L, sun: [0, 0, 0] }, species });
      assert.ok(shade.rows.length >= shade.species.length * 10);
      if (species) assert.deepEqual(shade.species, species, 'the brief\'s species are linted');
      assert.deepEqual(shade.rows.filter((x) => !x.pass), [], `${name}: in full shade, against the world in shade`);
    }
  }
});
