// Task CT (docs/tasks/CT.md): the game's camera in the tight places of the 3D range (`?mesh=range`,
// src/rules/maps/range.ts), as scripted input tracks, and the measure scripts/camtight.ts prints and
// tests/rig3d-tight.test.ts pins.
//
// Each case walks the player from the spawn to its start (`place`, no camera), then runs `ticks` ticks of `input` with
// the rig looking along `yaw` (rad: π looks north, −z; 0 south). `measure` rides the rig on the run tick by tick with
// the page's frame (render/renderer.ts: the feet as drawn, the sim's support flag, the anatomy table's eye and height,
// the size class's outline) and the page's probe (render/rigworld.ts rigWorldFor over the run's
// world seam and the map's model), and records per frame what the owner saw go wrong (2026-12-02): the lens's distance
// to the origin (a first-person moment is the lens at the eye), its fade, whether the lens is behind a solid seen from
// the origin or under the ground, how far the origin sits under the eye, and the lens's move from the last frame.
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { createRun, disposeRun, step } from '../../src/sim/run';
import { RANGE } from '../../src/mods';
import { NO_INPUT, type InputFrame, type SimContext } from '../../src/sim/types';
import { worldOf } from '../../src/sim/worldquery';
import type { MeshWorld } from '../../src/sim/meshworld';
import { anatomyOf } from '../../src/rules/anatomy';
import { SPECIES_BY_ID } from '../../src/rules/species';
import { bodyOf, partnerFootprint } from '../../src/rules/sizing';
import { cardPoint, classOutline } from '../../src/render/framing';
import { Rig3D, RIG_MOVE } from '../../src/render/rig3d';
import { rigWorldFor } from '../../src/render/rigworld';
import { RayHit, SK } from '../../src/world/sight';

export interface TightCase {
  id: string;
  /** what the case does, in a line */
  note: string;
  yaw: number;
  ticks: number;
  /** the mesh map (default `range`; task SH3: `shapeground`, opened with the shape switch) */
  map?: string;
  place(ctx: SimContext): void;
  input(ctx: SimContext, t: number): Partial<InputFrame>;
  /** the view turned before tick t's frame, as the page turns it (render/renderer.ts look → Rig3D.look, between frames):
   *  [dyaw, dpitch] in rad (+ turns right, + looks down). Absent: the view holds `yaw` (task CE) */
  look?(t: number): [number, number] | null;
  /** the point the player keeps the crosshair on (a moving target, m), turning the view before every frame by just what
   *  that takes (task TW3-P). With it, `look` is not read */
  track?(ctx: SimContext, t: number): [number, number, number];
}

/** walk at (x, z) at full stick; null within `stop` m */
export function toward(ctx: SimContext, x: number, z: number, stop = 0.25): Partial<InputFrame> | null {
  const P = ctx.player, dx = x - P.x, dz = z - P.z, L = Math.hypot(dx, dz);
  return L < stop ? null : { mx: dx / L, mz: dz / L };
}

/** walk the waypoints from where the player stands, then stand still for `settle` ticks */
export function walk(ctx: SimContext, pts: readonly [number, number][], settle = 30, cap = 1800) {
  let i = 0;
  for (let t = 0; t < cap && i < pts.length; t++) {
    const f = toward(ctx, pts[i][0], pts[i][1]);
    if (!f) { i++; continue; }
    step(ctx, { ...NO_INPUT, ...f });
  }
  if (i < pts.length) throw new Error(`tightcases: did not reach ${pts[i]} (at ${ctx.player.x.toFixed(2)}, ${ctx.player.z.toFixed(2)})`);
  for (let t = 0; t < settle; t++) step(ctx, NO_INPUT);
}

const jumpAt = (t: number, at: number): Partial<InputFrame> => (t === at ? { jump: true, jumpPressed: true } : t > at && t < at + 14 ? { jump: true, jumpPressed: false } : { jumpPressed: false });

// the terrace stairs: x −28..−26 between their cheeks (walls 3.70 m tall), rising north from z 0 to the terrace at z −4
// (2.00 m)
const STAIR_X = -27;
// rock-1: centre (−5.5, −3.5), 2.0 m along x, 1.5 m along z, 1.45 m tall (its collider; archetypes.ts rock)
const ROCK: [number, number] = [-5.5, -3.5];

