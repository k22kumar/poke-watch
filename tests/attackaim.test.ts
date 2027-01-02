// Aiming and attack origins (task TW4; D53 items 5 and 6, D66, D70; src/sim/aim.ts, src/sim/attackcheck.ts,
// docs/THIRD_PERSON.md "Aiming and attacks"): the crosshair's state before the shot and what the shot then does are one
// thing, for every kind of attack; an enemy the Pokémon cannot see changes nothing before contact; the first thing in
// between takes the hit; the player may attack with nobody there. The aim distance has its own file (aimdistance.test.ts).
// Every ray is one the game's camera sends (tests/fixtures/aimscene.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anatomyOf } from '../src/rules/anatomy';
import { defaultRules } from '../src/rules/defaults';
import { enemyCounts, eyeSeesEnemy, frameEye, resolveSpatial } from '../src/sim/aim';
import { checkAttack } from '../src/sim/attackcheck';
import { spawnBody } from '../src/sim/bodies';
import { replayHash } from '../src/sim/checksum';
import { compileMove } from '../src/sim/moves';
import { disposeRun, step } from '../src/sim/run';
import { SK } from '../src/sim/spatial';
import { BTN, freshAimState, type AimRay, type AimState, type SimContext } from '../src/sim/types';
import { RETICLE_HOLD, ReticleHold } from '../src/ui/reticle';
import { Eyepiece, again, aimInput, aimScene, moveTo, place, shoot } from './fixtures/aimscene';
import type { Box } from './fixtures/testmaps';

/** one move of every aimed kind (rules.aim.archetypes), and one that leaves the hands */
const KINDS = ['water_gun', 'bubble', 'hydro_pump', 'fury_attack', 'swift', 'absorb', 'razor_leaf', 'thunder_shock', 'whirlpool', 'vine_whip', 'flamethrower', 'tackle', 'thunder_punch'];
const D2R = Math.PI / 180;
/** feet x, y, z, height, radius */
type Foe = [number, number, number, number, number];

const OPEN: Foe[] = [[0, 0, 1.3, 1, 0.35], [0.4, 0, 3, 1, 0.35], [0, 0, 6.5, 1, 0.35], [0.5, 2, 6, 1, 0.35], [0, 4, 9, 0.4, 0.2], [1.3, 0, 12, 1, 0.35], [-1, 0, 15, 3, 1.5], [0, 0, 19, 1, 0.35], [2, 1, 30, 1, 0.35]];
const COVER: Foe[] = [[0, 0, 9, 1, 0.35], [0.6, 0, 12, 2, 0.5], [0, 2.5, 8, 1, 0.35], [1.3, 0, 12, 1, 0.35]];
const MAPS: [string, Box[], Foe[]][] = [
  ['open ground', [], OPEN],
  ['a low wall', [{ x0: -6, z0: 4, x1: 6, z1: 5, top: 1.45 }], COVER],
  ['a corner on the left', [{ x0: -6, z0: 2, x1: -0.2, z1: 3, top: 3.7 }], COVER],
  ['a corner on the right', [{ x0: 0.2, z0: 2, x1: 6, z1: 3, top: 3.7 }], COVER],
];

/** the crosshair ray of the view whose crosshair is on the foe, `u` radii to its side and `v` of its height up */
function on(eye: Eyepiece, f: Foe, u = 0, v = 0.5): AimRay {
  const L = Math.hypot(f[0], f[2]), w = eye.on([f[0] + (f[2] / L) * u * f[4], f[1] + v * f[3], f[2] - (f[0] / L) * u * f[4]]);
  return eye.ray(w.yaw, w.pitch);
}
/** the aim and the crosshair's state for the hero's move */
function look(ctx: SimContext, ray: AimRay, out = freshAimState()): AimState {
  ctx.input = aimInput(ray);
  assert.ok(resolveSpatial(ctx, ctx.player.moves[0].spec, out));
  checkAttack(ctx, ctx.player.moves[0].spec, out);
  return out;
}

/** Fire `moves` at every foe of MAPS from `hero`, on it and just beside it: 'target' and a hit are the same thing.
 *  Returns how often each state came up per move */
