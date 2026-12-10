// The sun's shadows and the vegetation's batches (task VS, docs/tasks/VS.md; src/rules/shadows.ts): the classes the cost
// is attributed by, the dev switches, the batching that lets each view cull the vegetation to its frustum, and the
// shadow's configuration with the oval's reach derived from it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHADOW_CLASSES, SUN_SHADOW, VEG_BATCHING, shadowClassOf, shadowDevOf, shadowReachOf, sunShadowOf, vegBatchingOf } from '../src/rules/shadows';
import { VEG_FAMILIES, type PropPlacement } from '../src/rules/envart';
import { ACTOR_LIGHT } from '../src/rules/actorlight';
import { MAX_ATTRIBUTE_ROOM, attributeRoom, groupPlacements } from '../src/render/world3d/envbatch';

const P = (s: string) => new URLSearchParams(s);
const VIEW = readFileSync('src/render/three/view.ts', 'utf8');

test('shadows: every vegetation family has one class; the low plants are the ones that do not cast', () => {
  for (const [id, f] of Object.entries(VEG_FAMILIES)) {
    const c = shadowClassOf(id);
    if (id.startsWith('great-tree') || id.startsWith('gt-')) assert.equal(c, 'gt', id);
    else assert.equal(c, f.castShadow === false ? 'low' : 'tall', id);
  }
  assert.equal(shadowClassOf('bench-marker'), 'world');
  assert.deepEqual(['tuft', 'leaf-clump', 'fern', 'daisy'].map(shadowClassOf), ['low', 'low', 'low', 'low']);
  assert.deepEqual(['tree-broadleaf', 'bamboo', 'log'].map(shadowClassOf), ['tall', 'tall', 'tall']);
});

test('shadows: the dev switches turn classes off and ignore unknown names', () => {
  const d = shadowDevOf(P('nocast=tall,gt,nope&norecv=cards'));
  assert.deepEqual([...d.noCast].sort(), ['gt', 'tall']);
  assert.deepEqual([...d.noRecv], ['cards']);
  const none = shadowDevOf(P(''));
  assert.equal(none.noCast.size + none.noRecv.size, 0, 'no parameter: every class as by default');
  assert.deepEqual([...shadowDevOf(P(`nocast=${SHADOW_CLASSES.join(',')}`)).noCast], [...SHADOW_CLASSES]);
});

test('shadows: the batches: every placement in exactly one group, each group inside one cell', () => {
  const places: PropPlacement[] = [];
  for (let i = 0; i < 400; i++) places.push({ family: i % 3 ? 'tree-broadleaf' : 'tuft', variant: i % 4, at: [((i * 37) % 200) - 100, ((i * 53) % 160) - 80], yaw: 0, scale: 1 });
  const cell = (f: string) => (f === 'tuft' ? 0 : 24);
  const G = groupPlacements(places, cell);
  assert.equal(G.reduce((n, g) => n + g.list.length, 0), places.length);
  assert.equal(new Set(G.flatMap((g) => g.list)).size, places.length);
  for (const g of G) {
    for (const p of g.list) assert.ok(p.family === g.family && p.variant === g.variant);
    if (g.family === 'tuft') assert.equal(g.cell, null, 'cell 0: one batch over the map');
    else for (const p of g.list) assert.deepEqual([Math.floor(p.at[0] / 24), Math.floor(p.at[1] / 24)], g.cell);
  }
  // cell 0 for every family is the grouping before VS: one batch per family and variant
  assert.equal(groupPlacements(places, () => 0).length, new Set(places.map((p) => `${p.family}|${p.variant}`)).size);
});

