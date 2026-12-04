// Environment art's base (task EA2b; docs/RENDER3D.md "Environment art (EA2b)"). Invariants, never a look value: the base
// is off unless asked (so the range's frames and the page are as before), it is deterministic, its bakes obey their
// definitions (a crease is darker than open ground, the blend sums to one and puts dirt on a path), refining the ground
// keeps its shape, and the art bench is a map the world gates pass that stays outside the golden set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { authoredModel } from '../src/world/gen';
import { defaultRules } from '../src/rules/defaults';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { ART_BENCH, BENCH_ID, BENCH_POSES } from '../src/rules/maps/artbench';
import { BENCH_MAPS, mapById } from '../src/rules/maps';
import { ASSET_FAMILIES, ENV_ON_BY_DEFAULT, ENV_PATHS, ENV_TERMS, envArtOf } from '../src/rules/envart';
import { buildWorld } from '../src/render/world3d/mesh';
import { TopField } from '../src/render/world3d/topfield';
import { contactAO, distToPath, groundBlend, refine, valueNoise } from '../src/render/world3d/envbake';
import { gameplayHash } from '../src/world/hash';
import { parseEam, variantOf } from '../src/render/world3d/eam';

const Q = (s: string) => new URLSearchParams(s);
const opts = { normalMode: () => 'flat' as const, creaseAngle: 30 };

test('the base is off unless asked: the range, an empty query, envart=0', () => {
  assert.equal(envArtOf(Q(''), 'range', 'meadow'), null);
  assert.equal(envArtOf(Q('envart=0'), 'range', 'meadow'), null);
  assert.equal(envArtOf(Q('envart=0'), BENCH_ID, 'basin'), null, 'the bench can be compared with it off');
  assert.ok(envArtOf(Q('envart=1'), 'range', 'meadow'));
  assert.ok(envArtOf(Q(''), BENCH_ID, 'basin'), 'the bench draws with it unless told otherwise');
  assert.deepEqual([...ENV_ON_BY_DEFAULT], [BENCH_ID]);
});

test('the dev overrides are read as numbers and clamp at zero', () => {
  const L = envArtOf(Q('envart=1&envao=0.9&envlit=-3&envvar=0&envreach=2&envfog=0.5&envhour=16'), 'range', 'basin')!;
  assert.equal(L.terms.ao, 0.9); assert.equal(L.terms.litTop, 0); assert.equal(L.terms.varValue, 0); assert.equal(L.terms.aoReach, 2);
  assert.equal(L.atmosphere.fogScale, 0.5); assert.equal(L.atmosphere.hour, 16);
  assert.ok(ENV_TERMS.ao > 0 && ENV_TERMS.ao !== 0.9, 'the defaults are not mutated by a page\'s overrides');
});

test('value noise is deterministic, in 0..1 and smooth', () => {
  for (let i = 0; i < 200; i++) { const x = i * 0.37 - 20, z = i * 0.91, a = valueNoise(x, z, 3, 1); assert.equal(a, valueNoise(x, z, 3, 1)); assert.ok(a >= 0 && a <= 1); assert.ok(Math.abs(a - valueNoise(x + 0.01, z, 3, 1)) < 0.05); }
});

