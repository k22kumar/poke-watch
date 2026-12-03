// Movement at rock edges on the character controller (task EG; docs/tasks/EG.md, docs/LOCOMOTION.md "Resolvers"). The
// owner, 2026-12-02, on the 3D range: "it feels like the Pokémon occasionally slides off the rock". Each case is a
// deterministic repro of what EG measured, as a pin:
// - a body falling flush beside a face (pressing into it, or arriving at its foot after a short jump) lands where it
//   is: its capsule sits within the controller's offset of the face, so the fall's down cast is stopped by the face at
//   once, which the landing used to read as a ledge's edge and carried the body off by its footprint + margin in one
//   tick (0.44 m Small, 0.50 m Medium, 0.69 m Large, 0.89 m Extra Large);
// - a body placed on the 3D range's rock with its axis over the top stands still, and walks along the edge without
//   drifting off it;
// - the ledge catch (the owner, 2026-12-02, D30: "Use the slide-up-if-pushing approach as the initial behaviour", a
//   tunable rule per Pokémon, src/rules/traversal.ts LedgeRule): a jump whose round bottom catches the top's edge while
//   the wish pushes onto it lands on the top with no backward slide; let go at the catch and it rolls back off; the
//   'rollOff' rule is I1b's landing; the catch never climbs an edge above its `rise` and needs the wish within `intent`.
// These are probes of the rule's mechanics, not pins of its numbers (the numbers are rules.locomotion.ledge).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { deepMerge } from '../src/core/util';
import { BIOMES } from '../src/rules/stages';
import { World } from '../src/sim/world';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT } from '../src/sim/types';
import { LOCO, selectIntegrator, stepBallistic, stepSupported, type LocoBody, type LocoTick } from '../src/sim/locomotion';

const rules = deepMerge(defaultRules, { physics: { engine: 'rapier' } } as never) as Rules;
// Rapier's slide holds its skin off a face a falling body presses into by up to 2.5 cm (EG measured); a carry off a ledge's
// edge is the footprint + margin (0.34 m Tiny to 0.92 m Extra Large)
const R = rules.player, DT = 1 / 60, JITTER = 0.05;

/** a flat plain at 0 whose tiles from x = 0 east are raised by `rise` (map arrays private to this World) */
function stepWorld(rise: number): World {
  const W = new World(rules, BIOMES.meadow, 5);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: undefined, wlevel: undefined };
  Object.assign(W, { map, over: undefined, voids: new Uint8Array(n) });
  for (let k = 0; k < n; k++) if ((k % W.w) - W.half >= 0) map.elev[k] = rise;
  return W;
}
const tickFor = (foot: number, height: number, speed: number): LocoTick => ({ speed, stance: 1, footSpeed: 1, grip: 1, canJump: true, lift: false, airPress: 'none', stepUp: R.stepHeight, foot, tall: undefined, height, wide: false });
const body = (x: number, y: number, vx: number, vy: number, grounded: boolean): LocoBody => ({ x, y, z: 0, vx, vy, vz: 0, kx: 0, kz: 0, grounded, ctl: { buffer: 0, coyote: 0, airSpent: false } });
function tick(W: World, b: LocoBody, mx: number, t: LocoTick, jump = false, pressed = false) {
  const it = { mx, mz: 0, jump, jumpPressed: pressed }, out = { jumped: false };
  if (selectIntegrator(false, b.grounded) === LOCO.supported) stepSupported(W, b, it, t, R, DT, out);
  else stepBallistic(W, b, it, t, R, DT, out);
}

