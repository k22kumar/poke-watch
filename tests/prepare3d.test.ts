// Task SM-D (docs/tasks/SM-D.md, docs/RENDER3D.md "Preparing the pipelines"): the 3D page prepares a match's scene
// before its first frame. The scene's `prepare` draws frames before the page has filled any instance list, so every mesh
// fed from a list starts empty: three's default instance count is infinite, and a draw of it throws mid-pass (found on
// the `?go=1` path, where no title backdrop has filled the lists first). The browser half (the match waits for the
// preparation, and play makes no new pipeline) is in tests/browser/range.py, gate range-3d.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { EffectUniforms, decalMaterial, decalQuads, glowMaterial, glowQuads, ribbonMaterial, ribbonQuads, fxQuads } from '../src/render/three/effects';
import { contactMaterial, contactQuads } from '../src/render/three/actorlight';
import { SignalQuads } from '../src/render/three/signals';
import { CardBatch } from '../src/render/three/billboard';

test('prepare: every mesh fed from an instance list starts empty', () => {
  const E = new EffectUniforms(), plain = () => new MeshBasicNodeMaterial();
  const lists = {
    decals: decalQuads(decalMaterial(), 16), glows: glowQuads(glowMaterial(E), 16), ribbons: ribbonQuads(ribbonMaterial(E), 16),
    fx: fxQuads(plain(), 16), contact: contactQuads(contactMaterial().material, 16), signals: new SignalQuads(plain(), 16),
  };
  for (const [name, q] of Object.entries(lists)) {
    assert.equal(q.geo.instanceCount, 0, `${name}: no instances before the first fill`);
    assert.equal(q.mesh.visible, false, `${name}: hidden before the first fill`);
  }
  // the creature cards count from 0 too (a zero-count draw is skipped, so their batch may stay visible)
  assert.equal(new CardBatch(16, plain()).geo.instanceCount, 0, 'cards: no instances before the first fill');
  // a fill shows it, an empty fill hides it again
  const q = lists.glows;
  q.fill({ data: new Float32Array(8), count: 1 });
  assert.equal(q.geo.instanceCount, 1); assert.equal(q.mesh.visible, true);
  q.fill({ data: new Float32Array(0), count: 0 });
  assert.equal(q.geo.instanceCount, 0); assert.equal(q.mesh.visible, false);
});

test('prepare: the 3D page waits for the scene before a match\'s first frame; the tile game does not', () => {
  const main = readFileSync('src/main.ts', 'utf8');
  // the match's wait (artWait: no tick, no draw) ends only after the scene's prepare, which runs after the match's art
  assert.match(main, /if \(three && !tilesPage\) prepareScene\(ctx\);/, 'matchStarted prepares the scene on the 3D page');
  assert.match(main, /art\.then\(\(\) => \(ctx === c \? three!\.prepare\(c, renderer\.threeFrame\(\)\) : undefined\)\)/, 'after the art');
  assert.match(main, /if \(artWait\) \{ acc = 0; return; \}/, 'the frame loop neither steps nor draws while the match waits');
  // then still frames drawn as a gameplay frame draws them (the scene, the HUD, the overlay), with no tick
  assert.match(main, /drawStill\(c\);\s*requestAnimationFrame\(still\)/, 'still frames under the loading line');
  assert.match(main, /function drawStill\(c: SimContext\) \{\s*draw\(c, 1, 0, 0\);\s*ui\.update\(c, 0, fps\);/, 'a still frame draws without a tick');
});
