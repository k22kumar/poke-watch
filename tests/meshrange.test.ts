// The mesh range (task G1a; docs/tasks/G1a.md, the owner's first checkpoint of 2026-11-28): with rules.world.source
// 'mesh' on the 3D stack a run plays the generated range through the normal match entry point (createRun), with no tile
// map. A player spawns at the spawn marker, walks, jumps (onto the 1.45 m jump block), hits a dummy, holds and throws a
// loose object, and a swimmer swims in the pond on the tile model's liquid rule (D15). Not a replay scenario: the range's
// replay baseline is X1a's (Q22.7), and every recorded scenario stays as recorded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { RANGE_TARGETS } from '../src/rules/targets';
import { NO_INPUT, BTN, type InputFrame, type SimContext } from '../src/sim/types';
import { worldOf } from '../src/sim/worldquery';
import { MeshWorld } from '../src/sim/meshworld';

const MESH = { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'range' } };
const meshRun = (species: string, targets = true) => createRun({ mode: RANGE, seed: 1, species, targets: targets ? RANGE_TARGETS : undefined, ruleOverrides: MESH as never });

/** step n ticks of input f, counting events by kind */
function drive(ctx: SimContext, n: number, f: (t: number) => Partial<InputFrame>, ev: Record<string, number> = {}) {
  for (let t = 0; t < n; t++) { step(ctx, { ...NO_INPUT, ...f(t) }); for (const e of ctx.events) ev[e.t] = (ev[e.t] ?? 0) + 1; }
  return ev;
}
/** walk straight at (x, z) */
const toward = (ctx: SimContext, x: number, z: number): Partial<InputFrame> => {
  const P = ctx.player, dx = x - P.x, dz = z - P.z, L = Math.sqrt(dx * dx + dz * dz);
  return L < 0.3 ? {} : { mx: dx / L, mz: dz / L };
};
const jumpAt = (t: number, at: number): Partial<InputFrame> => (t === at ? { jump: true, jumpPressed: true } : t > at && t < at + 12 ? { jump: true, jumpPressed: false } : { jumpPressed: false });

test('mesh range: the mesh world needs the 3D stack', () => {
  // X1b-1: the 3D stack is the default; the flags stay until X1b-3, so a mesh world with them off still refuses
  assert.throws(() => createRun({ mode: RANGE, seed: 1, species: 'tauros', ruleOverrides: { physics: { engine: 'tiles' }, nav: { engine: 'flow' }, world: { source: 'mesh', map: 'range-slice' } } as never }), /3D stack/);
  assert.throws(() => createRun({ mode: RANGE, seed: 1, species: 'tauros', ruleOverrides: { ...MESH, world: { source: 'mesh', map: 'nowhere' } } as never }), /no authored map/);
});

test('mesh range: spawn, walk, jump, hit a dummy, hold and throw a loose object', () => {
  const ctx = meshRun('tauros');
  try {
    const P = ctx.player, W = worldOf(ctx);
    assert.ok(ctx.world instanceof MeshWorld, 'the run plays the mesh world');
    // the spawn marker, standing on the field
    assert.deepEqual([P.x, P.y, P.z], [0, 0, 10]);
    drive(ctx, 30, () => ({}));
    assert.ok(P.grounded && P.y === 0, `standing on the field: y ${P.y}`);
    // walk north for a second
    drive(ctx, 60, () => ({ mz: -1 }));
    assert.ok(10 - P.z > 4 && P.y === 0, `walked north: z ${P.z}, y ${P.y}`);
    // a jump from the field and back down onto it
    let apex = 0;
    for (let t = 0; t < 60; t++) { step(ctx, { ...NO_INPUT, ...jumpAt(t, 0) }); apex = Math.max(apex, P.y); }
    assert.ok(apex > 1.6 && P.grounded && P.y === 0, `jump apex ${apex}, landed at ${P.y}`);
    // the first dummy (Geodude) stands on the field; shots at it hit
    const E = ctx.enemies, g = ctx.targets!.slot[0];
    assert.ok(g >= 0 && E.y[g] === 0, 'the dummy stands on the field');
    const ev = drive(ctx, 240, (t) => ({ btn: BTN.basic, press: t % 30 === 0 ? BTN.basic : 0, aimX: E.x[g], aimZ: E.z[g] }));
    assert.ok((ev.hit ?? 0) >= 1, `hits: ${JSON.stringify(ev)}`);
    // the throwables are the model's body markers; Wrap (a Power 1 hold) picks one up and throws it at the dummy
    const B = ctx.bodies;
    let b = -1, bd = Infinity;
    for (let i = 0; i < B.hi; i++) if (B.alive[i]) { const d = (B.x[i] - P.x) ** 2 + (B.z[i] - P.z) ** 2; if (d < bd) { bd = d; b = i; } }
    assert.ok(b >= 0, 'a throwable');
    // PC-P: with Pokémon solid on the 3D stack the Tackles shove the dummy and Tauros stops at it, so Tauros is no longer
    // beside a throwable: walk to the nearest one first (within 1.2 m, the replay tracks' hold reach)
    drive(ctx, 600, () => ((B.x[b] - P.x) ** 2 + (B.z[b] - P.z) ** 2 > 1.2 * 1.2 ? toward(ctx, B.x[b], B.z[b]) : {}));
    const slot = P.moves.findIndex((m) => m.key === 'wrap'), bit = slot === 1 ? BTN.a : BTN.b;
    let holds = 0, throws = 0, was = 0;
    for (let t = 0; t < 400; t++) {
      const k = t % 200;
      step(ctx, { ...NO_INPUT, ...(k < 90 ? { btn: bit, ...(k === 0 ? { press: bit } : {}), aimX: k < 30 ? B.x[b] : E.x[g], aimZ: k < 30 ? B.z[b] : E.z[g] } : { aimX: E.x[g], aimZ: E.z[g] }) });
      const now = B.alive[b] ? B.holdT[b] : 0;
      if (was <= 0 && now > 0) holds++;
      if (was > 0 && now <= 0 && B.vx[b] ** 2 + B.vz[b] ** 2 > 1) throws++;
      was = now;
    }
    assert.ok(holds >= 1 && throws >= 1, `holds ${holds}, throws ${throws}`);
    assert.equal(W.tiles.propField, null, 'no prop overlay: breakables are inert until I4 (D15)');
  } finally { disposeRun(ctx); }
});