test('a body falling flush beside a wall lands where it is: never carried off by its footprint (every class)', () => {
  // a 3 m wall: no edge of it ever comes under a round bottom, so nothing here is a ledge's edge to roll off
  const wall = stepWorld(3), rock = stepWorld(1.45);
  const bad: string[] = [];
  let cases = 0;
  try {
    for (const c of rules.size.classes) {
      const t = tickFor(c.body, c.height, 6);
      // dropped from 0.3 m and 1 m at the wall (its front 0 to 5 cm short of it), pressing into it or not
      for (const h0 of [0.3, 1]) for (let g = 0; g <= 0.05 + 1e-9; g += 0.0005) for (const press of [0, 1]) {
        const b = body(-c.body - g, h0, press * 6, -9, false);
        cases++;
        let carried = false;
        for (let s = 0; s < 40; s++) {
          const x0 = b.x;
          tick(wall, b, press, t);
          // its own travel this tick at most (the wish into the wall, cut there), less the slide's skin jitter
          if (b.x < x0 - JITTER || b.x - x0 > 6 * DT + 1e-3) { bad.push(`${c.id} h0 ${h0} gap ${g.toFixed(4)} press ${press} tick ${s}: x ${x0.toFixed(4)} -> ${b.x.toFixed(4)}`); carried = true; break; }
        }
        if (!carried) assert.ok(b.grounded && Math.abs(b.y) < 1e-3, `${c.id} gap ${g.toFixed(4)}: landed on the floor (y ${b.y})`);
      }
      // a short jump at a 1.45 m face, the wish held at it: an arc that does not clear the top comes down at its foot,
      // and the tick it lands there carries it nowhere (before EG: up to the footprint + margin back)
      for (let d = 1.2; d <= 3 + 1e-9; d += 0.02) {
        const b = body(-c.body - d, 0, 6, 0, true);
        cases++;
        for (let s = 0; s < 120; s++) {
          const x0 = b.x;
          tick(rock, b, 1, t, s < 12, s === 0);
          if (b.grounded && b.y > 1.44) break;
          if (b.grounded && Math.abs(b.y) < 1e-3) {
            if (x0 - b.x > JITTER) bad.push(`${c.id} jump from ${d.toFixed(2)} tick ${s}: landed and moved back ${(x0 - b.x).toFixed(3)} m`);
            break;
          }
        }
      }
    }
  } finally { wall.physics!.dispose(); rock.physics!.dispose(); }
  assert.equal(bad.length, 0, `${bad.length} of ${cases} cases carried off:\n${bad.slice(0, 20).join('\n')}`);
});

// the 3D range's rock-1: centre (-5.5, -3.5), its collider 2.0 m (x) by 1.5 m (z), top 1.45 (the proxy 1.6 by 1.2 m
// exaggerated and rounded up to whole cells: src/world/gen/build.ts)
const MESH = { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'range' } };
const WEST = -6.5, NORTH = -4.25, TOP = 1.45;

test('3D range rock: a body standing on the top, its axis over it, stays put; past the edge it falls (every class)', () => {
  for (const sp of ['caterpie', 'charmander', 'bulbasaur', 'tauros', 'feraligatr']) {
    const ctx = createRun({ mode: RANGE, seed: 1, species: sp, ruleOverrides: MESH as never });
    try {
      const P = ctx.player;
      for (const inset of [0.02, 0.1, 0.3, -0.02, -0.1]) {
        P.x = P.px = WEST + inset; P.z = P.pz = -3.5; P.y = P.py = TOP; P.vx = P.vy = P.vz = 0; P.grounded = true;
        for (let s = 0; s < 180; s++) step(ctx, NO_INPUT);
        if (inset > 0) assert.ok(Math.abs(P.y - TOP) < 1e-9 && Math.abs(P.x - (WEST + inset)) < 1e-9 && Math.abs(P.z + 3.5) < 1e-9, `${sp} inset ${inset}: stood still (x ${P.x - WEST}, y ${P.y})`);
        else assert.ok(P.y < 0.01, `${sp} inset ${inset}: axis past the edge, fell (y ${P.y})`);
      }
    } finally { disposeRun(ctx); }
  }
});

