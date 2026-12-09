// D51 (owner, 2026-12-07; task AC), rules.aim.crosshairLine: the player's aimed attacks fly along the crosshair's line,
// from where it passes the eye's plane, so a target the camera sees under the crosshair is hit, and nothing beyond a
// solid that the frame shows at the crosshair is (src/sim/aim.ts, "The crosshair's line"). Pinned on Rapier, the shipped
// engine, built from the tile adapter's model of a private flat world (as tests/viewsight.test.ts); the eye rule
// (rules.aim.viewSight alone) is the control. The drawn shot (render/shotdraw.ts) is checked on the same scenes.
//
// Cover is raised terrain (solid for shots and sight, not a prop: the camera never dissolves it). A low prop (a platform
// with no owning prop, role `cover`) is a prop the camera's lens passes and dissolves (rules/lenspasses.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { defaultRules } from '../src/rules/defaults';
import { SHIPPED_RULES } from '../src/rules/shipped';
import { BIOMES } from '../src/rules/stages';
import { SPECIES } from '../src/rules/species';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf } from '../src/rules/sizing';
import { World } from '../src/sim/world';
import { createRun, disposeRun, step } from '../src/sim/run';
import { spawnEnemy } from '../src/sim/enemies';
import { compileMove } from '../src/sim/moves';
import { SK } from '../src/sim/spatial';
import { eyePoint, resolveSpatial } from '../src/sim/aim';
import { worldOf } from '../src/sim/worldquery';
import { PK } from '../src/sim/pools';
import { BTN, NO_INPUT, freshAimState, type InputFrame, type SimContext, type SimEvent } from '../src/sim/types';
import { ShotDraw, easeWeight, mouthPoint } from '../src/render/shotdraw';
import { SHOT_LOOK } from '../src/rules/shotlook';

type V3 = [number, number, number];
type CastEv = Extract<SimEvent, { t: 'cast' }>;
/** the rule under test, and the eye rule it replaces for the player (the control) */
const LINE = { viewSight: true, crosshairLine: true }, EYE = { viewSight: true };

/** a private flat grass plain at height 0 on the run's own rules and physics bridge (so its queries are Rapier's), edited
 *  by `build` before any query */
function flatWorld(ctx: SimContext, build: (W: World) => void): World {
  const W = new World(ctx.rules, BIOMES.meadow, 5, ctx.physics);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: new Float32Array(n), wlevel: undefined };
  Object.assign(W, { map, over: map.over, voids: new Uint8Array(n), los: true });
  build(W);
  return W;
}
const K = (W: World, i: number, j: number) => j * W.w + i;
const C = (W: World, i: number) => i - W.half + 0.5;
const medium = SPECIES.filter((s) => !s.wave && bodyOf(s).sizeClass === 'medium' && !bodyOf(s).authored && !s.flying).map((s) => s.id).sort()[0];

interface Scene { ctx: SimContext; P: V3 }
/** a run on Rapier on a private flat world, the partner at the centre of tile (50, 50) facing +z, its only move `move` */
function scene(aim: object, build: (W: World) => void = () => {}, species = 'charmander', move = 'ember'): Scene {
  const ctx = createRun({ seed: 1, species, ruleOverrides: { aim, physics: { engine: 'rapier' } } as never });
  ctx.world = flatWorld(ctx, build);
  assert.ok(ctx.world.physics, 'the scene runs on Rapier');
  ctx.enemies.clear(); ctx.bodies.clear(); ctx.projectiles.clear(); ctx.zones.clear();
  const p = ctx.player, W = ctx.world;
  p.x = p.px = C(W, 50); p.z = p.pz = C(W, 50); p.y = p.py = 0; p.facing = 0;
  p.moves.length = 0;
  p.moves.push({ key: move, level: 1, cd: 0, spec: compileMove(ctx.rules, move) });
  ctx.grid.rebuild(ctx.enemies.hi, ctx.enemies.x, ctx.enemies.z, ctx.enemies.alive);
  return { ctx, P: [p.x, p.y, p.z] };
}
/** an enemy standing still whose hurt cylinder is centred `cy` m up at (x, z) */
function put(ctx: SimContext, x: number, z: number, cy: number): number {
  const E = ctx.enemies, e = spawnEnemy(ctx, medium, x, z);
  const hover = cy - E.tall[e] / 2;
  E.x[e] = E.px[e] = x; E.z[e] = E.pz[e] = z; E.y[e] = E.py[e] = hover; E.hover[e] = hover;
  E.spawnT[e] = 1; E.hp[e] = E.maxHp[e] = 1e6; E.speed[e] = 0; E.dmg[e] = 0;
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  return e;
}
function ray(lens: V3, at: V3): InputFrame['aim'] {
  const d = [at[0] - lens[0], at[1] - lens[1], at[2] - lens[2]], L = Math.hypot(d[0], d[1], d[2]);
  return { ox: lens[0], oy: lens[1], oz: lens[2], dx: d[0] / L, dy: d[1] / L, dz: d[2] / L };
}
const input = (aim: InputFrame['aim'], btn = 0): InputFrame => ({ ...NO_INPUT, btn, aim, aimDev: 'mouse' });