/** jump at rock-1 from heading `k` × 45°, jumping at tick `jt`, the view looking along the approach, then walk along
 *  the edge it reached, one way and back */
export function rockSweep(k: number, jt: number): TightCase {
  const a = (k * Math.PI) / 4, ux = Math.sin(a), uz = Math.cos(a), [cx, cz] = ROCK;
  return {
    id: `rock-sweep-${k}-${jt}`, note: `approach the rock heading ${k * 45}°, jump at tick ${jt}, walk along its edge`, yaw: a, ticks: 220,
    place: (ctx) => walk(ctx, [[cx - ux * 4.2, cz - uz * 4.2]]),
    input: (ctx, t) => t < 60 ? { ...(toward(ctx, cx - ux * 0.6, cz - uz * 0.5, 0.05) ?? {}), ...jumpAt(t, jt) }
      : { ...(toward(ctx, cx - ux * 0.6 + uz * (t < 140 ? 1.5 : -1.5), cz - uz * 0.5 - ux * (t < 140 ? 1.5 : -1.5), 0.05) ?? {}), jumpPressed: false },
  };
}

/** every rock sweep: 8 headings × 3 jump times */
export const rockSweeps = (): TightCase[] => [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => [2, 8, 14].map((jt) => rockSweep(k, jt)));

export function tightCases(): TightCase[] {
  return [
    {
      id: 'stairs-up', note: 'walk up the terrace stairs between their cheeks, looking up them', yaw: Math.PI, ticks: 150,
      place: (ctx) => walk(ctx, [[-20, 5], [STAIR_X, 4]]),
      input: (ctx) => toward(ctx, STAIR_X, -9) ?? {},
    },
    {
      id: 'stairs-dash', note: 'walk up the stairs and dash on the flight', yaw: Math.PI, ticks: 150,
      place: (ctx) => walk(ctx, [[-20, 5], [STAIR_X, 4]]),
      input: (ctx, t) => ({ ...(toward(ctx, STAIR_X, -9) ?? {}), dash: ctx.player.z < 0.6 && ctx.player.z > 0 && t < 120 }),
    },
    {
      id: 'stairs-down', note: 'walk down the flight from the terrace, looking down it', yaw: 0, ticks: 150,
      place: (ctx) => walk(ctx, [[-20, 5], [STAIR_X, 4], [STAIR_X, -8]]),
      input: (ctx) => toward(ctx, STAIR_X, 5) ?? {},
    },
    {
      id: 'stairs-down-dash', note: 'dash down the flight from the terrace', yaw: 0, ticks: 120,
      place: (ctx) => walk(ctx, [[-20, 5], [STAIR_X, 4], [STAIR_X, -8]]),
      input: (ctx, t) => ({ ...(toward(ctx, STAIR_X, 5) ?? {}), dash: ctx.player.z > -4.6 && ctx.player.z < -4 && t < 100 }),
    },
    {
      id: 'rock-side', note: 'jump onto the rock from its east side, land on the east edge, walk off the far side', yaw: -Math.PI / 2, ticks: 200,
      place: (ctx) => walk(ctx, [[-2, -3.5]]),
      input: (ctx, t) => ({ ...(toward(ctx, t < 90 ? -4.85 : -9, -3.5, 0.05) ?? {}), ...jumpAt(t, 6) }),
    },
    // jump onto the rock's east edge (x −4.50) from the east, landing at x `lx`, then walk along the edge north and
    // back south: the body near the edge, partly over it
    ...[-4.95, -4.8, -4.7, -4.6].map((lx): TightCase => ({
      id: `rock-along${lx}`, note: `land on the rock's east edge at x ${lx} and walk along it`, yaw: -Math.PI / 2, ticks: 260,
      place: (ctx) => walk(ctx, [[-1.5, -3.2]]),
      input: (ctx, t) => {
        if (t < 70) return { ...(toward(ctx, lx, -3.2, 0.05) ?? {}), ...jumpAt(t, 4) };
        return { ...(toward(ctx, lx, t < 160 ? -4.0 : -3.0, 0.05) ?? {}), jumpPressed: false };
      },
    })),
    // the pond: the wade tier x 18..22 (bed −0.55), the swim tier x 22..30 (bed −1.20), the dive tier x 30..34
    // (bed −3.25), z 20..32, the surface at −0.25 (the tile model's liquid rule: a body floats at it, D15)
    {
      id: 'pond', note: 'walk into the pond and on into the deep tier', yaw: 0, ticks: 360,
      place: (ctx) => walk(ctx, [[16, 12], [20, 17]]),
      input: (ctx, t) => (t < 120 ? toward(ctx, 20, 26) : toward(ctx, 32, 26)) ?? {},
    },
    {
      id: 'pond-jump', note: 'run at the pond and jump in from the bank', yaw: Math.PI / 2, ticks: 240,
      place: (ctx) => walk(ctx, [[16, 12], [14, 26]]),
      input: (ctx, t) => ({ ...(toward(ctx, 33, 26) ?? {}), ...jumpAt(t, 30) }),
    },
    {
      id: 'pond-dash', note: 'dash into the pond from the bank, swim across, dash out onto the far bank', yaw: Math.PI / 2, ticks: 200,
      place: (ctx) => walk(ctx, [[16, 12], [15, 26]]),
      input: (ctx, t) => ({ ...(toward(ctx, 33, 26) ?? {}), dash: t === 20 || t === 120 }),
    },
    {
      id: 'pond-descend', note: 'swim into the pond holding descend', yaw: 0, ticks: 300,
      place: (ctx) => walk(ctx, [[16, 12], [24, 17]]),
      input: (ctx) => ({ ...(toward(ctx, 26, 27) ?? {}), my: -1 }),
    },
  ];
}

