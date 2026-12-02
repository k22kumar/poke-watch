// The signal sheet (task I2c; docs/looksheet/2026-12-02-signals/README.md): frames, contact sheets and pass marks.
// Chrome's new headless mode on the real GPU (as tools/range3d.mjs; no window, --headed shows it and passes it to
// three-signal and s2perf), WebGPU, 1280 × 720, the 3D canvas alone.
//   frames    per variant: every scene kind over the lint's three grounds, and in play on five maps
//   contact   per variant: one sheet, a row per frame, columns colour, greyscale, protanopia, deuteranopia, tritanopia
//   extras    the presets on one frame, the occlusion rule on one Raider, the own silhouette (F125)
//   marks     the pass marks per variant (the lint, the signal check, the frame budget) into results.json
//   jpeg      the committed form: every PNG to JPEG (macOS `sips`, quality normal), contact sheets 1400 px wide
// usage: npx tsx tools/signalsheet.ts <build dir>/index.html <sheet dir> <frames|contact|extras|marks|jpeg> [--main <main build>/index.html] [--headed]
// Order: frames, extras, contact, then jpeg (contact reads the PNG frames).
import { chromium, type Page } from 'playwright';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { decodePng, encodePng } from '../scripts/lib/png.mjs';
import { RENDERINGS, rendered } from '../src/render/signalcolour';

const argv = process.argv.slice(2);
const opt = (k: string, d = '') => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : d);
const mainBuild = opt('--main');
const headed = argv.includes('--headed') && argv.splice(argv.indexOf('--headed'), 1).length > 0;
const HEADED = headed ? ['--headed'] : [];
const [file, out, what = 'frames'] = argv;
mkdirSync(`${out}/frames`, { recursive: true });

export const VARIANTS = [0, 1].flatMap((k) => [0, 1].flatMap((u) => [0, 1].map((p) => ({
  id: `k${k}u${u}p${p}`, q: `sigkey=${k ? 0.06 : 0.025}&sigunder=${u ? 0.55 : 0.2}&sigpat=${p ? 'chevron' : 'dash'}`,
}))));
const MAPS = [
  { id: 'range', q: 'render=three&go=1&mode=range&species=charmander' },
  { id: 'gorge', q: 'render=three&go=1&mode=range&species=charmander&map=river-gorge&mapseed=1' },
  { id: 'chargestone', q: 'render=three&go=1&mode=range&species=charmander&map=chargestone-cave&mapseed=1' },
  { id: 'dusklagoon', q: 'render=three&go=1&mode=range&species=charmander&map=cascade-lagoon/dusk&mapseed=1' },
  { id: 'range3d', q: 'mesh=range&physics=rapier&nav=navmesh&render=three&go=1&mode=range&species=charmander' },
];
const GROUNDS = JSON.parse(execFileSync('npx', ['tsx', 'scripts/signallint.ts', '--grounds'], { encoding: 'utf8' })) as Record<'lightest' | 'darkest' | 'saturated', { hex: string; binding: string; role: string }>;

const b = await chromium.launch({ headless: !headed, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });

async function open(q: string, build = file): Promise<Page> {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
  await p.goto(`file://${build}?capture=1&backend=webgpu&${q}`);
  await p.waitForFunction(() => (window as any).pokewatch?.ready && !(window as any).pokewatch.loading && (window as any).pokewatch.ctx, null, { timeout: 120000 });
  return p;
}
const sceneOnly = (p: Page) => p.evaluate(() => { for (const el of document.querySelectorAll('body *')) (el as HTMLElement).style.visibility = (el as HTMLElement).id === 'scene3d' ? 'visible' : 'hidden'; });
const advance = (p: Page, s: number) => p.evaluate((s) => (window as any).pokewatch.advance(s, { frames: Math.round(s * 60) }), s);
async function shot(p: Page, name: string) { await sceneOnly(p); await p.waitForTimeout(80); await p.screenshot({ path: `${out}/frames/${name}.png` }); }

