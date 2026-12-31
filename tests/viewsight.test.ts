// The partner's eye (docs/WORLDGEN3D.md Q15c, CL-Q3, CL-Q7): where it is, its pull-backs, and the information gate that
// sees from it. Attacks no longer leave from it (TW4: they leave from the move's own origin, tests/attackaim.test.ts); the
// same pull-backs hold for that origin, so each scene checks both. The scenes on the eye launch and its line-of-sight check
// (CL-Q10, CL-Q11, CL-Q13, every body behind every rung, the replay twin) were retired with it (D8).
// X1b-1: every scene is a test map on the 3D stack (tests/fixtures/testmaps.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/nav';
import './setup/physics';
import { SPECIES } from '../src/rules/species';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { createRun, disposeRun } from '../src/sim/run';
import { spawnEnemy } from '../src/sim/enemies';
import { compileMove } from '../src/sim/moves';
import { checkAttack } from '../src/sim/attackcheck';
import { eyePoint, eyeSeesPoint, frameEye, resolveSpatial } from '../src/sim/aim';
import { worldOf } from '../src/sim/worldquery';
import { NO_INPUT, freshAimState, type InputFrame, type SimContext } from '../src/sim/types';
import { testMap, type Box } from './fixtures/testmaps';

type V3 = [number, number, number];

const medium = SPECIES.filter((s) => !s.wave && bodyOf(s).sizeClass === 'medium' && !bodyOf(s).authored && !s.flying).map((s) => s.id).sort()[0];

interface Scene { ctx: SimContext; P: V3 }
/** a run on a test map of `boxes` (tests/fixtures/testmaps.ts), the partner at the origin facing +z, its only move an
 *  Ember (a bolt, from the mouth) */
function scene(species: string, boxes: Box[] = []): Scene {
  const ctx = createRun({ seed: 1, species, ruleOverrides: { world: { map: testMap(boxes) } } as never });
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear(); ctx.zones.clear();
  const p = ctx.player;
  p.x = p.px = 0; p.z = p.pz = 0; p.y = p.py = 0; p.facing = 0;
  p.moves.length = 0;
  p.moves.push({ key: 'ember', level: 1, cd: 0, spec: compileMove(ctx.rules, 'ember') });
  ctx.grid.rebuild(ctx.enemies.hi, ctx.enemies.x, ctx.enemies.z, ctx.enemies.alive);
  return { ctx, P: [p.x, p.y, p.z] };
}
/** an enemy standing still whose hurt cylinder is centred at height `cy` above the ground at (x, z) */
function put(ctx: SimContext, x: number, z: number, cy: number): number {
  const E = ctx.enemies, e = spawnEnemy(ctx, medium, x, z);
  const hover = cy - E.tall[e] / 2;
  E.x[e] = E.px[e] = x; E.z[e] = E.pz[e] = z; E.y[e] = E.py[e] = hover; E.hover[e] = hover;
  E.spawnT[e] = 1; E.hp[e] = E.maxHp[e] = 1e6; E.speed[e] = 0; E.dmg[e] = 0;
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  return e;
}
/** the crosshair ray from `lens` through `at` */
function ray(lens: V3, at: V3): InputFrame['aim'] {
  const d = [at[0] - lens[0], at[1] - lens[1], at[2] - lens[2]], L = Math.hypot(d[0], d[1], d[2]);
  return { ox: lens[0], oy: lens[1], oz: lens[2], dx: d[0] / L, dy: d[1] / L, dz: d[2] / L };
}
const input = (aim: InputFrame['aim'], btn = 0): InputFrame => ({ ...NO_INPUT, btn, aim, aimDev: 'mouse' });

// ------------------------------------------------------------------------------------------------ CL-Q3: the pull-backs

test('CL-Q3 vertical pull-back: a Tiny under an overhang lower than its eye has its eye under the slab, and cannot see or shoot through it', () => {
  {
    // a slab whose underside is 0.25 m up over a 5 × 5 m patch around Tynamo (eye 0.33 m); its top 1.45 m (the tile
    // deck's was 0.85 m, which the kit refuses: within the Small class's heights)
    const { ctx, P } = scene('tynamo', [{ x0: -2.5, z0: -2.5, x1: 2.5, z1: 2.5, bottom: 0.25, top: 1.45 }]);
    const eye = anatomyOf(ctx.player.species, ctx.rules).eye.up;
    assert.ok(eye > 0.25, `Tynamo's eye ${eye} is above the underside`);
    const E = eyePoint(ctx, 0, 1);
    assert.ok(Math.abs(E.y - (0.25 - ctx.rules.aim.eyeGap)) < 1e-3, `the eye at ${E.y}, ${ctx.rules.aim.eyeGap} m under the slab`);
    assert.equal(worldOf(ctx).solidAt(E.x, E.y, E.z), 0, `the eye is not inside a solid`);
    // an enemy above the deck, 4 m ahead and 2.5 m up: the line from the eye climbs into the slab
    const e = put(ctx, P[0], P[2] + 4, 2.5);
    // (TW4: a lens low enough that the line goes on up past the enemy, so the attack climbs into the slab)
    ctx.input = input(ray([P[0] + 1.25, 2, P[2] - 4.5], [P[0], 2.5, P[2] + 4 - ctx.enemies.radius[e] + 0.02]));
    assert.equal(eyeSeesPoint(ctx, frameEye(ctx), ctx.enemies.x[e], 2.5, ctx.enemies.z[e]), false, `the eye does not see through the slab`);
    const out = freshAimState();
    resolveSpatial(ctx, ctx.player.moves[0].spec, out);
    assert.ok(Math.abs(out.oy - E.y) < 1e-9, 'the attack\'s origin is under the slab too, by the same rule');
    checkAttack(ctx, ctx.player.moves[0].spec, out);
    assert.equal(out.state, 'blocked', 'the slab is in the way');
    assert.notEqual(out.hitId, e, 'and the enemy it hides does not count');
    disposeRun(ctx);
  }
});

