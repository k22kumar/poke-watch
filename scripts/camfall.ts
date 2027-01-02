// The camera on the way down (docs/tasks/TW3.md "Edges, falls and landings"): the real sim
// walks, jumps and dashes every playable body off ledges of a test map once, and the shipped camera (and with --cam the same camera with those changes) then rides that same track
// at a chosen frame rate, with the drawn feet, the card's lift, the frame of the walk being played and the near-crosshair
// see-through computed as the page computes them. A diagnostic, never a gate: what it measures is judged by play.
// usage: npx tsx scripts/camfall.ts [--fps 60,30,120,var] [--phases n] [--species a,b|pro] [--only name,name] [--cam k:v,…]
//        [--trace species:scenario] [--by scenario|species] [--still] [--offsets n] [--jobs n]
// The view turns by a hair before every frame, as a moving mouse makes the page do; --still leaves it out.
// A screen's frames do not fall on the sim's ticks: --offsets n repeats each run with the frames 0, 1/n, 2/n, … of a tick late.
import { spawn } from 'node:child_process';
import '../tests/setup/physics';
import '../tests/setup/nav';
import { applyCameraValues, cameraValuesFrom, shippedCamera, type CameraValues } from '../src/rules/camera';
import { Rig3D } from '../src/render/rig3d';
import { rigWorldFor } from '../src/render/rigworld';
import { LEAN_FROM, OwnFade, cardOf, cardPoint, fadeCard, seen, subjectBox, zoneFade } from '../src/render/framing';
import { aboveAnchor, airLift, liftRoom, smoothLift, belowAnchor, drawnRise, edgeLift } from '../src/render/airfeet';
import { drawnFeet, type TickBody } from '../src/render/drawnfeet';
import { TEXELS_PER_METRE, clipLength, dirIndex, frameAt } from '../src/assets/art';
import { overlayReach } from '../src/assets/measure';
import { anatomyOf } from '../src/rules/anatomy';
import { FRAMING } from '../src/rules/framing';
import { PROTOTYPE } from '../src/rules/heroes';
import { partnerFootprint } from '../src/rules/sizing';
import { RANGE } from '../src/mods';
import { createRun, disposeRun, step } from '../src/sim/run';
import { NO_INPUT, type InputFrame, type SimContext } from '../src/sim/types';
import type { MeshWorld } from '../src/sim/meshworld';
import { testMap, type Box } from '../tests/fixtures/testmaps';
import { COVERED, pokemonBody, ringCover } from './lib/cover';
import { frameAlpha, spriteOutline } from './lib/silhouette';

const argv = process.argv.slice(2), flag = (k: string) => (argv.includes(k) ? argv[argv.lastIndexOf(k) + 1] : undefined);
const D2R = Math.PI / 180, turn = !argv.includes('--still');

