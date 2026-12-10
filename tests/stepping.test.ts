// The step rule on the character controller (task I1b; docs/LOCOMOTION.md "Resolvers", docs/spikes/S1-physics.md §7
// "Steps", owner O4, ROADMAP F34): a partner's body climbs every rise up to rules.player.stepHeight (0.6 m) for every
// size class at 0.5 to 9 m/s, head-on and at 45°, and refuses 0.62 m and above. The matrices are S1's stepmatrix.ts,
// stepcap.ts and manualstep.ts on the real path: a box world (tests/fixtures/boxworld.ts) that is a flat plain with a
// raised half, and the shared locomotion step. Crease stalls (risk R13: the controller returning no movement at a
// concave crease) are counted on every climb and on the range's stair flight. X1b-3: the scenes were private tile
// Worlds; the halves that compared the controller with the tile resolver went with it (D8's exception, named in
// docs/tasks/X1b-3.md "Record").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/nav';
import './setup/physics';
import { defaultRules } from '../src/rules/defaults';
import type { MeshWorld } from '../src/sim/meshworld';
import { boxWorld, stepWorld as boxStep, type Slab } from './fixtures/boxworld';
import { createRun, disposeRun, step } from '../src/sim/run';
import { NO_INPUT } from '../src/sim/types';
import { capsuleOf, CharacterKit, type CharacterMove } from '../src/physics/controller';
import { STOPS } from '../src/physics/world';
import { QF, RayHit, SK_WORLD } from '../src/world/sight';
import { LOCO, MEDIUM, mediumAt, selectIntegrator, stepBallistic, stepSupported, type LocoBody, type LocoTick } from '../src/sim/locomotion';

const rules = defaultRules;
const R = rules.player, DT = 1 / 60, C = rules.physics.controller;
const SPEEDS = [0.5, 1, 2, 4, 6, 9], ANGLES = [0, 45];
const CLIMB = [0.3, 0.5, 0.55, 0.6], REFUSE = [0.62, 0.65, 0.8];

/** a flat plain at 0 whose ground from x = 0 east is raised by `rise` */
const stepWorld = (rise: number): MeshWorld => boxStep(rise);
/** the plain at 0 with the slabs `more` (a whole-plan plain under them) */
const H = 56, plainWith = (more: Slab[], o: Parameters<typeof boxWorld>[1] = {}) => boxWorld([{ x0: -H, z0: -H, x1: H, z1: H, top: 0 }, ...more], o);
const body = (x: number, y = 0): LocoBody => ({ x, y, z: 0, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, grounded: true, ctl: { buffer: 0, coyote: 0, airSpent: false } });
const tickFor = (foot: number, speed: number, tall?: number): LocoTick => ({ speed, stance: 1, footSpeed: 1, grip: 1, canJump: true, lift: false, airPress: 'none', stepUp: R.stepHeight, foot, tall, height: tall ?? rules.size.classes.reduce((a, c) => (Math.abs(c.body - foot) < Math.abs(a.body - foot) ? c : a)).height, wide: false });

/** walk a class body at `speed` toward the face at x = 0 from 1 m short of it, at `deg` off its normal; did it end on top,
 *  and the longest run of supported ticks it moved less than 0.1 mm (a stall) */
function approach(W: MeshWorld, foot: number, speed: number, deg: number, rise: number): { top: boolean; stall: number; steps: number } {
  const a = (deg * Math.PI) / 180, ux = Math.cos(a), uz = Math.sin(a);
  const b = body(-foot - 1), t = tickFor(foot, speed), out = { jumped: false };
  const ticks = Math.round((2.2 + foot) / (speed * ux) / DT) + 60;
  let run = 0, stall = 0, top = false, climbed = false;
  const st0 = W.physics!.worldFor(W).characterStats?.steps ?? 0;
  for (let s = 0; s < ticks; s++) {
    const x0 = b.x, z0 = b.z, it = { mx: ux, mz: uz, jump: false };
    if (selectIntegrator(false, b.grounded) === LOCO.supported) stepSupported(W, b, it, t, R, DT, out);
    else stepBallistic(W, b, it, t, R, DT, out);
    // a stall: supported, wishing, not moving, before it is on top (pressing a face it refuses is no stall)
    if (!climbed && b.grounded && Math.hypot(b.x - x0, b.z - z0) < 1e-4) { run++; stall = Math.max(stall, run); } else run = 0;
    if (b.x > 0.02 && b.y > rise - 0.005) top = climbed = true;
  }
  return { top, stall, steps: (W.physics!.worldFor(W).characterStats?.steps ?? 0) - st0 };
}