interface Shot { cast: CastEv; hud: boolean; events: SimEvent[]; hits: (e: number) => number }
/** press fire once with the crosshair ray `aim` and step until the cast has flown (`ticks`); `hud` is the HUD's blocked on
 *  the tick of the cast */
function fire(ctx: SimContext, aim: InputFrame['aim'], ticks = 90): Shot {
  const events: SimEvent[] = [];
  let cast: CastEv | undefined, hud = false;
  for (let k = 0; k < ticks; k++) {
    const ev = step(ctx, input(aim, k === 0 ? BTN.basic : 0));
    events.push(...ev);
    if (!cast) { cast = ev.find((v): v is CastEv => v.t === 'cast'); if (cast) hud = ctx.aim.blocked; }
  }
  assert.ok(cast?.o, 'a spatial cast');
  return { cast: cast!, hud, events, hits: (e) => events.filter((v) => v.t === 'hit' && v.enemy === e).length };
}

// ---------------------------------------------------------------------------------------------------------- the scenes

/** Charmander behind a wall's corner: the wall (3 m) runs 1.5 to 2.5 m ahead and ends 0.5 m to its right; a target 10 m
 *  ahead and 1.3 m to the right (Charmander's side offset, F132), the crosshair's line level at the eye's height from a
 *  lens 3 m behind on that side. The line passes 0.8 m clear of the corner; the line from the eye meets it */
function corner(aim: object, move = 'ember') {
  const s = scene(aim, (W) => { for (let i = 44; i <= 50; i++) W.map.elev[K(W, i, 52)] = 3; }, 'charmander', move);
  const { ctx, P } = s, eye = anatomyOf(ctx.player.species, ctx.rules).eye.up;
  const e = put(ctx, P[0] + 1.3, P[2] + 10, eye);
  return { ...s, e, aim: ray([P[0] + 1.3, eye, P[2] - 3], [P[0] + 1.3, eye, P[2] + 10 - ctx.enemies.radius[e] + 0.02]) };
}
/** a target 3 m up over a 2 m wall (taller than Charmander's eye, 0.81 m) 1.5 to 2.5 m ahead; a lens 4 m up behind */
function overWall(aim: object) {
  const s = scene(aim, (W) => { for (let i = 44; i <= 56; i++) W.map.elev[K(W, i, 52)] = 2; });
  const { ctx, P } = s;
  const e = put(ctx, P[0] + 1.3, P[2] + 10, 3);
  return { ...s, e, aim: ray([P[0] + 1.3, 4, P[2] - 4], [P[0] + 1.3, 3, P[2] + 10 - ctx.enemies.radius[e] + 0.02]) };
}
/** a 3 m solid (raised terrain, or with `prop` a low prop the lens passes) on tile (51, 48), 1.5 to 2.5 m behind the
 *  partner and 0.5 to 1.5 m to its right; the crosshair's line, level 1 m up from a lens 4 m behind, passes through it
 *  to a target 10 m ahead. The eye's plane is past the solid */