test('refine: the same plane and area, pieces within a cell, welded, count follows the area not the triangles', () => {
  const quad = (w: number, d: number) => [[0, 0, 0, w, 0, 0, w, 0, d, 0, 0, d], [0, 1, 2, 0, 2, 3]] as const;
  const cell = 0.75, [P, I] = quad(8, 6), r = refine(P, I, cell);
  assert.equal(r.capped, false);
  let area = 0;
  for (let t = 0; t < r.indices.length; t += 3) {
    const v = (k: number) => [r.positions[r.indices[t + k] * 3], r.positions[r.indices[t + k] * 3 + 1], r.positions[r.indices[t + k] * 3 + 2]];
    const a = v(0), b = v(1), c = v(2);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= cell * Math.SQRT2 + 1e-5);
    assert.equal(a[1], 0);
    area += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;
  }
  assert.ok(Math.abs(area - 48) < 1e-4, `area ${area}`);
  const cells = Math.ceil(8 / cell) * Math.ceil(6 / cell);
  assert.ok(r.indices.length / 3 <= cells * 2 + cells, `${r.indices.length / 3} triangles for ${cells} cells`);
  assert.ok(r.positions.length / 3 <= (Math.ceil(8 / cell) + 2) * (Math.ceil(6 / cell) + 2) + 8, 'vertices are shared');
  // a long thin sliver costs by its area: 90 m long, 0.2 m wide is about 120 cells, not 8,000 triangles
  const sl = refine([0, 0, 0, 90, 0, 0.1, 90, 0, 0.3], [0, 1, 2], cell);
  assert.ok(sl.indices.length / 3 < 400, `${sl.indices.length / 3} triangles for a sliver`);
  assert.equal(refine(...quad(0.5, 0.5), 100).indices.length, 6, 'a surface inside one cell is not cut');
  assert.equal(refine(P, I, 0.01, 50).capped, true);
  // a slope keeps its plane: y is a linear function of x and z over the piece
  const sp = refine([0, 0, 0, 4, 2, 0, 4, 2, 4, 0, 0, 4], [0, 1, 2, 0, 2, 3], 1);
  for (let i = 0; i < sp.positions.length; i += 3) assert.ok(Math.abs(sp.positions[i + 1] - sp.positions[i] / 2) < 1e-5);
});

test('the bench builds with the base: channels on, a crease darker than open ground, the blend sums to one', () => {
  const rules = defaultRules, e = authoredModel(ART_BENCH, rules);
  const off = buildWorld(e.model, opts), on = buildWorld(e.model, { ...opts, env: { terms: ENV_TERMS, paths: ENV_PATHS[BENCH_ID] } });
  assert.ok(off.chunks.every((c) => !c.ao && !c.blend), 'with no base, no channel is made');
  const ground = on.chunks.find((c) => c.role === 'ground')!;
  assert.ok(ground.ao && ground.blend);
  assert.ok(ground.positions.length / 3 > off.chunks.find((c) => c.role === 'ground')!.positions.length / 3 * 20, 'the ground is refined');
  for (let i = 0; i < ground.blend!.length; i += 4) { const s = ground.blend![i] + ground.blend![i + 1] + ground.blend![i + 2] + ground.blend![i + 3]; assert.ok(Math.abs(s - 1) < 1e-4); }
  // the foot of the terrace's wall is darker than open meadow (the terrace is the plan's west, its south face at z = -6)
  const f = TopField.of(e.model);
  const foot = contactAO(f, -22, 0, -5.8, 0, 1, 0, ENV_TERMS.aoReach), open = contactAO(f, 0, 0, 25, 0, 1, 0, ENV_TERMS.aoReach);
  assert.ok(foot < open - 0.15, `wall foot ${foot.toFixed(2)} against open ${open.toFixed(2)}`);
  assert.ok(open > 0.95);
  // dirt on the path's centre, grass far from it, bank soil at the water's edge
  const w = new Float32Array(4), pools = [{ x0: 16, z0: 8, x1: 32, z1: 22, top: -0.25 }], paths = ENV_PATHS[BENCH_ID];
  groundBlend(f, ENV_TERMS, paths, pools, 8, 0, 9, w); assert.ok(w[1] > 0.7, `path centre dirt ${w[1].toFixed(2)}`);
  groundBlend(f, ENV_TERMS, paths, pools, -30, 0, 30, w); assert.ok(w[0] > 0.9, `far meadow grass ${w[0].toFixed(2)}`);
  groundBlend(f, ENV_TERMS, [], pools, 15.5, 0, 15, w); assert.ok(w[3] > 0.5, `bank ${w[3].toFixed(2)}`);
  assert.ok(distToPath(paths[0], 8, 9) < 1.5);
});

