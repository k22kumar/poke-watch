// Which frames the page draws (task QM8, docs/LOAD_AUDIT.md findings 13 and 14). The gate is src/render/stillgate.ts;
// the frame model it stops and starts is the real one (src/render/renderer.ts), so what a pause must not change (the
// camera, the picture's clock, the effects, the numbers) is checked on it.
import { pageCanvas } from './setup/canvas';
import './setup/physics';
import './setup/nav';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { END_SETTLE, OWED, RESUME_FRAMES, RESUME_STEP, StillGate, TITLE_FPS, TitlePacer, UNFOCUSED_TITLE_FPS, type FrameKind, type Scene } from '../src/render/stillgate';
import { Renderer } from '../src/render/renderer';
import { createRun, disposeRun, step } from '../src/sim/run';
import { NO_INPUT, type InputFrame, type SimContext, type SimEvent } from '../src/sim/types';
import { testMap } from './fixtures/testmaps';

const DT = 1 / 60;
const kinds = (g: StillGate, scene: Scene, n: number, dt = DT): FrameKind[] => Array.from({ length: n }, () => g.next(scene, dt));
const drawn = (k: FrameKind[]) => k.filter((x) => x !== 'skip').length;

test('play is drawn every frame, whatever is owed', () => {
  const g = new StillGate();
  assert.deepEqual(new Set(kinds(g, 'play', 600)), new Set(['live']));
  g.owe();
  assert.equal(g.next('play', DT), 'live');
});

test('a pause is drawn once and then not again, for as long as it lasts', () => {
  const g = new StillGate();
  kinds(g, 'play', 10);
  assert.equal(g.next('pause', DT), 'still');
  assert.equal(drawn(kinds(g, 'pause', 60 * 60 * 10)), 0, 'ten minutes');
  assert.equal(g.next('play', DT), 'live', 'the first frame after it is a frame of play');
});

test('each change is drawn, and changes that come together are drawn together', () => {
  const g = new StillGate();
  kinds(g, 'pause', 5);
  g.owe();
  assert.deepEqual(kinds(g, 'pause', OWED + 2), [...Array(OWED).fill('still'), 'skip', 'skip']);
  g.owe(1); g.owe(1); g.owe();
  assert.equal(drawn(kinds(g, 'pause', 20)), OWED);
  // an input held down (a slider dragged) draws one frame per frame, never more
  let n = 0;
  for (let f = 0; f < 60; f++) { g.owe(1); if (g.next('pause', DT) !== 'skip') n++; }
  assert.equal(n, 60);
  assert.equal(drawn(kinds(g, 'pause', 20)), 0, 'nothing is left over');
});

test('nothing owed in play is drawn in the next pause', () => {
  const g = new StillGate();
  g.owe();
  g.next('play', DT);
  assert.equal(drawn(kinds(g, 'pause', 60)), 1);
});

test('a slow first draw after a pause, or after the tab was away, is not a jump in play', () => {
  const g = new StillGate();
  g.next('play', DT);
  assert.equal(g.time(0.25), 0.25, 'in play a slow frame is caught up as before');
  kinds(g, 'pause', 600);
  // the frames after it: the first draw took 0.2 s, so the second frame comes 0.2 s late
  let sum = 0;
  for (const dt of [DT, 0.2, 0.2, DT]) { g.next('play', dt); sum += g.time(dt); }
  assert.ok(sum <= 2 * DT + 2 * RESUME_STEP + 1e-9, `${sum} s of play`);
  g.next('play', 0.2);
  assert.equal(g.time(0.2), 0.2, `after ${RESUME_FRAMES} frames play is timed as ever`);
  g.back();
  g.next('play', 0.2);
  assert.equal(g.time(0.2), RESUME_STEP, 'the tab shown again');
  assert.equal(g.time(DT), DT, 'a frame at the display\'s rate is never shortened');
});

test('an ended run plays its last effects out, then stands', () => {
  for (const hz of [60, 120]) {
    const g = new StillGate();
    kinds(g, 'play', 10);
    const k = kinds(g, 'end', hz * 60, 1 / hz);
    const live = k.filter((x) => x === 'live').length;
    assert.ok(Math.abs(live / hz - END_SETTLE) < 0.05, `${live} frames at ${hz} Hz`);
    assert.ok(k.slice(live).every((x) => x !== 'live'));
    assert.ok(drawn(k.slice(live)) <= 1);
  }
});

test('the title: at most 60 frames a second with the focus, 30 without it, and the same speed of turn on any display', () => {
  assert.equal(TITLE_FPS, 60); assert.equal(UNFOCUSED_TITLE_FPS, 30); // the owner's numbers (D67)
  for (const hz of [30, 50, 60, 75, 90, 120, 144, 165, 240]) for (const focused of [true, false]) {
    const p = new TitlePacer(), want = Math.min(hz, focused ? TITLE_FPS : UNFOCUSED_TITLE_FPS);
    let n = 0, t = 0, wait = 0, most = 0;
    for (let f = 0; f < hz * 10; f++) {
      const s = p.next(1 / hz, focused); wait++;
      if (s > 0) { n++; t += s; most = Math.max(most, wait); wait = 0; }
    }
    assert.ok(Math.abs(n - want * 10) <= 1, `${hz} Hz, focus ${focused}: ${n} frames in 10 s, not ${want * 10}`);
    assert.ok(Math.abs(t - 10) < 0.05, `${hz} Hz, focus ${focused}: ${t} s of turn in 10 s`);
    assert.ok(most <= Math.ceil(hz / want - 1e-9), `${hz} Hz, focus ${focused}: a wait of ${most} frames`);
  }
});

