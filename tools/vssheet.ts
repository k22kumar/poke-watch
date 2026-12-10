// The vegetation shadow sheet (task VS, docs/tasks/VS.md step 8; docs/looksheet/2026-12-04-vegshadow): the art bench in
// capture mode at fixed poses and through camera motions, for a reference setup (the first) and each candidate.
//   npx tsx tools/vssheet.ts <out dir> <name>=<build>/index.html[?query] … [--poses id,…] [--motion orbit,walk,pitch|none]
//     [--frames 48] [--backend webgl|webgpu] [--species charmander] [--hour h] [--ui-off]
// Chrome's new headless mode on the real GPU (no window), 1280 × 720.
//
// What it writes and measures:
// - fixed/<setup>-<pose>.png (measured) and .jpg (viewed); per pose and setup, against the reference's frame: `changed`,
//   the share of pixels whose largest channel difference is over 6, and `meanDiff`, the mean absolute difference (0–255).
//   Before the frames, the page's `Math.random` is reseeded, so the meadow's ambient petals fall the same in every setup
//   whatever the number of three.js objects it built (ROADMAP F215).
// - motion: per setup and motion, `frames` frames at 60 fps of camera motion with the sim still: `orbit` (45°/s about
//   the player), `walk` (4 m/s across the meadow), `pitch` (−20° to +30°). Each frame samples a lattice of ground points
//   (15 × 15 over ±18 m about the start, 2 cm over the ground) at their projected pixels; `unstable` is the mean share
//   of the points in view on both frames whose luminance changes by over 6 between consecutive frames. Fog, ink and
//   parallax move points in every setup alike, so the measure is read against the reference's: shadow flicker, shimmer
//   or a cascade seam sweeping across the ground raise it.
// - metrics.json (both), sheet.html and contact.jpg (the fixed frames side by side, the motion frames' first and last).
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
// @ts-expect-error the PNG reader is plain JavaScript
import { decodePng } from '../scripts/lib/png.mjs';

const argv = process.argv.slice(2);
const OPTS = ['--poses', '--motion', '--frames', '--backend', '--species', '--hour'];
const val = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
const [out, ...sets] = argv.filter((a, i) => !a.startsWith('--') && !OPTS.includes(argv[i - 1]));
if (!out || !sets.length) { console.error('usage: npx tsx tools/vssheet.ts <out dir> <name>=<build>/index.html[?query] … [options]'); process.exit(2); }
const SETS = sets.map((s) => { const [name, rest] = s.split(/=(.*)/s); const [file, query = ''] = rest.split('?'); return { name, file: path.resolve(file), query }; });
const backend = val('--backend') ?? 'webgl', species = val('--species') ?? 'charmander', FR = Number(val('--frames') ?? 48), hour = val('--hour');
const MOTIONS = (val('--motion') ?? 'orbit,walk,pitch').split(',').filter((m) => m && m !== 'none');
const uiOff = argv.includes('--ui-off');

type Pose = { id: string; at: [number, number]; look: [number, number]; pitch: number; reads: string };
/** the brief's fixed poses (src/rules/maps/artbench.ts poses of the same names) */
const ALL_POSES: Pose[] = [
  { id: 'meadow', at: [-6, 20], look: [8, 2], pitch: 10, reads: 'the meadow (b09-meadow)' },
  { id: 'pond', at: [6, 17], look: [20, 14], pitch: 4, reads: 'the pond (b04-pool-bank)' },
  { id: 'canopy', at: [9, 12], look: [14, 4], pitch: -6, reads: 'under a canopy (c-tree)' },
  { id: 'gt-side', at: [46, 12], look: [81, 14], pitch: -14, reads: 'the great tree\'s side (gt-edge)' },
  { id: 'shade', at: [-22, -2.5], look: [-25, -6], pitch: 6, reads: 'a Pokémon in shade, the terrace\'s (c-wall-foot)' },
  { id: 'edge', at: [40, 14], look: [64, 14], pitch: -8, reads: 'beyond the edge (e-edge)' },
  { id: 'far', at: [6, 10], look: [81, 14], pitch: -4, reads: 'far across the bench (gt-far): the shadow\'s distance' },
];
const only = val('--poses')?.split(',');
const POSES = ALL_POSES.filter((p) => !only || only.includes(p.id));
fs.mkdirSync(path.join(out, 'fixed'), { recursive: true });
fs.mkdirSync(path.join(out, 'motion'), { recursive: true });

const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });

