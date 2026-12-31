// Dev server: rebuilds dist/index.html when a source file changes and serves dist/ at http://localhost:5173. The Pokémon
// art (dist/art/) is written once at start (restart after regenerating src/content/art.json); the music goes to
// dist/music/. Two things start a build: esbuild's watch, and a request for the page, which waits for it (or for the one
// already running). No other request builds, and a build that changes nothing writes nothing (task QM3).
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { writeArt } from './lib/artfiles.mjs';
import { devServer } from './lib/devserve.mjs';
import { writeEnvArt } from './lib/envfiles.mjs';
import { rapierWasm } from './lib/rapierwasm.mjs';
import { navWasm } from './lib/navwasm.mjs';
import { buildThree } from './lib/threebundle.mjs';
import { writeChanged } from './lib/writechanged.mjs';

const PORT = 5173;

const art = await writeArt('dist/art');
console.log(`dist/art/ ${art.files} files`);

const writeHtml = {
  name: 'write-html',
  setup(build) {
    // the template and the style sheet are not in the bundle, so the watch does not see them: the page's request does
    build.onEnd((res) => {
      if (res.errors.length) return;
      const js = res.outputFiles?.find((f) => f.path.endsWith('.js'))?.text ?? '';
      for (const f of res.outputFiles ?? []) if (!f.path.endsWith('.js')) writeChanged(f.path, f.contents);
      const tpl = fs.readFileSync('index.html', 'utf8');
      const css = fs.readFileSync('src/ui/style.css', 'utf8');
      const wrote = writeChanged('dist/index.html', tpl.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js.replace(/<\/script/g, '<\\/script')));
      if (wrote) console.log(`[${new Date().toLocaleTimeString()}] rebuilt dist/index.html`);
    });
  },
};

// the three.js side file (?render=three) is built once at start: restart the server after editing src/render/three
const env = writeEnvArt('dist');
const three = await buildThree('dist', { minify: false, sourcemap: true, define: { __ENV_ART__: JSON.stringify(env.manifest) } });
console.log(`dist/${three.url.slice(2)} built`);
// the balance rule file (task BR, docs/BALANCE_RULES.md): bundled as at start, and served as dist/balance.txt, copied on
// every save; the page reads the served copy once a second while its tab is shown and applies a change (its `reload` line
// says when). The watch also fires when the file is only read, so the copy is written only when its bytes changed
const BALANCE = 'content/balance.txt';
const copyBalance = () => { try { return writeChanged('dist/balance.txt', fs.readFileSync(BALANCE)); } catch (e) { console.warn(`balance rules: ${e.message}`); return false; } };
copyBalance();
fs.watchFile(BALANCE, { interval: 250 }, () => { if (copyBalance()) console.log(`[${new Date().toLocaleTimeString()}] ${BALANCE} saved: the page applies it within a second`); });
const ctx = await esbuild.context({ entryPoints: ['src/main.ts'], outdir: 'dist', bundle: true, loader: { '.mp3': 'file' }, assetNames: 'music/[name].[hash]', publicPath: '.', define: { __ART__: JSON.stringify({ manifest: art.manifest, heroes: art.heroes }), __THREE_URL__: JSON.stringify(three.url), __BALANCE__: JSON.stringify(fs.readFileSync(BALANCE, 'utf8')), __BALANCE_LIVE__: 'true' }, format: 'iife', target: 'es2022', write: false, sourcemap: 'inline', plugins: [rapierWasm('dist'), navWasm('dist'), writeHtml] });
await ctx.watch();
await new Promise((ok, fail) => { devServer('dist', () => ctx.rebuild()).once('error', fail).listen(PORT, '0.0.0.0', ok); });
console.log(`Poke-Watch dev server: http://localhost:${PORT}  (edit src/** and reload)`);
