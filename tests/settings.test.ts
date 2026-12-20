// Saved settings (ui/settings.ts): the third-person camera is the default for new players and, since the fixed views
// retired at the cutover (X1a, D4), the only camera: a saved fixed view moves to it. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA_DEFAULT } from '../src/render/camera';
import { graphicsBackend, loadSettings, SETTINGS_DEFAULT, signalsPulse } from '../src/ui/settings';

test('a new player (nothing saved, unreadable storage) gets the third-person camera', () => {
  for (const saved of [{}, null, undefined, 'garbage', 42]) {
    const s = loadSettings(saved);
    // (X1b-2: the presets went with the fixed views; 'chase' is the one camera's name)
    assert.equal(s.camera, 'chase');
  }
  assert.equal(CAMERA_DEFAULT, 'chase');
  assert.equal(SETTINGS_DEFAULT.camera, 'chase');
});

test('a copy saved before the third-person camera existed moves to it once, keeping every other choice', () => {
  // no camV in the saved object: the old loader merged it over the defaults first, so camV read as current and a
  // saved Classic / Wide view stayed on the elevated camera for good
  for (const camera of ['classic', 'wide', 'steep']) {
    const s = loadSettings({ camera, volume: 0.3, shake: 0, sens: 1.6 });
    assert.equal(s.camera, 'chase', `${camera} moved to third person`);
    assert.equal(s.camV, 2);
    assert.equal(s.volume, 0.3); assert.equal(s.shake, 0); assert.equal(s.sens, 1.6);
  }
  assert.equal(loadSettings({ camera: 'wide', camV: 1 }).camera, 'chase', 'an older camV migrates too');
});

test('a camera the player picked after that: third person is kept, a fixed view moves to it (X1a, D4); an unknown one falls back to the default', () => {
  for (const camera of ['classic', 'wide', 'steep']) assert.equal(loadSettings({ camera, camV: 2 }).camera, 'chase', `${camera}: the fixed views retired at the cutover`);
  assert.equal(loadSettings({ camera: 'chase', camV: 2 }).camera, 'chase');
  assert.equal(loadSettings({ camera: 'retired-preset', camV: 2 }).camera, 'chase');
  // and saving what was loaded, then loading it again, changes nothing (no migration loop)
  const once = loadSettings({ camera: 'classic', camV: 2, world: 'generated', worldV: 2 });
  assert.deepEqual(loadSettings(JSON.parse(JSON.stringify(once))), once);
});

test('a copy saved with Settings → World keeps every other choice and loses the World fields (X1b-2)', () => {
  const s = loadSettings({ camV: 2, worldV: 2, world: 'authored', map: 'river-gorge:snow', mapSeed: 7, volume: 0.3, sens: 1.6 });
  for (const k of ['world', 'worldV', 'map', 'mapSeed']) assert.ok(!(k in s), `${k} is not kept`);
  assert.equal(s.volume, 0.3); assert.equal(s.sens, 1.6);
  for (const k of ['world', 'worldV', 'map', 'mapSeed']) assert.ok(!(k in SETTINGS_DEFAULT), `${k} is not a default`);
});

test('signals (I2c): a saved team colour preset that is not known falls back to the default; bad picks too', () => {
  assert.equal(SETTINGS_DEFAULT.teamColours, 'standard');
  for (const teamColours of ['standard', 'protanopia', 'deuteranopia', 'tritanopia', 'custom']) assert.equal(loadSettings({ teamColours }).teamColours, teamColours);
  for (const teamColours of ['retired-preset', 3, null, undefined]) assert.equal(loadSettings({ teamColours }).teamColours, 'standard');
  const s = loadSettings({ teamColours: 'custom', ownColour: '#123456', hostileColour: 'red' });
  assert.equal(s.ownColour, '#123456');
  assert.equal(s.hostileColour, SETTINGS_DEFAULT.hostileColour);
  assert.equal(loadSettings({ signalPulse: 'sometimes' }).signalPulse, 'auto');
  // 'auto' follows the system's reduced-motion setting; the player's choice wins over it
  assert.equal(signalsPulse('auto', true), false);
  assert.equal(signalsPulse('auto', false), true);
  assert.equal(signalsPulse('on', true), true);
  assert.equal(signalsPulse('off', false), false);
});

test('the graphics setting (X1a, D50): Automatic by default, saved and loaded, ?backend= over the saved choice', () => {
  assert.equal(SETTINGS_DEFAULT.graphics, 'auto');
  for (const saved of [{}, null, { graphics: 'fancy' }, { graphics: 3 }]) assert.equal(loadSettings(saved).graphics, 'auto');
  const s = loadSettings({ graphics: 'compat' });
  assert.equal(s.graphics, 'compat');
  assert.equal(loadSettings(JSON.parse(JSON.stringify(s))).graphics, 'compat', 'the save round-trips');
  // the saved choice picks the backend at page load: Compatibility is the WebGL 2 backend
  assert.equal(graphicsBackend('auto', null), 'auto');
  assert.equal(graphicsBackend('compat', null), 'webgl');
  // ?backend= is the recovery: a value the renderer knows wins over the saved choice, anything else is ignored
  assert.equal(graphicsBackend('auto', 'webgl'), 'webgl');
  assert.equal(graphicsBackend('compat', 'auto'), 'auto');
  assert.equal(graphicsBackend('compat', 'webgpu'), 'webgpu');
  assert.equal(graphicsBackend('compat', 'nonsense'), 'webgl');
  assert.equal(graphicsBackend('auto', ''), 'auto');
});

test('Show FPS (task FPS; owner, 2026-12-20: "keep on by default"): On for a new player and for an older save without it; Off is kept', () => {
  assert.equal(SETTINGS_DEFAULT.showFps, true);
  for (const saved of [{}, null, undefined, 'garbage', { volume: 0.3, renderScale: 1 }]) assert.equal(loadSettings(saved).showFps, true);
  assert.equal(loadSettings({ showFps: false }).showFps, false);
  assert.equal(loadSettings({ showFps: true }).showFps, true);
  // a value that is not a choice reads as the default
  assert.equal(loadSettings({ showFps: 'off' }).showFps, true);
  // the older save keeps its other choices
  assert.equal(loadSettings({ volume: 0.3 }).volume, 0.3);
});
