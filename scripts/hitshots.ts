// The owner's question of task HB2: do moving hit bodies reduce both the shots that miss a visible body part and the shots that hit
// empty air? The same real shots at the trial's five in each setting (rules.hitBody.shape), each judged against the picture that is
// drawn at the tick it arrives.
//
//   DO NOT TELL THE OWNER THESE NUMBERS before tests B1 and B2 of docs/tasks/HB-V.md are answered (docs/tasks/HB2.md "Hypothesis")
//
// The shots: presses of Water Gun by a Charmander 9 m away, with the game's own camera. The crosshair goes over a grid on the picture
// and the air round it, for each of the eight sides; the Pokémon stands or walks the way it faces, its walk at another moment for
// every aim; the shot is thin (0.1 m) or as wide as Water Gun (0.8 m). An enemy is drawn walking also when it stands.
// The judge: the picture without flames and thin details (scripts/lib/hitfit.ts), on the card the renderer draws. In %:
//   missed body     of the shots whose middle meets the body, those that do not hit
//   hit empty air   of the shots that hit, those of which no part touches the body (so a wide shot is no fault of the hit body)
// usage: npx tsx scripts/hitshots.ts [species,species] [--split] [--grid n] [--jobs n]
//   --split: a line for each width, standing and walking; --grid: aims across the picture (20)
import { spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirIndex } from '../src/assets/art';
import { LEAN_FROM } from '../src/render/framing';
import { defaultRules } from '../src/rules/defaults';
import { CLIP_TIMES } from '../src/content/hitbodies';
import type { HitShape } from '../src/rules/hitbodies';
import { compileMove } from '../src/sim/moves';
import { disposeRun } from '../src/sim/run';
import { Eyepiece, again, aimScene, moveTo, shoot } from '../tests/fixtures/aimscene';
import { spawnEnemy } from '../src/sim/enemies';
import { enemyPicture } from '../src/sim/hitbody';
import { picturesOf, type Picture } from './lib/hitfit';

const argv = process.argv.slice(2), take = (f: string) => { const i = argv.indexOf(f); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
const split = argv.includes('--split'), part = take('--part'), grid = Number(take('--grid') ?? 20), jobs = Number(take('--jobs') ?? Math.max(1, os.cpus().length - 4));
const ids = argv.find((a) => !a.startsWith('--'))?.split(',') ?? [...defaultRules.hitBody.trial], SHAPES: HitShape[] = ['today', 'fixed', 'moving'];
const WIDTHS = [0.05, 0.4], PACES = [0, 2.5], FAR = 9;
/** of the shots of one kind: how many met the body with their middle, and of these did not hit; how many hit, and of these in the air */
interface Tally { met: number; missed: number; hit: number; air: number }

/** does a disc of `r` m (0: a point) round the point (x, y) m of the card touch the body? */
function touches(P: Picture, side: number, m: number, x: number, y: number, r: number): boolean {
  const t = P.t * m, cx = x / t + P.mid, cy = y / t, R = r / t, at = (c: number, q: number) => c >= 0 && c < P.w && q >= 0 && q < P.h && P.body[(side * P.h + q) * P.w + c] === 1;
  if (at(Math.floor(cx), Math.floor(cy))) return true;
  for (let q = Math.floor(cy - R); q <= cy + R; q++) for (let c = Math.floor(cx - R); c <= cx + R; c++) {
    // the nearest point of the texel
    const dx = Math.max(c - cx, 0, cx - c - 1), dy = Math.max(q - cy, 0, cy - q - 1);
    if (dx * dx + dy * dy <= R * R && at(c, q)) return true;
  }
  return false;
}

function measure(id: string, shape: HitShape, side: number): Tally[] {
  const ctx = aimScene('charmander', 'water_gun', [], { hitBody: { shape } }), E = ctx.enemies, Pr = ctx.projectiles, eye = new Eyepiece(ctx);
  const Ps = picturesOf(id).filter((p) => p.action === 'walk'), C = CLIP_TIMES[id], loop = C.walk.reduce((a, b) => a + b, 0) / 60 / C.rate;
  let e = -1, tick = 0, arrive = 0, facing = 0, pace = 0, clock = 0, yaw = 0, lens = [0, 0, 0], radius = 0, seen: { met: boolean; near: boolean } | null = null, was: number[] | null = null;
  const pose = () => { const d = pace * (tick - arrive) / 60; moveTo(ctx, e, Math.sin(facing) * d, 0, FAR + Math.cos(facing) * d); E.facing[e] = facing; E.animT[e] = clock + (Math.max(pace, 1.2) * tick) / 60; };
  /** the shot's way (from `was` along d) meets the card: judge it there. Past the end of the way only when `on` */
  const judge = (to: number[], on: boolean) => {
    if (!was || seen) return;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), d = to.map((v, j) => v - was![j]), a = [E.x[e], E.y[e], E.z[e]], along = d[0] * sy + d[2] * cy, k = ((a[0] - was[0]) * sy + (a[2] - was[2]) * cy) / along;
    // (below 0: the Pokémon walked past the shot within the tick)
    if (k > 1 && !on) return;
    const p = was.map((v, j) => v + d[j] * k - a[j]), flat = Math.hypot(a[0] - lens[0], a[2] - lens[2]), up = a[1] - lens[1];
    if (Math.abs(Math.atan2(up, flat)) > LEAN_FROM) throw new Error('the card leans here');
    const x = -p[0] * cy + p[2] * sy, y = p[1] / (Math.hypot(flat, up) / flat), P = Ps[enemyPicture(ctx, e)], row = dirIndex(facing - (yaw - Math.PI)), m = P.core * E.size[e];
    seen = { met: touches(P, row, m, x, y, 0), near: touches(P, row, m, x, y, radius) };
  };
  // around the shots' turn in a tick: the Pokémon is posed for the tick, and the shot's step is looked at
  const at = ctx.systems.findIndex((s) => s.name === 'enemies');
  ctx.systems.splice(at + 1, 0, { name: 'posed', update: () => { tick++; pose(); } });
  const shots = ctx.systems.findIndex((s) => s.name === 'projectiles');
  if (at < 0 || shots < 0) throw new Error('no such system');
  const turn = ctx.systems[shots];
  ctx.systems[shots] = { name: 'projectiles', update: (c, dt) => {
    const i = Pr.alive.indexOf(1), from = i >= 0 ? [Pr.x[i], Pr.y[i], Pr.z[i]] : null, v = i >= 0 ? [Pr.vx[i] * dt, Pr.vy[i] * dt, Pr.vz[i] * dt] : [], hp = E.hp[e];
    turn.update(c, dt);
    if (from) { was = from; judge(from.map((p, j) => p + v[j]), E.hp[e] < hp); }
  } };
  const P0 = Ps[0], m = P0.core, half = (P0.mid - 6) * P0.t * m + 0.5, high = (P0.h - 6) * P0.t * m + 0.5, step = (2 * half) / grid, base = compileMove(ctx.rules, 'water_gun');
  const aims: { ray: ReturnType<Eyepiece['ray']>; yaw: number; lens: number[] }[] = [];
  for (let y = step / 2; y < high; y += step) for (let x = -half + step / 2; x < half; x += step) { const v = eye.on([x, y, FAR]), ray = { ...eye.ray(v.yaw, v.pitch) }; aims.push({ ray, yaw: v.yaw, lens: [...eye.rig.sample(1280, 720).eye] }); }
  const out: Tally[] = [];
  for (const w of WIDTHS) for (const p of PACES) {
    const T: Tally = { met: 0, missed: 0, hit: 0, air: 0 };
    aims.forEach((A, n) => {
      again(ctx, 'water_gun');
      radius = w; pace = p; yaw = A.yaw; lens = A.lens; seen = null; was = null; tick = 0;
      ctx.player.moves[0].spec = { ...base, radius: w };
      // it passes the place aimed at when the shot does
      arrive = Math.round(ctx.rules.feel.windup.bolt * 60 + (FAR / base.speed) * 60);
      facing = side * (Math.PI / 4); clock = ((n * 0.6180339887) % 1) * loop;
      e = spawnEnemy(ctx, id, 0, FAR);
      E.spawnT[e] = 1; E.hp[e] = E.maxHp[e] = 1e6; E.speed[e] = 0; E.dmg[e] = 0; E.roles[e] = 0; E.ability[e] = 0;
      pose();
      const hit = shoot(ctx, A.ray, 60).hurt.length > 0;
      if (!seen) { if (hit) throw new Error(`${id}: a hit that no one saw`); return; }
      const S = seen as { met: boolean; near: boolean };
      if (S.met) { T.met++; if (!hit) T.missed++; }
      if (hit) { T.hit++; if (!S.near) T.air++; }
    });
    out.push(T);
  }
  disposeRun(ctx);
  return out;
}