test('CL-Q3 wall pull-back and the ray heading: a wall between the axis and the eye puts the eye on the axis; a turn-and-shoot uses the crosshair\'s heading, not the facing', () => {
  {
    // Tauros (quadruped, footprint 0.66 m): its eye 0.59 m ahead reaches past a wall face 0.5 m ahead (a 1 m wall 3.70 m
    // high, 0.5 to 1.5 m ahead)
    const { ctx, P } = scene('tauros', [{ x0: -0.5, z0: 0.5, x1: 0.5, z1: 1.5, top: 3.7 }]);
    const an = anatomyOf(ctx.player.species, ctx.rules), foot = partnerFootprint(ctx.player.species, ctx.rules);
    assert.ok(an.eye.fwd > 0.5 && an.eye.fwd <= foot, `Tauros' eye ${an.eye.fwd} m ahead, within its footprint ${foot}`);
    const into = eyePoint(ctx, 0, 1);
    assert.ok(into.x === P[0] && into.z === P[2], `facing the wall, the eye is back on the axis`);
    const away = eyePoint(ctx, 0, -1);
    assert.ok(Math.abs(away.z - (P[2] - an.eye.fwd)) < 1e-9, `facing away, the eye is ${an.eye.fwd} m ahead`);
    // facing +z (the wall), the crosshair to +x: the eye goes along the ray's heading
    ctx.player.facing = 0;
    ctx.input = input(ray([P[0] - 4.5, 3, P[2]], [P[0] + 10, 1, P[2]]));
    const out = freshAimState();
    resolveSpatial(ctx, ctx.player.moves[0].spec, out);
    const m = Math.min(an.attacks.mouth.fwd, foot);
    assert.ok(Math.abs(out.ox - (P[0] + m)) < 1e-6 && Math.abs(out.oz - P[2]) < 1e-6, `the attack leaves ahead along the ray (${out.ox - P[0]}, ${out.oz - P[2]})`);
    // and the origin has the wall pull-back: aimed at the wall, it is back on the middle line
    ctx.input = input(ray([P[0], 3, P[2] - 4.5], [P[0], 1, P[2] + 10]));
    resolveSpatial(ctx, ctx.player.moves[0].spec, out);
    assert.ok(out.ox === P[0] && out.oz === P[2], `facing the wall, the attack leaves from the middle line (${out.ox}, ${out.oz})`);
    disposeRun(ctx);
  }
});

// ----------------------------------------------------------------------------- CL-Q7: the gate's eye is the shot's eye

test('CL-Q7: the information gate\'s eye goes along the crosshair\'s heading as an attack\'s origin does, at the neutral pitch and past the muzzle fade (80° down, 75° up)', () => {
  for (const deg of [-11, -80, 75]) {
    // Tauros (quadruped): its eye is 0.59 m ahead, so a heading rule that differs moves the point
    const { ctx, P } = scene('tauros');
    const a = deg * Math.PI / 180, d: V3 = [Math.cos(a) * 0.6, Math.sin(a), Math.cos(a) * 0.8];
    ctx.input = input({ ox: P[0] - 2, oy: 1.5, oz: P[2] - 3, dx: d[0], dy: d[1], dz: d[2] });
    const out = freshAimState();
    assert.ok(resolveSpatial(ctx, ctx.player.moves[0].spec, out), `${deg}°: a spatial aim`);
    const g = frameEye(ctx);
    const an = anatomyOf(ctx.player.species, ctx.rules), k = Math.min(an.attacks.mouth.fwd, partnerFootprint(ctx.player.species, ctx.rules)) / an.eye.fwd;
    assert.ok(Math.abs((g.x - P[0]) * k - (out.ox - P[0])) < 1e-9 && Math.abs((g.z - P[2]) * k - (out.oz - P[2])) < 1e-9, `${deg}°: gate eye (${g.x}, ${g.z}), origin (${out.ox}, ${out.oz})`);
    if (deg !== -11) assert.ok(Math.hypot(g.x - P[0], g.z - P[2]) < anatomyOf(ctx.player.species, ctx.rules).eye.fwd - 0.05, `${deg}°: past the fade the offset is shortened`);
    disposeRun(ctx);
  }
});
