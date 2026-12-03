// EA1 spike (never merged): gameplay-camera frames of the 3D range matched to the concept paintings' viewpoints, for
// a-today and d-concept, with the HUD hidden (the art is compared, not the HUD). Headless Chromium (channel chromium,
// real GPU; F175).
// usage: node tools/ea1cap.mjs <build>/index.html <out dir> [poses.json] [--variants a,d] [--query 'k=v'] [--hud]
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : d);
const hud = argv.includes('--hud') && argv.splice(argv.indexOf('--hud'), 1).length > 0;
const variants = opt('--variants', 'a,d').split(',');
const extra = opt('--query', '');
const backend = opt('--backend', 'webgpu');
const [file, out, posesFile] = argv;
mkdirSync(out, { recursive: true });

const VARIANT = { a: { id: 'a-today', q: '' }, d: { id: 'd-concept', q: 'look=concept' } };
/** a pose: stand at (x, z), look toward (tx, tz), extra pitch in degrees (+ looks down), species */
const POSES = posesFile ? JSON.parse(readFileSync(posesFile, 'utf8')) : [];

const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
const rows = [];
for (const vk of variants) {
  const v = VARIANT[vk] ?? { id: vk, q: vk };
  const bySpecies = new Map();
  for (const s of POSES) { const sp = s.species ?? 'charmander'; if (!bySpecies.has(sp)) bySpecies.set(sp, []); bySpecies.get(sp).push(s); }
  for (const [sp, poses] of bySpecies) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const logs = [];
    p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
    p.on('pageerror', (e) => logs.push(String(e)));
    await p.goto(`file://${file}?capture=1&mesh=range&go=1&mode=range&species=${sp}&backend=${backend}${v.q ? '&' + v.q : ''}${extra ? '&' + extra : ''}`);
    await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
    if (!hud) await p.addStyleTag({ content: 'body > *:not(canvas):not(#app) { visibility: hidden !important } #hud, .hud, [class*="hud"], [id*="hud"], [class*="console"], [id*="station"] { visibility: hidden !important }' });
    for (const s of poses) {
      await p.evaluate(({ at, look, pitch }) => {
        const W = window.pokewatch, c = W.ctx, P = c.player;
        const y = c.world.height(at[0], at[1], 40);
        P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
        W.renderer.snapCamera(c);
        const want = Math.atan2(look[0] - at[0], look[1] - at[1]);
        // pitch is absolute: degrees of the player's look above the neutral pitch (+ looks down)
        W.renderer.look(W.renderer.rig.yaw - want, (((pitch ?? 0) - W.renderer.rig.userPitch) * Math.PI) / 180);
      }, s);
      await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
      await p.waitForTimeout(120);
      const name = `${v.id}-${s.id}${sp === 'charmander' ? '' : '-' + sp}`;
      await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 85 });
      const r = await p.evaluate(() => { const t = window.pokewatchThree?.report?.(); const rig = window.pokewatch.renderer.rig; return { calls: t?.calls, triangles: t?.triangles, pitch: rig.viewPitch, fov: rig.fov }; });
      rows.push({ name, pose: s, ...r, logs: logs.splice(0) });
      console.log(name, JSON.stringify(r));
    }
    await p.close();
  }
}
await b.close();
writeFileSync(`${out}/report.json`, JSON.stringify(rows, null, 1));
