// Every particle a frame makes is made on the sim's clock, the clock the particles age on (task QM8, docs/LOAD_AUDIT.md
// finding 13). A frame without sim time (a pause, the end screen) used to make particles that never aged: a pause
// climbed to the 2,500 limit, drew them all every frame, and burst on resume. The real frame model runs here with each
// source on its own, so a source that goes back to the frame's own clock fails by name.
import { pageCanvas } from './setup/canvas';
import './setup/physics';
import './setup/nav';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer';
import { createRun, disposeRun, step } from '../src/sim/run';
import { spawnBody } from '../src/sim/bodies';
import { CS } from '../src/sim/cells';
import { worldOf } from '../src/sim/worldquery';
import { pinchActive } from '../src/sim/combat';
import { PK, ZK } from '../src/sim/pools';
import { ELEMENTS } from '../src/rules/elements';
import { BIOMES } from '../src/rules/stages';
import type { SimContext, SimEvent } from '../src/sim/types';
import { testMap } from './fixtures/testmaps';

const DT = 1 / 60;
const MAP = testMap([], 24);

/** the pools' cells round the player: `fill` sets one field of each */
function cells(ctx: SimContext, fill: (k: number) => void) {
  const C = worldOf(ctx).cells, P = ctx.player;
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const k = C.tile(P.x + i, P.z + j); C.set(k, C.state[k], 100); fill(k); }
}
const biome = (ctx: SimContext, particles: string) => {
  const b = Object.values(BIOMES).find((q) => q.particles === particles);
  assert.ok(b, `a biome with ${particles}`);
  Object.defineProperty(ctx.world, 'biome', { value: b });
};

/** every source of particles a drawn frame has (src/render/renderer.ts fill3), each alone on an empty field */
const SOURCES: Record<string, (ctx: SimContext, r: Renderer) => void> = {
  'rain': (ctx) => { ctx.weather.element = 'tide'; ctx.weather.t = 100; },
  'petals in the air': (ctx) => biome(ctx, 'petals'),
  'embers in the air': (ctx) => biome(ctx, 'embers'),
  'snow in the air': (ctx) => biome(ctx, 'snow'),
  'motes in the air': (ctx) => biome(ctx, 'motes'),
  'burning ground': (ctx) => cells(ctx, (k) => { worldOf(ctx).cells.state[k] = CS.burning; }),
  'charged ground': (ctx) => cells(ctx, (k) => { worldOf(ctx).cells.charge[k] = 100; }),
  'steaming ground': (ctx) => cells(ctx, (k) => { worldOf(ctx).cells.steam[k] = 100; }),
  'a steam cloud': (ctx) => {
    const Z = ctx.zones, i = Z.spawn(), P = ctx.player;
    Z.kind[i] = ZK.steam; Z.x[i] = P.x + 3; Z.z[i] = P.z; Z.radius[i] = 3; Z.life[i] = Z.maxLife[i] = 100;
  },
  'a projectile\'s trail': (ctx) => {
    const Pr = ctx.projectiles, i = Pr.spawn(), P = ctx.player;
    Pr.kind[i] = PK.straight; Pr.element[i] = ELEMENTS.indexOf('blaze'); Pr.radius[i] = 0.3; Pr.life[i] = Pr.maxLife[i] = 100;
    Pr.x[i] = Pr.ox[i] = P.x; Pr.z[i] = Pr.oz[i] = P.z - 4; Pr.y[i] = P.y + 1; Pr.vz[i] = -20;
  },
  'a rolling body\'s dust': (ctx) => { const P = ctx.player; assert.ok(spawnBody(ctx, 'boulder', P.x, P.z - 4, 0, -8) >= 0); },
  'the spark under a charged stone': (ctx, r) => {
    Object.defineProperty(ctx.world, 'biome', { value: { ...ctx.world.biome, id: 'chargestone' } });
    const P = ctx.player, has = r.px.fxAtlas.has.bind(r.px.fxAtlas); // the location's own stone, which the page loads as art
    r.px.fxAtlas.has = (k: string) => k === 'bodyBoulder.chargestone' || has(k);
    for (const x of [-3, 0, 3]) assert.ok(spawnBody(ctx, 'boulder', P.x + x, P.z - 4, 0, 0) >= 0);
  },
  'the low-health aura': (ctx) => { ctx.player.hp = 1; assert.ok(pinchActive(ctx), 'the partner\'s ability is on at low health'); },
};

