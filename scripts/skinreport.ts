// The skin list's coverage on an authored map (task G1b): how many pieces of each kind, and what share of the render
// chunks' triangles the skins name (every triangle but terrain patches and liquids should be someone's).
// npx tsx scripts/skinreport.ts [map]
import { authoredModel } from '../src/world/gen';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { defaultRules, type Rules } from '../src/rules/defaults';

const id = process.argv[2] ?? 'range';
const e = authoredModel(AUTHORED_MAPS[id], defaultRules as unknown as Rules);
const kinds: Record<string, number> = {};
let skinned = 0;
for (const s of e.skins) { kinds[s.kind] = (kinds[s.kind] ?? 0) + 1; for (const f of s.faces) skinned += f[2]; }
let all = 0, liquid = 0;
for (const c of e.model.surfaces) { all += c.indices.length / 3; if (c.material === 'liquid') liquid += c.indices.length / 3; }
console.log(`${id}: ${e.skins.length} skins`, kinds);
console.log(`render triangles ${all}: skinned ${skinned}, liquid ${liquid}, terrain patches and the rest ${all - skinned - liquid}`);
console.log('archetypes', [...new Set(e.skins.map((s) => s.archetype).filter(Boolean))].join(', '));
