// The 3D range's render build in Node (task G1b): the presentation record, the builders' triangles by builder, the world
// build's counts and its load cost (field, normals, bakes, builders), against the render budgets (Q20; RENDER_BUDGET).
// npx tsx scripts/rangebuild.ts [map] [--shape chamfer,irregularity,strokes] [--shapes block|concept]
// (G1c: --shapes concept builds the concept language's builders and dressing set, at irregularity 1 and the wear
// ceiling unless --shape says otherwise)
import { authoredModel } from '../src/world/gen';
import { presentAuthored } from '../src/world/gen/present';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { STYLE_PROFILES, isShapeLanguage, type ShapeLanguage } from '../src/rules/styles/profiles';
import { WEAR } from '../src/rules/styles/concept';
import { RENDER_BUDGET } from '../src/rules/styles/budgets';
import { GeoSink } from '../src/render/world3d/builders';
import { presentationParts } from '../src/render/world3d/present3d';
import { buildWorld } from '../src/render/world3d/mesh';

const args = process.argv.slice(2), id = args.find((a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--')) ?? 'range';
const rules = defaultRules as unknown as Rules, map = AUTHORED_MAPS[id];
const li = args.indexOf('--shapes'), language = li >= 0 && isShapeLanguage(args[li + 1]) ? args[li + 1] as ShapeLanguage : 'block';
if (li >= 0) args.splice(li, 2);
const e = authoredModel(map, rules), P = presentAuthored(map, e, rules, language);
const shape = { ...STYLE_PROFILES.lowpoly.shape, language, ...(language === 'concept' ? { irregularity: 1, strokeDensity: WEAR.ceiling } : {}) };
const si = args.indexOf('--shape');
if (si >= 0) { const [c, i, s] = args[si + 1].split(',').map(Number); Object.assign(shape, { chamfer: c, irregularity: i, strokeDensity: s }); }
const G = new GeoSink();
let partsMs = 0;
const t0 = performance.now();
const W = buildWorld(e.model, { normalMode: () => 'flat', creaseAngle: shape.creaseAngle, skins: P.skins, parts: (f) => { const a = performance.now(); const r = presentationParts(e.model, P, shape, f, G); partsMs = performance.now() - a; return r; } });
const ms = performance.now() - t0;
const byLayer: Record<string, number> = {};
for (const c of W.chunks) byLayer[c.layer] = (byLayer[c.layer] ?? 0) + c.indices.length / 3;
console.log(`${id}: shape ${JSON.stringify(shape)}`);
console.log(`presentation v${P.version}: ${P.skins.length} skins, ${P.dressing.instances.length} dressing, ${P.dressing.backdrop.length} backdrop, ${P.dressing.emitters.length} emitters, ${P.stations.filter((s) => s.state === 'inactive').length} inactive stations`);
console.log('builders (triangles):', Object.fromEntries(G.used));
console.log(`world build: ${W.stats.triangles} triangles in ${W.chunks.length} chunks, by layer ${JSON.stringify(byLayer)}; ${W.stats.vertices} vertices`);
console.log(`cost: total ${ms.toFixed(1)} ms = field ${W.stats.ms.field.toFixed(1)}, builders ${W.stats.ms.parts.toFixed(1)} (the builders alone ${partsMs.toFixed(1)}), normals ${W.stats.ms.normals.toFixed(1)}, bakes ${W.stats.ms.bake.toFixed(1)}`);
const strokes = W.chunks.filter((c) => c.variant === 'stroke').reduce((n, c) => n + c.indices.length / 3, 0);
const backdrop = byLayer.backdrop ?? 0;
console.log(`dressing instances by archetype: ${JSON.stringify([...P.dressing.instances, ...P.dressing.backdrop].reduce<Record<string, number>>((a, d) => ({ ...a, [d.archetype]: (a[d.archetype] ?? 0) + 1 }), {}))}`);
console.log(`budgets: backdrop ${backdrop} / ${RENDER_BUDGET.backdrop.triangles}, strokes ${strokes} / ${RENDER_BUDGET.strokes.triangles}, structure+gameplay ${byLayer.world ?? 0} / ${rules.gen.budgets.renderTris}, dressing ${byLayer.dressing ?? 0} / 250000`);
