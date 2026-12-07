// Task JL (docs/tasks/JL.md; ROADMAP D45): measure how a jump ends against a raised top on the character controller.
// For every size class, a run-up jump at a straight face of each height from each distance, the wish held at it: where
// the feet went, whether the body ended on the top, and by which mechanism (a direct landing, the ledge catch then the
// roll, or the roll alone), and how far the feet stayed below the top at their highest (the "deficit": a body that ends
// on a top its feet never reached was lifted by that much). The drawn sprite's lowest row hangs below the feet by its
// outline's drop times the billboard stretch (render/framing.ts Outline.drop).
//
//   npx tsx scripts/jlmeasure.ts [--rise <m>] [--speed <m/s>] [--tops a,b,…] [--json <file>]
//   npx tsx scripts/jlmeasure.ts --trace <class> <top> <distance> [--rise <m>]   (one jump, tick by tick)
import fs from 'node:fs';
import '../tests/setup/physics';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { deepMerge } from '../src/core/util';
import { BIOMES } from '../src/rules/stages';
import { World } from '../src/sim/world';
import { LOCO, selectIntegrator, stepBallistic, stepSupported, type LocoBody, type LocoTick } from '../src/sim/locomotion';
import { spriteOutline } from './lib/silhouette';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const RISE = Number(arg('--rise', String(defaultRules.locomotion.ledge.rise)));
const SPEED = Number(arg('--speed', '6'));
/** --trace <class> <top> <distance>: one jump, tick by tick (x is the axis; the face is at x = 0) */
const TRACE = process.argv.includes('--trace');
const rules = deepMerge(defaultRules, { physics: { engine: 'rapier' } } as never) as Rules;
const R = rules.player, DT = 1 / 60;

function stepWorld(rise: number): World {
  const W = new World(rules, BIOMES.meadow, 5);
  const n = W.w * W.h, M = W.map;
  const map = { ...M, terrain: new Uint8Array(n), elev: new Float32Array(n), stairs: new Uint8Array(n), wall: new Uint8Array(n), platform: new Float32Array(n), over: undefined, wlevel: undefined };
  Object.assign(W, { map, over: undefined, voids: new Uint8Array(n) });
  for (let k = 0; k < n; k++) if ((k % W.w) - W.half >= 0) map.elev[k] = rise;
  return W;
}

interface Jump { top: boolean; maxFeet: number; catchFeet: number; catchTick: number; topTick: number; firstRollTick: number; steps: number }

function jump(W: World, c: { body: number; height: number }, top: number, d: number, rise: number): Jump {
  const t: LocoTick = { speed: SPEED, stance: 1, footSpeed: 1, grip: 1, canJump: true, lift: false, airPress: 'none', stepUp: R.stepHeight, foot: c.body, tall: undefined, height: c.height, wide: false, ledge: { catch: 'intent', rise, intent: 0.5 } };
  const b: LocoBody = { x: -c.body - d, y: 0, z: 0, vx: SPEED, vy: 0, vz: 0, kx: 0, kz: 0, grounded: true, ctl: { buffer: 0, coyote: 0, airSpent: false } };
  const stats = () => W.physics!.worldFor(W).characterStats ?? { catches: 0, steps: 0 };
  const r: Jump = { top: false, maxFeet: 0, catchFeet: NaN, catchTick: -1, topTick: -1, firstRollTick: -1, steps: 0 };
  let airborne = false;
  for (let s = 0; s < 150; s++) {
    const c0 = stats().catches, s0 = stats().steps;
    const it = { mx: 1, mz: 0, jump: s < 12, jumpPressed: s === 0 }, out = { jumped: false };
    if (selectIntegrator(false, b.grounded) === LOCO.supported) stepSupported(W, b, it, t, R, DT, out);
    else stepBallistic(W, b, it, t, R, DT, out);
    if (!b.grounded) airborne = true;
    if (airborne && r.catchTick < 0 && !b.grounded) r.maxFeet = Math.max(r.maxFeet, b.y);
    if (stats().catches > c0) { r.catchTick = s; r.catchFeet = b.y; }
    if (stats().steps > s0) { r.steps++; if (r.firstRollTick < 0) r.firstRollTick = s; }
    if (TRACE) console.log(s, b.x.toFixed(4), b.y.toFixed(4), b.vy.toFixed(2), b.grounded ? 'G' : 'a', stats().catches > c0 ? 'CATCH' : '', stats().steps > s0 ? 'STEP' : '');
    if (b.grounded && Math.abs(b.y - top) < 1e-3) { r.top = true; r.topTick = s; break; }
    if (b.grounded && b.y < 1e-3 && s > 5) break;
  }
  return r;
}

