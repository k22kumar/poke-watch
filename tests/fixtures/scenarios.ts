// The hero-shooter replay baseline (docs/hero-shooter-pivot.md §7, Q41–Q43). Each scenario is a map, a hero or loadout,
// a mode, a target set and a scripted input track: a schedule of InputFrame fields by tick, some of it steering toward a
// point it reads off the map (still a pure function of the sim state, so it replays exactly). The aim ray comes from
// the chase-camera crosshair (scripts/lib/aimbot.ts) unless the track sets its own (the pitch extremes). No bot.
//
// runScenario returns replayHash (src/sim/checksum.ts) every 10 s and at the end, and the coverage counters (what the
// track actually reached: holds, throws, parries, ticks under a deck…). tests/replays.test.ts asserts the hashes against
// tests/fixtures/replays.json and each scenario's `needs` (a counter at least that high) and `never` (a counter at 0);
// `npx tsx scripts/checksum.ts [scenario|all] --update` rewrites the fixture (a commit that changes it says why).
//
// Aim: like the browser (src/main.ts sampleInput), every tick sends the crosshair ray (InputFrame.aim, read by the
// direct shots) and the ground aim point (aimX / aimZ, read by every other move, the holds among them).
import { createRun, disposeRun, step } from '../../src/sim/run';
import type { Rules } from '../../src/rules/defaults';
import type { DeepPartial } from '../../src/core/util';
import '../setup/physics';
import '../setup/nav';
import { BTN, NO_INPUT, type AimRay, type InputFrame, type SimContext } from '../../src/sim/types';
import { RANGE, RANGE_SWAP } from '../../src/mods';
import type { Mode } from '../../src/mods/types';
import { MESH_TARGETS, type TargetSet } from '../../src/rules/targets';
import type { MeshWorld } from '../../src/sim/meshworld';
import { replayHash } from '../../src/sim/checksum';
import { crosshairTarget, withAim } from '../../scripts/lib/aimbot';
import { dcos, dsin } from '../../src/core/detmath';
import { PK, ROLE } from '../../src/sim/pools';
import { SK } from '../../src/sim/spatial';
import { partnerFootprint } from '../../src/rules/sizing';
import { BODY_KINDS } from '../../src/rules/materials';
import { HOLD_MOVES } from '../../src/rules/capabilities';
import { SHAPEGROUND_TARGETS } from '../../src/rules/targets';
import { objectChange, type ObjectChange } from '../../src/sim/objects';

export interface Scenario {
  id: string;
  /** what it covers (Q41) */
  covers: string;
  mode: Mode;
  species: string;
  loadout?: string[];
  targets?: TargetSet;
  seconds: number;
  /** the track: the input for this tick (merged over NO_INPUT); return `aim` (and aimX / aimZ) to override the crosshair */
  input: (ctx: SimContext, tick: number) => Partial<InputFrame>;
  /** coverage the track must reach: counter → its minimum (tests/replays.test.ts) */
  needs: Partial<Record<Counter, number>>;
  /** counters that must stay 0 (what the scenario shows is refused) */
  never?: Counter[];
  /** rule overrides merged over the defaults (the shipped game since X1b-1) */
  rules?: DeepPartial<Rules>;
}

/** what a run reached, counted from its events and state each tick (runScenario) */
export const COUNTERS = [
  'jumps', 'dashes', 'guards', 'parries', 'hits', 'kills', 'hurt', 'castPrimary', 'castQ', 'castE',
  'hitDummy', 'hitPatrol', 'hitStrafe', 'pitchUp', 'pitchDown', 'breakthroughs', 'respawns', 'tags', 'tagActions',
  'holds', 'throws', 'swimTicks', 'hazardEnter', 'hazardExit', 'floods', 'cells', 'coats', 'holdTicks', 'raiders',
  'contacts', 'aimedCasts', 'aimedKinds', 'freeCasts', 'objectChanges', 'carried', 'pushed',
] as const;
export type Counter = typeof COUNTERS[number];