export interface TightRow {
  t: number; x: number; y: number; z: number; grounded: boolean;
  /** the lens's distance to the origin (m) */
  dist: number;
  /** the arm and the shoulder in use (m) */
  arm: number; side: number;
  /** the origin under the eye (m: the anatomy table's eye over the feet less the origin's) */
  drop: number;
  /** the lens's distance to the body and the body's fade */
  gap: number; fade: number;
  /** the lens is behind a solid seen from the origin; under the ground; under a liquid's surface */
  behind: boolean; under: boolean; wet: boolean;
  /** the lens's move since the last frame (m) */
  jump: number;
  /** the stair offset in use (m) */
  step: number;
  /** the law's shoulder for the body (m) */
  shoulder: number;
  /** the lens's move since the last frame against the same rig's with nothing in the way, in the view's own frame (m;
   *  task CE): what the world made the camera do, apart from the body's own move, the view's turn and the stair smoothing */
  rel: number;
  /** the body's own move since the last frame (m) */
  body: number;
  /** the rig's RIG_MOVE bits of the frame's update, and of its look() between frames */
  moves: number; lookMoves: number;
  /** the lens is behind a solid that stops it (not a prop, which the lens passes and the scene dissolves), seen from
   *  the origin (task CE: `behind` counts props too) */
  behindSolid: boolean;
  /** how far the typical head stands under the crosshair (deg; below 0: over it) */
  head: number;
  /** following a target (TightCase.track): how far the world's part of the lens's move turned the target off the
   *  crosshair this frame (deg: what the player has to correct for the camera, not for the target); is the target hidden from
   *  the lens while the Pokémon's eye sees it, and seen by the lens while a solid hides it from the eye */
  pull: number; lost: boolean; revealed: boolean;
}

const MESH = { world: { map: 'range' } };
const SOLID = SK.bounds | SK.wall | SK.deck | SK.terrain;
const H = new RayHit();

