// Task TW1 (docs/tasks/TW1.md, D53): the body jolts the camera shows. The validation set's heroes (docs/SHAPES.md
// section 11) walk the shape test ground's edges, tops and passages; every tick where the body's position changes by
// more than its own motion explains is logged with its cause. Diagnostics, never gates: feel thresholds are the owner's.
//
// A tick's own motion is its integrator's: the planar velocity and the vertical speed times dt, before the resolver
// (knockback is not the body's own motion; it is a cause). A jolt is any of:
//   shift  the feet moved farther in the plane than the own motion, or backward against it (a slide along a wall moves
//          less, never farther: it is no jolt);
//   snap   the feet rose more than the own motion lifts them;
//   drop   the feet fell more than the own motion lowers them.
// Its cause, from what the character controller did on the tick (src/physics/controller.ts, read by wrapping its
// methods here; nothing in src/ changes for the harness): the roll-off (LOCOMOTION rule 5: `clearEdge`), the ledge catch
// (`rides`), a step-up (`roll`), a walk-down (the support rule's set-down), a landing (airborne to grounded), the
// collision push (sim/contacts.ts's clipped move, the shoves of sim/bodies.ts), knockback (none of these, the knock
// speed over its context's 2 m/s), the put-out of a moved object and its carry of what stands on it (SH4;
// sim/objects.ts), else `other`.
//
//   npx tsx scripts/jolts.ts [--species a,b] [--site id] [--hits 0|1|both] [--min 0.02] [--json out.json] [--list]
//     --trace <site>:<heading 0-7>:<species>[:hits]   one walk, tick by tick
import '../tests/setup/physics';
import '../tests/setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT, type InputFrame, type SimContext } from '../src/sim/types';
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';
import { CharacterKit, type CharacterMove } from '../src/physics/controller';
import { damagePlayer } from '../src/sim/combat';
import { objectChange } from '../src/sim/objects';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { defaultRules } from '../src/rules/defaults';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const HEROES = arg('--species', 'pichu,totodile,croconaw,tauros,feraligatr').split(',');
const MIN = Number(arg('--min', '0.02'));
const HITS = arg('--hits', 'both');
const ONLY = arg('--site', '');
const TRACE = arg('--trace', '');
const OVER = arg('--rules', ''); // a JSON rule override, for before/after comparisons of a rule number
const DT = 1 / defaultRules.sim.hz;

/** where a walk starts: on a top (`top`: placed above it and settled) or on the ground (`ground`: a passage walked
 *  through); `heads`: the headings walked (unit vectors in the plan), `ticks` each walk's length */