test('capsules per size class (S1 §8): radius footprint − offset, the 1 mm head margin, Tiny a ball with none', () => {
  for (const c of rules.size.classes) {
    const k = capsuleOf(c.body, c.height, C.offset, C.headMargin);
    assert.ok(Math.abs(k.radius - (c.body - C.offset)) < 1e-12, `${c.id} radius`);
    const top = k.lift + k.half + k.radius + C.offset; // the envelope's top above the feet
    if (c.id === 'tiny') {
      assert.equal(k.half, 0, 'Tiny is a ball');
      assert.ok(Math.abs(top - c.height) < 1e-12, 'Tiny fills its 0.6 m: no head margin (S1 review finding 5)');
    } else {
      assert.ok(k.half > 0, `${c.id} has a cylinder part`);
      assert.ok(Math.abs(top - (c.height - C.headMargin)) < 1e-12, `${c.id}: the head stops 1 mm under its height`);
    }
  }
  // S1 §8's half-heights
  const half = Object.fromEntries(rules.size.classes.map((c) => [c.id, +capsuleOf(c.body, c.height, C.offset, C.headMargin).half.toFixed(4)]));
  assert.deepEqual(half, { tiny: 0, small: 0.0495, medium: 0.1395, large: 0.1895, xl: 0.3195 });
});

test('step matrix: every class climbs 0.3, 0.5, 0.55 and 0.6 m at 0.5–9 m/s, head-on and at 45° (S1 O4)', () => {
  const lines: string[] = [];
  let worst = 0, misses = 0;
  for (const rise of CLIMB) {
    const W = stepWorld(rise);
    for (const c of rules.size.classes) {
      const row = ANGLES.map((deg) => SPEEDS.map((sp) => {
        const r = approach(W, c.body, sp, deg, rise);
        worst = Math.max(worst, r.stall);
        if (!r.top) misses++;
        return r.top ? '#' : '.';
      }).join('')).join(' | ');
      lines.push(`${rise.toFixed(2)} ${c.id.padEnd(6)} ${row}`);
    }
    W.physics!.dispose();
  }
  console.log(`climbs (speeds ${SPEEDS.join('/')} m/s, head-on | 45°; # on top):\n${lines.join('\n')}\nlongest crease stall before the top: ${worst} ticks`);
  assert.equal(misses, 0, `${misses} approaches did not get on top`);
  assert.ok(worst <= 3, `a climb stalled ${worst} ticks at the face (R13)`);
});

test('step matrix: every class refuses 0.62, 0.65 and 0.8 m at every speed and angle (no over-climb, S1 F34)', () => {
  const lines: string[] = [];
  let climbed = 0;
  for (const rise of REFUSE) {
    const W = stepWorld(rise);
    for (const c of rules.size.classes) {
      const row = ANGLES.map((deg) => SPEEDS.map((sp) => { const r = approach(W, c.body, sp, deg, rise); if (r.top) climbed++; return r.top ? '#' : '.'; }).join('')).join(' | ');
      lines.push(`${rise.toFixed(2)} ${c.id.padEnd(6)} ${row}`);
    }
    W.physics!.dispose();
  }
  console.log(`refusals (# on top):\n${lines.join('\n')}`);
  assert.equal(climbed, 0, `${climbed} approaches climbed a rise above the step`);
});

// F66 (owner, 2026-11-25: option 1): the controller walks down the drops the tile model walked down and falls on every
// drop it treated as a fall, for every size class: the support under the axis may drop less than the snap (the tile
// STICK, 0.35 m) plus the tick's gravity (g·dt²), so 0.3583 m is walked down and 0.359 m is a fall. Each class walks off
// the raised half at six speeds from two starts. A fall keeps coyote time (a press on its third airborne tick jumps).
// (X1b-3: the tick-for-tick agreement with the tile resolver went with it, D8)

/** walk a class body west off the raised half's edge (x = 0) at `speed` from x0: its grounded state per tick ('G' or
 *  '.') and feet from the tick its axis crosses the edge, that tick, and whether a Jump press on its third airborne tick
 *  jumped */