const S = 60; // ticks per second (rules.sim.hz)

/** heading in radians (0 = +z) as a move vector */
const go = (a: number): Partial<InputFrame> => ({ mx: dsin(a), mz: dcos(a) });
/** walk straight at a world point */
function toward(ctx: SimContext, x: number, z: number): Partial<InputFrame> {
  const P = ctx.player, dx = x - P.x, dz = z - P.z, L = Math.sqrt(dx * dx + dz * dz);
  return L < 0.3 ? {} : { mx: dx / L, mz: dz / L };
}
/** a press on its first tick, held for `dur` ticks from `at` */
function hold(tick: number, at: number, dur: number, bit: number): Partial<InputFrame> {
  if (tick < at || tick >= at + dur) return {};
  return tick === at ? { btn: bit, press: bit } : { btn: bit };
}
/** a jump press edge on one tick (a buffered or coyote jump) */
const jumpAt = (tick: number, at: number): Partial<InputFrame> => (tick === at ? { jump: true, jumpPressed: true } : tick > at && tick < at + 12 ? { jump: true, jumpPressed: false } : { jumpPressed: false });
/** a crosshair ray straight up or down at `deg` from the player's shoulder */
function pitchRay(ctx: SimContext, deg: number): AimRay {
  const P = ctx.player, r = (deg * Math.PI) / 180, c = Math.cos(r), f = Math.fround;
  return { ox: f(P.x), oy: f(P.y + 1.7), oz: f(P.z + 4.5), dx: 0, dy: f(Math.sin(r)), dz: f(-c) };
}
/** merge partial inputs, OR-ing the button bits */
function mix(...parts: Partial<InputFrame>[]): Partial<InputFrame> {
  const out: Partial<InputFrame> = {};
  for (const p of parts) for (const [k, v] of Object.entries(p)) {
    if ((k === 'btn' || k === 'press') && typeof v === 'number') (out as Record<string, unknown>)[k] = ((out as Record<string, number>)[k] ?? 0) | v;
    else (out as Record<string, unknown>)[k] = v;
  }
  return out;
}
/** a ray from the crosshair's lens to a world point (aiming at a body, which the crosshair does not pick) */
function rayAt(ctx: SimContext, x: number, y: number, z: number): AimRay {
  const P = ctx.player, ex = P.x, ey = P.y + 1.7, ez = P.z, dx = x - ex, dy = y - ey, dz = z - ez, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, f = Math.fround;
  return { ox: f(ex), oy: f(ey), oz: f(ez), dx: f(dx / L), dy: f(dy / L), dz: f(dz / L) };
}
/** aim at a world point as the browser would: the crosshair ray to it and the ground aim point under it */
const aimAt = (ctx: SimContext, x: number, y: number, z: number): Partial<InputFrame> => ({ aim: rayAt(ctx, x, y, z), aimX: x, aimZ: z });
/** the nearest live body of a template kind (BODY_KINDS index), else -1 */
function nearestBody(ctx: SimContext, kind: number): number {
  const B = ctx.bodies, P = ctx.player;
  let near = -1, nd = 1e9;
  for (let i = 0; i < B.hi; i++) if (B.alive[i] && B.kind[i] === kind) { const d = (B.x[i] - P.x) ** 2 + (B.z[i] - P.z) ** 2; if (d < nd) { nd = d; near = i; } }
  return near;
}
/** a timed Guard: tap it the tick a hostile shot is about to reach the Guard's deflect reach (rules.combat.guardWindow),
 *  hold it a few ticks, else leave it up; reads only sim state */
