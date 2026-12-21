// The camera's responsiveness, measured through the page's own frame order (render/hostframe.ts runFrame: look input,
// one view sample, the due sim ticks aiming with it, then the render interpolating the body between the last two ticks
// and the rig following that). A diagnostic, never a gate (the owner judges by play). Real runs on a test map.
//   mouse → camera   a 0.3 rad flick in one frame: frames until the drawn view has turned 90 % and all of it
//   key → camera     frames from the key press until the drawn lens moves
//   tracking         the lens against the drawn body, against where it rests (m, the view's frame): the most and the
//                    root mean square in each phase (a run's start, running, stopping, strafing, a jump, a drop off a
//                    2.0 m ledge); and the body's centre on the screen against where it rests (% of the screen's height)
//   interpolation    the drawn body against the latest sim state while running (m)
//   shots            while strafing and firing: the shot's line against the crosshair seen when firing (the ray the
//                    ticks aimed with: what you aimed at), and how far the crosshair drawn after has moved with the
//                    body (your own move since the shot left, m at 10 m)
// usage: npx tsx scripts/camxlatency.ts [--hz 60,144] [--species id]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { CAMX, CAMX_PRESETS, applyCamxPreset, type CamX } from '../src/rules/camx';
import { Rig3D } from '../src/render/rig3d';
import { rigWorldFor } from '../src/render/rigworld';
import { classOutline } from '../src/render/framing';
import { aimRayOf, runFrame } from '../src/render/hostframe';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { lawFor } from '../src/rules/framing';
import { compileMove } from '../src/sim/moves';
import { createRun, disposeRun, step } from '../src/sim/run';
import { BTN, NO_INPUT, type InputFrame, type SimContext } from '../src/sim/types';
import { testMap, type Box } from '../tests/fixtures/testmaps';
import type { MeshWorld } from '../src/sim/meshworld';
import type { ViewSample } from '../src/render/camera';

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const HZ = opt('--hz', '60,144').split(',').map(Number), SPECIES = opt('--species', 'charmander');

type Cam = { name: string; x: CamX };
const cam = (name: string, preset: number | null, over: (x: CamX) => void = () => {}): Cam => {
  const x = structuredClone(CAMX) as CamX;
  if (preset === null) x.on = false; else { applyCamxPreset(preset, x); x.on = true; }
  over(x);
  return { name, x };
};
const CAMS: Cam[] = [cam('today', null), cam('starting values', 0), cam('GW2 tight, first', 0, (x) => {
  x.distance = 0.4; x.height = 0.3; x.horizontal.time = 0.03; x.vertical.time = 0.05; x.air.air = 0.06; x.air.landing = 0.15; x.follow.on = false; x.rotation.time = 0;
}), cam('GW2 tight, no predict', 1, (x) => { x.predict = false; }), cam(CAMX_PRESETS[1].name, 1)];

/** the phases of the script (s): the inputs per tick */
type Phase = { name: string; from: number; to: number };
const PHASES: Phase[] = [
  { name: 'stand', from: 0, to: 0.5 }, { name: 'run start', from: 0.5, to: 0.8 }, { name: 'running', from: 0.8, to: 1.5 },
  { name: 'stop', from: 1.5, to: 2.0 }, { name: 'strafe+fire', from: 2.0, to: 3.0 }, { name: 'stop 2', from: 3.0, to: 3.5 },
  { name: 'jump', from: 3.5, to: 4.6 }, { name: 'flick', from: 4.6, to: 5.0 },
];
const DROP: Phase[] = [{ name: 'stand top', from: 0, to: 0.3 }, { name: 'back off 2.0 m', from: 0.3, to: 2.0 }];
const STAIRS: Phase[] = [{ name: 'stand foot', from: 0, to: 0.3 }, { name: 'up 3 steps', from: 0.3, to: 2.0 }];
const phaseOf = (P: Phase[], t: number) => P.find((p) => t >= p.from && t < p.to)?.name ?? '';

