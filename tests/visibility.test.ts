// VR (D26; docs/VISIBILITY.md): the rendering layer's visibility rule. Natural hiding (`camera`) is the default: a body
// is always drawn whole (the depth buffer hides what the world covers), and its marks show while any sample point on
// its card is clear from the lens (owner, 2026-12-02, VR answer 1). The anti-peek gate (`eye`) stays as an optional
// rule whose shares hide the body and the marks together. On both engines, on a private flat world with a 3 m wall
// row ahead of the partner, as tests/gate.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { defaultRules } from '../src/rules/defaults';
import { BIOMES } from '../src/rules/stages';
import { World } from '../src/sim/world';
import { createRun, disposeRun } from '../src/sim/run';
import { spawnEnemy } from '../src/sim/enemies';
import { worldOf } from '../src/sim/worldquery';
import { MASK } from '../src/sim/spatial';
import { QF } from '../src/world/sight';
import { NO_INPUT, type SimContext } from '../src/sim/types';
import { CameraGate, InfoGate, Visibility } from '../src/render/gate';
import { VISIBILITY, bodyPolicyFrom } from '../src/rules/visibility';

function flatWorld(build: (W: World) => void): World {
  const W = new World(defaultRules, BIOMES.meadow, 5);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: new Float32Array(n), wlevel: undefined };
  Object.assign(W, { map, over: map.over, voids: new Uint8Array(n), los: true });
  build(W);
  return W;
}
const K = (W: World, i: number, j: number) => j * W.w + i;
const C = (W: World, i: number) => i - W.half + 0.5;

/** the partner at tile (50, 50) looking +z, the lens 3 m behind it at 1.5 m; a 3 m wall on row 53 under x tiles
 *  44..51. Enemy `hid` (a Snorlax) behind the wall's middle, `open` (a Rattata) in the open, and `part` (a Snorlax)
 *  placed past the wall's end where the lens's line to its centre is blocked but a side of its card is clear */
function scene(engine: 'tiles' | 'rapier') {
  const ctx = createRun({ seed: 1, species: 'charmander', ruleOverrides: engine === 'rapier' ? { physics: { engine: 'rapier' } } : {} } as never) as SimContext;
  const W = flatWorld((W) => { for (let i = 44; i <= 51; i++) W.map.elev[K(W, i, 53)] = 3; });
  ctx.world = W;
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear(); ctx.zones.clear();
  const p = ctx.player;
  p.x = p.px = C(W, 50); p.z = p.pz = C(W, 50); p.y = p.py = 0; p.facing = 0;
  const lens = [p.x, 1.5, p.z - 3];
  ctx.input = { ...NO_INPUT, aim: { ox: lens[0], oy: lens[1], oz: lens[2], dx: 0, dy: -0.05, dz: 1 }, aimDev: 'mouse' } as never;
  const E = ctx.enemies, z = C(W, 58);
  const hid = spawnEnemy(ctx, 'snorlax', C(W, 47.5), z);
  const open = spawnEnemy(ctx, 'rattata', C(W, 58), z);
  const part = spawnEnemy(ctx, 'snorlax', C(W, 52), z);
  for (const i of [hid, open, part]) { E.y[i] = E.py[i] = 0; E.spawnT[i] = 9; }
  const Q = worldOf(ctx), flags = QF.foliage | QF.tops;
  const clear = (i: number, a: number, u: number) => {
    const dx = E.x[i] - lens[0], dz = E.z[i] - lens[2], L = Math.hypot(dx, dz);
    return Q.segmentClear(lens[0], lens[1], lens[2], E.x[i] + (dz / L) * a * E.radius[i], E.y[i] + E.tall[i] * u, E.z[i] - (dx / L) * a * E.radius[i], MASK.los, flags);
  };
  // slide `part` out from behind the wall's end until a side of its card clears while its centre and top stay hidden
  let found = false;
  for (let x = C(W, 50); x <= C(W, 56) && !found; x += 0.05) {
    E.x[part] = E.px[part] = x;
    found = !clear(part, 0, 0.5) && !clear(part, 0, 1) && VISIBILITY.camera.samples.some(([a, u]) => clear(part, a, u));
  }
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  return { ctx, hid, open, part, lens, found, clear };
}