function agree(hero: string, moves: string[]): Record<string, Record<string, number>> {
  const seen: Record<string, Record<string, number>> = {};
  for (const [name, boxes, foes] of MAPS) {
    const ctx = aimScene(hero, moves[0], boxes), eye = new Eyepiece(ctx);
    for (const move of moves) for (const f of foes) for (const [u, v] of [[0, 0.5], [0.8, 0.9], [-0.8, 0.3], [1.3, 0.6], [-1.3, 0.4]]) {
      again(ctx, move);
      const e = place(ctx, ...f), ray = on(eye, f, u, v), A = look(ctx, ray);
      const counts = enemyCounts(ctx, e);
      if (A.hitKind !== SK.enemy && !counts) continue; // the wall hides it
      const { events, hurt } = shoot(ctx, ray), cast = events.find((x) => x.t === 'cast');
      assert.ok(cast, `${hero} ${move}: fires`);
      const tag = `${hero}, ${move}, ${name}, enemy at ${f.slice(0, 3).join(' ')}, ${u}/${v}: the crosshair says ${A.state}`;
      if (A.hitKind !== SK.enemy) { // beside the enemy: a graze is a target (D81). A volley may stray past what one of its shots could hit
        assert.ok(hurt.includes(e) ? A.state === 'target' : A.state !== 'target' || ctx.player.moves[0].spec.archetype === 'barrage', tag);
        continue;
      }
      assert.equal(hurt.includes(e), A.state === 'target', tag);
      if (A.state === 'blocked') assert.ok(A.blockKind !== 0 && Math.hypot(A.bx - A.ox, A.by - A.oy, A.bz - A.oz) < A.dist, `${tag}: and says where`);
      if (A.state === 'far') assert.ok(A.dist + f[4] > A.reach, `${tag}: only past the reach`);
      (seen[move] ??= {})[A.state] = (seen[move][A.state] ?? 0) + 1;
    }
    disposeRun(ctx);
  }
  return seen;
}

test('what the crosshair says is what the attack does: every kind of attack, near, far, in the air, over a wall and round a corner', () => {
  const seen = agree('charmander', KINDS);
  if (process.env.SHOW) console.log(seen);
  for (const k of KINDS) assert.ok((seen[k].target ?? 0) >= 6, `${k}: on target ${seen[k].target}`);
  for (const k of ['bubble', 'hydro_pump', 'razor_leaf', 'thunder_shock', 'vine_whip', 'flamethrower', 'tackle']) assert.ok(seen[k].far >= 3, `${k}: out of reach ${seen[k].far}`);
});

for (const [hero, moves] of [['hariyama', KINDS], ['pichu', KINDS.slice(0, 4)], ['corviknight', KINDS.slice(0, 4)], ['geodude', KINDS.slice(0, 4)]] as [string, string[]][]) {
  test(`what the crosshair says is what the attack does: ${hero}`, () => {
    const seen = agree(hero, moves);
    if (process.env.SHOW) console.log(seen);
    // a tall hero sees over the low wall what its shots cannot reach
    if (hero === 'hariyama') for (const k of KINDS) assert.ok(seen[k].blocked >= 2, `${k}: blocked ${seen[k].blocked}`);
  });
}

// ------------------------------------------------------------------------------------------------ hidden enemies

const same = (a: AimState, b: AimState, tag: string) => {
  assert.equal(a.state, b.state, `${tag}: state`);
  for (const k of ['ox', 'oy', 'oz', 'tx', 'ty', 'tz', 'ux', 'uy', 'uz', 'dist', 'share', 'hitKind'] as const) assert.equal(a[k], b[k], `${tag}: ${k}`);
};