/** one ride: the host's frames at `hz` with the camera `c` on `boxes`, the body at `start` (y on the map), the script's
 *  inputs by time; returns the measures */
function ride(c: Cam, hz: number, boxes: Box[], start: [number, number], phases: Phase[], input: (t: number, yaw: number) => InputFrame, flickAt = -1) {
  const ctx: SimContext = createRun({ seed: 1, species: SPECIES, ruleOverrides: { world: { map: testMap(boxes, 30, [20, 20]) } } } as never);
  try {
    ctx.enemies.clear();
    const P = ctx.player, an = anatomyOf(P.species, ctx.rules), out = classOutline(bodyOf(P.species, ctx.rules.size).visualM);
    P.moves.length = 0; P.moves.push({ key: 'ember', level: 1, cd: 0, spec: compileMove(ctx.rules, 'ember') });
    const y0 = ctx.world.height(start[0], start[1], 40);
    P.x = P.px = start[0]; P.z = P.pz = start[1]; P.y = P.py = y0;
    const probe = rigWorldFor(ctx, (ctx.world as unknown as MeshWorld).model, null, c.x.on);
    const rig = new Rig3D(); rig.x = c.x; rig.snapTo(P.x, P.y, P.z, 0);
    const frameDt = 1 / hz, dt = ctx.dt;
    let acc = 0, t = 0, rest: number[] | null = null, restScreen: number[] | null = null;
    const per = new Map<string, { n: number; sum2: number; most: number; screen: number }>();
    let keyAt = -1, lensMovedAt = -1, lastLens: number[] | null = null, flickFrame = -1, turned90 = -1, turnedAll = -1, flickYaw0 = 0;
    let interpSum = 0, interpN = 0, shotsUsed = 0, shotsDrawn = 0, shots = 0;
    const shot: { o: number[]; u: number[] }[] = [];
    const rel = (e: readonly number[], f: readonly number[]) => {
      const cy = Math.cos(rig.yaw), sy = Math.sin(rig.yaw), dx = e[0] - f[0], dz = e[2] - f[2];
      return [-dx * cy + dz * sy, e[1] - f[1], dx * sy + dz * cy];
    };
    for (let fr = 0; t < phases.at(-1)!.to; fr++) {
      acc += frameDt; t += frameDt;
      let mouse = 0;
      if (flickAt >= 0 && flickFrame < 0 && t >= flickAt) { flickFrame = fr; mouse = 0.3; flickYaw0 = rig.yaw; }
      const res = runFrame<ViewSample>({
        look: () => { if (mouse) rig.look(mouse, 0); },
        view: () => rig.sample(1600, 900),
        tick: (view) => {
          const inp = input(ctx.time, view.yaw);
          inp.aim = aimRayOf(view); inp.aimDev = 'mouse';
          if (keyAt < 0 && (inp.mx || inp.mz)) keyAt = fr;
          step(ctx, inp);
          const A = ctx.aim;
          if (inp.btn && A.on && A.line) shot[0] = { o: [A.ox, A.oy, A.oz], u: [A.ux, A.uy, A.uz] };
          const pending = shot[0];
          if (pending && inp.aim) {
            // the shot's line at 10 m along the ray the ticks aimed with
            const r = inp.aim, p10 = [r.ox + r.dx * 10, r.oy + r.dy * 10, r.oz + r.dz * 10];
            shotsUsed = Math.max(shotsUsed, lineGap(pending.o, pending.u, p10));
          }
          return 'go';
        },
      }, acc, dt, 5, true);
      acc = res.acc;
      const alpha = Math.max(0, Math.min(1, acc / dt));
      // the renderer's drawn position (render/renderer.ts render): between the last two ticks, or with the experiment's
      // "Draw at the frame's moment" the latest tick carried forward by its velocity
      const pr = c.x.on && c.x.predict;
      const fx = pr ? P.x + (P.x - P.px) * alpha : P.px + (P.x - P.px) * alpha, fz = pr ? P.z + (P.z - P.pz) * alpha : P.pz + (P.z - P.pz) * alpha;
      let fy = pr ? (P.grounded && !P.pgrounded ? P.y : P.y + (P.y - P.py) * alpha) : P.py + (P.y - P.py) * alpha;
      if (pr && fy < P.y) { const g = ctx.world.support(fx, fz, P.y + 0.05); if (g > -Infinity && fy < g) fy = Math.min(P.y, g); }
      rig.update({ dt: frameDt, x: fx, y: fy, z: fz, grounded: P.pgrounded && P.grounded, eye: an.eye.up, height: an.height, outline: out, law: lawFor(P.species.id), lookYaw: 0, lookPitch: 0, probe, radius: partnerFootprint(P.species, ctx.rules) || an.height / 3 });
      if (shot[0]) {
        // the crosshair the player sees after the ticks: the drawn view's ray at 10 m
        const s = rig.sample(1600, 900), p10 = [s.eye[0] + s.dir[0] * 10, s.eye[1] + s.dir[1] * 10, s.eye[2] + s.dir[2] * 10];
        shotsDrawn = Math.max(shotsDrawn, lineGap(shot[0].o, shot[0].u, p10)); shots++; shot.length = 0;
      }
      const ph = phaseOf(phases, t);
      const f = [fx, fy + rig.spriteStep, fz], e = rig.eye, r = rel(e, f);
      if (ph === phases[0].name) rest = r;
      // the body's centre on the screen (its height share), from the drawn view
      const s = rig.sample(1600, 900), dx = f[0] - s.eye[0], dy = f[1] + an.height / 2 - s.eye[1], dz = f[2] - s.eye[2];
      const ahead = dx * s.dir[0] + dy * s.dir[1] + dz * s.dir[2], up = dy * Math.cos(s.viewPitch) + (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) * Math.sin(s.viewPitch);
      const sy = up / ahead / (2 * Math.tan(s.fov / 2));
      if (ph === phases[0].name) restScreen = [sy];
      if (rest && restScreen) {
        const d = Math.hypot(r[0] - rest[0], r[1] - rest[1], r[2] - rest[2]);
        const q = per.get(ph) ?? { n: 0, sum2: 0, most: 0, screen: 0 };
        q.n++; q.sum2 += d * d; q.most = Math.max(q.most, d); q.screen = Math.max(q.screen, Math.abs(sy - restScreen[0]));
        per.set(ph, q);
      }
      if (process.env.CAMX_TRACE && c.name === process.env.CAMX_TRACE && hz === Number(process.env.CAMX_HZ ?? hz) && ph === 'jump') console.log(fr, t.toFixed(3), 'feet', fx.toFixed(2), fy.toFixed(2), fz.toFixed(2), 'sim', P.y.toFixed(2), P.py.toFixed(2), P.grounded, P.pgrounded, 'lens', e.map((v) => v.toFixed(2)).join(','), 'rel', r.map((v) => v.toFixed(2)).join(','), 'keep', rig.keeping, 'lift', rig.lift.toFixed(2), 'moves', rig.moves);
      rig.moves = 0;
      if (ph === 'running') { interpSum += Math.hypot(P.x + (P.x - P.px) * alpha - fx, P.z + (P.z - P.pz) * alpha - fz); interpN++; }
      if (keyAt >= 0 && lensMovedAt < 0 && lastLens && Math.hypot(e[0] - lastLens[0], e[2] - lastLens[2]) > 0.005) lensMovedAt = fr;
      lastLens = [...e];
      if (flickFrame >= 0) {
        const turned = Math.abs(Math.atan2(Math.sin(rig.yaw - flickYaw0), Math.cos(rig.yaw - flickYaw0)));
        if (turned90 < 0 && turned >= 0.27) turned90 = fr - flickFrame;
        if (turnedAll < 0 && turned >= 0.3 - 1e-6) turnedAll = fr - flickFrame;
      }
    }
    return { per, keyFrames: lensMovedAt >= 0 ? lensMovedAt - keyAt : -1, turned90, turnedAll, interp: interpN ? interpSum / interpN : 0, shotsUsed, shotsDrawn, shots };
  } finally { disposeRun(ctx); }
}

