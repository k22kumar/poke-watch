// Task TW1-R item 1 (docs/tasks/TW1-R.md, D55): what lifts a body that walks into an obstacle without jumping. Every
// obstacle of every authored map (a shape object's parts together; a kit box or a closed mesh on its own; open terrain
// meshes are ground, not obstacles) is walked into by each hero of the validation set from eight headings: the body is
// put on the ground beside it, settles, then holds the wish at the obstacle's middle for `--ticks` ticks with no jump.
// Printed per walk: the highest feet above the ground it started on, where it ends (on the ground, perched part way up,
// on the top) and which mechanism lifted it, tick by tick (src/physics/controller.ts, read by wrapping its methods here;
// nothing in src/ changes for the harness):
//   step   the roll (LOCOMOTION rule 3) lifted the body onto a top, measuring from its feet on the support under its axis
//   chain  the roll lifted a body that was already perched above the support under its axis, measuring from the top of
//          what its round bottom rests on (ROADMAP F71: top to top)
//   slide  the controller's own slide lifted it (Rapier: a round bottom on an edge or a contact within the climb angle)
//   rest   the rest rule set the feet onto the support under the axis (at most `rest`)
// A walk is a CLIMB when, on a tick they rise, its feet are more than `--min` above the highest height a walker may reach along its line by
// the rule of D55 (`Reach`: the heights under the axis's path, from the start, and one footprint round it; a stretch steeper than the climb angle is a
// riser, and a riser may rise at most the step before a top or a walkable slope begins). Each obstacle is walked at
// three aims (its middle, and a third of the way to either side across the heading).
//   npx tsx scripts/climb.ts [--maps a,b] [--species a,b] [--ticks 120] [--only <obstacle id>] [--min 0.05] [--all]
//     [--rules <json>] [--json out.json]
//     --trace <map>:<obstacle>:<heading 0-7>:<species>[:<offset -1|0|1>]   one walk, tick by tick
import '../tests/setup/physics';
import '../tests/setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT, type SimContext } from '../src/sim/types';
import { CharacterKit, type CharacterMove } from '../src/physics/controller';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import type { MeshWorld } from '../src/sim/meshworld';
import type { Collider } from '../src/world/model';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const MAPS = arg('--maps', Object.keys(AUTHORED_MAPS).join(',')).split(',');
const HEROES = arg('--species', 'pichu,totodile,croconaw,tauros,feraligatr').split(',');
const TICKS = Number(arg('--ticks', '120'));
const ONLY = arg('--only', '');
const MIN = Number(arg('--min', '0.05'));
const OVER = arg('--rules', '');
const TRACE = arg('--trace', '');
const ALL = process.argv.includes('--all');
const CLASS_OF: Record<string, string> = { pichu: 'Tiny', totodile: 'Small', croconaw: 'Medium', tauros: 'Large', feraligatr: 'Extra Large' };
const H = Math.SQRT1_2;
const EIGHT: [number, number][] = [[1, 0], [H, H], [0, 1], [-H, H], [-1, 0], [-H, -H], [0, -1], [H, -H]];

// ---- the controller, watched ----
const MECH = ['step', 'chain', 'slide', 'rest'] as const;
type Mech = typeof MECH[number];
let watch = false, rollRet = 0, rollPerched = false;
const K = CharacterKit.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
const oRoll = K.roll;
K.roll = function (this: unknown, ...a: unknown[]) {
  const r = oRoll.apply(this, a) as number;
  if (watch) { rollRet = r; const io = a[1] as CharacterMove; rollPerched = (a[3] as number) !== io.y; }
  return r;
};
let ownFoot = 0;
interface TickNote { y0: number; y1: number; mech: Mech | '' }
let notes: TickNote[] = [];
const oMove = K.move;
K.move = function (this: unknown, ...a: unknown[]) {
  const io = a[0] as CharacterMove;
  if (io.r !== ownFoot) return oMove.apply(this, a);
  watch = true; rollRet = 0; rollPerched = false;
  const y0 = io.y, sup = io.supported;
  const r = oMove.apply(this, a);
  watch = false;
  const lift = io.y - y0;
  let mech: Mech | '' = '';
  if (sup && lift > 1e-4) mech = rollRet === 2 ? (rollPerched ? 'chain' : 'step') : lift > 0.0151 ? 'slide' : 'rest';
  notes.push({ y0, y1: io.y, mech });
  return r;
};

