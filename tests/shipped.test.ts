// The shipped rules and the page's URL setup (task X1a, docs/tasks/X1a.md item 1): no query is the shipped game, the 3D
// range on the 3D stack with shots from the eye; ?tiles=1 is the page as it was before the cutover (the frozen tile game,
// D8). The rule defaults stay the tile game's until X1b.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { SHIPPED_RULES, TILE_ONLY_PARAMS, pageSetup, shippedRules, type MapCatalogue } from '../src/rules/shipped';
import { defaultRules, is3D } from '../src/rules/defaults';
import { ALL_MAP_IDS, mapById } from '../src/rules/maps';
import { needsShapes } from '../src/world/gen';
import { createRun, disposeRun } from '../src/sim/run';
import { MeshWorld } from '../src/sim/meshworld';
import { worldOf } from '../src/sim/worldquery';
import { RANGE } from '../src/mods';

const MAPS: MapCatalogue = { has: (id) => !!mapById(id), needsShapes: (id) => needsShapes(mapById(id)!), ids: ALL_MAP_IDS };
const page = (q: string) => pageSetup(new URLSearchParams(q), MAPS);

test('no query: the shipped game, the 3D range on Rapier and the navmesh, the three scene, shots from the eye', () => {
  const p = page('');
  assert.equal(p.tiles, false);
  assert.deepEqual([p.physics, p.nav, p.render, p.mesh, p.shapes], ['rapier', 'navmesh', 'three', 'range', false]);
  assert.deepEqual(p.overrides, { ...SHIPPED_RULES, world: { ...SHIPPED_RULES.world, shapes: false } });
  assert.deepEqual(p.ignored, []);
  assert.deepEqual(p.warnings, []);
});

test('the shipped rules: the 3D stack, the generated range, the eye check; the defaults stay the tile game until X1b', () => {
  const R = shippedRules();
  assert.ok(is3D(R));
  assert.equal(R.world.source, 'mesh');
  assert.equal(R.world.map, 'range');
  assert.equal(R.world.shapes, false, 'the shape switch stays off (D32)');
  assert.equal(R.aim.viewSight, true, 'F51: shots launch from the eye at the cutover');
  assert.equal(defaultRules.world.source, 'tiles');
  assert.equal(defaultRules.physics.engine, 'tiles');
  assert.equal(defaultRules.nav.engine, 'flow');
  assert.equal(defaultRules.aim.viewSight, false);
});

test('?tiles=1: the page before the cutover, every 3D piece off unless its old flag asks', () => {
  const p = page('tiles=1');
  assert.equal(p.tiles, true);
  assert.deepEqual([p.physics, p.nav, p.render, p.mesh], ['tiles', 'flow', 'tiles', null]);
  assert.deepEqual(p.overrides, { physics: { engine: 'tiles' }, nav: { engine: 'flow' } });
  assert.deepEqual([page('tiles=1&physics=rapier').physics, page('tiles=1&nav=navmesh').nav, page('tiles=1&render=three').render], ['rapier', 'navmesh', 'three']);
  // ?mesh= turns on the whole 3D stack, as before; no eye check (the page set none before X1a)
  const m = page('tiles=1&mesh=range');
  assert.deepEqual([m.physics, m.nav, m.render, m.mesh], ['rapier', 'navmesh', 'three', 'range']);
  assert.deepEqual(m.overrides, { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'range', shapes: false } });
  // the tile-only parameters keep working there
  assert.deepEqual(page('tiles=1&loc=river-gorge&cam=classic').ignored, []);
});

test('the 3D page ignores the tile-only parameters, with a warning each', () => {
  const q = TILE_ONLY_PARAMS.map((k) => `${k}=1`).join('&');
  const p = page(q);
  assert.deepEqual(p.ignored, [...TILE_ONLY_PARAMS]);
  assert.equal(p.warnings.length, TILE_ONLY_PARAMS.length);
  assert.deepEqual(p.overrides, page('').overrides, 'they change nothing');
});

test('the old flags keep working on the 3D page; ?mesh= picks another authored map, a shape map only with ?shapes=1', () => {
  for (const q of ['mesh=range', 'physics=rapier', 'nav=navmesh', 'render=three']) assert.deepEqual(page(q).overrides, page('').overrides, q);
  const sg = page('mesh=shapeground&shapes=1');
  assert.equal(sg.mesh, 'shapeground');
  assert.deepEqual(sg.overrides.world, { source: 'mesh', map: 'shapeground', shapes: true });
  const refused = page('mesh=shapeground');
  assert.equal(refused.mesh, 'range', 'without the switch the shipped range plays');
  assert.equal(refused.warnings.length, 1);
  const unknown = page('mesh=nowhere');
  assert.equal(unknown.mesh, 'range');
  assert.match(unknown.warnings[0], /no authored 3D map/);
});

test('a run on the shipped rules plays the generated range on the 3D stack', () => {
  const ctx = createRun({ seed: 1, species: 'charmander', mode: RANGE, ruleOverrides: SHIPPED_RULES as never });
  try {
    assert.ok(ctx.world instanceof MeshWorld, 'a mesh world');
    assert.equal((ctx.world as unknown as MeshWorld).model.meta.id, 'range');
    assert.ok(is3D(ctx.rules) && worldOf(ctx).spawn.length === 2);
    assert.equal(ctx.rules.aim.viewSight, true);
  } finally { disposeRun(ctx); }
});
