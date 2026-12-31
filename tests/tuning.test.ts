import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAMERA, CAMERA_ROWS, applyCameraValues, cameraDiff, cameraQuery, cameraShareFrom, cameraValuesFrom, resetCamera, shippedCamera } from '../src/rules/camera';
import { CameraEdits, cameraReport, cameraSearch, dialValue } from '../src/ui/tuning';

const height = CAMERA_ROWS.find((r) => r.label === 'Height (m)')!;
const soft = CAMERA_ROWS.find((r) => r.label === 'Soft circle')!;
const restore = () => resetCamera();

test('the panel counts the changed rows, puts one back, and resets them all to the game\'s camera', (t) => {
  t.after(restore);
  const session = new CameraEdits(), on = soft.get();
  assert.equal(session.count(), 0);
  session.change(height, 0.25);
  session.change(height, 0.5);
  session.change(soft, 1 - on);
  assert.equal(session.original(height), shippedCamera().height);
  assert.equal(session.count(), 2);
  assert.equal(CAMERA.height, 0.5);
  session.change(height, session.original(height)!);
  assert.equal(session.count(), 1, 'a row put back is no change');
  session.reset();
  assert.equal(session.count(), 0);
  assert.deepEqual(CAMERA, shippedCamera());
});

test('typing and stepping can reproduce the shipped camera without rounding its values', () => {
  for (const r of CAMERA_ROWS) assert.equal(dialValue(r, r.get()), r.get(), `${r.group}: ${r.label}`);
  assert.equal(dialValue(height, -0.088), -0.1);
  assert.equal(dialValue(height, 50), height.max);
  assert.equal(dialValue(height, -50), height.min);
});

// Sharing a camera (the owner, 2026-12-22: testers tweak a camera and "report back easily")

test('a shared camera round-trips, and the shipped one shares no values', (t) => {
  t.after(restore);
  assert.equal(cameraQuery(), '');
  CAMERA.height = 0.35; CAMERA.frame.tall = 2.4; CAMERA.predict = !CAMERA.predict; CAMERA.obstacle.out = 0.123456;
  const want = structuredClone(CAMERA), got = cameraShareFrom('?' + cameraQuery())!;
  assert.deepEqual(cameraDiff().map(([p]) => p).sort(), ['frame.tall', 'height', 'obstacle.out', 'predict']);
  resetCamera();
  applyCameraValues(got.values);
  want.obstacle.out = 0.1235;
  assert.deepEqual(CAMERA, want);
});

test('a pasted camera sets only camera numbers and switches: arrays, unknown paths and bad numbers are dropped', (t) => {
  t.after(restore);
  const got = cameraValuesFrom('samples:2,__proto__.polluted:1,constructor.x:1,height:abc,height:1e999,fov:Infinity,nope:1,frame.tall:2.5,predict:0');
  assert.deepEqual(got, [['frame.tall', 2.5], ['predict', false]]);
  applyCameraValues([['height', 'x' as never], ['frame', 1], ['samples', 1], ['nope', 1]]);
  assert.deepEqual(CAMERA, shippedCamera());
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(cameraShareFrom('hello there'), null);
});

test('a link shared before the promotion: a change to the chosen camera still applies, one to another saved camera is not read', () => {
  assert.deepEqual(cameraShareFrom('?camx=1&campreset=9&cam=height:1')!.values, [['height', 1]]);
  for (const n of ['0', '8', '99']) assert.equal(cameraShareFrom(`?camx=1&campreset=${n}&cam=height:1`), null, n);
});

test('a report reads back as its camera, and loading it records each value as an edit, snapped to its row', (t) => {
  t.after(restore);
  const side = CAMERA_ROWS.find((r) => r.label === 'Gap to the crosshair (°)')!;
  const h0 = height.get(), h1 = dialValue(height, h0 + (h0 + 0.5 <= height.max ? 0.5 : -0.5));
  const session = new CameraEdits();
  session.change(height, h1);
  const link = 'https://example.test/poke/' + cameraSearch('go=1', cameraQuery(), 'charmander');
  const report = cameraReport({ edits: session.list(), species: 'Charmander', notes: ' too close in caves ', link });
  assert.equal(report, ['Camera: the game\'s camera, 1 change', `  Height (m): ${h0} → ${h1}`, 'Pokémon: Charmander',
    'Notes: too close in caves', `Open it: https://example.test/poke/?go=1&species=charmander&cam=height:${h1}`].join('\n'));
  session.reset();
  const got = cameraShareFrom(report)!;
  assert.deepEqual(got, { values: [['height', h1]], species: 'charmander' });
  session.load([...got.values, ['frame.side', side.max + 30]]);
  assert.deepEqual(session.list().map((e) => [e.label, e.value]), [['Height (m)', h1], [side.label, side.max]]);
});

test('a switch held as a number loads as 0 or 1, and the report lists every value its link carries (review, 2026-12-22)', (t) => {
  t.after(restore);
  for (const [text, want] of [['conceal:5', 1], ['conceal:0.3', 0]] as const) {
    const session = new CameraEdits();
    session.load(cameraValuesFrom(text + ',height:0.4'));
    assert.equal(CAMERA.conceal, want, text);
    const cam = /cam=([^&]*)/.exec(cameraQuery())?.[1] ?? '';
    assert.equal(session.list().length, cam ? cam.split(',').length : 0, `${text}: ${cam}`);
  }
});

test('with nothing changed the report says so, and its link opens the game\'s camera', () => {
  const link = 'https://example.test/' + cameraSearch('go=1', '', 'tynamo');
  assert.equal(link, 'https://example.test/?go=1&species=tynamo');
  const report = cameraReport({ edits: [], species: 'Tynamo', notes: '', link });
  assert.equal(report.split('\n')[0], "Camera: the game's camera, no changes");
  assert.equal(cameraShareFrom(report), null, 'nothing to load from it');
});

test('values a link set at load count as edits', (t) => {
  t.after(restore);
  const fov = CAMERA_ROWS.find((r) => r.label.startsWith('Field of view'))!;
  const base = [height.get(), fov.get()], want = [dialValue(height, base[0] + 0.4), dialValue(fov, base[1] === 80 ? 81 : 80)];
  applyCameraValues(cameraValuesFrom(`height:${want[0]},fov:${want[1]}`));
  const session = new CameraEdits();
  assert.deepEqual(session.list().map((e) => [e.label, e.base, e.value]), [[height.label, base[0], want[0]], [fov.label, base[1], want[1]]]);
  assert.equal(CAMERA.height, want[0]);
});

test('the address keeps other parameters, holds the changes in use, and loses the retired ones', () => {
  assert.equal(cameraSearch('?go=1&species=tynamo&camx=1&campreset=4&cam=fov:70&seed=3', 'cam=height:0.2,predict:0'),
    '?go=1&species=tynamo&seed=3&cam=height:0.2,predict:0');
  assert.equal(cameraSearch('?camx=1&campreset=4', ''), '');
  assert.equal(cameraSearch('', 'cam=height:0.2'), '?cam=height:0.2');
});
