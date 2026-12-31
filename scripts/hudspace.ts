// How often the Pokémon, or the ring under it, is behind the split HUD (task HC item 13; docs/COMBAT_HUD.md "Built"): a
// diagnostic for the owner's verdict, never a gate. Every hero stands, runs, backs off, dashes, jumps and attacks on open
// ground through the sim, with the game's own camera behind it (render/rig3d.ts). Each tick the pixels of its drawn frame
// and its ring (render/signalfill.ts own-marker) are put on a 1920 × 1080 screen and compared with the two groups' places.
// The crosshair stays level and the view does not turn. The picture's small added sway (assets/measure.ts) is left out.
// usage: npx tsx scripts/hudspace.ts [hero[,hero…]]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { TEXELS_PER_METRE, type AnimState } from '../src/assets/art';
import { anatomyOf } from '../src/rules/anatomy';
import { shippedCamera } from '../src/rules/camera';
import { PROTOTYPE } from '../src/rules/heroes';
import { SPLIT } from '../src/rules/hud';
import { partnerFootprint } from '../src/rules/sizing';
import { cardPoint, seen } from '../src/render/framing';
import { Rig3D } from '../src/render/rig3d';
import { rigWorldFor } from '../src/render/rigworld';
import { aimRayOf } from '../src/render/hostframe';
import { RANGE } from '../src/mods';
import { createRun, disposeRun, step } from '../src/sim/run';
import { BTN, NO_INPUT, type InputFrame } from '../src/sim/types';
import { actionsLeft, actionsWidth } from '../src/ui/splitfit';
import { testMap } from '../tests/fixtures/testmaps';
import { frameAlpha, spriteOutline } from './lib/silhouette';

const W = 1920, H = 1080, RING = 0.72;
const heroes = process.argv[2] ? process.argv[2].split(',') : [...PROTOTYPE];

type Rect = [number, number, number, number];
const X = SPLIT, floor = H - X.layout.bottom, NUMBER = 128;
/** the two groups' places: the health bar with its number and the status row over it; the actions from their tiles' top edge */
const HEALTH: Rect[] = [
  [W / 2 - X.layout.clear - X.health.width - X.health.gap - NUMBER, floor - X.health.height, W / 2 - X.layout.clear, floor],
  [W / 2 - X.layout.clear - X.health.width / 2 - (X.status.places / 2) * X.status.pitch, floor - X.health.height - X.status.gap - X.status.badge - 10, W / 2 - X.layout.clear - X.health.width / 2 + (X.status.places / 2) * X.status.pitch, floor - X.health.height - X.status.gap],
];
const actions = (moves: number): Rect => [W / 2 + actionsLeft(X), floor - 31 - 24 - 8 - X.actions.tile, W / 2 + actionsLeft(X) + actionsWidth(X, 2, moves), floor];

interface Motion { name: string; clips: AnimState[]; ticks: number; tracks: ((t: number) => Partial<InputFrame>)[] }
const go = (mx: number, mz: number) => () => ({ mx, mz });
const dash = (mx: number, mz: number) => (t: number) => ({ mx, mz, dash: t === 0 });
const MOTIONS: Motion[] = [
  { name: 'standing', clips: ['idle'], ticks: 60, tracks: [go(0, 0)] },
  { name: 'running', clips: ['walk'], ticks: 90, tracks: [go(0, 1), go(1, 0), go(-1, 0)] },
  { name: 'backing off', clips: ['walk'], ticks: 90, tracks: [go(0, -1)] },
  { name: 'dashing', clips: ['walk'], ticks: 24, tracks: [dash(0, 1), dash(0, -1), dash(1, 0), dash(-1, 0)] },
  { name: 'jumping', clips: ['walk', 'idle'], ticks: 70, tracks: [(t) => ({ jump: t < 20, jumpPressed: t === 0 }), (t) => ({ mz: 1, jump: t < 20, jumpPressed: t === 0 })] },
  { name: 'attacking', clips: ['attack', 'shoot', 'charge'], ticks: 90, tracks: [(t) => ({ btn: BTN.basic, press: t === 0 ? BTN.basic : 0 }), (t) => ({ mz: 1, btn: BTN.basic, press: t === 0 ? BTN.basic : 0 })] },
];