test('the bake is deterministic', () => {
  const e = authoredModel(ART_BENCH, defaultRules), o = { ...opts, env: { terms: ENV_TERMS, paths: ENV_PATHS[BENCH_ID] } };
  const a = buildWorld(e.model, o), b = buildWorld(e.model, o);
  assert.deepEqual(a.chunks.map((c) => [...(c.ao ?? [])].slice(0, 400)), b.chunks.map((c) => [...(c.ao ?? [])].slice(0, 400)));
  assert.deepEqual(a.chunks.map((c) => [...(c.blend ?? [])].slice(0, 400)), b.chunks.map((c) => [...(c.blend ?? [])].slice(0, 400)));
});

test('the art bench is reached by name, outside the golden set, and has its four poses', () => {
  assert.equal(mapById(BENCH_ID), ART_BENCH);
  assert.equal(mapById('range'), AUTHORED_MAPS.range);
  assert.equal(mapById('nope'), undefined);
  assert.equal(mapById('toString'), undefined, 'a prototype name is no map');
  assert.ok(!(BENCH_ID in AUTHORED_MAPS) && BENCH_ID in BENCH_MAPS);
  assert.equal(BENCH_POSES.length, 4);
  assert.equal(gameplayHash(authoredModel(ART_BENCH, defaultRules).model), gameplayHash(authoredModel(ART_BENCH, defaultRules).model));
});

test('the committed marker file parses: three variants, inside the budget, unit normals, occlusion 0..1, 1 m tall', async () => {
  const { readFileSync } = await import('node:fs');
  const b = readFileSync(ASSET_FAMILIES['bench-marker'].file), f = parseEam(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  assert.equal(f.meta.variants.length, ASSET_FAMILIES['bench-marker'].seeds.length);
  assert.deepEqual(f.meta.seeds, ASSET_FAMILIES['bench-marker'].seeds);
  assert.equal(f.meta.blender, '5.3.0', 'the file was made by the pinned Blender');
  f.meta.variants.forEach((v, k) => {
    assert.ok(v.icount / 3 <= ASSET_FAMILIES['bench-marker'].budget, `variant ${k}: ${v.icount / 3} triangles`);
    const g = variantOf(f, k);
    assert.ok(g.indices.every((i) => i < g.positions.length / 3));
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < g.positions.length; i += 3) { lo = Math.min(lo, g.positions[i + 1]); hi = Math.max(hi, g.positions[i + 1]); }
    assert.ok(Math.abs(lo) < 0.02 && hi > 0.9 && hi < 1.05, `variant ${k} stands from ${lo.toFixed(3)} to ${hi.toFixed(3)} m`);
  });
  for (let i = 0; i < f.normals.length; i += 3) assert.ok(Math.abs(Math.hypot(f.normals[i], f.normals[i + 1], f.normals[i + 2]) - 1) < 1e-4);
  assert.ok(f.ao.every((a) => a >= 0 && a <= 1));
  assert.ok(Math.min(...f.ao) < 0.7 && Math.max(...f.ao) > 0.9, 'the bake has a crease and open faces');
  assert.throws(() => parseEam(new ArrayBuffer(16)), /bad magic/);
});

test('the asset family records name a committed file and a budget', async () => {
  const { existsSync } = await import('node:fs');
  for (const f of Object.values(ASSET_FAMILIES)) {
    assert.ok(f.budget > 0 && f.seeds.length > 0 && f.roles.length > 0, f.id);
    if (f.generator === 'blender') { assert.ok(f.script && f.tool, f.id); assert.ok(existsSync(f.script!), `${f.id}: ${f.script}`); assert.ok(existsSync(f.file), `${f.id}: ${f.file}`); }
  }
});

