// Pokémon collision (task PC; owner D27, 2026-12-02; docs/tasks/PC.md): experiment probes. They prove the flagged path
// runs, is deterministic and is safe (a mover never ends inside another body); they pin no feel value (the numbers are
// rules.collision, src/rules/collision.ts). The flag is off by default, and off it nothing changes (the replay
// fixtures, tests/replays.test.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { BTN, NO_INPUT, type InputFrame, type SimContext } from '../src/sim/types';
import { spawnEnemy } from '../src/sim/enemies';
import { partnerRadius } from '../src/rules/sizing';
import { stateHash } from '../src/sim/checksum';
import { exceptionFor, shoveSpeed, COLLISION_DEFAULT, COLLISION_PRESETS } from '../src/rules/collision';
import { defaultRules } from '../src/rules/defaults';

const MESH = { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'range' } };
const meshRun = (species: string, collision: object | null) =>
  createRun({ mode: RANGE, seed: 1, species, ruleOverrides: { ...MESH, ...(collision ? { collision } : {}) } as never });

/** a standing Pokémon (no speed, no hit damage) at (x, z) */
function stand(ctx: SimContext, id: string, x: number, z: number): number {
  const i = spawnEnemy(ctx, id, x, z);
  assert.ok(i >= 0, `spawned ${id}`);
  ctx.enemies.speed[i] = 0; ctx.enemies.dmg[i] = 0;
  return i;
}
const gap = (ctx: SimContext, i: number) => {
  const P = ctx.player, E = ctx.enemies;
  return Math.hypot(E.x[i] - P.x, E.z[i] - P.z) - (E.radius[i] + partnerRadius(P.species, ctx.rules));
};
function settle(ctx: SimContext) { for (let t = 0; t < 30; t++) step(ctx, NO_INPUT); }

/** Tackle (slot 0 of Tauros' kit, a dash) at enemy i; returns the least gap seen and the tick the dash ended */
function tackle(ctx: SimContext, i: number, ticks = 60) {
  const E = ctx.enemies;
  let least = Infinity, ended = -1, wasDashing = false;
  for (let t = 0; t < ticks; t++) {
    const inp: InputFrame = { ...NO_INPUT, btn: t < 4 ? BTN.basic : 0, press: t === 0 ? BTN.basic : 0, aimX: E.x[i], aimZ: E.z[i] };
    step(ctx, inp);
    least = Math.min(least, gap(ctx, i));
    if (ctx.player.dashT > 0) wasDashing = true;
    else if (wasDashing && ended < 0) ended = t;
  }
  return { least, ended, wasDashing };
}

test('collision rules: off by default; the exceptions and the shove are table lookups', () => {
  assert.equal(defaultRules.collision.actors, false, 'the experiment is off by default (D20)');
  const C = COLLISION_DEFAULT;
  const facts = { teammates: true, overlapping: false, flyingVsGround: false, context: 'move' as const, blockedByTeam: 0, blockedByFoe: 0 };
  assert.equal(exceptionFor(C, facts), null, 'teammates are solid by default (the owner, 2026-12-03)');
  assert.equal(exceptionFor({ ...C, exceptions: { ...C.exceptions, teammates: { ...C.exceptions.teammates, on: true } } }, facts)?.then, 'pass', 'the teammates switch');
  assert.equal(exceptionFor(C, { ...facts, blockedByTeam: 10 })?.then, 'soft', 'a held-up queue goes soft');
  assert.equal(exceptionFor(C, { ...facts, teammates: false, blockedByTeam: 10 }), null, 'the queue exception is teammates only');
  assert.equal(exceptionFor(C, { ...facts, overlapping: true })?.then, 'soft', 'overlapping teammates part softly');
  assert.equal(exceptionFor(C, { ...facts, teammates: false, overlapping: true }), null, 'overlapping opponents are never pushed deeper');
  // variant A: mass decides; variant B: the attack's force against resistance
  assert.ok(shoveSpeed(COLLISION_PRESETS.mass.dash, 88, 3.5, 1, 10, 9) > 0, 'A: heavy shoves light');
  assert.equal(shoveSpeed(COLLISION_PRESETS.mass.dash, 88, 460, 1, 10, 9), 0, 'A: light does not shove heavy');
  assert.ok(shoveSpeed(COLLISION_PRESETS.shove.dash, 88, 460, 1, 10, 9) > 0, 'B: an attack always shoves');
  assert.ok(shoveSpeed(COLLISION_PRESETS.shove.dash, 88, 460, 4, 10, 9) < shoveSpeed(COLLISION_PRESETS.shove.dash, 88, 460, 1, 10, 9), 'B: resistance resists');
  assert.equal(shoveSpeed(COLLISION_PRESETS.mass.move, 88, 3.5, 1, 10, 9), 0, 'ordinary movement blocks');
});

