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
import { ASSET_FAMILIES, ENV_PATHS, ENV_PIECE_FAMILY, ENV_PLANTING, ENV_PROPS, ENV_SLOTS, ENV_TERMS_R2, GREAT_TREE, VEG_FAMILIES } from '../src/rules/envart';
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

/** GT: a placed piece's vertices in world space (three.js's turn about +y, as envassets.ts places them) */
function placedVerts(p: { family: string; variant: number; at: [number, number]; y?: number; yaw: number; scale: number }) {
  const g = variantOf(fileOf(p.family), p.variant), c = Math.cos(p.yaw), sn = Math.sin(p.yaw), out: number[][] = [];
  for (let v = 0; v < g.positions.length / 3; v++) {
    const lx = g.positions[v * 3] * p.scale, ly = g.positions[v * 3 + 1] * p.scale, lz = g.positions[v * 3 + 2] * p.scale;
    out.push([p.at[0] + lx * c + lz * sn, (p.y ?? 0) + ly, p.at[1] - lx * sn + lz * c]);
  }
  return out;
}
/** GT: the highest surface of a family's variant over a local plan point (NaN where it has none) */
function surfaceAt(family: string, variant: number, x: number, z: number, below = Infinity) {
  const g = variantOf(fileOf(family), variant), P = g.positions, I = g.indices;
  let best = NaN;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
    if (P[a + 1] > below && P[b + 1] > below && P[d + 1] > below) continue;
    const den = (P[b + 2] - P[d + 2]) * (P[a] - P[d]) + (P[d] - P[b]) * (P[a + 2] - P[d + 2]);
    if (Math.abs(den) < 1e-12) continue;
    const l1 = ((P[b + 2] - P[d + 2]) * (x - P[d]) + (P[d] - P[b]) * (z - P[d + 2])) / den, l2 = ((P[d + 2] - P[a + 2]) * (x - P[d]) + (P[a] - P[d]) * (z - P[d + 2])) / den, l3 = 1 - l1 - l2;
    if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
    const y = l1 * P[a + 1] + l2 * P[b + 1] + l3 * P[d + 1];
    if (!(y <= best)) best = y;
  }
  return best;
}
/** the lowest surface of a variant over a local plan point, among its triangles under `below` m (NaN where none) */
function lowestAt(family: string, variant: number, x: number, z: number, below: number) {
  const g = variantOf(fileOf(family), variant), P = g.positions, I = g.indices;
  let best = NaN;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
    if (P[a + 1] > below || P[b + 1] > below || P[d + 1] > below) continue;
    const den = (P[b + 2] - P[d + 2]) * (P[a] - P[d]) + (P[d] - P[b]) * (P[a + 2] - P[d + 2]);
    if (Math.abs(den) < 1e-12) continue;
    const l1 = ((P[b + 2] - P[d + 2]) * (x - P[d]) + (P[d] - P[b]) * (z - P[d + 2])) / den, l2 = ((P[d + 2] - P[a + 2]) * (x - P[d]) + (P[a] - P[d]) * (z - P[d + 2])) / den, l3 = 1 - l1 - l2;
    if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
    const y = l1 * P[a + 1] + l2 * P[b + 1] + l3 * P[d + 1];
    if (!(y >= best)) best = y;
  }
  return best;
}

test('GT: the great tree\'s group stays past the camera keep-out below any camera on the bench (only the crown overhangs, and only ground at or under the edge\'s comes nearer); the band keeps off its knoll', () => {
  const e = authoredModel(ART_BENCH, defaultRules), E = envelope(defaultRules), B = e.model.bounds;
  const low = Math.max(...e.model.spaces.map((s) => s.floor)) + E.camera.ceiling + 1;
  const group = ENV_PROPS[BENCH_ID].filter((p) => p.family.startsWith('great-tree') || p.family.startsWith('gt-'));
  assert.deepEqual([...new Set(group.map((p) => p.family))].sort(), ['great-tree', 'gt-boulder', 'gt-knoll']);
  for (const p of group) {
    let nearest = Infinity, lowest = Infinity;
    for (const [x, y, z] of placedVerts(p)) {
      const out = Math.max(B.min[0] - x, x - B.max[0], B.min[2] - z, z - B.max[2]);
      if (y > 0.05 && y < low) nearest = Math.min(nearest, out);
      else if (y >= low && out < E.camera.keepOut) lowest = Math.min(lowest, y);
    }
    assert.ok(nearest >= E.camera.keepOut, `${p.family}: between the ground and ${low.toFixed(2)} m it comes ${nearest.toFixed(2)} m past the edge, inside the ${E.camera.keepOut} m keep-out`);
    assert.ok(lowest > 9, `${p.family}: the overhang inside the keep-out starts at ${lowest.toFixed(2)} m`);
  }
  const b = buildWorld(e.model, { normalMode: () => 'flat', creaseAngle: 30, env: { terms: ENV_TERMS_R2, paths: ENV_PATHS[BENCH_ID] } });
  const placed = placeVegetation({ model: e.model, field: b.envField!, planting: ENV_PLANTING[BENCH_ID], limit: E.dressing, keepOut: E.camera.keepOut });
  assert.deepEqual(placed.filter((p) => Math.hypot(p.at[0] - GREAT_TREE.at[0], p.at[1] - GREAT_TREE.at[1]) < 24).map((p) => p.rule), []);
});