/** a drawn frame as one span a line of pixels: [left, right, height over the feet], m */
const spans = new Map<string, [number, number, number][]>();
function spansOf(id: string, clip: AnimState, row: number, frame: number): [number, number, number][] {
  const key = `${id}|${clip}|${row}|${frame}`;
  let s = spans.get(key);
  if (s) return s;
  s = [];
  const A = frameAlpha(id, clip, row, frame) ?? frameAlpha(id, clip, 0, frame), k = spriteOutline(id)!.scale / TEXELS_PER_METRE;
  if (A) for (let y = 0; y < A.h; y++) {
    let l = -1, r = -1;
    for (let x = 0; x < A.w; x++) if (A.alpha[y * A.w + x] > 127) { if (l < 0) l = x; r = x; }
    if (l >= 0) s.push([(l - A.ax) * k, (r + 1 - A.ax) * k, (A.ay - y) * k]);
  }
  spans.set(key, s);
  return s;
}

interface Tally { /** how far the ring passes the free ground, px */ reach: number; n: number; body: [number, number]; ring: [number, number] }
const none = (): Tally => ({ reach: 0, n: 0, body: [0, 0], ring: [0, 0] });
const all = new Map(MOTIONS.map((m) => [m.name, { sum: none(), heroes: new Map<string, Tally>() }]));