interface Site { id: string; what: string; x: number; z: number; kind: 'top' | 'ground'; heads?: [number, number][]; ticks?: number; jump?: boolean; change?: { id: string; at?: [number, number]; yaw?: number; state?: string; after: number } }
const H = Math.SQRT1_2;
const EIGHT: [number, number][] = [[1, 0], [H, H], [0, 1], [-H, H], [-1, 0], [-H, -H], [0, -1], [H, -H]];
const SITES: Site[] = [
  // the change yard (SH4): the log (the root segment), the boulder, the slab, the box
  { id: 'log', what: 'the yard root ("the log"), a chain 0.9 m high', x: 5.5, z: 16.5, kind: 'top' },
  { id: 'log-ends', what: 'the yard root near its ends', x: 4.0, z: 16.5, kind: 'top' },
  { id: 'log-jump', what: 'jumps onto the yard root from 1.6 m, then on', x: 5.5, z: 16.5, kind: 'ground', jump: true, ticks: 110 },
  { id: 'yard-boulder', what: 'the yard boulder, 1.4 m', x: 3.5, z: 13.5, kind: 'top' },
  { id: 'yard-slab', what: 'the yard slab, 0.45 m', x: 7, z: 13, kind: 'top' },
  { id: 'yard-box', what: 'the yard box, 1.2 m', x: 2.5, z: 17.5, kind: 'top' },
  { id: 'slab-moves', what: 'standing on the yard slab while it moves 2 m east', x: 7, z: 13, kind: 'top', heads: [[0, 0]], ticks: 60, change: { id: 'yard-slab', at: [9, 13], after: 10 } },
  { id: 'box-turns', what: 'standing beside the yard box while it turns', x: 2.5, z: 16.65, kind: 'ground', heads: [[0, 0]], ticks: 60, change: { id: 'yard-box', yaw: 0.6, after: 10 } },
  // SH2's west half
  { id: 'boulder', what: 'the boulder top, 2.2 m', x: -8, z: -12, kind: 'top' },
  { id: 'boulder-step', what: 'the boulder\'s step, 0.45 m', x: -5.6, z: -12, kind: 'top' },
  { id: 'cover-boulder', what: 'the turned boulder, 1.45 m', x: -14, z: -6, kind: 'top' },
  { id: 'ledge-80', what: 'the 0.80 m ledge', x: -4, z: -3, kind: 'top' },
  { id: 'ledge-45', what: 'the 0.45 m ledge', x: -4, z: 8, kind: 'top' },
  { id: 'terrace-1', what: 'the first terrace, 1.2 m', x: -10, z: 10, kind: 'top' },
  { id: 'terrace-2', what: 'the second terrace, 2.4 m', x: -15.5, z: 10, kind: 'top' },
  { id: 'drop-edge', what: 'the top terrace\'s 3.6 m drop', x: -17, z: 18, kind: 'top' },
  // SH3's east half: the root bridge, the arch crest, the terraces, the tunnel
  { id: 'bridge', what: 'the root bridge, 2.0 m over the lower path', x: 16.5, z: 8, kind: 'top' },
  { id: 'arch-crest', what: 'the root arch\'s crest, 4.30 m', x: 12, z: -10, kind: 'top' },
  { id: 'west-terrace', what: 'the west terrace, 2.0 m', x: 13.5, z: 10, kind: 'top' },
  { id: 'east-terrace', what: 'the east terrace, 2.0 m', x: 21, z: 5, kind: 'top' },
  { id: 'tunnel', what: 'through the tunnel (1.4 m wide, 1.45 m clear)', x: 3, z: -16, kind: 'ground', heads: [[1, 0]], ticks: 150 },
  { id: 'arch-under', what: 'under the root arch, between its legs', x: 13, z: -6, kind: 'ground', heads: [[0, -1]], ticks: 120 },
];

const CAUSES = ['rolloff', 'catch', 'stepup', 'walkdown', 'landing', 'push', 'knockback', 'putout', 'carry', 'other'] as const;
type Cause = typeof CAUSES[number];
const CLASS_OF: Record<string, string> = { pichu: 'Tiny', totodile: 'Small', croconaw: 'Medium', tauros: 'Large', feraligatr: 'Extra Large' };

