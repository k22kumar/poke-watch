// The prediction against the real attack (task HB2, D81): aim, ask the check what the attack would do, fire it at the same
// enemies standing still, and compare. tests/attacktrace.test.ts runs a table of these; scripts/aimtruth.ts runs a fine one.
import { enemyCounts, resolveSpatial } from '../../src/sim/aim';
import { checkAttack } from '../../src/sim/attackcheck';
import { spawnBody } from '../../src/sim/bodies';
import { compileMove } from '../../src/sim/moves';
import { disposeRun } from '../../src/sim/run';
import { SK } from '../../src/sim/spatial';
import { freshAimState, type AimRay, type AimState, type SimContext } from '../../src/sim/types';
import { Eyepiece, again, aimInput, aimScene, moveTo, place, shoot } from './aimscene';
import type { Box } from './testmaps';

/** one move of every aimed kind (rules.aim.archetypes) */
export const KINDS = ['water_gun', 'bubble', 'hydro_pump', 'fury_attack', 'swift', 'absorb', 'razor_leaf', 'thunder_shock', 'whirlpool', 'vine_whip', 'flamethrower', 'tackle'];

/** feet x, y, z, height, radius */
export type Foe = [number, number, number, number, number];
export interface Scene { name: string; boxes: Box[]; foes: Foe[]; rocks?: [number, number][] }

/** what stands where: one enemy near and far, in the air, a small and a large one; nearer enemies, a crowd; cover */
export const SCENES: Scene[] = [
  ...([[0, 0, 1.3, 1, 0.35], [0.5, 2, 6, 1, 0.35], [1.3, 0, 12, 1, 0.35], [-1, 0, 15, 3, 1.5], [0, 4, 9, 0.4, 0.2], [0, 0, 19, 1, 0.35]] as Foe[])
    .map((f): Scene => ({ name: `one enemy at ${f.slice(0, 3).join(' ')}`, boxes: [], foes: [f] })),
  { name: 'a nearer enemy in front', boxes: [], foes: [[0, 0, 11, 1.3, 0.35], [0.2, 0, 4, 1.4, 0.35]] },
  { name: 'a nearer enemy beside', boxes: [], foes: [[0, 0, 9, 1, 0.35], [0.9, 0, 5, 1, 0.35], [-1.1, 1, 6, 1, 0.35]] },
  { name: 'a gap between two', boxes: [], foes: [[-0.9, 0, 7, 1.2, 0.4], [0.9, 0, 7, 1.2, 0.4]] },
  { name: 'a loose crowd', boxes: [], foes: [[0, 0, 3, 1, 0.35], [0.9, 0, 4, 0.6, 0.3], [-1, 0, 5, 1.6, 0.6], [0.3, 0, 7, 1, 0.35], [1.6, 1, 8, 1, 0.35], [-0.6, 0, 9.5, 2, 0.7]] },
  { name: 'a low wall', boxes: [{ x0: -6, z0: 4, x1: 6, z1: 5, top: 1.45 }], foes: [[0, 0, 9, 1, 0.35], [0.9, 2.5, 8, 1, 0.35]] },
  { name: 'a low wall, one enemy on this side', boxes: [{ x0: -6, z0: 6, x1: 6, z1: 7, top: 1.45 }], foes: [[0, 0, 10, 1.3, 0.35], [0.5, 0, 4.5, 0.6, 0.3]] },
  { name: 'a corner on the left', boxes: [{ x0: -6, z0: 2, x1: -0.2, z1: 3, top: 3.7 }], foes: [[0.2, 0, 9, 1, 0.35], [-1.4, 0, 6, 1, 0.35]] },
  { name: 'a corner on the right', boxes: [{ x0: 0.2, z0: 2, x1: 6, z1: 3, top: 3.7 }], foes: [[-0.2, 0, 9, 1, 0.35], [1.4, 0, 6, 1, 0.35]] },
  { name: 'a pole', boxes: [{ x0: -0.15, z0: 4, x1: 0.15, z1: 4.3, top: 3.7 }], foes: [[0, 0, 8, 1.6, 0.6]] },
  { name: 'rocks', boxes: [], rocks: [[0.5, 4]], foes: [[0, 0, 8, 1.3, 0.4], [1.6, 0, 6, 1, 0.35]] },
];
/** aims about an enemy, in its radii to the side and its heights up: its middle, its edges, the air beside, over and under it */
export const AIMS: [number, number][] = [[0, 0.5], [0.9, 0.9], [-0.9, 0.2], [1.2, 0.5], [-1.2, 0.8], [1.6, 0.4], [-1.6, 0.6], [2.4, 0.5], [-2.4, 0.5], [0.3, 1.25], [-0.3, 1.5], [0, -0.3], [4, 0.5], [-4, 0.9]];