/** the map: a ledge per lane, the walk is toward +z and every ledge's edge is at z = 0 */
export const BOXES: Box[] = [
  { x0: -37, x1: -31, z0: -14, z1: 0, top: 0.45 }, { x0: -28, x1: -22, z0: -14, z1: 0, top: 1.45 }, { x0: -19, x1: -13, z0: -14, z1: 0, top: 3.7 },
  // steps of 0.2 m, up and down three times
  ...[0, 1, 2].flatMap((k) => [0.2, 0.4, 0.2].map((top, i): Box => ({ x0: -10, x1: -4, z0: k * 3.2 + i * 0.8, z1: k * 3.2 + i * 0.8 + 0.8, top }))),
  // tops to jump on and walk off
  { x0: -1, x1: 5, z0: -2.5, z1: 0, top: 1.45 },
  // a 2 m ledge with a 5 m wall along its side and past it
  { x0: 8, x1: 14, z0: -14, z1: 0, top: 2 }, { x0: 14, x1: 15, z0: -14, z1: 14, top: 5, role: 'wall' },
  // a 2 m ledge between two walls 5 m apart
  { x0: 20, x1: 25, z0: -14, z1: 0, top: 2 }, { x0: 19, x1: 20, z0: -14, z1: 12, top: 5.2, role: 'wall' }, { x0: 25, x1: 26, z0: -14, z1: 12, top: 5.2, role: 'wall' },
  // a 1.45 m ledge in a roofed tunnel: walls 6 m apart, the roof's underside 5.6 m up
  { x0: 30, x1: 36, z0: -14, z1: 0, top: 1.45 }, { x0: 29, x1: 30, z0: -14, z1: 12, top: 5.6, role: 'wall' }, { x0: 36, x1: 37, z0: -14, z1: 12, top: 5.6, role: 'wall' }, { x0: 29, x1: 37, z0: -14, z1: 12, bottom: 5.6, top: 6.4 },
  // a 3.7 m ledge with a 2 m wall across the way 3 m past its edge: the fall ends against the wall's side
  { x0: -37, x1: -31, z0: 18, z1: 26, top: 3.7 }, { x0: -37, x1: -31, z0: 29, z1: 30, top: 2, role: 'wall' },
];
interface Scene { name: string; x: number; z: number; y: number; secs: number; input: (t: number) => Partial<InputFrame>; yaw?: number; pitch?: number }
const go = { mz: 1 }, walk = () => go;
const press = (t: number, at: number) => (t >= at && t < at + 0.2 ? { jump: true, jumpPressed: t < at + 1 / 60 } : {});
export const SCENES: Scene[] = [
  { name: 'low edge 0.45', x: -34, z: -2.5, y: 0.45, secs: 1.6, input: walk },
  { name: 'mid edge 1.45', x: -25, z: -2.5, y: 1.45, secs: 1.8, input: walk },
  { name: 'high edge 3.7', x: -16, z: -2.5, y: 3.7, secs: 2.2, input: walk },
  { name: 'high, diagonal', x: -16, z: -2.5, y: 3.7, secs: 2.2, input: walk, yaw: 45 },
  { name: 'high, facing cam', x: -16, z: -2.5, y: 3.7, secs: 2.2, input: walk, yaw: 180 },
  { name: 'mid, looking down', x: -25, z: -2.5, y: 1.45, secs: 1.8, input: walk, pitch: 25 },
  { name: 'mid, looking up', x: -25, z: -2.5, y: 1.45, secs: 1.8, input: walk, pitch: -20 },
  { name: 'steps up and down', x: -7, z: -3, y: 0, secs: 2.4, input: walk },
  { name: 'jump on, walk off', x: 2, z: -5.5, y: 0, secs: 2, input: (t) => ({ ...go, ...press(t, 0.15) }) },
  { name: 'flat jump', x: 2, z: 5, y: 0, secs: 1.4, input: (t) => ({ ...go, ...press(t, 0.2) }) },
  { name: 'three jumps', x: 2, z: 5, y: 0, secs: 3, input: (t) => ({ ...go, ...press(t, 0.2), ...press(t, 0.95), ...press(t, 1.7) }) },
  { name: 'dash off 1.45', x: -25, z: -3.5, y: 1.45, secs: 1.8, input: (t) => ({ ...go, dash: t >= 0.2 && t < 0.2 + 1 / 60 }) },
  { name: 'jump off 3.7', x: -16, z: -2.5, y: 3.7, secs: 2.6, input: (t) => ({ ...go, ...press(t, 0.25) }) },
  { name: 'beside a wall 2.0', x: 12, z: -2.5, y: 2, secs: 2, input: walk },
  { name: 'between walls 2.0', x: 22.5, z: -2.5, y: 2, secs: 2, input: walk },
  { name: 'against a wall 3.7', x: -34, z: 23.5, y: 3.7, secs: 2.2, input: walk },
  { name: 'run and turn', x: 2, z: 5, y: 0, secs: 3, input: (t) => (t % 1 < 0.5 ? { mz: 1 } : { mx: 1 }) },
  { name: 'tunnel 1.45', x: 33, z: -2.5, y: 1.45, secs: 1.8, input: walk },
];