/** the distance from point p to the line through o along unit u */
function lineGap(o: number[], u: number[], p: number[]): number {
  const v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], k = v[0] * u[0] + v[1] * u[1] + v[2] * u[2];
  return Math.hypot(v[0] - u[0] * k, v[1] - u[1] * k, v[2] - u[2] * k);
}

const move = (yaw: number, fwd: number, right: number): Pick<InputFrame, 'mx' | 'mz'> =>
  ({ mx: Math.sin(yaw) * fwd - Math.cos(yaw) * right, mz: Math.cos(yaw) * fwd + Math.sin(yaw) * right });
const main = (t: number, yaw: number): InputFrame => {
  const ph = phaseOf(PHASES, t);
  const i: InputFrame = { ...NO_INPUT };
  if (ph === 'run start' || ph === 'running') Object.assign(i, move(yaw, 1, 0));
  if (ph === 'strafe+fire') { Object.assign(i, move(yaw, 0, 1)); if (Math.floor(t * 4) !== Math.floor((t - 1 / 60) * 4)) { i.btn = BTN.basic; i.press = BTN.basic; } }
  if (ph === 'jump' && t < 3.52) i.jump = true;
  return i;
};
// the ledge: the body walks backward off its edge, so the camera behind it falls through open air beside it
const LEDGE: Box[] = [{ x0: -6, x1: 6, z0: -2, z1: 10, top: 2, walk: true }];
const drop = (t: number, yaw: number): InputFrame => ({ ...NO_INPUT, ...(phaseOf(DROP, t) === 'back off 2.0 m' && t < 0.9 ? move(yaw, -1, 0) : {}) });
// three steps of 0.15 m each 0.6 m deep, walked up at a run
const STEPS: Box[] = [0, 1, 2].map((k) => ({ x0: -4, x1: 4, z0: 2 + 0.6 * k, z1: 8, top: 0.15 * (k + 1), walk: true }));
const stairs = (t: number, yaw: number): InputFrame => ({ ...NO_INPUT, ...(phaseOf(STAIRS, t) === 'up 3 steps' && t < 1.4 ? move(yaw, 1, 0) : {}) });