function stage(setup: (ctx: SimContext, r: Renderer) => void) {
  const ctx = createRun({ species: 'charmander', seed: 7, ruleOverrides: { world: { map: MAP } } as never });
  // the open field has no air particles of its own, so each source is alone
  Object.defineProperty(ctx.world, 'biome', { value: { ...ctx.world.biome, particles: null }, configurable: true, writable: true });
  const r = new Renderer(pageCanvas());
  setup(ctx, r);
  r.width = 1280; r.height = 720;
  r.setStage(ctx);
  return { ctx, r };
}

for (const [name, setup] of Object.entries(SOURCES)) {
  test(`${name}: made with sim time, never without it`, () => {
    const { ctx, r } = stage(setup);
    try {
      // 20 s of a pause as the page draws it live: the frame's own time runs, the sim's does not
      for (let f = 0; f < 1200; f++) r.render(ctx, 1, DT, 0);
      assert.equal(r.px.parts.length, 0, 'a frame without sim time makes none');
      let most = 0;
      for (let f = 0; f < 240; f++) { r.render(ctx, 1, DT, DT); most = Math.max(most, r.px.parts.length); }
      assert.ok(most > 0, 'the source is on: play makes them');
      // they are held through the next pause, not added to and not lost
      const held = r.px.parts.length, lives = r.px.parts.map((p) => p.life);
      for (let f = 0; f < 600; f++) r.render(ctx, 1, DT, 0);
      assert.equal(r.px.parts.length, held);
      assert.deepEqual(r.px.parts.map((p) => p.life), lives, 'none ages in a pause');
      // and the first frame after it makes at most a frame's worth, not the pause's
      r.render(ctx, 1, DT, DT);
      assert.ok(r.px.parts.length <= held + 24, `${r.px.parts.length} after the first frame, ${held} before`);
    } finally { disposeRun(ctx); }
  });
}

test('play makes them on the frame\'s own time, a hit stop\'s slowed frames too', () => {
  const { ctx, r } = stage(SOURCES['the low-health aura']);
  try {
    let made = 0; const spawn = r.px.spawn.bind(r.px);
    r.px.spawn = ((...a: Parameters<typeof spawn>) => { made++; spawn(...a); }) as typeof spawn;
    for (let f = 0; f < 600; f++) r.render(ctx, 1, DT, DT * ctx.rules.sim.hitstopScale);
    assert.ok(made > 80, `${made} in 10 s at 14 a second`); // on the slowed clock it would be about 11
  } finally { disposeRun(ctx); }
});

test('an effect of a tick is always made: events are handled between frames', () => {
  const { ctx, r } = stage(() => {});
  try {
    r.render(ctx, 1, DT, 0); // a frame without sim time, as a frame between two ticks can be
    const P = ctx.player;
    r.handleEvents(ctx, [{ t: 'tag' } as unknown as SimEvent]);
    assert.ok(r.px.parts.length > 0, 'the swap puff');
    assert.ok(P.hp > 0);
  } finally { disposeRun(ctx); }
});

test('a pause leaves the sim\'s state alone, and play goes on from it', () => {
  const { ctx, r } = stage(SOURCES['burning ground']);
  try {
    step(ctx);
    const tick = ctx.tick, hp = ctx.player.hp;
    for (let f = 0; f < 300; f++) r.render(ctx, 1, DT, 0);
    assert.equal(ctx.tick, tick); assert.equal(ctx.player.hp, hp);
  } finally { disposeRun(ctx); }
});
