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
  // a number with no preset does nothing (with ten presets every number has one)
  for (let i = CAMX_PRESETS.length; i < 10; i++) assert.equal(cameraKey('Digit' + i, DEFAULT_KEYS, false, 6), null);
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

// Sharing a camera (the owner, 2026-12-22: testers tweak a preset and "report back easily")
import { applyCamxValues, camxDiff, camxQuery, camxShareFrom, camxValuesFrom, camxValuesText, type CamX } from '../src/rules/camx';
import { cameraReport, cameraSearch } from '../src/ui/tuning';

test('a shared camera round-trips: every preset with changed values opens as the same camera', (t) => {
  t.after(restore);
  CAMX_PRESETS.forEach((_, i) => {
    applyCamxPreset(i);
    CAMX.height = 0.35; CAMX.frame.tall = 2.4; CAMX.predict = !CAMX.predict; CAMX.obstacle.out = 0.123456;
    const want: CamX = structuredClone(CAMX);
    const got = camxShareFrom('?' + camxQuery(i))!;
    assert.equal(got.preset, i);
    applyCamxPreset(0);
    applyCamxPreset(got.preset!);
    applyCamxValues(got.values);
    want.obstacle.out = 0.1235;
    assert.deepEqual(CAMX, want, CAMX_PRESETS[i].name);
    const paths = camxDiff(i).map(([p]) => p);
    assert.ok(paths.includes('predict') && paths.every((p) => ['frame.tall', 'height', 'obstacle.out', 'predict'].includes(p)), paths.join());
  });
  applyCamxPreset(3);
  assert.equal(camxQuery(3), 'camx=1&campreset=3', 'an unchanged preset shares no values');
});

test('a pasted camera sets only camera numbers and switches: the flag, arrays, unknown paths and bad numbers are dropped', (t) => {
  t.after(restore);
  const got = camxValuesFrom('on:1,samples:2,__proto__.polluted:1,constructor.x:1,height:abc,height:1e999,fov:Infinity,nope:1,frame.tall:2.5,predict:0');
  assert.deepEqual(got, [['frame.tall', 2.5], ['predict', false]]);
  applyCamxValues([['on', true], ['height', 'x' as never], ['frame', 1]]);
  assert.equal(CAMX.on, false);
  assert.equal(CAMX.height, 0);
  assert.equal(typeof CAMX.frame, 'object');
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(camxShareFrom('hello there'), null);
  assert.equal(camxShareFrom('?campreset=99&cam=height:1')!.preset, null);
});

test('a report reads back as its camera, and loading it records each value as an edit, snapped to its row', (t) => {
  t.after(restore);
  // the presets are the owner's to retune (D22): every expected value is read from the data
  const side = CAMX_ROWS.find((r) => r.label === 'Gap to the crosshair (°)')!;
  applyCamxPreset(6);
  const h0 = height.get(), h1 = dialValue(height, h0 + (h0 + 0.5 <= height.max ? 0.5 : -0.5));
  const session = new CameraEdits();
  session.select(6);
  session.change(height, h1);
  const link = 'https://example.test/poke/' + cameraSearch('go=1', camxQuery(6), 'charmander');
  const report = cameraReport({ preset: 6, edits: session.list(), species: 'Charmander', notes: ' too close in caves ', link });
  assert.equal(report, [`Camera: 6 · ${CAMX_PRESETS[6].name}, 1 change`, `  Height (m): ${h0} → ${h1}`, 'Pokémon: Charmander',
    'Notes: too close in caves', `Open it: https://example.test/poke/?go=1&species=charmander&camx=1&campreset=6&cam=height:${h1}`].join('\n'));
  session.select(1);
  const got = camxShareFrom(report)!;
  assert.deepEqual(got, { preset: 6, values: [['height', h1]], species: 'charmander' });
  session.load(got.preset!, [...got.values, ['frame.side', side.max + 30]]);
  assert.equal(session.active, 6);
  assert.equal(session.previous, 1);
  assert.deepEqual(session.list().map((e) => [e.label, e.value]), [['Height (m)', h1], [side.label, side.max]]);
  assert.ok(CAMX.on);
});

test('a switch held as a number loads as 0 or 1, and the report lists every value its link carries (review, 2026-12-22)', (t) => {
  t.after(restore);
  for (const [text, want] of [['conceal:5', 1], ['conceal:0.3', 0], ['wall.swap:0.7', 1]] as const) {
    applyCamxPreset(6);
    const session = new CameraEdits();
    session.load(6, camxValuesFrom(text + ',height:0.4'));
    const path = text.split(':')[0];
    assert.equal(path === 'conceal' ? CAMX.conceal : CAMX.wall.swap, want, text);
    const cam = /cam=([^&]*)/.exec(camxQuery(6))?.[1] ?? '';
    assert.equal(session.list().length, cam ? cam.split(',').length : 0, `${text}: ${cam}`);
  }
});

test('with the experiment camera off the report says so and its link opens the game camera', () => {
  const link = 'https://example.test/' + cameraSearch('go=1', null, 'tynamo');
  assert.equal(link, 'https://example.test/?go=1&species=tynamo');
  const report = cameraReport({ preset: null, edits: [], species: 'Tynamo', notes: '', link });
  assert.equal(report.split('\n')[0], "Camera: the game's camera (experiment camera off)");
  assert.equal(camxShareFrom(report), null, 'nothing to load from it');
});

test('values a link set at load count as edits of its preset', (t) => {
  t.after(restore);
  const fovRow = CAMX_ROWS.find((r) => r.label.startsWith('Field of view'))!;
  applyCamxPreset(5);
  const base = [height.get(), fovRow.get()], want = [dialValue(height, base[0] + 0.4), dialValue(fovRow, base[1] === 80 ? 81 : 80)];
  applyCamxValues(camxValuesFrom(`height:${want[0]},fov:${want[1]}`));
  const session = new CameraEdits();
  assert.deepEqual(session.list().map((e) => [e.label, e.base, e.value]), [[height.label, base[0], want[0]], [fovRow.label, base[1], want[1]]]);
  assert.equal(CAMX.height, want[0]);
});

test('the address keeps other parameters and holds the camera in use', () => {
  assert.equal(cameraSearch('?go=1&species=tynamo&camx=1&campreset=4&cam=fov:70&seed=3', camxValuesText([]) || 'camx=1&campreset=6'),
    '?go=1&species=tynamo&seed=3&camx=1&campreset=6');
  assert.equal(cameraSearch('?camx=1&campreset=4', null), '');
  assert.equal(cameraSearch('', 'camx=1&campreset=0&cam=height:0.2,predict:1'), '?camx=1&campreset=0&cam=height:0.2,predict:1');
});