test('GT: the great tree\'s roots meet the ground and never arch: under 4 m, every column through them reaches under the ground; on the knoll every root\'s bottom is buried and every socket meets its surface', () => {
  for (const fam of ['great-tree', 'great-tree-wide', 'great-tree-tall']) {
    // the columns: a 1 m lattice over the roots' reach
    let columns = 0;
    for (let x = -16; x <= 16; x += 1) for (let z = -16; z <= 16; z += 1) {
      const y = lowestAt(fam, 0, x + 0.37, z + 0.21, 4);
      if (Number.isNaN(y)) continue;
      columns++;
      assert.ok(y <= -0.05, `${fam}: the column at (${x}, ${z}) has a gap under it: its lowest surface under 4 m is ${y.toFixed(2)} m`);
    }
    assert.ok(columns > 150, `${fam}: ${columns} columns`);
  }
  // on the bench's knoll (the group's own placement): the knoll's surface over every root bottom, and at every socket
  const G = GREAT_TREE, T = ENV_PROPS[BENCH_ID].find((p) => p.family === G.tree.family)!;
  const c = Math.cos(T.yaw - G.knoll.yaw), sn = Math.sin(T.yaw - G.knoll.yaw);
  const knollAt = (lx: number, lz: number) => surfaceAt(G.knoll.family, 0, lx * c + lz * sn, -lx * sn + lz * c);
  assert.ok(Math.abs(knollAt(0, 0) - G.base) < 0.02, `the tree's base ${G.base} m, the knoll's top ${knollAt(0, 0).toFixed(3)} m`);
  const g = variantOf(fileOf(G.tree.family), 0);
  for (let v = 0; v < g.positions.length / 3; v++) {
    const ly = g.positions[v * 3 + 1];
    if (ly > -0.75) continue;   // the roots' and the trunk's bottoms (GT_ROOT_DEPTH, 0.8 m under the tree's ground)
    const lx = g.positions[v * 3], lz = g.positions[v * 3 + 2], k = knollAt(lx, lz);
    assert.ok(k >= G.base + ly + 0.2, `a root bottom at (${lx.toFixed(1)}, ${lz.toFixed(1)}): ${(G.base + ly).toFixed(2)} m, the knoll's surface ${k.toFixed(2)} m`);
  }
  const sockets = (fileOf(G.tree.family).meta as unknown as { sockets: { at: number[] }[][] }).sockets[0];
  for (const s of sockets) assert.ok(Math.abs(knollAt(s.at[0], s.at[2]) - G.base) < 0.35, `the socket at (${s.at[0]}, ${s.at[2]}) meets the knoll ${(knollAt(s.at[0], s.at[2]) - G.base).toFixed(2)} m off its base`);
});

test('GT (D39): every preset\'s crown is whole: its foliage at most 3 pieces, none under 40 triangles (no loose leaf plates, no fragments)', () => {
  for (const fam of ['great-tree', 'great-tree-wide', 'great-tree-tall']) {
    const f = fileOf(fam), g = variantOf(f, 0), P = g.positions;
    const leaf = partsOf(f, 0, 'x').filter((q) => q.slot === 'gt-leaf');
    // the foliage's pieces: triangles joined where they share a corner (corners welded by position, to the millimetre)
    const key = (i: number) => `${Math.round(P[i * 3] * 1000)},${Math.round(P[i * 3 + 1] * 1000)},${Math.round(P[i * 3 + 2] * 1000)}`;
    const parent = new Map<string, string>();
    const find = (x: string): string => { let r = x; while (parent.get(r) !== r) { if (!parent.has(r)) { parent.set(r, r); break; } r = parent.get(r)!; } return r; };
    const tris: string[][] = [];
    for (const p of leaf) for (let i = p.ifirst; i < p.ifirst + p.icount; i += 3) {
      const ks = [key(g.indices[i]), key(g.indices[i + 1]), key(g.indices[i + 2])];
      for (const k of ks) if (!parent.has(k)) parent.set(k, k);
      parent.set(find(ks[1]), find(ks[0])); parent.set(find(ks[2]), find(ks[0]));
      tris.push(ks);
    }
    const size = new Map<string, number>();
    for (const ks of tris) { const r = find(ks[0]); size.set(r, (size.get(r) ?? 0) + 1); }
    const sizes = [...size.values()].sort((a, b) => a - b);
    assert.ok(tris.length > 1000, `${fam}: ${tris.length} foliage triangles`);
    assert.ok(sizes.length <= 3, `${fam}: the foliage is ${sizes.length} pieces (smallest ${sizes[0]})`);
    assert.ok(sizes[0] >= 40, `${fam}: a foliage piece of ${sizes[0]} triangles`);
  }
});

