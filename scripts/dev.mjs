// Dev server: rebuilds the page when a source file changes and serves it at http://localhost:5173, laid out as
// scripts/build.mjs lays out dist/. All of it is kept in memory: the server writes no file, and `npm run build` beside it
// touches nothing it serves (task QM3). The Pokémon art is made once at start (restart after regenerating
// src/content/art.json). Two things start a build: esbuild's watch, and a request for the page, which waits for it (or for
// the one already running). No other request builds.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { writeArt } from './lib/artfiles.mjs';
import { devServer } from './lib/devserve.mjs';
import { writeEnvArt } from './lib/envfiles.mjs';
import { hudFontCss } from './lib/fonts.mjs';
import { TRY_FILE, readTryFile } from './lib/labfile.mjs';
import { rapierWasm } from './lib/rapierwasm.mjs';
import { navWasm } from './lib/navwasm.mjs';
import { memoryOutput } from './lib/output.mjs';
import { buildThree } from './lib/threebundle.mjs';

/** DEV_PORT: another port (0: a free one), for a second server or a test */
const PORT = Number(process.env.DEV_PORT ?? 5173);
const files = memoryOutput('dist'), { write } = files;

const art = await writeArt('dist/art', undefined, write);
console.log(`art/ ${art.files} files`);

const pageHtml = {
  name: 'page-html',
  setup(build) {
    // the template and the style sheet are not in the bundle, so the watch does not see them: the page's request does
    build.onEnd((res) => {
      if (res.errors.length) return;
      const js = res.outputFiles?.find((f) => f.path.endsWith('.js'))?.text ?? '';
      for (const f of res.outputFiles ?? []) if (!f.path.endsWith('.js')) write(f.path, f.contents);
      const tpl = fs.readFileSync('index.html', 'utf8');
      const css = hudFontCss() + fs.readFileSync('src/ui/style.css', 'utf8');
      const changed = write('dist/index.html', tpl.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js.replace(/<\/script/g, '<\\/script')));
      if (changed) console.log(`[${new Date().toLocaleTimeString()}] rebuilt the page`);
    });
  },
};

// the three.js side file (?render=three) is built once at start: restart the server after editing src/render/three
const env = writeEnvArt('dist', undefined, write);
const three = await buildThree('dist', { minify: false, sourcemap: true, define: { __ENV_ART__: JSON.stringify(env.manifest) }, write });
console.log(`${three.url.slice(2)} built`);
// the balance rule file (task BR, docs/BALANCE_RULES.md): bundled as at start, and served as balance.txt, read again on
// every save; the page reads the served copy once a second while its tab is shown and applies a change (its `reload` line
// says when). The watch also fires on a save of the same bytes: that changes nothing
const BALANCE = 'content/balance.txt';
const copyBalance = () => { try { return write('dist/balance.txt', fs.readFileSync(BALANCE)); } catch (e) { console.warn(`balance rules: ${e.message}`); return false; } };
copyBalance();
fs.watchFile(BALANCE, { interval: 250 }, () => { if (copyBalance()) console.log(`[${new Date().toLocaleTimeString()}] ${BALANCE} saved: the page applies it within a second`); });
// the move lab's try file (task ML, docs/LAB.md): served with its first mistake in the language, read again on every save. There may be none
const serveTry = async () => { const t = await readTryFile(); return write('dist/lab-try.json', JSON.stringify(t)) && (t.error || t.text) ? `${TRY_FILE} ${t.error ? `has a mistake, ${t.error}` : 'read: the page plays it within a second'}` : ''; };
await serveTry();
fs.watchFile(TRY_FILE, { interval: 250 }, async () => { const said = await serveTry(); if (said) console.log(`[${new Date().toLocaleTimeString()}] ${said}`); });
const ctx = await esbuild.context({ entryPoints: ['src/main.ts'], outdir: 'dist', bundle: true, loader: { '.mp3': 'file' }, assetNames: 'music/[name].[hash]', publicPath: '.', define: { __ART__: JSON.stringify({ manifest: art.manifest, heroes: art.heroes }), __THREE_URL__: JSON.stringify(three.url), __BALANCE__: JSON.stringify(fs.readFileSync(BALANCE, 'utf8')), __BALANCE_LIVE__: 'true', __LAB__: 'true' }, format: 'iife', target: 'es2022', write: false, sourcemap: 'inline', plugins: [rapierWasm('dist', write), navWasm('dist', write), pageHtml] });
await ctx.watch();
const server = devServer(files, () => ctx.rebuild());
await new Promise((ok, fail) => { server.once('error', fail).listen(PORT, '0.0.0.0', ok); });
console.log(`Poke-Watch dev server: http://localhost:${server.address().port}  (edit src/** and reload)`);
