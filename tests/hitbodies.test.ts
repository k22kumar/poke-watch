// The hit bodies (task HB2; docs/SIZING.md "The hit body"). The table: it fits the art it was made from, keeps its format, and meets the
// marks or says why not. The simulation: who has pieces, what moves them, and what does not. That every attack and the crosshair
// agree on them: tests/hitbodyaims.test.ts.
import './setup/physics';
import './setup/nav';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frameAt, DIRS } from '../src/assets/art';
import { CLIP_TIMES, HIT_ART, HIT_BODIES } from '../src/content/hitbodies';
import { LEAN_FROM } from '../src/render/framing';
import { defaultRules } from '../src/rules/defaults';
import { FIXED, HIT_FIXES, SPRITE_ART, hitBodyRow, pictureAt, type HitBodyRow, type HitShape } from '../src/rules/hitbodies';
import { HIT_TRIAL, hitRows, hitTrialFrom } from '../src/rules/hittrial';
import { SPECIES, SPECIES_BY_ID } from '../src/rules/species';
import { shootHostile } from '../src/sim/enemies';
import { CYL, PIECE, areaTouches, bodyFrom, enemyPicture, hitReach, loadBody, ownPicture } from '../src/sim/hitbody';
import { disposeRun, step } from '../src/sim/run';
import { NO_INPUT } from '../src/sim/types';
import { SK } from '../src/world/sight';
import { MOST, REASONS, UNDER, artPrint, basic, bodiesOf, costOf, fitJob, picturesOf, reachOfPictures, reportOf, tidy } from '../scripts/lib/hitfit';
import { spriteOutline } from '../scripts/lib/silhouette';
import { again, aimScene, statue } from './fixtures/aimscene';

const TRIAL = defaultRules.hitBody.trial, SHAPES: HitShape[] = ['today', 'fixed', 'moving'];

test('the table was made from the art in the repo: after an art change run scripts/hitfit.ts --write and look at tools/hitsheet.ts', () => {
  assert.equal(HIT_ART, artPrint());
  assert.deepEqual(Object.keys(CLIP_TIMES).sort(), SPECIES.map((s) => s.id).filter((id) => spriteOutline(id)).sort());
  assert.deepEqual(Object.keys(HIT_BODIES).sort(), [...TRIAL].sort());
});

test('a row holds one to four pieces in plain numbers, with a place for every picture, or one for all of them', () => {
  const rows: [string, HitBodyRow][] = [...Object.entries(HIT_BODIES), ...Object.entries(FIXED), ...Object.entries(HIT_FIXES).map(([id, f]) => [id, f.row] as [string, HitBodyRow])];
  for (const [id, row] of rows) {
    const o = spriteOutline(id)!, n = row.r.length;
    assert.ok(SPECIES_BY_ID[id], `${id} is a species`);
    assert.ok(n >= 1 && n <= MOST && row.r.every((r) => Number.isFinite(r) && r > 0), `${id}: ${n} pieces`);
    for (const a of ['idle', 'walk'] as const) assert.ok(row[a].length === 1 || row[a].length === o.clips[a].durations.length, `${id}, ${a}: ${row[a].length} places`);
    for (const s of [...row.idle, ...row.walk, row.steady]) assert.ok(s.length === 6 * n && s.every(Number.isFinite), id);
  }
  for (const [id, f] of Object.entries(HIT_FIXES)) assert.ok(f.why.length > 20, `${id}: why?`);
});

test('the moving bodies meet the marks or have a reason, no reason is left over, and no piece leaves its body part', () => {
  assert.deepEqual(Object.keys(REASONS).filter((id) => !TRIAL.includes(id)), []);
  for (const id of TRIAL) {
    const Ps = picturesOf(id), r = reportOf(Ps, bodiesOf(Ps, hitBodyRow(id, 'moving')!));
    assert.notEqual(basic(r), id in REASONS, `${id}: ${id in REASONS ? 'meets the marks now: take its reason away' : 'misses a mark'}`);
    assert.deepEqual(r.astray, [], id);
  }
});

