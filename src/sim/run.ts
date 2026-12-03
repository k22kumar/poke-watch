// Run construction and the fixed-step tick. The sim never imports render/ui/audio,
// so it runs headless in Node (tests, balance bots, replays).

import { Grid } from '../core/grid';
import { newContactStats } from './contacts';
import { Rng, streamSeed } from '../core/rng';
import { deepMerge } from '../core/util';
import { defaultRules, is3D, type Rules } from '../rules/defaults';
import { buildTypeChart } from '../rules/elements';
import { SPECIES, SPECIES_BY_ID } from '../rules/species';
import { BIOMES, STAGES, type BiomeDef } from '../rules/stages';
import type { Mod, Mode } from '../mods/types';
import { projectileSystem, zoneSystem } from './effects';
import { enemySystem } from './enemies';
import { weatherSystem } from './weather';
import { objectiveSystem } from './objectives';
import { movesSystem } from './moves';
import { playerSystem } from './player';
import { EnemyPool, ProjectilePool, ZonePool } from './pools';
import { BodyPool, bodySystem, seedBodies } from './bodies';
import { cellSystem } from './cells';
import { exposureSystem, hazardSystem, tideSystem } from './hazards';
import { coatSystem } from './coats';
import { addLoadoutMember, squadSystem } from './squad';
import { learnMove, makePlayer, recompute } from './progression';
import { initBalance, memberCombat } from './balance';
import { heroKit } from '../rules/heroes';
import { NO_INPUT, freshAimState, type HookRunner, type InputFrame, type SimContext, type System } from './types';
import { World } from './world';
import { CapLog } from './caplog';
import { evolutionSystem } from './evolution';
import { swapSystem } from './swap';
import { startTargets, targetSystem } from './targets';
import { GROUND, worldOf } from './worldquery';
import { PhysicsBridge } from './physseam';
import { NavBridge } from './navseam';
import { MeshWorld } from './meshworld';
import { mapById } from '../rules/maps';
import { authoredModel, needsShapes } from '../world/gen';

interface RunOptions {
  seed: number;
  species: string;
  mode?: Mode;
  mods?: Mod[];
  ruleOverrides?: import('../core/util').DeepPartial<Rules>;
  /** the rest of the loadout after `species`, up to rules.hero.loadout (a mode with swapping; docs/hero-shooter-pivot.md Q10) */
  loadout?: string[];
  /** a training target set (src/rules/targets.ts) put down when the run starts */
  targets?: import('../rules/targets').TargetSet;
  /** the balance rules (src/rules/balance.ts, task BR): an input to the run, like the seed. Absent = none */
  balance?: import('../rules/balance').RuleSet;
}

const gridSystem: System = {
  name: 'grid',
  update(ctx) {
    const E = ctx.enemies;
    ctx.grid.rebuild(E.hi, E.x, E.z, E.alive);
  },
};

const DEFAULT_SYSTEMS: System[] = [playerSystem, squadSystem, swapSystem, evolutionSystem, targetSystem, gridSystem, enemySystem, coatSystem, movesSystem, projectileSystem, zoneSystem, bodySystem, objectiveSystem, weatherSystem, cellSystem, hazardSystem, tideSystem, exposureSystem];

