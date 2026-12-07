// Task JL (docs/tasks/JL.md; the owner, 2026-12-07: "Verify that the tolerance behaves consistently across Pokémon of
// different sizes, jump heights, movement speeds, and approach angles. Ensure that successful ledge catches do not cause
// noticeable snapping, clipping, or unnatural vertical displacement"). On the character controller, a straight face of
// each height relative to the jump's own arc, for every size class × run speed × jump height (the jump speed at 8,
// 10.5 (the default) and 13 m/s: arcs of about 1.0, 1.75 and 2.7 m; holding Jump longer does not change it) × approach angle (from straight at the face to 55°, inside the catch's 60°) × run-up:
//   past     jumps that ended on a top more than the ledge rise above their own arc (must be 0)
//   reach    how many tops just under the arc (−0.05 m) and well under it (−0.3 m) were reached from some run-up
//   catches  how many jumps the catch carried, the most a catch lifted the feet in all (catch tick to standing on the
//            top) and in one tick, and that lift as a speed against the body's own run speed
//   clip     ticks where the capsule overlapped the world by more than 1 cm (must be 0)
//
//   npx tsx scripts/jlsweep.ts [--rise <m>] [--json <file>] [--detail]
import fs from 'node:fs';
import '../tests/setup/physics';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { deepMerge } from '../src/core/util';
import { BIOMES } from '../src/rules/stages';
import { World } from '../src/sim/world';
import { LOCO, selectIntegrator, stepBallistic, stepSupported, type LocoBody, type LocoTick } from '../src/sim/locomotion';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const rules = deepMerge(defaultRules, { physics: { engine: 'rapier' } } as never) as Rules;
const RISE = Number(arg('--rise', String(rules.locomotion.ledge.rise)));
const DT = 1 / 60, C = rules.physics.controller;
/** the player rules with this jump speed (the balance rules' `jump speed`): the jump's height is v² / 2g */
const JR = (jv: number) => ({ ...rules.player, jumpVelocity: jv });
const DETAIL = process.argv.includes('--detail');
/** --case <class> <speed> <jump speed> <angle°> <run-up> <top over the arc>: one jump, tick by tick */
const TRACE = process.argv.includes('--case');

function stepWorld(rise: number): World {
  const W = new World(rules, BIOMES.meadow, 5);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: undefined, wlevel: undefined };
  Object.assign(W, { map, over: undefined, voids: new Uint8Array(n) });
  for (let k = 0; k < n; k++) if ((k % W.w) - W.half >= 0) map.elev[k] = rise;
  return W;
}

interface Out { top: boolean; high: number; caught: boolean; lift: number; tickLift: number; clip: number; clipAt?: string }
/** a run-up jump at the face x = 0 from `d` m short of it (the axis), heading `ang` rad off straight at it, at `speed`,
 *  Jump held `hold` ticks */
function jump(W: World, c: { body: number; height: number }, top: number, d: number, ang: number, speed: number, jv: number): Out {
  const R = JR(jv), hold = 12;
  const t: LocoTick = { speed, stance: 1, footSpeed: 1, grip: 1, canJump: true, lift: false, airPress: 'none', stepUp: R.stepHeight, foot: c.body, tall: undefined, height: c.height, wide: false, ledge: { ...rules.locomotion.ledge, rise: RISE } };
  const hx = Math.cos(ang), hz = Math.sin(ang);
  const b: LocoBody = { x: -c.body - d, y: 0, z: -hz * (d + 2), vx: speed * hx, vy: 0, vz: speed * hz, kx: 0, kz: 0, grounded: true, ctl: { buffer: 0, coyote: 0, airSpent: false } };
  const P = W.physics!.worldFor(W), stats = () => P.characterStats ?? { catches: 0 };
  const o: Out = { top: false, high: 0, caught: false, lift: 0, tickLift: 0, clip: 0 };
  let catchY = NaN;
  for (let s = 0; s < 150; s++) {
    const c0 = stats().catches, y0 = b.y;
    const it = { mx: hx, mz: hz, jump: s < hold, jumpPressed: s === 0 }, out = { jumped: false };
    if (selectIntegrator(false, b.grounded) === LOCO.supported) stepSupported(W, b, it, t, R, DT, out);
    else stepBallistic(W, b, it, t, R, DT, out);
    if (TRACE) console.log(s, b.x.toFixed(4), b.y.toFixed(4), b.z.toFixed(4), 'v', b.vx.toFixed(2), b.vy.toFixed(2), b.vz.toFixed(2), b.grounded ? 'G' : 'a', P.characterClear(b.x, b.y, b.z, c.body, c.height, 0.01, C) ? '' : 'CLIP', stats().catches > c0 ? 'CATCH' : '');
    if (!P.characterClear(b.x, b.y, b.z, c.body, c.height, 0.01, C)) { o.clip++; if (DETAIL && o.clip === 1) o.clipAt = `tick ${s} x ${b.x.toFixed(3)} y ${b.y.toFixed(3)} ${b.grounded ? 'G' : 'air'}${catchY === catchY ? ' after catch' : ''}`; }
    if (!b.grounded && catchY !== catchY) o.high = Math.max(o.high, b.y);
    if (stats().catches > c0) { o.caught = true; catchY = b.y; }
    else if (catchY === catchY) o.tickLift = Math.max(o.tickLift, b.y - y0);
    if (b.grounded && Math.abs(b.y - top) < 1e-3) { o.top = true; if (catchY === catchY) o.lift = top - catchY; break; }
    if (b.grounded && b.y < 1e-3 && s > 5) break;
  }
  return o;
}

