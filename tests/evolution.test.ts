// Evolution as a Breakthrough (src/sim/evolution.ts; docs/hero-shooter-pivot.md Q23, Q30, Q39): a per-player state,
// rooted and invulnerable with its status cleared, then the next form at full health, while the world keeps running.
// Plus the size change it brings: a body that grew in a corridor or under a deck gets out, never further in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, step } from '../src/sim/run';
import { BTN, NO_INPUT, type InputFrame, type SimContext } from '../src/sim/types';
import { canBreakthrough, startEvolution } from '../src/sim/evolution';
import { damagePlayer } from '../src/sim/combat';
import { spawnEnemy } from '../src/sim/enemies';
import { partnerFootprint, partnerHeight } from '../src/rules/sizing';
import { RANGE } from '../src/mods';
import type { MeshWorld } from '../src/sim/meshworld';
import { worldOf } from '../src/sim/worldquery';

const steps = (ctx: SimContext, n: number, inp: Partial<InputFrame> = {}) => { const evs: string[] = []; for (let i = 0; i < n; i++) for (const e of step(ctx, { ...NO_INPUT, ...inp })) evs.push(e.t); return evs; };

test('a Breakthrough roots, protects and clears status for breakSeconds, then swaps to the next form at full health', () => {
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'charmander' });
  const P = ctx.player, T = ctx.rules.evolution.breakSeconds;
  steps(ctx, 10);
  const e = spawnEnemy(ctx, 'rattata', P.x + 6, P.z);
  P.hp = P.maxHp * 0.4; P.paraT = 3;
  assert.ok(canBreakthrough(ctx));
  assert.ok(startEvolution(ctx));
  assert.ok(!canBreakthrough(ctx), 'not twice at once');
  assert.equal(P.paraT, 0, 'status cleared');
  const x0 = P.x, z0 = P.z, ex0 = ctx.enemies.x[e], tick0 = ctx.tick;
  const evs = steps(ctx, Math.round((T * 0.5) / ctx.dt), { mx: 1 });
  assert.ok(Math.hypot(P.x - x0, P.z - z0) < 0.05, 'rooted: walking does not move it');
  assert.equal(damagePlayer(ctx, 50, P.x + 1, P.z), 'none', 'invulnerable');
  assert.equal(P.species.id, 'charmander', 'still the old form mid-way');
  assert.ok(ctx.tick > tick0 && ctx.state === 'play' && ctx.enemies.x[e] !== ex0, 'the world keeps running (an enemy moved)');
  assert.ok(!evs.includes('evolveEnd'));
  const rest = steps(ctx, Math.round((T * 0.5) / ctx.dt) + 2);
  assert.ok(rest.includes('evolveEnd'));
  assert.equal(P.species.id, 'charmeleon');
  assert.equal(P.hp, P.maxHp, 'full health');
  assert.equal(P.breakT, 0);
  // X1b-1: away from the rattata, which walked up to the body meanwhile (a solid body on the 3D stack, PC-P)
  steps(ctx, 30, { mx: -1 });
  assert.ok(Math.hypot(P.x - x0, P.z - z0) > 0.5, 'free to move again');
});

test('the range Mode: holding Touch for holdTime is a free Breakthrough; a tap is not, and other modes have no trigger', () => {
  const hold = (ctx: SimContext, seconds: number) => steps(ctx, Math.round(seconds / ctx.dt), { btn: BTN.touch });
  const a = createRun({ mode: RANGE, seed: 1, species: 'caterpie' });
  hold(a, a.rules.evolution.holdTime * 0.5); steps(a, 2);
  assert.equal(a.player.breakT, 0, 'a tap shorter than holdTime does nothing');
  hold(a, a.rules.evolution.holdTime + 2 * a.dt);
  assert.ok(a.player.breakT > 0, 'held long enough: a Breakthrough');
  steps(a, Math.round(a.rules.evolution.breakSeconds / a.dt) + 2);
  assert.equal(a.player.species.id, 'metapod');
  const b = createRun({ seed: 1, species: 'caterpie' });
  hold(b, 1);
  assert.equal(b.player.breakT, 0, 'outside the range Mode Touch does not evolve (Candy prices come with growth)');
  // a non-evolver: a no-op until the burst dial is played
  const c = createRun({ mode: RANGE, seed: 1, species: 'tauros' });
  hold(c, 1);
  assert.equal(c.player.breakT, 0);
});

