// The aim distance (task TW4, D66 item 2, D70; src/sim/aim.ts "The aim distance", rules.aim.distance): how far along the
// crosshair's line the aim point stands when an enemy the Pokémon sees is near the crosshair. A shot aimed ahead of an enemy
// passes at that enemy's height and depth; what is under the crosshair decides; the launch never jumps; nothing bends toward
// an enemy. The camera is the game's, at rest behind each hero (tests/fixtures/aimscene.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROTOTYPE } from '../src/rules/heroes';
import { AIM_ROWS, AIM_TRIAL } from '../src/rules/aimtrial';
import { resolveSpatial } from '../src/sim/aim';
import { checkAttack } from '../src/sim/attackcheck';
import { spawnBody } from '../src/sim/bodies';
import { disposeRun, step } from '../src/sim/run';
import { SK } from '../src/sim/spatial';
import { BTN, freshAimState, type AimRay, type AimState, type SimContext } from '../src/sim/types';
import { Eyepiece, again, aimInput, aimScene, angle, become, moveTo, place, shoot, turnRatio } from './fixtures/aimscene';

const D2R = Math.PI / 180;
/** the smallest, the tallest, a wide one, a round one, a flier and a middling one */
const BODIES = ['pichu', 'charmander', 'geodude', 'hariyama', 'corviknight', 'venusaur'].filter((id) => PROTOTYPE.includes(id));

function look(ctx: SimContext, ray: AimRay, out = freshAimState()): AimState {
  ctx.input = aimInput(ray);
  assert.ok(resolveSpatial(ctx, ctx.player.moves[0].spec, out));
  checkAttack(ctx, ctx.player.moves[0].spec, out);
  return out;
}
/** the height of the shot's middle line where it is as far away as z */
const heightAt = (A: AimState, z: number) => A.oy + (A.uy / A.uz) * (z - A.oz);
/** m along the crosshair's ray to the aim point, and how far the aim point is from the ray */
function onLine(A: AimState, r: AimRay): { t: number; off: number } {
  const L = Math.hypot(r.dx, r.dy, r.dz), d = [r.dx / L, r.dy / L, r.dz / L];
  const v = [A.tx - r.ox, A.ty - r.oy, A.tz - r.oz], t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
  return { t, off: Math.hypot(v[0] - t * d[0], v[1] - t * d[1], v[2] - t * d[2]) };
}

test('aiming ahead of an enemy: no hero\'s Water Gun passes under or over a 1.0 m enemy, running, jumping or flying; without the rule many do', () => {
  const missed: Record<string, number> = { on: 0, off: 0 };
  assert.equal(PROTOTYPE.length, 58);
  const ctx = aimScene(PROTOTYPE[0], 'water_gun'), eye = new Eyepiece(ctx), m = ctx.player.moves[0].spec, e = place(ctx, 0, 0, 10);
  for (const hero of PROTOTYPE) {
    become(ctx, hero);
    for (const [y, z] of [[0, 10], [1, 10], [2, 10], [4, 9], [2, 5], [2, 15]]) {
      // the lead: where a hero running at 5.6 m/s will be when the shot is there
      const x = (5.6 * z) / m.speed, c = eye.on([x, y + 0.5, z]), ray = eye.ray(c.yaw, c.pitch);
      moveTo(ctx, e, 0, y, z);
      for (const on of [true, false]) {
        ctx.rules.aim.distance.on = on;
        const A = look(ctx, ray), h = heightAt(A, z);
        const miss = h + m.radius < y || h - m.radius > y + 1;
        if (miss) missed[on ? 'on' : 'off']++;
        if (on) assert.ok(!miss, `${hero}, ${y} m up, ${z} m away: the shot passes at ${h.toFixed(2)} m`);
        assert.ok(onLine(A, ray).off < 1e-9, 'the aim point is on the line');
      }
    }
  }
  disposeRun(ctx);
  assert.ok(missed.off > 60, `without the rule ${missed.off} of ${58 * 6}`);
});

