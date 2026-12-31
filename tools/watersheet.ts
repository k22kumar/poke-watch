// The look of water, round 1: the sheet (task EA2e; docs/looksheet/2026-12-04-water, its README's marks).
//   npx tsx tools/watersheet.ts <build>/index.html <out dir> frames [--holdout] [--ref <main build>/index.html]
//   npx tsx tools/watersheet.ts <build>/index.html <out dir> perf [rounds=6]
// frames: the art bench at 1280 × 720 in capture mode, Chrome's new headless mode on the real GPU (no window), WebGPU:
//   A  every tuning pose (with --holdout, the held-out ones too, which are otherwise never rendered) at its Pokémon's
//      gameplay camera: today's water (`envwater=0`) beside the look, and the concept picture beside the row
//   B  each effect taken away, at the pose that reads it (mark 3)
//   and marks 1 to 5, 7 and (with --ref) 8 into <out>/results.json, the sheets as <out>/sheet-{a,b}.jpg.
// perf: mark 9, the frame cost on WebGL 2 at 1920 × 1080, uncapped, interleaved rounds (round 1 is warm-up, dropped):
//   orbit    tools/s2perf.mjs's crowd and orbit, envwater=1 and envwater=0
//   w-fall   the same crowd, the camera held at the pose w-fall (the water filling the view), envwater=1 and envwater=0
//   each run's GPU p50 and p95 to <out>/perf.jsonl, the medians and their differences to <out>/perf.json.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium, type Browser, type Page } from 'playwright';
import { WATER_POSES } from '../src/rules/maps/artbench';
import { dE, lab, medianLab, type Img } from './lib/colour';
// @ts-expect-error the PNG reader is plain JavaScript
import { decodePng } from '../scripts/lib/png.mjs';
import { recordPath } from '../scripts/lib/runcost';

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const [file, outArg, mode = 'frames', arg] = argv.filter((a, i) => !a.startsWith('--') && !['--ref'].includes(argv[i - 1]));
const out = path.resolve(outArg ?? '');
if (!file || !outArg) { console.error('usage: npx tsx tools/watersheet.ts <build>/index.html <out dir> frames|perf [--holdout] [--ref <main build>/index.html]'); process.exit(2); }
const holdout = argv.includes('--holdout'), ref = opt('--ref', '');
fs.mkdirSync(out, { recursive: true });
const REF = path.resolve('docs/reference/range-concept');
type Pose = (typeof WATER_POSES)[number];
const pose = (id: string) => WATER_POSES.find((p) => p.id === id)! as Pose;
const GPU_ARGS = ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'];

/** put the player at the pose and turn the gameplay camera toward its look point, pitched by its degrees */
async function place(p: Page, P: Pose) {
  await p.evaluate(({ at, look, pitch }) => {
    const W = (window as any).pokewatch, c = W.ctx, Pl = c.player;
    const y = c.world.height(at[0], at[1], 40);
    Pl.x = Pl.px = at[0]; Pl.z = Pl.pz = at[1]; Pl.y = Pl.py = y; Pl.vx = Pl.vz = Pl.vy = 0;
    W.renderer.snapCamera(c);
    W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
  }, { at: P.at, look: P.look, pitch: (P.pitch * Math.PI) / 180 });
}

async function shot(browser: Browser, build: string, q: string, P: Pose, name: string, map = 'artbench'): Promise<{ img: Img; page: Page }> {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('pageerror', String(e)));
  await p.goto(`file://${path.resolve(build)}?capture=1&mesh=${map}&go=1&mode=range&species=${P.species}&backend=webgpu${q ? '&' + q : ''}`);
  await p.waitForFunction(() => (window as any).pokewatch?.ready && !(window as any).pokewatch.loading && (window as any).pokewatch.ctx, null, { timeout: 120000 });
  if (map === 'artbench') await place(p, P);
  // one step per frame (CLAUDE.md "Capture mode"): 0.5 s, then 0.1 s more once the placed assets (EA2c's trees and
  // plants) are in the scene, as tools/plantsheet.ts does, so the water's clock reads 0.6 s past the load on every run
  await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
  if (map === 'artbench') await p.waitForFunction(() => (window as any).pokewatchThree?.report?.().envProps, null, { timeout: 60000 });
  await p.waitForFunction(() => !(window as any).pokewatch.loading, null, { timeout: 60000 });
  await p.evaluate('window.pokewatch.advance(0.1, { frames: 6 })');
  await p.waitForTimeout(700);
  const png = await p.screenshot({ type: 'png' });
  fs.writeFileSync(path.join(out, `${name}.jpg`), await p.screenshot({ type: 'jpeg', quality: 86 }));
  fs.writeFileSync(path.join(out, `${name}.png`), png);
  return { img: decodePng(png), page: p };
}

