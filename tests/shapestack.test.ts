// Over and under on the shape system (task SH3; docs/SHAPES.md 6, 11): formed spaces stacked by interval with the
// minimum solid measured point by point, navigation on both levels (ROADMAP F204: `locate` keeps an agent on its own
// level on the bridge, under it and on the slopes), routes over and under, size-dependent passage (no navmesh of a group
// where one of its classes cannot pass), and sight and shots between the levels. Invariants and probes, never a feel
// value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { defaultRules } from '../src/rules/defaults';
import { SHAPEGROUND } from '../src/rules/maps/shapeground';
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';
import { generateAuthored } from '../src/world/gen';
import { GenError } from '../src/world/gen/build';
import { insidePoly, polyFault, polysOverlap } from '../src/world/gen/poly';
import { PhysicsWorld, STOPS } from '../src/physics/world';
import { NavWorld, layerOf } from '../src/nav/world';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { NONE } from '../src/nav/graph';
import { RayHit, SK_WORLD } from '../src/world/sight';
import { createRun, disposeRun } from '../src/sim/run';
import { RANGE } from '../src/mods';
import type { AuthoredMap, IRObject, IRSpace, IRStation } from '../src/world/ir';
import type { Part } from '../src/world/shapes/parts';

const rules = defaultRules;
const c = (m: number) => Math.round(m * 20);
const rect = (x0: number, z0: number, x1: number, z1: number) => ({ x0: c(x0), z0: c(z0), x1: c(x1), z1: c(z1) });
const box = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): Part => ({ form: 'box', min: [c(x0), c(y0), c(z0)], max: [c(x1), c(y1), c(z1)] });
const obj = (id: string, parts: Part[]): IRObject =>
  ({ id, space: 'f', category: 'static', at: [0, 0], yaw: 0, kind: 'solid', walk: true, roles: { top: 'rock', side: 'rock' }, shape: { parts } });
const formed = (id: string, r: ReturnType<typeof rect>, floor: number, ceiling: number | null, extra: Partial<IRSpace> = {}): IRSpace =>
  ({ id, role: 'transit', tags: [], rect: r, floor: c(floor), ceiling: ceiling === null ? null : c(ceiling), medium: 'air', surface: 'ground', formed: true, ...extra });
/** a yard with a deck 2.0 m up over a path (its underside at `under`), the two formed spaces under and on it */
function deckYard(under = 1.4, spaces?: IRSpace[], stations: IRStation[] = []): AuthoredMap {
  return {
    id: 'deckyard', name: 'deckyard', physical: SHAPEGROUND.physical, style: 'meadow', liquids: {},
    ir: {
      plan: rect(-12, -12, 12, 12),
      spaces: [
        { id: 'f', role: 'combat', tags: [], rect: rect(-12, -12, 12, 12), floor: 0, ceiling: null, medium: 'air', surface: 'ground' },
        ...(spaces ?? [formed('under', rect(-1, -3, 1, 3), 0, under), formed('top', rect(-1, -3, 1, 3), 2.0, null)]),
      ],
      portals: [], links: [], blocks: [], pieces: [], volumes: [], terrain: [], stations,
      markers: [{ kind: 'spawn', space: 'f', at: [0, c(-10)] }],
      objects: [obj('deck', [box(-1.5, -3, 1.5, 3, under, 2.0)])],
    },
  };
}
const failures = (map: AuthoredMap): string[] => {
  try { generateAuthored(map, rules); return []; } catch (e) { if (e instanceof GenError) return e.failures.map((f) => `${f.gate}: ${f.where}: ${f.detail}`); throw e; }
};

test('polygons: simple, inside, overlap (exact, strict on edges)', () => {
  const sq: [number, number][] = [[0, 0], [0, 10], [10, 10], [10, 0]];
  assert.equal(polyFault(sq), null);
  assert.match(polyFault([[0, 0], [10, 10], [0, 10], [10, 0]])!, /cross/);
  assert.match(polyFault([[0, 0], [5, 5], [10, 10]])!, /no area/);
  assert.ok(insidePoly(sq, 5, 5) && !insidePoly(sq, 10, 5) && !insidePoly(sq, 11, 5));
  assert.ok(polysOverlap(sq, [[5, 5], [5, 15], [15, 15], [15, 5]]), 'corner inside');
  assert.ok(!polysOverlap(sq, [[10, 0], [10, 10], [20, 10], [20, 0]]), 'touching along an edge');
  assert.ok(polysOverlap(sq, sq), 'equal');
  assert.ok(polysOverlap(sq, [[-5, 4], [-5, 6], [15, 6], [15, 4]]), 'crossing, no corner inside');
});