if (TRACE) {
  const i = process.argv.indexOf('--case'), [cid, sp, jv, an, dd, ov] = process.argv.slice(i + 1, i + 7);
  const c = rules.size.classes.find((k) => k.id === cid)!;
  const flat = stepWorld(0);
  let arc: number;
  try { arc = jump(flat, c, Infinity, 0, 0, +sp, +jv).high; } finally { flat.physics!.dispose(); }
  console.log('arc', arc);
  const W = stepWorld(arc + +ov);
  try { console.log(jump(W, c, arc + +ov, +dd, (+an * Math.PI) / 180, +sp, +jv)); } finally { W.physics!.dispose(); }
  process.exit(0);
}
const SPEEDS = [2, 4, 6, 9], HOLDS: [string, number][] = [['low', 8], ['norm', defaultRules.player.jumpVelocity], ['high', 13]], ANGLES = [0, 30, 45, 55];
const RUNUPS: number[] = [];
for (let d = 0; d <= 2.6 + 1e-9; d += 0.1) RUNUPS.push(d);
const rows: Record<string, unknown>[] = [];
let past = 0, clips = 0, jumps = 0;
console.log(`ledge rise ${RISE} m; every class × speed ${SPEEDS.join('/')} m/s × jump speed ${HOLDS.map((h) => `${h[0]} ${h[1]}`).join('/')} m/s × approach ${ANGLES.join('/')}° × ${RUNUPS.length} run-ups`);
console.log('class   speed jump  arc    past  reach(-.05/-.3)  catches  maxLift  maxTickLift (m/s)  clipTicks');
for (const c of rules.size.classes) for (const speed of SPEEDS) for (const [hn, hold] of HOLDS) {
  const flat = stepWorld(0);
  let arc: number;
  try { arc = jump(flat, c, Infinity, 0, 0, speed, hold).high; } finally { flat.physics!.dispose(); }
  let p = 0, catches = 0, maxLift = 0, maxTick = 0, clip = 0;
  const reach: number[] = [];
  for (const over of [RISE + 0.03, 0.05, -0.05, -0.3]) {
    const W = stepWorld(arc + over);
    let any = 0;
    try {
      for (const a of ANGLES) for (const d of RUNUPS) {
        const j = jump(W, c, arc + over, d, (a * Math.PI) / 180, speed, hold);
        jumps++;
        clip += j.clip;
        if (j.top && over > RISE + 1e-9) { p++; if (DETAIL) console.log(`  PAST ${c.id} ${speed} m/s jump ${hn} angle ${a} run-up ${d.toFixed(1)}: top ${over.toFixed(2)} above arc, high ${j.high.toFixed(3)} caught ${j.caught}`); }
        if (DETAIL && j.clip) console.log(`  CLIP ${c.id} ${speed} m/s jump ${hn} angle ${a} run-up ${d.toFixed(1)} over ${over.toFixed(2)}: ${j.clip} ticks, first ${j.clipAt}`);
        if (j.top) any++;
        if (j.top && j.caught) { catches++; maxLift = Math.max(maxLift, j.lift); maxTick = Math.max(maxTick, j.tickLift); }
      }
    } finally { W.physics!.dispose(); }
    if (over < 0) reach.push(any);
  }
  past += p; clips += clip;
  rows.push({ cls: c.id, speed, jump: hn, arc, past: p, reach, catches, maxLift, maxTick, clip });
  console.log(`${c.id.padEnd(7)} ${String(speed).padStart(4)}  ${hn.padEnd(4)} ${arc.toFixed(2)}  ${String(p).padStart(4)}  ${String(reach[0]).padStart(5)}/${String(reach[1]).padEnd(5)}      ${String(catches).padStart(5)}    ${maxLift.toFixed(3)}    ${maxTick.toFixed(3)} (${(maxTick * 60).toFixed(1)})       ${clip}`);
}
console.log(`\n${jumps} jumps: ${past} ended on a top past the rise above their arc; ${clips} ticks clipped over 1 cm`);
const out = arg('--json', '');
if (out) fs.writeFileSync(out, JSON.stringify({ rise: RISE, rows }, null, 1));
