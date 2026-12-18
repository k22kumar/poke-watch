// Grounding on the character controller (task TW1; docs/tasks/TW1.md, docs/LOCOMOTION.md "Resolvers" rules 4 and 5). The
// owner, 2026-12-17, on the shape test ground: "Sliding off and falling from the root/log structure sometimes feels
// extremely sudden and jerky"; "Pokémon should appear physically grounded". scripts/jolts.ts measures every tick where a
// body moves more than its own motion explains; these are the shared rules it led to, as probes on the test ground with
// the validation set's heroes (docs/SHAPES.md section 11):
// - the roll-off finds its least shift by the fit itself: a cast back from its far point stopped on a wall beside the
//   path and carried an Extra Large body 0.83 m in one tick at the first terrace's edge;
// - a roll-off carries a body at most rules.physics.controller.step.rollOff in one tick (read from the rules: the value
//   is a feel number), its round bottom held on the edge until it has tipped off;
// - a perched body measures the support rule's drop from its own feet: the boulder step set a Small body down 0.53 m in
//   one tick, past the snap the rule allows.
// And the card pull (FRAMING.cardDepth, render/three/billboard.ts): each card's pull reaches its instance's fourth
// local-light lane and survives the light pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT, type SimContext } from '../src/sim/types';
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';
import { CharacterKit } from '../src/physics/controller';
import { CardBatch } from '../src/render/three/billboard';

const HEROES = ['pichu', 'totodile', 'croconaw', 'tauros', 'feraligatr'];
const H = Math.SQRT1_2;
const EIGHT: [number, number][] = [[1, 0], [H, H], [0, 1], [-H, H], [-1, 0], [-H, -H], [0, -1], [H, -H]];
const run = (sp: string) => createRun({ mode: RANGE, seed: 1, species: sp, targets: SHAPEGROUND_TARGETS, ruleOverrides: { world: { map: 'shapeground', shapes: true } } as never });

/** the roll-off's shifts while `f` runs (CharacterKit.clearEdge, the pose it took against the axis it started from) */
function rollOffs<T>(f: () => T): { out: T; shifts: number[] } {
  const K = CharacterKit.prototype as unknown as Record<string, (...a: unknown[]) => unknown>, o = K.clearEdge, shifts: number[] = [];
  K.clearEdge = function (this: { p: { x: number; z: number } }, ...a: unknown[]) {
    const r = o.apply(this, a);
    if (r) shifts.push(Math.hypot(this.p.x - (a[2] as number), this.p.z - (a[4] as number)));
    return r;
  };
  try { return { out: f(), shifts }; } finally { K.clearEdge = o; }
}

/** put the player on the top under (x, z) (from above), settle it, then hold the wish (hx, hz) for `ticks`; calls
 *  `each` after every held tick with the feet before it */
function walk(ctx: SimContext, x: number, z: number, hx: number, hz: number, ticks: number, each?: (y0: number, g0: boolean) => void): boolean {
  const P = ctx.player, top = ctx.world.physics!.worldFor(ctx.world).supportBelow(x, 20, z, 40);
  P.x = P.px = x; P.z = P.pz = z; P.y = P.py = top + 0.3; P.vx = P.vy = P.vz = 0; P.kx = P.kz = 0; P.grounded = false;
  for (let k = 0; k < 40; k++) step(ctx, NO_INPUT);
  if (!P.grounded) return false;
  for (let k = 0; k < ticks; k++) { const y0 = P.y, g0 = P.grounded; step(ctx, { ...NO_INPUT, mx: hx, mz: hz }); each?.(y0, g0); }
  return true;
}