test('shadows: the batching as data, and its dev parameters clamped', () => {
  assert.deepEqual(vegBatchingOf(P('')), VEG_BATCHING);
  const b = vegBatchingOf(P('vegcell=tall:24,low:x,gt:-1,nope:5&vegcull=0'));
  assert.equal(b.cell.tall, 24);
  assert.equal(b.cell.low, VEG_BATCHING.cell.low, 'not a number: the default');
  assert.equal(b.cell.gt, VEG_BATCHING.cell.gt, 'negative: the default');
  assert.equal(b.cull, false);
});

test('shadows: the sun shadow\'s default is the box the view draws, and the oval\'s reach fits it', () => {
  const S = sunShadowOf(P(''));
  assert.equal(S.mode, SUN_SHADOW.mode);
  // the box the view draws (render/three/view.ts SHADOW_EXTENT, SHADOW_SIZE) is the data's
  const ext = Number(/SHADOW_EXTENT = (\d+(?:\.\d+)?)/.exec(VIEW)![1]), size = Number(/SHADOW_SIZE = (\d+)/.exec(VIEW)![1]);
  assert.deepEqual([S.box.extent, S.box.size], [ext, size]);
  // EA2a's reach is the box's, about the player
  assert.deepEqual(shadowReachOf({ ...S, mode: 'box' }), { from: 'player', reach: ACTOR_LIGHT.shadowReach });
  const C = sunShadowOf(P('shadowmode=csm&cascades=9&shadowfar=60&shadowsize=100&csmsplit=uniform&csmfade=0'));
  assert.deepEqual([C.mode, C.csm.cascades, C.csm.far, C.csm.size, C.csm.split, C.csm.fade], ['csm', 4, 60, 256, 'uniform', false]);
  assert.deepEqual(shadowReachOf(C), { from: 'eye', reach: 58 });
  assert.equal(sunShadowOf(P('shadowmode=nope')).mode, SUN_SHADOW.mode);
  assert.equal(sunShadowOf(P('csmsplit=nope')).csm.split, SUN_SHADOW.csm.split);
});

test('shadows: the batches read their matrices as a vertex attribute by default; vegmatrices=uniform is the draw before VS', () => {
  assert.equal(VEG_BATCHING.matrices, 'attribute');
  assert.equal(vegBatchingOf(P('')).matrices, 'attribute');
  assert.equal(vegBatchingOf(P('vegmatrices=uniform')).matrices, 'uniform');
  assert.equal(vegBatchingOf(P('vegmatrices=nope')).matrices, VEG_BATCHING.matrices, 'an unknown value keeps the default');
  // the view passes the renderer's limit only on the attribute path, and the batch keeps its own draw count
  assert.match(VIEW, /VB\.matrices === 'attribute' \? \{ uniformLimit: uniformLimit\(\) \}/);
  const ENV = readFileSync('src/render/three/envassets.ts', 'utf8');
  assert.match(ENV, /new InstancedMesh\(geo, material\(family, slot\), room\);\s*mesh\.count = list\.length;/);
});

test('shadows: a batch is given room for one matrix more than the uniform buffer holds, never fewer than it draws', () => {
  // three 0.187 keeps the matrices in a uniform buffer when room × 64 B ≤ the limit
  for (const limit of [16384, 65536]) {
    const fits = limit / 64;
    for (const n of [1, 37, fits - 1, fits, fits + 1, 5000]) {
      const room = attributeRoom(n, limit);
      assert.ok(room >= n, `room ${room} for ${n}`);
      assert.ok(room * 64 > limit, `${n} at ${limit}: ${room} matrices fit the uniform buffer`);
      assert.equal(room, Math.max(n, fits + 1));
    }
  }
  // a renderer whose uniform buffers hold more than the cap: the batch keeps its own size (no allocation over 1 MB)
  assert.equal(attributeRoom(10, 64 * MAX_ATTRIBUTE_ROOM), 10);
  assert.equal(attributeRoom(10, 64 * (MAX_ATTRIBUTE_ROOM - 1)), MAX_ATTRIBUTE_ROOM);
  assert.equal(attributeRoom(10, Number.NaN), 10);
});