test('an enemy the Pokémon cannot see changes nothing before the shot: the same run without it gives the same crosshair, aim point and launch on every tick', () => {
  // a wall 6 m wide with the enemy pacing behind it, near its edges and its top; the hero walks and jumps, the crosshair sweeps
  const wall: Box[] = [{ x0: -3, z0: 5, x1: 3, z1: 6, top: 3.7 }];
  let hidden = 0, near = 0, shown = 0;
  for (const [hero, move] of [['charmander', 'water_gun'], ['corviknight', 'fury_attack'], ['hariyama', 'hydro_pump']] as const) {
    const A = aimScene(hero, move, wall), B = aimScene(hero, move, wall), eye = new Eyepiece(A), e = place(A, 0, 0, 8);
    const c = eye.on([0, 1.5, 5]);
    for (let k = 0; k < 420; k++) {
      moveTo(A, e, 5 * Math.sin(k / 45), k % 200 > 120 ? 2.4 : 0, 7);
      A.player.x = B.player.x = 0.5 * Math.sin(k / 60);
      const ray = eye.ray(c.yaw + 0.55 * Math.sin(k / 38), c.pitch - 6 + 12 * Math.sin(k / 23));
      const a = look(A, ray), b = look(B, ray);
      if (enemyCounts(A, e)) { shown++; continue; }
      hidden++;
      const at = [A.enemies.x[e] - ray.ox, 0.5 + A.enemies.y[e] - ray.oy, 7 - ray.oz], L = Math.hypot(at[0], at[1], at[2]);
      if ((at[0] * ray.dx + at[1] * ray.dy + at[2] * ray.dz) / L > Math.cos(0.06)) near++;
      same(a, b, `${hero} tick ${k}`);
    }
    disposeRun(A); disposeRun(B);
  }
  assert.ok(hidden > 600 && near > 40 && shown > 20, `hidden ${hidden}, of them near the crosshair ${near}, in view ${shown}`);
});

test('a crowd of hidden enemies changes nothing either, however many stand near the crosshair', () => {
  // they are packed under the wall's top edge; the crosshair passes just over it, nearer to them than to the ones in view
  const wall: Box[] = [{ x0: -6, z0: 5, x1: 6, z1: 6, top: 3.7 }];
  const packed = (k: number): Foe => [1.2 - 0.05 * (k % 48), 2.5 - 0.1 * (k % 3), 7 + 0.1 * (k % 5), 1, 0.35];
  const shown: Foe[] = [[1.6, 5.4, 8, 1, 0.35], ...Array.from({ length: 24 }, (_, k): Foe => [-3 + 0.25 * k, 5.6 + 0.4 * (k % 4), 8 + 0.5 * (k % 9), 1, 0.35])];
  let near = 0, far = 0;
  for (const hero of ['charmander', 'hariyama']) for (const views of [1, shown.length]) {
    const A = aimScene(hero, 'water_gun', wall), B = aimScene(hero, 'water_gun', wall), eye = new Eyepiece(A), crowd: number[] = [];
    for (let k = 0; k < 50; k++) crowd.push(place(A, ...packed(k)));
    for (const f of shown.slice(0, views)) { place(A, ...f); place(B, ...f); }
    const c = eye.on([0, 4.2, 7]);
    for (let yaw = -10; yaw <= 14; yaw += 1) for (let pitch = -8; pitch <= 2; pitch += 0.5) {
      const ray = eye.ray(c.yaw + yaw * D2R, c.pitch + pitch), a = look(A, ray), b = look(B, ray), tag = `${hero}, ${views} in view, ${yaw}/${pitch}`;
      if (crowd.some((e) => enemyCounts(A, e))) { far++; continue; } // seen from this view
      if (b.dist < 16 && b.dist > 8 && b.hitKind !== SK.enemy) near++;
      same(a, b, tag);
    }
    disposeRun(A); disposeRun(B);
  }
  if (process.env.SHOW) console.log({ near, far });
  assert.ok(near > 100, `${near} views in which an enemy near the crosshair gave its distance`);
});

test('forty enemies hidden in leaves on the line to one in view: the crosshair is still on it', () => {
  const hedge = [{ archetype: 'hedge', x: 0, z: 5 }], far: Foe = [0, 0, 11, 3, 0.8];
  const A = aimScene('charmander', 'fury_attack', [], {}, 40, hedge), B = aimScene('charmander', 'fury_attack', [], {}, 40, hedge), eye = new Eyepiece(A);
  const crowd = Array.from({ length: 40 }, () => place(A, 0, 0, 6.3, 1, 0.35));
  place(A, ...far); place(B, ...far);
  const v = eye.on([0, 0.9, 11]), ray = eye.ray(v.yaw, v.pitch), a = look(A, ray), b = look(B, ray);
  assert.ok(crowd.every((e) => !enemyCounts(A, e)), 'the hedge hides them all');
  same(a, b, 'the hedge');
  assert.equal(a.state, 'target');
  disposeRun(A); disposeRun(B);
});

