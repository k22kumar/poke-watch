// I2b: the information gate (render/gate.ts; WORLDGEN3D CL-Q7, owner D16): an enemy the player's eye does not see fades
// out over GATE.fade s and back in; only in-view enemies are tested, every GATE.rate frames, one coming into view on its
// first frame. On both engines, on a private flat world with a 3 m wall row between the partner and one enemy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { defaultRules } from '../src/rules/defaults';
import { BIOMES } from '../src/rules/stages';
import { World } from '../src/sim/world';
import { createRun, disposeRun } from '../src/sim/run';
import { spawnEnemy } from '../src/sim/enemies';
import { NO_INPUT, type SimContext } from '../src/sim/types';
import { GATE, InfoGate } from '../src/render/gate';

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

/** the partner at tile (50, 50) looking +z; a 3 m wall on row 53 under x tiles 46..49 (left of it); enemy `hid` 8 m
 *  ahead behind the wall's middle, enemy `open` 8 m ahead and 4 m to the right, in the open */
function scene(engine: 'tiles' | 'rapier'): { ctx: SimContext; hid: number; open: number } {
  const ctx = createRun({ seed: 1, species: 'charmander', ruleOverrides: engine === 'rapier' ? { physics: { engine: 'rapier' } } : {} } as never);
  const W = flatWorld((W) => { for (let i = 44; i <= 51; i++) W.map.elev[K(W, i, 53)] = 3; });
  ctx.world = W;
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear(); ctx.zones.clear();
  const p = ctx.player;
  p.x = p.px = C(W, 50); p.z = p.pz = C(W, 50); p.y = p.py = 0; p.facing = 0;
  ctx.input = { ...NO_INPUT, aim: { ox: p.x, oy: 1, oz: p.z - 3, dx: 0, dy: -0.05, dz: 1 }, aimDev: 'mouse' } as never;
  const hid = spawnEnemy(ctx, 'rattata', C(W, 48), C(W, 58));
  const open = spawnEnemy(ctx, 'rattata', C(W, 55), C(W, 58));
  for (const i of [hid, open]) { ctx.enemies.y[i] = ctx.enemies.py[i] = 0; ctx.enemies.spawnT[i] = 9; }
  ctx.grid.rebuild(ctx.enemies.hi, ctx.enemies.x, ctx.enemies.z, ctx.enemies.alive);
  return { ctx, hid, open };
}

for (const engine of ['tiles', 'rapier'] as const) {
  test(`gate on ${engine}: a hidden enemy is not drawn, a seen one is; tests staggered, in view only`, () => {
    const { ctx, hid, open } = scene(engine);
    try {
      const G = new InfoGate(), dt = 1 / 60;
      // first frame in view: both tested at once, each starts at its answer (no fade from nothing)
      G.update(ctx, dt, () => true);
      assert.equal(G.tested, 2);
      assert.equal(G.vis[open], 1);
      assert.equal(G.vis[hid], 0);
      // over the next GATE.rate frames each is tested exactly once
      let tests = 0;
      for (let f = 0; f < GATE.rate; f++) { G.update(ctx, dt, () => true); tests += G.tested; }
      assert.equal(tests, 2);
      // out of view: never tested
      G.update(ctx, dt, () => false);
      assert.equal(G.tested, 0);
      // a dead slot is forgotten
      ctx.enemies.alive[open] = 0;
      G.update(ctx, dt, () => true);
      assert.equal(G.vis[open], 0);
    } finally { disposeRun(ctx); }
  });
}

test('gate: a hidden enemy fades out linearly over GATE.fade (owner D16: about 0.1 s)', () => {
  const { ctx, hid, open } = scene('tiles');
  try {
    const G = new InfoGate(), dt = 1 / 60;
    G.update(ctx, dt, () => true);
    // as if it had just been seen: it fades out from full, never popping
    G.vis[hid] = 1;
    let t = 0, last = 1;
    while (G.vis[hid] > 0 && t < 1) {
      G.update(ctx, dt, () => true); t += dt;
      assert.ok(last - G.vis[hid] <= dt / GATE.fade + 1e-6, `step ${last - G.vis[hid]}`);
      last = G.vis[hid];
    }
    assert.ok(Math.abs(t - GATE.fade) <= dt + 1e-9, `faded out over ${t}`);
    assert.equal(G.vis[open], 1);
  } finally { disposeRun(ctx); }
});
