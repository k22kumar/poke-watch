// Jumps and landings match what is seen (task JL; docs/tasks/JL.md; the owner, 2026-12-04, D45: "A Pokémon must not
// automatically move onto a surface that its physical jump trajectory cannot reasonably clear", the clearance measured
// from the ground-contact point, a small edge-catch tolerance, the same rule on every surface and every size). The pins:
// - on the character controller an airborne body never ends above its own arc: before JL, Rapier's slide lifted a body
//   whose round bottom met an edge (up to 0.3 × its radius), and a jump at a wall rose over the edge faster than its arc;
// - a jump never ends on a top more than the ledge rule's `rise` above its arc's highest feet, at any run-up, every class
//   (before JL the catch rode tops up to 0.6 m above the feet, and on a hull it read the contact's height, not the top);
// - on the shape test ground, every surface kind and every hero of the validation set: no landing ends higher than its
//   highest feet in the air plus the rise;
// - the jump stations stay reachable: the boulder's top from its 0.45 m step, the 0.80 m ledge, a top below the arc.
// Numbers come from the rules (the arc from rules.player, the tolerance from rules.locomotion.ledge): these are probes of
// the rule, not pins of its values (docs/PROCESS.md "Tests").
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
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';
import { bodyOf } from '../src/rules/sizing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { LOCO, selectIntegrator, stepBallistic, stepSupported, type LocoBody, type LocoTick } from '../src/sim/locomotion';
import type { LedgeRule } from '../src/rules/traversal';

const rules = deepMerge(defaultRules, { physics: { engine: 'rapier' } } as never) as Rules;
const R = rules.player, DT = 1 / 60, LEDGE = rules.locomotion.ledge;

/** a flat plain at 0 whose tiles from x = 0 east are raised by `rise` (map arrays private to this World) */
function stepWorld(rise: number): World {
  const W = new World(rules, BIOMES.meadow, 5);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: undefined, wlevel: undefined };
  Object.assign(W, { map, over: undefined, voids: new Uint8Array(n) });
  for (let k = 0; k < n; k++) if ((k % W.w) - W.half >= 0) map.elev[k] = rise;
  return W;
}

/** a run-up jump at the raised half from `d` m short of its face (the body's axis), the wish held at it and Jump held
 *  for the full jump: whether it stood on the top, and its highest feet while airborne */
function jump(W: World, c: { body: number; height: number }, top: number, d: number, ledge: LedgeRule) {
  const t: LocoTick = { speed: 6, stance: 1, footSpeed: 1, grip: 1, canJump: true, lift: false, airPress: 'none', stepUp: R.stepHeight, foot: c.body, tall: undefined, height: c.height, wide: false, ledge };
  const b: LocoBody = { x: -c.body - d, y: 0, z: 0, vx: 6, vy: 0, vz: 0, kx: 0, kz: 0, grounded: true, ctl: { buffer: 0, coyote: 0, airSpent: false } };
  let high = 0;
  for (let s = 0; s < 150; s++) {
    const it = { mx: 1, mz: 0, jump: s < 12, jumpPressed: s === 0 }, out = { jumped: false };
    if (selectIntegrator(false, b.grounded) === LOCO.supported) stepSupported(W, b, it, t, R, DT, out);
    else stepBallistic(W, b, it, t, R, DT, out);
    if (!b.grounded) high = Math.max(high, b.y);
    if (b.grounded && Math.abs(b.y - top) < 1e-3) return { top: true, high };
    if (b.grounded && b.y < 1e-3 && s > 5) break;
  }
  return { top: false, high };
}

/** the arc's highest feet: the same jump on flat ground, nothing to slide on */
function arcOf(c: { body: number; height: number }): number {
  const W = stepWorld(0);
  try { return jump(W, c, Infinity, 0, LEDGE).high; } finally { W.physics!.dispose(); }
}

