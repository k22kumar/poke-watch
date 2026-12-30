import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CamValues, camValues, valuesSearch, type RigView } from '../src/ui/camvalues';

const D = Math.PI / 180;
const rig = (o: Partial<RigView> = {}): RigView => ({
  eye: [0, 3, 4], origin: [0, 1, 0], py: 0.5, yaw: Math.PI, viewPitch: 14.24 * D, userPitch: 2.2, fov: 72 * D,
  backWant: 4.5, boomUsed: 4.5, distanceBy: null, ...o,
});
const read = (o: Partial<RigView> = {}, drawn: Parameters<typeof camValues>[0]['drawn'] = null) =>
  Object.fromEntries(camValues({ rig: rig(o), drawn, speed: 6.04 }));

test('the live values say which way each angle goes', () => {
  const v = read();
  assert.equal(v['Looking'], '14.2° down');
  assert.equal(v['From start angle'], '2.2° down');
  assert.equal(v['Camera angle from eyes'], '26.6° above');
  assert.equal(v['Camera height from eyes'], '2.0 m above');
  assert.equal(v['Camera height from feet'], '2.5 m above');
  assert.equal(v['Field of view'], '72°');
  assert.equal(v['Speed'], '6.0 m/s');
  assert.equal(read({ viewPitch: -8 * D })['Looking'], '8.0° up');
  assert.equal(read({ viewPitch: -0.01 * D })['Looking'], '0.0°', 'level has no side');
});

test('the facing is a compass for any number of turns', () => {
  // the view looks along (sin yaw, cos yaw); north is −z, east +x
  for (const turns of [-2, 0, 3]) {
    const at = (yaw: number) => read({ yaw: yaw + turns * 2 * Math.PI })['Facing'];
    assert.deepEqual([Math.PI, Math.PI / 2, 0, -Math.PI / 2].map(at), ['0° N', '90° E', '180° S', '270° W']);
  }
  assert.equal(read({ yaw: Math.PI + 0.1 * D })['Facing'], '0° N');
});

test('the distance says when a wall holds the camera in, and the sprite rows wait for a drawn sprite', () => {
  assert.equal(read()['Follow distance'], '4.50 m');
  assert.equal(read({ boomUsed: 2 })['Follow distance'], '2.00 m (wants 4.50)');
  assert.equal(read({ boomUsed: 4.499 })['Follow distance'], '4.50 m', 'never two equal numbers');
  assert.equal(read()['Distance from eyes'], '4.47 m', 'the straight line, not the follow distance');
  assert.equal(read()['Pokémon on screen'], 'not drawn');
  const v = read({}, { top: -4, left: -12, right: 2, screen: { top: 0.55, bottom: 0.9 }, fade: 0.25 });
  assert.equal(v['Pokémon on screen'], '35% of height');
  assert.equal(v['Its top from crosshair'], '4.0° below');
  assert.equal(v['See-through'], '25%');
  assert.equal(v['Its middle from crosshair'], '5.0° left');
  assert.equal(read({ distanceBy: 'Room when centred' })['Distance set by'], 'Room when centred');
});

test('the address keeps the choice and everything else in it', () => {
  const cam = '?go=1&camx=1&campreset=6&cam=frame.tall:2.4,height:0.5';
  assert.equal(valuesSearch(cam, true), cam + '&values=1');
  assert.equal(valuesSearch(cam + '&values=1', true), cam + '&values=1');
  assert.equal(valuesSearch(cam + '&values=1', false), cam);
  assert.equal(valuesSearch('?values=1', false), '');
});

test('the readout reads the game ten times a second, and never while it is off', () => {
  const el = () => ({ className: '', textContent: '', setAttribute() {}, append() {}, remove() {} });
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: { createElement: el }, configurable: true, writable: true });
  try {
    let reads = 0;
    const input = () => { reads++; return { rig: rig(), drawn: null, speed: 0 }; };
    const off = new CamValues(el() as unknown as HTMLElement, '');
    off.update(1000, input);
    assert.equal(reads, 0);
    const on = new CamValues(el() as unknown as HTMLElement, '?values=1');
    for (const [now, want] of [[1000, 1], [1050, 1], [1099, 1], [1100, 2]]) { on.update(now, input); assert.equal(reads, want, `at ${now} ms`); }
  } finally { if (had) Object.defineProperty(globalThis, 'document', had); else delete (globalThis as { document?: unknown }).document; }
});