test('no piece leaves the reach of the pictures, and the fit gains nothing by moving one out', () => {
  for (const id of TRIAL) {
    const Ps = picturesOf(id), B = reachOfPictures(Ps), row = hitBodyRow(id, 'moving')!, eps = 1e-3;
    for (const s of [...row.idle, ...row.walk]) s.forEach((v, j) => {
      const r = row.r[Math.floor(j / 6)];
      if (j % 3 === 1) assert.ok(v >= r - UNDER - eps && v <= B.up + eps, `${id}: ${v} up`); else assert.ok(Math.abs(v) <= B.side + eps, `${id}: ${v} beside`);
    });
    const P = Ps[0], body = bodiesOf(Ps, row)[0], cost = costOf(P, body, []);
    for (let p = 0; p < row.r.length; p++) for (const [side, up, fwd] of [[9, 0, 0], [0, -9, 0], [0, 9, 0], [0, 0, 9]]) {
      const out = body.map((v, j) => (Math.floor(j / 7) !== p || j % 7 === 6 ? v : v + [side, up, fwd][(j % 7) % 3]));
      assert.ok(costOf(P, out, []) > cost, `${id}: piece ${p} is cheaper far away`);
      const back = tidy([...out], B);
      for (let j = 0; j < back.length; j++) if (j % 7 !== 6) assert.ok(Math.abs(back[j]) <= Math.max(B.side, B.up) + eps, 'the search brings it back');
    }
  }
});

test('the fit gives the same bodies on every run', () => {
  const a = fitJob('azurill', 4, 0.1), b = fitJob('azurill', 4, 0.1);
  assert.deepEqual(a, b);
  assert.notDeepEqual(fitJob('azurill', 10, 0.1), a, 'another start is another search');
});

test('the picture the simulation names is the one the clip shows, for every Pokémon with art', () => {
  for (const id of Object.keys(CLIP_TIMES)) {
    const o = spriteOutline(id)!;
    for (let k = 0; k < 60; k++) {
      const t = k * 0.137 + 0.005;
      // (the table holds whole ticks: a picture's end may be half a tick off the clip's)
      const near = (c: typeof o.clips.idle, at: number) => [-0.02, 0, 0.02].map((d) => frameAt(c, at + d));
      assert.ok(near(o.clips.idle, t).includes(pictureAt(id, 'idle', t)), `${id}, standing, ${t}`);
      assert.ok(near(o.clips.walk, t * CLIP_TIMES[id].rate).includes(pictureAt(id, 'walk', t)), `${id}, walking, ${t}`);
    }
  }
  assert.equal(pictureAt('nobody', 'walk', 1), -1);
});

test('the sprites\' row says what the art and the renderer do', () => {
  assert.equal(SPRITE_ART.sides, DIRS);
  assert.ok(Math.abs(Math.acos(1 / SPRITE_ART.stretch) - LEAN_FROM) < 1e-12);
});

test('the shipped setting is today\'s body; the link and the panel change it; a page of the comparison does not say what it is', () => {
  assert.equal(defaultRules.hitBody.shape, 'today');
  const open = (q: string) => hitTrialFrom(new URLSearchParams(q));
  open(''); assert.deepEqual([HIT_TRIAL.shape, HIT_TRIAL.view, hitRows().length], ['today', false, 2]);
  for (const s of SHAPES) { open(`hits=${s}&hitview=1`); assert.deepEqual([HIT_TRIAL.shape, HIT_TRIAL.view], [s, true]); }
  open('hits=else'); assert.equal(HIT_TRIAL.shape, 'today');
  const pages = ['1', '2'].map((p) => { open(`hits=${p}&hitview=1`); assert.deepEqual([HIT_TRIAL.view, hitRows().length], [false, 0]); return HIT_TRIAL.shape; });
  assert.deepEqual([...pages].sort(), ['fixed', 'moving']);
  open('');
  const [shape, view] = hitRows();
  assert.ok(shape.kind === 'number' && view.kind === 'number');
  shape.set(2); view.set(1); assert.deepEqual([HIT_TRIAL.shape, HIT_TRIAL.view, shape.get(), view.get()], ['moving', true, 2, 1]);
  open('');
});