test('formed spaces: two stacked by interval over a deck build, and the deck\'s 0.6 m is measured as the minimum solid', () => {
  assert.deepEqual(failures(deckYard()), []);
  const M = generateAuthored(deckYard(), rules).model;
  assert.ok(M.spaces.some((s) => s.id === 'under' && s.ceiling === 1.4) && M.spaces.some((s) => s.id === 'top' && s.floor === 2));
  assert.ok(!M.cells.some((q) => q.space === 'under' || q.space === 'top'), 'a formed space has no surface cells');
  // the field keeps its cells under the deck: a formed space cuts nothing from the space it lies in
  const f = M.cells.find((q) => q.space === 'f')!;
  assert.equal(f.i.length, 24 * 24, 'every 1 m cell of the field');
  // no floor, roof or wall box is built for a formed space
  assert.ok(!M.colliders.some((q) => q.shape === 'box' && q.centre[1] > 1 && q.object === undefined), 'only the deck is overhead');
});

test('formed spaces: the solid between two stacked spaces is at least the slab (0.6 m), point by point', () => {
  // a 0.45 m deck (its underside at 1.55 m) between the same two spaces: too thin
  const thin = deckYard(1.55, [formed('under', rect(-1, -3, 1, 3), 0, 1.45), formed('top', rect(-1, -3, 1, 3), 2.0, null)]);
  assert.ok(failures(thin).some((f) => /^stack: under \| top: 0\.450 m of solid/.test(f)), failures(thin).join('\n'));
  // a top space reaching past the deck: no solid under its floor there
  const past = deckYard(1.4, [formed('under', rect(-1, -3, 1, 3), 0, 1.4), formed('top', rect(-1, -5, 1, 3), 2.0, null)]);
  assert.deepEqual(failures(past), [], 'only where both footprints lie is the solid measured');
  const both = deckYard(1.4, [formed('under', rect(-1, -5, 1, 3), 0, 1.4), formed('top', rect(-1, -5, 1, 3), 2.0, null)]);
  assert.ok(failures(both).some((f) => /^stack: under \| top: no solid under 'top'/.test(f)), failures(both).join('\n'));
});

