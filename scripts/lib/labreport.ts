// The move lab's report (task ML; docs/LAB.md "The report"): both versions of a try against the same targets, without the page. Each fight starts
// with the lab's own startFight and fires along the crosshair ray that the game's camera would send (tests/fixtures/aimscene.ts). A diagnostic:
// it compares two versions, and it is never a gate. The player stands still and holds the button, so what a person would dodge, lead or miss
// is not in it.
import { Eyepiece, aimInput, moveTo, place } from '../../tests/fixtures/aimscene';
import { testMap } from '../../tests/fixtures/testmaps';
import { deepMerge, type DeepPartial } from '../../src/core/util';
import { fightRules, startFight } from '../../src/lab/fight';
import { nameOf, type Try, type Which } from '../../src/lab/try';
import { RANGE } from '../../src/mods';
import { defaultRules, type Rules } from '../../src/rules/defaults';
import { heroHealth } from '../../src/rules/stats';
import { createRun, disposeRun, step } from '../../src/sim/run';
import { replayHash } from '../../src/sim/checksum';
import { BTN, type AimRay, type SimContext } from '../../src/sim/types';

/** who plays a try that names no Pokémon */
export const ANYONE = 'charmander';
/** the targets' health: that of a Pokémon with this base HP, the middle of the heroes' */
const BASE_HP = 65;
const HEIGHT = 1;
const BUTTON = [BTN.basic, BTN.a, BTN.b];

/** The scenes. `at`: targets in metres (right of the player, ahead of it). They are put back in place each tick, so a push does not take one out of
 *  reach. `walk`: they walk `metres` to each side of their place at `speed` m/s. `foes`: the lab's opponents, which hit back */
export interface Scene { id: string; title: string; at: readonly (readonly [number, number])[]; walk?: { metres: number; speed: number }; foes?: true }
export const SCENES: readonly Scene[] = [
  { id: 'near', title: 'one target at 2.5 m', at: [[0, 2.5]] },
  { id: 'middle', title: 'one target at 8 m', at: [[0, 8]] },
  { id: 'far', title: 'one target at 15 m', at: [[0, 15]] },
  { id: 'walking', title: 'one target walking across at 8 m', at: [[0, 8]], walk: { metres: 4, speed: 3 } },
  { id: 'three', title: 'three targets side by side at 6 m', at: [[0, 6], [-1.5, 6], [1.5, 6]] },
  { id: 'line', title: 'three targets in a line at 5, 7 and 9 m', at: [[0, 5], [0, 7], [0, 9]] },
  { id: 'foes', title: 'the lab\'s shooters and chargers', at: [], foes: true },
];

export interface Fight {
  /** uses of the move, hits, health taken from the targets, health the player lost */
  uses: number; hits: number; damage: number; taken: number;
  /** s from the start: the first target down, all of them down (null: not in the time), and the fight's length */
  first: number | null; all: number | null; time: number;
  /** the state at the start and at the end (src/sim/checksum.ts) */
  start: number; end: number;
  errors: unknown[];
}

/** one fight: `which` version in a scene, until every target is down or `seconds` are over */
export function playFight(tri: Try, which: Which, scene: Scene, seed: number, seconds: number): Fight {
  const map: DeepPartial<Rules> = { world: { map: testMap([], 40, [0, -20]) } };
  const ctx = createRun({ seed, species: tri.species ?? ANYONE, mode: RANGE, ruleOverrides: deepMerge<DeepPartial<Rules>>(map, fightRules(defaultRules, { tri, which })) as never });
  try { return fight(ctx, tri, which, scene, seconds); } finally { disposeRun(ctx); }
}