test('the default body policy is natural hiding; ?vis= picks a policy and ignores anything else (D26)', () => {
  assert.equal(VISIBILITY.body, 'camera');
  const q = (s: string) => new URLSearchParams(s);
  assert.equal(bodyPolicyFrom(q('')), 'camera');
  assert.equal(bodyPolicyFrom(q('vis=eye')), 'eye');
  assert.equal(bodyPolicyFrom(q('vis=camera')), 'camera');
  assert.equal(bodyPolicyFrom(q('vis=xray')), 'camera');
});

for (const engine of ['tiles', 'rapier'] as const) {
  test(`natural hiding on ${engine}: a partly hidden body is whole and its marks show; a fully hidden one's marks hide`, () => {
    const { ctx, hid, open, part, lens, found, clear } = scene(engine);
    try {
      assert.ok(found, 'a pose with the centre hidden and a side clear');
      // the old two-ray test from the lens (top, centre) would call it hidden: the Snorlax case of the brief
      assert.ok(!clear(part, 0, 1) && !clear(part, 0, 0.5));
      const V = new Visibility('camera'), dt = 1 / 60;
      assert.ok(V.marks instanceof CameraGate);
      V.marks.update(ctx, dt, () => true, lens);
      // the body is drawn whole under natural hiding, hidden or not: the depth buffer does the hiding
      for (const i of [hid, open, part]) assert.equal(V.body(i), 1, `body ${i}`);
      // the marks: any part clear → shown; all hidden → not
      assert.equal(V.marks.vis[part], 1, 'part: marks show while any part shows');
      assert.equal(V.marks.vis[open], 1, 'open: marks show');
      assert.equal(V.marks.vis[hid], 0, 'hid: marks hide when all of the body is hidden');
      // staggered like the eye gate: over the next `rate` frames each in-view enemy is tested once; out of view, never
      let tests = 0;
      for (let f = 0; f < VISIBILITY.camera.rate; f++) { V.marks.update(ctx, dt, () => true, lens); tests += V.marks.tested; }
      assert.equal(tests, 3);
      V.marks.update(ctx, dt, () => false, lens);
      assert.equal(V.marks.tested, 0);
    } finally { disposeRun(ctx); }
  });

  test(`anti-peek on ${engine}: the eye policy's body share is the eye gate's, the same as the gate alone`, () => {
    const { ctx, hid, open, part } = scene(engine);
    try {
      const V = new Visibility('eye'), G = new InfoGate(), dt = 1 / 60;
      assert.ok(V.marks instanceof InfoGate);
      for (let f = 0; f < 8; f++) {
        V.marks.update(ctx, dt, () => true); G.update(ctx, dt, () => true);
        for (const i of [hid, open, part]) { assert.equal(V.body(i), G.vis[i]); assert.equal(V.marks.vis[i], G.vis[i]); }
      }
      assert.equal(V.body(hid), 0, 'the eye does not see the Snorlax behind the wall: its body fades out');
      assert.equal(V.body(open), 1);
    } finally { disposeRun(ctx); }
  });
}

test('natural hiding: the fade of the marks eases over the camera fade, never popping', () => {
  const { ctx, part, lens } = scene('tiles');
  try {
    const G = new CameraGate(), dt = 1 / 60;
    G.update(ctx, dt, () => true, lens);
    assert.equal(G.vis[part], 1);
    // move it fully behind the wall: its marks ease out
    ctx.enemies.x[part] = ctx.enemies.px[part] = ctx.enemies.x[part] - 3;
    let t = 0, last = 1;
    while (G.vis[part] > 0 && t < 1) {
      G.update(ctx, dt, () => true, lens); t += dt;
      assert.ok(last - G.vis[part] <= dt / VISIBILITY.camera.fade + 1e-6);
      last = G.vis[part];
    }
    assert.ok(t <= VISIBILITY.camera.fade + VISIBILITY.camera.rate * dt + 1e-9, `eased out over ${t}`);
  } finally { disposeRun(ctx); }
});
