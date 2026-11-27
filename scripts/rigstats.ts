// The 3D rig's pull-in and fade on the replay tracks (task I2b; WORLDGEN3D CL-Q9, ROADMAP F96, F99): the rig
// (render/rig3d.ts) rides each scenario's partner tick by tick, looking along the crosshair ray's heading (the track's
// own aim), with the world probe of render/rigworld.ts. Prints per track: how often the arm is pulled in, how often the
// body fades (CL-Q9's split: moving and stationary), hops (the arm in use changing by over 1 m in a tick), and the
// probe's cost.
// CL-Q9's line is the adapter maps' 5.5 % (fading while moving on required routes); its report on the 3D range is X1a's
// if G1b has not merged (F100). --species <id> swaps every track's partner (F96: `tynamo`, the lowest eye).
// usage: npx tsx scripts/rigstats.ts [filter] [--species id]
import { SCENARIOS, runScenario } from '../tests/fixtures/scenarios';
import '../tests/setup/physics';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { Rig3D, gapFade } from '../src/render/rig3d';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { classOutline } from '../src/render/framing';
import { bodyOf } from '../src/rules/sizing';
import { worldOf } from '../src/sim/worldquery';
import { fromArenaMap } from '../src/world/adapter';
import type { SimContext } from '../src/sim/types';

const argv = process.argv.slice(2);
const sp = argv.includes('--species') ? argv.splice(argv.indexOf('--species'), 2)[1] : null;
const filter = argv[0];


const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : '-').padStart(5);
const rows: string[] = [];
const tot = { n: 0, mv: 0, st: 0, pulled: 0, fadeMv: 0, fadeSt: 0, hops: 0 };
for (const s0 of SCENARIOS) {
  if (filter && !s0.id.includes(filter)) continue;
  const s = sp ? { ...s0, species: sp, loadout: undefined } : s0;
  const rig = new Rig3D();
  let W: RigWorld | null = null, model: unknown = null, ready = false;
  const st = { n: 0, mv: 0, st: 0, pulled: 0, fadeMv: 0, fadeSt: 0, hops: 0, rays: 0, ms: 0 };
  let last: [number, number] | null = null;
  const observe = (ctx: SimContext) => {
    if (ctx.world.map !== model) { model = ctx.world.map; W = new RigWorld(worldOf(ctx), new PropIndex(fromArenaMap(ctx.world.map))); ready = false; }
    const P = ctx.player, an = anatomyOf(P.species, ctx.rules), a = ctx.input.aim;
    const yaw = a && Math.hypot(a.dx, a.dz) > 1e-6 ? Math.atan2(a.dx, a.dz) : P.facing;
    if (!ready) { rig.snapTo(P.x, P.y, P.z, yaw); ready = true; }
    rig.yaw = yaw;
    const t0 = performance.now(), r0 = W!.rays;
    rig.update({ dt: 1 / 60, x: P.x, y: P.y, z: P.z, grounded: P.pgrounded && P.grounded, eye: an.eye.up, height: an.height, outline: classOutline(bodyOf(P.species, ctx.rules.size).visualM), lookYaw: 0, lookPitch: 0, probe: W });
    st.ms += performance.now() - t0; st.rays += W!.rays - r0;
    const moving = P.moving, fade = gapFade(rig.lensGap) > 0;
    st.n++; if (moving) st.mv++; else st.st++;
    if (rig.pulled) st.pulled++;
    if (fade) { if (moving) st.fadeMv++; else st.fadeSt++; }
    // a hop: the arm in use (back distance plus shoulder) changed by over 1 m in one tick (turns are not counted)
    if (last && Math.abs(rig.boomUsed - last[0]) + Math.abs(rig.shoulderUsed - last[1]) > 1) st.hops++;
    last = [rig.boomUsed, rig.shoulderUsed];
  };
  runScenario(s, observe);
  for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += st[k];
  const an = anatomyOf(SPECIES_BY_ID[s.species], undefined);
  rows.push(`${s.id.padEnd(26)} ${s.species.padEnd(11)} eye ${an.eye.up.toFixed(2)} pulled ${pct(st.pulled, st.n)} %  fade moving ${pct(st.fadeMv, st.mv)} %  stationary ${pct(st.fadeSt, st.st)} %  hops ${String(st.hops).padStart(3)}  rays/frame ${(st.rays / st.n).toFixed(1).padStart(5)}  µs/frame ${((1000 * st.ms) / st.n).toFixed(0).padStart(4)}`);
  console.log(rows[rows.length - 1]);
}
console.log(`all                        pulled ${pct(tot.pulled, tot.n)} %  fade moving ${pct(tot.fadeMv, tot.mv)} %  stationary ${pct(tot.fadeSt, tot.st)} %  hops ${tot.hops}  frames ${tot.n}`);
