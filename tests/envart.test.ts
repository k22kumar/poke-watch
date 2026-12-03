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
  assert.equal(ENV_TERMS.ao, 0.55, 'the defaults are not mutated by a page\'s overrides');
});

test('value noise is deterministic, in 0..1 and smooth', () => {
  for (let i = 0; i < 200; i++) { const x = i * 0.37 - 20, z = i * 0.91, a = valueNoise(x, z, 3, 1); assert.equal(a, valueNoise(x, z, 3, 1)); assert.ok(a >= 0 && a <= 1); assert.ok(Math.abs(a - valueNoise(x + 0.01, z, 3, 1)) < 0.05); }
});

test('refine: the same plane, every edge within the limit, no triangle lost or area changed', () => {
  const P = [0, 0, 0, 8, 0, 0, 8, 0, 6, 0, 0, 6], I = [0, 1, 2, 0, 2, 3];
  const r = refine(P, I, 0.75);
  assert.equal(r.capped, false);
  let area = 0;
  for (let t = 0; t < r.indices.length; t += 3) {
    const v = (k: number) => [r.positions[r.indices[t + k] * 3], r.positions[r.indices[t + k] * 3 + 1], r.positions[r.indices[t + k] * 3 + 2]];
    const a = v(0), b = v(1), c = v(2);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= 0.75 + 1e-6);
    assert.equal(a[1], 0);
    area += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2;
  }
  assert.ok(Math.abs(area - 48) < 1e-4, `area ${area}`);
  assert.equal(refine(P, I, 100).indices.length, 6, 'a surface already fine enough is not split');
  assert.equal(refine(P, I, 0.01, 50).capped, true);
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
