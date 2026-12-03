// The range's concept look (task G1c; docs/tasks/G1c.md; docs/looksheet/2026-12-02-concept): invariants of the `basin`
// binding, the `concept` shape language's builders and its dressing set, never a look value. What ships does not move:
// the range still names `meadow`, the default language is `block`, and the fingerprint does not depend on either. The
// concept builders keep G1b's rules by construction (Q15.7 envelopes, the kit tolerance, the decoration limit, the
// backdrop outside the camera keep-out), the wear marks follow the wear field, and the concept sheet's d-concept passes
// the readability lints with no exempt pair.
import test from 'node:test';
import assert from 'node:assert/strict';
import { authoredModel } from '../src/world/gen';
import { presentAuthored } from '../src/world/gen/present';
import { dress, dressingFaults } from '../src/world/gen/dress';
import { gameplayHash } from '../src/world/hash';
import { AUTHORED_MAPS, RANGE3D } from '../src/rules/maps/range';
import { ARCHETYPES } from '../src/rules/archetypes';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { envelope } from '../src/rules/envelope';
import { MATERIAL_ROLES } from '../src/rules/materialroles';
import { BIOME_BINDINGS, DESIGNED_BINDINGS, RENDER_ROLES, TOP_TREATMENTS, bindingFor, isArtKey } from '../src/rules/styles/bindings';
import { CONCEPT_ARCHETYPE_BUILDER, CONCEPT_BUILDERS, CONCEPT_DRESSING, KIT_TOLERANCE, MESH_BUILDERS } from '../src/rules/styles/builders';
import { RENDER_BUDGET } from '../src/rules/styles/budgets';
import { WEAR, wearAt } from '../src/rules/styles/concept';
import { BINDING_LOOKS, LOOK_PRESETS, withLook } from '../src/rules/styles/looks';
import { SHAPE_LANGUAGES, STYLE_PROFILES, type ShapeBlock } from '../src/rules/styles/profiles';
import { resolve } from '../src/rules/styles/resolve';
import { lightingAt, mapTime } from '../src/rules/styles/timeofday';
import { GeoSink, buildSkin, type BuildCtx } from '../src/render/world3d/builders';
import { barkFaces, formationFaces } from '../src/render/world3d/concept';
import { devLayer } from '../src/render/world3d/devlayer';
import { skyVisibility } from '../src/render/world3d/bake';
import { buildWorld } from '../src/render/world3d/mesh';
import { presentationParts } from '../src/render/world3d/present3d';
import { boxCorners, pieceOfBox, solidContains, solidPoints } from '../src/render/world3d/solid';
import { TopField } from '../src/render/world3d/topfield';
import { CONCEPT_VARIANTS, affordance, camouflage, concealment, phantomCover, topSide } from '../scripts/lib/rangelint';

const rules = defaultRules as unknown as Rules, E = envelope(rules);
const map = AUTHORED_MAPS.range, e = authoredModel(map, rules), field = TopField.of(e.model);
const P = presentAuthored(map, e, rules, 'concept');
const shape: ShapeBlock = { ...STYLE_PROFILES.lowpoly.shape, language: 'concept', irregularity: 1, strokeDensity: WEAR.ceiling };
const wear = (x: number, z: number) => wearAt(e.model.markers, x, z);
const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

test('concept look: what ships does not move: the range names meadow, the language is block, the fingerprint ignores the art key', () => {
  assert.equal(RANGE3D.style, 'meadow');
  assert.equal(STYLE_PROFILES.lowpoly.shape.language, 'block');
  assert.deepEqual([...SHAPE_LANGUAGES], ['block', 'concept']);
  assert.equal(resolve('lowpoly', 'meadow').shape.language, 'block');
  assert.equal(BINDING_LOOKS.meadow, undefined, 'a transcribed binding has no look layer of its own');
  // the art key is presentation: a range that names the new binding is the same map
  assert.equal(gameplayHash(e.model), 'a5a888fceca56d2f');
  assert.equal(gameplayHash(authoredModel({ ...RANGE3D, style: 'basin' }, rules).model), 'a5a888fceca56d2f');
  // the default presentation is the block language's, and asking for it by name gives the same record
  assert.equal(presentAuthored(map, e, rules), presentAuthored(map, e, rules, 'block'));
  assert.deepEqual(dress(e.model, map, E), dress(e.model, map, E, 0, 0, 'block'));
});