function lensSide(aim: object, prop: boolean) {
  const s = scene(aim, (W) => { if (prop) W.map.platform[K(W, 51, 48)] = 3; else W.map.elev[K(W, 51, 48)] = 3; });
  const { ctx, P } = s;
  const e = put(ctx, P[0] + 1, P[2] + 10, 1);
  return { ...s, e, aim: ray([P[0] + 1, 1, P[2] - 4], [P[0] + 1, 1, P[2] + 10 - ctx.enemies.radius[e] + 0.02]) };
}
/** CL-Q13's rock (tests/viewsight.test.ts): a block 3 m tall, 0.5 to 3.5 m to the right and 1.5 m behind to 2.5 m
 *  ahead; the crosshair's line from a lens above it passes the eye's plane inside it, then on to a target beyond it.
 *  With `prop` the block is a low prop the lens passes, so the line reaches the eye's plane inside it */
function inside(aim: object, prop: boolean) {
  const s = scene(aim, (W) => { for (let i = 51; i <= 53; i++) for (let j = 49; j <= 52; j++) if (prop) W.map.platform[K(W, i, j)] = 3; else W.map.elev[K(W, i, j)] = 3; });
  const { ctx, P } = s;
  const lens: V3 = [P[0] + 2, 4, P[2] - 4], G: V3 = [P[0] + 4, 0, P[2] + 10];
  const e = put(ctx, P[0] + 4.6, P[2] + 12, 0.5);
  return { ...s, e, lens, aim: ray(lens, G) };
}

// ------------------------------------------------------------------------------------------------------------ the rule

test('D51 corner: behind a wall\'s corner the crosshair\'s line is clear to the target and the shot lands; under the eye rule the same shot hits the corner', () => {
  for (const [rule, on] of [[LINE, true], [EYE, false]] as const) {
    const { ctx, e, aim } = corner(rule);
    const out = freshAimState();
    ctx.input = input(aim);
    resolveSpatial(ctx, ctx.player.moves[0].spec, out);
    assert.equal(out.hitKind, SK.enemy, 'the crosshair is on the target');
    const s = fire(ctx, aim), tag = on ? 'line' : 'eye';
    assert.equal(s.cast.o!.line === true, on, `${tag}: the cast reports the line rule`);
    assert.equal(s.cast.o!.blocked, !on, `${tag}: blocked ${s.cast.o!.blocked}`);
    assert.equal(s.hud, s.cast.o!.blocked, `${tag}: the HUD and the shot agree`);
    assert.equal(s.hits(e) > 0, on, `${tag}: ${s.hits(e)} hits`);
    disposeRun(ctx);
  }
});

test('D51 high target: a target over a wall taller than the eye is hit when the crosshair\'s line is clear; the eye rule meets the wall', () => {
  for (const [rule, on] of [[LINE, true], [EYE, false]] as const) {
    const { ctx, e, aim } = overWall(rule);
    const s = fire(ctx, aim), tag = on ? 'line' : 'eye';
    assert.equal(s.cast.o!.blocked, !on, `${tag}: blocked ${s.cast.o!.blocked}`);
    assert.equal(s.hud, s.cast.o!.blocked, `${tag}: the HUD and the shot agree`);
    assert.equal(s.hits(e) > 0, on, `${tag}: ${s.hits(e)} hits`);
    disposeRun(ctx);
  }
});

test('D51 the shot starts on the crosshair\'s line where it passes the eye\'s plane, and flies along the line', () => {
  const { ctx, P, aim } = corner(LINE);
  ctx.input = input(aim);
  const out = freshAimState();
  resolveSpatial(ctx, ctx.player.moves[0].spec, out);
  const E = eyePoint(ctx, 0, 1), t0 = (E.x - aim!.ox) * aim!.dx + (E.y - aim!.oy) * aim!.dy + (E.z - aim!.oz) * aim!.dz;
  assert.ok(out.line && !out.eye, 'the line rule');
  assert.ok(Math.hypot(out.ox - (aim!.ox + aim!.dx * t0), out.oy - (aim!.oy + aim!.dy * t0), out.oz - (aim!.oz + aim!.dz * t0)) < 1e-9, 'S on the line at the eye\'s plane');
  assert.ok(Math.abs(out.ox - (P[0] + 1.3)) < 1e-6, `1.3 m to the side (${out.ox - P[0]})`);
  assert.ok(out.ux === aim!.dx && out.uy === aim!.dy && out.uz === aim!.dz, 'the launch direction is the ray\'s');
  disposeRun(ctx);
});