function walkOff(W: MeshWorld, foot: number, speed: number, drop: number, x0: number): { seq: string; ys: number[]; cross: number; coyote: boolean } {
  const b = body(x0, drop), t = tickFor(foot, speed), out = { jumped: false }, ys: number[] = [];
  let seq = '', airborne = 0, coyote = false, cross = -1;
  for (let s = 0; s < Math.round((2.5 + foot) / speed / DT) + 40; s++) {
    const press = airborne === 3 && !coyote, it = { mx: -1, mz: 0, jump: false, jumpPressed: press };
    if (b.grounded) stepSupported(W, b, it, t, R, DT, out); else stepBallistic(W, b, it, t, R, DT, out);
    if (press) coyote = out.jumped;
    if (!b.grounded) airborne++;
    if (cross < 0 && b.x < 0) cross = s;
    seq += b.grounded ? 'G' : '.';
    ys.push(b.y);
  }
  return { seq: seq.slice(cross), ys: ys.slice(cross), cross, coyote };
}

test('down (F66): every class walks down the drops under the snap and falls off the rest, with coyote time', () => {
  const limit = rules.physics.controller.snap + R.gravity * DT * DT;
  const table: string[] = [];
  let cases = 0;
  for (const drop of [0.3, limit - 1e-4, limit + 7e-4, 0.4, 0.5, 0.6, 0.8]) {
    const on = stepWorld(drop), row: string[] = [];
    for (const c of rules.size.classes) for (const sp of SPEEDS) for (const start of [0, 0.37]) {
      const x0 = 1 + c.body + start, b = walkOff(on, c.body, sp, drop, x0);
      const n = [...b.seq].filter((g) => g === '.').length, what = `${c.id} at ${sp} m/s from ${x0.toFixed(2)} off ${drop.toFixed(4)} m`;
      cases++;
      assert.ok(b.cross >= 0, `${what}: crosses the edge`);
      if (drop < limit) assert.equal(n, 0, `${what}: walked down`);
      else {
        assert.ok(n > 3, `${what}: a fall`);
        assert.ok(b.coyote, `${what}: a press on the third airborne tick is a ground jump (coyote time)`);
      }
      if (start === 0 && (sp === 0.5 || sp === 4 || sp === 9)) row.push(`${c.id[0]}${sp}:${n}`);
    }
    table.push(`${drop.toFixed(4)} m: ${row.join(' ')}`);
    on.physics.dispose();
  }
  console.log(`airborne ticks walking off a drop (class initial and m/s; 0 walked down; a fall includes its coyote jump):\n${table.join('\n')}\n${cases} walks`);
});

test('the range\'s stair flight (45°, 2 m): every class climbs it to the terrace, crease stalls counted (R13)', () => {
  const stalls: string[] = [];
  for (const [cls, species] of [['tiny', 'caterpie'], ['small', 'cyndaquil'], ['medium', 'charmeleon'], ['large', 'tauros'], ['xl', 'snorlax']]) {
    const ctx = createRun({ seed: 1, species });
    const P = ctx.player;
    P.x = P.px = -27; P.z = P.pz = 0; P.y = P.py = 0; P.vx = P.vz = P.vy = 0; P.grounded = true;
    let top = 0, run = 0, worst = 0;
    for (let s = 0; s < 240; s++) {
      const x0 = P.x, z0 = P.z;
      step(ctx, { ...NO_INPUT, mx: 0, mz: -1 });
      if (P.grounded && Math.hypot(P.x - x0, P.z - z0) < 1e-4 && P.y < 1.99) { run++; worst = Math.max(worst, run); } else run = 0;
      top = Math.max(top, P.y);
    }
    stalls.push(`${cls} ${worst}`);
    assert.ok(top > 1.99 && P.z < -7, `${cls}: reached ${top.toFixed(3)} m at z ${P.z.toFixed(2)}`);
    assert.ok(worst <= 3, `${cls}: stalled ${worst} ticks on the flight (R13)`);
    disposeRun(ctx);
  }
  console.log(`stair flight, longest stall in ticks per class: ${stalls.join(', ')}`);
});