/** m: how far above its arc a landing may still stand a body on a top (see the first test) */
const ARC_SLACK = 0.03;
const RUNUPS: number[] = [];
for (let d = 0; d <= 3.2 + 1e-9; d += 0.04) RUNUPS.push(d);

test('D45: an airborne body never ends above its arc on the controller: with no catch, no top above the arc is reached (every class)', () => {
  const off: LedgeRule = { ...LEDGE, catch: 'rollOff' };
  const bad: string[] = [];
  for (const c of rules.size.classes) {
    const arc = arcOf(c);
    // from 3 cm above the arc up to the reach the slide gave the largest body before JL (0.3 × its radius). Under 3 cm a
    // landing may still stand on the top: where the axis crosses its edge in the tick the arc is at its highest, the
    // landing sets the feet on the support under the axis (the tile model's), up to 2 cm above them (JL measured tops
    // 1, 2 and 3 cm above the arc: every class reaches 1 cm, Tiny to Medium 2 cm, none 3 cm)
    for (const over of [ARC_SLACK, 0.05, 0.1, 0.2, 0.3]) {
      const W = stepWorld(arc + over);
      try {
        for (const d of RUNUPS) { const j = jump(W, c, arc + over, d, off); if (j.top) bad.push(`${c.id}: a top ${over} m above its arc, from ${d.toFixed(2)} m`); }
      } finally { W.physics!.dispose(); }
    }
  }
  assert.equal(bad.length, 0, `${bad.length} jumps ended above their arc:\n${bad.slice(0, 20).join('\n')}`);
});

test('D45: a jump never ends on a top more than the ledge rise above its arc; a rise of the step (the old value) does (every class)', () => {
  const bad: string[] = [];
  for (const c of rules.size.classes) {
    const arc = arcOf(c);
    let oldTops = 0, belowTops = 0;
    for (const over of [0.05, 0.15, 0.3, 0.5].map((k) => LEDGE.rise + k)) {
      const W = stepWorld(arc + over);
      try {
        for (const d of RUNUPS) {
          if (jump(W, c, arc + over, d, LEDGE).top) bad.push(`${c.id}: a top ${(over).toFixed(2)} m above its arc, from ${d.toFixed(2)} m`);
          if (over < R.stepHeight && jump(W, c, arc + over, d, { ...LEDGE, rise: R.stepHeight }).top) oldTops++;
        }
      } finally { W.physics!.dispose(); }
    }
    // a top below the arc (the range's jump block sits 0.3 m under it) is still reached from some run-up
    const W = stepWorld(arc - 0.3);
    try { for (const d of RUNUPS) if (jump(W, c, arc - 0.3, d, LEDGE).top) belowTops++; } finally { W.physics!.dispose(); }
    // the round bottom reaches an edge at most its radius above the feet: a rise of the step catches what fits under it
    assert.ok(oldTops > 0, `${c.id}: the old rise (the step) still rides some tops above the arc (the rule's path ran)`);
    assert.ok(belowTops > 0, `${c.id}: a top 0.3 m under the arc is reached`);
  }
  assert.equal(bad.length, 0, `${bad.length} jumps ended on a top past the tolerance:\n${bad.slice(0, 20).join('\n')}`);
});

// the shape test ground (docs/SHAPES.md section 11): a point on each face, the heading at it, the floor in front of it
const FACES = [
  { id: 'boulder-north (hull)', x: -8, z: -10.5, hx: 0, hz: -1, floor: 0 },
  { id: 'boulder-west (hull)', x: -9.75, z: -12, hx: 1, hz: 0, floor: 0 },
  { id: 'cover-boulder (turned hull)', x: -13, z: -6, hx: -1, hz: 0, floor: 0 },
  { id: 'ledge-80 (slab)', x: -1.8, z: -3, hx: -1, hz: 0, floor: 0 },
  { id: 'terrace-1 (generated terrace)', x: -7, z: 10, hx: -1, hz: 0, floor: 0 },
  { id: 'west-terrace (wall)', x: 13, z: 6.5, hx: 0, hz: 1, floor: 0 },
  { id: 'bridge-side (root bridge deck)', x: 17.5, z: 7, hx: 0, hz: 1, floor: 0 },
  { id: 'arch-leg (root)', x: 10, z: -9.25, hx: 0, hz: -1, floor: 0 },
  { id: 'boulder from its step (hull)', x: -6.25, z: -12, hx: -1, hz: 0, floor: 0.45 },
];
const HEROES = ['pichu', 'totodile', 'croconaw', 'tauros', 'feraligatr'];
const SHAPES = { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'shapeground', shapes: true } };