/** ride the rig on case `c` with `species` (a fresh mesh-range run, freed after) */
export function measure(c: TightCase, species: string): TightRow[] {
  const map = c.map ?? 'range', rules = map === 'range' ? MESH : { ...MESH, world: { map, shapes: true } };
  const ctx: SimContext = createRun({ mode: RANGE, seed: 1, species, ruleOverrides: rules as never });
  const rows: TightRow[] = [];
  try {
    const P = ctx.player, W = worldOf(ctx), M = ctx.world as unknown as MeshWorld;
    c.place(ctx);
    const def = SPECIES_BY_ID[species], an = anatomyOf(def, ctx.rules), out = classOutline(bodyOf(def, ctx.rules.size).visualM);
    const rig = new Rig3D(), probe = rigWorldFor(ctx, M.model);
    // the same rig with nothing in the way: the camera the law asks for (task CE: `rel` is the lens's move against it)
    const ideal = new Rig3D();
    rig.snapTo(P.x, P.y, P.z, c.yaw); ideal.snapTo(P.x, P.y, P.z, c.yaw);
    let last: number[] | null = null, lastI: number[] | null = null, lastB: number[] | null = null;
    for (let t = 0; t < c.ticks; t++) {
      step(ctx, { ...NO_INPUT, ...c.input(ctx, t) } as InputFrame);
      // the renderer's feet: over a fall it holds the last safe height (render/renderer.ts `cy`)
      const cy = P.y < P.safeY && P.hzRecover === 'fall' ? Math.max(P.y, P.safeY) : P.y;
      rig.moves = 0;
      // the page turns the view between frames, then draws the frame (src/main.ts lookInput, render/renderer.ts)
      const goal = c.track?.(ctx, t);
      let lk = c.look?.(t);
      if (goal) {
        const v = rig.sample(16, 9), dx = goal[0] - v.eye[0], dz = goal[2] - v.eye[2], turn = v.yaw - Math.atan2(goal[0] - P.x, goal[2] - P.z);
        lk = [Math.atan2(Math.sin(turn), Math.cos(turn)), Math.atan2(v.eye[1] - goal[1], Math.hypot(dx, dz)) - v.viewPitch];
      }
      if (lk && t > 0) { rig.look(lk[0], lk[1]); ideal.look(lk[0], lk[1]); }
      const lookMoves = rig.moves;
      rig.moves = 0;
      const fr = { dt: 1 / 60, x: P.x, y: cy, z: P.z, grounded: P.pgrounded && P.grounded, eye: an.eye.up, height: an.height, outline: out, lookYaw: 0, lookPitch: 0,
        radius: partnerFootprint(def, ctx.rules) || an.height / 3, support: M.supportAt(P.x, cy, P.z), fall: { vy: P.vy, gravity: ctx.rules.player.gravity, under: (a: number, b: number, d: number) => M.supportAt(a, b, d) } };
      rig.update({ ...fr, probe });
      ideal.update({ ...fr, probe: null });
      const o = rig.origin, e = rig.eye, dx = e[0] - o[0], dy = e[1] - o[1], dz = e[2] - o[2], d = Math.hypot(dx, dy, dz);
      const behind = d > 1e-3 && W.raycast(o[0], o[1], o[2], dx / d, dy / d, dz / d, d, SOLID, H, 0, 0, 0);
      const behindSolid = behind && probe.ray(o[0], o[1], o[2], dx / d, dy / d, dz / d, d) < d - 1e-3;
      // under the ground: a ray down from well above the lens meets a surface above it
      const top = 30, under = W.raycast(e[0], e[1] + top, e[2], 0, -1, 0, top, SK.terrain | SK.deck | SK.wall, H, 0, 0, 0) && H.y > e[1] + 1e-3;
      const lv = M.liquidVolumeAt(e[0], e[2]), wet = !!lv && e[1] < lv.level!;
      const jump = last ? Math.hypot(e[0] - last[0], e[1] - last[1], e[2] - last[2]) : 0;
      // in the view's own frame (right, up, forward of the yaw both rigs share): a turn of the view and the body's own
      // move are not moves of the camera; what the world did to the lens is
      const ie = ideal.eye, wx = e[0] - ie[0], wz = e[2] - ie[2], cyw = Math.cos(rig.yaw), syw = Math.sin(rig.yaw);
      const rx = -wx * cyw + wz * syw, ry = e[1] - ie[1], rz = wx * syw + wz * cyw;
      const rel = lastI ? Math.hypot(rx - lastI[0], ry - lastI[1], rz - lastI[2]) : 0;
      let pull = 0, lost = false, revealed = false;
      if (goal) {
        const to = [goal[0] - e[0], goal[1] - e[1], goal[2] - e[2]], far = Math.hypot(...to);
        const sees = (p: readonly number[]) => { const a = goal[0] - p[0], b = goal[1] - p[1], g = goal[2] - p[2], l = Math.hypot(a, b, g); return !W.raycast(p[0], p[1], p[2], a / l, b / l, g / l, l, SOLID, H, 0, 0, 0); };
        if (lastI) {
          // the move in the view's frame, back in the world's, less its part along the line to the target
          const mr = rx - lastI[0], my = ry - lastI[1], mf = rz - lastI[2], m = [-mr * cyw + mf * syw, my, mr * syw + mf * cyw];
          const along = (m[0] * to[0] + m[1] * to[1] + m[2] * to[2]) / far;
          pull = (Math.atan2(Math.sqrt(Math.max(0, m[0] ** 2 + m[1] ** 2 + m[2] ** 2 - along * along)), far) * 180) / Math.PI;
        }
        const eyeSees = sees(o), lensSees = sees(e);
        lost = eyeSees && !lensSees; revealed = lensSees && !eyeSees;
      }
      const v = rig.sample(16, 9), hp = cardPoint(v, [P.x, cy, P.z], 0, rig.cornerTop), head = (Math.atan2(e[1] - hp[1], Math.hypot(hp[0] - e[0], hp[2] - e[2])) - v.viewPitch) * 180 / Math.PI;
      const body = lastB ? Math.hypot(P.x - lastB[0], cy - lastB[1], P.z - lastB[2]) : 0;
      last = [e[0], e[1], e[2]]; lastI = [rx, ry, rz]; lastB = [P.x, cy, P.z];
      rows.push({ t, x: P.x, y: P.y, z: P.z, grounded: P.grounded, dist: d, arm: rig.boomUsed, side: rig.shoulderUsed, drop: an.eye.up - (o[1] - P.y), gap: rig.lensGap, fade: rig.ownFade(rig.lensGap), behind, under, wet, jump, step: rig.stepOffset, shoulder: rig.shoulderWant, rel, body, moves: rig.moves, lookMoves, behindSolid, head, pull, lost, revealed });
    }
  } finally { disposeRun(ctx); }
  return rows;
}