export function createRun(opts: RunOptions): SimContext {
  const mods = [...(opts.mode?.mods ?? []), ...(opts.mods ?? [])];
  const rules = deepMerge(defaultRules, opts.mode?.rules, ...mods.map((m) => m.rules), opts.ruleOverrides) as Rules;
  let systems = [...DEFAULT_SYSTEMS];
  for (const m of mods) if (m.systems) systems = m.systems(systems);
  const hooks: HookRunner = { modifyDamage: [], onKill: [], onLevelUp: [], onStageStart: [], onTick: [] };
  for (const m of mods) for (const [k, fn] of Object.entries(m.hooks ?? {})) (hooks as any)[k].push(fn);

  const species = SPECIES_BY_ID[opts.species];
  if (!species) throw new Error('unknown species ' + opts.species);
  const seed = opts.seed >>> 0;
  const ctx: SimContext = {
    rules, chart: buildTypeChart(rules.damage.immuneMult), seed,
    tick: 0, dt: 1 / rules.sim.hz, time: 0, stageTime: 0, stage: 0,
    state: 'play', stateTimer: 0,
    rng: {
      spawn: new Rng(streamSeed(seed, 'spawn')), combat: new Rng(streamSeed(seed, 'combat')),
      world: new Rng(streamSeed(seed, 'world')), ai: new Rng(streamSeed(seed, 'ai')),
    },
    world: null as unknown as World,
    grid: new Grid((rules.worldgen.mode === 'generated' ? Math.max(rules.world.size, rules.worldgen.size) : rules.world.size) + 40, rules.world.gridCell, rules.enemy.cap),
    player: makePlayer({ rules }, species),
    players: [],
    enemies: new EnemyPool(rules.enemy.cap),
    projectiles: new ProjectilePool(3000),
    zones: new ZonePool(400),
    bodies: new BodyPool(rules.bodies.cap),
    events: [], hooks, systems,
    objective: null,
    weather: { element: null, t: 0 },
    stats: { kills: 0, damageDealt: 0, damageTaken: 0, maxHit: 0 },
    input: NO_INPUT,
    aim: freshAimState(),
    speciesIndex: SPECIES,
    caplog: new CapLog(rules.caps.logSize),
    physics: null,
    nav: null,
    recap: null,
    targets: null,
    balance: initBalance(opts.balance),
    contactStats: newContactStats(),
  };
  // I1c: the navigation bridge holds the physics bridge, so with both flags on it is the 3D stack's (NavBridge.full)
  ctx.physics = rules.physics.engine === 'rapier' ? new PhysicsBridge(rules) : null;
  ctx.nav = rules.nav.engine === 'navmesh' ? new NavBridge(rules, ctx.physics) : null;
  ctx.players.push(ctx.player);
  recompute(ctx);
  ctx.player.hp = ctx.player.maxHp;
  ctx.player.reflex = memberCombat(ctx, ctx.player.m).reflexCharges;
  // the hero kit (src/rules/heroes.ts heroKit): the primary (the curated starter, else the line's or the species' first
  // attack, so any species can lead), Ability 1, and in range mode Ability 2
  const kit = heroKit(species, { fillE: rules.hero.fillE });
  for (const key of [kit.primary, kit.q, kit.e]) if (key && !ctx.player.learned.has(key)) learnMove(ctx, key);
  for (const id of opts.loadout ?? []) addLoadoutMember(ctx, id);
  startStage(ctx, 0);
  if (opts.targets) startTargets(ctx, opts.targets);
  return ctx;
}

/** The match start on a map, for any mode (docs/hero-shooter-pivot.md §8a 4): the World, every pool cleared, the player at
 *  the spawn with its hazard state reset, the flow field, and the map's loose bodies (seedBodies). `species` is the
 *  World's navigation species list. */
function enterMap(ctx: SimContext, biome: BiomeDef, seed: number) {
  // G1a: rules.world.source 'mesh' plays a generated WorldModel (sim/meshworld.ts) on the 3D stack. The context keeps
  // its World type (the world seam: tests/worldseam.test.ts); every sim system reads a world through worldOf only
  ctx.world = ctx.rules.world.source === 'mesh' ? (meshWorldFor(ctx, biome) as unknown as World) : new World(ctx.rules, biome, seed, ctx.physics);
  // the previous map's physics world and navmeshes are freed here; the new physics world is built now (the World holds
  // the bridge: ROADMAP F64; built from the tile state worldOf's receiver shares), worldOf builds the navmeshes
  ctx.physics?.reset();
  ctx.nav?.reset();
  const W = worldOf(ctx);
  ctx.physics?.worldFor(W);
  ctx.enemies.clear(); ctx.projectiles.clear(); ctx.zones.clear(); ctx.bodies.clear();
  ctx.player.carrying = false;
  const P = ctx.player;
  const [sx, sz] = W.spawn;
  P.x = P.px = sx; P.z = P.pz = sz; P.y = P.py = W.surfaceAt(sx, GROUND, sz); P.vx = P.vz = P.vy = 0; P.facing = Math.PI;
  P.safeX = sx; P.safeY = P.y; P.safeZ = sz; P.hzKind = 0; P.hzT = 0; P.hzAcc = 0; P.hzCue = 0; P.hzCueT = 0; P.hzSafe = 0; P.hzRecover = '';
  W.setNavGoal(sx, GROUND, sz);
  seedBodies(ctx);
}