async function project(p: Page, pts: number[][]): Promise<([number, number] | null)[]> {
  return p.evaluate((pts) => {
    const R = (window as any).pokewatch.renderer;
    return pts.map((q) => {
      const s = R.project(q[0], q[1], q[2]);
      return s && s[0] >= 6 && s[1] >= 6 && s[0] < 1274 && s[1] < 714 ? [Math.round(s[0]), Math.round(s[1])] as [number, number] : null;
    });
  }, pts);
}
const box = (img: Img, s: [number, number] | null) => (s ? medianLab(img, s[0], s[1], 5).map((v) => +v.toFixed(1)) : null);

/** the share of the frame's pixels (every second one each way) whose colour moves by ΔE76 ≥ 5 */
function moved(a: Img, b: Img): number {
  let n = 0, t = 0;
  for (let j = 0; j < a.height; j += 2) for (let i = 0; i < a.width; i += 2) {
    const k = (j * a.width + i) * 4; t++;
    if (dE(lab(a.data[k], a.data[k + 1], a.data[k + 2]), lab(b.data[k], b.data[k + 1], b.data[k + 2])) >= 5) n++;
  }
  return +(n / t).toFixed(4);
}
const same = (a: Img, b: Img) => a.width === b.width && a.height === b.height && Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

// the world points the marks read (m), right of the Pokémon's card at their poses (the README's "Changes made after the
// marks were written"): the pond's middle and its shallow south edge, the waterfall's sheet, the largest
// puff of its splash (render/world3d/water.ts splashGeometry: the landing line, 1.57 m out from the lip at x = 32.6)
const PTS = { pondMiddle: [26, -0.25, 18], pondShallow: [26, -0.25, 21.6], sheet: [31.9, 2.5, 18], splash: [31.05, 0, 18] };
/** each held-out pose's own points (read once, on the final build) */
const HOLD_PTS: Record<string, Record<string, number[]>> = {
  'h-cliff': { pondMiddle: [24, -0.25, 15], headPool: [35.3, 5, 18] },
  'h-north': { streamPool: [28.5, 2, -3.5], sheet: [28.5, 1.2, 0.05] },
};

