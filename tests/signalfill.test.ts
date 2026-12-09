// The 3D view's signals from sim state (task I2c; render/signalfill.ts): what reaches a renderer respects the
// information gate (CL-Q7; owner 2026-12-02 answer 1), and nothing reveals an enemy because it is near (answer 2). An
// information-leak check: a gated enemy's marks are never packed, so no renderer can draw them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, step } from '../src/sim/run';
import { NO_INPUT } from '../src/sim/types';
import { RANGE } from '../src/mods';
import { spawnEnemy } from '../src/sim/enemies';
import { ROLE } from '../src/sim/pools';
import { SignalList, damageText, fillSignals, gatedVis, faintShare, hitFeedbackShown, latchShare, markShown, reactionShown, type EnemyMark, type SignalInputs } from '../src/render/signalfill';
import { SHAPES, SIGNALS, SIGNAL_KINDS, SIGNAL_STRIDE } from '../src/rules/signals';

function run() {
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'charmander', ruleOverrides: { worldgen: { arena: 'range' } } as never });
  step(ctx, NO_INPUT);
  const P = ctx.player;
  const a = spawnEnemy(ctx, 'rattata', P.x + 3, P.z - 6, ROLE.raider);
  const b = spawnEnemy(ctx, 'sandshrew', P.x - 3, P.z - 8, ROLE.raider);
  return { ctx, a, b };
}
const inputs = (ctx: ReturnType<typeof run>['ctx'], gate: Float32Array | null, extra: Partial<SignalInputs> = {}): SignalInputs => ({
  gate, alpha: 1, px: ctx.player.x, py: ctx.player.y, pz: ctx.player.z, height: (x, z, r) => ctx.world.height(x, z, r),
  transients: [], cx: ctx.player.x, cz: ctx.player.z, ...extra,
});

test('a Raider the eye does not see packs no tag; one it sees packs its tag at its share', () => {
  const { ctx, a, b } = run();
  const out = new SignalList(), gate = new Float32Array(ctx.enemies.hi + 4);
  fillSignals(ctx, inputs(ctx, gate), out);
  assert.equal(out.kinds.get('raider') ?? 0, 0, 'both hidden: no tag reaches the renderer');
  gate[a] = 1; gate[b] = 0.4;
  fillSignals(ctx, inputs(ctx, gate), out);
  assert.equal(out.kinds.get('raider'), 2);
  // the share rides in the instance's vis slot (fades with the body over the gate's 0.1 s)
  const vis: number[] = [];
  for (let i = 0; i < out.count; i++) if (out.data[i * SIGNAL_STRIDE + 4] === 5 /* tag */) vis.push(out.data[i * SIGNAL_STRIDE + 10]);
  assert.deepEqual(vis.sort(), [0.4000000059604645, 1]);
});

test('attack warnings and attacks aimed at the player are never gated (CL-Q7)', () => {
  const { ctx } = run();
  const out = new SignalList(), gate = new Float32Array(ctx.enemies.hi + 4); // every enemy hidden
  const P = ctx.player;
  fillSignals(ctx, inputs(ctx, gate, { transients: [{ kind: 'telegraph', variant: 'area', x: P.x, z: P.z - 3, r: 2, life: 1, max: 2 }, { kind: 'telegraph', variant: 'line', x: P.x, z: P.z - 5, r: 0.6, len: 4, rot: 0, life: 1, max: 2 }] }), out);
  assert.equal(out.kinds.get('telegraph'), 2);
  for (const k of ['telegraph', 'incoming'] as const) assert.equal(gatedVis(k, 0), 1);
  assert.equal(out.kinds.get('own-marker'), 2, 'the ring and its facing pip');
});

test('hit feedback on an enemy the eye does not see is not shown; numbers carry a non-colour variant', () => {
  const g = new Float32Array([0, 1, 0.49, 0.5]);
  assert.equal(hitFeedbackShown(g, 0), false);
  assert.equal(hitFeedbackShown(g, 1), true);
  assert.equal(hitFeedbackShown(g, 2), false);
  assert.equal(hitFeedbackShown(g, 3), true);
  assert.equal(hitFeedbackShown(null, 0), true, 'no gate (the tile game): every enemy is seen');
  assert.deepEqual(damageText(12.4, true, 1), { text: '12!', scale: 1.3, variant: 'crit' });
  assert.deepEqual(damageText(8, false, 2), { text: '8+', scale: 1.15, variant: 'super' });
  assert.deepEqual(damageText(3, false, 0.5), { text: '(3)', scale: 0.85, variant: 'resisted' });
  assert.equal(damageText(0.2, false, 1).text, '1');
});

test('no signal reveals an enemy by nearness alone (owner, 2026-12-02): every gated kind is "hidden by the world"', () => {
  // the kinds packed for an enemy (raider, damage) are the gated ones; nothing packs per nearby enemy otherwise
  const { ctx } = run();
  const out = new SignalList();
  fillSignals(ctx, inputs(ctx, new Float32Array(ctx.enemies.hi + 4)), out);
  const perEnemy = [...out.kinds.keys()].filter((k) => SIGNALS[k].side === 'hostile' && SIGNALS[k].occlusion === 'always');
  assert.deepEqual(perEnemy, [], 'with no attack in flight, no hostile mark reaches the renderer while every enemy is hidden');
  assert.ok(SIGNAL_KINDS.every((k) => SIGNALS[k].side !== 'hostile' || k === 'telegraph' || k === 'incoming' || SIGNALS[k].occlusion === 'world'));
});