/** the mesh world of rules.world.map (src/rules/maps): the 3D stack only */
function meshWorldFor(ctx: SimContext, biome: BiomeDef): MeshWorld {
  const rules = ctx.rules, id = rules.world.map, map = mapById(id);
  if (!is3D(rules) || !ctx.physics || !ctx.nav) throw new Error('rules.world.source mesh needs rules.physics.engine rapier and rules.nav.engine navmesh (the 3D stack)');
  if (!map) throw new Error(`rules.world.map: no authored map '${id}'`);
  // the shape switch (SH2; docs/SHAPES.md section 12): with it off, a map with any part other than an axis box is refused
  if (!rules.world.shapes && needsShapes(map)) throw new Error(`rules.world.map '${id}' has shape objects (turned boxes, convex parts or exact meshes): it needs rules.world.shapes (the page: ?shapes=1)`);
  const { model, report } = authoredModel(map, rules);
  return new MeshWorld(rules, model, report, biome, ctx.physics);
}

/** Free what a run owns outside the JS heap: its physics world (wasm memory never shrinks, and an unfreed Rapier world
 *  leaks for good: docs/spikes/S1-physics.md §6, owner O7) and its navmeshes (recast-navigation's wasm heap, the same
 *  rule). Idempotent; a run on tiles and flow fields has nothing to free. The run is not stepped again after it. */
export function disposeRun(ctx: SimContext): void {
  ctx.physics?.dispose();
  ctx.nav?.dispose();
}

export function startStage(ctx: SimContext, stage: number) {
  ctx.stage = stage;
  const biome = BIOMES[STAGES[stage % STAGES.length].biome];
  enterMap(ctx, biome, ctx.rules.worldgen.regionSeed >= 0 ? ctx.rules.worldgen.regionSeed : (ctx.seed + stage * 7919) >>> 0);
  ctx.stageTime = 0;
  ctx.objective = null;
  for (const m of ctx.player.squad) m.sturdyUsed = false;
  ctx.events.push({ t: 'stageStart', stage, biome: biome.id });
  for (const h of ctx.hooks.onStageStart) h(ctx);
}

/** Advance exactly one fixed tick. Returns (and keeps) ctx.events for this tick. */
export function step(ctx: SimContext, input: InputFrame = NO_INPUT) {
  ctx.events.length = 0;
  ctx.input = input;
  const dt = ctx.dt;
  ctx.tick++;

  switch (ctx.state) {
    case 'over':
      return ctx.events;
    case 'dead': {
      ctx.stateTimer -= dt;
      if (ctx.stateTimer <= 0) ctx.state = 'over';
      // world keeps moving (host applies slow motion), player input ignored
      ctx.input = NO_INPUT;
      // the player system is skipped below, and it is what starts each tick's interpolation span (P.px/py/pz, read only by
      // the renderer and the camera): without this, knockback or a crowd still moving the body left the span starting at
      // the death position, and the drawn Pokémon (and the third-person camera on it) swung between the two every tick
      const P = ctx.player;
      P.px = P.x; P.py = P.y; P.pz = P.z; P.pgrounded = P.grounded;
      break;
    }
  }

  ctx.time += dt;
  ctx.stageTime += dt;
  for (const s of ctx.systems) {
    if (ctx.state === 'dead' && (s.name === 'player' || s.name === 'squad' || s.name === 'moves' || s.name === 'progression')) continue;
    s.update(ctx, dt);
  }
  for (const h of ctx.hooks.onTick) h(ctx);
  return ctx.events;
}