// ---- the obstacles ----
interface Obstacle { id: string; x0: number; z0: number; x1: number; z1: number; top: number; cols: Collider[] }
function boundsOf(c: Collider): [number, number, number, number, number] {
  if (c.shape === 'box') {
    const [cx, cy, cz] = c.centre, [hx, hy, hz] = c.half, co = Math.abs(Math.cos(c.yaw)), si = Math.abs(Math.sin(c.yaw));
    const ex = hx * co + hz * si, ez = hx * si + hz * co;
    return [cx - ex, cz - ez, cx + ex, cz + ez, cy + hy];
  }
  const P = c.positions;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, top = -Infinity;
  for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); top = Math.max(top, P[i + 1]); }
  return [x0, z0, x1, z1, top];
}
function obstacles(world: MeshWorld): Obstacle[] {
  const M = world.model, by = new Map<string, Obstacle>();
  M.colliders.forEach((c, i) => {
    if (c.shape === 'trimesh' && !c.closed) return; // ground and terrain surfaces
    const id = c.object ?? `${c.shape}#${i}`;
    const [x0, z0, x1, z1, top] = boundsOf(c);
    const o = by.get(id);
    if (!o) by.set(id, { id, x0, z0, x1, z1, top, cols: [c] });
    else { o.x0 = Math.min(o.x0, x0); o.z0 = Math.min(o.z0, z0); o.x1 = Math.max(o.x1, x1); o.z1 = Math.max(o.z1, z1); o.top = Math.max(o.top, top); o.cols.push(c); }
  });
  // a piece wider than 12 m is the map's frame or a floor slab, not something one walks into
  return [...by.values()].filter((o) => o.x1 - o.x0 < 12 && o.z1 - o.z0 < 12).sort((a, b) => (a.id < b.id ? -1 : 1));
}

interface Walk { map: string; ob: string; sp: string; head: number; off: number; ground: number; top: number; reach: number; rise: number; endRise: number; perched: number; lifts: Record<Mech, number>; climb: boolean; skipped?: string }

/** The rule of D55 walked along a path: the heights under it every 2 cm (a ray from no higher than a walker could
 *  reach next, so a roof overhead is not read as ground and a solid too high reads as the ray's start); a stretch
 *  steeper than the climb angle is a riser, and a riser may rise at most the step before a top or a walkable slope begins.
 *  `reach`: the highest top or slope reached (a riser counts only once it ends in one) before a riser past the step
 *  stopped the walk. */
class Reach {
  prev: number; riser = 0; reach: number; stopped = false; x: number; z: number;
  constructor(private ctx: SimContext, x: number, z: number, y: number) { this.prev = this.reach = y; this.x = x; this.z = z; }
  private get C() { return this.ctx.rules.physics.controller; }
  to(x: number, z: number): this {
    const PW = this.ctx.world.physics!.worldFor(this.ctx.world), C = this.C, ds = 0.02;
    const tanClimb = Math.tan((C.maxSlopeDeg * Math.PI) / 180), stepH = this.ctx.rules.player.stepHeight + C.step.tolerance;
    const dx = x - this.x, dz = z - this.z, len = Math.hypot(dx, dz), n = Math.ceil(len / ds);
    for (let i = 1; i <= n && !this.stopped; i++) {
      const px = this.x + (dx * i) / n, pz = this.z + (dz * i) / n, from = this.prev + (stepH - this.riser) + 0.05;
      const h = PW.supportBelow(px, from, pz, 80);
      if (!(h > -Infinity)) continue;
      const dh = h - this.prev;
      if (dh > (len / n) * tanClimb + 1e-6) { this.riser += dh; if (this.riser > stepH) { this.stopped = true; break; } this.prev = h; continue; }
      // a top or a walkable slope: a riser that ends here is a step onto it
      this.riser = 0; this.prev = h; this.reach = Math.max(this.reach, h);
    }
    this.x = x; this.z = z;
    return this;
  }
  copy(): Reach { const r = new Reach(this.ctx, this.x, this.z, this.prev); r.riser = this.riser; r.reach = this.reach; r.stopped = this.stopped; return r; }
}