test('headroom: an Extra Large body of exactly 2.4 m walks under a 2.4 m gap (S1 O5); a taller one does not, and a jump under a deck spends its speed at the slab', () => {
  // a deck over x from 0 to 4 m: top 3.0 m, so its 0.6 m slab leaves 2.4 m above the plain at 0
  const W = plainWith([{ x0: 0, z0: -H, x1: 4, z1: H, top: 3, bottom: 2.4 }]);
  const walk = (foot: number, tall: number) => {
    const b = body(-2), t = tickFor(foot, 3, tall), out = { jumped: false };
    for (let s = 0; s < 150; s++) { const it = { mx: 1, mz: 0, jump: false }; if (b.grounded) stepSupported(W, b, it, t, R, DT, out); else stepBallistic(W, b, it, t, R, DT, out); }
    return b;
  };
  assert.ok(walk(0.88, 2.4).x > 3, 'an Extra Large body of 2.4 m fits under');
  assert.ok(walk(0.88, 2.45).x < 0, 'a 2.45 m body does not');
  const b = body(1), t = tickFor(0.46, 0, 1.2), out = { jumped: false };
  let top = 0;
  for (let s = 0; s < 60; s++) { const it = { mx: 0, mz: 0, jump: s === 0 }; if (b.grounded) stepSupported(W, b, it, t, R, DT, out); else stepBallistic(W, b, it, t, R, DT, out); top = Math.max(top, b.y + 1.2); }
  // the capsule's envelope stops at the slab, and the body's head is its head margin above that (the tile model's HEAD_EPS)
  assert.ok(top <= 2.4 + C.headMargin + 1e-3 && top > 2.39, `a Medium head under the slab tops out at ${top.toFixed(4)} m`);
  assert.ok(b.grounded && Math.abs(b.y) <= C.offset, 'and lands again');
  W.physics!.dispose();
});

// Liquids keep today's behaviour on the controller (owner, 2026-11-25; docs/LOCOMOTION.md "Resolvers"): a liquid stops a
// body at its surface (F25), and contact, exposure and the shipped swim kind read the same body. A plain body walks into
// a deep pool, its surface 0.25 m below the plain (the tile maps' water). (X1b-1: the wade-in on Shrine Gorge seed 3
// that followed went with the tile maps; the swimmer and the exposed body in the 3D range's pond are
// tests/hazards.test.ts's. X1b-3: the tile resolver's half of this test went with it, D8)
test('liquids: a body walks into deep water and rests at its surface in contact', () => {
  const LEVEL = -0.25, bed = -2;
  const pool = boxWorld([
    { x0: -H, z0: -H, x1: 0, z1: H, top: 0 }, { x0: 8, z0: -H, x1: H, z1: H, top: 0 },
    { x0: 0, z0: -H, x1: 8, z1: -4, top: 0 }, { x0: 0, z0: 4, x1: 8, z1: H, top: 0 }, { x0: 0, z0: -4, x1: 8, z1: 4, top: bed },
  ], { liquids: [{ x0: 0, z0: -4, x1: 8, z1: 4, bed, level: LEVEL }] });
  const gs: string[] = [];
  for (const W of [pool]) {
    const b = body(-2), t = tickFor(0.46, 3), out = { jumped: false };
    let g = '';
    for (let s = 0; s < 120; s++) {
      const it = { mx: 1, mz: 0, jump: false };
      if (b.grounded) stepSupported(W, b, it, t, R, DT, out); else stepBallistic(W, b, it, t, R, DT, out);
      g += b.grounded ? 'G' : '.';
    }
    assert.ok(b.x > 2 && b.grounded, `in the pool at x ${b.x.toFixed(2)}, supported`);
    assert.ok(Math.abs(b.y - LEVEL) < 1e-6, `rests at the surface ${LEVEL}: ${b.y}`);
    assert.equal(mediumAt(W, b, rules.hazards.contact), MEDIUM.liquid, 'in contact: the medium is the liquid');
    gs.push(g);
    W.physics.dispose();
  }
  // the 0.25 m bank is walked down (the controller's round bottom rides its edge down)
  assert.ok(!gs[0].includes('.'), 'never airborne: the bank is walked down');
});

