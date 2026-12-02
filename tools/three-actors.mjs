// I2b's look at actors, effects and the 3D rig under ?render=three (docs/RENDER3D.md "Actors and effects"): a few seeded
// scenes on the training range, each a capture of the 3D canvas and the HUD over it, with the page's counts of what
// the scene drew (window.pokewatchThree.report()). Chrome's new headless mode on the real GPU (no window;
// --headed shows it), as tools/three-signal.mjs.
// usage: node tools/three-actors.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--query 'k=v&…'] [--headed] [filter]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : d);
const backend = opt('--backend', 'webgpu'), extra = opt('--query', '');
const headed = argv.includes('--headed') && argv.splice(argv.indexOf('--headed'), 1).length > 0;
const [file, out, filter] = argv;
mkdirSync(out, { recursive: true });

// each scene: species, the steps (pokewatch calls, as strings: tsx-free), then a capture
const SCENES = [
  { id: 'idle', species: 'charmander', steps: ['advance(1, { frames: 60 })'] },
  { id: 'fight', species: 'charmander', steps: [
    "spawn('rattata', 0, -6)", "spawn('caterpie', 3, -9)", "spawn('zubat', -3, -8)", 'advance(0.6, { frames: 36 })',
    'advance(1.2, { frames: 72, input: { btn: 16, press: 16 } })'] },
  { id: 'crowd', species: 'charmander', steps: [
    ...Array.from({ length: 24 }, (_, k) => `spawn('${['rattata', 'caterpie', 'geodude', 'zubat'][k % 4]}', ${Math.round(Math.cos(k) * (5 + k % 7))}, ${Math.round(-4 - Math.abs(Math.sin(k)) * (6 + k % 5))})`),
    'advance(2, { frames: 120, input: { btn: 16, press: 16 } })'] },
  { id: 'lookdown', species: 'charmander', steps: ['renderer.look(0, 0.5)', 'advance(0.5, { frames: 30 })'] },
  { id: 'lookup', species: 'charmander', steps: ['renderer.look(0, -0.35)', 'advance(0.5, { frames: 30 })'] },
  { id: 'tynamo', species: 'tynamo', steps: ['advance(1, { frames: 60 })'] },
  { id: 'hariyama', species: 'hariyama', steps: ['advance(1, { frames: 60 })'] },
  { id: 'turn', species: 'charmander', steps: ['renderer.look(1.6, 0)', 'advance(0.8, { frames: 48 })'] },
];

const b = await chromium.launch({ headless: !headed, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
const rows = [];
for (const s of SCENES) {
  if (filter && !s.id.includes(filter)) continue;
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const logs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
  p.on('pageerror', (e) => logs.push(String(e)));
  await p.goto(`file://${file}?capture=1&render=three&go=1&mode=range&species=${s.species}&backend=${backend}${extra ? '&' + extra : ''}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading, null, { timeout: 90000 });
  for (const st of s.steps) {
    await p.evaluate(`window.pokewatch.${st}`);
    await p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
  }
  await p.waitForTimeout(80);
  await p.screenshot({ path: `${out}/${s.id}.png` });
  const r = await p.evaluate(() => {
    const R = window.pokewatch.renderer, f = R.frame3, rig = R.rig;
    return {
      three: window.pokewatchThree.report(),
      lists: f ? { sprites: [...f.sprites].map(([k, v]) => `${k}:${v.count}`).join(' '), xray: !!f.xray, decals: f.decals.count, top: f.decalsTop.count, fx: f.fx.count, glows: f.glows.count, ribbons: f.ribbons.count } : null,
      rig: { eye: rig.eye.map((v) => +v.toFixed(2)), origin: rig.origin?.map((v) => +v.toFixed(2)), back: +rig.boomUsed.toFixed(2), shoulder: +rig.shoulderUsed.toFixed(2), gap: +rig.lensGap.toFixed(2), pitch: +(rig.viewPitch * 57.3).toFixed(1) },
    };
  });
  rows.push({ id: s.id, ...r, logs });
  console.log(`${s.id.padEnd(9)} calls ${r.three.calls} tris ${r.three.triangles} actors ${r.three.creaturesDrawn} lists ${JSON.stringify(r.lists)} rig ${JSON.stringify(r.rig)}${logs.length ? '\n   ' + logs.slice(0, 4).join('\n   ') : ''}`);
  await p.close();
}
await b.close();
writeFileSync(`${out}/report.json`, JSON.stringify(rows, null, 1));
