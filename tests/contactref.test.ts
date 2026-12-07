// The reference pin of Pokémon collision's detection (task PC-P, docs/tasks/PC-P.md Scope item 7; the owner's D49: "Do
// not sacrifice collision accuracy, gameplay consistency, physical presence, or competitive fairness for performance").
// An invariant: the detection the game runs (the broad phase's grid walk, sim/broadphase.ts, and the detection's
// shortcuts, sim/contacts.ts) finds the same contacts as the reference, every body against every body with no shortcut.
// Seeded crowd scenes on the 3D range are stepped in lockstep both ways; every tick the contacts the response table
// answered (who met whom, in which context, where, with what shove) and the state hash must be the same. No speed-up may
// change who touches whom, when or where.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { BTN, NO_INPUT, type InputFrame, type SimContext } from '../src/sim/types';
import { spawnEnemy } from '../src/sim/enemies';
import { stateHash } from '../src/sim/checksum';
import { NEAR_REFERENCE } from '../src/sim/broadphase';
import { addCrowd } from '../scripts/lib/crowd';

const MESH = { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'range' } };

/** the contacts of the last step, as the response table answered them */
const contacts = (ctx: SimContext) => (ctx.events as { t: string }[]).filter((e) => e.t === 'contact').map((e) => JSON.stringify(e)).join(' ');

interface Scene {
  name: string;
  species: string;
  ticks: number;
  /** puts the scene down after the run is created (both runs get the same calls) */
  setup: (ctx: SimContext) => void;
  input: (ctx: SimContext, t: number) => InputFrame;
}

/** steps the scene with the game's detection and with the reference in lockstep; returns what they did */
function lockstep(s: Scene) {
  const make = () => {
    const ctx = createRun({ mode: RANGE, seed: 7, species: s.species, ruleOverrides: MESH as never });
    for (let t = 0; t < 30; t++) step(ctx, NO_INPUT);
    s.setup(ctx);
    return ctx;
  };
  const game = make(), ref = (NEAR_REFERENCE.on = true, make());
  NEAR_REFERENCE.on = false;
  let met = 0;
  try {
    for (let t = 0; t < s.ticks; t++) {
      NEAR_REFERENCE.on = false; step(game, s.input(game, t));
      NEAR_REFERENCE.on = true; step(ref, s.input(ref, t));
      NEAR_REFERENCE.on = false;
      const a = contacts(game), b = contacts(ref);
      assert.equal(a, b, `${s.name}: tick ${t}: the contacts differ from the reference's`);
      if (t % 30 === 0 || a) assert.equal(stateHash(game), stateHash(ref), `${s.name}: tick ${t}: the state differs from the reference's`);
      if (a) met++;
    }
    assert.equal(stateHash(game), stateHash(ref), `${s.name}: the end state differs from the reference's`);
    return { met, game: { ...game.contactStats }, ref: { ...ref.contactStats } };
  } finally { NEAR_REFERENCE.on = false; disposeRun(game); disposeRun(ref); }
}

test('reference pin: a crowd of 120 piling onto a standing player meets the same Pokémon, at the same moment and place, as every body against every body', () => {
  const r = lockstep({
    name: 'crowd 120', species: 'tauros', ticks: 900,
    setup: (ctx) => addCrowd(ctx, 120, { perTick: 4 }),
    input: () => NO_INPUT,
  });
  assert.ok(r.met > 100, `contacts on ${r.met} ticks`);
  assert.ok(r.game.shortcuts > 0, `the teammate shortcut ran (${r.game.shortcuts} moves)`);
  assert.equal(r.ref.shortcuts, 0, 'the reference takes no shortcut');
  assert.ok(r.game.candidates < r.ref.candidates, `the grid hands back fewer bodies (${r.game.candidates} against ${r.ref.candidates})`);
});

test('reference pin: Tackles into a packed crowd while it closes in (shoves, stops, knocked bodies blocking) find the same contacts', () => {
  const r = lockstep({
    name: 'tackles', species: 'tauros', ticks: 900,
    setup: (ctx) => {
      const P = ctx.player;
      for (let k = 0; k < 24; k++) {
        const i = spawnEnemy(ctx, k % 3 === 0 ? 'geodude' : 'rattata', P.x + ((k % 6) - 2.5) * 0.9, P.z - 3 - Math.floor(k / 6) * 0.9);
        if (i >= 0) ctx.enemies.dmg[i] = 0;
      }
      addCrowd(ctx, 60, { perTick: 2 });
    },
    // a Tackle every second at the nearest Pokémon, turning slowly
    input: (ctx, t) => {
      const E = ctx.enemies, P = ctx.player;
      let best = -1, bd = Infinity;
      for (let i = 0; i < E.hi; i++) if (E.alive[i]) { const d = (E.x[i] - P.x) ** 2 + (E.z[i] - P.z) ** 2; if (d < bd) { bd = d; best = i; } }
      const k = t % 60, aim = best >= 0 ? { aimX: E.x[best], aimZ: E.z[best] } : {};
      return { ...NO_INPUT, ...aim, btn: k < 4 ? BTN.basic : 0, press: k === 0 ? BTN.basic : 0, mx: Math.sin(t * 0.01) * 0.3 };
    },
  });
  assert.ok(r.met > 50, `contacts on ${r.met} ticks`);
  assert.ok(r.game.shoves > 0 && r.game.stops > 0, `Tackles shoved and stopped (${r.game.shoves} shoves)`);
});

test('reference pin: enemy chargers into a heavy player inside a crowd (bounces) find the same contacts', () => {
  const r = lockstep({
    name: 'chargers', species: 'snorlax', ticks: 900,
    setup: (ctx) => {
      const P = ctx.player;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const i = spawnEnemy(ctx, 'pikachu', P.x + Math.cos(a) * 7, P.z + Math.sin(a) * 7);
        if (i >= 0) ctx.enemies.dmg[i] = 0;
      }
      addCrowd(ctx, 50, { perTick: 2 });
    },
    input: (_ctx, t) => ({ ...NO_INPUT, mx: Math.sin(t * 0.02), mz: Math.cos(t * 0.013) }),
  });
  assert.ok(r.met > 50, `contacts on ${r.met} ticks`);
  assert.ok(r.game.bounces > 0, `chargers bounced (${r.game.bounces})`);
});
