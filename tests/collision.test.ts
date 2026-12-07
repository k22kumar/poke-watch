// Pokémon collision (task PC; owner D27, 2026-12-02; docs/tasks/PC.md, PC-R.md, PC-P.md): behaviour pins of variant C,
// which the owner played and kept (2026-12-03: "settle on c"). They pin what C does (blocks and slides, shoves the front
// one and stops, the weight order, the bounce, one hit per charge, no Pokémon inside another or in geometry), never a feel
// value (the numbers are rules.collision, src/rules/collision.ts). Collision is on by default on the 3D stack (task
// PC-P); off it (the tile game, until X1b) no contact runs.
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
import { afterSpeed, exceptionFor, reboundSpeed, shoveSpeed, COLLISION_DEFAULT, COLLISION_RESPONSES } from '../src/rules/collision';
import { worldOf } from '../src/sim/worldquery';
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

test('collision rules: on by default on the 3D stack, with C\'s table; the exceptions and the shove are table lookups', () => {
  assert.equal(defaultRules.collision.responses, COLLISION_RESPONSES, 'the default table is C\'s (task PC-P): no flag, no preset switch');
  assert.ok(!('actors' in defaultRules.collision) && !('preset' in defaultRules.collision), 'no switch: on by default on the 3D stack');
  const C = COLLISION_DEFAULT;
  const facts = { teammates: true, overlapping: false, flyingVsGround: false, context: 'move' as const, blockedByTeam: 0, blockedByFoe: 0 };
  assert.equal(exceptionFor(C, facts), null, 'teammates are solid by default (the owner, 2026-12-03)');
  assert.equal(exceptionFor({ ...C, exceptions: { ...C.exceptions, teammates: { ...C.exceptions.teammates, on: true } } }, facts)?.then, 'pass', 'the teammates switch');
  assert.equal(exceptionFor(C, { ...facts, blockedByTeam: 10 })?.then, 'soft', 'a held-up queue goes soft');
  assert.equal(exceptionFor(C, { ...facts, teammates: false, blockedByTeam: 10 }), null, 'the queue exception is teammates only');
  assert.equal(exceptionFor(C, { ...facts, overlapping: true })?.then, 'soft', 'overlapping teammates part softly');
  assert.equal(exceptionFor(C, { ...facts, teammates: false, overlapping: true }), null, 'overlapping opponents are never pushed deeper');
  assert.equal(shoveSpeed(COLLISION_RESPONSES.move, 88, 3.5, 1, 10, 9), 0, 'ordinary movement blocks');
  // no weight on either side (rules.collision.defaultMass 0 for a Pokémon with no canonical weight): nothing to share,
  // no shove and no bounce (PC-P kept the result A's ratio test gave)
  assert.equal(shoveSpeed(COLLISION_RESPONSES.dash, 0, 0, 1, 24, 9), 0, '0 kg against 0 kg: no shove');
  assert.equal(afterSpeed(COLLISION_RESPONSES.dash, 0, 0, 24), 0, '0 kg against 0 kg: no bounce');
});

test('collision: walking into a Pokémon stops at its body on the 3D stack, passes through it off the 3D stack (physics alone)', () => {
  for (const on of [false, true]) {
    // off the 3D stack: the tile range on the physics flag alone, no navmesh (a mesh world needs both flags); collision
    // runs only on the 3D stack until X1b (task PC-P)
    const ctx = on ? meshRun('tauros', null) : createRun({ mode: RANGE, seed: 1, species: 'tauros', ruleOverrides: { physics: { engine: 'rapier' } } as never });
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
        assert.ok(least < -0.3, `off the 3D stack: passes into the other body (gap ${least.toFixed(2)} m)`);
        assert.equal(ctx.contactStats.contacts, 0, 'off the 3D stack: no contact');
      }
    } finally { disposeRun(ctx); }
  }
});