// ---- round 2 (task EA2b-R, D33): the field, the rounds, the light as data, readability on the new colours ----------
import { ENV_LIGHTS, ENV_ROUNDS, ENV_TERMS_R2 } from '../src/rules/envart';
import { bakeField, FIELD_REACH } from '../src/render/world3d/envfield';
import { lightingAt, type MapTime } from '../src/rules/styles/timeofday';
import { CONCEPT_VARIANTS, camouflage } from '../scripts/lib/rangelint';
import { lightAt } from '../src/render/world3d/lighting';
import { ACTOR_LIGHT, ACTOR_LIGHT_PRESETS, cardLight, shadeTint } from '../src/rules/actorlight';
import { resolve } from '../src/rules/styles/resolve';

test('round 2: the bench defaults to round 2 and the concept light; round 1 and today\'s light stay reachable', () => {
  const r2 = envArtOf(Q(''), BENCH_ID, 'basin')!, r1 = envArtOf(Q('envround=1&envlight=today'), BENCH_ID, 'basin')!;
  assert.equal(r2.round, '2'); assert.equal(r2.lightName, 'concept');
  assert.deepEqual(r2.terms, ENV_TERMS_R2); assert.deepEqual(r1.terms, ENV_TERMS);
  assert.equal(r1.light.override, null, 'today\'s light changes nothing');
  assert.deepEqual(r2.light.override, ENV_LIGHTS.concept.override);
  assert.equal(ENV_TERMS.field, 0, 'round 1 has no field'); assert.ok(ENV_TERMS_R2.field > 0 && ENV_TERMS_R2.groundCell === 0, 'round 2 paints from the field and refines nothing');
  // the field off brings round 1's per-vertex blend back, on its refined ground
  const off = envArtOf(Q('envfield=0'), BENCH_ID, 'basin')!;
  assert.equal(off.terms.blend, ENV_TERMS.blend); assert.equal(off.terms.groundCell, ENV_TERMS.groundCell);
  // every light value is its own parameter
  const L = envArtOf(Q('envsunh=25&envsunturn=90&envsunk=1.3&envamb=0.7&envsun=ffcc88&envshade=8899ff&envcard=neutral'), BENCH_ID, 'basin')!.light;
  assert.equal(L.override!.sunHeight, 25); assert.equal(L.override!.sunTurn, 90); assert.equal(L.override!.sunK, 1.3); assert.equal(L.override!.ambK, 0.7);
  assert.deepEqual(L.override!.sunColour, [1, 0.8, 136 / 255]); assert.deepEqual(L.override!.shadeColour, [136 / 255, 153 / 255, 1]); assert.equal(L.cardNeutral, true);
  assert.equal(envArtOf(Q('envsunh=200'), BENCH_ID, 'basin')!.light.override!.sunHeight, 89, 'the height is clamped above the horizon');
  assert.ok(ENV_LIGHTS.concept.override!.sunHeight! < 60, 'the concept light is a lower sun than 11:00\'s 75°');
  assert.deepEqual(Object.keys(ENV_ROUNDS).sort(), ['1', '2']);
  assert.equal(envArtOf(Q(''), 'range', 'meadow'), null, 'the range is untouched');
  // D33 answer 1: the concept light is the bench's; the range with the base asked for keeps today's light unless asked
  const R = envArtOf(Q('envart=1'), 'range', 'meadow')!;
  assert.equal(R.lightName, 'today'); assert.equal(R.light.override, null);
  assert.equal(envArtOf(Q('envart=1&envlight=concept'), 'range', 'meadow')!.lightName, 'concept', 'reachable when asked');
});