function walk(ctx: SimContext, map: string, ob: Obstacle, sp: string, head: number, off: number, trace = false): Walk {
  const P = ctx.player, PW = ctx.world.physics!.worldFor(ctx.world);
  const foot = partnerFootprint(SPECIES_BY_ID[sp], ctx.rules); ownFoot = foot;
  const [hx, hz] = EIGHT[head], ext = Math.abs(hx) * (ob.x1 - ob.x0) / 2 + Math.abs(hz) * (ob.z1 - ob.z0) / 2;
  const side = Math.abs(hz) * (ob.x1 - ob.x0) / 2 + Math.abs(hx) * (ob.z1 - ob.z0) / 2;
  // the aim: the middle, or a third of the way to either side across the heading
  const mx = (ob.x0 + ob.x1) / 2 - hz * off * side * 0.66, mz = (ob.z0 + ob.z1) / 2 + hx * off * side * 0.66;
  const back = ext + foot + 1.0, sx = mx - hx * back, sz = mz - hz * back;
  const out: Walk = { map, ob: ob.id, sp, head, off, ground: NaN, top: ob.top, reach: NaN, rise: 0, endRise: 0, perched: 0, lifts: { step: 0, chain: 0, slide: 0, rest: 0 }, climb: false };
  const g = PW.supportBelow(sx, ob.top + 3, sz, 80);
  if (!(g > -Infinity)) { out.skipped = 'no ground'; return out; }
  // a start in a liquid is a swim, not a walk (the range's pool: its exposure carries the body out)
  if (PW.liquidAt(sx, g + 0.1, sz) !== 0) { out.skipped = 'in a liquid'; return out; }
  P.x = P.px = sx; P.z = P.pz = sz; P.y = P.py = g + 0.05; P.vx = P.vy = P.vz = 0; P.kx = P.kz = 0; P.grounded = false;
  notes = [];
  for (let k = 0; k < 30; k++) step(ctx, NO_INPUT);
  if (!P.grounded || Math.abs(P.y - g) > 0.05) { out.skipped = `did not settle on the start ground (${P.y.toFixed(2)} vs ${g.toFixed(2)})`; return out; }
  out.ground = P.y;
  const R = new Reach(ctx, P.x, P.z, P.y);
  out.reach = P.y;
  for (let k = 0; k < TICKS; k++) {
    const py = P.y;
    notes = [];
    step(ctx, { ...NO_INPUT, mx: hx, mz: hz });
    for (const n of notes) if (n.mech) out.lifts[n.mech] += n.y1 - n.y0;
    out.rise = Math.max(out.rise, P.y - out.ground);
    // a climb: the feet above what a walker may reach along its path (Reach), and from there one footprint and 0.25 m
    // round it (its round bottom meets a rise before its axis does), by more than --min, on a tick the feet rise (a body
    // held up on a flank as it comes down off a top it stepped onto is not climbing)
    R.to(P.x, P.z);
    let ahead = R.reach;
    for (const [ax, az] of EIGHT) ahead = Math.max(ahead, R.copy().to(P.x + ax * (foot + 0.25), P.z + az * (foot + 0.25)).reach);
    out.reach = Math.max(out.reach, ahead);
    const rising = P.y > py + 1e-4;
    if (rising && P.y > ahead + MIN) out.climb = true;
    if (trace) console.log(String(k).padStart(3), `${P.x.toFixed(3)} ${P.y.toFixed(3)} ${P.z.toFixed(3)}`, P.grounded ? 'G' : 'a', `under ${PW.supportBelow(P.x, P.y + 0.25, P.z, 3).toFixed(3)}`, `reach ${ahead.toFixed(3)}${rising && P.y > ahead + MIN ? ' CLIMB' : ''}`, notes.map((n) => n.mech ? `${n.mech} +${(n.y1 - n.y0).toFixed(3)}` : '').filter(Boolean).join(' '));
  }
  out.endRise = P.y - out.ground;
  out.perched = P.y - PW.supportBelow(P.x, P.y + 0.25, P.z, 3);
  return out;
}

