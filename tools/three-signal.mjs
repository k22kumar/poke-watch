// The signal check of task I2a (docs/RENDER3D.md "Pass order"; WORLDGEN3D Q23 confirmed point 6): a signal's colour
// and luminance on screen do not change with a map's grade, fog or bloom. The page's ?signalcheck=1 draws signal cards
// (signal scene) and world cards of the same colour (world scene), 3 m and 100 m ahead of the lens; this reads the
// pixels at their centres in every variant on both backends. The signal cards must read the reference colour (sRGB
// 255, 102, 31) within ±2 in every variant; the world cards are printed to show the variants do bite.
// I2c: every signal kind the scene draws (rules/signals.ts) is drawn too, one mark each 5 m ahead of the lens; the pixel
// on each one's coloured stroke must read its side's team colour (the standard preset) within ±STROKE_TOL in the plain
// run, and the plain run's value within ±2 in every other variant.
// The own silhouette (I2c, F125): with a wall between the lens and the Pokémon (?sigwall=wall), the 60 × 60 px box
// around its sight point holds at least SIL_MIN pixels of the own colour or the light keyline tone, in every variant,
// within ±20 % of the plain run's count; with a fading prop instead (?sigwall=prop) it holds fewer than SIL_MAX_PROP.
// Task TW2 (D54 item 6): the silhouette is a smooth semi-transparent fill (its opacity a testing value), so the check
// sets the fill's opacity to 1 (pokewatch.picture.silhouette.opacity) and counts the fill's own colour.
// usage: node tools/three-signal.mjs <build dir>/index.html [--query 'k=v&…'] [--headed]   (Chrome's new headless mode on
// the real GPU: no window; --headed shows it; exits 1 on a failure). --query adds parameters to every run (a look-sheet
// variant, docs/looksheet).
import { chromium } from 'playwright';
import { decodePng } from '../scripts/lib/png.mjs';

const argv = process.argv.slice(2);
const extra = argv.includes('--query') ? '&' + argv[argv.indexOf('--query') + 1] : '';
const [file] = argv;
const REF = [255, 102, 31], TOL = 2, STROKE_TOL = 6;
// the standard preset's main colours (src/rules/teamcolours.ts PRESETS.standard, NEUTRAL)
const SIDE = { own: [0x8c, 0xf2, 0xff], hostile: [0xff, 0x38, 0x38], neutral: [0xff, 0xd2, 0x3a] };
const KIND_SIDE = { 'own-marker': 'own', 'own-coat': 'own', guard: 'own', 'own-telegraph': 'own', telegraph: 'hostile', incoming: 'hostile', raider: 'hostile', objective: 'neutral', 'hazard-warning': 'neutral' };
const plain = {};
const SIL_MIN = 300, SIL_MAX_PROP = 30, LIGHT = [245, 247, 255];
const silCount = (img, at) => { let n = 0; for (let y = at[1] - 30; y < at[1] + 30; y++) for (let x = at[0] - 30; x < at[0] + 30; x++) { if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue; const k = (y * img.width + x) * 4, c = [img.data[k], img.data[k + 1], img.data[k + 2]]; if ([SIDE.own, LIGHT].some((w) => c.every((v, i) => Math.abs(v - w[i]) <= 6))) n++; } return n; };
const silPlain = {};
const VARIANTS = [
  ['plain', ''],
  ['grade', '&grade=0.12,1.6,0.7,0.3'],
  ['night fog', '&tod=22'],
  ['bloom', '&bloom=2.5'],
  ['all', '&grade=-0.1,0.6,1.4,1.8&tod=22&bloom=2.5&ink=1'],
];
const b = await chromium.launch({ headless: !argv.includes('--headed'), channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
let fails = 0;
for (const backend of ['webgpu', 'webgl']) for (const [name, q] of VARIANTS) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await p.goto(`file://${file}?capture=1&signalcheck=1&go=1&mode=range&species=charmander&backend=${backend}${extra}${q}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading, null, { timeout: 90000 });
  // hide everything but the 3D canvas (the HUD, the 2D overlay), so the shot holds only the scene
  await p.evaluate(() => { window.pokewatch.advance(0.5, { frames: 30 }); for (const el of document.querySelectorAll('body *')) el.style.visibility = el.id === 'scene3d' ? 'visible' : 'hidden'; });
  await p.waitForTimeout(100);
  const pts = await p.evaluate(() => window.pokewatchThree.probe());
  const actual = await p.evaluate(() => window.pokewatchThree.backend);
  const img = decodePng(await p.screenshot());
  const px = ([x, y]) => { const k = (y * img.width + x) * 4; return [img.data[k], img.data[k + 1], img.data[k + 2]]; };
  const got = pts.map(px);
  const ok = got.slice(0, 2).every((c) => c.every((v, i) => Math.abs(v - REF[i]) <= TOL));
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${actual.padEnd(34)} ${name.padEnd(10)} signal near ${got[0]} far ${got[1]}   world near ${got[2]} far ${got[3]}`);
  // every signal kind's stroke
  const kinds = await p.evaluate(() => window.pokewatch.renderer.signalProbe());
  const bad = [];
  for (const k of kinds) {
    const c = px([k.x, k.y]), key = backend + k.kind;
    if (name === 'plain') {
      plain[key] = c;
      const want = SIDE[KIND_SIDE[k.kind]];
      if (!want || !c.every((v, i) => Math.abs(v - want[i]) <= STROKE_TOL)) bad.push(`${k.kind} ${c} (want ${want})`);
    } else if (!plain[key] || !c.every((v, i) => Math.abs(v - plain[key][i]) <= TOL)) bad.push(`${k.kind} ${c} (plain ${plain[key]})`);
  }
  if (bad.length || kinds.length !== Object.keys(KIND_SIDE).length) fails++;
  console.log(`${bad.length || kinds.length !== Object.keys(KIND_SIDE).length ? 'FAIL' : 'ok  '} ${''.padEnd(34)} ${name.padEnd(10)} ${kinds.length} signal kinds${bad.length ? ': ' + bad.join('; ') : ''}`);
  await p.close();
  // the own silhouette behind a wall (every variant), and behind a dissolving prop (plain)
  for (const w of name === 'plain' ? ['wall', 'prop'] : ['wall']) {
    const s = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    await s.goto(`file://${file}?capture=1&sigwall=${w}&go=1&mode=range&species=charmander&backend=${backend}${extra}${q}`);
    await s.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading, null, { timeout: 90000 });
    await s.evaluate(() => { if (window.pokewatch.picture) window.pokewatch.picture.silhouette.opacity = 1; window.pokewatch.advance(0.5, { frames: 30 }); for (const el of document.querySelectorAll('body *')) el.style.visibility = el.id === 'scene3d' ? 'visible' : 'hidden'; });
    await s.waitForTimeout(100);
    const at = await s.evaluate(() => window.pokewatch.renderer.subjectProbe());
    const n = at ? silCount(decodePng(await s.screenshot()), at) : -1, key = backend + w;
    let ok;
    if (w === 'prop') ok = n >= 0 && n < SIL_MAX_PROP;
    else if (name === 'plain') { silPlain[key] = n; ok = n >= SIL_MIN; }
    else ok = n >= SIL_MIN && Math.abs(n - silPlain[key]) <= 0.2 * silPlain[key];
    if (!ok) fails++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${''.padEnd(34)} ${name.padEnd(10)} silhouette behind a ${w}: ${n} pixels${w === 'wall' && name !== 'plain' ? ` (plain ${silPlain[key]})` : ''}`);
    await s.close();
  }
}
await b.close();
process.exit(fails ? 1 : 0);