test('a runner and a flier that keep their course are hit by a shot aimed where they will be', () => {
  const ctx = aimScene(BODIES[0], 'water_gun'), eye = new Eyepiece(ctx), z = 9;
  for (const hero of BODIES) for (const y of [0, 2.5]) for (const way of [1, -1]) {
    become(ctx, hero); again(ctx, 'water_gun');
    const v = 5 * way, e = place(ctx, 0, y, z), hp = ctx.enemies.hp[e];
    const s = ctx.player.moves[0].spec, c = eye.on([(v * z) / s.speed, y + 0.5, z]), ray = eye.ray(c.yaw, c.pitch);
    assert.equal(look(ctx, ray).hitKind === SK.enemy, false, 'the crosshair is ahead of it');
    let hit = false;
    for (let k = 0; k < 60 && !hit; k++) { step(ctx, aimInput(ray, k ? 0 : BTN.basic)); hit = ctx.enemies.hp[e] < hp; if (!hit) moveTo(ctx, e, (v * (k + 1)) / 60, y, z); }
    assert.ok(hit, `${hero}, ${y} m up, running ${way > 0 ? 'left' : 'right'}`);
  }
  disposeRun(ctx);
});

test('sweeps past one enemy and past two: the launch turns at most 3° for 1° of the crosshair and never jumps, for every hero', () => {
  // nearer than 4 m the camera alone turns the launch up to 3.2 times as fast, up and down, when the aim point stays at the
  // enemy's distance (the lens turns in place behind the Pokémon; ROADMAP F355): scripts/aimmiss.ts sweep
  const scenes: [string, number[][]][] = [
    ['one, 6 m', [[0, 0, 6, 1, 0.35]]], ['5 m and 15 m', [[0, 0, 5, 1, 0.35], [5, 0, 15, 1, 0.35]]],
    ['a flier 4 m away over one at 12 m', [[0, 2, 4, 1, 0.35], [0, 0, 12, 1.3, 0.35]]], ['one 12 m away behind one at 4 m', [[0, 0, 4, 1.45, 0.35], [0, 0, 12, 1.3, 0.35]]],
  ];
  let worst = 0;
  // no farther than the map's edge, where the picture itself has a step
  const ctx = aimScene(PROTOTYPE[0], 'water_gun', [], { aim: { sightRange: 38 } } as never), eye = new Eyepiece(ctx);
  for (const hero of PROTOTYPE) {
    become(ctx, hero);
    for (const [name, foes] of scenes) {
      ctx.enemies.clear();
      for (const f of foes) place(ctx, f[0], f[1], f[2], f[3], f[4]);
      const f = foes[0], c = eye.on([f[0], f[1] + 0.7 * f[3], f[2]]);
      for (const [axis, from, to] of [['yaw', -14, 30], ['pitch', -14, 14]] as const) {
        const r = turnRatio(ctx, eye, c, axis, from, to, 0.4);
        worst = Math.max(worst, r.most);
        assert.ok(r.most <= 3.02, `${hero}, ${name}, ${axis}: ${r.most.toFixed(2)} at ${r.at.toFixed(1)}°`);
      }
    }
  }
  disposeRun(ctx);
  assert.ok(worst > 1.5, `the sweeps cross something: ${worst}`);
});

test('ordinary aiming stays close to 1 for 1: in the open and past a far enemy', () => {
  const ctx = aimScene(BODIES[0], 'water_gun', [], { aim: { sightRange: 38 } } as never), eye = new Eyepiece(ctx);
  place(ctx, 0, 0, 14);
  for (const hero of BODIES) {
    become(ctx, hero);
    const c = eye.on([0, 0.5, 14]), r = turnRatio(ctx, eye, c, 'yaw', -14, 14, 0.4);
    assert.ok(r.most < 1.3, `${hero}: ${r.most.toFixed(2)}`);
  }
  disposeRun(ctx);
});

test('the enemy under the crosshair decides: beside, above or under a nearer one, the shot goes to the farther one and hits it', () => {
  let n = 0;
  const ctx = aimScene(BODIES[0], 'water_gun'), eye = new Eyepiece(ctx);
  for (const hero of BODIES) {
    become(ctx, hero);
    // the nearer one 2 to 9° beside the farther one's edge, under it, over it
    const near = [3, 5], pairs: number[][][] = [];
    for (const a of near) for (const e of [3, 6, 10]) for (const way of [1, -1]) pairs.push([[0, 0, a], [way * 11 * Math.tan(Math.atan(0.35 / a) + (e + 1.8) * D2R), 0, 11]]);
    pairs.push([[0, 0, 4], [0, 2.5, 11]], [[0, 3, 4], [0, 0, 11]], [[0.2, 0, 3], [0, 3, 9]]);
    for (const [a, b] of pairs) for (const h of [0.3, 0.8]) {
      again(ctx, 'water_gun');
      const B = place(ctx, b[0], b[1], b[2]), c = eye.on([b[0], b[1] + h, b[2]]), ray = eye.ray(c.yaw, c.pitch), alone = look(ctx, ray);
      if (alone.state !== 'target') continue;
      const A = place(ctx, a[0], a[1], a[2]), both = look(ctx, ray), tag = `${hero}, ${a} beside ${b}`;
      if (both.hitId !== B) continue; // the nearer one covers it
      // it has the same line; the shot still meets the nearer one when that stands in its way
      const hurt = shoot(ctx, ray).hurt;
      assert.ok(hurt.length > 0, `${tag}: the shot flies past both`);
      if (both.state === 'target') { n++; assert.ok(hurt.includes(B), tag); }
      else assert.ok(hurt.includes(A), `${tag}: ${both.state}`);
    }
  }
  disposeRun(ctx);
  assert.ok(n > 40, `${n} pairs with a free way`);
});