test('concept look: basin is a designed binding beside the transcribed ones, with every role, and lit like them', () => {
  assert.ok(!('basin' in BIOME_BINDINGS), 'the transcribed list holds one binding per old art key');
  const b = DESIGNED_BINDINGS.basin;
  assert.equal(bindingFor('basin'), b);
  assert.ok(isArtKey('basin') && isArtKey('meadow') && !isArtKey('nowhere') && !isArtKey(null));
  for (const r of MATERIAL_ROLES) assert.match(b.roles[r], /^#[0-9a-f]{6}$/, `basin.${r}`);
  for (const r of RENDER_ROLES) { assert.match(b.renderRoles[r], /^#[0-9a-f]{6}$/, `basin.${r}`); assert.match(BIOME_BINDINGS.meadow.renderRoles[r], /^#[0-9a-f]{6}$/, `meadow.${r}`); }
  assert.equal(resolve('lowpoly', 'basin').binding, 'basin');
  assert.deepEqual(resolve('lowpoly', 'basin'), resolve('lowpoly', 'basin'));
  // the same light rule as every day binding (tests/timeofday.test.ts): the fixed hour and the key share are the
  // owner's, an open top takes its base colour, sides read darker, enclosed is darker than open
  const t = mapTime(b), L = lightingAt(t, t.hour);
  assert.equal(t.hour, mapTime(BIOME_BINDINGS.meadow).hour, 'the fixed hour of every day binding');
  const up = lum(L.sun.colour) * L.sun.intensity * Math.max(0, L.sunDir[1]) + lum(L.ambient.open[2]);
  assert.ok(Math.abs(up - 1) < 0.03, `an open top gets ${up.toFixed(3)} of its base colour`);
  for (const i of [0, 1, 4, 5]) assert.ok(lum(L.ambient.open[i]) < up - 0.2, 'sides read apart from tops');
  for (let i = 0; i < 6; i++) assert.ok(lum(L.ambient.enclosed[i]) < lum(L.ambient.open[i]));
  // the mechanism of a leaning side fill, with a lean given outright (how far a binding leans is a look value, not
  // pinned here): facets at different bearings take different tones, the side toward the key light the brightest, and
  // the up colour is untouched. With no lean (every transcribed binding) the four side fills are one colour
  const sidesOf = (bb: typeof b) => { const tt = mapTime(bb), LL = lightingAt(tt, tt.hour); return { sides: [0, 1, 4, 5].map((i) => lum(LL.ambient.open[i])), up: lum(LL.ambient.open[2]) }; };
  const leaning = sidesOf({ ...b, ambientLean: [0.2, 0.1] }), level = sidesOf({ ...b, ambientLean: undefined });
  assert.equal(new Set(leaning.sides.map((v) => v.toFixed(4))).size, 4, 'four side tones');
  assert.ok(leaning.sides[0] > leaning.sides[1], 'the side toward the key light is the brighter');
  assert.equal(new Set(level.sides.map((v) => v.toFixed(6))).size, 1, 'no lean: one side tone');
  assert.equal(leaning.up, level.up, 'the lean leaves the up colour alone');
  const M = lightingAt(mapTime(BIOME_BINDINGS.meadow), mapTime(BIOME_BINDINGS.meadow).hour);
  assert.deepEqual(M.ambient.open[0], M.ambient.open[1]); assert.deepEqual(M.ambient.open[0], M.ambient.open[4]);
});

test('concept look: the dev parameters reach every variant, and a preset adds only what the address leaves out', () => {
  assert.equal(devLayer(new URLSearchParams('shapes=concept'))!.shape!.language, 'concept');
  assert.equal(devLayer(new URLSearchParams('shapes=nonsense')), undefined);
  assert.equal(devLayer(new URLSearchParams('wopacity=0.6'))!.liquid!.opacity, 0.6);
  assert.equal(resolve('lowpoly', 'basin').liquid.opacity, STYLE_PROFILES.lowpoly.liquid.opacity, 'the liquids keep the profile\'s opacity (the owner\'s) on the new binding');
  assert.equal(resolve('lowpoly', 'basin', { overlay: { liquid: { opacity: 0.6 } } }).liquid.opacity, 0.6);
  // a preset adds its own keys, and a key the address gives wins
  const preset = LOOK_PRESETS.concept, q = withLook(new URLSearchParams('look=concept&strokes=0'));
  for (const [k, v] of Object.entries(preset)) assert.equal(q.get(k), k === 'strokes' ? '0' : v, `look=concept: ${k}`);
  const none = new URLSearchParams('mesh=range');
  assert.equal(withLook(none), none); assert.equal(none.toString(), 'mesh=range');
  assert.ok(isArtKey(LOOK_PRESETS.concept.art));
});

test('concept dressing: deterministic, legal, outside gameplayHash, under the instance budget, every archetype a registered builder', () => {
  const h = gameplayHash(e.model), a = dress(e.model, map, E, 0, 0, 'concept'), b = dress(e.model, map, E, 0, 0, 'concept');
  assert.deepEqual(a, b);
  assert.deepEqual(a, P.dressing);
  assert.deepEqual(dressingFaults(a, e.model, E), []);
  assert.notDeepEqual(dress(e.model, map, E, 0, 5, 'concept').instances, a.instances, 'extra draws on the dress stream move the dressing');
  assert.equal(gameplayHash(e.model), h);
  assert.ok(a.instances.length + a.backdrop.length <= 6000);
  for (const d of [...a.instances, ...a.backdrop]) assert.ok((CONCEPT_DRESSING as readonly string[]).includes(d.archetype), `'${d.archetype}' is not a concept dressing builder`);
  // the owner's "a small handful" of ruins, in the backdrop only
  const ruins = a.backdrop.filter((d) => d.archetype.startsWith('ruin-'));
  assert.ok(ruins.length >= 2 && ruins.length <= 6 && !a.instances.some((d) => d.archetype.startsWith('ruin-')));
  // in reach nothing stands over the decoration limit, and a low thing beside a drop is lower still
  for (const d of a.instances) assert.ok(d.height <= E.dressing + 1e-9, `${d.archetype} ${d.height}`);
});

test('concept builders: a formation piece and a trunk fill the inner hull and stay inside the outer hull (Q15.7), at any irregularity', () => {
  for (const s of P.skins.filter((q) => q.kind === 'archetype' && ['formation', 'bark-wood', 'leaf-tree'].includes(CONCEPT_ARCHETYPE_BUILDER[q.archetype!]))) {
    const tol = ARCHETYPES[s.archetype!].tolerance, piece = pieceOfBox([s.min[0], s.base, s.min[2]], s.max, tol);
    const shrunk = { min: [s.min[0] + tol, s.base, s.min[2] + tol] as [number, number, number], max: [s.max[0] - tol, s.max[1] - tol, s.max[2] - tol] as [number, number, number] };
    for (const irr of [0, 0.5, 1]) {
      const rock = CONCEPT_ARCHETYPE_BUILDER[s.archetype!] === 'formation';
      const lying = !rock && s.archetype !== 'tree' && Math.max(s.max[0] - s.min[0], s.max[2] - s.min[2]) > 1.6 * (s.max[1] - s.base);
      const r = rock ? formationFaces(piece, s.id, irr) : barkFaces(piece, s.id, irr, lying);
      const main = r.main, extra = rock ? (r as ReturnType<typeof formationFaces>).shoulder : (r as ReturnType<typeof barkFaces>).flare;
      for (const c of boxCorners(shrunk)) assert.ok(solidContains(main, c, 1e-6), `${s.id} at irregularity ${irr} leaves ${c} of its shrunk proxy uncovered`);
      for (const p of [...solidPoints(main), ...(extra ? solidPoints(extra) : [])]) {
        assert.ok(p[0] >= s.min[0] - tol - 1e-6 && p[0] <= s.max[0] + tol + 1e-6 && p[2] >= s.min[2] - tol - 1e-6 && p[2] <= s.max[2] + tol + 1e-6, `${s.id} reaches past its grown proxy in plan`);
        assert.ok(p[1] <= s.max[1] + 1e-6 && p[1] >= s.base - tol - 1e-6, `${s.id} reaches past its grown proxy in height`);
      }
    }
  }
  // no two rocks share a shape, and one rock's own faces are not mirrored (no two of its side normals are opposite)
  const rocks = P.skins.filter((q) => q.archetype === 'rock').map((s) => formationFaces(pieceOfBox([0, 0, 0], [s.max[0] - s.min[0], s.max[1] - s.base, s.max[2] - s.min[2]], 0.1), s.id, 1).main);
  assert.ok(rocks.length >= 4);
  assert.equal(new Set(rocks.map((F) => JSON.stringify(F.map((f) => f.n.map((v) => v.toFixed(3)))))).size, rocks.length, 'every rock differs');
  for (const F of rocks) {
    assert.ok(F.length > 6, `a rock is cut: ${F.length} faces (how many is a look number, src/rules/styles/concept.ts)`);
    // the top is one tilted plane: no level strip of the collider's own top is left
    assert.ok(F.every((f) => f.n[1] < 0.99999), 'a level top');
    assert.ok(F.some((f) => f.n[1] > 0.99), 'a broad top plane, tilted a little');
    const side = F.filter((f) => Math.abs(f.n[1]) < 0.5);
    for (const a of side) for (const b of side) assert.ok(a === b || a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] > -0.9995, 'two parallel sides');
  }
});

test('concept builders: kit pieces stay within the kit tolerance of their collider, tops keep its height, the canopy stands above the trunk', () => {
  const C: BuildCtx = { shape, field, muted: new Set(), wear, topTreatment: resolve('lowpoly', 'basin').topTreatment };
  let clad = 0;
  for (const s of P.skins) {
    if (s.kind === 'archetype' && s.archetype !== 'rail' && s.archetype !== 'tree') continue;
    const G = new GeoSink();
    buildSkin(G, s, C);
    if (G.used.has('stone-kit')) clad++;
    const tol = s.kind === 'archetype' ? ARCHETYPES[s.archetype!].tolerance : KIT_TOLERANCE;
    for (const part of G.parts.values()) for (let i = 0; i < part.pos.length; i += 3) {
      const [x, y, z] = [part.pos[i], part.pos[i + 1], part.pos[i + 2]];
      if (s.archetype === 'tree' && part.role === 'foliage') { assert.ok(y >= s.max[1], `${s.id}: canopy below the trunk's top`); assert.equal(part.cast, true, 'the canopy casts shadows'); continue; }
      assert.ok(x >= s.min[0] - tol - 1e-6 && x <= s.max[0] + tol + 1e-6 && z >= s.min[2] - tol - 1e-6 && z <= s.max[2] + tol + 1e-6, `${s.id} (${s.kind}) past its box in plan at ${x}, ${z}`);
      assert.ok(y <= s.max[1] + 1e-6 && y >= s.min[1] - tol - 1e-6, `${s.id} past its box in height at ${y}`);
    }
  }
  assert.ok(clad > 100, 'most kit pieces take the stone builder');
});

test('concept builders: dressing in reach stays under the decoration limit, the backdrop stays outside the camera keep-out, every concept builder runs', () => {
  const G = new GeoSink();
  // top treatments are a binding's choice from the closed list (which treatment a binding picks is a look value, not
  // pinned here): a transcribed binding chooses none
  for (const v of Object.values(resolve('lowpoly', 'basin').topTreatment)) assert.ok((TOP_TREATMENTS as readonly string[]).includes(v!));
  assert.deepEqual(resolve('lowpoly', 'meadow').topTreatment, {}, 'a transcribed binding chooses no top treatment');
  const treat = { rock: 'moss', cliff: 'moss', ground: 'worn' } as const;
  const parts = presentationParts(e.model, P, shape, field, G, treat);
  assert.deepEqual(parts, presentationParts(e.model, P, shape, field, undefined, treat), 'deterministic');
  // with a treatment chosen it is drawn; with none chosen no world surface is drawn as moss, and no worn ground at all
  // (on a binding that does not choose it, worn ground's tone would read as soft soil: the brief's rule, ROADMAP F151)
  assert.ok(parts.some((p) => p.role === 'moss' && p.layer === 'world') && parts.some((p) => p.role === 'worn'));
  const bare = presentationParts(e.model, P, shape, field);
  assert.ok(!bare.some((p) => p.role === 'moss' && p.layer === 'world') && !bare.some((p) => p.role === 'worn'));
  assert.ok(P.dressing.instances.some((d) => d.archetype === 'worn-patch'), 'the set places worn ground; the binding decides whether it is drawn');
  const b = e.model.bounds, g = E.camera.keepOut;
  const reach = (x: number, z: number) => x > b.min[0] - g && x < b.max[0] + g && z > b.min[2] - g && z < b.max[2] + g;
  for (const p of parts) {
    if (p.layer === 'world') continue;
    for (let i = 0; i < p.pos.length; i += 3) {
      const x = p.pos[i], y = p.pos[i + 1], z = p.pos[i + 2];
      if (p.layer === 'backdrop') { assert.ok(!reach(x, z), `backdrop ${p.role} at ${x.toFixed(1)}, ${z.toFixed(1)} inside the keep-out`); continue; }
      if (p.role === 'grass') continue; // tall grass is a concealment volume's screen (Q15.4), not dressing
      if (p.role === 'foliage' && y > E.heights.all) continue; // the tree's canopy, above reach
      const ground = field.at(x, z);
      if (Number.isFinite(ground)) assert.ok(y - ground <= E.dressing + 1e-6 || y - ground < 0, `${p.role} ${(y - ground).toFixed(3)} m over the ground at ${x.toFixed(1)}, ${z.toFixed(1)} (the limit ${E.dressing.toFixed(3)} m)`);
    }
  }
  // flat things in the world layer (worn ground, foam, caps) lie on a surface: none stands up as a wall would
  for (const p of parts) if (p.variant === 'decal' && (p.role === 'worn' || p.role === 'foam' || p.role === 'fall')) for (let i = 0; i < p.pos.length; i += 3) { const gr = field.at(p.pos[i], p.pos[i + 2]); if (Number.isFinite(gr)) assert.ok(p.pos[i + 1] - gr < 0.05, `${p.role} decal off its surface`); }
  const shared = ['kit-ramp', 'kit-stairs', 'rail', 'tall-grass', 'station-plate'];
  for (const id of shared) assert.ok((MESH_BUILDERS as readonly string[]).includes(id) && G.used.has(id as never), `${id} is shared by both languages`);
  assert.deepEqual(CONCEPT_BUILDERS.filter((id) => !G.used.has(id)), [], 'every concept builder runs on the range');
  assert.ok(!G.used.has('kit-box') || G.used.get('kit-box')! < 400, 'the plain box only where a piece shows no side');
  for (const id of ['facet-rock', 'facet-wood', 'tree', 'tuft', 'backdrop-tree'] as const) assert.ok(!G.used.has(id), `${id} is the block language's`);
});

test('concept look: wear marks follow the wear field: near the targets, none elsewhere, none at density 0', () => {
  const far = e.model.markers.find((m) => m.kind === 'spawn')!;
  assert.equal(wear(-50, 50), 0);
  assert.ok(wear(0, 2) > 0.99 && wear(far.position[0], far.position[2]) < wear(0, 2));
  const strokesOf = (S: ShapeBlock) => presentationParts(e.model, P, S, field).filter((p) => p.variant === 'stroke' && p.role !== 'endgrain');
  const marks = strokesOf(shape), tris = marks.reduce((n, p) => n + p.idx.length / 3, 0);
  assert.ok(tris > 0, 'some marks near the targets');
  const reachOf = Math.max(...WEAR.sources.map((s) => s.radius)) + 2;
  for (const p of marks) for (let i = 0; i < p.pos.length; i += 3) assert.ok(wear(p.pos[i], p.pos[i + 2]) > 0 || e.model.markers.some((m) => (m.name ?? '').startsWith('target-') && Math.hypot(m.position[0] - p.pos[i], m.position[2] - p.pos[i + 2]) < reachOf), `a wear mark at ${p.pos[i].toFixed(1)}, ${p.pos[i + 2].toFixed(1)}, far from every source`);
  assert.equal(strokesOf({ ...shape, strokeDensity: 0 }).length, 0);
  assert.ok(tris <= RENDER_BUDGET.strokes.triangles);
});

test('concept look: every triangle budget holds, and a liquid\'s depth is baked for its shallows', () => {
  const G = new GeoSink();
  const W = buildWorld(e.model, { normalMode: () => 'flat', creaseAngle: shape.creaseAngle, skins: P.skins, parts: (f) => presentationParts(e.model, P, shape, f, G) });
  const by: Record<string, number> = {};
  for (const c of W.chunks) by[c.layer] = (by[c.layer] ?? 0) + c.indices.length / 3;
  assert.ok(by.world <= rules.gen.budgets.renderTris, `world ${by.world}`);
  assert.ok(by.dressing <= 250_000 && by.backdrop <= RENDER_BUDGET.backdrop.triangles, `dressing ${by.dressing}, backdrop ${by.backdrop}`);
  assert.ok(W.chunks.some((c) => c.cast), 'the canopy is a shadow caster');
  // the build skips the horizon search for a vertex far past the field's edge: the search gives exactly 1 there
  let far = 0;
  for (const c of W.chunks) if (c.kind === 'terrain') for (let i = 0; i < c.sky.length; i++) {
    const x = c.positions[i * 3], z = c.positions[i * 3 + 2];
    if (x > field.x0 - 15.3 && x < field.x0 + field.nx * field.cell + 15.3 && z > field.z0 - 15.3 && z < field.z0 + field.nz * field.cell + 15.3) continue;
    far++;
    assert.equal(c.sky[i], 1);
    if (far % 97 === 0) assert.equal(skyVisibility(W.field, x, c.positions[i * 3 + 1], z, c.normals[i * 3], c.normals[i * 3 + 1], c.normals[i * 3 + 2]), 1);
  }
  assert.ok(far > 1000, 'the backdrop has vertices past the search\'s reach');
  const liquid = W.chunks.filter((c) => c.kind === 'liquid');
  assert.ok(liquid.length > 0);
  const depths = new Set(liquid.flatMap((c) => [...c.depth].map((v) => +v.toFixed(2))));
  assert.ok(depths.has(0.3) && Math.max(...depths) >= 3, `liquid depths ${[...depths]}`);
  // the block language bakes the same depths and never reads them: its liquid has no shallow colour
  assert.equal(BIOME_BINDINGS.meadow.liquids.water.shallow, undefined);
});

test('concept sheet: d-concept passes the readability lints with no exempt pair; the control keeps its one known pair', () => {
  const D = CONCEPT_VARIANTS['d-concept']();
  assert.deepEqual(D.known, []);
  const t = topSide(D);
  for (const pair of ['ground/ground', 'endgrain/endgrain']) assert.ok(t.rows.some((x) => `${x.top}/${x.side}` === pair), `${pair} is linted (a top treatment)`);
  // whatever the binding chooses is linted: a moss treatment's top over its stone, and worn ground against soil
  const chosen = Object.values(D.S.topTreatment);
  if (chosen.includes('moss')) assert.ok(t.rows.some((x) => x.top === 'moss' && x.side !== 'moss'), 'moss over stone is linted');
  assert.deepEqual(t.rows.filter((x) => !x.pass), []);
  const a = affordance(D);
  assert.deepEqual(a.rows.filter((x) => !x.pass), [], 'no pair camouflaged, none exempt');
  assert.deepEqual(a.known, []);
  // worn ground is a row of its own against every group but walkable: it cannot pass under walkable's known pair.
  // Checked with worn ground chosen outright (whether the binding itself chooses it is a look value, not pinned here):
  // on this binding its tone reads apart from soil
  const withWorn = { ...D, parts: presentationParts(D.model, D.presentation, D.S.shape, D.field, undefined, { ...D.S.topTreatment, ground: 'worn' }) };
  const worn = affordance(withWorn).rows.filter((x) => x.a === 'worn ground');
  assert.ok(worn.some((x) => x.b === 'soil' && x.pass) && !worn.some((x) => x.b === 'walkable'), 'worn ground reads apart from soil, by its own row');
  assert.equal(a.rows.some((x) => x.a === 'worn ground'), chosen.includes('worn'), 'worn ground is linted exactly when the binding draws it');
  assert.deepEqual(camouflage(D).rows.filter((x) => !x.pass), []);
  const pc = phantomCover(D);
  assert.ok(pc.rows.length >= 140);
  assert.deepEqual(pc.rows.filter((x) => !x.pass), []);
  const c = concealment(D);
  assert.ok(c.pairs > 5000 && c.hiddenDrawn > 0);
  assert.equal(c.phantom, 0, c.examples.join('\n'));
  assert.equal(c.dressingCovers, 0, c.covers.join('\n'));
  assert.deepEqual(CONCEPT_VARIANTS['a-today']().known, ['walkable|soil']);
});

test('concept sheet: b-colour and c-shape pass mark 1, the affordance lint and the phantom lints on their own', () => {
  for (const id of ['b-colour', 'c-shape'] as const) {
    const C = CONCEPT_VARIANTS[id]();
    assert.deepEqual(topSide(C).rows.filter((x) => !x.pass), [], `${id}: mark 1`);
    const a = affordance(C);
    assert.deepEqual(a.rows.filter((x) => !x.pass).map((x) => `${x.a}|${x.b}`), C.known, `${id}: the failing pairs are exactly the known ones`);
    // a variant on a binding that does not choose worn ground draws none (c-shape, on `meadow`), so nothing new sits
    // under the known pair; one that draws it lints it in its own rows
    assert.equal(a.rows.some((x) => x.a === 'worn ground'), C.parts.some((p) => p.role === 'worn'), `${id}: worn ground is linted where it is drawn`);
    if (C.S.binding === 'meadow') assert.ok(!C.parts.some((p) => p.role === 'worn'), `${id}: no worn ground on meadow`);
    assert.deepEqual(phantomCover(C).rows.filter((x) => !x.pass), [], `${id}: phantom cover`);
    const c = concealment(C);
    assert.equal(c.phantom + c.dressingCovers, 0, `${id}: ${[...c.examples, ...c.covers].join('\n')}`);
  }
});