test('D51 reverse: a solid the frame shows on the line between the lens and the eye\'s plane stops the shot; a prop the camera dissolves there does not', () => {
  for (const prop of [false, true]) {
    const { ctx, P, e, aim } = lensSide(LINE, prop), tag = prop ? 'prop' : 'solid';
    const s = fire(ctx, aim);
    if (!prop) {
      assert.ok(s.cast.o!.t[2] - P[2] < -1.4 && s.cast.o!.t[2] - P[2] > -2.6, `${tag}: the crosshair rests on the solid (${s.cast.o!.t[2] - P[2]} m)`);
      assert.equal(s.cast.o!.blocked, false, `${tag}: the shot reaches what the crosshair is on`);
      const end = s.events.find((v): v is Extract<SimEvent, { t: 'shotEnd' }> => v.t === 'shotEnd');
      assert.ok(end && end.why === 'world' && end.z - P[2] < -1.4, `${tag}: the shot ends on the solid (${end?.why} ${end && end.z - P[2]})`);
      assert.equal(s.hits(e), 0, `${tag}: nothing beyond it is hit`);
    } else {
      assert.equal(s.cast.o!.kind, SK.enemy, `${tag}: the crosshair passes the dissolved prop to the target`);
      assert.ok(s.hits(e) > 0, `${tag}: the shot lands`);
    }
    assert.equal(s.hud, s.cast.o!.blocked, `${tag}: the HUD and the shot agree`);
    disposeRun(ctx);
  }
});

test('D51 reverse: a crosshair trace that starts inside a merged box (I1a D6, F59) never lets the shot pass the box', () => {
  for (const prop of [false, true]) {
    const { ctx, P, e, lens } = inside(LINE, prop), tag = prop ? 'a prop the lens passes' : 'rock';
    const G: V3 = [P[0] + 4, 0, P[2] + 10];
    const S: V3 = [lens[0] + (G[0] - lens[0]) * (4 / 14), lens[1] + (G[1] - lens[1]) * (4 / 14), P[2]];
    assert.notEqual(worldOf(ctx).solidAt(S[0], S[1], S[2]), 0, `${tag}: the line passes the eye's plane inside the block`);
    const s = fire(ctx, ray(lens, G));
    for (const v of s.events) if (v.t === 'shotEnd') assert.ok(v.z - P[2] < 2.6, `${tag}: the shot ends inside the block (${v.why} at ${v.z - P[2]} m)`);
    assert.equal(s.hits(e), 0, `${tag}: the target beyond is not hit`);
    assert.equal(s.hud, s.cast.o!.blocked, `${tag}: the HUD and the shot agree`);
    if (prop) assert.ok(s.cast.o!.blocked, `${tag}: the aim point is beyond the box, so the HUD shows the shot blocked`);
    disposeRun(ctx);
  }
});

