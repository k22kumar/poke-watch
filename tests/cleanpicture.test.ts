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
import { SIGNALS } from '../src/rules/signals';
import { execFileSync } from 'node:child_process';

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

/** every line of `files` ([path, source]) that takes a pixel's screen coordinate modulo a grid: in one step
 *  (`mod(floor(screenCoordinate…), n)`), or in two (`const q = floor(screenCoordinate…)`, then `mod(q, n)` in the same
 *  file), or that names a Bayer table */
function screenPatterns(files: [string, string][]): string[] {
  const found: string[] = [];
  for (const [f, src] of files) {
    const code = src.split('\n').map((l) => l.replace(/\/\/.*$/, ''));
    const ids = new Set<string>();
    for (const l of code) for (const m of l.matchAll(/\b(\w+)\s*(?::\s*\w+\s*)?=\s*floor\(\s*screenCoordinate/g)) ids.add(m[1]);
    code.forEach((l, i) => {
      const twoStep = [...ids].some((id) => new RegExp(`mod\\(\\s*${id}\\b`).test(l));
      if (/mod\(\s*floor\(\s*screenCoordinate/.test(l) || twoStep || /\bbayer/i.test(l)) found.push(`${f}:${i + 1}`);
    });
  }
  return found;
}

test('the pattern scan finds every screen-space pattern TW2 removed, the silhouette\'s two-step checker included', () => {
  // the shaders as they were before TW2 (main 87b2559), from git: the scan must find the silhouette's checker
  // (passes.ts: `const px = floor(screenCoordinate.xy)` … `const q: N = mod(px, 2.0)`)
  let before: [string, string][] = [];
  try {
    before = ['src/render/three/passes.ts', 'src/render/three/billboard.ts', 'src/render/three/worldmat.ts', 'src/render/three/effects.ts', 'src/render/three/view.ts']
      .map((f) => [f, execFileSync('git', ['show', `87b2559:${f}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })]);
  } catch { return; } // a checkout without that commit (a shallow clone): nothing to compare
  const found = screenPatterns(before);
  const at = (f: string, needle: string) => `${f}:${before.find(([p]) => p === f)![1].split('\n').findIndex((l) => l.includes(needle)) + 1}`;
  for (const site of [at('src/render/three/passes.ts', 'const q: N = mod(px, 2.0)'), at('src/render/three/worldmat.ts', 'const q: N = mod(floor(screenCoordinate.xy), 2.0)'),
    at('src/render/three/effects.ts', 'a stippled rim'), at('src/render/three/view.ts', 'bayer4(mod(floor(screenCoordinate'), at('src/render/three/billboard.ts', 'const th = g.x.mul(4.0).add(g.y).div(16.0);')]) {
    const [f, n] = site.split(':');
    assert.ok(found.some((s) => s.startsWith(f + ':') && Math.abs(Number(s.split(':')[1]) - Number(n)) <= 2), `the scan finds ${site}`);
  }
});

test('the own silhouette\'s registry pattern is the smooth fill (D54 item 6)', () => {
  assert.equal(SIGNALS['own-silhouette'].pattern, 'fill');
});

test('no screen-space dither, stipple or checker in a scene shader (D53 item 2); the one exception is the shadow mask', () => {
  // a screen-space pattern: the pixel's screen coordinate taken modulo a grid (mod(floor(screenCoordinate.xy), n)), or a
  // Bayer table. The Pokémon's cast-shadow mask (billboard.ts maskShadowNode) keeps its ordered dither: it does nothing at
  // the shipped cast strength 1 (docs/tasks/TW2.md "Record", "Not changed")
  const files: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith('.ts')) files.push(p); } };
  walk('src/render');
  const found = screenPatterns(files.map((f) => [f, read(f)]));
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
