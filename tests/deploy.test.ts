// The deploy (.github/workflows/deploy.yml): the live site gets the whole build, every side file the page fetches.
// Until 2026-12-03 the stage step listed the side folders one by one and missed dist/three, so the 3D view
// (?mesh=range, ?render=three) never started on the live site: "the three.js side file did not load".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as esbuild from 'esbuild';

const yml = fs.readFileSync('.github/workflows/deploy.yml', 'utf8');
const stage = (() => {
  const i = yml.indexOf('name: Stage site');
  assert.ok(i >= 0, 'deploy.yml has a "Stage site" step');
  const j = yml.indexOf('- uses:', i);
  return yml.slice(i, j < 0 ? undefined : j);
})();

test('deploy: the stage step copies the whole build, not a list of folders', () => {
  assert.match(stage, /^\s*cp -R dist site\s*$/m, 'the site is the whole of dist');
  assert.doesNotMatch(stage, /cp (-R )?dist\/\w/, 'no folder is copied one by one');
});

test('deploy: the stage step fails when the three.js file the page names is missing', () => {
  assert.match(stage, /grep -o 'three\/scene\\\.\[0-9a-f\]\*\\\.js' site\/index\.html/, 'it reads the file name from the page');
  assert.match(stage, /test -f "site\/\$three"/, 'it checks that file is on the site');
});

test('deploy: the build writes the three.js file where the page fetches it', () => {
  // scripts/build.mjs builds the side file into <out>/three/ and gives the page its name (scripts/lib/threebundle.mjs)
  const build = fs.readFileSync('scripts/build.mjs', 'utf8'), bundle = fs.readFileSync('scripts/lib/threebundle.mjs', 'utf8');
  assert.match(build, /buildThree\(OUT/, 'the build writes the three.js side file under its output folder');
  assert.match(bundle, /path\.join\(outDir, 'three'\)/, 'the side file goes in <out>/three/');
});

test('deploy: a checkout with a linked node_modules builds three.js once, as the deployed build does (F338)', async () => {
  const { threeWebgpu } = await import(new URL('../scripts/lib/threebundle.mjs', import.meta.url).href) as { threeWebgpu: esbuild.Plugin };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'three-link-')), was = process.cwd();
  try {
    fs.symlinkSync(fs.realpathSync('node_modules'), path.join(dir, 'node_modules'));
    process.chdir(dir);
    const r = await esbuild.build({ stdin: { contents: "import * as a from 'three'; import * as b from 'three/webgpu'; console.log(a, b);", resolveDir: dir }, bundle: true, write: false, metafile: true, plugins: [threeWebgpu], logLevel: 'silent' });
    assert.equal(Object.keys(r.metafile.inputs).filter((f) => f.endsWith('three.webgpu.js')).length, 1);
  } finally { process.chdir(was); fs.rmSync(dir, { recursive: true, force: true }); }
});
