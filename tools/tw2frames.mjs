// Task TW2's frames (docs/tasks/TW2.md item 8): the clean picture from the gameplay camera at pixel ratio 2, in capture
// mode (one sim step per frame), in Chrome's new headless mode on the real GPU. Run it on two builds (a reference build
// and this one) into two folders and compare the files by name. Exits 1 on a console error.
//   sky-*          the range's sky and the vignette (the camera pitched up a little)
//   prop-*         a range bush or tree between the camera and the Pokémon, at three distances (the see-through)
//   silhouette-*   the own Pokémon behind a wall (the dev slab ?sigwall=wall)
//   fx-*           every element's projectile and its two trail particles, held in a row in front of the camera (the
//                  effect sprites as the game draws them), and the bot's shots in flight (Charmander's Ember)
//   aa-*           a pixel Pokémon close up with each anti-aliasing option (?aa=, ignored by a build before TW2)
//   range          the range, no query
// usage: node tools/tw2frames.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--only <prefix>] [--dpr 2] [--headed]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [file0, out] = process.argv.slice(2);
if (!file0 || !out) { console.log('usage: node tools/tw2frames.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--only <prefix>] [--dpr 2] [--headed]'); process.exit(2); }
const opt = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const file = path.resolve(file0), backend = opt('--backend', 'webgpu'), only = opt('--only', ''), dpr = Number(opt('--dpr', '2')), headed = process.argv.includes('--headed');
fs.mkdirSync(out, { recursive: true });

// the elements' sprites (src/render/pixelart.ts ELEMENT_FX as of TW2; brawl's projectile was `impact` before it)
const ELEMENTS = {
  plain: ['star', 'star', 'dust'], blaze: ['fireball', 'flame', 'ember'], tide: ['bubble', 'drop', 'bubble'], bloom: ['leaf', 'leaf', 'petal'],
  volt: ['voltball', 'spark', 'spark'], frost: ['shard', 'snow', 'shard'], brawl: ['blow', 'dust', 'star'], venom: ['goo', 'gooDrop', 'goo'],
  quake: ['rockChunk', 'dust', 'rockChunk'], gale: ['wind', 'feather', 'wind'], mind: ['psi', 'star', 'psi'], hive: ['shard', 'leaf', 'dust'],
  stone: ['rockChunk', 'dust', 'rockChunk'], wisp: ['wisp', 'wisp', 'shadow'], wyrm: ['shadow', 'wisp', 'flame'], gloom: ['shadow', 'wisp', 'dust'],
  alloy: ['metal', 'star', 'metal'], fae: ['star', 'heart', 'petal'],
};

const b = await chromium.launch({ headless: !headed, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
const logs = [];
const open = async (query, species = 'charmander') => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
  p.on('pageerror', (e) => logs.push(String(e)));
  await p.goto(`file://${file}?capture=1&go=1&mode=range&species=${species}&backend=${backend}&${query}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
  return p;
};
const view = (p, at, look, pitch = 0) => p.evaluate(({ at, look, pitch }) => {
  const W = window.pokewatch, c = W.ctx, P = c.player;
  P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = c.world.height(at[0], at[1], 40); P.vx = P.vz = P.vy = 0; P.kx = P.kz = 0;
  W.renderer.snapCamera(c);
  W.renderer.look(-Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
}, { at, look, pitch });
const advance = (p, s) => p.evaluate((s) => window.pokewatch.advance(s, { frames: Math.round(s * 60) }), s);
const shot = async (p, name) => {
  if (only && !name.startsWith(only)) return;
  await p.waitForTimeout(80);
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log(`${out}/${name}.png`);
};
const want = (prefix) => !only || prefix.startsWith(only) || only.startsWith(prefix);

try {
  if (want('range')) { const p = await open(''); await advance(p, 1); await shot(p, 'range'); await p.close(); }
  if (want('sky')) { const p = await open(''); await advance(p, 0.5); await p.evaluate(() => window.pokewatch.renderer.look(0, 0.25)); await advance(p, 0.2); await shot(p, 'sky'); await p.close(); }
  if (want('prop')) {
    // the bush at (-12, 17.5) on the range (radius about 2.5 m): the Pokémon north of it, the camera looking north, so the
    // bush is between the lens and the Pokémon at three distances
    const p = await open('');
    for (const d of [1.4, 2.2, 3.2]) { await view(p, [-12, 17.5 + d], [-12, 40], 0.1); await advance(p, 0.5); await shot(p, `prop-${d}`); }
    await p.close();
  }
  if (want('silhouette')) {
    // the dev slab (?sigwall=wall, I2c's silhouette frames): a wall 0.8 m in front of the Pokémon, between it and the lens
    // (the rig keeps the lens clear of the test ground's real walls, so none stands between them in a still)
    const q = await open('sigwall=wall'); await advance(q, 0.5); await shot(q, 'silhouette-slab'); await q.close();
  }
  if (want('fx')) {
    const p = await open('');
    await advance(p, 0.5);
    // every element's projectile and its two trail particles, held still in two rows, 6 m and 8 m ahead of the lens
    await p.evaluate((E) => {
      const R = window.pokewatch.renderer, eye = R.cam3.eye, yaw = R.cam3.yaw;
      const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
      Object.values(E).forEach((k, i) => k.forEach((kind, j) => {
        // the particle queue skips anything within 5 m of the lens (render/pixelfx.ts), so the rows stand 6 m and 8 m out
        const col = (i % 9) - 4, row = Math.floor(i / 9), dist = 6 + row * 2, side = col * 1.05 * (dist / 6);
        const x = eye[0] + fx * dist + rx * side, z = eye[2] + fz * dist + rz * side, y = eye[1] + 0.35 + j * 0.75 + row * 1.9;
        R.px.spawn(kind, x, y, z, 0, 0, 0, 60, j === 0 ? 1 : 0.8, 0, 0);
      }));
    }, ELEMENTS);
    await advance(p, 1 / 60);
    await shot(p, 'fx-rows');
    await p.close();
    // shots in flight: the bot plays Charmander for a while (it fires Ember at the targets)
    const q = await open('');
    await q.evaluate(() => window.pokewatch.advance(2.2, { frames: 132, bot: true }));
    await shot(q, 'fx-ember');
    await q.close();
  }
  if (want('aa')) for (const aa of ['off', 'fxaa', 'smaa', 'msaa']) { const p = await open(`aa=${aa}`); await advance(p, 1); await shot(p, `aa-${aa}`); await p.close(); }
} finally { await b.close(); }
if (logs.length) { console.log('console errors:\n  ' + [...new Set(logs)].slice(0, 20).join('\n  ')); process.exit(1); }