// The controller's capsules are in collision groups 0 (physics/controller.ts): membership 0, so no query's filter ever
// meets them. (They are also never in the broad phase: the physics world is stepped once, at build, before any capsule
// exists. This test steps its own world again so that only the groups keep them out.) With an Extra Large capsule
// standing at the origin, an unfiltered Rapier query finds it there, and every
// query the sim makes on physics passes through it: the shot and aim ray and the beam and orb sweeps (World.raycast, r
// = h = 0 and swept), sight (World.segmentClear, World.sight), solidAt, overlaps, the support below and the liquid at a
// point, in every query mode (shots and sight, foliage open, wall tops)
test('collision groups: aim, sight, shot and beam queries pass through the controller\'s capsules', () => {
  const W = stepWorld(0), b = body(0), t = tickFor(0.88, 0, 2.4), out = { jumped: false };
  stepSupported(W, b, { mx: 0, mz: 0, jump: false }, t, R, DT, out); // the capsule is placed at the body
  const P = W.physics!.worldFor(W), raw = (P as unknown as { world(): { step(): void; intersectionsWithPoint(p: object, cb: () => boolean): void } }).world();
  raw.step(); // the capsule into the broad phase
  let there = 0;
  raw.intersectionsWithPoint({ x: 0, y: 1.2, z: 0 }, () => { there++; return true; });
  assert.ok(there >= 1, 'an unfiltered query meets the capsule at the body');
  const hit = new RayHit();
  for (const flags of [0, QF.foliage, QF.tops, QF.foliage | QF.tops]) {
    assert.equal(W.raycast(-5, 1.2, 0, 1, 0, 0, 10, SK_WORLD, hit, 0, 0, flags), false, `the shot and aim ray (flags ${flags})`);
    assert.equal(W.raycast(-5, 1.2, 0, 1, 0, 0, 10, SK_WORLD, hit, 0.3, 0.4, flags), false, `a beam or orb sweep (flags ${flags})`);
    assert.equal(W.raycast(0, 5, 0, 0, -1, 0, 10, SK_WORLD, hit, 0, 0, flags) && hit.y, 0, `a ray down through it meets the floor (flags ${flags})`);
    assert.equal(W.segmentClear(-5, 1.2, 0, 5, 1.2, 0, SK_WORLD, flags), true, `sight across it (flags ${flags})`);
    assert.equal(W.solidAt(0, 1.2, 0, SK_WORLD, flags), 0, `solidAt inside it (flags ${flags})`);
    for (const stops of [STOPS.shots, STOPS.sight]) assert.equal(P.overlapCylinder(0, 0.5, 2, 0, 0.3, SK_WORLD, flags, stops), 0, `an overlap inside it (flags ${flags}, stops ${stops})`);
  }
  assert.equal(W.sight(-5, 1.2, 0, 5, 1.2, 0), true, 'enemy line of sight across it');
  // the floor, not the capsule's bottom (its f32 ray reads the floor at 0 to within 1e-7 m: ROADMAP F70)
  assert.ok(Math.abs(P.supportBelow(0, 1.2, 0)) < 1e-6, 'the support below a point inside it is the floor');
  assert.equal(P.liquidAt(0, 1.2, 0), 0, 'no liquid inside it');
  W.physics!.dispose();
});

// The roll (ROADMAP F69, owner 2026-11-25): a rise is climbed at the body's own speed. Every controller move of every
// approach of the step matrices (the climbs and the refusals, every class, 0.5–9 m/s, head-on and at 45°) is checked: no
// tick moves the body further than the tick's own travel, along the wish or at all (the rounding of a position's
// difference aside: 1e-12 m). On a climb, from the first tick the roll lifts the body to the tick its feet stand on the
// top, every tick is grounded (a Jump press there is a ground jump), the feet never sink (no fall back) and the body
// goes its whole travel along the wish (never perched on the edge)

/** every controller move while `fn` runs: the desired planar translation, the planar move made, and whether it rolled */
function recordMoves<T>(fn: () => T): { moves: { dx: number; dz: number; mx: number; mz: number; up: boolean }[]; out: T } {
  const proto = CharacterKit.prototype as unknown as { move(io: CharacterMove): void }, move = proto.move;
  const moves: { dx: number; dz: number; mx: number; mz: number; up: boolean }[] = [];
  proto.move = function (this: CharacterKit, io: CharacterMove) {
    const x = io.x, z = io.z;
    move.call(this, io);
    moves.push({ dx: io.dx, dz: io.dz, mx: io.x - x, mz: io.z - z, up: io.stepped });
  };
  try { return { moves, out: fn() }; } finally { proto.move = move; }
}

