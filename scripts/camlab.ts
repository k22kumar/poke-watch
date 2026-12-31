// The camera's wall exercise, measured (task CR, docs/tasks/camera-review.md; owner, 2026-11-28: "turn, jump, dash,
// and aim near a wall to check for camera clipping or sudden shifts"). The game's rig (render/rig3d.ts) rides a
// scripted run beside the range's 2 m terrace wall, tick by tick, with the game's world probe (render/rigworld.ts).
// Prints per body:
//   clip     ticks the lens ends within its clearance of a solid, and ticks it is under the ground's surface
//   shifts   the arm in use (back distance + side offset) changing in one tick: the largest change, and how many ticks
//            it changes by over 0.25 m and over 1 m (rigstats' "hop")
//   pulled   the share of ticks the arm is shorter than wanted; fade: the share the body dissolves for the lens's
//            distance to it; the nearest the lens comes to the body
// Clip and under ground are the gate (--gate: exit 1 on any tick of either); the rest are diagnostics. Sprite outlines
// are the class fallback (Node decodes no art).
// usage: npx tsx scripts/camlab.ts [--species id,id,…|ladder] [--gate] (on the 3D range; the tile range and --physics
// went at X1b-3)
import '../tests/setup/physics';
import '../tests/setup/nav';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { classOutline } from '../src/render/framing';
import { Rig3D } from '../src/render/rig3d';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { createRun, disposeRun, step } from '../src/sim/run';
import { worldOf } from '../src/sim/worldquery';
import { NO_INPUT, type InputFrame } from '../src/sim/types';
import { LAB_LADDER } from '../src/ui/camlab';

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const named = opt('--species', 'tynamo,diglett,azurill,dugtrio,charmander,hariyama,celesteela,wailord,eternatus');
const species = named === 'ladder' ? [...LAB_LADDER] : named.split(',');
if (argv.includes('--physics')) throw new Error('--physics was removed (X1b-3: every run is on the 3D stack)');
const gate = argv.includes('--gate');

const D2R = Math.PI / 180, TICK = 1 / 60;
/** the script: [from s, to s, input, look yaw rad/s (+ right), look pitch rad/s (+ down)] */
type Beat = [number, number, Partial<InputFrame>, number, number];
const SCRIPT: Beat[] = [
  [0, 1, {}, 0, 0],                                    // stand 1.5 m east of the wall, looking east: the wall is behind the lens
  [1, 2, { mx: -1 }, 0, 0],                            // back into the wall
  [2, 5, {}, (2 * Math.PI) / 3, 0],                    // a full turn to the right against it
  [5, 5.2, { jump: true }, 0, 0], [5.2, 5.8, {}, 0, 0], [5.8, 6, { jump: true }, 0, 0], [6, 6.5, {}, 0, 0],
  [6.5, 6.52, { mx: 1, dash: true }, 0, 0], [6.52, 7.5, { mx: 1 }, 0, 0],   // dash away east
  [7.5, 8.6, { mx: -1 }, 0, 0],                        // and back to the wall
  [8.6, 9.5, { mz: -1 }, 0, 0], [9.5, 9.7, { mz: -1, jump: true }, 0, 0], [9.7, 10.5, { mz: -1 }, 0, 0], // run north along it, a jump on the way
  [10.5, 11.5, {}, 0, -40 * D2R], [11.5, 12.5, {}, 0, 60 * D2R], [12.5, 13, {}, 0, -20 * D2R],            // aim up, then down, by the wall
  [13, 14.5, { mz: 1 }, -Math.PI / 1.5, 0],            // turn left through half a circle while walking south
];
const END = SCRIPT[SCRIPT.length - 1][1];

console.log(`the wall exercise on the 3D range, ${Math.round(END / TICK)} ticks`);
let failed = 0;
for (const id of species) {
  const sp = SPECIES_BY_ID[id];
  if (!sp) { console.log(`${id}: not a species`); failed++; continue; }
  const ctx = createRun({ seed: 1, species: id });
  try {
    const P = ctx.player, W = new RigWorld(worldOf(ctx), new PropIndex(ctx.world.model));
    // 1.5 m east of the terrace's east face (the terrace is 16 m west of the spawn's column, 15 to 33 m north of it)
    const x0 = ctx.world.spawn[0] - 17, z0 = ctx.world.spawn[1] - 23.5;
    P.x = P.px = x0; P.z = P.pz = z0; P.y = P.py = ctx.world.height(x0, z0); P.facing = Math.PI / 2;
    const body = bodyOf(sp, ctx.rules.size), an = anatomyOf(sp, ctx.rules), outline = classOutline(body.visualM);
    const rig = new Rig3D();
    rig.snapTo(P.x, P.y, P.z, Math.PI / 2);
    const st = { n: 0, clip: 0, under: 0, pulled: 0, fade: 0, max: 0, q: 0, hop: 0, gap: Infinity };
    let last: [number, number] | null = null;
    for (let t = 0; t < END - 1e-9; t += TICK) {
      const b = SCRIPT.find((s) => t >= s[0] - 1e-9 && t < s[1] - 1e-9);
      if (b && (b[3] || b[4])) rig.look(b[3] * TICK, b[4] * TICK);
      step(ctx, { ...NO_INPUT, ...(b ? b[2] : {}) } as InputFrame);
      rig.update({ dt: TICK, x: P.x, y: P.y, z: P.z, grounded: P.pgrounded && P.grounded, eye: an.eye.up, height: an.height, outline, lookYaw: 0, lookPitch: 0, probe: W,
        radius: partnerFootprint(sp, ctx.rules) || an.height / 3, support: ctx.world.supportAt(P.x, P.y, P.z), fall: { vy: P.vy, gravity: ctx.rules.player.gravity, under: (a: number, b: number, c: number) => ctx.world.supportAt(a, b, c) } });
      st.n++;
      const e = rig.eye;
      if (W.near(e[0], e[1], e[2]) && Math.hypot(e[0] - rig.origin[0], e[2] - rig.origin[2]) > 0.05) st.clip++;
      if (e[1] < ctx.world.height(e[0], e[2]) - 1e-6) st.under++;
      if (rig.pulled) st.pulled++;
      if (rig.ownFade(rig.lensGap) > 0) st.fade++;
      st.gap = Math.min(st.gap, rig.lensGap);
      if (last) { const d = Math.abs(rig.boomUsed - last[0]) + Math.abs(rig.shoulderUsed - last[1]); st.max = Math.max(st.max, d); if (d > 0.25) st.q++; if (d > 1) st.hop++; }
      last = [rig.boomUsed, rig.shoulderUsed];
    }
    if (st.clip || st.under) failed++;
    const pct = (a: number) => ((100 * a) / st.n).toFixed(1).padStart(5);
    console.log(`${id.padEnd(11)} arm ${rig.backWant.toFixed(2).padStart(5)} m  clip ${String(st.clip).padStart(3)}  under ground ${String(st.under).padStart(3)}  largest shift ${st.max.toFixed(2)} m  over 0.25 m ${String(st.q).padStart(3)}  hops ${String(st.hop).padStart(2)}  pulled ${pct(st.pulled)} %  fade ${pct(st.fade)} %  nearest ${st.gap.toFixed(2)} m`);
  } finally { disposeRun(ctx); }
}
if (gate) {
  console.log(failed ? `FAILED: ${failed} bodies with the lens within its clearance or under the ground` : 'PASS');
  process.exit(failed ? 1 : 0);
}
