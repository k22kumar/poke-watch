// EA1 spike: the minified size of three's glTF loader with three itself external (the game ships three as a side file)
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
const r = await build({ stdin: { contents: "export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';", resolveDir: process.cwd() }, bundle: true, minify: true, format: 'esm', write: false,
  plugins: [{ name: 'three-core-external', setup(b) { b.onResolve({ filter: /^three(\/webgpu)?$/ }, (a) => ({ path: a.path, external: true })); } }] });
const b = r.outputFiles[0].contents;
console.log(`GLTFLoader: ${b.length} B minified, ${gzipSync(b).length} B gzip`);
for (const f of ['rocks', 'root', 'tree']) { const g = readFileSync(`spike/ea1/blender/out/${f}.glb`); console.log(`${f}.glb: ${g.length} B, ${gzipSync(g).length} B gzip`); }