test('D51 every aimed attack takes the line: a bolt, an orb, a spread fan and a beam land past the corner', () => {
  for (const move of ['ember', 'shadow_ball', 'fan', 'ice_beam']) {
    const { ctx, e, aim } = corner(LINE, move === 'fan' ? 'ember' : move);
    if (move === 'fan') ctx.player.moves[0].spec = { ...ctx.player.moves[0].spec, count: 3 };
    const Pr = ctx.projectiles, starts: V3[] = [];
    const events: SimEvent[] = [];
    for (let k = 0; k < 90; k++) {
      events.push(...step(ctx, input(aim, k === 0 ? BTN.basic : 0)));
      if (!starts.length) for (let i = 0; i < Pr.hi; i++) if (Pr.alive[i] && Pr.kind[i] !== PK.hostile) starts.push([Pr.ox[i], Pr.oy[i], Pr.oz[i]]);
    }
    const cast = events.find((v): v is CastEv => v.t === 'cast')!;
    assert.ok(cast.o?.line, `${move}: a line cast`);
    assert.ok(events.some((v) => v.t === 'hit' && v.enemy === e), `${move}: it lands past the corner`);
    const S = cast.o!.o;
    if (move === 'ice_beam') {
      const b = events.find((v): v is Extract<SimEvent, { t: 'beam' }> => v.t === 'beam')!;
      assert.ok(Math.abs(b.x1 - S[0]) < 1e-9 && Math.abs(b.y1! - S[1]) < 1e-9 && Math.abs(b.z1 - S[2]) < 1e-9, 'the beam casts from S');
    } else {
      assert.equal(starts.length, move === 'fan' ? 3 : 1, `${move}: shots spawned`);
      for (const p of starts) assert.ok(Math.hypot(p[0] - S[0], p[1] - S[1], p[2] - S[2]) < 1e-5, `${move}: every shot starts at S`);
    }
    disposeRun(ctx);
  }
});

test('D51 the HUD and the shot never disagree: a body the shot\'s volume meets before the target turns the crosshair red, and the shot stops on it', () => {
  let blocked = 0, clear = 0;
  for (const near of [false, true]) {
    const { ctx, P, e, aim } = corner(LINE);
    ctx.player.moves[0].spec = { ...ctx.player.moves[0].spec, pierce: 0 };
    // a second body 5 m ahead, 0.4 m off the line: outside the crosshair's ray, inside the shot's volume (radius 0.4 m)
    const b = near ? put(ctx, P[0] + 1.3 + 0.4 + ctx.enemies.radius[e], P[2] + 5, anatomyOf(ctx.player.species, ctx.rules).eye.up) : -1;
    const s = fire(ctx, aim);
    assert.equal(s.cast.o!.kind, SK.enemy, 'the crosshair is on an enemy');
    assert.equal(s.hud, s.cast.o!.blocked, `near ${near}: HUD ${s.hud}, shot ${s.cast.o!.blocked}`);
    assert.equal(s.hits(e) > 0, !s.cast.o!.blocked, `near ${near}: blocked ${s.cast.o!.blocked}, ${s.hits(e)} hits on the target`);
    if (near) { assert.ok(s.cast.o!.blocked, 'the body in the way blocks'); assert.ok(s.hits(b) > 0, 'and takes the hit'); }
    if (s.cast.o!.blocked) blocked++; else clear++;
    disposeRun(ctx);
  }
  for (const [mk, name] of [[corner, 'corner'], [overWall, 'over the wall']] as const) for (const rule of [LINE, EYE]) {
    const { ctx, e, aim } = mk(rule);
    const s = fire(ctx, aim);
    assert.equal(s.hud, s.cast.o!.blocked, `${name}: the HUD and the shot agree`);
    assert.equal(s.hits(e) > 0, !s.cast.o!.blocked, `${name}: blocked ${s.cast.o!.blocked}, ${s.hits(e)} hits`);
    if (s.cast.o!.blocked) blocked++; else clear++;
    disposeRun(ctx);
  }
  assert.ok(blocked > 0 && clear > 0, `both outcomes (${blocked} blocked, ${clear} clear)`);
});

test('D51 is the shipped rule, and off by default (the tile game and the scenarios without the shipped rules keep theirs)', () => {
  assert.equal(SHIPPED_RULES.aim.crosshairLine, true);
  assert.equal(defaultRules.aim.crosshairLine, false);
  assert.equal(defaultRules.aim.worldRadius, 0, 'the shot meets the world where the crosshair\'s line does');
  assert.equal(defaultRules.aim.beamWorldRadius, 0);
});

// --------------------------------------------------------------------------------------------------------- the drawn shot