test('round 2: the light override goes through lightingAt, each value apart; none leaves the light as it was', () => {
  const S = resolve('lowpoly', 'basin'), t = S.time, h = t.hour, base = lightingAt(t, h);
  assert.deepEqual(lightingAt({ ...t, light: {} }, h), base, 'an empty override changes nothing');
  const up = (L: ReturnType<typeof lightingAt>) => L.sun.intensity * L.sunDir[1];
  const low = lightingAt({ ...t, light: { sunHeight: 40 } }, h);
  assert.ok(Math.abs(Math.asin(low.sunDir[1]) * 180 / Math.PI - 40) < 1e-6, 'the height asked for');
  assert.ok(Math.abs(up(low) - up(base)) < 1e-9, 'an open top takes the key light it took: the height alone moves the shadows, not the brightness');
  assert.ok(Math.abs(Math.hypot(...low.sunDir) - 1) < 1e-9);
  assert.deepEqual(low.ambient, base.ambient, 'the height leaves the shade alone');
  const turned = lightingAt({ ...t, light: { sunHeight: 40, sunTurn: 90 } }, h);
  assert.ok(Math.abs(turned.sunDir[0] * low.sunDir[0] + turned.sunDir[2] * low.sunDir[2]) < 1e-9, 'a quarter turn about the vertical');
  const k = lightingAt({ ...t, light: { sunK: 1.5 } }, h);
  assert.ok(Math.abs(k.sun.intensity - base.sun.intensity * 1.5) < 1e-9); assert.deepEqual(k.sunDir, base.sunDir);
  const col = lightingAt({ ...t, light: { sunColour: [1, 0.8, 0.6] } }, h);
  assert.ok(Math.abs(0.2126 * col.sun.colour[0] + 0.7152 * col.sun.colour[1] + 0.0722 * col.sun.colour[2] - 1) < 1e-9, 'the colour is scaled to luminance 1');
  assert.ok(col.sun.colour[0] > col.sun.colour[2], 'warm');
  const shade = lightingAt({ ...t, light: { shadeColour: [0.7, 0.8, 1.05], ambK: 0.9 } }, h);
  assert.ok(shade.ambient.open[2][2] / shade.ambient.open[2][0] > base.ambient.open[2][2] / base.ambient.open[2][0], 'the shade cooler');
  assert.deepEqual(shade.sun, base.sun, 'the shade leaves the key light alone');
  // the render side's one path carries it
  const m: MapTime = { ...t, light: ENV_LIGHTS.concept.override! };
  assert.deepEqual(lightAt(m, h).sunDir, lightingAt(m, h).sunDir);
});

test('round 2: the field reads the bench: dirt on the paths, the pond\'s edge, the walls\' feet on their low side, a crease', () => {
  const e = authoredModel(ART_BENCH, defaultRules), b = buildWorld(e.model, { ...opts, env: { terms: ENV_TERMS_R2, paths: ENV_PATHS[BENCH_ID] } });
  const F = b.envField!;
  assert.ok(F, 'round 2 bakes the field');
  assert.ok(!b.chunks.some((c) => c.blend), 'and no per-vertex blend');
  const at = (x: number, z: number) => { const i = Math.floor((x - F.x0) / F.cell), j = Math.floor((z - F.z0) / F.cell), k = j * F.nx + i; return { path: F.data[k * 4], water: F.data[k * 4 + 1], foot: F.data[k * 4 + 2], ao: F.data[k * 4 + 3], h: F.height[k] }; };
  assert.ok(at(8, 9).path < -0.3, `inside the path: ${at(8, 9).path}`);
  assert.ok(at(-30, 30).path > 5, 'far from it');
  assert.equal(at(20, 15).water, 0, 'in the pond'); assert.ok(Math.abs(at(15, 15).water - 1) < 0.2, `1 m from the pond: ${at(15, 15).water}`);
  // the terrace's south face stands at z = -6 (2 m): its foot on the meadow side, not on its top
  assert.ok(at(-22, -5.8).foot < 0.4, `the foot: ${at(-22, -5.8).foot}`);
  assert.ok(at(-22, -3).foot > 2.5 && at(-22, -3).foot < 3.5, `3 m out: ${at(-22, -3).foot}`);
  assert.ok(at(-26, -14).foot > 5 && at(-26, -14).foot <= FIELD_REACH, 'on the terrace\'s top no foot is near');
  assert.ok(at(-22, -5.8).ao < at(0, 25).ao - 0.1, 'the foot is a crease');
  assert.ok(Math.abs(at(-26, -14).h - 2) < 0.05 && Math.abs(at(0, 25).h) < 0.05, 'the height channel');
  assert.ok(F.feet >= 4, `${F.feet} feet`);
  const again = buildWorld(e.model, { ...opts, env: { terms: ENV_TERMS_R2, paths: ENV_PATHS[BENCH_ID] } }).envField!;
  assert.deepEqual([...again.data], [...F.data], 'deterministic'); assert.deepEqual([...again.height], [...F.height]);
  assert.equal(buildWorld(e.model, { ...opts, env: { terms: ENV_TERMS, paths: ENV_PATHS[BENCH_ID] } }).envField, undefined, 'round 1 bakes none');
});