test('the roll-off: an Extra Large body walking off the first terrace beside the slope\'s wall is carried by its least shift, not past the wall', () => {
  const ctx = run('feraligatr');
  try {
    const cap = ctx.rules.physics.controller.step.rollOff;
    const { out: ok, shifts } = rollOffs(() => walk(ctx, -10, 10, H, H, 60));
    assert.ok(ok, 'it stood on the terrace');
    assert.ok(shifts.length > 0, 'it rolled off the terrace\'s edge');
    // before task TW1 one tick of this walk shifted it 0.827 m (0.798 m beyond its own travel; the cast back met the
    // slope's wall)
    assert.ok(Math.max(...shifts) <= cap + 1e-9, `the largest roll-off shift ${Math.max(...shifts).toFixed(3)} m is within the rule's ${cap} m`);
  } finally { disposeRun(ctx); }
});

test('the roll-off carries a body at most step.rollOff a tick, every class, off the log, the terraces and the boulder', () => {
  const SITES: [number, number][] = [[5.5, 16.5], [4.0, 16.5], [-10, 10], [-8, -12], [16.5, 8]];
  for (const sp of HEROES) {
    const ctx = run(sp);
    try {
      const cap = ctx.rules.physics.controller.step.rollOff;
      const { shifts } = rollOffs(() => { for (const [x, z] of SITES) for (const [hx, hz] of EIGHT) walk(ctx, x, z, hx, hz, 50); });
      assert.ok(shifts.length > 0, `${sp}: some walk rolled off an edge`);
      const most = Math.max(...shifts);
      assert.ok(most <= cap + 1e-9, `${sp}: the largest roll-off shift ${most.toFixed(3)} m is within ${cap} m`);
    } finally { disposeRun(ctx); }
  }
});

test('the support rule: a supported tick never lowers the feet by more than the snap and a tick of gravity, perched or not', () => {
  // the boulder's step, the yard boulder and the log, where a body rides rounded shoulders (scripts/jolts.ts's worst
  // walk-downs before TW1: 0.52 m in one tick at the boulder step)
  const SITES: [number, number][] = [[-5.6, -12], [3.5, 13.5], [5.5, 16.5]];
  for (const sp of HEROES) {
    const ctx = run(sp);
    try {
      const C = ctx.rules.physics.controller, g = ctx.rules.player.gravity, dt = ctx.dt, P = ctx.player;
      let most = 0, at = '';
      for (const [x, z] of SITES) for (const [hx, hz] of EIGHT) walk(ctx, x, z, hx, hz, 60, (y0, g0) => {
        if (g0 && P.grounded && y0 - P.y > most) { most = y0 - P.y; at = `${x}, ${z} heading ${hx.toFixed(2)}, ${hz.toFixed(2)}`; }
      });
      assert.ok(most <= C.snap + g * dt * dt + 1e-9, `${sp}: a grounded tick lowered the feet ${most.toFixed(3)} m (${at})`);
    } finally { disposeRun(ctx); }
  }
});

test('the card pull: each card\'s pull reaches its instance\'s fourth local-light lane, and the light pass keeps it', () => {
  const b = new CardBatch(4, new MeshBasicNodeMaterial());
  const d = new Float32Array(3 * 20);
  b.fill(d, 3, new Float32Array([0.3, 0.88, 0]));
  const L = b.attrs[5].array as Float32Array;
  assert.deepEqual([L[3], L[7], L[11]].map((v) => +v.toFixed(3)), [0.3, 0.88, 0]);
  b.light((_x, _z, out, o) => { out[o] = out[o + 1] = out[o + 2] = 0.5; out[o + 3] = 9; });
  assert.deepEqual([L[3], L[7], L[11]].map((v) => +v.toFixed(3)), [0.3, 0.88, 0], 'a lamp sampler cannot overwrite the pull');
  b.light(null);
  assert.deepEqual([L[3], L[7], L[11]].map((v) => +v.toFixed(3)), [0.3, 0.88, 0], 'no lamps: the tint is cleared, the pull kept');
  assert.equal(L[0], 0);
  b.fill(d, 3);
  assert.deepEqual([L[3], L[7], L[11]], [0, 0, 0], 'a list without pulls draws every card at its axis, as before');
  b.n = 0; b.push(new Float32Array(20), 0.45);
  assert.equal(+L[3].toFixed(3), 0.45, 'push carries the x-ray card\'s pull');
});
