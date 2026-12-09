// Tile-world and navigation tests (headless).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { defaultRules } from '../src/rules/defaults';
import { BIOMES } from '../src/rules/stages';
import { World } from '../src/sim/world';
import { createRun, startStage, step } from '../src/sim/run';
import { botInput } from '../src/sim/bot';
import { getArena } from '../src/world/arenas';
import { PROP_RULES, T } from '../src/world/tiles';
import { regionMap } from '../src/world/maps';

import { runEnded as ended } from '../scripts/lib/ended';
import { crowd } from '../scripts/lib/crowd';
const rules = defaultRules as typeof defaultRules;

test('every arena is one connected walkable region with reachable chests and landmarks', () => {
  for (const id of Object.keys(BIOMES)) {
    const W = new World(rules, BIOMES[id], 1);
    W.updateFlow(W.spawn[0], W.spawn[1]);
    const M = W.map;
    let open = 0, reach = 0;
    for (let k = 0; k < M.w * M.h; k++) {
      if (!M.wall[k] && M.terrain[k] !== T.water && M.platform[k] <= 0.6) open++;
      if (W.flow[k] !== 0x7fff) reach++;
    }
    assert.ok(reach / open > 0.995, `${id}: only ${reach}/${open} open tiles reachable`);
    for (const [x, y] of M.chestSpots) assert.ok(Number.isFinite(W.flowDist(x - W.half + 0.5, y - W.half + 0.5)), `${id}: chest at ${x},${y} unreachable`);
    assert.ok(Number.isFinite(W.flowDist(M.bossSpot[0] - W.half + 0.5, M.bossSpot[1] - W.half + 0.5)), `${id}: boss glade unreachable`);
  }
});

test('arenas are handcrafted: identical on every load, with designed landmarks', () => {
  // authored mode: the arena is cached and seed-independent; with materials on, each World holds its own wall and
  // platform overlay over the same base arrays (W4), so compare the base, not the object
  const a = getArena('meadow'), b = new World({ ...rules, surfaces: { ...rules.surfaces, inAuthored: true } }, BIOMES.meadow, 99).map;
  assert.equal(a.terrain, b.terrain, 'arenas are cached and seed-independent');
  assert.equal(new World(rules, BIOMES.meadow, 3).map, a, 'by default the authored arena is used as is');
  assert.equal(a.props, b.props);
  assert.deepEqual(a.wall, b.wall);
  const names = a.landmarks.map((l) => l.name);
  for (const n of ['Old Shrine Ruins', 'Mirror Pond', 'Elder Oak', 'Petal Terrace', 'Battle Glade']) assert.ok(names.includes(n), n);
  assert.ok(a.props.some((p) => p.kind === 'elder'), 'elder oak placed');
  assert.ok(a.stairs.some((v) => v === 1), 'bluff has stairs');
  assert.ok(a.terrain.some((t) => t === T.wood), 'bridge exists');
  // no two blocking props share a tile
  const seen = new Set<number>();
  for (const p of a.props) {
    const R = PROP_RULES[p.kind];
    if (!R.wall && !R.platform) continue;
    for (let j = p.y; j < p.y + p.h; j++) for (let i = p.x; i < p.x + p.w; i++) { assert.ok(i < a.w && j < a.h, `${p.kind} spills off the map at ${i},${j}`); const k = j * a.w + i; assert.ok(!seen.has(k), `overlap at ${i},${j}`); seen.add(k); }
  }
});

test('flow field routes around obstacles and is deterministic', () => {
  const W = new World(rules, BIOMES.meadow, 3);
  W.updateFlow(W.spawn[0], W.spawn[1]);
  const a = W.flow.slice();
  const W2 = new World(rules, BIOMES.meadow, 3);
  W2.updateFlow(W2.spawn[0], W2.spawn[1]);
  assert.deepEqual(a, W2.flow);
  // from a tile behind the elder oak, following flowDir reaches the player without touching walls
  let x = 66 - W.half + 0.5, z = 26 - W.half + 0.5;
  const out: [number, number] = [0, 0];
  for (let s = 0; s < 400 && W.flowDist(x, z) > 1; s++) {
    if (!W.flowDir(x, z, out)) break;
    x += out[0] * 0.5; z += out[1] * 0.5;
    assert.ok(!W.solid(x, z), `path entered a wall at ${x.toFixed(1)},${z.toFixed(1)}`);
  }
  assert.ok(W.flowDist(x, z) <= 1, 'reached the player');
});

test('every region loads and plays a minute without errors', () => {
  for (let s = 0; s < 4; s++) {
    const ctx = createRun({ seed: 2, species: 'squirtle', mods: [crowd(40)], ruleOverrides: { hero: { health: 4000 } } });
    if (s) startStage(ctx, s);
    let casts = 0;
    while (ctx.stageTime < 60 && ctx.state !== 'over') casts += step(ctx, botInput(ctx)).filter((e) => e.t === 'cast').length;
    assert.ok(ctx.enemies.count > 20 && casts > 40, `region ${s}: spawning and fighting (${ctx.enemies.count} wild, ${casts} casts)`);
    assert.ok(ctx.state !== 'over', `region ${s}: survived`);
  }
});

// the W0 seam (moved from tests/worldgen.test.ts at C1)
const GEN = { ...defaultRules.worldgen, mode: 'generated' as const, biomes: ['meadow'] };

test('W0 seam: authored mode keeps the cached handcrafted arena; generated mode builds per seed', () => {
  const rules = defaultRules;
  const a = new World(rules, BIOMES.meadow, 5);
  assert.equal(a.map, getArena('meadow'));
  const g1 = new World({ ...rules, worldgen: GEN }, BIOMES.meadow, 5);
  const g2 = new World({ ...rules, worldgen: GEN }, BIOMES.meadow, 6);
  assert.notEqual(g1.map.id, g2.map.id);
  assert.equal(g1.w, 128);
  // the factory caches by (biome, seed, version): a second World on the same seed shares the base arrays
  assert.equal(regionMap(GEN, 'meadow', 5).terrain, g1.map.terrain);
  // only listed biomes are generated
  const bad = new World({ ...rules, worldgen: GEN }, BIOMES.badlands, 5);
  assert.equal(bad.map, getArena('badlands'));
});