// ---- the controller, watched: which of its branches decided the player's move this tick ----
let ctxNow: SimContext | null = null, foot = 0;
interface Call { caller: 'own' | 'push' | 'shove'; tags: Set<string>; shift: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; dx: number; dy: number; dz: number; kx: number; kz: number; supported: boolean; onGround: boolean }
let calls: Call[] = [];
let curTags: Set<string> | null = null, curShift = 0;
const K = CharacterKit.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
const wrap = (name: string, after: (self: { p: { x: number; z: number } }, args: unknown[], ret: unknown) => void) => {
  const o = K[name];
  K[name] = function (this: { p: { x: number; z: number } }, ...a: unknown[]) { const r = o.apply(this, a); if (curTags) after(this, a, r); return r; };
};
wrap('clearEdge', (self, a, r) => { if (r) { curTags!.add('rolloff'); curShift = Math.max(curShift, Math.hypot(self.p.x - (a[2] as number), self.p.z - (a[4] as number))); } });
wrap('rides', (_s, _a, r) => { if (r) curTags!.add('catch'); });
wrap('roll', (_s, _a, r) => { if (r === 2) curTags!.add('stepup'); });
wrap('setDown', (_s, _a, r) => { if ((r as number) > 0.01) curTags!.add('walkdown'); });
const oMove = K.move;
K.move = function (this: unknown, ...a: unknown[]) {
  const io = a[0] as CharacterMove, P = ctxNow?.player;
  if (!P || io.r !== foot || io.x !== P.x || io.z !== P.z) return oMove.apply(this, a);
  const st = new Error().stack ?? '';
  const caller: Call['caller'] = st.includes('playerContacts') ? 'push' : st.includes('flushShoves') ? 'shove' : 'own';
  const c: Call = { caller, tags: new Set(), shift: 0, x0: io.x, y0: io.y, z0: io.z, x1: 0, y1: 0, z1: 0, dx: io.dx, dy: io.dy, dz: io.dz, kx: P.kx * DT, kz: P.kz * DT, supported: io.supported, onGround: false };
  curTags = c.tags; curShift = 0;
  const r = oMove.apply(this, a);
  curTags = null; c.shift = curShift;
  c.x1 = io.x; c.y1 = io.y; c.z1 = io.z; c.onGround = io.onGround;
  calls.push(c);
  return r;
};

// ---- one tick, judged ----
interface Jolt { site: string; sp: string; head: number; hits: boolean; tick: number; cause: Cause; kind: 'shift' | 'snap' | 'drop'; size: number; shift: number }
interface Tick { tick: number; x: number; y: number; z: number; g: boolean; own: [number, number, number]; d: [number, number, number]; knock: number; tags: string; jolt?: Jolt }

function judge(ctx: SimContext, b: { x: number; y: number; z: number; g: boolean; pushed: number; carried: number }, tick: number, site: string, sp: string, head: number, hits: boolean): Tick {
  const P = ctx.player;
  const own = calls.find((c) => c.caller === 'own');
  const ox = own ? own.dx - own.kx : 0, oy = own ? own.dy : 0, oz = own ? own.dz - own.kz : 0;
  const knock = own ? Math.hypot(own.kx, own.kz) : 0;
  const dx = P.x - b.x, dy = P.y - b.y, dz = P.z - b.z;
  const oh = Math.hypot(ox, oz), dh = Math.hypot(dx, dz);
  const shift = oh > 1e-9 ? Math.max(dh - oh, -(dx * ox + dz * oz) / oh) : dh;
  const snap = dy - Math.max(oy, 0), drop = Math.min(oy, 0) - dy;
  const tags = new Set<string>();
  for (const c of calls) for (const t of c.tags) tags.add(t);
  const pushed = calls.some((c) => c.caller !== 'own' && Math.hypot(c.x1 - (own?.x1 ?? c.x0), c.z1 - (own?.z1 ?? c.z0)) > 1e-6);
  const objPushed = (ctx.objects?.stats.pushed ?? 0) > b.pushed, carried = (ctx.objects?.stats.carried ?? 0) > b.carried;
  const t: Tick = { tick, x: P.x, y: P.y, z: P.z, g: P.grounded, own: [ox, oy, oz], d: [dx, dy, dz], knock, tags: [...tags, pushed ? 'push' : '', objPushed ? 'putout' : ''].filter(Boolean).join(',') };
  const kinds: [Jolt['kind'], number][] = [['shift', shift], ['snap', snap], ['drop', drop]];
  const [kind, size] = kinds.reduce((m, k) => (k[1] > m[1] ? k : m));
  if (size > MIN) {
    let cause: Cause = 'other';
    if (objPushed) cause = 'putout';
    else if (carried) cause = 'carry';
    else if (tags.has('rolloff')) cause = 'rolloff';
    else if (tags.has('catch')) cause = 'catch';
    else if (pushed) cause = 'push';
    else if (tags.has('stepup')) cause = 'stepup';
    else if (tags.has('walkdown')) cause = 'walkdown';
    else if (!b.g && P.grounded) cause = 'landing';
    else if (knock / DT > ctx.rules.collision.knockMin) cause = 'knockback';
    t.jolt = { site, sp, head, hits, tick, cause, kind, size, shift: own ? calls.reduce((m, c) => Math.max(m, c.shift), 0) : 0 };
  }
  return t;
}

