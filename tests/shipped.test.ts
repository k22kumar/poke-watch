// The shipped game and the page's URL setup (task X1a, docs/tasks/X1a.md item 1; X1b-1, D52): the rule defaults are the
// shipped game, the 3D range on the 3D stack with the player's shots along the crosshair's line; the page has no tile
// game, and `?tiles=1` and the old flags are retired (a warning each, no change).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { RETIRED_CAMERA_PARAMS, RETIRED_HUD_PARAMS, RETIRED_PARAMS, TILE_ONLY_PARAMS, pageSetup, type MapCatalogue } from '../src/rules/shipped';
import { defaultRules } from '../src/rules/defaults';
import { ALL_MAP_IDS, mapById } from '../src/rules/maps';
import { needsShapes } from '../src/world/gen';
import { createRun, disposeRun } from '../src/sim/run';
import { MeshWorld } from '../src/sim/meshworld';
import { worldOf } from '../src/sim/worldquery';
import { RANGE } from '../src/mods';

const MAPS: MapCatalogue = { has: (id) => !!mapById(id), needsShapes: (id) => needsShapes(mapById(id)!), ids: ALL_MAP_IDS };
const page = (q: string) => pageSetup(new URLSearchParams(q), MAPS);

test('no query: the shipped game, the 3D range, no shape switch, no warning', () => {
  const p = page('');
  assert.deepEqual([p.mesh, p.shapes], ['range', false]);
  assert.deepEqual(p.overrides, { world: { map: 'range', shapes: false } });
  assert.deepEqual(p.ignored, []);
  assert.deepEqual(p.warnings, []);
});

test('the rule defaults are the shipped game (X1b-1, D52): the 3D stack, the generated range, the aim distance rule', () => {
  const R = defaultRules;
  // (X1b-3: the four lines on the flags, is3D, physics.engine, nav.engine and world.source, went with the flags: every
  // run is on the 3D stack)
  assert.equal(R.world.map, 'range');
  assert.equal(R.world.shapes, false, 'the shape switch stays off (D32)');
  // (TW4: the lines on the eye launch and the crosshair's line, D51, went with them: every aimed attack leaves the
  // Pokémon from its own origin)
  assert.equal(R.aim.distance.on, true, 'D66 item 2: an enemy near the crosshair sets the aim distance');
});

test('?tiles=1 and the old flags are retired (X1b-1, D52): each prints a warning and changes nothing', () => {
  for (const q of ['tiles=1', 'physics=rapier', 'physics=tiles', 'nav=navmesh', 'nav=flow', 'render=three', 'render=tiles']) {
    const p = page(q);
    assert.deepEqual(p.overrides, page('').overrides, q);
    assert.equal(p.mesh, 'range', q);
    assert.equal(p.warnings.length, 1, q);
    assert.match(p.warnings[0], /retired/, q);
  }
  const all = page(RETIRED_PARAMS.map((k) => `${k}=1`).join('&'));
  assert.deepEqual(all.ignored, [...RETIRED_PARAMS]);
  assert.equal(all.warnings.length, RETIRED_PARAMS.length);
  // the tile game's own parameters with ?tiles=1 change nothing either
  const old = page('tiles=1&loc=river-gorge&cam=classic');
  assert.deepEqual(old.overrides, page('').overrides);
  assert.deepEqual(old.ignored, ['loc', 'tiles', 'cam']);
});

test('the 3D page ignores the tile-only parameters, with a warning each', () => {
  const q = TILE_ONLY_PARAMS.map((k) => `${k}=1`).join('&');
  const p = page(q);
  assert.deepEqual(p.ignored, [...TILE_ONLY_PARAMS]);
  assert.equal(p.warnings.length, TILE_ONLY_PARAMS.length);
  assert.deepEqual(p.overrides, page('').overrides, 'they change nothing');
});

test('the retired camera experiment (TW3-P, D69): a link that still names it opens the game with its own camera, with a warning for each parameter', () => {
  const p = page('camx=1&campreset=9');
  assert.deepEqual(p.overrides, page('').overrides);
  assert.deepEqual(p.ignored, [...RETIRED_CAMERA_PARAMS]);
  assert.equal(p.warnings.length, 2);
  for (const w of p.warnings) assert.match(w, /retired/);
  // changes to the chosen camera apply; changes to a camera that is gone do not
  assert.deepEqual(page('cam=height:0.5').ignored, []);
  assert.deepEqual(page('camx=1&campreset=9&cam=height:0.5').ignored, ['camx', 'campreset']);
  assert.deepEqual(page('camx=1&campreset=6&cam=height:0.5').ignored, ['camx', 'campreset', 'cam']);
});

test('the retired HUD switch (HC-P, D77): a link with ?hud= opens the game with its one HUD, with a warning', () => {
  for (const q of ['hud=split', 'hud=console']) {
    const p = page(q);
    assert.deepEqual(p.overrides, page('').overrides);
    assert.deepEqual(p.ignored, [...RETIRED_HUD_PARAMS]);
    assert.equal(p.warnings.length, 1); assert.match(p.warnings[0], /retired/);
  }
  assert.deepEqual(page('hudlab').ignored, [], 'the lab stays');
});

test('?mesh= picks another authored map, a shape map only with ?shapes=1', () => {
  assert.deepEqual(page('mesh=range').overrides, page('').overrides);
  const sg = page('mesh=shapeground&shapes=1');
  assert.equal(sg.mesh, 'shapeground');
  assert.deepEqual(sg.overrides.world, { map: 'shapeground', shapes: true });
  const refused = page('mesh=shapeground');
  assert.equal(refused.mesh, 'range', 'without the switch the shipped range plays');
  assert.equal(refused.warnings.length, 1);
  const unknown = page('mesh=nowhere');
  assert.equal(unknown.mesh, 'range');
  assert.match(unknown.warnings[0], /no authored 3D map/);
});

test('a run on the default rules plays the generated range on the 3D stack', () => {
  const ctx = createRun({ seed: 1, species: 'charmander', mode: RANGE });
  try {
    assert.ok(ctx.world instanceof MeshWorld, 'a mesh world');
    assert.equal((ctx.world as unknown as MeshWorld).model.meta.id, 'range');
    assert.ok(worldOf(ctx).spawn.length === 2);
    assert.equal(ctx.rules.aim.distance.on, true);
  } finally { disposeRun(ctx); }
});