/** a station of the 3D range (src/rules/maps/range.ts): its point (x, z) */
function station(ctx: SimContext, name: string): [number, number] {
  const m = (ctx.world as unknown as MeshWorld).model.markers.find((q) => q.kind === 'station' && q.name === name);
  if (!m) throw new Error(`no station ${name}`);
  return [m.position[0], m.position[2]];
}
/** put the partner on the floor at (x, z), still: the floor nearest `ref` (GROUND, the top surface, is a roof's top over
 *  a roofed room) */
function put(ctx: SimContext, x: number, z: number, ref = 0.1) {
  const P = ctx.player;
  P.x = P.px = x; P.z = P.pz = z; P.y = P.py = worldOf(ctx).surfaceAt(x, ref, z); P.vx = P.vz = P.vy = 0;
}

test('growing in a doorway: Croconaw becomes Feraligatr in the range\'s 2.00 m doorway and walks out along it', () => {
  // X1b-1: the opening of the 3D range's pen for every body (gap-any: 2.00 m, the pen's wall its length) in place of the
  // tile meadow's two-tile corridor (2 m wide): Feraligatr's footprint (1.76 m across) still fits it, tightly
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'croconaw' });
  const P = ctx.player, W = worldOf(ctx), [sx] = station(ctx, 'gap-any');
  put(ctx, sx, -54.5); // in the opening of the pen's south wall (src/rules/maps/range.ts pen-any-door)
  steps(ctx, 5);
  const r0 = partnerFootprint(P.species, ctx.rules);
  assert.ok(startEvolution(ctx));
  steps(ctx, Math.round(ctx.rules.evolution.breakSeconds / ctx.dt) + 2);
  assert.equal(P.species.id, 'feraligatr');
  const r1 = partnerFootprint(P.species, ctx.rules), tall = partnerHeight(P.species, ctx.rules);
  assert.ok(r1 > r0, `the footprint grew (${r0} → ${r1} m)`);
  // walk out along it to the field: the body must end clear of the jambs and get further along, never wedge deeper
  const z0 = P.z;
  for (let t = 0; t < 240; t++) step(ctx, { ...NO_INPUT, mz: 1 });
  assert.ok(P.z > z0 + 4, `walked out along the doorway (${(P.z - z0).toFixed(2)} m)`);
  assert.ok(W.fitsAt(P.x, P.y, P.z, r1 - 2e-3, 0.6 + 1e-3, tall), 'clear of the jambs');
});

test('growing under a ceiling: a Breakthrough in the range\'s 3.70 m room leaves the head below the ceiling and the body on the ground', () => {
  // X1b-1: the 3D range's high room (a 3.70 m ceiling that admits every body) in place of a ground tile under Mt. Moon's
  // deck with room for an Extra Large body
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'croconaw' });
  for (let e = 0; e < ctx.enemies.hi; e++) if (ctx.enemies.alive[e]) ctx.enemies.kill(e);
  const P = ctx.player, W = worldOf(ctx), [x, z] = station(ctx, 'high-ceiling');
  put(ctx, x, z);
  const ground = P.y, ceiling = W.headroomOver(x, ground, z, 0.9);
  assert.ok(ceiling - ground > 2.4 && ceiling < ground + 4, `a ceiling with room for an Extra Large body (${(ceiling - ground).toFixed(2)} m)`);
  steps(ctx, 3);
  assert.ok(startEvolution(ctx));
  steps(ctx, Math.round(ctx.rules.evolution.breakSeconds / ctx.dt) + 30);
  assert.equal(P.species.id, 'feraligatr');
  const tall = partnerHeight(P.species, ctx.rules);
  assert.ok(Math.abs(P.y - ground) < 0.05, `still on the ground under the ceiling (y ${P.y.toFixed(2)}, ground ${ground.toFixed(2)})`);
  assert.ok(P.y + tall <= ceiling + 1e-3, `head ${(P.y + tall).toFixed(2)} m below the ceiling at ${ceiling.toFixed(2)} m`);
});
