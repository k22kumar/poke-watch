// The clean picture (task TW2; owner, 2026-12-17, D54; docs/RENDER3D.md "The clean picture (TW2)"): the player's display
// choices (render scale, anti-aliasing, dynamic resolution) and how a saved copy is brought inside them, the pixel ratio
// the scene draws at, the dynamic resolution's controller (render/dynres.ts), the testing panel's rows, and that the
// see-through and the silhouette are drawing only: no sim, world or physics file reads them. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AA_CHOICES, AA_MODES, DISPLAY_DEFAULT, DYN_TARGETS, PICTURE, RENDER_SCALES, TESTING_ROWS, aaFor, displayChoice, pixelRatioOf } from '../src/rules/picture';
import { DynamicResolution, type DynamicSettings } from '../src/render/dynres';
import { loadSettings, SETTINGS_DEFAULT } from '../src/ui/settings';

test('display: full resolution by default (D54 item 3), and every default is one of the offered steps', () => {
  assert.equal(DISPLAY_DEFAULT.scale, 1, 'the display\'s own resolution, high-DPI included');
  assert.equal(DISPLAY_DEFAULT.dyn, 0, 'dynamic resolution is off by default');
  assert.equal(DISPLAY_DEFAULT.aa, 'auto', 'Automatic: the best smoothing that holds the budget on the backend in use');
  assert.ok((AA_CHOICES as readonly string[]).includes(DISPLAY_DEFAULT.aa));
  assert.ok((RENDER_SCALES as readonly number[]).includes(1) && Math.min(...RENDER_SCALES) >= 0.5);
  assert.deepEqual([...AA_MODES], ['off', 'fxaa', 'smaa', 'msaa'], 'Off, FXAA, SMAA and MSAA (the brief\'s list)');
  assert.equal(DYN_TARGETS[0], 0);
});

test('display: Automatic draws MSAA on WebGPU and FXAA on WebGL 2 (the measured best within the budget); a method is itself on both', () => {
  assert.equal(aaFor('auto', true), 'msaa');
  assert.equal(aaFor('auto', false), 'fxaa');
  for (const m of AA_MODES) { assert.equal(aaFor(m, true), m); assert.equal(aaFor(m, false), m); }
});

test('display: a saved or asked-for choice outside the steps falls back to the default, value by value', () => {
  assert.deepEqual(displayChoice(null), DISPLAY_DEFAULT);
  assert.deepEqual(displayChoice({ scale: 0.75, aa: 'smaa', dyn: 60 }), { scale: 0.75, aa: 'smaa', dyn: 60 });
  assert.deepEqual(displayChoice({ scale: 0.33, aa: 'txaa', dyn: 45 }), DISPLAY_DEFAULT);
  assert.deepEqual(displayChoice({ scale: '1', aa: 'off' }), { ...DISPLAY_DEFAULT, aa: 'off' }, 'a string is not a scale');
});

test('display: the pixel ratio is the device\'s times the render scale (high-DPI included), never under a quarter', () => {
  assert.equal(pixelRatioOf(2, 1), 2, 'a Retina display draws at 2, not 1 as before TW2');
  assert.equal(pixelRatioOf(2, 0.5), 1);
  assert.equal(pixelRatioOf(1, 0.75), 0.75);
  assert.equal(pixelRatioOf(0, 1), 1, 'an unknown device ratio counts as 1');
  assert.equal(pixelRatioOf(1, 0.1), 0.25);
});

test('settings: a new player gets the display defaults; a saved copy keeps a valid choice and loses an invalid one', () => {
  const s = loadSettings({});
  assert.equal(s.renderScale, DISPLAY_DEFAULT.scale); assert.equal(s.aa, DISPLAY_DEFAULT.aa); assert.equal(s.dynRes, DISPLAY_DEFAULT.dyn);
  assert.equal(SETTINGS_DEFAULT.renderScale, DISPLAY_DEFAULT.scale);
  const k = loadSettings({ renderScale: 0.67, aa: 'fxaa', dynRes: 120, volume: 0.3 });
  assert.equal(k.renderScale, 0.67); assert.equal(k.aa, 'fxaa'); assert.equal(k.dynRes, 120); assert.equal(k.volume, 0.3);
  const bad = loadSettings({ renderScale: 3, aa: 'supersample', dynRes: -1 });
  assert.equal(bad.renderScale, DISPLAY_DEFAULT.scale); assert.equal(bad.aa, DISPLAY_DEFAULT.aa); assert.equal(bad.dynRes, DISPLAY_DEFAULT.dyn);
  assert.deepEqual(loadSettings(JSON.parse(JSON.stringify(k))), k, 'saving and loading again changes nothing');
});