for (const hz of HZ) {
  console.log(`\n== ${hz} Hz display, sim at 60 Hz, ${SPECIES}`);
  for (const c of CAMS) {
    const a = ride(c, hz, [], [0, 0], PHASES, main, 4.7);
    const b = ride(c, hz, LEDGE, [0, -1.2], DROP, drop), d = ride(c, hz, STEPS, [0, 0], STAIRS, stairs);
    const cells = [...a.per, ...b.per, ...d.per].filter(([k]) => !k.startsWith('stand')).map(([k, q]) => `${k} ${q.most.toFixed(2)}/${Math.sqrt(q.sum2 / q.n).toFixed(2)} m ${(q.screen * 100).toFixed(1)}%`);
    console.log(`${c.name.padEnd(20)} mouse→view 90 % in ${a.turned90} frames, all in ${a.turnedAll}; key→lens ${a.keyFrames} frames; body drawn ${a.interp.toFixed(3)} m behind where it is at the frame's moment; shots off the crosshair seen when firing ${a.shotsUsed.toFixed(3)} m at 10 m; the crosshair drawn after has moved ${a.shotsDrawn.toFixed(3)} m with the body (${a.shots} shots)`);
    console.log(`${''.padEnd(20)} tracking (most / rms, body on screen): ${cells.join('; ')}`);
  }
}