test('the title on a 60 Hz display: an uneven frame is drawn too, and a long one brings no run of quick ones', () => {
  const p = new TitlePacer();
  let n = 0;
  for (let f = 0; f < 600; f++) if (p.next(DT + (f % 2 ? 0.0008 : -0.0008), true) > 0) n++;
  assert.equal(n, 600);
  const q = new TitlePacer();
  assert.equal(q.next(0.25, true), 0.25, 'all of a long frame is turned');
  n = 0;
  for (let f = 0; f < 12; f++) if (q.next(1 / 120, true) > 0) n++;
  assert.ok(n <= 7, `${n} of the next 12 frames at 120 Hz`);
});

test('the title: a resized window is drawn on the next frame, focus or not', () => {
  for (const focused of [true, false]) {
    const p = new TitlePacer();
    while (!p.next(1 / 240, focused)) { /* to a drawn frame */ }
    assert.equal(p.next(1 / 240, focused), 0, 'the next one waits');
    p.ask();
    assert.ok(Math.abs(p.next(1 / 240, focused) - 2 / 240) < 1e-9, 'unless the picture is gone, and no turn is lost');
    assert.equal(p.next(1 / 240, focused), 0, 'once');
  }
});

const MAP = testMap([{ x0: 3, z0: -6, x1: 6, z1: -3, top: 3.7 }], 24);
const run = () => {
  const ctx = createRun({ species: 'charmander', seed: 7, ruleOverrides: { world: { map: MAP } } as never });
  const r = new Renderer(pageCanvas());
  r.width = 1280; r.height = 720;
  r.setStage(ctx); r.resetView(ctx);
  return { ctx, r };
};
/** moving, turning, jumping and falling, then standing */
const input = (f: number): InputFrame => ({ ...NO_INPUT, mx: Math.sin(f / 40), mz: f < 200 ? 1 : 0, ...(f % 70 === 5 ? { jump: true } : {}) } as InputFrame);
const view = (r: Renderer) => JSON.stringify({ c: r.cam3, yaw: r.yaw, pitch: r.pitch, dist: r.dist, time: (r as unknown as { time: number }).time, x: r.camX, y: r.camY, z: r.camZ });

test('a still frame is the same moment again: pausing at any point of play leaves the camera and the clock where they were', () => {
  const a = run(), b = run();
  try {
    const play = (o: { ctx: SimContext; r: Renderer }, f: number) => {
      step(o.ctx, input(f)); o.ctx.events.length = 0;
      o.r.look(0.01 * Math.sin(f / 9), 0.004 * Math.cos(f / 13));
      o.r.render(o.ctx, 0.5, DT, DT);
    };
    for (let f = 0; f < 320; f++) {
      play(a, f); play(b, f);
      if (f % 23 === 0) {
        // b pauses here: some still frames, as a resize and a few settings give
        const before = view(b.r);
        for (let k = 0; k < 7; k++) b.r.render(b.ctx, 0.5, 0, 0);
        assert.equal(view(b.r), before, `frame ${f}`);
      }
      assert.equal(view(b.r), view(a.r), `frame ${f}: the run that paused and the one that did not`);
    }
  } finally { disposeRun(a.ctx); disposeRun(b.ctx); }
});

test('the numbers and the effects a pause cut short are still there after it, and none is added', () => {
  const { ctx, r } = run();
  try {
    r.render(ctx, 1, DT, DT);
    r.handleEvents(ctx, [{ t: 'tag' } as unknown as SimEvent]);
    r.nums.push({ x: 0, y: 1, z: 0, text: '12', color: '#fff', life: 0.9, size: 1 } as never);
    const parts = r.px.parts.length, nums = r.nums.length;
    assert.ok(parts > 0 && nums > 0);
    for (let k = 0; k < 600; k++) r.render(ctx, 1, 0, 0);
    assert.equal(r.px.parts.length, parts); assert.equal(r.nums.length, nums);
    // and they finish once play goes on
    for (let k = 0; k < 120; k++) r.render(ctx, 1, DT, DT);
    assert.equal(r.nums.length, 0);
  } finally { disposeRun(ctx); }
});

test('the page: what changes a still picture owes it a frame', () => {
  // the page's own wiring has no headless seam (main.ts is the browser entry): the causes are named here, so removing one
  // is a red test; tools/stillcheck.mjs plays them in a browser
  const main = readFileSync('src/main.ts', 'utf8');
  const body = (head: string) => { const i = main.indexOf(head); assert.ok(i >= 0, head); return main.slice(i, main.indexOf('\n}', i)); };
  for (const head of ['function resize()', 'function applySignalStyle()', 'balanceFile.onChange = ']) assert.match(body(head), /still\.owe\(\)/, head);
  assert.match(body('function resize()'), /titlePace\.ask\(\)/, 'a resized title is drawn at once');
  assert.match(body('function ui_applySettings()'), /resize\(\)/, 'every setting goes through resize');
  assert.match(main, /onArt = .*still\.owe\(\)/);
  assert.match(main, /visibilitychange.*lastFrame = performance\.now\(\).*still\.back\(\)/);
  assert.match(main, /\['keydown', 'click', 'input', 'change'\]/);
});
