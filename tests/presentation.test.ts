// The presentation layer and the render-side builders (task G1b; docs/tasks/G1b.md answers 1–3; docs/WORLDGEN3D.md Q15.7,
// Q17, Q23): invariants, never a feel value. The skins name every chunk triangle a piece wrote; presentation never moves
// the model; archetype visuals fill their shrunk proxy and stay inside the grown one; kit pieces stay within the kit
// tolerance; dressing and plates stay under the decoration limit in reachable space; the station states follow the cue
// list; every builder is registered.
import test from 'node:test';
import assert from 'node:assert/strict';
import { authoredModel } from '../src/world/gen';
import { presentAuthored } from '../src/world/gen/present';
import { gameplayHash } from '../src/world/hash';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { ARCHETYPES } from '../src/rules/archetypes';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { envelope } from '../src/rules/envelope';
import { STYLE_PROFILES } from '../src/rules/styles/profiles';
import { ARCHETYPE_BUILDER, DRESSING_BUILDER, KIT_TOLERANCE, MESH_BUILDERS, PLATE } from '../src/rules/styles/builders';
import { CUE_IDS, STATION_CUES, stationStateOf } from '../src/rules/stationcues';
import { GLYPHS } from '../src/render/world3d/glyphs';
import { GeoSink, buildSkin, rockFaces, woodFaces, type BuildCtx } from '../src/render/world3d/builders';
import { cuePlaces, presentationParts } from '../src/render/world3d/present3d';
import { boxCorners, solidContains, solidPoints } from '../src/render/world3d/solid';
import { TopField } from '../src/render/world3d/topfield';
import { PRESENTATION_VERSION } from '../src/world/presentation';

const rules = defaultRules as unknown as Rules, E = envelope(rules);
const map = AUTHORED_MAPS.range, e = authoredModel(map, rules), P = presentAuthored(map, e, rules);
const field = TopField.of(e.model);
const shape = STYLE_PROFILES.lowpoly.shape;

test('presentation: the skins name every chunk triangle a box or ramp wrote, each once; terrain patches and liquids stay the model\'s', () => {
  const seen = e.model.surfaces.map((c) => new Uint8Array(c.indices.length / 3));
  for (const s of P.skins) for (const [c, first, n] of s.faces) for (let t = first; t < first + n; t++) { assert.equal(seen[c][t], 0, `${s.id} names triangle ${c}/${t} twice`); seen[c][t] = 1; }
  let unnamed = 0;
  e.model.surfaces.forEach((c, i) => { for (let t = 0; t < seen[i].length; t++) if (!seen[i][t]) { unnamed++; if (c.material !== 'liquid') assert.ok(c.role === 'ground' || c.role === 'cliff', `an unnamed ${c.role} triangle`); } });
  // the hill patch (16 × 24 cells, two triangles each, and its skirts) and the liquid surfaces
  assert.equal(unnamed, 928 + e.model.surfaces.filter((c) => c.material === 'liquid').reduce((n, c) => n + c.indices.length / 3, 0));
  assert.equal(P.version, PRESENTATION_VERSION);
});

test('presentation: building every part leaves the model and its gameplayHash as they were', () => {
  const before = gameplayHash(e.model);
  presentationParts(e.model, P, { ...shape, chamfer: 0.05, irregularity: 1, strokeDensity: 2 }, field);
  assert.equal(gameplayHash(e.model), before);
  assert.equal(before, 'a5a888fceca56d2f');
});

test('builders: deterministic', () => {
  const a = presentationParts(e.model, P, shape, field), b = presentationParts(e.model, P, shape, field);
  assert.deepEqual(a, b);
});

test('builders: every archetype visual fills its proxy shrunk by its tolerance and stays inside it grown (Q15.7), at any irregularity', () => {
  for (const s of P.skins.filter((q) => q.kind === 'archetype' && (ARCHETYPE_BUILDER[q.archetype!] === 'facet-rock' || ARCHETYPE_BUILDER[q.archetype!] === 'facet-wood' || q.archetype === 'tree'))) {
    const tol = ARCHETYPES[s.archetype!].tolerance;
    for (const irr of [0, 0.5, 1]) {
      const F = ARCHETYPE_BUILDER[s.archetype!] === 'facet-rock' ? rockFaces(s, tol, irr) : woodFaces(s, tol, irr);
      const shrunk = { min: [s.min[0] + tol, s.base, s.min[2] + tol] as [number, number, number], max: [s.max[0] - tol, s.max[1] - tol, s.max[2] - tol] as [number, number, number] };
      for (const c of boxCorners(shrunk)) assert.ok(solidContains(F, c, 1e-6), `${s.id} at irregularity ${irr} leaves ${c} of its shrunk proxy uncovered`);
      for (const p of solidPoints(F)) {
        assert.ok(p[0] >= s.min[0] - tol - 1e-6 && p[0] <= s.max[0] + tol + 1e-6 && p[2] >= s.min[2] - tol - 1e-6 && p[2] <= s.max[2] + tol + 1e-6, `${s.id} reaches past its grown proxy in plan`);
        assert.ok(p[1] <= s.max[1] + 1e-6 && p[1] >= s.base - tol - 1e-6, `${s.id} reaches past its grown proxy in height`);
      }
    }
  }
});