if (mode === 'frames') {
  const browser = await chromium.launch({ headless: true, channel: 'chromium', args: GPU_ARGS });
  const results: Record<string, any> = { build: recordPath(path.dirname(file), process.cwd()), holdout, marks: {} };
  const M = results.marks;
  const sheets: Record<string, { title: string; rows: { title: string; cells: [string, string][]; concept?: string }[] }> = {
    a: { title: 'Water, round 1: today\'s water against the look, at each pose\'s gameplay camera, with the concept picture', rows: [] },
    b: { title: 'Water, round 1: each effect taken away, at the pose that reads it (mark 3)', rows: [] },
  };
  const poses = WATER_POSES.filter((p) => p.kind === 'tune' || holdout);
  const imgs: Record<string, { img: Img; page: Page }> = {};
  for (const P of poses) {
    const before = await shot(browser, file, 'envwater=0', P, `a-${P.id}-today`); await before.page.close();
    const after = await shot(browser, file, '', P, `a-${P.id}-water`);
    imgs[P.id] = after;
    sheets.a.rows.push({ title: `${P.id} (${P.species}): ${P.reads}`, cells: [[`a-${P.id}-today.jpg`, 'today\'s water'], [`a-${P.id}-water.jpg`, 'the look']], concept: `${P.concept}.jpg` });
  }
  // marks 1, 2, 4, 5
  const read = async (id: string, pts: Record<string, number[]>) => {
    const r = imgs[id]; const S = await project(r.page, Object.values(pts));
    return Object.fromEntries(Object.keys(pts).map((k, i) => [k, box(r.img, S[i])]));
  };
  const pool = { 'w-pool': await read('w-pool', { pondMiddle: PTS.pondMiddle }), 'w-fall': await read('w-fall', { pondMiddle: PTS.pondMiddle, pondShallow: PTS.pondShallow, sheet: PTS.sheet }) };
  const inBand1 = (c: number[] | null) => !!c && c[0] >= 52 && c[0] <= 72 && c[1] <= -15 && c[2] <= -10;
  M['1 the pool\'s colour (L* 52-72, a* <= -15, b* <= -10)'] = { 'w-pool': pool['w-pool'].pondMiddle, 'w-fall': pool['w-fall'].pondMiddle, pass: inBand1(pool['w-pool'].pondMiddle) && inBand1(pool['w-fall'].pondMiddle) };
  const sh = pool['w-fall'].pondShallow, mid = pool['w-fall'].pondMiddle;
  M['2 depth reads (shallow - middle dL* >= 4)'] = { shallow: sh, middle: mid, dL: sh && mid ? +(sh[0] - mid[0]).toFixed(1) : null, pass: !!sh && !!mid && sh[0] - mid[0] >= 4 };
  const sheet = pool['w-fall'].sheet;
  M['4 the waterfall\'s sheet (L* 65-85, b* <= -12)'] = { sheet, pass: !!sheet && sheet[0] >= 65 && sheet[0] <= 85 && sheet[2] <= -12 };
  const foot = await read('w-foot', { splash: PTS.splash });
  M['5 the splash is white (L* >= 82)'] = { splash: foot.splash, pass: !!foot.splash && foot.splash[0] >= 82 };
  // mark 3: each effect away
  const m3: Record<string, unknown> = {};
  for (const [name, q, pid, min] of [
    ['foam and rings', 'envwfoam=0&envwring=0', 'w-bank', 0.015], ['the bed', 'envwbed=0', 'w-bank', 0.015], ['flow streaks and white water', 'envwstreak=0', 'w-stream', 0.01],
    ['the splash', 'envwsplash=0', 'w-foot', 0.01], ['the mist', 'envwmist=0', 'w-foot', 0.003], ['the whole look', 'envwater=0', 'w-fall', 0.05],
  ] as const) {
    const off = await shot(browser, file, q, pose(pid), `b-${pid}-${q.replace(/[=&]/g, '_')}`); await off.page.close();
    const share = moved(imgs[pid].img, off.img);
    m3[name] = { pose: pid, moved: share, min, pass: share >= min };
    sheets.b.rows.push({ title: `${name} at ${pid}: ${(share * 100).toFixed(1)} % of the pixels move (mark: ≥ ${(min * 100).toFixed(1)} %)`, cells: [[`a-${pid}-water.jpg`, 'the look'], [`b-${pid}-${q.replace(/[=&]/g, '_')}.jpg`, `without (${q})`]] });
  }
  M['3 each effect is visible (share of pixels moving by dE76 >= 5 when it is taken away)'] = m3;
  // mark 7: the same pose twice
  const again = await shot(browser, file, '', pose('w-stream'), 'c-w-stream-again'); await again.page.close();
  M['7 deterministic (w-stream twice, pixel for pixel)'] = { pass: same(imgs['w-stream'].img, again.img) };
  // mark 8: the range against main's build
  if (ref) {
    const spawn = { id: 'range-spawn', species: 'charmander' } as unknown as Pose;
    const a = await shot(browser, file, '', spawn, 'c-range-this', 'range'); await a.page.close();
    const b = await shot(browser, ref, '', spawn, 'c-range-main', 'range'); await b.page.close();
    M['8 the range is unchanged (its spawn frame against main\'s, pixel for pixel)'] = { ref: recordPath(path.dirname(ref), process.cwd()), pass: same(a.img, b.img), moved: moved(a.img, b.img) };
  }
  // the held-out poses' own points
  if (holdout) for (const [id, pts] of Object.entries(HOLD_PTS)) M[`hold-out ${id}`] = await read(id, pts);
  for (const r of Object.values(imgs)) await r.page.close();
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1) + '\n');
  console.log(JSON.stringify(results.marks, null, 1));
  // the contact sheets
  for (const [id, s] of Object.entries(sheets)) {
    const fig = (src: string, cap: string, w = 420) => `<figure><img src="${src}" width="${w}"><figcaption>${cap}</figcaption></figure>`;
    const rows = s.rows.map((r) => `<h2>${r.title}</h2><div class="row">${r.cells.map(([src, cap]) => fig(src, cap)).join('')}${r.concept ? fig(`file://${path.join(REF, r.concept)}`, `concept ${r.concept}`) : ''}</div>`).join('\n');
    const html = path.join(out, `sheet-${id}.html`);
    fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><title>Water: sheet ${id}</title><style>body{font:14px system-ui;margin:16px;background:#fafafa}.row{display:flex;gap:6px;flex-wrap:wrap}figure{margin:0}figcaption{font-size:12px;color:#555}h1{font-size:17px}h2{font-size:14px;margin:16px 0 6px}</style><h1>${s.title}</h1>${rows}`);
    const page = await browser.newPage({ viewport: { width: 1320, height: 900 } });
    await page.goto('file://' + html);
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(out, `sheet-${id}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
    await page.close();
    fs.rmSync(html);
  }
  for (const f of fs.readdirSync(out)) if (f.endsWith('.png')) fs.rmSync(path.join(out, f));
  await browser.close();
}

if (mode === 'perf') {
  const rounds = Number(arg ?? 6), lines: Record<string, unknown>[] = [];
  const base = 'mesh=artbench&backend=webgl&res=1920x1080';
  const orbit = (q: string) => JSON.parse(execFileSync('node', ['tools/s2perf.mjs', path.resolve(file), `${base}${q ? '&' + q : ''}`, '--uncapped'], { encoding: 'utf8' }).split('\n').find((l) => l.startsWith('{'))!);
  /** the crowd as tools/s2perf.mjs places it, the camera held at a pose; 8 s after 3 s of warm-up */
  const held = async (q: string, P: Pose) => {
    const b = await chromium.launch({ headless: true, channel: 'chromium', args: [...GPU_ARGS, '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    await p.goto(`file://${path.resolve(file)}?perf=1&go=1&mode=range&species=${P.species}&speed=0&mesh=artbench&backend=webgl${q ? '&' + q : ''}`);
    await p.waitForFunction(() => (window as any).pokewatch?.ready && (window as any).pokewatchThree, null, { timeout: 120000 });
    const CROWD = ['rattata', 'sandshrew', 'sentret', 'ekans', 'poliwag', 'gengar', 'geodude', 'zubat', 'cetoddle', 'centiskorch'];
    await p.evaluate((crowd) => { const G = Math.PI * (3 - Math.sqrt(5)); for (let k = 0; k < 240; k++) { const a = k * G, r = 6 + 24 * ((k * 0.618034) % 1); (window as any).pokewatch.spawn(crowd[k % crowd.length], Math.cos(a) * r, Math.sin(a) * r); } }, CROWD);
    await p.waitForFunction(() => !(window as any).pokewatch.loading && (window as any).pokewatchThree.report().envProps, null, { timeout: 60000 });
    await place(p, P);
    await p.waitForTimeout(3000);
    const r = await p.evaluate(() => (window as any).pokewatchThree.collect(8));
    await b.close();
    return r;
  };
  for (let i = 1; i <= rounds; i++) {
    for (const [cfg, q] of [['orbit-water', ''], ['orbit-today', 'envwater=0']] as const) {
      const r = orbit(q); lines.push({ round: i, cfg, p50: r.gpuMs?.p50, p95: r.gpuMs?.p95, tris: r.triangles, calls: r.calls });
    }
    for (const [cfg, q] of [['w-fall-water', ''], ['w-fall-today', 'envwater=0']] as const) {
      const r = await held(q, pose('w-fall')); lines.push({ round: i, cfg, p50: r.gpuMs?.p50, p95: r.gpuMs?.p95, tris: r.triangles, calls: r.calls });
    }
    console.log(JSON.stringify(lines.slice(-4)));
  }
  fs.writeFileSync(path.join(out, 'perf.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? +((s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2).toFixed(3) : null; };
  const kept = lines.filter((l) => (l.round as number) > 1);
  const of = (cfg: string, k: 'p50' | 'p95') => kept.filter((l) => l.cfg === cfg).map((l) => l[k] as number);
  // the paired difference per round (water against today in the same round), then its median
  const diff = (a: string, b: string) => med(kept.filter((l) => l.cfg === a).map((l) => (l.p50 as number) - (kept.find((m) => m.cfg === b && m.round === l.round)!.p50 as number)));
  const summary = {
    rounds, kept: rounds - 1,
    orbit: { water: { p50: med(of('orbit-water', 'p50')), p95: med(of('orbit-water', 'p95')), p95max: Math.max(...of('orbit-water', 'p95')) }, today: { p50: med(of('orbit-today', 'p50')), p95: med(of('orbit-today', 'p95')) }, diffP50: diff('orbit-water', 'orbit-today') },
    wFall: { water: { p50: med(of('w-fall-water', 'p50')), p95: med(of('w-fall-water', 'p95')), p95max: Math.max(...of('w-fall-water', 'p95')) }, today: { p50: med(of('w-fall-today', 'p50')), p95: med(of('w-fall-today', 'p95')) }, diffP50: diff('w-fall-water', 'w-fall-today') },
  };
  fs.writeFileSync(path.join(out, 'perf.json'), JSON.stringify(summary, null, 1) + '\n');
  console.log(JSON.stringify(summary, null, 1));
}