/** stand at `at` looking toward `look` (tools/range3d.mjs pose) */
const pose = (p: Page, at: number[], look: number[]) => p.evaluate(({ at, look }) => {
  const W = (window as any).pokewatch, c = W.ctx, P = c.player;
  const y = c.world.height(at[0], at[1], 40);
  P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
  W.renderer.snapCamera(c);
  W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), 0);
}, { at, look });

/** the in-play set: two Raiders, a hostile area and line warning, an own warning, a thrown boulder, the coat, the guard */
async function inPlay(p: Page) {
  await advance(p, 0.5);
  await p.evaluate(() => { const W = (window as any).pokewatch; W.spawn('pikachu', 2.5, -7, 256); W.spawn('rattata', -3, -9, 256); W.agent('wet', 0, 0, 1.2); });
  await advance(p, 1.2);
  await p.evaluate(() => {
    const W = (window as any).pokewatch, c = W.ctx, P = c.player;
    W.renderer.handleEvents(c, [{ t: 'telegraph', x: P.x - 3.5, z: P.z - 4, r: 2.2, life: 2, hostile: true }, { t: 'telegraph', x: P.x + 4, z: P.z - 3, r: 1.6, life: 2, hostile: false }, { t: 'line', x1: P.x + 1, z1: P.z - 12, x2: P.x + 1, z2: P.z - 2, width: 0.7, life: 2 }]);
    W.body('boulder', 6, -6, -7, 7, 2); c.player.guardT = 0.05;
  });
  await advance(p, 0.4);
}

if (what === 'frames') {
  for (const v of VARIANTS) {
    for (const [g, G] of Object.entries(GROUNDS)) {
      const p = await open(`render=three&sigkinds=1&sigbg=${G.hex}&go=1&mode=range&species=charmander&${v.q}`);
      await advance(p, 0.5); await shot(p, `${v.id}-ground-${g}`); await p.close();
    }
    for (const m of MAPS) { const p = await open(`${m.q}&${v.q}`); await inPlay(p); await shot(p, `${v.id}-${m.id}`); await p.close(); }
    console.log(`${v.id}: frames`);
  }
}

/** nearest-sampled to w × h */
function shrink(img: { width: number; height: number; data: Uint8Array }, w: number, h: number) {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.floor((x / w) * img.width), sy = Math.floor((y / h) * img.height), s = (sy * img.width + sx) * 4, o = (y * w + x) * 4;
    d[o] = img.data[s]; d[o + 1] = img.data[s + 1]; d[o + 2] = img.data[s + 2]; d[o + 3] = 255;
  }
  return { width: w, height: h, data: d };
}
/** a contact sheet: rows of frames, each in the five renderings, 4 px gutters */
function contact(names: string[], path: string) {
  const W = 400, H = 225, G = 4, cols = RENDERINGS.length;
  const SW = cols * (W + G) + G, SH = names.length * (H + G) + G;
  const sheet = new Uint8Array(SW * SH * 4).fill(40);
  names.forEach((n, r) => {
    const img = shrink(decodePng(readFileSync(`${out}/frames/${n}.png`)), W, H);
    RENDERINGS.forEach((rd, c) => {
      const x0 = G + c * (W + G), y0 = G + r * (H + G);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const s = (y * W + x) * 4, o = ((y0 + y) * SW + x0 + x) * 4;
        const v = rendered([img.data[s] / 255, img.data[s + 1] / 255, img.data[s + 2] / 255], rd);
        sheet[o] = Math.round(v[0] * 255); sheet[o + 1] = Math.round(v[1] * 255); sheet[o + 2] = Math.round(v[2] * 255); sheet[o + 3] = 255;
      }
    });
  });
  writeFileSync(path, encodePng(SW, SH, sheet));
}

if (what === 'contact') {
  for (const v of VARIANTS) contact([...['lightest', 'darkest', 'saturated'].map((g) => `${v.id}-ground-${g}`), ...MAPS.map((m) => `${v.id}-${m.id}`)], `${out}/contact-${v.id}.png`);
  console.log('contact sheets written');
}