test('collision: walking into a Pokémon stops at its body with the flag on, passes through it with the flag off', () => {
  for (const on of [false, true]) {
    const ctx = meshRun('tauros', on ? { actors: true } : null);
    try {
      settle(ctx);
      const P = ctx.player, i = stand(ctx, 'snorlax', P.x, P.z - 4);
      let least = Infinity;
      for (let t = 0; t < 120; t++) { step(ctx, { ...NO_INPUT, mz: -1 }); least = Math.min(least, gap(ctx, i)); }
      if (on) {
        assert.ok(least > -0.01, `never inside the other body: least gap ${least.toFixed(4)} m`);
        assert.ok(least < 0.05, `walked up to it: least gap ${least.toFixed(4)} m`);
        assert.ok(ctx.contactStats.blocks > 0, 'the movement response blocked');
      } else {
        assert.ok(least < -0.3, `flag off: passes into the other body (gap ${least.toFixed(2)} m)`);
        assert.equal(ctx.contactStats.contacts, 0, 'flag off: no contact');
      }
    } finally { disposeRun(ctx); }
  }
});

test('collision A "mass decides": Tackle shoves a lighter Pokémon and stops; against a heavier one it stops without a shove', () => {
  for (const [id, shoved] of [['rattata', true], ['snorlax', false]] as const) {
    const ctx = meshRun('tauros', { actors: true, preset: 'mass' });
    try {
      settle(ctx);
      const P = ctx.player, i = stand(ctx, id, P.x, P.z - 3);
      const x0 = ctx.enemies.x[i], z0 = ctx.enemies.z[i];
      const r = tackle(ctx, i);
      assert.ok(r.wasDashing, 'Tackle ran its dash');
      assert.ok(r.least > -0.01, `${id}: never inside the other body (least gap ${r.least.toFixed(4)} m)`);
      assert.ok(ctx.contactStats.stops > 0, `${id}: the dash stopped at the contact`);
      const moved = Math.hypot(ctx.enemies.x[i] - x0, ctx.enemies.z[i] - z0);
      if (shoved) { assert.ok(ctx.contactStats.shoves > 0 && moved > 0.3, `${id} was shoved ${moved.toFixed(2)} m`); }
      else assert.equal(ctx.contactStats.shoves, 0, `${id}: no shove (Tackle's hit knockback still applies, as with the flag off)`);
    } finally { disposeRun(ctx); }
  }
});

test('collision B "attacks shove": Tackle shoves even a heavier Pokémon', () => {
  const ctx = meshRun('tauros', { actors: true, preset: 'shove' });
  try {
    settle(ctx);
    const P = ctx.player, i = stand(ctx, 'snorlax', P.x, P.z - 3);
    const x0 = ctx.enemies.x[i], z0 = ctx.enemies.z[i];
    const r = tackle(ctx, i);
    assert.ok(r.least > -0.01, `never inside the other body (least gap ${r.least.toFixed(4)} m)`);
    const moved = Math.hypot(ctx.enemies.x[i] - x0, ctx.enemies.z[i] - z0);
    assert.ok(ctx.contactStats.shoves > 0 && moved > 0.1, `snorlax shoved ${moved.toFixed(2)} m`);
  } finally { disposeRun(ctx); }
});

