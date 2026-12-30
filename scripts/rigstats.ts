// The 3D rig's pull-in and fade on the replay tracks (task I2b; WORLDGEN3D CL-Q9, ROADMAP F96, F99): the rig
// (render/rig3d.ts) rides each scenario's partner tick by tick, looking along the crosshair ray's heading (the track's
// own aim), with the world probe of render/rigworld.ts. Prints per track: how often the arm is pulled in, how often the
// body fades (CL-Q9's split: moving and stationary), hops (the arm in use changing by over 1 m in a tick), and the
// probe's cost; and `clip`, the ticks the composed lens rests within its clearance of a solid while it is away from
// the eye (0 is the gate: tests/rig3d.test.ts holds it on two maps, ROADMAP F130; a lens that came all the way in is
// at the sight origin and is not counted). --gate exits 1 on any clip.
// CL-Q9's line is the adapter maps' 5.5 % (fading while moving on required routes); its report on the 3D range is X1a's
// (F100): `npx tsx scripts/rigstats.ts`, the range's replay tracks on the shipped rules (every scenario since X1b-1). --species <id> swaps every track's partner (F96: `tynamo`, the lowest eye).
// (--approach <habitat>:<seed>, the walk to the Hold's point on a tile habitat map, went at X1b-3 with the tile maps.)
// usage: npx tsx scripts/rigstats.ts [filter] [--species id[,id…]] [--gate] [--camx]
import { SCENARIOS, runScenario } from '../tests/fixtures/scenarios';
import '../tests/setup/physics';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { Rig3D, gapFade } from '../src/render/rig3d';
import { lawFor } from '../src/rules/framing';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { classOutline } from '../src/render/framing';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { CAMX, applyCamxPreset } from '../src/rules/camx';
import { worldOf } from '../src/sim/worldquery';
import type { SimContext } from '../src/sim/types';

const argv = process.argv.slice(2);
const flag = (k: string) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : null);
const sp = flag('--species');
if (argv.includes('--approach')) throw new Error('--approach was removed with the tile habitat maps (X1b-3)');
const gate = argv.includes('--gate');
if (gate) argv.splice(argv.indexOf('--gate'), 1);
// --camx: task TW3's experiment camera (rules/camx.ts) at its starting values, with its probe by gameplay properties
if (argv.includes('--camx')) { argv.splice(argv.indexOf('--camx'), 1); CAMX.on = true; }
// --campreset <index>: a camera preset (rules/camx.ts CAMX_PRESETS), the experiment on
if (argv.includes('--campreset')) { const i = argv.indexOf('--campreset'); applyCamxPreset(Number(argv[i + 1])); argv.splice(i, 2); CAMX.on = true; }
const filter = argv[0];

const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : '-').padStart(5);
const tot = { n: 0, mv: 0, st: 0, pulled: 0, fadeMv: 0, fadeSt: 0, hops: 0, clip: 0 };

type Species = (typeof SPECIES_BY_ID)[string];

/** one ride: feed it each tick's body (the partner out may change on a tag), feet, support, heading and whether it
 *  moved; `row` prints it */
function ride() {
  const rig = new Rig3D();
  let W: RigWorld | null = null, model: unknown = null, ready = false;
  const st = { n: 0, mv: 0, st: 0, pulled: 0, fadeMv: 0, fadeSt: 0, hops: 0, clip: 0, rays: 0, ms: 0 };
  let last: [number, number] | null = null;
  return {
    tick(ctx: SimContext, spc: Species, x: number, y: number, z: number, grounded: boolean, yaw: number, moving: boolean) {
      // the probe reads the world's model, as the page's rig does (render/rigworld.ts rigWorldFor; X1a, F100)
      if (ctx.world !== model) { model = ctx.world; W = new RigWorld(worldOf(ctx), new PropIndex(ctx.world.model, CAMX.on ? 'tactical' : undefined)); ready = false; }
      const an = anatomyOf(spc, ctx.rules);
      if (!ready) { rig.snapTo(x, y, z, yaw); ready = true; }
      rig.yaw = yaw;
      const t0 = performance.now(), r0 = W!.rays;
      rig.update({ dt: 1 / 60, x, y, z, grounded, eye: an.eye.up, height: an.height, outline: classOutline(bodyOf(spc, ctx.rules.size).visualM), law: lawFor(spc.id), lookYaw: 0, lookPitch: 0, probe: W, ...(CAMX.on ? { radius: partnerFootprint(spc, ctx.rules) || an.height / 3, support: ctx.world.supportAt(x, y, z), fall: { vy: grounded ? 0 : ctx.player.vy, gravity: ctx.rules.player.gravity, under: (a: number, b: number, c: number) => ctx.world.supportAt(a, b, c) } } : {}) });
      st.ms += performance.now() - t0; st.rays += W!.rays - r0;
      const fade = gapFade(rig.lensGap) > 0;
      st.n++; if (moving) st.mv++; else st.st++;
      if (rig.pulled) st.pulled++;
      const e = rig.eye;
      if (W!.near(e[0], e[1], e[2]) && Math.hypot(e[0] - rig.origin[0], e[2] - rig.origin[2]) > 0.05) st.clip++;
      if (fade) { if (moving) st.fadeMv++; else st.fadeSt++; }
      // a hop: the arm in use (back distance plus shoulder) changed by over 1 m in one tick (turns are not counted)
      if (last && Math.abs(rig.boomUsed - last[0]) + Math.abs(rig.shoulderUsed - last[1]) > 1) st.hops++;
      last = [rig.boomUsed, rig.shoulderUsed];
    },
    row(id: string, species: string) {
      for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += st[k];
      const an = anatomyOf(SPECIES_BY_ID[species], undefined);
      console.log(`${id.padEnd(26)} ${species.padEnd(11)} eye ${an.eye.up.toFixed(2)} pulled ${pct(st.pulled, st.n)} %  fade moving ${pct(st.fadeMv, st.mv)} %  stationary ${pct(st.fadeSt, st.st)} %  hops ${String(st.hops).padStart(3)}  clip ${String(st.clip).padStart(3)}  rays/frame ${(st.rays / st.n).toFixed(1).padStart(5)}  µs/frame ${((1000 * st.ms) / st.n).toFixed(0).padStart(4)}  frames ${st.n}`);
    },
  };
}

{
  for (const s0 of SCENARIOS) {
    if (filter && !s0.id.includes(filter)) continue;
    const s = sp ? { ...s0, species: sp, loadout: undefined } : s0;
    const R = ride();
    runScenario(s, (ctx) => {
      const P = ctx.player, a = ctx.input.aim;
      R.tick(ctx, P.species, P.x, P.y, P.z, P.pgrounded && P.grounded, a && Math.hypot(a.dx, a.dz) > 1e-6 ? Math.atan2(a.dx, a.dz) : P.facing, P.moving);
    });
    R.row(s.id, s.species);
  }
}
console.log(`all                        pulled ${pct(tot.pulled, tot.n)} %  fade moving ${pct(tot.fadeMv, tot.mv)} %  stationary ${pct(tot.fadeSt, tot.st)} %  hops ${tot.hops}  clip ${tot.clip}  frames ${tot.n}`);
if (gate) { console.log(tot.clip ? `FAILED: the lens rests within its clearance on ${tot.clip} frames` : 'PASS'); process.exit(tot.clip ? 1 : 0); }