test('leaves hide an enemy: it changes nothing before the shot, and the shot passes the leaves and hits it', () => {
  const hedge = [{ archetype: 'hedge', x: 0, z: 5 }];
  for (const behind of [false, true]) { // with nothing behind it, and with an enemy in view on the same line
    const A = aimScene('charmander', 'fury_attack', [], {}, 40, hedge), B = aimScene('charmander', 'fury_attack', [], {}, 40, hedge), eye = new Eyepiece(A);
    const far: Foe = [0, 0, 11, 3, 0.8], e = place(A, 0, 0, 6.3, 1, 0.35);
    if (behind) { place(A, ...far); place(B, ...far); }
    assert.equal(enemyCounts(A, e), false, 'the hedge hides it from the Pokémon');
    const v = behind ? eye.on([0, 2.4, 11]) : eye.on([0, 0.9, 6.3]), ray = eye.ray(v.yaw, v.pitch), a = look(A, ray), b = look(B, ray);
    same(a, b, 'the hedge');
    assert.equal(a.state, behind ? 'target' : 'plain');
    if (!behind) assert.ok(shoot(A, ray).hurt.includes(e), 'the attack still meets it');
    disposeRun(A); disposeRun(B);
  }
});

test('an enemy the picture hides does not count, though the Pokémon could see it', () => {
  // the lens stands higher than the Pokémon: a deck ahead hides from the picture what the Pokémon sees under it
  const deck: Box[] = [{ x0: -8, z0: 3, x1: 8, z1: 5, top: 3.7, bottom: 2 }];
  const A = aimScene('hariyama', 'water_gun', deck), B = aimScene('hariyama', 'water_gun', deck), eye = new Eyepiece(A), e = place(A, 0, 0, 13);
  let n = 0;
  for (let y = 1; y <= 3; y += 0.1) for (const off of [-3, 0, 3]) {
    moveTo(A, e, 0, y, 13);
    const c = eye.on([0, y + 0.5, 13]), ray = eye.ray(c.yaw + off * D2R, c.pitch), a = look(A, ray);
    if (enemyCounts(A, e) || !eyeSeesEnemy(A, frameEye(A), e)) continue;
    n++; same(a, look(B, ray), `${y.toFixed(1)} m up, ${off}`);
  }
  disposeRun(A); disposeRun(B);
  assert.ok(n > 5, `${n} views`);
});

// ------------------------------------------------------------------------------------------------ what is in between

test('the wall takes the hit: an enemy seen over a low wall that the shot meets is blocked, and the shot stops on the wall', () => {
  const ctx = aimScene('hariyama', 'water_gun', [{ x0: -6, z0: 4, x1: 6, z1: 5, top: 1.45 }]), eye = new Eyepiece(ctx);
  const e = place(ctx, 0, 0, 10), ray = on(eye, [0, 0, 10, 1, 0.35], 0, 0.9), a = look(ctx, ray);
  assert.deepEqual([a.hitKind, a.hitId, a.state], [SK.enemy, e, 'blocked']);
  const { events, hurt } = shoot(ctx, ray), end = events.find((v) => v.t === 'shotEnd');
  assert.deepEqual(hurt, []);
  assert.ok(end && Math.abs(end.z - 4) < 0.5 && Math.hypot(end.x - a.bx, end.z - a.bz) < 0.5, `it ends where the crosshair said, ${end?.z}`);
  disposeRun(ctx);
});