/** a case's run in numbers */
export interface TightSummary {
  minDist: number; near: number; faded: number; behind: number; under: number; wet: number; maxDrop: number; maxJump: number; jumps: number; maxStep: number; shoulder: number;
  /** task CE: the largest move against the unblocked rig (m), the frames over JERK m, and the tick of the largest */
  maxRel: number; jerks: number; relAt: number;
  /** frames behind a solid that stops the lens (props excepted) */
  behindSolid: number;
  /** following a target: the largest pull off it in a frame (deg), the frames it was lost and revealed (TightRow) */
  maxPull: number; lost: number; revealed: number;
  /** the least the typical head stood under the crosshair (deg) */
  minHead: number;
}
/** a frame's move against the unblocked rig over this is abrupt (m; task CE starts from CT's 0.5 m in one frame) */
export const JERK = 0.5;
/** the names of a frame's RIG_MOVE bits */
export function movesOf(m: number): string {
  return (Object.keys(RIG_MOVE) as (keyof typeof RIG_MOVE)[]).filter((k) => m & RIG_MOVE[k]).join('+') || '-';
}
export function summarise(rows: readonly TightRow[]): TightSummary {
  const cnt = (f: (r: TightRow) => boolean) => rows.filter(f).length, max = (f: (r: TightRow) => number) => Math.max(...rows.map(f));
  return {
    minDist: Math.min(...rows.map((r) => r.dist)), near: cnt((r) => r.dist < 0.5), faded: cnt((r) => r.fade > 0.5),
    behind: cnt((r) => r.behind), under: cnt((r) => r.under), wet: cnt((r) => r.wet),
    maxDrop: max((r) => r.drop), maxJump: max((r) => r.jump), jumps: cnt((r) => r.jump > 0.5), maxStep: max((r) => Math.abs(r.step)), shoulder: rows[0]?.shoulder ?? 0,
    maxRel: max((r) => r.rel), jerks: cnt((r) => r.rel > JERK), relAt: rows.reduce((b, r) => (r.rel > rows[b].rel ? r.t : b), 0), behindSolid: cnt((r) => r.behindSolid),
    maxPull: max((r) => r.pull), lost: cnt((r) => r.lost), revealed: cnt((r) => r.revealed), minHead: Math.min(...rows.map((r) => r.head)),
  };
}