test('collision: a dash into a packed line shoves the front one as far as it has room, and nothing ends inside another', () => {
  const ctx = meshRun('tauros', { actors: true, preset: 'shove' });
  try {
    settle(ctx);
    const P = ctx.player, E = ctx.enemies;
    // a line of four Rattata shoulder to shoulder in front, the front one first
    const line = [0, 1, 2, 3].map((k) => stand(ctx, 'rattata', P.x, P.z - 2.6 - k * 0.7));
    const r = tackle(ctx, line[0], 90);
    assert.ok(r.least > -0.01, `the dasher never inside the front one (least gap ${r.least.toFixed(4)} m)`);
    // the front one stops against the second (knock blocks: no chain push through the line)
    for (let a = 0; a < line.length; a++) for (let b = a + 1; b < line.length; b++) {
      const d = Math.hypot(E.x[line[a]] - E.x[line[b]], E.z[line[a]] - E.z[line[b]]) - E.radius[line[a]] - E.radius[line[b]];
      assert.ok(d > -0.02, `rattata ${a} and ${b} overlap by ${(-d).toFixed(3)} m`);
    }
  } finally { disposeRun(ctx); }
});

test('collision: deterministic (the same input, the same state hash)', () => {
  const hashes: number[] = [];
  for (let k = 0; k < 2; k++) {
    const ctx = meshRun('tauros', { actors: true, preset: 'mass' });
    try {
      settle(ctx);
      const P = ctx.player;
      for (const [dx, dz] of [[0, -3], [1.2, -3.4], [-1.1, -2.8]]) stand(ctx, 'rattata', P.x + dx, P.z + dz);
      tackle(ctx, 0, 40);
      for (let t = 0; t < 60; t++) step(ctx, { ...NO_INPUT, mz: -1, mx: Math.sin(t * 0.1) });
      hashes.push(stateHash(ctx));
      assert.ok(ctx.contactStats.contacts > 0, 'contacts happened');
    } finally { disposeRun(ctx); }
  }
  assert.equal(hashes[0], hashes[1]);
});

test('collision: a crowd chasing the player never ends inside it, and keeps reaching it', () => {
  const ctx = meshRun('tauros', { actors: true });
  try {
    settle(ctx);
    const P = ctx.player, E = ctx.enemies, ids: number[] = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const i = spawnEnemy(ctx, 'rattata', P.x + Math.cos(a) * 7, P.z + Math.sin(a) * 7);
      if (i >= 0) { E.dmg[i] = 0; ids.push(i); }
    }
    let least = Infinity;
    for (let t = 0; t < 600; t++) {
      step(ctx, NO_INPUT);
      if (t > 30) for (const i of ids) if (E.alive[i]) least = Math.min(least, gap(ctx, i));
    }
    assert.ok(least > -0.02, `no chaser inside the player (least gap ${least.toFixed(4)} m)`);
    assert.ok(least < 0.2, `the crowd reached the player (least gap ${least.toFixed(3)} m)`);
    assert.ok(ctx.contactStats.blocks > 0, 'the crowd was blocked at the player');
  } finally { disposeRun(ctx); }
});

test('collision: a file held up behind its own front goes soft and stays soft while pressed (the queue exception), never inside the player', () => {
  const ctx = meshRun('tauros', { actors: true });
  try {
    settle(ctx);
    const P = ctx.player, E = ctx.enemies, ids: number[] = [];
    // a file of eight Rattata north of the player, one behind another, all chasing it
    for (let k = 0; k < 8; k++) { const i = spawnEnemy(ctx, 'rattata', P.x, P.z - 2.5 - k * 0.75); if (i >= 0) { E.dmg[i] = 0; ids.push(i); } }
    const Q = ctx.rules.collision.exceptions.queue.blockedFor!;
    let longest = 0, least = Infinity;
    const run = new Map<number, number>();
    for (let t = 0; t < 600; t++) {
      step(ctx, NO_INPUT);
      for (const i of ids) {
        if (!E.alive[i]) continue;
        const r = E.blockT[i] >= Q ? (run.get(i) ?? 0) + 1 : 0;
        run.set(i, r); longest = Math.max(longest, r);
        least = Math.min(least, gap(ctx, i));
      }
    }
    assert.ok(longest >= 30, `a held-up Rattata stays in the queue's soft spacing for half a second or more (longest ${longest} ticks)`);
    assert.ok(ctx.contactStats.softs > 0, 'the queue exception let teammates through');
    assert.ok(least > -0.02, `none inside the player (least gap ${least.toFixed(4)} m)`);
  } finally { disposeRun(ctx); }
});
