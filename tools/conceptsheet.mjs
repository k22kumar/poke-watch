// The concept sheet's contact sheets (task G1c; docs/looksheet/2026-12-02-concept): pages that put the frames
// tools/range3d.mjs captured side by side, and a picture of each page.
//   contact    each d-concept frame beside the nearest picture of the owner's concept art (docs/reference/range-concept)
//   variants   every pose (rows) in the four variants (columns)
//   species    every pose (rows) of d-concept with Tynamo, Charmander and Hariyama (columns)
//   variables  each named variable on d-concept: without and with
// It writes <name>.html (open it in a browser: the frames are linked, not copied) and <name>.jpg into the sheet's folder.
// usage: node tools/conceptsheet.mjs <sheet dir>
import { chromium } from 'playwright';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? 'docs/looksheet/2026-12-02-concept');
const REF = '../../reference/range-concept';
const POSES = [
  ['cover-rocks', 'the cover rocks', '01-rock-sheet.jpg'],
  ['terrace', 'the terrace', '10-basin-streams-and-dams.jpg'],
  ['waiting-flight', 'the south waiting stations', '06-terraces-and-ruins.jpg'],
  ['pond', 'the pond', '04-pool-and-waterfall.jpg'],
  ['spawn-north', 'the spawn, looking at the firing field', '05-central-clearing.jpg'],
  ['backdrop', 'toward the backdrop', '09-den-dam-and-waterfall.jpg'],
];
const VARIANTS = [['a-today', 'a-today: the control'], ['b-colour', 'b-colour: the new colours and light'], ['c-shape', 'c-shape: the new shapes and plants'], ['d-concept', 'd-concept: everything']];
const VARS = [
  ['the ink', 'd-concept-cover-rocks.jpg', 'with the ink (as picked)', 'd-concept-no-ink-cover-rocks.jpg', 'without the ink'],
  ['the water', 'd-concept-pond.jpg', 'opacity 0.78 (the owner\'s)', 'd-concept-art-water-pond.jpg', 'opacity 0.62 (the art\'s)'],
  ['worn ground', 'd-concept-spawn-north.jpg', 'with worn ground', 'd-concept-no-worn-spawn-north.jpg', 'without worn ground'],
  ['the key share', 'd-concept-spawn-north.jpg', 'key share 0.65 (the owner\'s)', 'd-concept-key-072-spawn-north.jpg', 'key share 0.72 (the art\'s)'],
  ['the canopy\'s shadow', 'd-concept-tree.jpg', 'the canopy casts a shadow', 'd-concept-no-canopy-shadow-tree.jpg', 'no canopy shadow'],
];

const page = (title, cols, body) => `<!doctype html><meta charset="utf-8"><title>${title}</title>
<style>body{margin:16px;background:#1d2026;color:#e8eaf0;font:15px/1.4 system-ui,sans-serif}h1{font-size:20px;margin:0 0 12px}
.g{display:grid;grid-template-columns:repeat(${cols},1fr);gap:8px;align-items:start}.g img{width:100%;display:block;border-radius:4px}
.h{font-weight:600;padding:4px 0}.c{color:#aab0c0;font-size:13px;padding:2px 0 8px}</style>
<h1>${title}</h1><div class="g">${body}</div>`;
const cell = (src, cap) => `<div><img src="${src}" alt="${cap}"><div class="c">${cap}</div></div>`;

const pages = {
  contact: page('The concept sheet: d-concept beside the concept art', 2,
    `<div class="h">d-concept (the range today, in the art's language)</div><div class="h">the nearest concept picture</div>` +
    POSES.map(([id, name, ref]) => cell(`d-concept-${id}.jpg`, name) + cell(`${REF}/${ref}`, `docs/reference/range-concept/${ref}`)).join('')),
  variants: page('The concept sheet: the four variants', 4,
    VARIANTS.map(([, name]) => `<div class="h">${name}</div>`).join('') + POSES.map(([id, name]) => VARIANTS.map(([v]) => cell(`${v}-${id}.jpg`, name)).join('')).join('')),
  species: page('The concept sheet: d-concept at three sizes', 3,
    ['Tynamo (the lowest eye)', 'Charmander', 'Hariyama'].map((n) => `<div class="h">${n}</div>`).join('') +
    POSES.map(([id, name]) => ['-tynamo', '', '-hariyama'].map((s) => cell(`d-concept-${id}${s}.jpg`, name)).join('')).join('')),
  variables: page('The concept sheet: the named variables on d-concept', 2,
    VARS.map(([name, a, an, b, bn]) => `<div class="h">${name}</div><div class="h">&nbsp;</div>` + cell(a, an) + cell(b, bn)).join('')),
};

const missing = [];
for (const html of Object.values(pages)) for (const m of html.matchAll(/src="([^"]+)"/g)) if (!existsSync(resolve(dir, m[1]))) missing.push(m[1]);
if (missing.length) { console.error(`missing frames:\n  ${[...new Set(missing)].join('\n  ')}`); process.exit(1); }

const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
for (const [name, html] of Object.entries(pages)) {
  writeFileSync(`${dir}/${name}.html`, html);
  const p = await b.newPage({ viewport: { width: name === 'variants' ? 2600 : 2000, height: 1200 }, deviceScaleFactor: 1 });
  await p.goto(`file://${dir}/${name}.html`);
  await p.waitForLoadState('networkidle');
  await p.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 80, fullPage: true });
  console.log(`${name}.html, ${name}.jpg`);
  await p.close();
}
await b.close();