test('corners: the shot\'s middle decides, so what the crosshair sees past a corner it can hit; room is a number of the move', () => {
  // the wall's edge stands beside the shot's middle line, nearer than the shot's own radius
  const base = aimScene('charmander', 'water_gun'), a = look(base, on(new Eyepiece(base), [0, 0, 9, 1, 0.35]));
  const x = a.ox + (a.ux / a.uz) * (4 - a.oz);
  disposeRun(base);
  for (const [room, state] of [[0, 'target'], [0.3, 'blocked']] as const) {
    const edge = Math.round((x + 0.2) * 20) / 20;
    const ctx = aimScene('charmander', 'water_gun', [{ x0: edge, z0: 3.5, x1: 8, z1: 4.5, top: 3.7 }], { aim: { needsBy: { water_gun: { room } } } } as never), eye = new Eyepiece(ctx);
    const e = place(ctx, 0, 0, 9), ray = on(eye, [0, 0, 9, 1, 0.35]), b = look(ctx, ray);
    assert.equal(b.state, state, `room ${room}`);
    assert.equal(shoot(ctx, ray).hurt.includes(e), state === 'target', `room ${room}: the shot`);
    disposeRun(ctx);
  }
});

test('nearer enemies: one in view that takes the hit first is a target too (D81), and a rock in the way blocks', () => {
  const ctx = aimScene('hariyama', 'fury_attack'), eye = new Eyepiece(ctx), back: Foe = [0, 0, 12, 1.3, 0.35];
  const e = place(ctx, ...back), ray = on(eye, back, 0, 0.9);
  assert.equal(look(ctx, ray).state, 'target');
  const front = place(ctx, 0, 0, 4, 1.45), a = look(ctx, ray);
  assert.deepEqual([a.hitId, a.state, a.hits], [e, 'target', [front]]);
  assert.deepEqual(shoot(ctx, ray).hurt, [front]);
  again(ctx, 'fury_attack');
  const f = place(ctx, ...back), rock = spawnBody(ctx, 'boulder', 0, 4), b = look(ctx, ray);
  assert.deepEqual([b.hitId, b.state, b.blockKind, rock >= 0], [f, 'blocked', SK.body, true]);
  assert.deepEqual(shoot(ctx, ray).hurt, []);
  disposeRun(ctx);
});

test('a wall between the body and its origin moves the origin back to the body; a deck over the head pulls it down', () => {
  for (const hero of ['charmander', 'corviknight', 'hariyama']) {
    const free = aimScene(hero, 'water_gun'), P = anatomyOf(free.player.species, free.rules).attacks.mouth;
    const f = look(free, new Eyepiece(free).ray(0, 5));
    assert.ok(Math.abs(Math.hypot(f.ox, f.oz) - P.fwd) < 0.02 && Math.abs(f.oy - P.up) < 1e-6, `${hero}: at the mouth, ${f.oz.toFixed(2)} of ${P.fwd}`);
    disposeRun(free);
    const ctx = aimScene(hero, 'water_gun', [{ x0: -4, z0: Math.max(0.05, Math.floor(P.fwd * 20 - 1) / 20), x1: 4, z1: 3, top: 3.7 }]);
    const g = look(ctx, new Eyepiece(ctx).ray(0, 5));
    assert.ok(Math.hypot(g.ox, g.oz) < 1e-9, `${hero}: back on the body, ${g.oz}`);
    disposeRun(ctx);
  }
});

// ------------------------------------------------------------------------------------------------ firing

test('the player may always attack: every aimed kind fires into the open with nobody there, and its crosshair is plain', () => {
  const ctx = aimScene('charmander', KINDS[0]), eye = new Eyepiece(ctx), kinds = new Set<string>();
  for (const move of KINDS) {
    again(ctx, move);
    const ray = eye.ray(0.4, 8), a = look(ctx, ray), { events } = shoot(ctx, ray, 40);
    assert.equal(a.state, 'plain', move);
    assert.ok(events.some((v) => v.t === 'cast'), `${move}: fires`);
    kinds.add(ctx.player.moves[0].spec.archetype);
  }
  assert.deepEqual([...kinds].sort(), [...ctx.rules.aim.archetypes].sort(), 'one move of every aimed kind');
  disposeRun(ctx);
});

test('a move whose design needs a target waits until the crosshair is on one it reaches', () => {
  const ctx = aimScene('charmander', 'water_gun', [], { aim: { needsBy: { water_gun: { target: true } } } } as never), eye = new Eyepiece(ctx);
  const ray = on(eye, [0, 0, 6, 1, 0.35]), fires = () => shoot(ctx, ray, 30).events.some((v) => v.t === 'cast');
  assert.equal(fires(), false, 'nobody there');
  again(ctx, 'water_gun');
  place(ctx, 0, 0, 6);
  assert.equal(fires(), true, 'on a target');
  disposeRun(ctx);
});