test('3D range rock: a body walking along the top edge, its axis over the top, never drifts off it (every class)', () => {
  for (const sp of ['caterpie', 'charmander', 'bulbasaur', 'tauros', 'feraligatr']) {
    const ctx = createRun({ mode: RANGE, seed: 1, species: sp, ruleOverrides: MESH as never });
    try {
      const P = ctx.player;
      for (const inset of [0.02, 0.1, 0.3]) {
        P.x = P.px = WEST + 0.1; P.z = P.pz = NORTH + inset; P.y = P.py = TOP; P.vx = P.vy = P.vz = 0; P.grounded = true;
        for (let s = 0; s < 120 && P.x < WEST + 1.9; s++) {
          step(ctx, { ...NO_INPUT, mx: 1 });
          assert.ok(Math.abs(P.y - TOP) < 1e-9 && Math.abs(P.z - (NORTH + inset)) < 1e-9, `${sp} inset ${inset} tick ${s}: on the top, no drift (z ${P.z - NORTH}, y ${P.y})`);
        }
      }
    } finally { disposeRun(ctx); }
  }
});

/** a run-up jump at a raised half from `d` m short of the face, the wish +x held until tick `release` (then the wish
 *  (ax, az)); the largest backward move in a tick, whether it stood on the top, the body, and how many ledge catches
 *  the controller made */
function runUp(W: World, t: LocoTick, rise: number, d: number, release = Infinity, ax = 0, az = 0) {
  const b = body(-t.foot - d, 0, 6, 0, true), caught = () => W.physics!.worldFor(W).characterStats?.catches ?? 0;
  const c0 = caught();
  let back = 0, top = false;
  for (let s = 0; s < 150; s++) {
    const x0 = b.x;
    const it = { mx: s < release ? 1 : ax, mz: s < release ? 0 : az, jump: s < 12, jumpPressed: s === 0 }, out = { jumped: false };
    if (selectIntegrator(false, b.grounded) === LOCO.supported) stepSupported(W, b, it, t, R, DT, out);
    else stepBallistic(W, b, it, t, R, DT, out);
    back = Math.max(back, x0 - b.x);
    if (b.grounded && Math.abs(b.y - rise) < 1e-3) { top = true; break; }
    if (b.grounded && b.y < 1e-3 && s > 5) break;
  }
  return { top, back, b, catches: caught() - c0 };
}
const withLedge = (t: LocoTick, ledge: LocoTick['ledge']): LocoTick => ({ ...t, ledge });
const DEFAULT_LEDGE = rules.locomotion.ledge;

test('ledge catch (D30): pushing onto a caught edge lands on the top, with no backward slide (every class)', () => {
  const W = stepWorld(1.45);
  try {
    for (const c of rules.size.classes) {
      const t = withLedge(tickFor(c.body, c.height, 6), DEFAULT_LEDGE), off = tickFor(c.body, c.height, 6);
      let caught = 0, rescued = 0;
      for (let d = 1.6; d <= 3 + 1e-9; d += 0.02) {
        const r = runUp(W, t, 1.45, d), was = runUp(W, off, 1.45, d);
        if (r.catches > 0) {
          caught++;
          assert.ok(r.top, `${c.id} from ${d.toFixed(2)}: caught the edge while pushing, landed on the top`);
          assert.ok(r.back <= JITTER, `${c.id} from ${d.toFixed(2)}: no backward slide (${r.back.toFixed(3)} m)`);
          if (!was.top) rescued++;
        } else assert.equal(r.top, was.top, `${c.id} from ${d.toFixed(2)}: no catch, the same outcome as without the rule`);
      }
      // the rule's path ran: catches happened, and some of them reached a top the roll-off missed
      assert.ok(caught > 0 && rescued > 0, `${c.id}: ${caught} catches, ${rescued} tops the roll-off missed`);
    }
  } finally { W.physics!.dispose(); }
});