const guardTap = new WeakMap<SimContext, number>();
function timedGuard(ctx: SimContext, t: number): Partial<InputFrame> {
  const P = ctx.player, Pr = ctx.projectiles, since = guardTap.get(ctx) ?? -99;
  if (t - since < 8) return { btn: BTN.guard };
  if (P.guardT >= 0 || P.guardLock > 0 || P.reflex < 1) return {};
  const pr = partnerFootprint(P.species, ctx.rules);
  for (let i = 0; i < Pr.hi; i++) {
    if (!Pr.alive[i] || Pr.kind[i] !== PK.hostile) continue;
    // the shot's closest approach: tap when it will be inside the Guard's deflect reach (its radius + the body's +
    // 0.9 m, src/sim/effects.ts) within the next 0.1 s, so the 0.15 s window is open when it arrives
    const dx = P.x - Pr.x[i], dz = P.z - Pr.z[i], v = Math.sqrt(Pr.vx[i] ** 2 + Pr.vz[i] ** 2);
    if (v < 1e-3) continue;
    const along = (dx * Pr.vx[i] + dz * Pr.vz[i]) / v, side2 = dx * dx + dz * dz - along * along, R = Pr.radius[i] + pr + 0.9;
    if (along < 0 || side2 > R * R) continue;
    if (along - Math.sqrt(R * R - side2) < v * 0.1) { guardTap.set(ctx, t); return { btn: BTN.guard, press: BTN.guard }; }
  }
  return {};
}
/** fire the kit: primary held, Q and E tapped on their own cadence */
const fire = (tick: number) => mix({ btn: BTN.basic, press: tick % 30 === 0 ? BTN.basic : 0 }, tick % 150 === 40 ? { btn: BTN.a, press: BTN.a } : {}, tick % 210 === 100 ? { btn: BTN.b, press: BTN.b } : {});