if (what === 'extras') {
  // the presets on one frame each (the shipped neutral look), the generated range
  for (const t of ['standard', 'protanopia', 'deuteranopia', 'tritanopia']) { const p = await open(`${MAPS[4].q}&team=${t}`); await inPlay(p); await shot(p, `preset-${t}`); await p.close(); }
  contact(['standard', 'protanopia', 'deuteranopia', 'tritanopia'].map((t) => `preset-${t}`), `${out}/contact-presets.png`);
  // the occlusion rule on one Raider: behind the 1.45 m cover rock at (−5.5, −3.5), then beside it in view
  for (const [id, dx] of [['hidden', 0], ['seen', 3.5]] as const) {
    const p = await open(MAPS[4].q);
    await pose(p, [-5.5, 4], [-5.5, -10]);
    await advance(p, 0.3);
    await p.evaluate((dx) => { const W = (window as any).pokewatch; W.spawn('rattata', dx, -10, 256); }, dx);
    await advance(p, 0.5);
    const vis = await p.evaluate(() => { const g = (window as any).pokewatch.renderer.gate; return g ? Array.from(g.vis.slice(0, 64)).filter((x: any) => x > 0).length : -1; });
    await shot(p, `occlusion-${id}`); console.log(`occlusion-${id}: enemies drawn ${vis}`);
    await p.close();
  }
  // the own silhouette (F125, F160): main against this branch at G1c's pond pose; a wall and a dissolving prop
  for (const [id, build] of [['main', mainBuild], ['i2c', file]] as const) {
    if (!build || !existsSync(build)) { console.log(`no build for ${id}`); continue; }
    const p = await open(MAPS[4].q, build); await pose(p, [16, 16], [26, 26]); await advance(p, 0.3); await shot(p, `silhouette-pond-${id}`); await p.close();
  }
  for (const w of ['wall', 'prop']) { const p = await open(`${MAPS[4].q}&sigwall=${w}`); await pose(p, [2, 6], [0, -6]); await advance(p, 0.3); await shot(p, `silhouette-${w}`); await p.close(); }
}

if (what === 'marks') {
  const results: Record<string, unknown>[] = [];
  for (const v of VARIANTS) {
    const lint = (() => { try { execFileSync('npx', ['tsx', 'scripts/signallint.ts', '--query', v.q], { stdio: 'pipe' }); return true; } catch { return false; } })();
    let sig = '', sigPass = false;
    try { sig = execFileSync('node', ['tools/three-signal.mjs', file, '--query', v.q, ...HEADED], { encoding: 'utf8' }); sigPass = true; } catch (e: any) { sig = String(e.stdout ?? e); }
    const perf: Record<string, unknown> = {};
    for (const be of ['webgl', 'webgpu']) {
      const r = JSON.parse(execFileSync('node', ['tools/s2perf.mjs', file, `backend=${be}&res=1920x1080&live=1&${v.q}`, '8', '3', ...HEADED], { encoding: 'utf8' }).trim().split('\n').pop()!);
      perf[be] = r.gpuMs;
    }
    const gpu = (perf.webgl as { p95: number } | null)?.p95 ?? Infinity;
    const row = { id: v.id, query: v.q, lint, signals: sigPass, signalLines: sig.split('\n').filter((l) => l.startsWith('ok')).length, gpu: perf, budget: gpu <= 4.0, pass: lint && sigPass && gpu <= 4.0 };
    results.push(row);
    console.log(`${v.id}: lint ${lint ? 'pass' : 'FAIL'}  signals ${sigPass ? 'pass' : 'FAIL'} (${row.signalLines}/20)  GPU WebGL 2 p95 ${gpu} ms ${gpu <= 4 ? 'pass' : 'FAIL'}  WebGPU ${JSON.stringify(perf.webgpu)}`);
  }
  writeFileSync(`${out}/results.json`, JSON.stringify(results, null, 1));
}
if (what === 'jpeg') {
  const { readdirSync, rmSync } = await import('node:fs');
  for (const dir of [out, `${out}/frames`]) for (const f of readdirSync(dir).filter((n) => n.endsWith('.png'))) {
    const src = `${dir}/${f}`, dst = src.replace(/\.png$/, '.jpg');
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', 'normal', ...(f.startsWith('contact-') ? ['--resampleWidth', '1400'] : []), src, '--out', dst], { stdio: 'pipe' });
    rmSync(src);
  }
}
await b.close();
