// The picture rule (task TW2-P; D57 item 4, the owner, 2026-12-20: "I choose option b"; docs/RENDER3D.md "The picture
// rule (task TW2-P)"): a wall or cover hides a Pokémon's picture only where it would hide its body. The pass marks agreed
// with the owner before tuning (docs/tasks/TW2-P.md "Pass marks"), checked on the card shader's CPU twin with the
// physics world's segment query (scripts/lib/cardclip.ts; the full roster: `npx tsx scripts/cardclip.ts --roster`):
// slice p99 at most 2 % of a card's opaque texels at every site and distance, no leak behind cover 0.15 m or thicker,
// and on open ground the rule hides exactly what task TW1's depth hid.
import './setup/physics';
import './setup/nav';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, DepthTexture, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { measureCards, quantile, type Tally } from '../scripts/lib/cardclip';
import { CardBatch, CardRuleUniforms, outOfWorldDepth } from '../src/render/three/billboard';
import { PICTURE } from '../src/rules/picture';
import { FRAMING } from '../src/rules/framing';

const p99 = (a: number[]) => quantile([...a].sort((u, w) => u - w), 0.99);
const max = (a: number[]) => a.reduce((m, v) => Math.max(m, v), 0);

test('the picture rule on the CPU twin: the pass marks at the wall, behind cover of each thickness, on open ground', () => {
  const T = measureCards({ species: ['pichu', 'tauros', 'feraligatr', 'avalugg', 'quilava'], yaw: 30, sites: ['corner-wall', 'open', 'cover-0.15', 'cover-0.3', 'cover-0.6'] });
  assert.ok(T.size > 0, 'the measure ran');
  let tw1Sliced = 0;
  for (const [key, t] of T) {
    const w1: Tally = t.w1, w1f: Tally = t.w1f;
    // the shipped default (the rows below the feet keep TW1's depth): every texel above the feet within the mark
    assert.ok(p99(w1.above) <= 0.02, `${key}: slice above the feet p99 ${p99(w1.above)}`);
    // the feet switch on: every texel within the mark
    assert.ok(p99(w1f.slice) <= 0.02, `${key}: slice p99 with the feet ${p99(w1f.slice)}`);
    if (key.startsWith('cover-')) assert.equal(max(w1.leak), 0, `${key}: a leak through the cover`);
    if (key.startsWith('open')) assert.deepEqual(w1.slice, t.tw1.slice, `${key}: open ground drawn as TW1 drew it`);
    if (key.startsWith('corner-wall')) tw1Sliced = Math.max(tw1Sliced, p99(t.tw1.above));
  }
  assert.ok(tw1Sliced > 0.05, `the wall slices TW1's cards (p99 ${tw1Sliced}): the probe sees the problem the rule fixes`);
});

test('the picture rule\'s uniforms start at the testing values and the card pull\'s cap', () => {
  const R = new CardRuleUniforms(new DepthTexture(1, 1)), K = PICTURE.cardRule;
  assert.equal(R.uOn.value, K.on ? 1 : 0);
  assert.equal(R.uFeet.value, K.feet ? 1 : 0);
  assert.equal(R.uTol.value, K.tolerance);
  assert.equal(R.uBias.value, K.bias);
  assert.equal(R.uEdgePx.value, K.edgePixels);
  assert.equal(R.uSlope.value, K.slopePixels);
  assert.equal(R.uSlopeMost.value, K.slopeMost);
  assert.equal(R.uMost.value, FRAMING.cardDepth.most);
});