async function open(set: (typeof SETS)[number]): Promise<Page> {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('pageerror', String(e)));
  const q = [`capture=1`, 'mesh=artbench', 'go=1', 'mode=range', `species=${species}`, `backend=${backend}`, hour ? `tod=${hour}` : '', set.query].filter(Boolean).join('&');
  await p.goto(`file://${set.file}?${q}`);
  await p.waitForFunction(() => (window as any).pokewatch?.ready && !(window as any).pokewatch.loading && (window as any).pokewatch.ctx, null, { timeout: 120000 });
  await p.evaluate('window.pokewatch.advance(0.2, { frames: 12 })');
  await p.waitForFunction(() => (window as any).pokewatchThree?.report?.().envProps, null, { timeout: 60000 });
  // the vegetation is built: from here the random stream is the same in every setup, and the petals spawned before it
  // (5 s of life) fall out before the first pose
  await p.evaluate(() => { let s = 0x2545f491; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await p.evaluate('window.pokewatch.advance(5.5, { frames: 330 })');
  // --ui-off: only the 3D canvas is captured. The page's panels (the map's name banner, the screen-edge band) run on the
  // wall clock, not the sim's, so they differ between runs of the same build
  if (uiOff) {
    await p.evaluate(() => {
      const big = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      big?.setAttribute('data-vs-scene', '');
    });
    await p.addStyleTag({ content: '*, *::before, *::after { visibility: hidden !important; } canvas[data-vs-scene] { visibility: visible !important; }' });
  }
  return p;
}

async function pose(p: Page, at: number[], look: number[], pitch: number) {
  await p.evaluate(({ at, look, pitch }) => {
    const W = (window as any).pokewatch, c = W.ctx, P = c.player;
    const y = c.world.height(at[0], at[1], 40);
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
    // the same random stream in every setup from here (F215: three.js draws object ids from it)
    let s = 0x2545f491; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, { at, look, pitch: (pitch * Math.PI) / 180 });
  await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
  await p.waitForFunction(() => !(window as any).pokewatch.loading, null, { timeout: 60000 });
}

const png = async (p: Page) => decodePng(await p.screenshot({ type: 'png' })) as { width: number; height: number; data: Uint8Array };
const lum = (d: Uint8Array, o: number) => 0.2126 * d[o] + 0.7152 * d[o + 1] + 0.0722 * d[o + 2];

const metrics: Record<string, any> = { fixed: {}, motion: {}, sets: SETS.map((s) => ({ name: s.name, query: s.query })) };
const refFrames = new Map<string, { width: number; height: number; data: Uint8Array }>();
for (const set of SETS) {
  const p = await open(set);
  for (const P of POSES) {
    await pose(p, P.at, P.look, P.pitch);
    const buf = await p.screenshot({ type: 'png' });
    fs.writeFileSync(path.join(out, 'fixed', `${set.name}-${P.id}.png`), buf);
    fs.writeFileSync(path.join(out, 'fixed', `${set.name}-${P.id}.jpg`), await p.screenshot({ type: 'jpeg', quality: 84 }));
    const img = decodePng(buf) as { width: number; height: number; data: Uint8Array };
    const ref = refFrames.get(P.id);
    let changed = 0, sum = 0;
    if (ref) {
      for (let i = 0; i < img.data.length; i += 4) {
        const d = Math.max(Math.abs(img.data[i] - ref.data[i]), Math.abs(img.data[i + 1] - ref.data[i + 1]), Math.abs(img.data[i + 2] - ref.data[i + 2]));
        if (d > 6) changed++;
        sum += (Math.abs(img.data[i] - ref.data[i]) + Math.abs(img.data[i + 1] - ref.data[i + 1]) + Math.abs(img.data[i + 2] - ref.data[i + 2])) / 3;
      }
    } else refFrames.set(P.id, img);
    const n = img.data.length / 4, r = await p.evaluate(() => (window as any).pokewatchThree.report());
    (metrics.fixed[P.id] ??= {})[set.name] = { changed: Math.round((changed / n) * 1e5) / 1e5, meanDiff: Math.round((sum / n) * 1000) / 1000, sunShadow: r.sunShadow };
    console.log(`vssheet: fixed ${set.name} ${P.id}${ref ? ` changed ${(100 * changed / n).toFixed(3)} %` : ' (reference)'}`);
  }
  // the motions start from the meadow pose; the sim stays still (no advance of its clock beyond one frame a frame)
  // a build from before VS has no camera on its view (no world points to project): fixed frames only
  const hasCamera = await p.evaluate(() => !!(window as any).pokewatchThree.camera);
  if (!hasCamera && MOTIONS.length) console.log(`vssheet: ${set.name} has no camera on its view: no motion`);
  for (const M of hasCamera ? MOTIONS : []) {
    await pose(p, ALL_POSES[0].at, ALL_POSES[0].look, ALL_POSES[0].pitch);
    const grid: number[][] = await p.evaluate(({ at }) => {
      const c = (window as any).pokewatch.ctx, pts: number[][] = [];
      for (let i = 0; i < 15; i++) for (let j = 0; j < 15; j++) { const x = at[0] - 18 + (36 * i) / 14, z = at[1] - 18 + (36 * j) / 14; pts.push([x, c.world.height(x, z, 40) + 0.02, z]); }
      return pts;
    }, { at: ALL_POSES[0].at });
    let prev: (number | null)[] | null = null, unstableSum = 0, pairs = 0;
    for (let f = 0; f < FR; f++) {
      await p.evaluate(({ M, f, FR, start }) => {
        const W = (window as any).pokewatch, c = W.ctx, P = c.player;
        if (M === 'orbit') W.renderer.look(-(Math.PI / 4) / 60, 0);
        if (M === 'pitch') W.renderer.look(0, (50 * Math.PI / 180) / FR * (f === 0 ? -0.4 * FR : 1));
        if (M === 'walk') { const x = start[0] + (4 / 60) * f * 0.62, z = start[1] - (4 / 60) * f * 0.78; P.x = P.px = x; P.z = P.pz = z; P.y = P.py = c.world.height(x, z, 40); }
        W.advance(1 / 60, { frames: 1 });
      }, { M, f, FR, start: ALL_POSES[0].at });
      const scr: (number[] | null)[] = await p.evaluate((grid) => {
        const T = (window as any).pokewatchThree, cam = T.camera, V = T.scene.position.constructor;
        cam.updateMatrixWorld();
        return grid.map(([x, y, z]: number[]) => { const v = new V(x, y, z).project(cam); return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 ? [Math.round((v.x * 0.5 + 0.5) * 1280), Math.round((-v.y * 0.5 + 0.5) * 720)] : null; });
      }, grid);
      const img = await png(p);
      const L = scr.map((s) => (s && s[0] >= 0 && s[0] < img.width && s[1] >= 0 && s[1] < img.height ? lum(img.data, (s[1] * img.width + s[0]) * 4) : null));
      if (prev) {
        let both = 0, moved = 0;
        for (let k = 0; k < L.length; k++) if (L[k] !== null && prev[k] !== null) { both++; if (Math.abs((L[k] as number) - (prev[k] as number)) > 6) moved++; }
        if (both) { unstableSum += moved / both; pairs++; }
      }
      prev = L;
      if (f === 0 || f === FR - 1) fs.writeFileSync(path.join(out, 'motion', `${set.name}-${M}-${f === 0 ? 'first' : 'last'}.jpg`), await p.screenshot({ type: 'jpeg', quality: 80 }));
    }
    (metrics.motion[M] ??= {})[set.name] = { unstable: Math.round((unstableSum / Math.max(1, pairs)) * 1e4) / 1e4, pairs };
    console.log(`vssheet: motion ${set.name} ${M} unstable ${(100 * unstableSum / Math.max(1, pairs)).toFixed(2)} %`);
  }
  await p.close();
}
fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(metrics, null, 1));

const cell = (src: string, cap: string) => `<figure><img src="${src}"><figcaption>${cap}</figcaption></figure>`;
const rows = POSES.map((P) => `<h2>${P.id}: ${P.reads}</h2><div class="row">${SETS.map((s, i) => cell(`fixed/${s.name}-${P.id}.jpg`, `${s.name}${i ? `: changed ${(100 * metrics.fixed[P.id][s.name].changed).toFixed(2)} %` : ' (reference)'}`)).join('')}</div>`);
const mrows = MOTIONS.map((M) => `<h2>motion ${M}</h2><div class="row">${SETS.filter((s) => metrics.motion[M]?.[s.name]).map((s) => cell(`motion/${s.name}-${M}-last.jpg`, `${s.name}: unstable ${(100 * metrics.motion[M][s.name].unstable).toFixed(2)} %`)).join('')}</div>`);
fs.writeFileSync(path.join(out, 'sheet.html'), `<!doctype html><meta charset="utf-8"><title>Vegetation shadow sheet</title><style>body{font:13px system-ui;margin:16px;background:#fafafa}.row{display:flex;flex-wrap:nowrap;gap:8px}figure{margin:0;width:300px}img{width:300px}h2{font-size:15px}</style>${[...rows, ...mrows].join('')}`);
const page = await browser.newPage({ viewport: { width: SETS.length * 308 + 32, height: 400 }, deviceScaleFactor: 1 });
await page.goto('file://' + path.resolve(out, 'sheet.html'));
await page.waitForLoadState('load');
fs.writeFileSync(path.join(out, 'contact.jpg'), await page.screenshot({ type: 'jpeg', quality: 80, fullPage: true }));
await browser.close();
