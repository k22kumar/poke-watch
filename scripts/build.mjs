// Build: bundles src/main.ts and inlines it into dist/index.html, which holds only code (and the UI font and icons).
// The Pokémon art is written beside it as dist/art/ (scripts/lib/artfiles.mjs), the music as dist/music/, the Rapier
// wasm as dist/physics/ (scripts/lib/rapierwasm.mjs) the recast-navigation wasm as dist/nav/ (scripts/lib/navwasm.mjs) and three.js with the 3D scene as dist/three/ (scripts/lib/threebundle.mjs, loaded only with ?render=three); the page fetches them (docs/ROADMAP.md "Item 3: A1 plan"). The build fails when dist/index.html is over PAGE_BUDGET.
// `--out <dir>` writes there instead of dist/ (a private build for captures while other sessions use dist/: CLAUDE.md
// "Parallel sessions").
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { tsImport } from 'tsx/esm/api';
import { writeArt } from './lib/artfiles.mjs';
import { writeEnvArt } from './lib/envfiles.mjs';
import { hudFontCss, menuFontCss } from './lib/fonts.mjs';
import { rapierWasm } from './lib/rapierwasm.mjs';
import { navWasm } from './lib/navwasm.mjs';
import { diskOutput } from './lib/output.mjs';
import { assertNoLab, assertNoThree, buildThree, withoutLab } from './lib/threebundle.mjs';

/** dist/index.html's size budget (bytes): the page is code; art and music are side files */
const PAGE_BUDGET = 3_000_000;

const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'dist';
// a file that is already there with the same bytes is not written again (task QM3)
const { write, prune } = diskOutput(OUT);
// the game's art files first: the bundle is built with their names
const art = await writeArt(path.join(OUT, 'art'), undefined, write);
console.log(`${path.join(OUT, 'art')}/ ${art.files} files, ${(art.bytes / 1024).toFixed(0)} KB`);
// the three.js side file first: the page is built with its name
// the environment art's files (task EA2b) go under dist/art/env/; the side file is built with their names
const env = writeEnvArt(OUT, undefined, write);
console.log(`${path.join(OUT, 'art/env')}/ ${env.files} files, ${(env.bytes / 1024).toFixed(1)} KB`);
const three = await buildThree(OUT, { minify: !process.argv.includes('--dev'), define: { __ENV_ART__: JSON.stringify(env.manifest) }, write });
console.log(`${path.join(OUT, three.url)} ${(three.bytes / 1024).toFixed(0)} KB (three.js ${(three.three / 1024).toFixed(0)} KB)`);
const out = await esbuild.build({
  entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'es2022', minify: !process.argv.includes('--dev'), write: false, sourcemap: false, legalComments: 'none',
  // the music is fetched from dist/music/ (content-hashed names)
  loader: { '.mp3': 'file' }, outdir: OUT, assetNames: 'music/[name].[hash]', publicPath: '.',
  // the balance rule file ships inside the page (task BR, docs/BALANCE_RULES.md); only `npm run dev` reloads it live
  define: { __ART__: JSON.stringify({ manifest: art.manifest, heroes: art.heroes }), __THREE_URL__: JSON.stringify(three.url), __BALANCE__: JSON.stringify(fs.readFileSync('content/balance.txt', 'utf8')), __BALANCE_LIVE__: 'false', __LAB__: 'false' },
  metafile: true,
  // the Rapier wasm is fetched from dist/physics/ (content-hashed name; src/physics/web.ts)
  // the recast-navigation wasm is fetched from dist/nav/ (content-hashed name; src/nav/web.ts)
  plugins: [rapierWasm(OUT, write), navWasm(OUT, write), withoutLab],
});
assertNoThree(out.metafile);
const js = out.outputFiles.find((f) => f.path.endsWith('.js')).text;
assertNoLab(out.metafile, js);
for (const f of out.outputFiles) if (!f.path.endsWith('.js')) write(f.path, f.contents);
const tpl = fs.readFileSync('index.html', 'utf8');
// the letters ship inside the page (SIL OFL, content/fonts/)
const css = menuFontCss() + hudFontCss() + fs.readFileSync('src/ui/style.css', 'utf8');
const html = tpl.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js.replace(/<\/script/g, '<\\/script'));
write(path.join(OUT, 'index.html'), html);
// what an earlier build left in the build's own folders, now that the page names this one's files
prune(['art', 'music', 'nav', 'physics', 'three']);
const size = Buffer.byteLength(html);
console.log(path.join(OUT, 'index.html'), (size / 1024).toFixed(0) + ' KB');
// no single-file variant (owner, 2026-11-22): a page that fetches its art cannot be one file
fs.rmSync(path.join(OUT, 'poke-watch-artifact.html'), { force: true });
// which balance rules are on (task DA1): information only, never a failure
try {
  const { balanceNotice } = await tsImport('./lib/balancenotice.ts', import.meta.url);
  for (const l of balanceNotice(process.cwd())) console.log(l);
} catch (e) { console.log(`balance rules: the notice could not be made (${e.message})`); }
if (size > PAGE_BUDGET) {
  console.error(`${path.join(OUT, 'index.html')} is ${(size / 1e6).toFixed(2)} MB, over the ${PAGE_BUDGET / 1e6} MB budget: art, music and other data belong in side files (docs/ROADMAP.md "Item 3: A1 plan")`);
  process.exit(1);
}
