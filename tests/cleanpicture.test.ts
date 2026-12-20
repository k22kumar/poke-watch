// The clean picture's drawing rules (task TW2; owner, 2026-12-17, D53 item 2, D54; docs/RENDER3D.md "The clean picture
// (TW2)"; docs/tasks/TW2.md "Record", D10 items 6, 8, 9 and 11): the see-through's line follows the lens and the Pokémon
// at the fade speed; projectiles and particles draw from the smooth atlas, the hit impacts and the bodies from the pixel
// atlas; no screen-space dither, stipple or checker comes back into a scene shader; the scene's canvas is filtered up.
// Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { LensDissolve } from '../src/render/three/worldmat';
import { SMOOTH_KINDS } from '../src/render/fxsmooth';
import { ELEMENT_FX } from '../src/render/pixelart';

const root = path.join(import.meta.dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const T = (fadeSpeed: number) => ({ minOpacity: 0.25, nearOpacity: 0.1, fadeSpeed, edge: 0.4 });

test('see-through: the first frame lands at once; then the line follows its ends by 1 − exp(−dt·fadeSpeed) a frame', () => {
  const D = new LensDissolve();
  D.set([0, 2, 0], [0, 0, 4], [0, 1, 4], 1 / 60, T(8));
  assert.deepEqual(D.lens.toArray(), [0, 2, 0], 'the first call lands');
  D.set([1, 2, 0], [0, 0, 4], [0, 1, 4], 0.125, T(8));
  assert.ok(Math.abs(D.lens.x - (1 - Math.exp(-1))) < 1e-9, `one step moves 1 − e^−1 of the way (${D.lens.x})`);
  assert.equal(D.subject.z, 4, 'an end that did not move stays');
});

test('see-through: a jump over 4 m, or fade speed 0, lands at once', () => {
  const D = new LensDissolve();
  D.set([0, 2, 0], [0, 0, 4], [0, 1, 4], 1 / 60, T(8));
  D.set([20, 2, 0], [20, 0, 4], [20, 1, 4], 1 / 60, T(8));
  assert.equal(D.lens.x, 20); assert.equal(D.feet.x, 20); assert.equal(D.subject.x, 20);
  D.set([21, 2, 0], [20, 0, 4], [20, 1, 4], 1 / 60, T(0));
  assert.equal(D.lens.x, 21, 'fade speed 0: at once');
});

test('see-through: the testing values passed in reach the shader\'s uniforms', () => {
  const D = new LensDissolve();
  D.set([0, 2, 0], [0, 0, 4], [0, 1, 4], 1 / 60, T(8));
  assert.equal(D.uMin.value, 0.25); assert.equal(D.uNearMin.value, 0.1); assert.equal(D.uEdge.value, 0.4);
});

test('effects: every element\'s projectile and particles draw smooth; the hit impacts stay pixel art (TW6\'s)', () => {
  for (const [el, kinds] of Object.entries(ELEMENT_FX)) for (const k of kinds) assert.ok(SMOOTH_KINDS.includes(k), `${el}: ${k} is drawn in the smooth atlas`);
  for (const k of ['impact', 'impactBig']) assert.ok(!SMOOTH_KINDS.includes(k), `${k} stays in the pixel atlas`);
  assert.equal(ELEMENT_FX.brawl[0], 'blow', 'brawl\'s projectile has its own kind, so the hit impact keeps its picture');
});

test('effects: the bodies (boulders, rocks, rubble, cobbles) are queued from the pixel atlas (TW8\'s)', () => {
  const src = read('src/render/renderer.ts');
  const call = src.split('\n').find((l) => l.includes('this.px.sprite(hasLoc ? locSprite : T.sprite'));
  assert.ok(call, 'the bodies\' sprite call');
  assert.match(call!, /,\s*true\);\s*$/, 'the bodies pass pixel = true');
  assert.match(read('src/render/pixelfx.ts'), /const s = pixel \? undefined : this\.smooth\.map\.get\(kind\)/);
});

test('no screen-space dither, stipple or checker in a scene shader (D53 item 2); the one exception is the shadow mask', () => {
  // a screen-space pattern: the pixel's screen coordinate taken modulo a grid (mod(floor(screenCoordinate.xy), n)), or a
  // Bayer table. The Pokémon's cast-shadow mask (billboard.ts maskShadowNode) keeps its ordered dither: it does nothing at
  // the shipped cast strength 1 (docs/tasks/TW2.md "Record", "Not changed")
  const files: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.ts')) files.push(p); } };
  walk('src/render');
  const found: string[] = [];
  for (const f of files) read(f).split('\n').forEach((l, i) => {
    if ((/mod\(\s*floor\(\s*screenCoordinate/.test(l)) || /\bbayer/i.test(l.replace(/\/\/.*$/, ''))) found.push(`${f}:${i + 1}`);
  });
  const shadowMask = read('src/render/three/billboard.ts').split('\n').findIndex((l) => l.includes('maskShadowNode = Fn'));
  assert.ok(shadowMask >= 0);
  const allowed = (s: string) => s.startsWith('src/render/three/billboard.ts:') && Math.abs(Number(s.split(':')[1]) - (shadowMask + 1)) <= 3;
  assert.deepEqual(found.filter((s) => !allowed(s)), [], 'screen-space patterns outside the shadow mask');
  assert.equal(found.filter(allowed).length, 1, 'the shadow mask keeps its one');
});

test('the scene\'s canvas is filtered up at a render scale under 100 %, never in pixel steps', () => {
  assert.match(read('src/ui/style.css'), /canvas#scene3d\s*\{\s*image-rendering:\s*auto;?\s*\}/);
  assert.match(read('src/render/threeload.ts'), /canvas\.id = 'scene3d'/);
});