/** the height of the top under (x, z) */
function topAt(ctx: SimContext, x: number, z: number): number {
  return ctx.world.physics!.worldFor(ctx.world).supportBelow(x, 20, z, 40);
}

/** one walk: placed, settled, then the wish held along (hx, hz) for `ticks` ticks, hit every 15 ticks with `hits` */
function walk(sp: string, s: Site, head: number, hits: boolean, trace = false): { jolts: Jolt[]; ticks: number; knockOff: number; knockOffMax: number } {
  const ctx = createRun({ mode: RANGE, seed: 1, species: sp, targets: SHAPEGROUND_TARGETS, ruleOverrides: { world: { map: 'shapeground', shapes: true }, ...(OVER ? JSON.parse(OVER) : {}) } as never });
  const out: Jolt[] = [];
  let knockOff = 0, knockOffMax = 0, n = 0;
  try {
    ctxNow = ctx; foot = partnerFootprint(SPECIES_BY_ID[sp], ctx.rules);
    const P = ctx.player, [hx, hz] = (s.heads ?? EIGHT)[head];
    const body = bodyOf(SPECIES_BY_ID[sp]).body;
    // the start: on a top, over the site; a jump site starts 1.6 m + the footprint back along the heading
    const back = s.jump ? 1.6 + body : 0;
    const sx = s.x - hx * back, sz = s.z - hz * back;
    const y0 = s.kind === 'top' ? topAt(ctx, sx, sz) + 0.3 : topAt(ctx, sx, sz) + 0.05;
    P.x = P.px = sx; P.z = P.pz = sz; P.y = P.py = y0; P.vx = P.vy = P.vz = 0; P.kx = P.kz = 0; P.grounded = false;
    for (let k = 0; k < 40; k++) { calls = []; step(ctx, NO_INPUT); }
    if (!P.grounded) return { jolts: [], ticks: 0, knockOff, knockOffMax };
    const ticks = s.ticks ?? 90;
    for (let k = 0; k < ticks; k++) {
      const before = { x: P.x, y: P.y, z: P.z, g: P.grounded, pushed: ctx.objects?.stats.pushed ?? 0, carried: ctx.objects?.stats.carried ?? 0 };
      if (s.change && k === s.change.after) objectChange(ctx, s.change.id, { ...(s.change.at ? { at: s.change.at } : {}), ...(s.change.yaw !== undefined ? { yaw: s.change.yaw } : {}), ...(s.change.state !== undefined ? { state: s.change.state } : {}) });
      let knocked = false;
      if (hits && k % 15 === 5) {
        // an enemy's hit from 2 m away, its direction turning with the walk (deterministic): the knockback of
        // rules.player.knockback at the hit's full multiplier
        const a = (k / 15) * 2.399 + head;
        P.iframes = 0; P.hp = P.maxHp;
        knocked = damagePlayer(ctx, 1, P.x + 2 * Math.cos(a), P.z + 2 * Math.sin(a)) === 'hit';
      }
      const inp: InputFrame = { ...NO_INPUT, mx: hx, mz: hz, ...(s.jump && k === 0 ? { jump: true, jumpPressed: true } : s.jump && k < 12 ? { jump: true } : {}) };
      calls = [];
      step(ctx, inp);
      const t = judge(ctx, before, k, s.id, sp, head, hits);
      if (before.g && !P.grounded && P.vy <= 0 && (knocked || t.knock > 1e-3)) { knockOff++; knockOffMax = Math.max(knockOffMax, t.knock); }
      if (trace) console.log(String(k).padStart(3), `${t.x.toFixed(3)} ${t.y.toFixed(3)} ${t.z.toFixed(3)}`, t.g ? 'G' : 'a',
        `own ${t.own.map((v) => v.toFixed(3)).join(' ')}`, `d ${t.d.map((v) => v.toFixed(3)).join(' ')}`, t.knock > 0 ? `knock ${t.knock.toFixed(3)}` : '', t.tags, t.jolt ? `JOLT ${t.jolt.kind} ${t.jolt.size.toFixed(3)} ${t.jolt.cause}` : '');
      if (t.jolt) out.push(t.jolt);
      n++;
    }
  } finally { ctxNow = null; disposeRun(ctx); }
  return { jolts: out, ticks: n, knockOff, knockOffMax };
}