/** the crosshair ray of the view whose crosshair is on the foe, `u` radii to its side and `v` of its height up */
export function rayOn(eye: Eyepiece, f: Foe, u: number, v: number): AimRay {
  const L = Math.hypot(f[0], f[2]), w = eye.on([f[0] + (f[2] / L) * u * f[4], f[1] + v * f[3], f[2] - (f[0] / L) * u * f[4]]);
  return eye.ray(w.yaw, w.pitch);
}
/** the aim and the crosshair's state for the hero's move */
export function look(ctx: SimContext, ray: AimRay, out = freshAimState()): AimState {
  ctx.input = aimInput(ray);
  if (!resolveSpatial(ctx, ctx.player.moves[0].spec, out)) throw new Error('no aim');
  checkAttack(ctx, ctx.player.moves[0].spec, out);
  return out;
}

export interface Row { tag: string; kind: string; state: string; /** scene indices of the enemies that count: hit by the attack, and named by the check */ hit: number[]; said: number[]; hidden: number; beside: boolean; ok: boolean; same: boolean }

/** one hero on every scene: a run and its aims are made once and serve every move */
export class Table {
  private runs = new Map<Scene, { ctx: SimContext; rays: Map<string, AimRay> }>();
  constructor(readonly hero: string) {}
  private open(scene: Scene) {
    let r = this.runs.get(scene);
    if (!r) this.runs.set(scene, r = { ctx: aimScene(this.hero, KINDS[0], scene.boxes), rays: new Map() });
    return r;
  }
  close(): void { for (const r of this.runs.values()) disposeRun(r.ctx); this.runs.clear(); }

  /** Every aim of `aims` at every enemy of `scene` with `move`, its shot `wide` times as wide. A volley strays by chance, so
   *  'target' asks that one of its possible shots hits: it is fired again with every stray of its range in turn.
   *  `moving`: the enemies are on the run while the check looks, and stand still for the shot */
  rows(move: string, scene: Scene, aims: [number, number][], wide = 1, moving = false): Row[] {
    const { ctx, rays } = this.open(scene), rows: Row[] = [], E = ctx.enemies, spec = compileMove(ctx.rules, move);
    let ids: number[] = [], seen: number[] = []; // pool ids in the scene's order (they change each time); scene indices of those that count
    const set = () => {
      again(ctx, move);
      ctx.player.moves[0].spec = { ...spec, radius: spec.radius * wide };
      ids = scene.foes.map((f) => place(ctx, ...f));
      for (const [x, z] of scene.rocks ?? []) ctx.bodies.dmg[spawnBody(ctx, 'boulder', x, z)] = 0; // a rock the attack sends into an enemy hurts by itself
    };
    // an enemy that does not count is left out of the prediction, so it is out of the way of the shot it is compared with
    const clear = () => { ids.forEach((e, k) => { if (!seen.includes(k)) E.kill(e); }); ctx.grid.rebuild(E.hi, E.x, E.z, E.alive); };
    for (let t = 0; t < scene.foes.length; t++) for (const [u, v] of aims) {
      set();
      let ray = rays.get(`${t} ${u} ${v}`);
      if (!ray) rays.set(`${t} ${u} ${v}`, ray = { ...rayOn(new Eyepiece(ctx), scene.foes[t], u, v) });
      if (moving) for (const e of ids) { E.vx[e] = 3; E.vz[e] = -2; }
      const A = look(ctx, ray), kind = spec.archetype, said = A.hits.map((e) => ids.indexOf(e)), state = A.state, beside = A.hitKind !== SK.enemy;
      seen = ids.flatMap((e, k) => (enemyCounts(ctx, e) ? [k] : []));
      if (moving) ids.forEach((e, k) => { const f = scene.foes[k]; moveTo(ctx, e, f[0], f[1], f[2]); });
      clear();
      const fire = () => shoot(ctx, ray).hurt.map((e) => ids.indexOf(e));
      let hurt = fire();
      const hitsOne = () => hurt.some((k) => seen.includes(k));
      if (kind === 'barrage' && state === 'target' && !hitsOne()) {
        const S = ctx.rules.archetypes.barrage.stray, R = ctx.rng.combat, real = R.range;
        for (let q = 0; q <= 50 && !hitsOne(); q++) {
          set(); clear(); let k = 0;
          R.range = () => S * Math.min(1, -1 + 0.04 * q + 0.01 * k++);
          hurt = fire();
        }
        R.range = real;
      }
      const hit = hurt.filter((k) => seen.includes(k));
      rows.push({ tag: `${this.hero}, ${move} × ${wide}, ${scene.name}, aimed at ${t} ${u}/${v}`, kind, state, hit, said, hidden: ids.length - seen.length, beside,
        ok: (hit.length > 0) === (state === 'target'), same: hit.length === said.length && hit.every((k) => said.includes(k)) });
    }
    return rows;
  }
}