// The replay baseline (X1a, docs/tasks/X1a.md item 10; WORLDGEN3D Q22.7; X1b-1, D52): the shipped game (the rule
// defaults since X1b-1: the generated 3D range on the 3D stack, Pokémon collision, attacks aimed from the body to the
// crosshair's point) with the range's marker target set (MESH_TARGETS.range). Each track is a chain of the range's named places
// (stations and markers: src/rules/maps/range.ts), so it never reads the tile map (W.map, W.half, W.hab) and asks the
// navmesh nothing; a station's name survives G1d's layout, when these are re-recorded (D31 item 7). Recorded by X1a with
// ids ending `-mesh`, which X1b-1 dropped (the hash does not read the id). Each keeps its tile twin's needs, apart from the
// grass's burning on range-charmander (`cells`, `tileBurn`: the 3D range's tall grass is inert until I4, D15), each meets
// a Pokémon (`contacts`), and each casts aimed attacks (`aimedCasts`: sim/aim.ts, TW4; the counters of the two older
// launches, `eyeCasts` and `lineCasts`, went with them). The swap track swims
// in the pond (`swimTicks`; the pond's swimming ships, D15): none of the four heroes swims, so its loadout takes Totodile
// where its twin has Tauros. range-charmander also meets a coat (`coats`: Ember coats the targets), which the tile
// crater-charmander covered before X1b-1. The tile scenarios X1b-1 deleted or skipped are listed in
// tests/x1bskips.test.ts.
const MESH = { mode: RANGE, targets: MESH_TARGETS.range };
/** every track meets a Pokémon and casts aimed attacks */
const MESH_NEEDS = { contacts: 1, aimedCasts: 1 };
export const SCENARIOS: Scenario[] = [];
SCENARIOS.push(
  {
    ...MESH, id: 'range-charmander', species: 'charmander', seconds: 60,
    covers: 'the 3D range: movement, buffered and coyote jumps (the terrace stairs and its edge), dash, a timed guard against the strafer (a parry), ±89° pitch, primary / Q / E, every target kind, walking into a dummy',
    needs: { jumps: 3, dashes: 1, guards: 1, parries: 1, pitchUp: 60, pitchDown: 60, castPrimary: 1, castQ: 1, castE: 1, hitDummy: 1, hitPatrol: 1, hitStrafe: 1, coats: 1, ...MESH_NEEDS },
    input: (ctx, t) => {
      const T = ctx.targets!, E = ctx.enemies, g = T.slot[3];
      if (t < 4 * S) return mix(walk(ctx, 'north', ['firing-field']), fire(t)); // north through the Geodude dummy into the field, firing
      if (t < 7 * S) return mix(go(Math.PI * 0.5), t % 40 === 0 ? { dash: true } : {}, fire(t)); // strafe east with dashes
      if (t < 10 * S) return mix(go(-Math.PI * 0.5), jumpAt(t % 50, 0), fire(t)); // west, a jump press every 50 ticks (buffered when it lands)
      if (t < 21 * S) return mix(walk(ctx, 'terrace', STAIRS), jumpAt(t, 20 * S + 30)); // up the terrace stairs, a jump on the top
      if (t < 24 * S) return mix(go(Math.PI * 0.5), jumpAt(t, 22 * S + 50)); // east off its edge, a late (coyote) press
      if (t < 31 * S) { // close on the strafer, then stand and Guard each shot as it arrives
        const near = g >= 0 && (E.x[g] - ctx.player.x) ** 2 + (E.z[g] - ctx.player.z) ** 2 < 64;
        return mix(g >= 0 && !near ? toward(ctx, E.x[g], E.z[g]) : {}, timedGuard(ctx, t));
      }
      if (t < 35 * S) return { ...fire(t), aim: pitchRay(ctx, 89) }; // straight up
      if (t < 39 * S) return { ...fire(t), aim: pitchRay(ctx, -89) }; // straight down
      if (t < 50 * S) { const p = T.slot[2]; return mix(p >= 0 ? toward(ctx, E.x[p], E.z[p]) : walk(ctx, 'patrol', ['target-3']), fire(t)); } // chase the patrol
      return mix(go((t / S) * 0.6), fire(t)); // circle and fire
    },
  },
  {
    ...MESH, id: 'range-caterpie', species: 'caterpie', seconds: 60,
    covers: 'the 3D range: Breakthrough ×2 (Metapod, Butterfree), the size and traversal change, the status-move Q, walking into a dummy',
    needs: { breakthroughs: 2, castQ: 1, hits: 1, ...MESH_NEEDS },
    input: (ctx, t) => mix(
      t < 5 * S ? walk(ctx, 'north', ['target-1', 'firing-field']) : {},
      hold(t, 5 * S, 30, BTN.touch), // Breakthrough to Metapod
      hold(t, 20 * S, 30, BTN.touch), // to Butterfree
      t > 26 * S && t < 40 * S ? walk(ctx, 'east', ['target-2', 'cover-rocks']) : {},
      fire(t),
    ),
  },
  {
    ...MESH, id: 'range-tauros', species: 'tauros', seconds: 60,
    covers: 'the 3D range: the physical channel, a charge into the field and through a dummy, a Wrap hold (Power 1) on the range\'s Light throwable and a throw at a dummy',
    needs: { dashes: 1, castPrimary: 1, castE: 1, holds: 1, throws: 1, hits: 1, ...MESH_NEEDS },
    input: (ctx, t) => (t >= 10 * S && t < 40 * S ? holdAndThrow(ctx, t, 1.2) : mix(t < 10 * S ? walk(ctx, 'north', ['target-1', 'firing-field']) : go((t / S) * 0.5), t < 10 * S && t % 60 === 0 ? { dash: true } : {}, fire(t))),
  },
  {
    ...MESH, id: 'range-mewtwo', species: 'mewtwo', seconds: 60,
    covers: 'the 3D range: the special channel, Def / SpD, timed guards against the strafer, a 2 m body, a Psychic hold on the Light throwable and a throw at a dummy',
    needs: { guards: 1, parries: 1, castPrimary: 1, castE: 1, holds: 1, throws: 1, hits: 1, ...MESH_NEEDS },
    input: (ctx, t) => {
      if (t < 20 * S) { // hold fire (Mewtwo fells the strafer at once): close to 8 m and Guard each shot as it arrives
        const g = ctx.targets!.slot[3], E = ctx.enemies, near = g >= 0 && (E.x[g] - ctx.player.x) ** 2 + (E.z[g] - ctx.player.z) ** 2 < 64;
        return mix(g >= 0 && !near ? toward(ctx, E.x[g], E.z[g]) : {}, timedGuard(ctx, t));
      }
      if (t < 50 * S) return holdAndThrow(ctx, t, 3, true);
      return mix(walk(ctx, 'dummy', ['target-1']), fire(t)); // into the Geodude dummy, firing
    },
  },
  {
    ...MESH, id: 'range-swap', species: 'charmander', loadout: ['caterpie', 'totodile'], seconds: 60,
    covers: 'the 3D range: the opt-in swap system, a three-member loadout, Tag taps, a Tag Action, grey health; Totodile swimming in the pond (the tile model\'s liquid rule on the 3D range, D15)',
    mode: RANGE_SWAP,
    needs: { tags: 2, tagActions: 1, swimTicks: 60, ...MESH_NEEDS },
    input: (ctx, t) => {
      if (t < 24 * S) return mix(go(Math.PI + 0.4 * dsin(t / 120)), hold(t % (8 * S), 4 * S, 3, BTN.sig), fire(t));
      // Totodile in (hold Tag, then the fire button of its reserve slot: no fire meanwhile, so the press is an edge),
      // then to the pond's swim tier
      if (ctx.player.m.species.id !== 'totodile') return tagIn(ctx, 'totodile');
      return mix(walk(ctx, 'pond', ['throwables', 'pond-wade', 'pond-swim']), fire(t));
    },
  },
);