test('only the trial\'s Pokémon have pieces, and only when the setting says so; its movement body never changes', () => {
  const ctx = aimScene('charmander', 'water_gun'), E = ctx.enemies, body = new Map<string, number[]>();
  for (const shape of SHAPES) for (const id of [...TRIAL, 'rattata', 'snorlax']) {
    ctx.rules.hitBody.shape = shape;
    again(ctx, 'water_gun');
    const e = statue(ctx, id, 0, 0, 6, 1, 2), n = (bodyFrom(0, 0, 1), loadBody(ctx, SK.enemy, e)), now = [E.radius[e], E.tall[e], E.foot[e], CYL.r, CYL.y1];
    assert.equal(n, shape === 'today' || !TRIAL.includes(id) ? 0 : hitBodyRow(id, shape)!.r.length, `${id}, ${shape}`);
    if (!body.has(id)) body.set(id, now);
    assert.deepEqual(now, body.get(id), `${id}: walking, pushing and touch keep their body`);
    if (!n) assert.equal(hitReach(ctx, e), E.radius[e]);
  }
  disposeRun(ctx);
});

test('the pose moves the pieces and never an area: a beating wing cannot dodge it', () => {
  const ctx = aimScene('charmander', 'water_gun', [], { hitBody: { shape: 'moving' } }), E = ctx.enemies, e = statue(ctx, 'corviknight', 0, 0, 6, 0.4, 0);
  const at = (animT: number) => { E.animT[e] = animT; bodyFrom(0, 0, 1); const n = loadBody(ctx, SK.enemy, e); return [enemyPicture(ctx, e), ...PIECE.slice(0, 7 * n)]; };
  const all = Array.from({ length: 40 }, (_, k) => at(k * 0.12)), pictures = new Map(all.map((p) => [p[0], p.slice(1).join()]));
  assert.equal(pictures.size, spriteOutline('corviknight')!.clips.walk.durations.length);
  assert.ok(new Set(pictures.values()).size > 2, 'its pieces move');
  for (const p of all) assert.equal(p.slice(1).join(), pictures.get(p[0]), 'by the picture alone');
  const edge = (animT: number) => { E.animT[e] = animT; let r = 0; while (r < 9 && !areaTouches(ctx, e, 3, 6, r)) r += 0.01; return r; };
  assert.deepEqual(new Set(all.map((_, k) => edge(k * 0.12))).size, 1);
  disposeRun(ctx);
});

test('the same body counts when it is the player\'s: an enemy\'s shot meets the pieces of the five, and the cylinder of the others', () => {
  const met = (hero: string, shape: HitShape) => {
    const ctx = aimScene(hero, 'water_gun', [], { hitBody: { shape } }), P = ctx.player, hits: number[] = [];
    for (let k = -30; k <= 30; k++) {
      again(ctx, 'water_gun');
      P.hp = P.maxHp; P.iframes = 0;
      shootHostile(ctx, k * 0.1, 4, 0, -1, 9, 5, 'plain', 0.1);
      for (let t = 0; t < 60 && P.hp === P.maxHp; t++) { P.x = P.z = P.vx = P.vz = 0; P.facing = 0; ctx.input = { ...NO_INPUT }; step(ctx, { ...NO_INPUT }); }
      if (P.hp < P.maxHp) hits.push(k);
    }
    assert.ok(ownPicture(ctx, P) >= 0);
    disposeRun(ctx);
    return hits.join();
  };
  const of = (hero: string) => SHAPES.map((s) => met(hero, s));
  const [today, , moving] = of('corviknight');
  assert.ok(today.length && moving.length && today !== moving, `${today} | ${moving}`);
  assert.equal(new Set(of('geodude')).size, 1);
});