function fight(ctx: SimContext, tri: Try, which: Which, scene: Scene, seconds: number): Fight {
  const P = ctx.player, E = ctx.enemies, errors: unknown[] = [];
  ctx.enemies.clear(); ctx.bodies.clear();
  P.x = P.px = P.z = P.pz = P.y = P.py = P.facing = 0;
  const button = startFight(ctx, { picks: [], tri, which, foes: scene.foes ? 'both' : 'none' }, (e) => errors.push(e));
  for (const [x, z] of scene.at) { const e = place(ctx, x, 0, z, HEIGHT); E.hp[e] = E.maxHp[e] = heroHealth(BASE_HP, ctx.rules); }
  ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  const targets = Array.from({ length: E.hi }, (_, e) => e).filter((e) => E.alive[e]), gen = targets.map((e) => E.gen[e]);
  const up = (k: number) => E.alive[targets[k]] === 1 && E.gen[targets[k]] === gen[k];
  const out: Fight = { uses: 0, hits: 0, damage: 0, taken: 0, first: null, all: null, time: 0, start: replayHash(ctx), end: 0, errors };
  ctx.hooks.modifyDamage.push(() => { out.hits++; });
  const eye = new Eyepiece(ctx), health = targets.map((e) => E.hp[e]);
  const t0 = ctx.time;
  let ray: AimRay | null = null, seen: number[] = [];
  for (let tick = 0; tick < Math.round(seconds / ctx.dt) && out.all === null; tick++) {
    const walked = scene.walk ? across(tick * ctx.dt * scene.walk.speed, scene.walk.metres) : 0;
    scene.at.forEach(([x, z], k) => { if (up(k)) moveTo(ctx, targets[k], x + walked, 0, z); });
    const e = targets.find((_, k) => up(k))!, spot = [P.x, P.y, P.z, E.x[e], E.y[e] + E.tall[e] / 2, E.z[e]];
    // the camera is asked only when somebody moved: finding the view is most of a tick's cost
    if (!ray || spot.some((v, i) => v !== seen[i])) { const view = eye.on(spot.slice(3)); ray = eye.ray(view.yaw, view.pitch); seen = spot; }
    for (const ev of step(ctx, aimInput(ray, BUTTON[button]))) if (ev.t === 'cast') out.uses++;
    out.time = ctx.time - t0;
    targets.forEach((e, k) => {
      const now = up(k) ? E.hp[e] : 0;
      if (now < health[k]) out.damage += health[k] - now;
      if (health[k] > 0 && now <= 0) { out.first ??= out.time; if (!targets.some((_, j) => up(j))) out.all = out.time; }
      health[k] = now;
    });
  }
  out.taken = ctx.stats.damageTaken;
  out.end = replayHash(ctx);
  return out;
}

/** a walk from the middle to `m` metres right, back through to `m` left, and so on: where it is after `way` metres */
function across(way: number, m: number): number {
  const w = way % (4 * m);
  return w < m ? w : w < 3 * m ? 2 * m - w : w - 4 * m;
}

export interface Line { scene: Scene; which: Which; fights: Fight[] }
/** every scene with every version of the try, once for each seed */
export function labReport(tri: Try, { seconds, seeds, scenes = SCENES }: { seconds: number; seeds: readonly number[]; scenes?: readonly Scene[] }): Line[] {
  return scenes.flatMap((scene) => (tri.B ? ['A', 'B'] as const : ['A'] as const).map((which) => ({ scene, which, fights: seeds.map((seed) => playFight(tri, which, scene, seed, seconds)) })));
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** the lines as the table that scripts/lab.ts prints: the means of the seeds; a knock-out that did not come in every fight is "no" */
export function table(tri: Try, lines: readonly Line[]): string {
  const head = ['', 'version', 'uses', 'hits', 'damage', 'damage/s', 'first down (s)', 'all down (s)', 'health lost'];
  const when = (v: (number | null)[]) => (v.every((t) => t !== null) ? mean(v as number[]).toFixed(1) : 'no');
  const rows = lines.map(({ scene, which, fights: f }, i) => [
    lines[i - 1]?.scene === scene ? '' : scene.title, `${which} ${nameOf(tri, which)}`, mean(f.map((q) => q.uses)).toFixed(1), mean(f.map((q) => q.hits)).toFixed(1), mean(f.map((q) => q.damage)).toFixed(0),
    mean(f.map((q) => q.damage / q.time)).toFixed(1), when(f.map((q) => q.first)), when(f.map((q) => q.all)), mean(f.map((q) => q.taken)).toFixed(0),
  ]);
  const wide = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  return [head, ...rows].map((r) => r.map((c, i) => (i < 2 ? c.padEnd(wide[i]) : c.padStart(wide[i]))).join('  ').trimEnd()).join('\n');
}