test('D51 the drawn shot: at the mouth on its first frame, eased onto the sim\'s path, and on it after the blend distance', () => {
  for (const species of ['charmander', 'onix']) {
    const { ctx, aim } = corner(LINE, 'ember');
    if (species !== 'charmander') { disposeRun(ctx); }
    const run = species === 'charmander' ? ctx : scene(LINE, () => {}, species).ctx;
    const P = run.player, eyeUp = anatomyOf(P.species, run.rules).eye.up;
    const a = species === 'charmander' ? aim : ray([P.x + 3.5, eyeUp, P.z - 6], [P.x + 3.5, eyeUp, P.z + 20]);
    const draw = new ShotDraw(SHOT_LOOK.blend), Pr = run.projectiles, at: V3 = [0, 0, 0];
    let first: V3 | null = null, mouth: V3 | null = null, cast: CastEv | undefined, after = 0, before = 0;
    for (let k = 0; k < 40; k++) {
      const ev = step(run, input(a, k === 0 ? BTN.basic : 0));
      for (const v of ev) if (v.t === 'cast') { draw.cast(run, v); cast = v; mouth = mouthPoint(run, 0, 1); }
      draw.frame(run);
      for (let i = 0; i < Pr.hi; i++) {
        if (!Pr.alive[i] || Pr.kind[i] === PK.hostile) continue;
        draw.at(run, i, at);
        const flown = Math.hypot(Pr.x[i] - Pr.ox[i], Pr.y[i] - Pr.oy[i], Pr.z[i] - Pr.oz[i]);
        if (!first) { first = [at[0], at[1], at[2]]; continue; }
        const off = Math.hypot(at[0] - Pr.x[i], at[1] - Pr.y[i], at[2] - Pr.z[i]);
        if (flown > SHOT_LOOK.blend + 26 / 60 + 1e-6) { assert.equal(off, 0, `${species}: past the blend the drawn shot is the sim's (${flown} m)`); after++; }
        else before++;
      }
    }
    assert.ok(cast?.o?.line && first && mouth, `${species}: a line shot was drawn`);
    assert.ok(Math.hypot(first![0] - mouth![0], first![1] - mouth![1], first![2] - mouth![2]) < 1e-6, `${species}: its first frame is at the mouth`);
    const m = anatomyOf(P.species, run.rules).attacks.mouth;
    assert.ok(Math.abs(mouth![1] - (P.y + m.up)) < 1e-9, `${species}: the mouth is the anatomy table's`);
    assert.ok(after > 0, `${species}: frames past the blend (${after}, eased ${before})`);
    disposeRun(run);
  }
});

test('D51 the drawn beam starts at the mouth and joins the sim\'s line within the blend distance', () => {
  const { ctx, aim } = corner(LINE, 'ice_beam');
  const ev: SimEvent[] = [];
  for (let k = 0; k < 30 && !ev.some((v) => v.t === 'beam'); k++) ev.push(...step(ctx, input(aim, k === 0 ? BTN.basic : 0)));
  const b = ev.find((v): v is Extract<SimEvent, { t: 'beam' }> => v.t === 'beam')!;
  const pts = new ShotDraw(SHOT_LOOK.blend).beam(ctx, b), mouth = mouthPoint(ctx, 0, 1);
  assert.ok(Math.hypot(pts[0][0] - mouth[0], pts[0][1] - mouth[1], pts[0][2] - mouth[2]) < 1e-9, 'the beam is drawn from the mouth');
  const join = pts[SHOT_LOOK.beamPieces], d = Math.hypot(b.x2 - b.x1, b.y2! - b.y1!, b.z2 - b.z1);
  const want = [b.x1 + ((b.x2 - b.x1) / d) * SHOT_LOOK.blend, b.y1! + ((b.y2! - b.y1!) / d) * SHOT_LOOK.blend, b.z1 + ((b.z2 - b.z1) / d) * SHOT_LOOK.blend];
  assert.ok(Math.hypot(join[0] - want[0], join[1] - want[1], join[2] - want[2]) < 1e-9, 'it is on the sim\'s line at the blend distance');
  assert.deepEqual(pts[pts.length - 1], [b.x2, b.y2, b.z2], 'and ends where the sim\'s beam ended');
  assert.equal(easeWeight(0), 1); assert.equal(easeWeight(1), 0); assert.equal(easeWeight(2), 0);
  disposeRun(ctx);
});