if (process.argv.includes('--list')) { for (const s of SITES) console.log(s.id.padEnd(14), s.what); process.exit(0); }
if (TRACE) {
  const [site, head, sp, h] = TRACE.split(':');
  walk(sp, SITES.find((s) => s.id === site)!, +head, h === 'hits', true);
  process.exit(0);
}

const all: Jolt[] = [];
let ticks = 0;
const knockOff: Record<string, [number, number]> = {};
for (const hits of HITS === 'both' ? [false, true] : [HITS === '1']) {
  for (const s of SITES.filter((x) => !ONLY || x.id === ONLY)) {
    for (const sp of HEROES) {
      for (let h = 0; h < (s.heads ?? EIGHT).length; h++) {
        const r = walk(sp, s, h, hits);
        all.push(...r.jolts); ticks += r.ticks;
        if (hits) { const k = (knockOff[CLASS_OF[sp] ?? sp] ??= [0, 0]); k[0] += r.knockOff; k[1] = Math.max(k[1], r.knockOffMax); }
      }
    }
  }
}

const fmt = (v: number) => v.toFixed(3);
console.log(`TW1 jolts: ${ticks} ticks walked, a jolt is over ${MIN} m beyond the tick's own motion${OVER ? `; rules ${OVER}` : ''}`);
for (const hits of HITS === 'both' ? [false, true] : [HITS === '1']) {
  console.log(`\n${hits ? 'WITH' : 'WITHOUT'} hits (a hit every 0.25 s, rules.player.knockback)`);
  console.log('cause       ' + HEROES.map((sp) => (CLASS_OF[sp] ?? sp).padStart(16)).join('') + '      all (n / >5cm / >10cm / max)');
  for (const c of CAUSES) {
    const row = all.filter((j) => j.hits === hits && j.cause === c);
    if (!row.length) continue;
    const cell = (js: Jolt[]) => js.length ? `${js.length}/${fmt(Math.max(...js.map((j) => j.size)))}` : '-';
    console.log(c.padEnd(12) + HEROES.map((sp) => cell(row.filter((j) => j.sp === sp)).padStart(16)).join('') +
      `      ${row.length} / ${row.filter((j) => j.size > 0.05).length} / ${row.filter((j) => j.size > 0.1).length} / ${fmt(Math.max(...row.map((j) => j.size)))}`);
  }
  const bySite = new Map<string, number>();
  for (const j of all.filter((j) => j.hits === hits && j.size > 0.05)) bySite.set(j.site, (bySite.get(j.site) ?? 0) + 1);
  console.log('over 5 cm by site: ' + [...bySite].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(', '));
  const worst = all.filter((j) => j.hits === hits).sort((a, b) => b.size - a.size).slice(0, 6);
  for (const j of worst) console.log(`  worst ${j.cause} ${j.kind} ${fmt(j.size)} m: ${j.sp} at ${j.site} heading ${j.head} tick ${j.tick}  (--trace ${j.site}:${j.head}:${j.sp}${hits ? ':hits' : ''})`);
}
if (Object.keys(knockOff).length) console.log('\nknocked off a support by a hit (walks with hits): ' + Object.entries(knockOff).map(([c, [n, m]]) => `${c} ${n} (largest knock in that tick ${fmt(m)} m)`).join(', '));
const J = arg('--json', '');
if (J) (await import('node:fs')).writeFileSync(J, JSON.stringify({ min: MIN, ticks, jolts: all }, null, 1));
