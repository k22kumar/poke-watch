// The players' frame-rate counter (task FPS, ui/fpscounter.ts): the number from a list of frame intervals, and the
// meter's window. Pure: no DOM. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FpsMeter, fpsOf, fpsText } from '../src/ui/fpscounter';

test('fpsOf: frames over the time they cover, a whole number', () => {
  assert.equal(fpsOf(Array(30).fill(1000 / 60)), 60);
  assert.equal(fpsOf(Array(72).fill(1000 / 144)), 144);
  assert.equal(fpsOf([16, 17, 17, 16, 17, 50]), 45); // 6 frames in 133 ms: 45.1
  assert.equal(fpsOf([33.4, 33.3, 33.3]), 30);
  assert.equal(fpsOf([]), 0);
  assert.equal(fpsText(60), '60 fps');
});

test('FpsMeter: answers once the window is full, about twice a second, then starts a new window', () => {
  const m = new FpsMeter(500);
  const answers: number[] = [];
  for (let i = 0; i < 120; i++) { const f = m.push(1000 / 60); if (f !== null) answers.push(f); }
  // 2 s at 60 Hz: one answer per 30 frames (500 ms)
  assert.deepEqual(answers, [60, 60, 60, 60]);
  // a slow stretch shows in the next answer, not later
  const slow: number[] = [];
  for (let i = 0; i < 20; i++) { const f = m.push(25); if (f !== null) slow.push(f); }
  assert.deepEqual(slow, [40]);
});

test('FpsMeter: a pause of the page (a hidden tab) is dropped, never shown as 0 fps', () => {
  const m = new FpsMeter(500, 1000);
  for (let i = 0; i < 20; i++) m.push(1000 / 60);
  assert.equal(m.push(8000), null);
  const after: number[] = [];
  for (let i = 0; i < 30; i++) { const f = m.push(1000 / 60); if (f !== null) after.push(f); }
  assert.deepEqual(after, [60]);
  // no time or a bad sample is ignored
  assert.equal(m.push(0), null);
  assert.equal(m.push(NaN), null);
  assert.equal(m.push(-5), null);
});