const map = testMap([], 40, [0, 0]);
for (const id of heroes) {
  const ctx = createRun({ seed: 1, species: id, mode: RANGE, ruleOverrides: { world: { map } } } as never), P = ctx.player;
  try {
    ctx.enemies.clear(); ctx.bodies.clear();
    for (const M of MOTIONS) {
      const T = none();
      for (const track of M.tracks) {
        // each track starts fresh in the middle: standing, rested, its moves ready
        const rig = new Rig3D();
        rig.x = shippedCamera();
        P.x = P.px = P.z = P.pz = P.vx = P.vy = P.vz = P.kx = P.kz = P.facing = 0; P.y = P.py = ctx.world.supportAt(0, 0, 40);
        for (const m of P.moves) { m.cd = 0; m.windup = 0; }
        const an = anatomyOf(P.species, ctx.rules), outline = spriteOutline(id)!, acts = actions(Math.min(3, P.moves.length));
        const frame = () => rig.update({ dt: ctx.dt, x: P.x, y: P.y, z: P.z, grounded: P.pgrounded && P.grounded, eye: an.eye.up, height: an.height, outline: outline.outline, lookYaw: 0, lookPitch: 0, probe: rigWorldFor(ctx, ctx.world.model),
          radius: partnerFootprint(P.species, ctx.rules) || an.height / 3, support: ctx.world.supportAt(P.x, P.y, P.z), fall: { vy: P.vy, gravity: ctx.rules.player.gravity, under: (x, y, z) => ctx.world.supportAt(x, y, z) } });
        rig.snapTo(P.x, P.y, P.z, 0);
        for (let t = 0; t < 30; t++) { step(ctx, { ...NO_INPUT }); frame(); }
        P.reflex = 2;
        for (let t = 0; t < M.ticks; t++) {
          const aim = aimRayOf(rig.sample(W, H));
          step(ctx, { ...NO_INPUT, aim, aimX: aim.ox + aim.dx * 20, aimZ: aim.oz + aim.dz * 20, aimDev: 'mouse', ...track(t) } as InputFrame);
          frame();
          const V = rig.sample(W, H), zoom = H / 2 / Math.tan(V.fov / 2), tan = (deg: number) => Math.tan((deg * Math.PI) / 180);
          const put = (q: readonly [number, number, number]): [number, number] | null => { const [ax, ay, depth] = seen(V, ...q); return depth < 0.05 ? null : [W / 2 + tan(ax) * zoom, H / 2 - tan(ay) * zoom]; };
          const card = (lx: number, ly: number) => put(cardPoint(V, [P.x, P.y, P.z], lx, ly));
          const inside = (a: [number, number] | null, b: [number, number] | null, R: Rect) => !!a && !!b && a[1] >= R[1] && a[1] <= R[3] && Math.max(a[0], b[0]) >= R[0] && Math.min(a[0], b[0]) <= R[2];
          // the drawn frame: the clip's own cycle, from the side the view sees
          const clip = M.clips.find((c) => outline.clips[c].frames.length) ?? 'idle', row = (((4 + Math.round((P.facing - V.yaw) / (Math.PI / 4))) % 8) + 8) % 8, frames = (outline.clips[clip].frames[row] ?? outline.clips[clip].frames[0]).length;
          let left = false, right = false;
          for (const [l, r, h] of spansOf(id, clip, row, Math.floor(t / 6) % frames)) {
            const a = card(l, h), b = card(r, h);
            left ||= HEALTH.some((R) => inside(a, b, R)); right ||= inside(a, b, acts);
          }
          const g = ctx.world.supportAt(P.x, P.y, P.z), dots = Array.from({ length: 96 }, (_, k) => put([P.x + Math.sin((k * Math.PI) / 48) * RING, g, P.z + Math.cos((k * Math.PI) / 48) * RING]));
          // a standing Pokémon's feet are on the screen, near its middle line: otherwise the lens here is not the game's
          const feet = put([P.x, g, P.z]);
          if (M.name === 'standing' && (!feet || Math.abs(feet[0] - W / 2) > 120 || feet[1] < H / 2 || feet[1] > H * 1.2)) throw new Error(`${id}: its feet are drawn at ${feet}, off the picture`);
          T.n++;
          T.reach = Math.max(T.reach, ...dots.map((d) => (d ? Math.abs(d[0] - W / 2) - X.layout.clear : 0)));
          if (left) T.body[0]++; if (right) T.body[1]++;
          if (dots.some((d) => HEALTH.some((R) => inside(d, d, R)))) T.ring[0]++;
          if (dots.some((d) => inside(d, d, acts))) T.ring[1]++;
        }
      }
      const S = all.get(M.name)!;
      S.heroes.set(id, T);
      S.sum.n += T.n; for (const k of ['body', 'ring'] as const) for (const j of [0, 1]) S.sum[k][j] += T[k][j];
    }
  } finally { disposeRun(ctx); }
}

const pc = (a: number, n: number) => `${((100 * a) / Math.max(1, n)).toFixed(1)} %`;
console.log(`${heroes.length} heroes, 1920 × 1080, the free ground ${X.layout.clear} px each side. The share of the time that something is behind a group:\n`);
console.log('| | Body behind health | Body behind actions | Ring behind health | Ring behind actions | Heroes it ever happens to | Most |');
console.log('|---|---|---|---|---|---|---|');
for (const [name, S] of all) {
  const any = [...S.heroes].map(([id, t]) => ({ id, s: Math.max(...t.body, ...t.ring) / Math.max(1, t.n) })).filter((h) => h.s > 0).sort((a, b) => b.s - a.s);
  console.log(`| ${name} | ${pc(S.sum.body[0], S.sum.n)} | ${pc(S.sum.body[1], S.sum.n)} | ${pc(S.sum.ring[0], S.sum.n)} | ${pc(S.sum.ring[1], S.sum.n)} | ${any.length} | ${any.slice(0, 4).map((h) => `${h.id} ${pc(h.s, 1)}`).join(', ') || 'none'} |`);
}
const wide = [...all.get('standing')!.heroes].filter(([, t]) => t.reach > 0).sort((a, b) => b[1].reach - a[1].reach);
console.log(`\nStanding, the ring is wider than the free ground for ${wide.length} heroes: ${wide.map(([id, t]) => `${id} by ${t.reach.toFixed(0)} px`).join(', ') || 'none'}`);