test('a rock under the crosshair keeps its own distance beside a near enemy', () => {
  const ctx = aimScene(BODIES[0], 'water_gun'), eye = new Eyepiece(ctx);
  for (const hero of BODIES) {
    become(ctx, hero); again(ctx, 'water_gun');
    spawnBody(ctx, 'boulder', 3.4, 9);
    const c = eye.on([3.4, 1, 9]), ray = eye.ray(c.yaw, c.pitch), alone = look(ctx, ray);
    assert.equal(alone.hitKind, SK.body);
    place(ctx, 0.4, 0, 3.5);
    const A = look(ctx, ray);
    assert.equal(A.hitKind, SK.body, hero);
    assert.ok(angle([A.ux, A.uy, A.uz], [alone.ux, alone.uy, alone.uz]) < 1.5, `${hero}: ${angle([A.ux, A.uy, A.uz], [alone.ux, alone.uy, alone.uz]).toFixed(2)}° off`);
  }
  disposeRun(ctx);
});

test('nothing follows an enemy: the aim point stays on the line, and a shot in the air keeps its course whatever moves near it', () => {
  const ctx = aimScene('hariyama', 'water_gun'), eye = new Eyepiece(ctx), e = place(ctx, 0, 0, 10), c = eye.on([1.6, 0.5, 10]);
  const out = freshAimState(), Pr = ctx.projectiles, dirs: number[][] = [];
  for (let k = 0; k < 240; k++) {
    moveTo(ctx, e, 1.6 * Math.sin(k / 20), k % 90 > 45 ? 1.5 : 0, 7 + 3 * Math.sin(k / 31));
    const ray = eye.ray(c.yaw + 0.2 * Math.sin(k / 17), c.pitch);
    const { t, off } = onLine(look(ctx, ray, out), ray);
    assert.ok(off < 1e-9 && t > 0, `tick ${k}: ${off}`);
  }
  again(ctx, 'water_gun');
  const f = place(ctx, 0, 0, 14), ray = eye.ray(c.yaw, c.pitch);
  for (let k = 0; k < 40; k++) {
    step(ctx, aimInput(ray, k ? 0 : BTN.basic));
    moveTo(ctx, f, 6 - 0.1 * k, 0, 14);
    for (let i = 0; i < Pr.hi; i++) if (Pr.alive[i]) { const v = Math.hypot(Pr.vx[i], Pr.vy[i], Pr.vz[i]); dirs.push([Pr.vx[i] / v, Pr.vy[i] / v, Pr.vz[i] / v]); }
  }
  assert.ok(dirs.length > 15);
  for (const d of dirs) for (let a = 0; a < 3; a++) assert.ok(Math.abs(d[a] - dirs[0][a]) < 1e-9, 'one course');
  disposeRun(ctx);
});

test('the testing panel has the switch, on as shipped, and off means what the crosshair rests on', () => {
  assert.equal(AIM_TRIAL.distance, true);
  assert.ok(AIM_ROWS.length >= 1);
  const ctx = aimScene('hariyama', 'water_gun'), eye = new Eyepiece(ctx), c = eye.on([1.5, 2.5, 8]), ray = eye.ray(c.yaw, c.pitch), open = look(ctx, ray);
  place(ctx, 0, 2, 8);
  assert.ok(look(ctx, ray).dist < open.dist - 1, 'on: the enemy\'s distance');
  ctx.rules.aim.distance.on = false;
  assert.equal(look(ctx, ray).dist, open.dist, 'off');
  disposeRun(ctx);
});