test('formed spaces: overlapping intervals, a polygon off its rectangle, no space around it, a portal or a station outside it are refused', () => {
  const clash = deckYard(1.4, [formed('under', rect(-1, -3, 1, 3), 0, 2.2), formed('top', rect(-1, -3, 1, 3), 2.0, null)]);
  assert.ok(failures(clash).some((f) => /^stack: top \| under: .*overlapping \[floor, ceiling\]/.test(f)), failures(clash).join('\n'));
  const poly = deckYard(1.4, [formed('under', rect(-1, -3, 1, 3), 0, 1.4, { poly: [[c(-1), c(-3)], [c(1), c(-3)], [c(0), c(2)]] }), formed('top', rect(-1, -3, 1, 3), 2.0, null)]);
  assert.ok(failures(poly).some((f) => /its rectangle is not its polygon's bounds/.test(f)), failures(poly).join('\n'));
  const tri = deckYard(1.4, [formed('under', rect(-1, -3, 1, 3), 0, 1.4, { poly: [[c(-1), c(-3)], [c(1), c(-3)], [c(1), c(3)], [c(-1), c(3)]] }), formed('top', rect(-1, -3, 1, 3), 2.0, null)]);
  assert.deepEqual(failures(tri), [], 'a polygon equal to the rectangle');
  const unformedPoly = deckYard();
  unformedPoly.ir.spaces[0] = { ...unformedPoly.ir.spaces[0], poly: [[c(-12), c(-12)], [c(12), c(-12)], [c(12), c(12)], [c(-12), c(12)]] };
  assert.ok(failures(unformedPoly).some((f) => /a polygon footprint is for a formed space only/.test(f)));
  const station = deckYard(1.4, undefined, [{ id: 's', rule: 'test', space: 'under', at: [c(4), 0], reach: [] }]);
  assert.ok(failures(station).some((f) => /outside formed space 'under'/.test(f)), failures(station).join('\n'));
  const portal = deckYard();
  portal.ir.portals.push({ id: 'p', a: 'under', b: 'f', kind: 'opening', edge: 'n', at: 0, width: 'narrow', height: 'large' } as never);
  assert.ok(failures(portal).some((f) => /a portal in formed space 'under'/.test(f)), failures(portal).join('\n'));
});

test('the test ground: its formed spaces are stacked with the slab between them, and the polygon is the model\'s footprint', () => {
  const M = generateAuthored(SHAPEGROUND, rules).model;
  const arch = M.spaces.find((s) => s.id === 'arch-under')!;
  assert.equal(arch.footprint.length, 8, 'the polygon (its corners cut by the legs)');
  assert.deepEqual([arch.floor, arch.ceiling], [0, 3.7]);
  for (const [lo, hi] of [['arch-under', 'arch-top'], ['bridge-under', 'bridge-top']]) {
    const a = M.spaces.find((s) => s.id === lo)!, b = M.spaces.find((s) => s.id === hi)!;
    assert.ok(a.ceiling !== null && b.floor - a.ceiling >= rules.gen.slab - 1e-9, `${lo} under ${hi}: ${b.floor - a.ceiling!} m of solid`);
  }
});

/** the test ground's navmesh and physics */
function ground() {
  const M = generateAuthored(SHAPEGROUND, rules).model, N = NavWorld.build(M, rules), P = PhysicsWorld.build(M), out = new Float64Array(3);
  const at = (g: number, x: number, y: number, z: number) => { const p = N.locate(g, x, y, z, 0, out); return p === NONE ? NaN : out[1]; };
  return { M, N, P, at, dispose: () => { N.dispose(); P.dispose(); } };
}

test('navigation F204: on the bridge (2.0 m over the lower path) and on its slopes an agent is located on its own level', () => {
  const G = ground();
  try {
    // the tolerance on this map: under the least floor-to-floor gap (the bridge's 2.0 m) by rules.nav.layerStack; the
    // shipped maps keep rules.nav.layer
    assert.ok(Math.abs(layerOf(G.M, rules) - (2.0 - rules.nav.layerStack)) < 1e-9);
    for (const id of ['range', 'range-slice'] as const) assert.equal(layerOf(generateAuthored(AUTHORED_MAPS[id], rules).model, rules), rules.nav.layer, id);
    // along the bridge's centre line, every 0.05 m across the lower path (16..19), feet on the deck and feet under it (on
    // the ground and a step up): the deck's feet find the deck; feet under it find their own floor where the narrow
    // group's polygon reaches (it is eroded 0.5 m from each wall), and never the deck
    let own = 0;
    for (let x = 16.05; x < 19; x += 0.05) {
      const top = G.at(0, x, 2.0, 8);
      assert.ok(Math.abs(top - 2.0) < 0.05, `on the bridge at x ${x.toFixed(2)}: ${top}`);
      for (const y of [0, 0.3, 0.6]) {
        const under = G.at(0, x, y, 8);
        assert.ok(Number.isNaN(under) || Math.abs(under) < 0.05, `feet ${y} under the bridge at x ${x.toFixed(2)}: located at ${under}`);
        if (y === 0 && !Number.isNaN(under)) own++;
      }
    }
    assert.ok(own >= 38, `the narrow group's floor under the bridge spans ${own} of 59 samples`);
    for (const g of [0, 1, 2]) for (let z = 7.05; z < 9; z += 0.1) for (let x = 16.05; x < 19; x += 0.1) assert.ok(!(G.at(g, x, 0, z) > 1), `group ${g}: feet under the deck at (${x.toFixed(2)}, ${z.toFixed(2)}) located on it`);
    // Large and Extra Large on the bridge
    for (const g of [1, 2]) assert.ok(Math.abs(G.at(g, 17.5, 2.0, 8) - 2.0) < 0.05, `group ${g} on the bridge`);
    // the slopes between their walls (the bridge's terraces' and the arch terrace's): every group, its feet at the slope's
    // surface, is located on its own level: within half the least stacking gap (1.0 m) of that surface, the floor
    // polygons reading their heights from their vertices (F78; the worst read on these slopes is reported, not pinned)
    let worst = 0;
    for (const [x, z0, z1] of [[14, 13.2, 17.2], [21, 13.2, 17.2], [21, -6.8, -2.2]]) {
      for (let z = z0; z <= z1 + 1e-9; z += 0.4) {
        const y = G.P.bodySupportBelow(x, 6, z);
        for (let g = 0; g < 3; g++) { const h = G.at(g, x, y, z); assert.ok(Math.abs(h - y) < 1.0, `group ${g} on the slope at (${x}, ${z.toFixed(1)}): feet ${y.toFixed(2)}, located ${h}`); worst = Math.max(worst, Math.abs(h - y)); }
      }
    }
    console.log(`# F204: the worst floor read on the slopes ${worst.toFixed(3)} m`);
    // the arch's crest (4.30 m) over the path (0): 4.3 m apart, each level its own
    assert.ok(Math.abs(G.at(0, 13, 4.3, -10) - 4.3) < 0.05 && Math.abs(G.at(0, 13, 0, -10)) < 0.05);
  } finally { G.dispose(); }
});

test('navigation: routes on both levels; the narrow group goes over the bridge or under it, Large and Extra Large over it or round', () => {
  const G = ground();
  const route = (g: number, a: [number, number, number], b: [number, number, number]) => {
    const F = G.N.field(g, `sh3-${g}-${a}-${b}`, b[0], b[1], b[2], rules.nav.goalSnap);
    return F ? G.N.distance(g, F, a[0], a[1], a[2], rules.nav.snap) : Infinity;
  };
  try {
    const west: [number, number, number] = [14.5, 2, 8], east: [number, number, number] = [20.5, 2, 8];
    const south: [number, number, number] = [17.5, 0, 3.5], north: [number, number, number] = [17.5, 0, 12.5];
    for (let g = 0; g < 3; g++) {
      const over = route(g, west, east);
      assert.ok(over < 6 + 3, `group ${g} crosses the bridge from terrace to terrace: ${over.toFixed(1)} m`);
    }
    const under = route(0, south, north);
    assert.ok(under < 9 + 3, `the narrow group walks the lower path under the bridge: ${under.toFixed(1)} m`);
    for (const g of [1, 2]) assert.ok(route(g, south, north) > 9 + 20, `group ${g} goes round, never under (1.40 m clear)`);
  } finally { G.dispose(); }
});

test('size-dependent passage: no polygon of Large or Extra Large in the tunnel or under the bridge; every group under the arch', () => {
  const G = ground();
  try {
    for (const g of [1, 2]) {
      for (let x = 5.5; x <= 10.5; x += 0.5) assert.ok(Number.isNaN(G.at(g, x, 0, -16)) || G.at(g, x, 0, -16) > 1.4, `group ${g} has no floor polygon in the tunnel at x ${x}`);
      for (let z = 7.25; z <= 8.75; z += 0.25) assert.ok(!(Math.abs(G.at(g, 17.5, 0, z)) < 0.05), `group ${g} has no floor polygon under the bridge at z ${z}`);
    }
    for (let x = 5.5; x <= 10.5; x += 0.5) assert.ok(Math.abs(G.at(0, x, 0, -16)) < 0.05, `the narrow group in the tunnel at x ${x}`);
    for (let g = 0; g < 3; g++) for (let z = -10.6; z <= -9.4; z += 0.3) assert.ok(Math.abs(G.at(g, 13, 0, z)) < 0.05, `group ${g} under the arch at z ${z.toFixed(1)}`);
  } finally { G.dispose(); }
});

test('sight and shots between the levels: the bridge and the crest stop both; beside them the levels see each other', () => {
  const G = ground(), hit = new RayHit();
  try {
    for (const stops of [STOPS.sight, STOPS.shots]) {
      // under the bridge (an eye at 0.6 m) to a body on it (its centre 2.6 m), straight up and slanting
      assert.ok(!G.P.clear(17.5, 0.6, 8, 17.5, 2.6, 8, SK_WORLD, 0, stops), 'straight up through the deck');
      assert.ok(!G.P.clear(17.5, 0.6, 7.6, 18.2, 2.8, 8.6, SK_WORLD, 0, stops), 'slanting through the deck');
      // under the arch to the crest
      assert.ok(!G.P.clear(13, 0.6, -10, 13.4, 4.9, -9.8, SK_WORLD, 0, stops), 'through the crest');
      // from the lower path south of the bridge to a body standing on the deck's south edge: clear over the edge
      assert.ok(G.P.clear(17.5, 0.6, 5.5, 17.5, 2.6, 7.2, SK_WORLD, 0, stops), 'past the deck\'s edge');
    }
    // a shot straight up from under the bridge stops at the deck's underside (1.40 m)
    assert.ok(G.P.cast(17.5, 0.6, 8, 0, 1, 0, 5, SK_WORLD, 0, STOPS.shots, hit));
    assert.ok(Math.abs(0.6 + hit.t - 1.4) < 0.01, `the shot stops at ${(0.6 + hit.t).toFixed(3)} m`);
    // and one down from the crest stops at its top (4.30 m)
    assert.ok(G.P.cast(13, 5.5, -10, 0, -1, 0, 5, SK_WORLD, 0, STOPS.shots, hit));
    assert.ok(Math.abs(5.5 - hit.t - 4.3) < 0.01, `the shot stops at ${(5.5 - hit.t).toFixed(3)} m`);
  } finally { G.dispose(); }
});

test('the test ground\'s targets: a dummy on the bridge and one under it, at one plan point', () => {
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'croconaw', targets: SHAPEGROUND_TARGETS, ruleOverrides: { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'shapeground', shapes: true } } as never });
  try {
    const E = ctx.enemies, ys = [...ctx.targets!.slot].filter((s) => s >= 0).map((i) => [E.x[i], E.y[i], E.z[i]]).filter(([x, , z]) => Math.abs(x - 17.5) < 0.3 && Math.abs(z - 8) < 0.3).map(([, y]) => y).sort((a, b) => a - b);
    assert.equal(ys.length, 2, 'two dummies at (17.5, 8)');
    assert.ok(Math.abs(ys[0]) < 0.05 && Math.abs(ys[1] - 2.0) < 0.05, `under and on the bridge: ${ys.map((y) => y.toFixed(3)).join(', ')}`);
  } finally { disposeRun(ctx); }
});