// The catch follows the wish at the tick it happens; after it, momentum is momentum: let go there and the body's
// remaining run (its ground glide, as on flat ground) may still carry it the last few centimetres onto the top. Pushing
// away from the rock at the catch, it rolls back off
test('ledge catch (D30): push away at the catch and the body rolls back off the edge and comes down at the foot', () => {
  const W = stepWorld(1.45);
  try {
    for (const c of rules.size.classes) {
      const t = withLedge(tickFor(c.body, c.height, 6), DEFAULT_LEDGE);
      let lets = 0;
      for (let d = 1.6; d <= 3 + 1e-9; d += 0.04) {
        if (runUp(W, t, 1.45, d).catches === 0) continue;
        // the tick of the first catch with the wish held: the earliest release that still catches
        let k = 0;
        while (k < 150 && runUp(W, t, 1.45, d, k + 1).catches === 0) k++;
        const r = runUp(W, t, 1.45, d, k + 1, -1);
        lets++;
        assert.ok(!r.top && r.b.y < 1e-3, `${c.id} from ${d.toFixed(2)}: pushed away at the catch (tick ${k}), came down at the foot (y ${r.b.y})`);
      }
      assert.ok(lets > 0, `${c.id}: some run-ups catch`);
    }
  } finally { W.physics!.dispose(); }
});

test('ledge catch (D30): rollOff and a zero rise are the landing without a catch; the rise caps the edge; the wish must point at it', () => {
  const W = stepWorld(1.45);
  try {
    for (const c of rules.size.classes) {
      const base = tickFor(c.body, c.height, 6);
      const def = withLedge(base, DEFAULT_LEDGE);
      const roll = withLedge(base, { ...DEFAULT_LEDGE, catch: 'rollOff' }), flat = withLedge(base, { ...DEFAULT_LEDGE, rise: 0 });
      const low = withLedge(base, { ...DEFAULT_LEDGE, rise: 0.05 });
      let lowTops = 0, defTops = 0;
      for (let d = 1.6; d <= 3.2 + 1e-9; d += 0.04) {
        const none = runUp(W, base, 1.45, d);
        for (const [name, tk] of [['rollOff', roll], ['rise 0', flat]] as const) {
          const r = runUp(W, tk, 1.45, d);
          assert.ok(r.catches === 0 && r.b.x === none.b.x && r.b.y === none.b.y, `${c.id} from ${d.toFixed(2)}: ${name} is the landing without a catch`);
        }
        // a wish along the edge (z) once the run-up has carried the body at it: no catch (cosine 0 < intent)
        assert.equal(runUp(W, def, 1.45, d, 20, 0, 1).catches, 0, `${c.id} from ${d.toFixed(2)}: a wish along the edge catches nothing`);
        if (runUp(W, low, 1.45, d).top) lowTops++;
        if (runUp(W, def, 1.45, d).top) defTops++;
      }
      // a smaller rise rides fewer edges onto the top: the catch climbs no edge above it
      assert.ok(lowTops < defTops, `${c.id}: rise 0.05 reached ${lowTops} tops, the default ${defTops}`);
    }
  } finally { W.physics!.dispose(); }
});

test('ledge catch (D30): on the 3D range rock a run-up jump held at it lands on the top instead of sliding back off', () => {
  // EG's repro on rock-1 (west face at x = -6.5): before, Tauros and Feraligatr slid back off the edge from these run-ups
  for (const [sp, ds] of [['tauros', [2.22, 2.4, 2.6]], ['feraligatr', [2.0, 2.2, 2.4]]] as const) {
    const ctx = createRun({ mode: RANGE, seed: 1, species: sp, ruleOverrides: MESH as never });
    try {
      const P = ctx.player;
      for (const d of ds) {
        P.x = P.px = WEST - d; P.z = P.pz = -3.5; P.y = P.py = 0; P.vx = P.vy = P.vz = 0; P.grounded = true;
        for (let s = 0; s < 20; s++) step(ctx, NO_INPUT);
        let top = false, back = 0;
        for (let s = 0; s < 90 && !top; s++) {
          const x0 = P.x;
          step(ctx, { ...NO_INPUT, mx: 1, ...(s === 0 ? { jump: true, jumpPressed: true } : s < 12 ? { jump: true } : {}) });
          back = Math.max(back, x0 - P.x);
          if (P.grounded && Math.abs(P.y - TOP) < 1e-6) top = true;
        }
        assert.ok(top && back <= JITTER, `${sp} from ${d}: on the top (${top}), largest backward move ${back.toFixed(3)} m`);
      }
    } finally { disposeRun(ctx); }
  }
});