type Tick = TickBody & { moving: boolean; animT: number; facing: number; vy: number };
const tickOf = (P: SimContext['player']): Tick => ({ x: P.x, y: P.y, z: P.z, px: P.px, py: P.py, pz: P.pz, grounded: P.grounded, pgrounded: P.pgrounded, moving: P.moving, animT: P.animT, facing: P.facing, vy: P.vy });
export function track(ctx: SimContext, s: Scene): Tick[] {
  const P = ctx.player;
  P.x = P.px = s.x; P.z = P.pz = s.z; P.y = P.py = s.y + 0.02; P.vx = P.vz = P.vy = 0; P.grounded = P.pgrounded = false; P.dashT = 0; P.facing = 0; P.animT = 0;
  for (let i = 0; i < 30; i++) step(ctx, { ...NO_INPUT, jumpPressed: false });
  const out = [tickOf(P)];
  for (let i = 0; i < s.secs * 60; i++) { step(ctx, { ...NO_INPUT, jumpPressed: false, ...s.input(i / 60) }); out.push(tickOf(P)); }
  return out;
}

export interface Frame { t: number; feet: number; air: boolean; eye: number[]; card: number; lift: number; hang: number; top: number; fade: number; solid: number; aimed: number; boom: number; bottom: number; aim: number; near: number; hid: number; lost: boolean; parts: string; ring: boolean }
/** a spread of a frame's opaque texels (m from the anchor, before the stretch) */
function texels(id: string, state: 'idle' | 'walk', row: number, frame: number, scale: number): [number, number][] {
  const A = frameAlpha(id, state, row, frame)!, all: [number, number][] = [], k = scale / TEXELS_PER_METRE;
  for (let Y = 0; Y < A.h; Y++) for (let X = 0; X < A.w; X++) if (A.alpha[Y * A.w + X] >= 128) all.push([(X + 0.5 - A.ax) * k, (A.ay - Y - 0.5) * k]);
  const step = Math.max(1, Math.floor(all.length / 160));
  return all.filter((_, i) => i % step === 0);
}
/** one camera over one track */
export function ride(ctx: SimContext, T: Tick[], x: CameraValues, s: Scene, fps: number | 'var', phase = 0, late = 0): Frame[] {
  const P = ctx.player, sp = P.species, so = spriteOutline(sp.id)!, an = anatomyOf(sp, ctx.rules), M = ctx.world as unknown as MeshWorld;
  const rig = new Rig3D(); rig.x = x;
  const probe = rigWorldFor(ctx, M.model), sil = so.silhouette, walkClip = so.clips.walk;
  const walkRate = (clipLength(walkClip) / Math.max(1, walkClip.durations.length)) * 1.6, foot = partnerFootprint(sp, ctx.rules) || an.height / 3;
  const yaw = (s.yaw ?? 0) * D2R, out: Frame[] = [];
  rig.snapTo(T[0].x, T[0].y, T[0].z, yaw); rig.look(0, (s.pitch ?? 0) * D2R);
  let lift = 0, liftFeet = NaN, n = 0, t = late / 60;
  const fade = new OwnFade(), body = pokemonBody(sp.id), pixels = new Map<string, [number, number][]>();
  const end = (T.length - 1) / 60;
  while (t < end - 1e-9) {
    const dt = fps === 'var' ? [1 / 144, 1 / 45, 1 / 75, 1 / 30, 1 / 60][n % 5] : 1 / fps; n++; t += dt;
    if (t >= end) break;
    const k = Math.min(T.length - 1, Math.floor(t * 60 + 1e-6)), al = Math.min(1, Math.max(0, t * 60 - k)), B = T[k];
    const [px, py, pz] = drawnFeet(B, al, x.predict, (a, b, y) => ctx.world.support(a, b, y));
    const support = M.supportAt(px, py, pz);
    if (turn) rig.look(n % 2 ? 1e-6 : -1e-6, 0); // the page turns the view before the frame whenever the mouse moves
    rig.update({ dt, x: px, y: py, z: pz, grounded: B.pgrounded && B.grounded, eye: an.eye.up, height: an.height, outline: so.outline, lookYaw: 0, lookPitch: 0, probe, radius: foot, support,
      fall: { vy: B.vy, gravity: ctx.rules.player.gravity, under: (a: number, y: number, b: number) => M.supportAt(a, y, b) } });
    const sy = py + rig.spriteStep, state = B.moving || !B.grounded ? 'walk' as const : 'idle' as const, clip = so.clips[state];
    const dir = dirIndex(B.facing - (rig.yaw - Math.PI)), row = clip.frames[dir] ? dir : 0;
    const rise = drawnRise(px - rig.eye[0], sy - rig.eye[1], pz - rig.eye[2], LEAN_FROM), below = belowAnchor(sil, state, row, so.scale);
    const edge = edgeLift(rig, [px, sy, pz], below, true, (qx, qz) => M.supportAt(qx, py, qz), FRAMING.airFeet.edge, sy - py);
    lift = x.fall.on ? smoothLift(lift, liftFeet, py, support, below * rise, dt, { span: rig.liftSpan, share: x.fall.share }, edge, liftRoom(rig, [px, sy, pz], aboveAnchor(sil, state, row, so.scale), rise, x.fade.below))
      : airLift(lift, liftFeet, py, support, below * rise, dt, FRAMING.airFeet.rate, edge);
    liftFeet = py;
    const fr = frameAt(clip, state === 'walk' ? (B.animT + phase) * walkRate : t), fb = sil.frames[state][row]?.[Math.min(fr, clip.frames[row].length - 1)];
    const ov = overlayReach(clip), box = subjectBox(rig, [px, sy, pz], fadeCard(cardOf(fb!, so.scale, ov.x, ov.y + lift), so.outline.body, x.fade.zone ? 0 : x.frame.crown, lift), rig.keepOut);
    const whole = fade.step(box, rig.ownFade(rig.lensGap), rig.keepOut.strength, x.fade, dt, rig.staysFaded(state === 'walk')), Z = rig.zone(fade.open);
    // the picture's own opacity: how solid a spread of its texels is drawn, and the most solid one within a degree of the crosshair
    const key = `${state}${row},${fr}`, at = pixels.get(key) ?? texels(sp.id, state, row, Math.min(fr, clip.frames[row].length - 1), so.scale);
    pixels.set(key, at);
    let solid = 0, aimed = 0;
    for (const [lx, ly] of at) {
      const q = cardPoint(rig, [px, sy, pz], lx, ly, ov.y + lift), a = seen(rig, q[0], q[1], q[2]), deg = Math.hypot(a[0], a[1]), o = 1 - Math.max(whole, Z ? zoneFade(deg, Z) : 0);
      solid += o / at.length; if (deg < 1) aimed = Math.max(aimed, o);
    }
    // where a mark 15 m ahead of the start, at the start's eye height, stands under the crosshair (deg): the world's move on screen
    const dx = T[0].x + Math.sin(yaw) * 30 - rig.eye[0], dz = T[0].z + Math.cos(yaw) * 30 - rig.eye[2], aim = Math.atan2(rig.eye[1] - (T[0].y + an.eye.up), Math.hypot(dx, dz)) / D2R - rig.viewPitch / D2R;
    const ring = ringCover(body, clip.frames[row][Math.min(fr, clip.frames[row].length - 1)], ov.y + lift, { eye: [rig.eye[0] - px, rig.eye[1] - sy, rig.eye[2] - pz], yaw: rig.yaw, viewPitch: rig.viewPitch }) > COVERED;
    out.push({ t, feet: py, air: !(B.grounded && B.pgrounded), eye: [...rig.eye], card: sy + lift, lift, hang: py > support + 0.02 ? Math.min(below * rise, py - support) - lift : 0, top: box.left < 0 && box.right > 0 ? box.top : -90, fade: whole, solid, aimed, boom: rig.boomUsed, bottom: box.bottom, aim, near: probe.near(rig.eye[0], rig.eye[1], rig.eye[2]) ? 1 : 0, hid: rig.ownHidden, lost: box.top < -rig.fov / D2R / 2, parts: rig.rises.map((v) => v.toFixed(2)).join('/'), ring });
  }
  return out;
}

