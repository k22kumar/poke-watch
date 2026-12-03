// Dev server: rebuilds dist/index.html on every change and serves it at http://localhost:5173. The Pokémon art
// (dist/art/) is written once at start (restart after regenerating src/content/art.json); the music goes to dist/music/.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { writeArt } from './lib/artfiles.mjs';
import { writeEnvArt } from './lib/envfiles.mjs';
import { rapierWasm } from './lib/rapierwasm.mjs';
import { navWasm } from './lib/navwasm.mjs';
import { buildThree } from './lib/threebundle.mjs';

const art = await writeArt('dist/art');
console.log(`dist/art/ ${art.files} files`);

const writeHtml = {
  name: 'write-html',
  setup(build) {
    build.onEnd((res) => {
      if (res.errors.length) return;
      const js = res.outputFiles?.find((f) => f.path.endsWith('.js'))?.text ?? '';
      for (const f of res.outputFiles ?? []) if (!f.path.endsWith('.js') && !fs.existsSync(f.path)) { fs.mkdirSync(path.dirname(f.path), { recursive: true }); fs.writeFileSync(f.path, f.contents); }
      const tpl = fs.readFileSync('index.html', 'utf8');
      const css = fs.readFileSync('src/ui/style.css', 'utf8');
      fs.mkdirSync('dist', { recursive: true });
      fs.writeFileSync('dist/index.html', tpl.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => js.replace(/<\/script/g, '<\\/script')));
      console.log(`[${new Date().toLocaleTimeString()}] rebuilt dist/index.html`);
    });
  },
};

// the three.js side file (?render=three) is built once at start: restart the server after editing src/render/three
const env = writeEnvArt('dist');
const three = await buildThree('dist', { minify: false, sourcemap: true, define: { __ENV_ART__: JSON.stringify(env.manifest) } });
console.log(`dist/${three.url.slice(2)} built`);
// the balance rule file (task BR, docs/BALANCE_RULES.md): bundled as at start, and served as dist/balance.txt, copied on
// every save; the page reads the served copy once a second and applies a change (its `reload` line says when)
const BALANCE = 'content/balance.txt';
const copyBalance = () => { try { fs.mkdirSync('dist', { recursive: true }); fs.copyFileSync(BALANCE, 'dist/balance.txt'); } catch (e) { console.warn(`balance rules: ${e.message}`); } };
copyBalance();
fs.watchFile(BALANCE, { interval: 250 }, () => { copyBalance(); console.log(`[${new Date().toLocaleTimeString()}] ${BALANCE} saved: the page applies it within a second`); });
const ctx = await esbuild.context({ entryPoints: ['src/main.ts'], outdir: 'dist', bundle: true, loader: { '.mp3': 'file' }, assetNames: 'music/[name].[hash]', publicPath: '.', define: { __ART__: JSON.stringify({ manifest: art.manifest, heroes: art.heroes }), __THREE_URL__: JSON.stringify(three.url), __BALANCE__: JSON.stringify(fs.readFileSync(BALANCE, 'utf8')), __BALANCE_LIVE__: 'true' }, format: 'iife', target: 'es2022', write: false, sourcemap: 'inline', plugins: [rapierWasm('dist'), navWasm('dist'), writeHtml] });
await ctx.watch();
const { port } = await ctx.serve({ servedir: 'dist', port: 5173 });
console.log(`Poke-Watch dev server: http://localhost:${port}  (edit src/** and reload)`);