/** run-up jumps at a face from `step` m apart: per jump, whether it ended higher than it started and the lift (where it
 *  ended, within its footprint of where it landed, less its highest feet in the air) */
function groundJumps(sp: string, f: typeof FACES[number], stepD: number) {
  const ctx = createRun({ mode: RANGE, seed: 1, species: sp, targets: SHAPEGROUND_TARGETS, ruleOverrides: SHAPES as never });
  const out: { d: number; higher: boolean; lift: number }[] = [];
  try {
    const P = ctx.player, foot = bodyOf(SPECIES_BY_ID[sp]).body;
    for (let d = foot + 0.05; d <= 3.5 + 1e-9; d += stepD) {
      P.x = P.px = f.x - f.hx * d; P.z = P.pz = f.z - f.hz * d; P.y = P.py = f.floor + 0.05; P.vx = P.vy = P.vz = 0; P.grounded = false;
      for (let s = 0; s < 30; s++) step(ctx, NO_INPUT);
      if (!P.grounded || Math.abs(P.y - f.floor) > 0.05) continue; // no clear start here
      const y0 = P.y;
      let high = y0, air = false, landed = false;
      for (let s = 0; s < 120; s++) {
        step(ctx, { ...NO_INPUT, mx: f.hx, mz: f.hz, ...(s === 0 ? { jump: true, jumpPressed: true } : s < 12 ? { jump: true } : {}) });
        if (!P.grounded) { air = true; high = Math.max(high, P.y); } else if (air) { landed = true; break; }
      }
      if (!landed) continue;
      // keep pushing while the roll from a caught edge carries the body up, until its axis is past the edge
      const lx = P.x, lz = P.z;
      let end = P.y;
      for (let s = 0; s < 40 && P.grounded && Math.hypot(P.x - lx, P.z - lz) <= foot + 0.1; s++) { end = Math.max(end, P.y); step(ctx, { ...NO_INPUT, mx: f.hx, mz: f.hz }); }
      if (Math.hypot(P.x - lx, P.z - lz) <= foot + 0.1) end = Math.max(end, P.y);
      out.push({ d, higher: end > y0 + 0.3, lift: end - high });
    }
  } finally { disposeRun(ctx); }
  return out;
}

test('D45 on the shape test ground: no landing ends higher than its highest feet in the air plus the ledge rise (every surface kind, every hero of the validation set)', () => {
  const bad: string[] = [];
  let runs = 0;
  for (const f of FACES) for (const sp of HEROES) for (const j of groundJumps(sp, f, 0.15)) {
    runs++;
    if (j.higher && j.lift > LEDGE.rise + 1e-3) bad.push(`${f.id} ${sp} from ${j.d.toFixed(2)} m: lifted ${j.lift.toFixed(3)} m past its highest feet`);
  }
  assert.ok(runs > 300, `${runs} jumps measured`);
  assert.equal(bad.length, 0, `${bad.length} landings past the tolerance:\n${bad.slice(0, 20).join('\n')}`);
});

test('D45: the jump stations stay reachable: the boulder top from its step and the 0.80 m ledge (every hero of the validation set)', () => {
  const step = FACES.find((f) => f.id.startsWith('boulder from'))!, ledge = FACES.find((f) => f.id.startsWith('ledge-80'))!;
  for (const sp of HEROES) {
    assert.ok(groundJumps(sp, step, 0.05).some((j) => j.higher), `${sp}: some run-up from the step ends on the boulder`);
    assert.ok(groundJumps(sp, ledge, 0.25).some((j) => j.higher), `${sp}: some run-up ends on the 0.80 m ledge`);
  }
});

