// The sun's shadows and the vegetation's batches (task VS, docs/tasks/VS.md; src/rules/shadows.ts): the classes the cost
// is attributed by, the dev switches, the batching that lets each view cull the vegetation to its frustum, and the
// shadow's configuration with the oval's reach derived from it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHADOW_CLASSES, SUN_SHADOW, VEG_BATCHING, shadowClassOf, shadowDevOf, shadowReachOf, sunShadowOf, vegBatchingOf } from '../src/rules/shadows';
import { VEG_FAMILIES, type PropPlacement } from '../src/rules/envart';
import { ACTOR_LIGHT } from '../src/rules/actorlight';
import { groupPlacements } from '../src/render/world3d/envbatch';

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
