// The camera lab's wall exercise, measured (task CR, docs/tasks/camera-review.md; owner, 2026-11-28: "turn, jump, dash,
// and aim near a wall to check for camera clipping or sudden shifts"). Each lab camera (src/ui/camlab.ts LAB_CAMERAS)
// rides the same scripted run beside the range's 2 m terrace wall, tick by tick, with the game's world probe
// (render/rigworld.ts). Prints per body and camera:
//   clip     ticks the lens ends within its clearance of a solid, and ticks it is under the ground's surface
//   shifts   the arm in use (back distance + side offset) changing in one tick: the largest change, and how many ticks
//            it changes by over 0.25 m and over 1 m (rigstats' "hop")
//   pulled   the share of ticks the arm is shorter than wanted; fade: the share the body dissolves for the lens's
//            distance to it; the nearest the lens comes to the body
// Diagnostics for the owner's hands-on check, not marks. Sprite outlines are the class fallback (Node decodes no art).
// usage: npx tsx scripts/camlab.ts [--species id,id,…] [--physics rapier] [--follow] [--cameras id,id,…]
//   --follow: with the lab's follow-through on (LAB_FOLLOW; the largest trail is printed)
import '../tests/setup/physics';
import '../tests/setup/nav';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf } from '../src/rules/sizing';
import { classOutline } from '../src/render/framing';
import { gapFade } from '../src/render/rig3d';
import { LabRig } from '../src/render/lab/rig';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { createRun, disposeRun, step } from '../src/sim/run';
import { worldOf } from '../src/sim/worldquery';
import { NO_INPUT, type InputFrame } from '../src/sim/types';
import { fromArenaMap } from '../src/world/adapter';
import { LAB_CAMERAS, LAB_FOLLOW, applyCamera } from '../src/ui/camlab';

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const species = opt('--species', 'tynamo,diglett,azurill,dugtrio,charmander,hariyama,celesteela,wailord,eternatus').split(',');
const rapier = opt('--physics', 'tiles') === 'rapier';
const follow = argv.includes('--follow');
const only = argv.includes('--cameras') ? opt('--cameras', '').split(',') : null;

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

console.log(`the wall exercise, ${rapier ? 'rapier + navmesh (the 3D stack)' : 'tile physics (as first played)'}, ${Math.round(END / TICK)} ticks`);
for (const id of species) {
  const sp = SPECIES_BY_ID[id];
  if (!sp) { console.log(`${id}: not a species`); continue; }
  for (const cam of LAB_CAMERAS) {
    if (only && !only.includes(cam.id)) continue;
    const ctx = createRun({ seed: 1, species: id, ruleOverrides: { worldgen: { arena: 'range' }, ...(rapier ? { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' } } : {}) } } as never);
    try {
      const P = ctx.player, W = new RigWorld(worldOf(ctx), new PropIndex(fromArenaMap(ctx.world.map)));
      // 1.5 m east of the terrace's east face (the terrace is 16 m west of the spawn's column, 15 to 33 m north of it)
      const x0 = ctx.world.spawn[0] - 17, z0 = ctx.world.spawn[1] - 23.5;
      P.x = P.px = x0; P.z = P.pz = z0; P.y = P.py = ctx.world.height(x0, z0); P.facing = Math.PI / 2;
      const body = bodyOf(sp, ctx.rules.size), an = anatomyOf(sp, ctx.rules), outline = classOutline(body.visualM);
      const rig = new LabRig();
      applyCamera(rig, cam); rig.large = body.sizeClassIndex === ctx.rules.size.classes.length - 1;
      rig.follow = follow ? LAB_FOLLOW : null;
      rig.snapTo(P.x, P.y, P.z, Math.PI / 2);
      const st = { n: 0, clip: 0, under: 0, pulled: 0, fade: 0, max: 0, q: 0, hop: 0, gap: Infinity, lag: 0 };
      let last: [number, number] | null = null;
      for (let t = 0; t < END - 1e-9; t += TICK) {
        const b = SCRIPT.find((s) => t >= s[0] - 1e-9 && t < s[1] - 1e-9);
        if (b && (b[3] || b[4])) rig.look(b[3] * TICK, b[4] * TICK);
        step(ctx, { ...NO_INPUT, ...(b ? b[2] : {}) } as InputFrame);
        rig.motion = { kx: P.kx, kz: P.kz, vy: P.vy };
        rig.update({ dt: TICK, x: P.x, y: P.y, z: P.z, grounded: P.pgrounded && P.grounded, eye: an.eye.up, height: an.height, outline, lookYaw: 0, lookPitch: 0, probe: W });
        st.n++; st.lag = Math.max(st.lag, rig.lagNow);
        const e = rig.eye;
        if (W.near(e[0], e[1], e[2]) && Math.hypot(e[0] - rig.origin[0], e[2] - rig.origin[2]) > 0.05) st.clip++;
        if (e[1] < ctx.world.height(e[0], e[2]) - 1e-6) st.under++;
        if (rig.pulled) st.pulled++;
        if (gapFade(rig.lensGap) > 0) st.fade++;
        st.gap = Math.min(st.gap, rig.lensGap);
        if (last) { const d = Math.abs(rig.boomUsed - last[0]) + Math.abs(rig.shoulderUsed - last[1]); st.max = Math.max(st.max, d); if (d > 0.25) st.q++; if (d > 1) st.hop++; }
        last = [rig.boomUsed, rig.shoulderUsed];
      }
      const pct = (a: number) => ((100 * a) / st.n).toFixed(1).padStart(5);
      console.log(`${id.padEnd(11)} ${cam.id}  arm ${rig.backWant.toFixed(2).padStart(5)} m  clip ${String(st.clip).padStart(3)}  under ground ${String(st.under).padStart(3)}  largest shift ${st.max.toFixed(2)} m  over 0.25 m ${String(st.q).padStart(3)}  hops ${String(st.hop).padStart(2)}  pulled ${pct(st.pulled)} %  fade ${pct(st.fade)} %  nearest ${st.gap.toFixed(2)} m${follow ? `  largest trail ${st.lag.toFixed(2)} m` : ''}`);
    } finally { disposeRun(ctx); }
  }
}