// F326 (the TW2-P follow-up), measured on WebGPU with tools/tw1frames.mjs --set tw2p --tolerance <m>:
// - over 2 cm a hovering Pokémon inside cover shows through it (hovering bodies have no wall test, docs/LOCOMOTION.md):
//   Togetic in the 0.4 m cover, 136 pixels at 5 cm, 1 at 3 cm, none at 2 cm or less;
// - under 2 cm a ground body pressed against a slanted face loses a column of its picture (the wild Rattata at the
//   yard's slab in sweep-feraligatr-345: 88 pixels at 0, 18 at 1 cm, none at 2 cm or more).
// The roster's CPU measure (square walls only) gives the same numbers at 0 and at 5 cm, so it cannot pin this
test('the picture rule\'s tolerance sits between a body inside cover and a body against a slanted face (F326)', () => {
  const t = PICTURE.cardRule.tolerance;
  assert.ok(t <= 0.02, `tolerance ${t} m: a hovering body inside cover showed through it over 2 cm`);
  assert.ok(t >= 0.02, `tolerance ${t} m: a body against a slanted face lost a column of its picture under 2 cm`);
});

test('the card batch: each card\'s body (radius, height) reaches its instance\'s body lane; a list without bodies has none', () => {
  const b = new CardBatch(4, new MeshBasicNodeMaterial());
  const B = b.attrs[6].array as Float32Array;
  b.fill(new Float32Array(3 * 20), 3, new Float32Array([0.3, 0.88, 0]), new Float32Array([0.3, 0.6, 0.88, 2.4, 0, 0]));
  assert.deepEqual([B[0], B[1], B[4], B[5], B[8], B[9]].map((v) => +v.toFixed(3)), [0.3, 0.6, 0.88, 2.4, 0, 0]);
  b.fill(new Float32Array(3 * 20), 3);
  assert.deepEqual([B[0], B[1], B[4], B[5]], [0, 0, 0, 0], 'no bodies: every card keeps TW1\'s depth');
  b.n = 0; b.push(new Float32Array(20), 0.45, 0.46, 1.2);
  assert.deepEqual([B[0], B[1]].map((v) => +v.toFixed(3)), [0.46, 1.2], 'push carries the own silhouette card\'s body');
});

test('the soft circle\'s mark (task TW3): only the own card carries it, and it alone shows the fading twin', () => {
  const b = new CardBatch(4, new MeshBasicNodeMaterial(), new MeshBasicNodeMaterial()), B = b.attrs[6].array as Float32Array, marks = () => [B[2], B[6], B[10]];
  b.fill(new Float32Array(3 * 20), 3, undefined, undefined, 1); b.commit();
  assert.deepEqual(marks(), [0, 1, 0], 'the second card is the player\'s own');
  assert.ok(b.fadeMesh!.visible, 'its see-through part is drawn by the fading twin');
  b.fill(new Float32Array(3 * 20), 3); b.commit();
  assert.deepEqual(marks(), [0, 0, 0], 'no own card: no mark is left from the frame before');
  assert.ok(!b.fadeMesh!.visible, 'and nothing fades');
});

test('the world\'s depth pre-pass leaves out the cards, a prop fading near the lens, and what is transparent or writes no depth', () => {
  const g = new BoxGeometry(1, 1, 1), solid = () => new Mesh(g, new MeshBasicNodeMaterial());
  const card = new CardBatch(1, new MeshBasicNodeMaterial()).mesh, prop = solid(), wall = solid();
  const glass = solid(); (glass.material as MeshBasicNodeMaterial).transparent = true;
  const twin = solid(); (twin.material as MeshBasicNodeMaterial).depthWrite = false;
  const cards = new Set([card]), fading = new Set([prop]);
  assert.equal(outOfWorldDepth(card, cards, fading), true, 'a card: the rule draws it');
  assert.equal(outOfWorldDepth(prop, cards, fading), true, 'a prop whose fading twin shows: it never hides a picture by the rule (the see-through, TW2)');
  assert.equal(outOfWorldDepth(glass, cards, fading), true, 'a transparent material');
  assert.equal(outOfWorldDepth(twin, cards, fading), true, 'a material that writes no depth (a fading twin, water, effects)');
  assert.equal(outOfWorldDepth(prop, cards, new Set()), false, 'the same prop with its twin hidden hides by the rule');
  assert.equal(outOfWorldDepth(wall, cards, fading), false, 'a solid wall hides by the rule');
});