// SH4 (docs/SHAPES.md 5, 3.12): the shape test ground's change yard, with the shape switch on. The track stands on the
// yard's slab and rides it when it moves, then turns the box, lowers the boulder (a state), removes the root and walks
// across where it lay once the navmesh has it, stands where the boulder is moved to (the push out), reshapes the slab and
// puts the root back. The changes are asked from the track (objectChange at a tick), as the dev page asks them. A
// planned addition to the baseline (SH4's brief scope 8): every other scenario prints as recorded.
SCENARIOS.push({
  id: 'shapes-change', mode: RANGE, targets: SHAPEGROUND_TARGETS, species: 'croconaw', seconds: 40,
  covers: 'the shape test ground\'s change yard: a moved support carries the Pokémon on it, a turned box, a state, a removal walked across, a push out of a moved boulder, a new shape, a restored object',
  rules: { world: { map: 'shapeground', shapes: true } },
  needs: { objectChanges: 8, carried: 1, pushed: 1, castPrimary: 1 },
  input: (ctx, t) => {
    const at = (sec: number, id: string, c: ObjectChange) => { if (t === sec * S) objectChange(ctx, id, c); };
    at(5, 'yard-slab', { at: [7, 10.5] });
    at(8, 'yard-box', { yaw: 1.2 });
    at(11, 'yard-boulder', { state: 'low' });
    at(14, 'yard-root', { remove: true });
    at(25, 'yard-boulder', { at: [3.5, 9.9] });
    at(28, 'yard-slab', { shape: { gen: 'slab', params: { w: 80, d: 40, t: 10, y: -1, n: 9, jit: 0.1 }, seed: 52 } });
    at(31, 'yard-root', { state: '' });
    at(34, 'yard-box', { yaw: 0 });
    if (t < 4 * S) return toward(ctx, 7, 13); // onto the slab
    if (t < 15 * S) return {}; // ride it, watch the changes
    if (t < 19 * S) return toward(ctx, 5.5, 14.5); // to the root's north side
    if (t < 22 * S) return toward(ctx, 5.5, 18.5); // across where it lay
    if (t < 25 * S) return toward(ctx, 3.5, 9.5); // where the boulder will land
    if (t < 30 * S) return {};
    return mix(go((t / S) * 0.5), fire(t)); // circle and fire
  },
});