// The owner, 2026-12-07: "Verify that the tolerance behaves consistently across Pokémon of different sizes, jump
// heights, movement speeds, and approach angles. Ensure that successful ledge catches do not cause noticeable snapping,
// clipping, or unnatural vertical displacement." scripts/jlsweep.ts is the full sweep (25,920 jumps); this is a subset
test('D45 across sizes, run speeds, jump heights and approach angles: no top past the rise above its own arc; no catch leaves the body in the world', () => {
  const C = rules.physics.controller, bad: string[] = [];
  let catches = 0;
  for (const c of rules.size.classes) for (const speed of [2, 6, 9]) for (const jv of [8, R.jumpVelocity, 13]) {
    const PR = { ...R, jumpVelocity: jv };
    /** a run-up jump from `d` m short of the face, `ang` rad off straight at it */
    const run = (W: World, top: number, d: number, ang: number) => {
      const t: LocoTick = { speed, stance: 1, footSpeed: 1, grip: 1, canJump: true, lift: false, airPress: 'none', stepUp: PR.stepHeight, foot: c.body, tall: undefined, height: c.height, wide: false, ledge: LEDGE };
      const hx = Math.cos(ang), hz = Math.sin(ang);
      const b: LocoBody = { x: -c.body - d, y: 0, z: -hz * (d + 2), vx: speed * hx, vy: 0, vz: speed * hz, kx: 0, kz: 0, grounded: true, ctl: { buffer: 0, coyote: 0, airSpent: false } };
      const P = W.physics!.worldFor(W);
      let high = 0, caught = false, clip = 0;
      for (let s = 0; s < 150; s++) {
        const c0 = P.characterStats?.catches ?? 0;
        const it = { mx: hx, mz: hz, jump: s < 12, jumpPressed: s === 0 }, out = { jumped: false };
        if (selectIntegrator(false, b.grounded) === LOCO.supported) stepSupported(W, b, it, t, PR, DT, out);
        else stepBallistic(W, b, it, t, PR, DT, out);
        if ((P.characterStats?.catches ?? 0) > c0) caught = true;
        if (!b.grounded && !caught) high = Math.max(high, b.y);
        if (caught && !P.characterClear(b.x, b.y, b.z, c.body, c.height, 0.01, C)) clip++;
        if (b.grounded && Math.abs(b.y - top) < 1e-3) return { top: true, high, caught, clip };
        if (b.grounded && b.y < 1e-3 && s > 5) break;
      }
      return { top: false, high, caught, clip };
    };
    const flat = stepWorld(0);
    let arc: number;
    try { arc = run(flat, Infinity, 0, 0).high; } finally { flat.physics!.dispose(); }
    for (const over of [LEDGE.rise + ARC_SLACK, LEDGE.rise / 2]) {
      const W = stepWorld(arc + over);
      try {
        for (const a of [0, 45, 55]) for (let d = 0; d <= 2.6 + 1e-9; d += 0.2) {
          const j = run(W, arc + over, d, (a * Math.PI) / 180);
          const at = `${c.id} ${speed} m/s, jump speed ${jv}, ${a}°, from ${d.toFixed(1)} m`;
          if (j.top && over > LEDGE.rise) bad.push(`${at}: on a top ${over.toFixed(2)} m above its arc`);
          if (j.caught) catches++;
          if (j.clip) bad.push(`${at}: in the world by over 1 cm on ${j.clip} ticks after its catch`);
        }
      } finally { W.physics!.dispose(); }
    }
  }
  assert.ok(catches > 0, `${catches} catches: the catch's path ran`);
  assert.equal(bad.length, 0, `${bad.length} jumps:\n${bad.slice(0, 20).join('\n')}`);
});