export const METRICS = ['crossFrames', 'crossDeg', 'fadeSecs', 'fadeMost', 'lensUp', 'cardUp', 'lensRatio', 'lensStep', 'accel', 'jerk', 'aimAccel', 'landAccel', 'settle', 'under', 'hang', 'float', 'kick', 'boomStep', 'boomTurns', 'inSolid', 'hidden', 'lost', 'low', 'lowSecs', 'flash', 'flashes', 'thin', 'thinMost', 'aimed', 'covered'] as const;
type Metrics = Record<(typeof METRICS)[number], number>;
export function measure(F: Frame[]): Metrics {
  const m = Object.fromEntries(METRICS.map((k) => [k, 0])) as Metrics;
  const land = F.findIndex((f, i) => i > 0 && !f.air && F[i - 1].air), dts = F.map((f, i) => (i ? f.t - F[i - 1].t : 0));
  let v0 = 0, a0 = 0, av0 = 0, dir = 0;
  F.forEach((f, i) => {
    if (f.ring) m.covered += dts[i];
    if (f.top > 0) { m.crossFrames += dts[i]; m.crossDeg = Math.max(m.crossDeg, f.top); }
    if (f.fade >= 0.5) m.fadeSecs += dts[i];
    m.fadeMost = Math.max(m.fadeMost, f.fade); m.inSolid += f.near; if (f.hid > 0.5) m.hidden += dts[i]; if (f.lost) m.lost += dts[i]; if (f.top > -89) { m.low = Math.max(m.low, -f.top); if (-f.top > 14) m.lowSecs += dts[i]; }
    m.thin += (1 - f.solid) * dts[i]; m.thinMost = Math.max(m.thinMost, 1 - f.solid); m.aimed = Math.max(m.aimed, f.aimed);
    if (!i) return;
    // a flash: the picture's opacity changes by a fifth or more within a twentieth of a second
    const back = F.findIndex((q) => q.t >= f.t - 0.05), jump = Math.abs(f.solid - F[back].solid);
    m.flash = Math.max(m.flash, jump); if (jump >= 0.2 && Math.abs(F[i - 1].solid - F[Math.max(0, back - 1)].solid) < 0.2) m.flashes++;
    const g = F[i - 1], dt = dts[i], df = f.feet - g.feet, de = f.eye[1] - g.eye[1], v = de / dt, a = (v - v0) / dt, av = (f.aim - g.aim) / dt;
    if (df < -1e-4 && f.air) {
      m.lensUp = Math.max(m.lensUp, de); m.cardUp = Math.max(m.cardUp, f.card - g.card);
      if (-df / dt > 3) m.lensRatio = Math.max(m.lensRatio, de / df);
    }
    m.lensStep = Math.max(m.lensStep, Math.hypot(f.eye[0] - g.eye[0], de, f.eye[2] - g.eye[2]));
    if (i > 1) {
      m.accel = Math.max(m.accel, Math.abs(a)); m.jerk = Math.max(m.jerk, i > 2 ? Math.abs(a - a0) / dt : 0); m.aimAccel = Math.max(m.aimAccel, Math.abs(av - av0) / dt);
      if (land > 0 && f.t > F[land].t - 0.2 && f.t < F[land].t + 0.25) m.landAccel = Math.max(m.landAccel, Math.abs(a));
    }
    v0 = v; a0 = a; av0 = av;
    if (land > 0 && f.t >= F[land].t && f.t < F[land].t + 0.4 && !f.air) m.kick = Math.max(m.kick, de);
    m.hang = Math.max(m.hang, f.hang);
    if (!f.air) m.float = Math.max(m.float, f.lift);
    const db = f.boom - g.boom; m.boomStep = Math.max(m.boomStep, Math.abs(db));
    if (Math.abs(db) > 0.02) { const s = Math.sign(db); if (dir && s !== dir) m.boomTurns++; dir = s; }
  });
  if (land > 0) {
    // how long the lens takes to rest over the feet once they touch down, and how far it dips under that height
    const rest = F.at(-1)!.eye[1] - F.at(-1)!.feet, until = F.findIndex((f, i) => i > land && f.air), W = F.slice(land, until < 0 ? undefined : until);
    for (const f of W) { const d = f.eye[1] - f.feet - rest; if (Math.abs(d) > 0.02) m.settle = Math.max(m.settle, f.t - F[land].t); m.under = Math.max(m.under, -d); }
  }
  return m;
}