test('collision (PC-P): walking into a Pokémon off its centre slides along its side and goes past it, never inside it', () => {
  const ctx = meshRun('tauros', null);
  try {
    settle(ctx);
    const P = ctx.player, i = stand(ctx, 'snorlax', P.x + 0.6, P.z - 4);
    let least = Infinity;
    for (let t = 0; t < 150; t++) { step(ctx, { ...NO_INPUT, mz: -1 }); least = Math.min(least, gap(ctx, i)); }
    assert.ok(ctx.contactStats.blocks > 0, 'the movement response blocked');
    assert.ok(least > -0.01, `never inside the other body: least gap ${least.toFixed(4)} m`);
    assert.ok(P.z < ctx.enemies.z[i] - 1, `slid past it: the player at z ${P.z.toFixed(2)}, Snorlax at ${ctx.enemies.z[i].toFixed(2)}`);
  } finally { disposeRun(ctx); }
});

test('collision: a dash into a packed line shoves the front one as far as it has room, and nothing ends inside another', () => {
  const ctx = meshRun('tauros', null);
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
    const ctx = meshRun('tauros', null);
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
  const ctx = meshRun('tauros', null);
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
  const ctx = meshRun('tauros', null);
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

// ------------------------------------------------------------------------------------------------ task PC-R (D34)
// Variant C "real-life push": the owner's "I want weight and amount of force applied to be accounted together similar to
// real life" (2026-12-03). The probes pin the formula's direction (which way each value moves), never its feel values.

test('collision C "real" (PC-R): the momentum shove falls with the target\'s weight, rises with the move\'s strength, and a much heavier target bounces the charger back', () => {
  const C = COLLISION_RESPONSES.dash;
  assert.equal(C.drive, 'conserve', 'C\'s charge conserves momentum');
  assert.equal(C.hitKnock, false, 'C: the weight push replaces the hit\'s fixed push (the owner, 2026-12-03)');
  for (const c of ['move', 'other'] as const) {
    const m = COLLISION_RESPONSES[c];
    assert.ok(m.kind === 'block' && m.slide && !m.stop, `C's ${c}: block and slide`);
  }
  { const k = COLLISION_RESPONSES.knock; assert.ok(k.kind === 'block' && k.stop && !k.slide, 'C\'s knock: block and stop'); }
  // the attacker fixed (88 kg at 24 m/s, knockback 9): heavier targets are shoved slower, every one faster than zero
  const masses = [3.5, 20, 460];
  const v = masses.map((m) => shoveSpeed(C, 88, m, 1, 24, 9));
  for (let k = 1; k < v.length; k++) assert.ok(v[k] < v[k - 1], `heavier is shoved slower: ${masses[k]} kg ${v[k].toFixed(2)} < ${masses[k - 1]} kg ${v[k - 1].toFixed(2)} m/s`);
  assert.ok(v[2] > 0, 'even a much heavier target is shoved');
  // the masses fixed: a stronger move shoves faster
  assert.ok(shoveSpeed(C, 88, 460, 1, 24, 18) > shoveSpeed(C, 88, 460, 1, 24, 9), 'a stronger knockback shoves faster');
  assert.ok(shoveSpeed(C, 88, 460, 1, 24, 0) < shoveSpeed(C, 88, 460, 1, 24, 9), 'with no knockback, only the speed counts');
  assert.ok(shoveSpeed(C, 88, 460, 2, 24, 9) < shoveSpeed(C, 88, 460, 1, 24, 9), 'resistance resists');
  // the bounce: a much heavier target reverses the charger, a much lighter one does not
  assert.ok(afterSpeed(C, 9, 460, 24) < 0 && reboundSpeed(C, 9, 460, 24) > 0, 'a 9 kg charger bounces off 460 kg');
  assert.ok(afterSpeed(C, 88, 3.5, 24) > 0 && reboundSpeed(C, 88, 3.5, 24) === 0, 'an 88 kg charger does not bounce off 3.5 kg');
});

/** a standing Pokémon past its spawn grace */
function standSettled(ctx: SimContext, id: string, x: number, z: number): number {
  const i = stand(ctx, id, x, z);
  for (let t = 0; t < 20; t++) step(ctx, NO_INPUT);
  return i;
}
/** a move dash from kit slot `btn` at enemy i: the hits it dealt that enemy, the least gap, the player's least z */
function charge(ctx: SimContext, i: number, btn: number, ticks = 90) {
  const E = ctx.enemies;
  let hits = 0, least = Infinity, minZ = Infinity;
  for (let t = 0; t < ticks; t++) {
    step(ctx, { ...NO_INPUT, btn: t < 4 ? btn : 0, press: t === 0 ? btn : 0, aimX: E.x[i], aimZ: E.z[i] });
    for (const ev of ctx.events as { t: string; enemy?: number }[]) if (ev.t === 'hit' && ev.enemy === i) hits++;
    least = Math.min(least, gap(ctx, i)); minZ = Math.min(minZ, ctx.player.z);
  }
  return { hits, least, minZ };
}
/** no body inside geometry: the player's and enemy i's feet are not in solid ground or a wall */
function outOfGeometry(ctx: SimContext, i: number, label: string) {
  const W = worldOf(ctx), P = ctx.player, E = ctx.enemies;
  assert.equal(W.solidFor(P.x, P.y, P.z, ctx.rules.player.stepHeight), false, `${label}: the player is not inside geometry`);
  assert.equal(W.solidFor(E.x[i], E.y[i], E.z[i], 0.6), false, `${label}: the other body is not inside geometry`);
}

test('collision C "real" (PC-R): Tauros\' Tackle shoves Rattata farther than Geodude, Geodude farther than Snorlax, Snorlax a little; nothing ends inside another or in geometry', () => {
  const moved: number[] = [];
  for (const id of ['rattata', 'geodude', 'snorlax']) {
    const ctx = meshRun('tauros', null);
    try {
      settle(ctx);
      const P = ctx.player, i = standSettled(ctx, id, P.x, P.z - 3);
      const x0 = ctx.enemies.x[i], z0 = ctx.enemies.z[i];
      const r = charge(ctx, i, BTN.basic);
      assert.ok(r.least > -0.01, `${id}: never inside the other body (least gap ${r.least.toFixed(4)} m)`);
      assert.ok(ctx.contactStats.shoves > 0 && ctx.contactStats.stops > 0, `${id}: shoved, and the charge stopped`);
      outOfGeometry(ctx, i, id);
      moved.push(Math.hypot(ctx.enemies.x[i] - x0, ctx.enemies.z[i] - z0));
    } finally { disposeRun(ctx); }
  }
  assert.ok(moved[0] > moved[1] && moved[1] > moved[2] && moved[2] > 0, `the push follows the weight: ${moved.map((m) => m.toFixed(2)).join(' > ')} m`);
});

test('collision C "real" (PC-R): a light charger bounces back off Snorlax, and Snorlax moves less than under Tauros\' Tackle', () => {
  const run = (hero: string, btn: number) => {
    const ctx = meshRun(hero, null);
    try {
      settle(ctx);
      const P = ctx.player, i = standSettled(ctx, 'snorlax', P.x, P.z - 3);
      const x0 = ctx.enemies.x[i], z0 = ctx.enemies.z[i];
      const r = charge(ctx, i, btn);
      assert.ok(r.least > -0.01, `${hero}: never inside Snorlax (least gap ${r.least.toFixed(4)} m)`);
      outOfGeometry(ctx, i, hero);
      return { moved: Math.hypot(ctx.enemies.x[i] - x0, ctx.enemies.z[i] - z0), back: P.z - r.minZ, bounces: ctx.contactStats.bounces };
    } finally { disposeRun(ctx); }
  };
  // Squirtle (9 kg) has Tackle in slot A; Charmander, the owner's example, has no charge in its kit
  const light = run('squirtle', BTN.a), heavy = run('tauros', BTN.basic);
  assert.ok(light.bounces > 0 && light.back > 0.1, `Squirtle bounced back ${light.back.toFixed(2)} m`);
  assert.ok(light.moved < heavy.moved, `Snorlax moves less under Squirtle (${light.moved.toFixed(2)} m) than under Tauros (${heavy.moved.toFixed(2)} m)`);
});

test('collision C "real" (PC-R): an enemy charger bounces off a much heavier player', () => {
  const ctx = meshRun('snorlax', null);
  try {
    settle(ctx);
    const P = ctx.player, E = ctx.enemies;
    const i = spawnEnemy(ctx, 'pikachu', P.x, P.z - 6);
    assert.ok(i >= 0, 'spawned pikachu'); E.dmg[i] = 0;
    let least = Infinity;
    for (let t = 0; t < 600 && ctx.contactStats.bounces === 0; t++) { step(ctx, NO_INPUT); least = Math.min(least, gap(ctx, i)); }
    assert.ok(ctx.contactStats.bounces > 0, 'the charge bounced off');
    assert.ok(least > -0.02, `never inside the player (least gap ${least.toFixed(4)} m)`);
  } finally { disposeRun(ctx); }
});

test('collision (PC-R, the owner\'s "One hit per Pokémon"): with bodies solid a charge strikes each Pokémon once', () => {
  for (const id of ['rattata', 'snorlax']) {
    const ctx = meshRun('tauros', null);
    try {
      settle(ctx);
      const P = ctx.player, i = standSettled(ctx, id, P.x, P.z - 3);
      assert.equal(charge(ctx, i, BTN.basic).hits, 1, `Tackle struck ${id} once`);
    } finally { disposeRun(ctx); }
  }
});

test('collision C "real" (PC-R): the charge\'s hit zone drops its fixed push on a Pokémon it strikes but never touches, unless the move\'s own entry keeps it', () => {
  const result = (byMove: object) => {
    const ctx = meshRun('tauros', { byMove });
    try {
      settle(ctx);
      const P = ctx.player, E = ctx.enemies;
      const front = standSettled(ctx, 'snorlax', P.x, P.z - 3);
      // a bystander beside the path, inside the hit zone's reach, clear of the dasher's body
      const by = standSettled(ctx, 'rattata', P.x + 1.35, P.z - 1.4);
      const x0 = E.x[by], z0 = E.z[by];
      let hits = 0, least = Infinity;
      for (let t = 0; t < 90; t++) {
        step(ctx, { ...NO_INPUT, btn: t < 4 ? BTN.basic : 0, press: t === 0 ? BTN.basic : 0, aimX: E.x[front], aimZ: E.z[front] });
        for (const ev of ctx.events as { t: string; enemy?: number }[]) {
          if (ev.t === 'hit' && ev.enemy === by) hits++;
        }
        least = Math.min(least, gap(ctx, by));
      }
      return { hits, touched: least < 0.02, moved: Math.hypot(E.x[by] - x0, E.z[by] - z0) };
    } finally { disposeRun(ctx); }
  };
  const plain = result({}), kept = result({ tackle: { ...COLLISION_RESPONSES.dash, hitKnock: true } });
  for (const r of [plain, kept]) {
    assert.equal(r.hits, 1, 'the hit zone struck the bystander once');
    assert.equal(r.touched, false, 'the charge never touched the bystander');
  }
  assert.ok(plain.moved < 0.05, `C: no fixed push on the bystander (moved ${plain.moved.toFixed(3)} m)`);
  assert.ok(kept.moved > 0.3, `Tackle's own entry keeps the push (moved ${kept.moved.toFixed(2)} m)`);
});

test('collision C "real" (PC-R): deterministic (the same input, the same state hash)', () => {
  const hashes: number[] = [];
  for (let k = 0; k < 2; k++) {
    const ctx = meshRun('tauros', null);
    try {
      settle(ctx);
      const P = ctx.player;
      for (const [dx, dz, id] of [[0, -3, 'snorlax'], [1.2, -3.4, 'rattata'], [-1.1, -2.8, 'geodude']] as const) stand(ctx, id, P.x + dx, P.z + dz);
      tackle(ctx, 0, 40);
      for (let t = 0; t < 60; t++) step(ctx, { ...NO_INPUT, mz: -1, mx: Math.sin(t * 0.1) });
      hashes.push(stateHash(ctx));
      assert.ok(ctx.contactStats.contacts > 0, 'contacts happened');
    } finally { disposeRun(ctx); }
  }
  assert.equal(hashes[0], hashes[1]);
});