test('the roll (F69): no tick moves a body further than its own travel; a roll is grounded every tick, never perched, never falling back', () => {
  const SLACK = 1e-12;
  let moves = 0, rolls = 0, climbs = 0;
  for (const rise of [...CLIMB, ...REFUSE]) {
    const W = stepWorld(rise), top = Math.fround(rise);
    for (const c of rules.size.classes) for (const sp of SPEEDS) for (const deg of ANGLES) {
      const a = (deg * Math.PI) / 180, ux = Math.cos(a), uz = Math.sin(a), what = `${c.id} at ${sp} m/s, ${deg}° onto ${rise} m`;
      const b = body(-c.body - 1), t = tickFor(c.body, sp), out = { jumped: false };
      const ticks = Math.round((2.2 + c.body) / (sp * ux) / DT) + 60;
      const rec = recordMoves(() => {
        const per: { g: boolean; y: number }[] = [];
        for (let s = 0; s < ticks; s++) {
          if (selectIntegrator(false, b.grounded) === LOCO.supported) stepSupported(W, b, { mx: ux, mz: uz, jump: false }, t, R, DT, out);
          else stepBallistic(W, b, { mx: ux, mz: uz, jump: false }, t, R, DT, out);
          per.push({ g: b.grounded, y: b.y });
        }
        return per;
      });
      for (const m of rec.moves) {
        const want = Math.hypot(m.dx, m.dz), along = want > 0 ? (m.mx * m.dx + m.mz * m.dz) / want : 0;
        moves++;
        assert.ok(along <= want + SLACK && Math.hypot(m.mx, m.mz) <= want + SLACK, `${what}: a tick moved ${Math.hypot(m.mx, m.mz)} m (${along} along the wish) for a travel of ${want} m`);
      }
      if (rise > R.stepHeight) continue;
      // the roll's window: the first rolling move to the first tick standing on the top
      const first = rec.moves.findIndex((m) => m.up), last = rec.out.findIndex((p) => p.y === top);
      assert.ok(first >= 0 && last >= first, `${what}: rolled (first roll ${first}, on the top ${last})`);
      climbs++;
      for (let s = first; s <= last; s++) {
        const p = rec.out[s], m = rec.moves[s], want = Math.hypot(m.dx, m.dz);
        if (m.up) rolls++;
        assert.ok(p.g, `${what}: tick ${s - first} of the roll is grounded`);
        if (s > first) assert.ok(p.y >= rec.out[s - 1].y, `${what}: tick ${s - first} of the roll sinks ${rec.out[s - 1].y - p.y} m (a fall back)`);
        assert.ok((m.mx * m.dx + m.mz * m.dz) / want >= want - SLACK, `${what}: tick ${s - first} of the roll goes ${(m.mx * m.dx + m.mz * m.dz) / want} m of its ${want} m (perched)`);
      }
    }
    W.physics!.dispose();
  }
  console.log(`${moves} controller moves within their own travel; ${climbs} climbs rolled, ${rolls} rolling ticks, every one grounded at its whole travel`);
});

// The roll's measure (ROADMAP F69): a flight of four steps (0.3 or 0.5 m, 1 m treads) is crossed in exactly the ticks of
// the same distance on flat ground, by every class at 0.5 to 9 m/s (S1's carry crossed it 20–57 % faster on the
// controller). (X1b-3: the tile resolver's half went with it, D8)
test('the roll (F69): a flight of steps takes the time of flat ground, every class', () => {
  const flight = (rise: number) => rise === 0 ? stepWorld(0) : boxWorld([
    { x0: -H, z0: -H, x1: 0, z1: H, top: 0 }, { x0: 0, z0: -H, x1: 1, z1: H, top: rise }, { x0: 1, z0: -H, x1: 2, z1: H, top: 2 * rise },
    { x0: 2, z0: -H, x1: 3, z1: H, top: 3 * rise }, { x0: 3, z0: -H, x1: H, z1: H, top: 4 * rise },
  ]);
  const lines: string[] = [];
  for (const rise of [0.3, 0.5]) {
    const flat = flight(0), st = flight(rise), row: string[] = [];
    for (const c of rules.size.classes) for (const sp of [0.5, 2, 6, 9]) {
      const cross = (W: MeshWorld) => {
        const b = body(-1 - c.body), t = tickFor(c.body, sp), out = { jumped: false };
        b.vx = sp;
        let n = 0;
        while (b.x < 4.5 && n < 6000) { if (b.grounded) stepSupported(W, b, { mx: 1, mz: 0, jump: false }, t, R, DT, out); else stepBallistic(W, b, { mx: 1, mz: 0, jump: false }, t, R, DT, out); n++; }
        return { n, y: b.y };
      };
      const f = cross(flat), s = cross(st);
      assert.ok(s.y === Math.fround(4 * rise), `${c.id} at ${sp} m/s: on the top of the ${rise} m flight (${s.y})`);
      assert.equal(s.n, f.n, `${c.id} at ${sp} m/s: the ${rise} m flight in ${s.n} ticks, flat ground in ${f.n}`);
      if (sp === 0.5 || sp === 9) row.push(`${c.id[0]}${sp}:${s.n}`);
    }
    lines.push(`${rise} m: ${row.join(' ')}`);
    flat.physics.dispose(); st.physics.dispose();
  }
  console.log(`ticks to cross a four-step flight, the same as flat ground (class initial and m/s):\n${lines.join('\n')}`);
});