if (process.argv[1]?.endsWith('camfall.ts')) {
  const changes = flag('--cam'), cameras = changes ? ['shipped', 'changed'] : ['shipped'], rates = (flag('--fps') ?? '60').split(',').map((f) => (f === 'var' ? 'var' as const : Number(f)));
  const tr = flag('--trace')?.split(':'), ids = tr ? [tr[0]] : (flag('--species') ?? 'pro') === 'pro' ? [...PROTOTYPE] : flag('--species')!.split(',');
  const phases = Number(flag('--phases') ?? 1), offsets = Number(flag('--offsets') ?? 1), only = tr ? [tr[1]] : flag('--only')?.split(','), scenes = SCENES.filter((s) => !only || only.some((o) => s.name.includes(o)));
  const map = testMap(BOXES, 40, [2, 12]), by = flag('--by') ?? 'scenario';
  const rows = new Map<string, { id: string; m: Metrics }[]>();
  // the bodies are independent: they are shared out over `--jobs` processes (default 2, so a run stays quiet), each handing its rows back
  const jobs = tr || flag('--part') ? 1 : Math.min(ids.length, Number(flag('--jobs') ?? 2));
  if (jobs > 1) {
    const add = (k: string, v: { id: string; m: Metrics }[]) => (rows.get(k) ?? rows.set(k, []).get(k)!).push(...v);
    await Promise.all(Array.from({ length: jobs }, (_, j) => new Promise<void>((ok, bad) => {
      const c = spawn(process.execPath, [...process.execArgv, process.argv[1], ...argv, '--species', ids.filter((_, i) => i % jobs === j).join(','), '--part', '1'], { stdio: ['ignore', 'pipe', 'inherit'] });
      let text = '';
      c.stdout.on('data', (d) => { text += d; });
      c.on('close', (code) => { if (code) { bad(new Error(`part ${j} exited ${code}`)); return; } for (const [k, v] of JSON.parse(text)) add(k, v); ok(); });
    })));
  } else for (const id of ids) {
    const ctx = createRun({ mode: RANGE, seed: 1, species: id, targets: { id: 'none', targets: [] }, ruleOverrides: { world: { map } } } as never);
    const wc = spriteOutline(id)!.clips.walk, period = Math.max(1, wc.durations.length) / 1.6;
    for (const s of scenes) {
      const T = track(ctx, s);
      for (const p of cameras) for (const fps of rates) {
        const x = shippedCamera((q) => { if (p === 'changed') applyCameraValues(cameraValuesFrom(changes!), q); });
        for (let ph = 0; ph < phases * offsets; ph++) {
        const F = ride(ctx, T, x, s, fps, ((ph % phases) / phases) * period, Math.floor(ph / phases) / offsets);
        if (tr) for (const f of F) console.log(p, f.t.toFixed(3), f.air ? 'a' : 'G', 'feet', f.feet.toFixed(3), 'lens', f.eye[1].toFixed(3), 'card', f.card.toFixed(3), 'lift', f.lift.toFixed(3), 'top', f.top.toFixed(1), 'fade', f.fade.toFixed(2), 'boom', f.boom.toFixed(2), 'parts', f.parts);
        const k = `${by === 'species' ? id : s.name}|${fps}|${p}`;
        (rows.get(k) ?? rows.set(k, []).get(k)!).push({ id, m: measure(F) });
        }
      }
    }
    disposeRun(ctx);
  }
  // (the write is waited for: leaving before a pipe has taken it would cut the text short)
  if (flag('--part')) await new Promise<void>((ok) => process.stdout.write(JSON.stringify([...rows]), () => ok()));
  else {
  console.log(`${ids.length} bodies. Per row: fade = bodies at least half see-through (most seconds), cross = bodies over the crosshair (most degrees), then the worst body unless said`);
  for (const [k, v] of [...rows].sort((a, b) => (a[0].split('|').slice(0, 2).join() < b[0].split('|').slice(0, 2).join() ? -1 : 0))) {
    const mx = (q: keyof Metrics) => Math.max(...v.map((r) => r.m[q])), md = (q: keyof Metrics) => [...v.map((r) => r.m[q])].sort((a, b) => a - b)[v.length >> 1];
    const cnt = (f: (m: Metrics) => boolean) => new Set(v.filter((r) => f(r.m)).map((r) => r.id)).size;
    const [n, f, p] = k.split('|');
    console.log(`${n.padEnd(18)} ${f.padStart(3)}fps ${p} fade ${String(cnt((m) => m.fadeSecs > 0)).padStart(2)} (${mx('fadeSecs').toFixed(2)}s) cross ${String(cnt((m) => m.crossFrames > 0)).padStart(2)} (${mx('crossDeg').toFixed(1)}°) up lens ${(100 * mx('lensUp')).toFixed(1)} card ${(100 * mx('cardUp')).toFixed(1)} landed ${(100 * mx('kick')).toFixed(1)}cm | lens/feet ${mx('lensRatio').toFixed(2)} step ${(100 * md('lensStep')).toFixed(0)}/${(100 * mx('lensStep')).toFixed(0)}cm accel ${md('landAccel').toFixed(0)}/${mx('landAccel').toFixed(0)} jerk ${(md('jerk') / 1000).toFixed(1)}k aim ${md('aimAccel').toFixed(0)}°/s² settle ${md('settle').toFixed(2)}/${mx('settle').toFixed(2)}s under ${(100 * mx('under')).toFixed(1)}cm | hang ${(100 * md('hang')).toFixed(0)}/${(100 * mx('hang')).toFixed(0)} float ${(100 * mx('float')).toFixed(1)}cm | boom ${md('boomStep').toFixed(2)}/${mx('boomStep').toFixed(2)}m turns ${mx('boomTurns')} solid ${mx('inSolid')} hidden ${cnt((m) => m.hidden > 0)} (${mx('hidden').toFixed(2)}s) lost ${cnt((m) => m.lost > 0)} (${mx('lost').toFixed(2)}s) low ${md('low').toFixed(0)}/${mx('low').toFixed(0)}° over 14°: ${cnt((m) => m.lowSecs > 0)} (${md('lowSecs').toFixed(2)}/${mx('lowSecs').toFixed(2)}s) | flash ${cnt((m) => m.flashes > 0)} (${mx('flashes')}×, ${(100 * mx('flash')).toFixed(0)}%) thin ${(100 * mx('thinMost')).toFixed(0)}% aimed ${(100 * mx('aimed')).toFixed(0)}% | faded at all ${cnt((m) => m.fadeMost > 0.01)}, crosshair covered over 0.25 s ${cnt((m) => m.covered > 0.25)} (${mx('covered').toFixed(2)}s)`);
  }
  }
}
