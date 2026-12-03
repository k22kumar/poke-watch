// EA1 spike: bundle the sample page (three from node_modules) into spike/ea1/out/, beside samples.html
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
mkdirSync('spike/ea1/out/blender', { recursive: true });
await build({ entryPoints: ['spike/ea1/samples.ts'], bundle: true, format: 'esm', outfile: 'spike/ea1/out/samples.js', target: 'es2022', logLevel: 'warning' });
writeFileSync('spike/ea1/out/samples.html', '<!doctype html><meta charset="utf-8"><title>EA1 samples</title><style>body{margin:0;background:#000}canvas{display:block}</style><canvas></canvas><script type="module" src="samples.js"></script>\n');
const art = process.argv[2];
if (art) for (const f of readdirSync(art)) if (/^charmander\.[0-9a-f]+\.png$/.test(f)) copyFileSync(`${art}/${f}`, 'spike/ea1/out/charmander.png');
try { for (const f of readdirSync('spike/ea1/blender/out')) copyFileSync(`spike/ea1/blender/out/${f}`, `spike/ea1/out/blender/${f}`); } catch { /* no Blender output yet */ }
console.log('spike/ea1/out/samples.html');