// ---- the shape test ground's enclosed places (task SH3; docs/SHAPES.md 6.4): the camera's pull-in walking into and out
// of the tunnel, under the root arch and under the root bridge, and along the crest and over the bridge. The view looks
// along the walk. The trainer of a size class the place refuses is stopped at its mouth (its camera is still measured)
const E_ = Math.PI / 2, N_ = Math.PI, W_ = -Math.PI / 2;
/** the ways up: to the west terrace, and to the arch terrace by the east terrace */
const UP_WEST: [number, number][] = [[10, 18.8], [14, 18.8], [14, 11], [14, 8]];
const UP_ARCH: [number, number][] = [[10, 18.8], [21, 18.8], [21, 11], [21, -1], [21, -8.6], [18.6, -10]];

export function shapeCases(): TightCase[] {
  const go = (id: string, note: string, yaw: number, from: [number, number][], to: [number, number], ticks: number): TightCase => ({
    id, note, yaw, ticks, map: 'shapeground',
    place: (ctx) => walk(ctx, from),
    input: (ctx) => toward(ctx, to[0], to[1], 0.3) ?? {},
  });
  return [
    go('tunnel', 'walk east into the tunnel (1.45 m clear), through it and out', E_, [[3, -16]], [13.5, -16], 240),
    go('arch-under', 'walk north under the root arch (3.70 m clear) and out', N_, [[13, -5]], [13, -14], 200),
    go('bridge-under', 'walk south along the lower path under the root bridge (1.40 m clear) and out', 0, [[17.5, 2.5]], [17.5, 13], 220),
    go('crest', 'walk west along the arch\'s crest (4.30 m, 1.6 m wide) from the arch terrace', W_, UP_ARCH, [10.4, -10], 180),
    go('bridge-over', 'walk east over the root bridge from the west terrace', E_, UP_WEST, [21.5, 8], 160),
  ];
}

// ---- task CE (docs/tasks/CE.md): the camera in enclosed places, as the owner moves through them on walk 2 (2026-12-04):
// walking, dashing and jumping, turning the view. Each place is walked in five ways, the view turned as the page turns
// it (between frames, render/renderer.ts look):
//   walk    the view held along the walk (the SH3 and CT tracks)
//   turn    the view swept left and right (±CE_LOOK.sweep rad, a CE_LOOK.period s period) and up and down
//           (±CE_LOOK.pitch rad): a player looking about as they walk
//   flick   a fast turn of CE_LOOK.flick rad over CE_LOOK.flickFrames frames every CE_LOOK.flickEvery ticks, alternating
//           right and left: a player snapping round
//   dash    the turn, with a dash every CE_LOOK.dashEvery ticks
//   jump    the turn, with a jump every CE_LOOK.jumpEvery ticks
//   track   the crosshair kept on a target that runs CE_TARGET.ahead m ahead and dodges from side to side (task TW3-P: the
//           owner's "tracking a moving target through the tunnel and turning down the stairs"). Between the tunnel's walls
//           the target runs straight on
/** the view turns and the actions of the CE variants (a measure's inputs, not game numbers) */
export const CE_LOOK = { sweep: 1.2, period: 2.5, pitch: 0.2, flick: 2.0, flickFrames: 8, flickEvery: 50, dashEvery: 45, jumpEvery: 40 };
export const CE_TARGET = { ahead: 7, side: 4, period: 3.5, height: 0.8 };
export type CeVariant = 'walk' | 'turn' | 'flick' | 'dash' | 'jump' | 'track';
export const CE_VARIANTS: readonly CeVariant[] = ['walk', 'turn', 'flick', 'dash', 'jump', 'track'];

