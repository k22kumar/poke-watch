// The deploy (.github/workflows/deploy.yml): the live site gets the whole build, every side file the page fetches.
// Until 2026-12-03 the stage step listed the side folders one by one and missed dist/three, so the 3D view
// (?mesh=range, ?render=three) never started on the live site: "the three.js side file did not load".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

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