test('a kind\'s numbers have one home: the aimed path and the planar one (no crosshair ray) both follow its row', () => {
  // the directions of the shots of one cast, and the farthest an out-and-back shot gets
  const fire = (move: string, aimed: boolean, row: Record<string, number>) => {
    const kind = compileMove(defaultRules, move).archetype, ctx = aimScene('charmander', move, [], { archetypes: { [kind]: { ...row, count: 3 } } } as never);
    const ray = new Eyepiece(ctx).ray(0, 0), inp = aimInput(ray, BTN.basic), Pr = ctx.projectiles, born = new Set<number>(), turns: number[] = [];
    let far = 0;
    for (let t = 0; t < 60; t++) {
      step(ctx, { ...inp, btn: t ? 0 : inp.btn, press: t ? 0 : inp.press, ...(aimed ? {} : { aim: undefined, aimX: 0, aimZ: 10 }) });
      for (let i = 0; i < Pr.hi; i++) if (Pr.alive[i]) { if (!born.has(i)) { born.add(i); turns.push(Math.atan2(Pr.vx[i], Pr.vz[i])); } far = Math.max(far, Math.hypot(Pr.x[i], Pr.z[i])); }
    }
    disposeRun(ctx);
    return { wide: Math.max(...turns) - Math.min(...turns), far, n: turns.length };
  };
  for (const aimed of [true, false]) {
    const tag = aimed ? 'aimed' : 'planar';
    const v = fire('fury_attack', aimed, { stray: 0.22 }), v0 = fire('fury_attack', aimed, { stray: 0 });
    assert.ok(v.n >= 3 && v.wide > 0.01 && v0.wide < 1e-3, `${tag}: a volley strays by its row (${v.wide.toFixed(3)}, ${v0.wide.toFixed(3)})`);
    const h = fire('swift', aimed, { loose: 0.25 }), h0 = fire('swift', aimed, { loose: 0 });
    assert.ok(Math.abs(h.wide - 0.5) < 0.02 && h0.wide < 1e-3, `${tag}: homing shots with no target fan by their row (${h.wide.toFixed(3)}, ${h0.wide.toFixed(3)})`);
    const b = fire('razor_leaf', aimed, { out: 0.4, fan: 0 }), b0 = fire('razor_leaf', aimed, { out: 0.2, fan: 0 });
    assert.ok(b.wide < 1e-3 && b0.far < 0.75 * b.far, `${tag}: an out-and-back shot turns by its row (${b.far.toFixed(1)} m, ${b0.far.toFixed(1)} m)`);
  }
});

test('the check only reads: asking changes no state and takes no random number', () => {
  const run = (ask: number) => {
    const ctx = aimScene('charmander', 'fury_attack', [{ x0: 0.6, z0: 4, x1: 6, z1: 5, top: 1.45 }]), eye = new Eyepiece(ctx), out = freshAimState();
    for (let k = 0; k < 6; k++) place(ctx, (k - 2.5) * 0.9, 0, 7);
    const c = eye.on([0, 0.5, 7]);
    for (let k = 0; k < 120; k++) {
      const input = aimInput(eye.ray(c.yaw + 0.3 * Math.sin(k / 9), c.pitch), k % 30 < 2 ? BTN.basic : 0);
      for (let q = 0; q < ask; q++) { ctx.input = input; for (const m of ['water_gun', 'hydro_pump', 'flamethrower', 'tackle', 'whirlpool']) { const s = compileMove(ctx.rules, m); resolveSpatial(ctx, s, out); checkAttack(ctx, s, out); } }
      step(ctx, input);
    }
    const h = [replayHash(ctx), ctx.stats.damageDealt];
    disposeRun(ctx);
    return h;
  };
  const once = run(0);
  assert.ok(once[1] > 0, 'something was hit');
  assert.deepEqual(run(2), once);
});

// ------------------------------------------------------------------------------------------------ the crosshair on screen

