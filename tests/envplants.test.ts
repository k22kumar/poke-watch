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
import { readFileSync } from 'node:fs';
import { ART_BENCH } from '../src/rules/maps/artbench';
import { ASSET_FAMILIES, ENV_PATHS, ENV_PIECE_FAMILY, ENV_PLANTING, ENV_PROPS, ENV_SLOTS, ENV_TERMS_R2, GREAT_TREE_AT, VEG_FAMILIES } from '../src/rules/envart';
import { parseEam, partsOf, variantBounds, variantOf, type EamFile } from '../src/render/world3d/eam';
import { ARCHETYPES } from '../src/rules/archetypes';
import { authoredModel } from '../src/world/gen';
import { defaultRules } from '../src/rules/defaults';
import { buildWorld } from '../src/render/world3d/mesh';
import { placeVegetation } from '../src/render/world3d/envplace';
import { envelope } from '../src/rules/envelope';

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

// ---- the vegetation families (EA2c): files, budgets, fits, placement --------------------------------------------------

const fileOf = (id: string): EamFile => { const b = readFileSync(VEG_FAMILIES[id].file); return parseEam(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };

test('the vegetation files: the pinned Blender, the seeds, the budgets, every part in one of its family\'s colour slots', () => {
  for (const [id, F] of Object.entries(VEG_FAMILIES)) {
    assert.equal(ASSET_FAMILIES[id], F, `${id} is an asset family`);
    const f = fileOf(id);
    assert.equal(f.meta.blender, '5.3.0', id); assert.deepEqual(f.meta.seeds, F.seeds, id);
    assert.equal(f.meta.variants.length, F.seeds.length, id);
    f.meta.variants.forEach((v, k) => {
      assert.ok(v.icount / 3 <= F.budget, `${id} variant ${k}: ${v.icount / 3} triangles of ${F.budget}`);
      const parts = partsOf(f, k, id);
      assert.equal(parts.reduce((a, p) => a + p.icount, 0), v.icount, `${id} ${k}: the parts cover every index`);
      for (const p of parts) { assert.ok(ENV_SLOTS[p.slot], `${id}: slot ${p.slot}`); assert.ok(F.roles.includes(p.slot), `${id}: slot ${p.slot} is one of its roles ${F.roles}`); }
      const g = variantOf(f, k);
      assert.ok(g.indices.every((i) => i < g.positions.length / 3), `${id} ${k}: indices`);
    });
    for (let i = 0; i < f.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(f.normals[i], f.normals[i + 1], f.normals[i + 2]) - 1) < 1e-4);
    assert.ok(f.ao.every((a) => a >= 0 && a <= 1) && f.shade.every((s) => s >= 0.5 && s <= 1.5), id);
  }
});