const work = ids.flatMap((id) => SHAPES.flatMap((shape) => Array.from({ length: 8 }, (_, side) => ({ id, shape, side }))));
if (part) {
  const [k, n] = part.split('/').map(Number);
  work.forEach((w, i) => { if (i % n === k) console.log(JSON.stringify([i, measure(w.id, w.shape, w.side)])); });
} else {
  const sums = new Map<string, Tally[]>(), n = Math.min(jobs, work.length);
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise<void>((done, fail) => {
    const c = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), ids.join(','), '--grid', String(grid), '--part', `${k}/${n}`], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    c.stdout.on('data', (d) => (text += d));
    c.on('error', fail);
    c.on('close', (code) => {
      if (code) return fail(new Error(`part ${k} ended with ${code}`));
      for (const l of text.trim().split('\n')) { const [i, T] = JSON.parse(l) as [number, Tally[]], key = `${work[i].id} ${work[i].shape}`, S = sums.get(key); sums.set(key, S ? S.map((s, j) => ({ met: s.met + T[j].met, missed: s.missed + T[j].missed, hit: s.hit + T[j].hit, air: s.air + T[j].air })) : T); }
      done();
    });
  })));
  const add = (L: Tally[]) => L.reduce((a, b) => ({ met: a.met + b.met, missed: a.missed + b.missed, hit: a.hit + b.hit, air: a.air + b.air })), pc = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : '-').padStart(6);
  console.log(`${'Pokémon'.padEnd(12)} setting   missed body (of shots on it)   hit empty air (of hits)`);
  const line = (id: string, s: string, T: Tally, note = '') => console.log(`${id.padEnd(12)} ${s.padEnd(8)} ${pc(T.missed, T.met)} ${`(${T.met})`.padEnd(22)} ${pc(T.air, T.hit)} ${`(${T.hit})`.padEnd(12)} ${note}`);
  for (const id of ids) for (const s of SHAPES) {
    const L = sums.get(`${id} ${s}`)!;
    line(id, s, add(L));
    if (split) L.forEach((T, j) => line('', '', T, `${WIDTHS[Math.floor(j / 2)] * 2} m wide, ${PACES[j % 2] ? 'walking' : 'standing'}`));
  }
  for (const s of SHAPES) line('all', s, add(ids.flatMap((id) => sums.get(`${id} ${s}`)!)));
}