test('the share that is blocked: a path that meets an enemy is never a stop, also when an earlier path met the same enemy; a wall that cuts some of a volley is', () => {
  const clear = aimScene('charmander', 'fury_attack'), eye = new Eyepiece(clear);
  for (const [move, count] of [['fury_attack', 0], ['pin_missile', 0], ['water_gun', 3], ['swift', 3]] as const) for (const z of [3, 6]) {
    again(clear, move);
    const m = clear.player.moves[0], f: Foe = [0, 0, z, 1, 0.35], e = place(clear, ...f);
    if (count) m.spec = { ...m.spec, count, pierce: 0 };
    const a = look(clear, on(eye, f));
    assert.deepEqual([a.state, a.hits, a.share, a.blockKind], ['target', [e], 0, 0], `${move} at ${z} m`);
  }
  disposeRun(clear);
  // a wall's corner at every place across the volley, a high one and one that the camera sees over: the share is a share, and
  // what stops it is never an enemy
  let cut = 0, shut = 0;
  for (const top of [3.7, 1.45]) for (let x0 = -3; x0 <= 3; x0 += 0.5) {
    const ctx = aimScene('hariyama', 'fury_attack', [{ x0, z0: 4, x1: 8, z1: 5, top }]), view = new Eyepiece(ctx), f: Foe = [0, 0, 12, 2, 0.5];
    place(ctx, ...f);
    for (let u = -3; u <= 3; u += 0.5) {
      const a = look(ctx, on(view, f, u)), tag = `the wall ${top} m high from ${x0}, ${u} beside: ${a.state}, share ${a.share}`;
      assert.ok(a.share >= 0 && a.share <= 1, tag);
      assert.equal(a.blockKind !== 0, a.share > 0, tag);
      assert.notEqual(a.blockKind, SK.enemy, tag);
      if (a.state === 'target' && a.share > 0) cut++;
      if (a.state === 'blocked') { shut++; assert.ok(a.share >= 0.5, tag); }
    }
    disposeRun(ctx);
  }
  assert.ok(cut > 5 && shut > 5, `cut in part ${cut}, blocked ${shut}`);
});

test('walking past a pole, a fence and a doorway: no state is on screen for less than its hold time', () => {
  const pole: Box[] = [{ x0: -0.15, z0: 4, x1: 0.15, z1: 4.3, top: 3.7 }];
  const fence: Box[] = Array.from({ length: 9 }, (_, i) => ({ x0: -2.4 + i * 0.6, z0: 4, x1: -2.25 + i * 0.6, z1: 4.2, top: 3.7 }));
  const door: Box[] = [{ x0: -7, z0: 4, x1: -0.6, z1: 4.4, top: 3.7 }, { x0: 0.6, z0: 4, x1: 7, z1: 4.4, top: 3.7 }];
  for (const [name, boxes] of [['a pole', pole], ['a fence', fence], ['a doorway', door]] as [string, Box[]][]) {
    const ctx = aimScene('charmander', 'water_gun', boxes), eye = new Eyepiece(ctx), hold = new ReticleHold();
    place(ctx, 0, 0, 12, 1.6, 0.6);
    const raw: string[] = [], shown: string[] = [];
    for (let k = 0; k < 90; k++) {
      ctx.player.x = -2.6 + (5.6 / 60) * k; // a hero's walking speed
      const v = eye.on([0, 0.8, 12]);
      raw.push(look(ctx, eye.ray(v.yaw, v.pitch)).state); shown.push(hold.next(raw[k] as never, 1 / 60));
    }
    const runs = (s: string[]) => s.reduce<[string, number][]>((a, v) => { if (a.length && a[a.length - 1][0] === v) a[a.length - 1][1]++; else a.push([v, 1]); return a; }, []);
    if (process.env.SHOW) console.log(name, JSON.stringify(runs(raw)), JSON.stringify(runs(shown)));
    assert.ok(runs(raw).length > 2, `${name}: the aim's state changes`);
    for (const [st, n] of runs(shown).slice(1, -1)) assert.ok(n / 60 >= RETICLE_HOLD - 1e-9, `${name}: ${st} for ${n} frames`);
    disposeRun(ctx);
  }
});