test('GT (D41): every preset\'s leaves start on its crown: each leaf a folded pointed oval (8 triangles) within 0.35 m of the shell, a controlled count (no loose plates, no fragments)', () => {
  // the distance from a point to a triangle (a, b, c), Ericson's closest-point method
  const sub = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const closest = (p: number[], a: number[], b: number[], c: number[]): number[] => {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
  };
  for (const fam of ['great-tree', 'great-tree-wide', 'great-tree-tall']) {
    const f = fileOf(fam), g = variantOf(f, 0), P = g.positions, I = g.indices;
    const pt = (i: number) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const parts = partsOf(f, 0, 'x'), shell = parts.filter((q) => q.slot === 'gt-leaf'), leaves = parts.filter((q) => q.slot === 'gt-leaves');
    // the shell's triangles in a 2 m grid
    const cell = 2, grid = new Map<string, number[][][]>();
    for (const p of shell) for (let i = p.ifirst; i < p.ifirst + p.icount; i += 3) {
      const t = [pt(I[i]), pt(I[i + 1]), pt(I[i + 2])];
      const lo = [0, 1, 2].map((c) => Math.floor(Math.min(t[0][c], t[1][c], t[2][c]) / cell)), hi = [0, 1, 2].map((c) => Math.floor(Math.max(t[0][c], t[1][c], t[2][c]) / cell));
      for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = `${x},${y},${z}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(t); }
    }
    const near = (p: number[]) => {
      let best = Infinity;
      const c = p.map((x) => Math.floor(x / cell));
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const t of grid.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) ?? []) {
        const q = closest(p, t[0], t[1], t[2]), d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        if (Number.isFinite(d)) best = Math.min(best, d);   // a zero-area sliver a union can leave gives no distance
      }
      return best;
    };
    // the leaves: 8 triangles each, written one after another (leaf_sprays)
    const tris = leaves.reduce((n, p) => n + p.icount / 3, 0);
    assert.equal(tris % 8, 0, `${fam}: ${tris} leaf triangles is not a whole number of leaves`);
    const count = tris / 8;
    assert.ok(count >= 150 && count <= 900, `${fam}: ${count} leaves`);
    let worst = 0;
    for (const p of leaves) for (let i = p.ifirst; i < p.ifirst + p.icount; i += 24) {
      let d = Infinity;
      for (let j = i; j < i + 24; j++) d = Math.min(d, near(pt(I[j])));
      worst = Math.max(worst, d);
    }
    assert.ok(worst <= 0.35, `${fam}: a leaf\'s nearest corner is ${worst.toFixed(2)} m from the crown`);
  }
});

test('GT: each rock among the great tree\'s roots sits into the knoll: its foot under the surface, most of it over it', () => {
  const G = GREAT_TREE;
  for (const r of G.rocks) {
    const k = surfaceAt(G.knoll.family, 0, r.at[0], r.at[1]);   // the knoll is placed unturned (yaw 0)
    const ys = placedVerts({ family: 'gt-boulder', variant: r.variant, at: [0, 0], y: r.y, yaw: r.yaw, scale: r.scale }).map((q) => q[1]);
    assert.ok(Math.min(...ys) < k - 0.1, `rock at (${r.at}): its foot ${Math.min(...ys).toFixed(2)} m, the knoll ${k.toFixed(2)} m`);
    assert.ok(Math.max(...ys) > k + 0.5 * r.scale * 0.5, `rock at (${r.at}): its top ${Math.max(...ys).toFixed(2)} m, the knoll ${k.toFixed(2)} m`);
  }
  assert.equal(G.knoll.yaw, 0);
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