/** the target of the `track` runs: ahead of the player along the walk, dodging across it, on the ground under it */
function dodging(c: TightCase): NonNullable<TightCase['track']> {
  const T = CE_TARGET, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let y = NaN, from = -1;
  return (ctx, t) => {
    if (t === 0) { y = NaN; from = -1; }
    const P = ctx.player, x = P.x + fx * T.ahead, z = P.z + fz * T.ahead;
    if (from < 0 && (c.id !== 'tunnel' || x > 12.5)) from = t;
    const s = from < 0 ? 0 : T.side * Math.sin((2 * Math.PI * (t - from)) / (T.period * 60));
    const gx = x + fz * s, gz = z - fx * s, g = (ctx.world as unknown as MeshWorld).supportAt(gx, P.y + 1, gz);
    const want = (g > -Infinity ? g : P.y) + T.height;
    y = Number.isNaN(y) ? want : y + (want - y) * 0.15; // it steps up and down smoothly
    return [gx, y, gz];
  };
}

/** the turn: the derivative of a sweep, per frame */
function sweepLook(t: number): [number, number] {
  const w = (2 * Math.PI) / (CE_LOOK.period * 60);
  return [CE_LOOK.sweep * w * Math.cos(w * t), CE_LOOK.pitch * 1.7 * w * Math.cos(1.7 * w * t)];
}
function flickLook(t: number): [number, number] | null {
  const k = t % CE_LOOK.flickEvery, n = Math.floor(t / CE_LOOK.flickEvery);
  return k < CE_LOOK.flickFrames ? [((n % 2 ? -1 : 1) * CE_LOOK.flick) / CE_LOOK.flickFrames, 0] : null;
}

/** case `c` walked the way `v` names */
export function ceVariant(c: TightCase, v: CeVariant): TightCase {
  if (v === 'walk') return c;
  if (v === 'track') return { ...c, id: `${c.id}+track`, note: `${c.note} (track)`, ticks: Math.max(c.ticks, 300), track: dodging(c) };
  const look = v === 'flick' ? flickLook : sweepLook;
  const input = v === 'dash' ? (ctx: SimContext, t: number) => ({ ...c.input(ctx, t), dash: t % CE_LOOK.dashEvery === 10 })
    : v === 'jump' ? (ctx: SimContext, t: number) => ({ ...c.input(ctx, t), ...jumpAt(t % CE_LOOK.jumpEvery, 6) })
    : c.input;
  return { ...c, id: `${c.id}+${v}`, note: `${c.note} (${v})`, look, input };
}

/** the enclosed places CE walks: the test ground's (SH3's, and the west half's overhang and stair between walls) and
 *  the range's tight places (CT's stairs and rock) */
export function enclosedCases(): TightCase[] {
  // walk a route of waypoints in turn
  const route = (id: string, note: string, yaw: number, from: [number, number][], pts: [number, number][], ticks: number): TightCase => {
    let i = 0;
    return {
      id, note, yaw, ticks, map: 'shapeground',
      place: (ctx) => { i = 0; walk(ctx, from); },
      input: (ctx) => { let f = toward(ctx, pts[i][0], pts[i][1], 0.3); while (!f && i < pts.length - 1) { i++; f = toward(ctx, pts[i][0], pts[i][1], 0.3); } return f ?? {}; },
    };
  };
  const shape = shapeCases().filter((c) => c.id !== 'bridge-over');
  const range = new Map(tightCases().map((c) => [c.id, c]));
  return [
    ...shape,
    // the overhang: a slab 2.0 m clear east of its rock base (x −18.8..−17.2, z −1.7..1.7): in under it from the east,
    // to the base, and back out
    route('overhang', 'walk west in under the overhang to its rock base and back out east', W_, [[-12, 0]], [[-18.4, 0], [-18.4, 1.2], [-12, 1.2]], 300),
    // the test ground's stair between walls: up the slope (between its walls) to the first terrace, up the worn stair
    // (between its walls, 3.3 m) to the second, and back down
    route('sg-stair', 'walk up the slope and the worn stair between their walls, then back down', W_, [[-3, 14.2]], [[-9.5, 14.2], [-13.8, 14.2], [-9.5, 14.2], [-3, 14.2]], 420),
    range.get('stairs-up')!, range.get('stairs-down')!, range.get('rock-side')!, range.get('rock-along-4.8')!,
  ];
}

/** the bodies CE measures, one of each size class and a giant of the largest (Wailord) */
export const CE_SPECIES = ['tynamo', 'charmander', 'croconaw', 'tauros', 'hariyama', 'wailord'];