function runMap(map: string, only = '', heads = [0, 1, 2, 3, 4, 5, 6, 7], species = HEROES, trace = false, offs = [-1, 0, 1]): Walk[] {
  const res: Walk[] = [];
  for (const sp of species) {
    const ctx = createRun({ mode: RANGE, seed: 1, species: sp, ruleOverrides: { world: { map, shapes: true }, ...(OVER ? JSON.parse(OVER) : {}) } as never });
    try {
      const obs = obstacles(ctx.world as unknown as MeshWorld).filter((o) => !only || o.id === only);
      for (const ob of obs) for (const h of heads) for (const o of offs) res.push(walk(ctx, map, ob, sp, h, o, trace));
    } finally { disposeRun(ctx); }
  }
  return res;
}

if (TRACE) {
  const [map, ob, head, sp, o] = TRACE.split(':');
  const [w] = runMap(map, ob, [+head], [sp], true, [+(o ?? 0)]);
  console.log(JSON.stringify(w));
  process.exit(0);
}

const all: Walk[] = [];
for (const map of MAPS) all.push(...runMap(map, ONLY));
const f = (v: number) => v.toFixed(2);
const done = all.filter((w) => !w.skipped);
console.log(`TW1-R climb: ${done.length} walks (${all.length - done.length} skipped), ${TICKS} ticks each, wish at the obstacle, no jump${OVER ? `; rules ${OVER}` : ''}`);
console.log('a CLIMB: on a tick the feet rise, they are more than ' + MIN + ' m above the highest height a walker may reach along its path and one footprint round it (a riser steeper than the climb angle rises at most the step)\n');
for (const map of MAPS) {
  const ws = done.filter((w) => w.map === map);
  const obs = [...new Set(ws.map((w) => w.ob))];
  console.log(`== ${map}: ${obs.length} obstacles, ${ws.length} walks, ${ws.filter((w) => w.climb).length} climbs`);
  console.log('  obstacle              top-ground  ' + HEROES.map((sp) => (CLASS_OF[sp] ?? sp).padStart(13)).join('') + '   (highest rise, m; * a climb)');
  for (const id of obs) {
    const row = ws.filter((w) => w.ob === id);
    const climbs = row.filter((w) => w.climb).length;
    if (!ALL && !climbs && Math.max(...row.map((w) => w.rise)) <= MIN) continue;
    const cells = HEROES.map((sp) => { const r = row.filter((w) => w.sp === sp); if (!r.length) return '-'.padStart(13); const m = Math.max(...r.map((w) => w.rise)); return `${f(m)}${r.some((w) => w.climb) ? '*' : ' '}`.padStart(13); }).join('');
    const gr = Math.min(...row.map((w) => w.ground));
    console.log(`  ${id.padEnd(20)}  ${f(row[0].top - gr).padStart(10)}  ${cells}`);
  }
  const by: Record<Mech, number> = { step: 0, chain: 0, slide: 0, rest: 0 };
  for (const w of ws.filter((w) => w.climb)) for (const m of MECH) by[m] += w.lifts[m];
  console.log('  lift in the climbs, by mechanism (m, summed): ' + MECH.map((m) => `${m} ${f(by[m])}`).join(', '));
}
const climbs = done.filter((w) => w.climb).sort((a, b) => b.rise - a.rise);
console.log(`\nclimbs: ${climbs.length}`);
for (const w of climbs.slice(0, 25)) console.log(`  ${w.map}:${w.ob}:${w.head}:${w.sp}:${w.off}  reach ${f(w.reach - w.ground)} rise ${f(w.rise)} end ${f(w.endRise)} perched ${f(w.perched)}  ${MECH.map((m) => `${m} ${f(w.lifts[m])}`).join(' ')}`);
const J = arg('--json', '');
if (J) (await import('node:fs')).writeFileSync(J, JSON.stringify(all, null, 1));