test('mesh range: small, medium and large bodies jump onto the 1.45 m jump block', () => {
  for (const species of ['pikachu', 'tauros', 'snorlax']) {
    const ctx = meshRun(species, false);
    try {
      const P = ctx.player;
      drive(ctx, 600, () => toward(ctx, 17, -12));
      drive(ctx, 120, (t) => ({ mx: 1, ...jumpAt(t, 20) }));
      // the block's top as the model holds it (centre + half extent in f64: the height the controller stands a body on)
      const M = (ctx.world as unknown as MeshWorld).model;
      const top = M.colliders.filter((c) => c.shape === 'box' && Math.abs(c.centre[1] + c.half[1] - 1.45) < 1e-9 && Math.abs(P.x - c.centre[0]) < c.half[0] && Math.abs(P.z - c.centre[2]) < c.half[2]).map((c) => (c.shape === 'box' ? c.centre[1] + c.half[1] : NaN));
      assert.equal(top.length, 1, `${species} is over the jump block`);
      assert.ok(P.grounded && P.y === top[0] && P.x > 20, `${species} stands on the block: (${P.x}, ${P.y}, ${P.z})`);
    } finally { disposeRun(ctx); }
  }
});

test('mesh range: a swimmer swims in the pond at its surface (the tile model\'s liquid rule, D15)', () => {
  const ctx = meshRun('totodile', false);
  try {
    const P = ctx.player, W = worldOf(ctx);
    let swim = 0;
    drive(ctx, 900, () => { if (W.liquidContact(P.x, P.y, P.z, ctx.rules.hazards.contact)) swim++; return toward(ctx, 26, 26); });
    assert.ok(Math.hypot(P.x - 26, P.z - 26) < 1, `reached the pond's middle: (${P.x}, ${P.z})`);
    assert.equal(W.liquidContact(P.x, P.y, P.z, ctx.rules.hazards.contact), 1, 'in the water');
    assert.ok(Math.abs(P.y + 0.25) < 1e-6, `at the surface (−0.25 m): ${P.y}`);
    assert.ok(swim > 120, `ticks in the water: ${swim}`);
  } finally { disposeRun(ctx); }
});

test('mesh range: the 1.45 m rocks hide the narrow group, show a Large body\'s top, can be jumped onto, and keep the firing lanes open (owner, G1a answer 3)', () => {
  const ctx = meshRun('tauros', false);
  try {
    const W = worldOf(ctx), M = (ctx.world as unknown as MeshWorld).model, S = ctx.rules.size;
    const rocks = M.colliders.filter((c) => c.shape === 'box' && c.role === 'rock' && Math.abs(c.centre[1] + c.half[1] - 1.45) < 1e-9);
    assert.equal(rocks.length, 4, 'four cover rocks');
    // a body 0.3 m behind each rock, seen along a level line at its own top from 8 m in front: the narrow group's tallest
    // tops are hidden, a Large body's shortest top shows over it (Q15b: 1.45 m hides the narrow group)
    const tallest = (i: number) => S.classes[i].height * (1 + S.tilt), shortest = (i: number) => S.classes[i].height * (1 - S.tilt);
    for (const r of rocks) {
      if (r.shape !== 'box') continue;
      const [cx, , cz] = r.centre, bx = cx, bz = cz - r.half[2] - 0.3, ex = cx, ez = cz + r.half[2] + 8;
      for (const i of [0, 1, 2]) { const y = tallest(i) - 0.02; assert.ok(!W.segmentClear(ex, y, ez, bx, y, bz), `${S.classes[i].id}'s top is hidden behind the rock at ${cx}, ${cz}`); }
      const y = shortest(3) - 0.02;
      assert.ok(W.segmentClear(ex, y, ez, bx, y, bz), `a Large body's top shows over the rock at ${cx}, ${cz}`);
    }
    // the firing lanes: from the spawn's eye height (1.0 m) to each target place's centre (0.5 m) nothing stands
    const [sx, sz] = W.spawn;
    for (const m of M.markers.filter((q) => q.kind === 'anchor' && q.name?.startsWith('target-'))) assert.ok(W.segmentClear(sx, 1.0, sz, m.position[0], 0.5, m.position[2]), `the lane to ${m.name}`);
    // a jump from beside a rock lands on its top
    const r0 = rocks[0], P = ctx.player;
    if (r0.shape !== 'box') return;
    // walk up against its west face, jump, and stop pushing once over its top (Tauros carries 4 m in a jump)
    drive(ctx, 600, () => toward(ctx, r0.centre[0] - r0.half[0] - 1.2, r0.centre[2]));
    drive(ctx, 120, (t) => ({ ...(P.x < r0.centre[0] - 0.3 ? { mx: 1 } : {}), ...jumpAt(t, 20) }));
    assert.ok(P.grounded && P.y === r0.centre[1] + r0.half[1], `on the rock: (${P.x}, ${P.y}, ${P.z})`);
  } finally { disposeRun(ctx); }
});