// TW4: the kinds of move that joined the aimed path (a chain, a volley, homing and out-and-back shots, a dash, a strike),
// cast at the range's targets and at nothing (`freeCasts`: brief scope 8, no kind needs a target). It takes the place of
// range-mewtwo-eye, whose subject, the eye launch, is gone (F275).
SCENARIOS.push({
  ...MESH, id: 'range-kinds', mode: RANGE_SWAP, species: 'chikorita', loadout: ['pichu', 'hariyama'], seconds: 45,
  covers: 'the 3D range: every aimed kind the other tracks do not cast (a chain, a volley, homing and out-and-back shots), at targets and at the empty sky, from three bodies',
  needs: { ...MESH_NEEDS, aimedKinds: 7, freeCasts: 5, hits: 3, tags: 2 },
  input: (ctx, t) => {
    const who = t < 15 * S ? 'chikorita' : t < 30 * S ? 'pichu' : 'hariyama', P = ctx.player;
    if (P.m.species.id !== who) return tagIn(ctx, who);
    // the first five seconds of each: at the sky ahead, then into the field at whatever stands there
    const sky = t % (15 * S) < 5 * S ? { aim: rayAt(ctx, P.x + 4, P.y + 9, P.z - 20) } : {};
    return mix(t < 12 * S ? walk(ctx, 'north', ['firing-field']) : go((t / S) * 0.5), fire(t), sky);
  },
});

/** the stair flight up the range's terrace (the IR's `terrace-stairs` link, 2 m wide, rising north): its foot and its
 *  top, from the terrace station (the model names no point on a link), then the station */
const STAIRS: Place[] = [{ at: 'terrace', dx: -1, dz: 14 }, { at: 'terrace', dx: -1, dz: 8 }, 'terrace'];
/** a station or a named marker of a generated map, optionally offset (m) */
type Place = string | { at: string; dx: number; dz: number };
/** where a place is (x, z): a station first, then a marker of that name (WORLDGEN3D Q22.4) */
function placeOf(ctx: SimContext, p: Place): [number, number] {
  const name = typeof p === 'string' ? p : p.at, M = (ctx.world as unknown as MeshWorld).model;
  const m = M.markers.find((q) => q.kind === 'station' && q.name === name) ?? M.markers.find((q) => q.name === name);
  if (!m) throw new Error(`scenario: no station or marker '${name}' on ${M.meta.id}`);
  return typeof p === 'string' ? [m.position[0], m.position[2]] : [m.position[0] + p.dx, m.position[2] + p.dz];
}
/** walk a chain of places in turn (each reached within 0.6 m), then hold at the last; per run and key */
const walks = new WeakMap<SimContext, Map<string, number>>();
function walk(ctx: SimContext, key: string, chain: Place[]): Partial<InputFrame> {
  let mine = walks.get(ctx);
  if (!mine) { mine = new Map(); walks.set(ctx, mine); }
  let i = mine.get(key) ?? 0;
  const P = ctx.player;
  for (;;) {
    const [x, z] = placeOf(ctx, chain[i]);
    if (i < chain.length - 1 && (x - P.x) ** 2 + (z - P.z) ** 2 < 0.36) { i++; continue; }
    mine.set(key, i);
    return toward(ctx, x, z);
  }
}
/** bring a squad member onto the field: hold Tag, then press the fire button of its reserve slot (sim/swap.ts) */
function tagIn(ctx: SimContext, species: string): Partial<InputFrame> {
  const P = ctx.player;
  if (P.m.species.id === species) return {};
  const res = P.squad.map((_m, k) => k).filter((k) => k !== P.active); // sim/swap.ts reserves: in squad order
  const slot = res.findIndex((k) => P.squad[k].species.id === species);
  if (slot < 0) return {};
  if (P.tagCd > 0) return {}; // a tag is cooling down: wait (sim/swap.ts canTag)
  if (P.tagDownT < 0) return { btn: BTN.sig, press: BTN.sig };
  if (P.tagPicked) return {}; // picked: let go (no tap swap after a pick)
  const bit = slot === 0 ? BTN.basic : BTN.a;
  return { btn: BTN.sig | bit, press: bit };
}