test('the list packs the registry: every packed instance names a kind trait set and grows past its first size', () => {
  const { ctx } = run();
  const out = new SignalList(), P = ctx.player;
  const many = Array.from({ length: 200 }, (_, i) => ({ kind: 'telegraph' as const, variant: 'area' as const, x: P.x + (i % 20), z: P.z - (i / 20), r: 1, life: 1, max: 2 }));
  fillSignals(ctx, inputs(ctx, null, { transients: many }), out);
  assert.ok(out.count >= 200);
  assert.ok(out.data.length >= out.count * SIGNAL_STRIDE);
});

test('a number keeps the share its enemy had alive: the killing blow shows on a seen enemy, never on a hidden one', () => {
  // the hit and the faint land in one tick: the number is made with the share of the frame before (render/renderer.ts)
  const alive = new Uint8Array([1, 1]), vis = new Float32Array([1, 0]);
  const seen: EnemyMark = { slot: 0, share: vis[0] }, hidden: EnemyMark = { slot: 1, share: vis[1] };
  alive[0] = 0; alive[1] = 0; vis[0] = 0; vis[1] = 0; // the gate zeroes dead slots on its next update
  latchShare(seen, alive, vis); latchShare(hidden, alive, vis);
  assert.equal(markShown(seen), true, 'the killing blow on a seen enemy stays');
  assert.equal(markShown(hidden), false, 'a hidden enemy\'s number never shows');
  assert.equal(seen.slot, undefined, 'the dead slot is let go');
  // the slot is reused by a hidden enemy: the old number does not follow it
  alive[0] = 1; vis[0] = 0;
  latchShare(seen, alive, vis);
  assert.equal(markShown(seen), true);
  // while its enemy lives, the number follows it out of sight
  const live: EnemyMark = { slot: 0, share: 1 };
  latchShare(live, alive, vis);
  assert.equal(markShown(live), false);
  assert.equal(markShown({}), true, 'a mark on no enemy is always drawn');
});

test('a reaction on enemies the eye does not see shows nothing; near the player or on bare ground it shows', () => {
  const { ctx, a, b } = run();
  const E = ctx.enemies, gate = new Float32Array(E.hi + 4), P = ctx.player;
  assert.equal(reactionShown(ctx, gate, E.x[a], E.z[a], 1), false, 'on a hidden enemy');
  gate[a] = 1;
  assert.equal(reactionShown(ctx, gate, E.x[a], E.z[a], 1), true, 'on a seen enemy');
  void b;
  assert.equal(reactionShown(ctx, new Float32Array(E.hi + 4), P.x, P.z, 1), true, 'on the player');
  assert.equal(reactionShown(ctx, new Float32Array(E.hi + 4), P.x + 30, P.z + 30, 0.5), true, 'on bare ground');
  assert.equal(reactionShown(ctx, null, E.x[a], E.z[a], 1), true, 'no gate: the tile game');
});

test('a faint the eye does not see shows nothing: the dead slot at the kill\'s position gives its share', () => {
  const E = { hi: 3, alive: [1, 0, 0], x: [0, 5, 9], z: [0, 5, 9] };
  assert.equal(faintShare(E, [1, 0, 1], 5, 5), 0, 'a hidden enemy\'s faint is not shown');
  assert.equal(faintShare(E, [1, 0, 1], 9, 9), 1, 'a seen enemy\'s faint is shown');
  assert.equal(faintShare(E, [0, 0, 0], 0, 0), 1, 'a live slot at the position is not the fainted one');
  assert.equal(faintShare(E, [0, 0, 0], 3, 3), 1, 'no dead slot there (reused): shown, as recorded');
  assert.equal(faintShare(E, null, 5, 5), 1, 'no gate: the tile game');
});

test('AR: while the player aims, the 3D view packs no aim preview (owner, 2026-12-02: no ground targeting indicator)', () => {
  // conventional third-person aiming: no circle at the ground point, no marker where a shot stops, no dots along its
  // line. The crosshair alone carries clear, blocked and far (ui/reticle.ts)
  assert.ok(!(SIGNAL_KINDS as readonly string[]).includes('aim'), 'the registry has no aim kind');
  const { ctx, a } = run();
  const P = ctx.player, E = ctx.enemies;
  // a crosshair ray from a lens behind and above the Pokémon, through the Rattata's centre, with the primary held
  const eye = [P.x, P.y + 2, P.z + 4.5], at = [E.x[a], E.y[a] + E.tall[a] / 2, E.z[a]];
  const d = at.map((v, k) => v - eye[k]), L = Math.hypot(d[0], d[1], d[2]);
  step(ctx, { ...NO_INPUT, aim: { ox: eye[0], oy: eye[1], oz: eye[2], dx: d[0] / L, dy: d[1] / L, dz: d[2] / L } });
  assert.ok(ctx.aim.on && ctx.aim.dist > 0, 'the sim resolved the spatial aim this tick: the player is aiming');
  const RETICLE = SHAPES.indexOf('reticle');
  const packed = (out: SignalList) => Array.from(out.data.subarray(0, out.count * SIGNAL_STRIDE));
  const idle = new SignalList(), aimed = new SignalList();
  const on = { ...ctx.aim };
  ctx.aim.on = false;
  fillSignals(ctx, inputs(ctx, null), idle);
  for (const blocked of [false, true]) {
    Object.assign(ctx.aim, on, blocked ? { blocked: true, bx: P.x, by: P.y + 0.5, bz: P.z - 2 } : {});
    fillSignals(ctx, inputs(ctx, null), aimed);
    for (let i = 0; i < aimed.count; i++) assert.notEqual(aimed.data[i * SIGNAL_STRIDE + 4], RETICLE, `instance ${i} is a reticle (blocked ${blocked})`);
    assert.deepEqual(packed(aimed), packed(idle), `aiming (blocked ${blocked}) packs exactly what not aiming packs`);
  }
});