test('round 2 (F218): the new ground colours leave no range target, featured hero or small and large Pokémon camouflaged, under the concept light and today\'s, in sun and in full shade', () => {
  const T = ENV_TERMS_R2, grass = resolve('lowpoly', 'basin').roles.ground.base;
  const mul = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x * b[i]) as [number, number, number];
  const tops = [
    { name: 'dirt', base: T.dirtColour }, { name: 'dirt deep', base: T.dirtDeep }, { name: 'lush grass', base: T.grassLush }, { name: 'moss', base: T.mossColour },
    { name: 'bank soil', base: T.bankSoil }, { name: 'bank damp', base: T.bankDamp }, { name: 'damp grass', base: mul(grass, T.dampColour) },
    { name: 'damp lush', base: mul(T.grassLush, T.dampColour) },
  ];
  for (const lightName of ['concept', 'today']) {
    const C0 = CONCEPT_VARIANTS['b-colour'](), o = ENV_LIGHTS[lightName].override;
    const L = o ? lightAt({ ...C0.S.time, light: o }, C0.S.time.hour) : C0.L, C = { ...C0, L };
    const A = ACTOR_LIGHT_PRESETS[ACTOR_LIGHT.default], tint = shadeTint(L.ambOpen, A.ambient), sl = 0.2126 * L.sun[0] + 0.7152 * L.sun[1] + 0.0722 * L.sun[2];
    const warm = L.sun.map((c) => c / sl) as [number, number, number];
    for (const species of [undefined, ['tynamo', 'hariyama', 'eternatus']]) {
      const sun = camouflage(C, { light: mul(cardLight(A, tint, 1), warm), species, extraTops: tops });
      assert.deepEqual(sun.rows.filter((x) => !x.pass), [], `${lightName}: in sun`);
      const shade = camouflage(C, { light: cardLight(A, tint, 0), L: { ...L, sun: [0, 0, 0] }, species, extraTops: tops });
      assert.deepEqual(shade.rows.filter((x) => !x.pass), [], `${lightName}: in full shade`);
    }
  }
});

test('round 2: the noise tile is deterministic, spans its range, and wraps without a seam', async () => {
  const { noiseTile } = await import('../src/render/world3d/envbake');
  const a = noiseTile(64, 8), b = noiseTile(64, 8);
  assert.deepEqual(a, b);
  let lo = 255, hi = 0;
  for (let i = 0; i < a.length; i++) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); }
  assert.ok(lo < 60 && hi > 195, `range ${lo}..${hi}`);
  // the last column meets the first as neighbours do inside the tile (smooth across the wrap)
  for (let y = 0; y < 64; y++) for (let ch = 0; ch < 4; ch++) assert.ok(Math.abs(a[(y * 64 + 63) * 4 + ch] - a[(y * 64) * 4 + ch]) < 40);
  // the four channels are independent fields
  assert.notDeepEqual([...a].filter((_, i) => i % 4 === 0), [...a].filter((_, i) => i % 4 === 1));
});