/** walk to the nearest Light throwable until within `reach` m, press the kit's hold move on it and keep the button
 *  down 1.5 s, the aim swinging from the body to the Geodude dummy after 0.5 s, then release (the throw); again 1 s
 *  later. State is the tick the press began, kept per run. `moveSlot` (AC, range-mewtwo only): take the first hold
 *  move on a move slot (1 or 2). Without it the first hold move in the kit is taken, and a kit whose primary is one
 *  (Mewtwo's Confusion) presses nothing, as the tile tracks recorded it */
const holdAt = new WeakMap<SimContext, { at: number }>();
function holdAndThrow(ctx: SimContext, t: number, reach: number, moveSlot = false): Partial<InputFrame> {
  const B = ctx.bodies, P = ctx.player, T = ctx.targets!, E = ctx.enemies;
  const g = T.slot[0], b = nearestBody(ctx, BODY_KINDS.indexOf('cobble'));
  const slot = P.moves.findIndex((m, i) => (!moveSlot || i > 0) && HOLD_MOVES.has(m.key));
  if (b < 0 || slot < 1) return {};
  const bit = slot === 1 ? BTN.a : BTN.b, st = holdAt.get(ctx) ?? { at: -1 };
  holdAt.set(ctx, st);
  const atBody = aimAt(ctx, B.x[b], B.y[b] + 0.2, B.z[b]), atDummy = g >= 0 ? aimAt(ctx, E.x[g], E.y[g] + 0.5, E.z[g]) : atBody;
  if (st.at >= 0) {
    const k = t - st.at;
    if (k < 90) return { btn: bit, ...(k === 0 ? { press: bit } : {}), ...(k < 30 ? atBody : atDummy) };
    if (k < 150) return atDummy;
    st.at = -1;
  }
  if ((B.x[b] - P.x) ** 2 + (B.z[b] - P.z) ** 2 > reach * reach) return { ...toward(ctx, B.x[b], B.z[b]), ...atBody };
  st.at = t;
  return { btn: bit, press: bit, ...atBody };
}

export type Coverage = Record<Counter, number>;
export interface ScenarioResult { checkpoints: string[]; end: string; coverage?: Coverage }

const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');