test('the fits: a tree\'s trunk inside its proxy to 3.70 m and no leaf below 3.75 m; a stump inside its box with its top at 0.45 m', () => {
  const T = ARCHETYPES.tree, tb = T.proxy[0], tol = T.tolerance, lim = envelope(defaultRules).dressing;
  const f = fileOf(ENV_PIECE_FAMILY.artbench.tree);
  f.meta.variants.forEach((_, k) => {
    const g = variantOf(f, k);
    for (const p of partsOf(f, k, 'x')) {
      for (let i = p.ifirst; i < p.ifirst + p.icount; i++) {
        const v = g.indices[i], x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
        if (p.slot === 'leaf') assert.ok(y >= 3.75 - 1e-3, `variant ${k}: a leaf at ${y.toFixed(3)} m, under reach`);
        // the trunk to the proxy's top, above the flare; the flare stays under the decoration limit
        if (p.slot === 'bark' && y > lim && y < tb.h) assert.ok(Math.abs(x) <= tb.w / 2 + tol && Math.abs(z) <= tb.d / 2 + tol, `variant ${k}: bark at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) outside the proxy and its tolerance`);
      }
    }
  });
  const S = ARCHETYPES.stump, sb = S.proxy[0], fs = fileOf(ENV_PIECE_FAMILY.artbench.stump);
  fs.meta.variants.forEach((_, k) => {
    const g = variantOf(fs, k), b = variantBounds(fs, k);
    assert.ok(Math.abs(b.height - sb.h) <= S.tolerance, `variant ${k}: top at ${b.height.toFixed(3)} m, the proxy's ${sb.h}`);
    for (let v = 0; v < g.positions.length / 3; v++) {
      const x = g.positions[v * 3], y = g.positions[v * 3 + 1], z = g.positions[v * 3 + 2];
      if (y > lim) assert.ok(Math.abs(x) <= sb.w / 2 + S.tolerance && Math.abs(z) <= sb.d / 2 + S.tolerance, `variant ${k}: (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
    }
    // the cut top is flat (a walked step): every endgrain vertex within 2 cm of the proxy's top
    for (const p of partsOf(fs, k, 'x').filter((q) => q.slot === 'endgrain')) for (let i = p.ifirst; i < p.ifirst + p.icount; i++) assert.ok(Math.abs(g.positions[g.indices[i] * 3 + 1] - sb.h) < 0.02);
  });
});

test('the great tree records the sockets its roots join (EA2d) at its buttresses\' feet', () => {
  const meta = fileOf('great-tree').meta as unknown as { sockets?: { at: number[]; dir: number[]; width: number }[][] };
  const s = meta.sockets![0];
  assert.equal(s.length, 6);
  for (const k of s) { assert.ok(Math.abs(k.at[1]) < 0.05, 'at the ground'); assert.ok(Math.hypot(k.at[0], k.at[2]) > 3, 'outside the trunk'); assert.ok(k.width > 0); }
});

test('GT: the placed great tree stays past the camera keep-out below any camera on the bench; only its crown overhangs, and the band\'s tall families keep off its foot', () => {
  const e = authoredModel(ART_BENCH, defaultRules), E = envelope(defaultRules), B = e.model.bounds;
  const P = ENV_PROPS[BENCH_ID].find((p) => p.family === 'great-tree')!;
  assert.deepEqual(P.at, GREAT_TREE_AT);
  // the highest camera: the bench's highest floor plus the camera's ceiling above the feet, and a metre's margin
  const low = Math.max(...e.model.spaces.map((s) => s.floor)) + E.camera.ceiling + 1;
  const f = fileOf('great-tree'), g = variantOf(f, 0), c = Math.cos(P.yaw), sn = Math.sin(P.yaw);
  let nearest = Infinity, overhang = 0, lowest = Infinity;
  for (let v = 0; v < g.positions.length / 3; v++) {
    const lx = g.positions[v * 3] * P.scale, y = g.positions[v * 3 + 1] * P.scale + (P.y ?? 0), lz = g.positions[v * 3 + 2] * P.scale;
    // three.js's turn about +y (envassets.ts setFromAxisAngle(up, yaw))
    const x = P.at[0] + lx * c + lz * sn, z = P.at[1] - lx * sn + lz * c;
    const out = Math.max(B.min[0] - x, x - B.max[0], B.min[2] - z, z - B.max[2]);
    if (y < low) nearest = Math.min(nearest, out);
    else if (out < E.camera.keepOut) { overhang++; lowest = Math.min(lowest, y); }
  }
  assert.ok(nearest >= E.camera.keepOut, `below ${low.toFixed(2)} m the tree comes ${nearest.toFixed(2)} m past the edge, inside the ${E.camera.keepOut} m keep-out`);
  assert.ok(overhang === 0 || lowest > 9, `the overhang inside the keep-out starts at ${lowest.toFixed(2)} m: the crown, above every camera`);
  // the band beyond the edge keeps its tall families off the tree's foot
  const b = buildWorld(e.model, { normalMode: () => 'flat', creaseAngle: 30, env: { terms: ENV_TERMS_R2, paths: ENV_PATHS[BENCH_ID] } });
  const placed = placeVegetation({ model: e.model, field: b.envField!, planting: ENV_PLANTING[BENCH_ID], limit: E.dressing, keepOut: E.camera.keepOut });
  const near = placed.filter((p) => Math.hypot(p.at[0] - P.at[0], p.at[1] - P.at[1]) < 11);
  assert.deepEqual(near.map((p) => p.rule), []);
});

test('the planting: deterministic; everything in reach under the decoration limit, off the paths and out of the water; tall families only beyond the keep-out', () => {
  const e = authoredModel(ART_BENCH, defaultRules), E = envelope(defaultRules);
  const b = buildWorld(e.model, { normalMode: () => 'flat', creaseAngle: 30, env: { terms: ENV_TERMS_R2, paths: ENV_PATHS[BENCH_ID] } });
  const I = { model: e.model, field: b.envField!, planting: ENV_PLANTING[BENCH_ID], limit: E.dressing, keepOut: E.camera.keepOut };
  const a = placeVegetation(I);
  assert.deepEqual(placeVegetation(I), a, 'deterministic');
  const B = e.model.bounds, F = b.envField!, liquids = e.model.volumes.filter((v) => v.kind === 'liquid');
  let inReach = 0, beyond = 0;
  for (const p of a) {
    const [x, z] = p.at, out = Math.max(B.min[0] - x, x - B.max[0], B.min[2] - z, z - B.max[2]);
    if (out > 0) {
      beyond++;
      assert.ok(out >= E.camera.keepOut, `${p.rule} at (${x.toFixed(1)}, ${z.toFixed(1)}): ${out.toFixed(2)} m beyond the edge, inside the camera keep-out`);
      continue;
    }
    inReach++;
    assert.ok(p.height <= E.dressing + 1e-9, `${p.rule} at (${x.toFixed(1)}, ${z.toFixed(1)}): ${p.height.toFixed(3)} m over the decoration limit`);
    assert.ok(!liquids.some((v) => x > v.box.min[0] && x < v.box.max[0] && z > v.box.min[2] && z < v.box.max[2]), `${p.rule} in a liquid`);
    const i = Math.floor((x - F.x0) / F.cell), j = Math.floor((z - F.z0) / F.cell);
    assert.ok(F.data[(j * F.nx + i) * 4] >= 0, `${p.rule} on a path`);
  }
  assert.ok(inReach > 300 && beyond > 100, `${inReach} in reach, ${beyond} beyond`);
  for (const R of ENV_PLANTING[BENCH_ID].rules.filter((r) => r.where !== 'beyond')) assert.ok(R.height[1] <= E.dressing, `${R.id}: its range tops out under the limit`);
});

test('F218 for the plants: the colours of the plants in reach leave no Pokémon camouflaged, under the concept light, in sun and in full shade', () => {
  const C0 = CONCEPT_VARIANTS['b-colour'](), L0 = ENV_LIGHTS.concept;
  const L = lightAt({ ...C0.S.time, light: L0.override! }, C0.S.time.hour), C = { ...C0, L };
  const A = ACTOR_LIGHT_PRESETS[ACTOR_LIGHT.default], tint = shadeTint(L.ambOpen, A.ambient), sunTint = cardSunTint(L.sun, L0.cardColour, L0.cardSun);
  const inReach = new Set(ENV_PLANTING[BENCH_ID].rules.filter((r) => r.where !== 'beyond').flatMap((r) => VEG_FAMILIES[r.family].roles));
  for (const f of Object.values(ENV_PIECE_FAMILY[BENCH_ID])) for (const s of VEG_FAMILIES[f].roles) inReach.add(s);
  const tops = [...inReach].filter((s) => ENV_SLOTS[s].colour).map((s) => ({ name: s, base: ENV_SLOTS[s].colour! }));
  assert.ok(tops.length >= 4);
  for (const species of [undefined, ['tynamo', 'charmander', 'hariyama', 'eternatus']]) {
    const sun = camouflage(C, { light: cardLight(A, tint, 1, sunTint), species, extraTops: tops });
    assert.deepEqual(sun.rows.filter((x) => !x.pass), [], 'in sun');
    const shade = camouflage(C, { light: cardLight(A, tint, 0, sunTint), L: { ...L, sun: [0, 0, 0] }, species, extraTops: tops });
    assert.deepEqual(shade.rows.filter((x) => !x.pass), [], 'in full shade');
  }
});