if (TRACE) {
  const i = process.argv.indexOf('--trace'), c = rules.size.classes.find((k) => k.id === process.argv[i + 1])!, top = Number(process.argv[i + 2]);
  const W = stepWorld(top);
  try { console.log(jump(W, c, top, Number(process.argv[i + 3]), RISE)); } finally { W.physics!.dispose(); }
  process.exit(0);
}
const SPECIES = ['pichu', 'totodile', 'croconaw', 'tauros', 'feraligatr'];
const drops = Object.fromEntries(SPECIES.map((id) => [id, spriteOutline(id)?.outline.drop ?? NaN]));
const TOPS = arg('--tops', '0.8,1.0,1.2,1.4,1.6,1.8,1.9,2.0,2.1,2.2,2.3,2.4,2.5,2.6').split(',').map(Number);
const rows: Record<string, unknown>[] = [];
console.log(`ledge rise ${RISE} m, run-up ${SPEED} m/s, continuous apex v²/2g ${(R.jumpVelocity ** 2 / (2 * R.gravity)).toFixed(3)} m`);
console.log('sprite drop below the feet (m, before the stretch up to 1.6x):', Object.entries(drops).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(', '));
/** the free arc's highest feet: the same held jump on flat ground (no face to slide on) */
function freeApex(c: { body: number; height: number }): number {
  const W = stepWorld(0);
  try { return jump(W, c, 99, 0, RISE).maxFeet; } finally { W.physics!.dispose(); }
}
for (const c of rules.size.classes) {
  const apex = freeApex(c);
  console.log(`\n${c.id} (footprint ${c.body} m, height ${c.height} m, free apex ${apex.toFixed(3)} m; deficit = top - free apex)`);
  console.log('  top   reached/runs  direct  caught  maxDeficit  maxCatchDepth');
  for (const top of TOPS) {
    const W = stepWorld(top);
    let reached = 0, direct = 0, caught = 0, runs = 0, maxDef = 0, maxDepth = 0;
    try {
      for (let d = 0; d <= 3.2 + 1e-9; d += 0.02) {
        const j = jump(W, c, top, d, RISE);
        runs++;
        if (!j.top) continue;
        reached++;
        const deficit = top - apex;
        if (j.catchTick >= 0) { caught++; maxDepth = Math.max(maxDepth, top - j.catchFeet); } else direct++;
        maxDef = Math.max(maxDef, deficit);
        rows.push({ cls: c.id, top, d: +d.toFixed(2), deficit, apex, catchDepth: j.catchTick >= 0 ? top - j.catchFeet : null, maxFeet: j.maxFeet, catchTick: j.catchTick, topTick: j.topTick, steps: j.steps });
      }
    } finally { W.physics!.dispose(); }
    console.log(`  ${top.toFixed(1)}   ${String(reached).padStart(3)}/${runs}      ${String(direct).padStart(3)}     ${String(caught).padStart(3)}     ${maxDef.toFixed(3)}       ${maxDepth.toFixed(3)}`);
  }
}
const out = arg('--json', '');
if (out) fs.writeFileSync(out, JSON.stringify({ rise: RISE, speed: SPEED, drops, rows }, null, 1));