/** an aimed cast: how many, of how many kinds, and how many with no enemy under the crosshair */
const kindsCast = new WeakMap<SimContext, Set<string>>();
function countAimed(ctx: SimContext, e: { archetype: string; o?: { kind: number } }, cov: Coverage) {
  let kinds = kindsCast.get(ctx);
  if (!kinds) kindsCast.set(ctx, (kinds = new Set()));
  kinds.add(e.archetype);
  cov.aimedCasts++; cov.aimedKinds = kinds.size;
  if (e.o!.kind !== SK.enemy) cov.freeCasts++;
}
/** count one tick's coverage (after its step) */
function count(ctx: SimContext, inp: InputFrame, cov: Coverage, held: Float64Array) {
  const P = ctx.player, T = ctx.targets, keys = P.moves.map((mv) => mv.key);
  const kindOf = (e: number) => { if (!T) return null; const k = T.slot.indexOf(e); return k >= 0 ? T.set.targets[k].kind : null; };
  for (const e of ctx.events) {
    switch (e.t) {
      case 'jump': cov.jumps++; break;
      case 'dash': cov.dashes++; break;
      case 'guard': cov.guards++; break;
      case 'parry': cov.parries++; break;
      case 'deflect': if (P.guardT >= 0) cov.parries++; break; // a shot met by a timed Guard
      case 'hit': { cov.hits++; const k = kindOf(e.enemy); if (k === 'dummy') cov.hitDummy++; else if (k === 'patrol') cov.hitPatrol++; else if (k === 'strafe') cov.hitStrafe++; break; }
      case 'kill': cov.kills++; break;
      case 'playerHurt': cov.hurt++; break;
      case 'cast': { const s = keys.indexOf(e.key); if (s === 0) cov.castPrimary++; else if (s === 1) cov.castQ++; else if (s === 2) cov.castE++; if (e.o) countAimed(ctx, e, cov); break; }
      case 'evolveEnd': cov.breakthroughs++; break;
      case 'respawn': cov.respawns++; break;
      case 'tag': cov.tags++; break;
      case 'tagAction': cov.tagActions++; break;
      case 'tide': if (e.phase === 'flood') cov.floods++; break;
      case 'cell': cov.cells++; break;
      case 'hazard': if (e.who === 'player' && e.phase === 'enter') cov.hazardEnter++; else if (e.who === 'player' && e.phase === 'exit') cov.hazardExit++; break;
      case 'contact': cov.contacts++; break; // a Pokémon met another and the response table answered (sim/contacts.ts; PC-P)
      case 'objectChanged': if (!e.refused) cov.objectChanges++; break; // a shape object changed (sim/objects.ts; SH4)
    }
  }
  if (inp.aim && inp.aim.dy > 0.95) cov.pitchUp++;
  if (inp.aim && inp.aim.dy < -0.95) cov.pitchDown++;
  const B = ctx.bodies;
  for (let b = 0; b < B.hi; b++) {
    const now = B.alive[b] ? B.holdT[b] : 0;
    if (held[b] <= 0 && now > 0) cov.holds++;
    if (held[b] > 0 && now <= 0 && B.alive[b] && B.vx[b] * B.vx[b] + B.vz[b] * B.vz[b] > 1) cov.throws++;
    held[b] = now;
  }
  if (P.hzSafe) cov.swimTicks++;
  if (P.m.coat) cov.coats++;
  else for (let e = 0; e < ctx.enemies.hi; e++) if (ctx.enemies.alive[e] && ctx.enemies.coat[e]) { cov.coats++; break; }
  if (ctx.objective && ctx.objective.kind === 'hold' && ctx.objective.phase === 'active') cov.holdTicks++;
  if (ctx.objects) { cov.carried = ctx.objects.stats.carried; cov.pushed = ctx.objects.stats.pushed; }
  const E = ctx.enemies;
  for (let e = 0; e < E.hi; e++) if (E.alive[e] && E.roles[e] & ROLE.raider) { cov.raiders = Math.max(cov.raiders, 1); break; }
}

/** `observe` sees the run after createRun and after every tick (it must only read: tests/matchart.test.ts) */
export function runScenario(s: Scenario, observe?: (ctx: SimContext) => void): ScenarioResult {
  const ctx = createRun({ mode: s.mode, seed: 1, species: s.species, loadout: s.loadout, targets: s.targets, ruleOverrides: (s.rules ?? {}) as never });
  observe?.(ctx);
  const checkpoints: string[] = [];
  const cov = Object.fromEntries(COUNTERS.map((c) => [c, 0])) as Coverage;
  const held = new Float64Array(ctx.bodies.cap);
  const n = Math.round(s.seconds * S);
  for (let t = 0; t < n; t++) {
    let inp: InputFrame = { ...NO_INPUT, ...s.input(ctx, t) };
    if (!inp.aim) {
      inp = withAim(ctx, inp);
      if (inp.aimX === undefined) { const [x, , z] = crosshairTarget(ctx); inp.aimX = x; inp.aimZ = z; }
    }
    step(ctx, inp);
    observe?.(ctx);
    count(ctx, inp, cov, held);
    if ((t + 1) % (10 * S) === 0 && t + 1 < n) checkpoints.push(hex(replayHash(ctx)));
  }
  const end = hex(replayHash(ctx));
  disposeRun(ctx);
  return { checkpoints, end, coverage: cov };
}
