import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMX, CAMX_PRESETS, CAMX_ROWS, applyCamxPreset } from '../src/rules/camx';
import { CameraEdits, cameraKey, dialValue } from '../src/ui/tuning';
import { DEFAULT_KEYS } from '../src/input/bindings';

const height = CAMX_ROWS.find((r) => r.label === 'Height (m)')!;
const centred = CAMX_ROWS.find((r) => r.label === 'Centre behind Pokémon')!;
const restore = () => { applyCamxPreset(0); CAMX.on = false; };

test('the live camera comparison returns to each edited preset and resets only the active one', (t) => {
  t.after(restore);
  applyCamxPreset(6);
  const session = new CameraEdits();
  assert.equal(CAMX.on, false, 'loading the panel does not enable the experiment');
  assert.equal(session.previous, 5);
  session.select(6);
  assert.ok(CAMX.on);
  session.change(height, 0.25);
  session.change(height, 0.5);
  session.change(centred, 0);
  assert.equal(session.original(height), 0);
  assert.equal(session.count(), 2);
  session.select(session.previous);
  assert.equal(session.active, 5);
  assert.equal(session.count(), 0);
  assert.equal(CAMX.height, 0);
  session.change(height, -0.25);
  session.select(5);
  assert.equal(session.previous, 6, 'choosing the current preset keeps the comparison');
  session.select(session.previous);
  assert.equal(CAMX.height, 0.5);
  assert.equal(CAMX.frame.centred, false);
  session.change(height, session.original(height)!);
  assert.equal(session.count(), 1);
  session.reset();
  assert.equal(session.count(), 0);
  assert.ok(CAMX.frame.centred);
  session.select(session.previous);
  assert.equal(CAMX.height, -0.25);
  assert.equal(session.count(), 1);
  session.select(0);
  assert.equal(session.active, 0);
  assert.ok(CAMX.on, 'starting values are separate from disabling the experiment');
});

test('live camera shortcuts leave gameplay bindings and camera-lab species keys alone', () => {
  CAMX_PRESETS.forEach((_, i) => {
    assert.equal(cameraKey('Digit' + i, DEFAULT_KEYS, false, 6), i);
    assert.equal(cameraKey('Digit' + i, DEFAULT_KEYS, true, 6), null);
  });
  assert.equal(cameraKey('KeyC', DEFAULT_KEYS, true, 6), 6);
  assert.equal(cameraKey('KeyC', { jump: ['KeyC'] }, false, 5), null);
  assert.equal(cameraKey('Digit6', { guard: ['KeyL', 'Digit6'] }, false, 5), null);
  assert.equal(cameraKey('Digit9', DEFAULT_KEYS, false, 6), null);
  assert.equal(cameraKey('KeyW', DEFAULT_KEYS, false, 6), null);
});

test('typing and stepping can reproduce every factory preset without rounding its values', (t) => {
  t.after(restore);
  CAMX_PRESETS.forEach((p, i) => {
    applyCamxPreset(i);
    for (const r of CAMX_ROWS) assert.equal(dialValue(r, r.get()), r.get(), p.name + ' / ' + r.label);
  });
  assert.equal(dialValue(height, -0.088), -0.1);
  assert.equal(dialValue(height, 50), height.max);
  assert.equal(dialValue(height, -50), height.min);
});