test('builders: kit pieces and the rail stand within their tolerance of the collider; the tree\'s canopy stands above everything\'s clear height', () => {
  const C: BuildCtx = { shape: { ...shape, chamfer: 0.2 }, field, muted: new Set() };
  for (const s of P.skins) {
    if (s.kind === 'archetype' && s.archetype !== 'rail' && s.archetype !== 'tree') continue;
    const G = new GeoSink();
    buildSkin(G, s, C);
    const tol = s.kind === 'archetype' ? ARCHETYPES[s.archetype!].tolerance : KIT_TOLERANCE;
    for (const part of G.parts.values()) for (let i = 0; i < part.pos.length; i += 3) {
      const [x, y, z] = [part.pos[i], part.pos[i + 1], part.pos[i + 2]];
      if (s.archetype === 'tree' && part.role === 'foliage') { assert.ok(y >= s.max[1], `${s.id}: canopy below the trunk's top`); continue; }
      assert.ok(x >= s.min[0] - tol - 1e-6 && x <= s.max[0] + tol + 1e-6 && z >= s.min[2] - tol - 1e-6 && z <= s.max[2] + tol + 1e-6, `${s.id} (${s.kind}) past its box in plan at ${x}, ${z}`);
      assert.ok(y <= s.max[1] + tol + 1e-6 && y >= s.min[1] - tol - 1e-6, `${s.id} past its box in height at ${y}`);
    }
  }
  assert.ok(E.heights.all <= ARCHETYPES.tree.proxy[0].h + 1e-9, 'the tree trunk reaches everything\'s clear height, so its canopy is above reach');
});

test('builders: dressing in reachable space and the station plates stay under the decoration limit (G1a answer 4); the backdrop stands outside the keep-out', () => {
  const G = new GeoSink();
  const parts = presentationParts(e.model, P, shape, field, G);
  const b = e.model.bounds, g = E.camera.keepOut;
  const reach = (x: number, z: number) => x > b.min[0] - g && x < b.max[0] + g && z > b.min[2] - g && z < b.max[2] + g;
  for (const p of parts) {
    if (p.layer === 'world') continue;
    for (let i = 0; i < p.pos.length; i += 3) {
      const x = p.pos[i], y = p.pos[i + 1], z = p.pos[i + 2];
      if (p.layer === 'backdrop') { assert.ok(!reach(x, z), `backdrop at ${x}, ${z} inside the keep-out`); continue; }
      if (p.role === 'grass') continue; // tall grass is a concealment volume's screen (Q15.4), not dressing
      if (p.role === 'foliage' && y > E.heights.all) continue; // the tree canopies, above reach
      const ground = field.at(x, z);
      if (Number.isFinite(ground)) assert.ok(y - ground <= E.dressing + 1e-6 || y - ground < 0, `${p.role} ${(y - ground).toFixed(3)} m over the ground at ${x.toFixed(1)}, ${z.toFixed(1)} (the limit ${E.dressing.toFixed(3)} m)`);
    }
  }
  assert.ok(PLATE.thick + PLATE.glyph <= E.dressing, 'a plate is under the limit by its numbers');
});

test('station cues: every waiting station carries a cue, each cue has a message and an icon; all are inactive today and turn active with their ability', () => {
  for (const s of map.ir.stations) assert.equal(s.waits !== undefined, s.cue !== undefined, `${s.id}: waits and cue go together`);
  for (const id of CUE_IDS) { assert.ok(STATION_CUES[id].reason.length > 0); assert.ok(GLYPHS[id].length > 0, `${id} has an icon`); }
  const waiting = P.stations.filter((s) => s.cue);
  assert.equal(waiting.length, 16);
  assert.ok(waiting.every((s) => s.state === 'inactive'));
  assert.ok(P.stations.filter((s) => !s.cue).every((s) => s.state === 'active'));
  assert.equal(stationStateOf('dive', new Set(['dive'])), 'active');
  assert.equal(stationStateOf('climb', new Set(['dive'])), 'inactive');
  // one plate per waiting station, on walkable ground (its top field), none in a liquid
  const places = cuePlaces(e.model, P, field);
  assert.equal(places.length, 16);
  for (const q of places) {
    assert.ok(Number.isFinite(field.at(q.at[0], q.at[2])), `${q.cue.name}'s plate over nothing`);
    assert.ok(!e.model.volumes.some((v) => v.kind === 'liquid' && q.at[0] > v.box.min[0] && q.at[0] < v.box.max[0] && q.at[2] > v.box.min[2] && q.at[2] < v.box.max[2]), `${q.cue.name}'s plate in a liquid`);
  }
});

test('builders: every archetype and dressing archetype has a registered builder, and every registered builder is used on the range', () => {
  for (const id of Object.keys(ARCHETYPES)) assert.ok(MESH_BUILDERS.includes(ARCHETYPE_BUILDER[id]), `${id} has no builder`);
  for (const d of [...P.dressing.instances, ...P.dressing.backdrop]) assert.ok(DRESSING_BUILDER[d.archetype], `dressing '${d.archetype}' has no builder`);
  const G = new GeoSink();
  presentationParts(e.model, P, shape, field, G);
  const unused = MESH_BUILDERS.filter((b) => !G.used.has(b) && b !== 'hedge' && b !== 'pillar');
  assert.deepEqual(unused, [], 'builders the range never runs (hedge and pillar have no piece on the range)');
});