// Exact unless cut (ROADMAP F70): a move the controller met nothing on returns the desired translation itself in 64-bit,
// not Rapier's f32 sum; a flat-floor jump lands at y === 0 (the floor's height is the world model's box top, not the f32
// ray's). (X1b-3: the jump's comparison with the tile arc, tick and distance went with the tile resolver, D8)
test('exact unless cut (F70): a free move is the desired 64-bit translation; a flat-floor jump lands at y === 0', () => {
  const W = stepWorld(0), P = W.physics!.worldFor(W), ctl = rules.physics.controller;
  const move = (x: number, y: number, z: number, dx: number, dy: number, dz: number, supported: boolean) => {
    const io: CharacterMove = { x, y, z, dx, dy, dz, r: 0.46, h: 1.2, stepUp: R.stepHeight, supported, onGround: false, ceiling: false, stepped: false };
    P.moveCharacter(io, ctl);
    return io;
  };
  for (const [dx, dz] of [[0.1, 0], [1 / 3, 1 / 7], [-0.0123456789, 0.0987654321], [1e-7, -3e-9]]) {
    const w = move(-3.3, 0, 1.1, dx, -R.gravity * DT * DT, dz, true);
    assert.ok(w.x === -3.3 + dx && w.z === 1.1 + dz && w.y === 0 && w.onGround, `a walk on the floor by (${dx}, ${dz}): (${w.x}, ${w.y}, ${w.z})`);
    const f = move(-3.3, 2.5, 1.1, dx, -0.1, dz, false);
    assert.ok(f.x === -3.3 + dx && f.y === 2.5 - 0.1 && f.z === 1.1 + dz && !f.onGround, `a fall in open air by (${dx}, -0.1, ${dz}): (${f.x}, ${f.y}, ${f.z})`);
    const j = move(-3.3, 0, 1.1, dx, R.jumpVelocity * DT, dz, false);
    assert.ok(j.x === -3.3 + dx && j.y === R.jumpVelocity * DT && j.z === 1.1 + dz && !j.ceiling, `a take-off by (${dx}, ${R.jumpVelocity * DT}, ${dz}): (${j.x}, ${j.y}, ${j.z})`);
  }
  W.physics.dispose();
  for (const sp of [0, 1, 4, 9]) {
    const arcs = [rules].map(() => {
      const Wd = stepWorld(0), b = body(-4), t = tickFor(0.46, sp), out = { jumped: false }, ys: number[] = [];
      let land = -1;
      for (let s = 0; s < 90 && land < 0; s++) {
        const it = { mx: sp > 0 ? 1 : 0, mz: 0, jump: s === 0, jumpPressed: s === 0 };
        if (b.grounded) stepSupported(Wd, b, it, t, R, DT, out); else stepBallistic(Wd, b, it, t, R, DT, out);
        ys.push(b.y);
        if (s > 0 && b.grounded) land = s;
      }
      Wd.physics.dispose();
      return { ys, land, y: b.y, x: b.x };
    });
    assert.ok(arcs[0].land > 0, `at ${sp} m/s: lands on tick ${arcs[0].land}`);
    assert.ok(arcs[0].y === 0, `at ${sp} m/s: lands at y ${arcs[0].y}`);
  }
});