const run = (dr: DynamicResolution, ms: number, n: number, s: DynamicSettings) => { let k = dr.scale; for (let i = 0; i < n; i++) k = dr.frame(ms, s); return k; };
const S60: DynamicSettings = { target: 60, ceiling: 1, floor: 0.5, hold: 1 };

test('dynamic resolution: off holds the player\'s scale', () => {
  const dr = new DynamicResolution();
  assert.equal(run(dr, 40, 200, { ...S60, target: 0, ceiling: 0.75 }), 0.75);
});

test('dynamic resolution: frames over the target lower the scale after the hold, in proportion to the miss, never under the floor', () => {
  const dr = new DynamicResolution();
  // 25 ms frames against a 16.7 ms budget: nothing changes inside the first hold
  assert.equal(run(dr, 25, 30, S60), 1);
  const k = run(dr, 25, 20, S60);
  assert.ok(k < 1 && k >= 0.8, `one cut of at most a fifth (${k})`);
  const low = run(dr, 50, 2000, S60);
  assert.equal(low, 0.5, 'held at the floor');
});

test('dynamic resolution: a scale that holds the target probes back up in small steps to the player\'s scale', () => {
  const dr = new DynamicResolution();
  run(dr, 40, 600, S60);
  assert.equal(dr.scale, 0.5);
  // frames at the display's 120 Hz: well inside the budget
  const k = run(dr, 8.3, 120 * 3, S60);
  assert.ok(k > 0.5 && k <= 1, `rising (${k})`);
  assert.equal(run(dr, 8.3, 120 * 30, S60), 1, 'back at the player\'s scale');
  assert.equal(run(dr, 8.3, 120 * 30, { ...S60, ceiling: 0.85 }), 0.85, 'never over the player\'s scale');
});

test('dynamic resolution: a pause, a hidden tab or a load is not a frame', () => {
  const dr = new DynamicResolution();
  assert.equal(run(dr, 900, 100, S60), 1);
});

test('dynamic resolution: a probe that misses soon after backs the next probe off, so the picture does not pulse', () => {
  // a GPU that holds 60 fps at scale 0.7 and misses above it: count the changes over a minute
  const changes = (dr: DynamicResolution) => {
    let n = 0, last = dr.scale;
    for (let i = 0; i < 60 * 60; i++) {
      const ms = dr.scale > 0.72 ? 22 : 16;
      const k = dr.frame(ms, S60);
      if (k !== last) { n++; last = k; }
    }
    return n;
  };
  const n = changes(new DynamicResolution());
  assert.ok(n <= 20, `${n} changes in a minute`);
});

test('the testing panel: every row reads and writes its value; numbers stay inside their slider', () => {
  assert.ok(TESTING_ROWS.length >= 6);
  for (const r of TESTING_ROWS) {
    if (r.kind === 'number') {
      const v0 = r.get();
      assert.ok(v0 >= r.min && v0 <= r.max, `${r.group}: ${r.label} ${v0} inside ${r.min}..${r.max}`);
      r.set(r.max); assert.equal(r.get(), r.max); r.set(v0); assert.equal(r.get(), v0);
    } else {
      const v0 = r.get(); r.set('#123456'); assert.equal(r.get(), '#123456'); r.set(v0);
    }
  }
  // the owner's named values (D54 items 4 and 6): the see-through's minimum opacity and fade speed, the silhouette's
  // colour and opacity
  const names = TESTING_ROWS.map((r) => `${r.group}: ${r.label}`);
  for (const n of ['See-through props: Minimum opacity', 'See-through props: Fade speed', 'Own silhouette: Opacity', 'Own silhouette: Colour']) assert.ok(names.includes(n), n);
  assert.equal(PICTURE.silhouette.colour, '', 'the own team colour until the owner picks one');
});

test('the see-through and the silhouette are drawing only: no sim, world or physics file reads the picture rules (D54 item 4)', () => {
  const root = path.join(import.meta.dirname, '..', 'src');
  const offenders: string[] = [];
  for (const dir of ['sim', 'world', 'physics', 'nav']) {
    const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.ts$/.test(e.name) && /rules\/picture|render\/dynres/.test(fs.readFileSync(p, 'utf8'))) offenders.push(path.relative(root, p)); } };
    walk(path.join(root, dir));
  }
  assert.deepEqual(offenders, []);
});
