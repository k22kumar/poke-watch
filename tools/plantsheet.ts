// The trees-and-plants sheet (task EA2c; docs/looksheet/2026-12-03-plants): the art bench with and without the
// vegetation at the tuning and held-out poses, at the gameplay cameras of a small, a medium and a large Pokémon, the cards'
// light in sun, the band beyond the play edge; marks 2 to 6 of the sheet's README read off the frames; four contact
// sheets beside the concept pictures.
//   npx tsx tools/plantsheet.ts <build>/index.html <out dir> [--backend webgpu|webgl] [--holdout]
// Without --holdout it captures the tuning poses only; with it, the held-out poses as well (read once, on the final build).
// Chrome's new headless mode on the real GPU (no window), capture mode, 1280 × 720, the HUD shown as in play.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { BENCH_POSES, BENCH_POSES_EA2C, BENCH_POSES_R2, BENCH_SPECIES } from '../src/rules/maps/artbench';
import { ENV_LIGHTS } from '../src/rules/envart';
// @ts-expect-error the PNG reader is plain JavaScript
import { decodePng } from '../scripts/lib/png.mjs';

const argv = process.argv.slice(2);
const [file, out] = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--backend');
const backend = argv.includes('--backend') ? argv[argv.indexOf('--backend') + 1] : 'webgpu';
const holdout = argv.includes('--holdout');
fs.mkdirSync(out, { recursive: true });
type Pose = { id: string; at: readonly number[]; look: readonly number[]; pitch: number; concept: string; reads: string; kind?: string };
const TUNING: Pose[] = [...BENCH_POSES, ...BENCH_POSES_R2.filter((p) => p.kind === 'close'), ...BENCH_POSES_EA2C];
const HELD: Pose[] = BENCH_POSES_R2.filter((p) => p.kind === 'holdout');
const REF = 'file://' + path.resolve('docs/reference/range-concept');
const CONCEPT: Record<string, string> = {
  '04-pool-and-waterfall': '04-pool-and-waterfall.jpg', '07-root-arches': '07-root-arches.jpg', '09-central-clearing': '09-den-dam-and-waterfall.jpg',
  '02-root-den-and-pool': '02-root-den-and-pool.jpg', '03-basin-from-above': '03-basin-from-above.jpg', '05-central-clearing': '05-central-clearing.jpg',
};

const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
type Img = { width: number; height: number; data: Uint8Array };
const frames = new Map<string, Img>();
let report: unknown = null;

/** one page per frame (the rig's look turns by deltas, so a second pose on one page would start from the first's pitch);
 *  each pose stood on and captured once the vegetation has loaded */
async function capture(tag: string, query: string, species: string, poses: Pose[]) {
  for (const pose of poses) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => console.log('pageerror', String(e)));
    await p.goto(`file://${path.resolve(file)}?capture=1&mesh=artbench&go=1&mode=range&species=${species}&backend=${backend}${query ? '&' + query : ''}`);
    await p.waitForFunction(() => (window as any).pokewatch?.ready && !(window as any).pokewatch.loading && (window as any).pokewatch.ctx, null, { timeout: 120000 });
    await p.evaluate(({ at, look, pitch }) => {
      const W = (window as any).pokewatch, c = W.ctx, P = c.player;
      const y = c.world.height(at[0], at[1], 40);
      P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
      W.renderer.snapCamera(c);
      W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
    }, { at: pose.at, look: pose.look, pitch: (pose.pitch * Math.PI) / 180 });
    await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
    // the vegetation loads after the world draws: wait for it, unless this frame asks for none
    if (!query.includes('envplants=0')) await p.waitForFunction(() => (window as any).pokewatchThree?.report?.().envProps, null, { timeout: 60000 });
    await p.waitForFunction(() => !(window as any).pokewatch.loading, null, { timeout: 60000 });
    // capture mode draws only when the sim advances: draw again now that the vegetation is in the scene
    await p.evaluate('window.pokewatch.advance(0.1, { frames: 6 })');
    await p.waitForTimeout(700);
    const png = await p.screenshot({ type: 'png' });
    const name = `${tag}-${pose.id}-${species}`;
    fs.writeFileSync(path.join(out, `${name}.png`), png);
    fs.writeFileSync(path.join(out, `${name}.jpg`), await p.screenshot({ type: 'jpeg', quality: 84 }));
    frames.set(name, decodePng(png));
    if (!report && tag === 'plants') report = await p.evaluate(() => { const r = (window as any).pokewatchThree.report(); return { world: r.world, envProps: r.envProps, envPlants: r.envPlants }; });
    await p.close();
  }
}

const M = BENCH_SPECIES.medium;
// sheet A: the base poses at the three cameras; sheet B: before and plants at every tuning pose (and the held-out ones)
for (const sp of Object.values(BENCH_SPECIES)) await capture('plants', '', sp, sp === M ? [...TUNING, ...(holdout ? HELD : [])] : BENCH_POSES as unknown as Pose[]);
await capture('before', 'envplants=0', M, [...TUNING, ...(holdout ? HELD : [])]);
// sheet C: the card in sun and under a crown, by gain and influence
const meadow = BENCH_POSES.find((p) => p.id === 'b09-meadow')! as unknown as Pose, tree = BENCH_POSES_EA2C.find((p) => p.id === 'c-tree')! as Pose;
const CARD = [{ id: 'gain1', q: 'envcardsun=1' }, { id: 'gain13', q: 'envcardsun=1.3' }, { id: 'infl1', q: 'envcardk=1' }];
for (const c of CARD) for (const sp of [M, BENCH_SPECIES.large]) await capture(c.id, c.q, sp, [meadow, tree]);
await capture('plants', '', BENCH_SPECIES.large, [tree]);

// ---- the marks ----
const lab = (r: number, g: number, b: number): [number, number, number] => {
  const f = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = f(r), G = f(g), B = f(b), X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const h = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))];
};
const med = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const labAt = (img: Img, k: number) => lab(img.data[k * 4], img.data[k * 4 + 1], img.data[k * 4 + 2]);
/** the share of pixels (in rows r0..r1) whose ΔE76 between two frames exceeds `t` */
function changed(a: Img, b: Img, t = 6, r0 = 0, r1 = a.height): number {
  let n = 0, tot = 0;
  for (let j = r0; j < r1; j++) for (let i = 0; i < a.width; i++) { const k = j * a.width + i, p = labAt(a, k), q = labAt(b, k); if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > t) n++; tot++; }
  return n / tot;
}
const marks: Record<string, unknown> = {};
const get = (n: string) => { const f = frames.get(n); if (!f) throw new Error(`no frame ${n}`); return f; };
const m2: Record<string, unknown> = {};
for (const pose of [...TUNING, ...(holdout ? HELD : [])]) {
  const share = changed(get(`before-${pose.id}-${M}`), get(`plants-${pose.id}-${M}`));
  const need = pose.kind === 'holdout' ? 0.01 : 0.02;
  m2[pose.id] = { changed: +share.toFixed(4), need, pass: share >= need };
}
marks['2 the vegetation shows in play'] = m2;
const wf = changed(get(`before-c-wall-foot-${M}`), get(`plants-c-wall-foot-${M}`));
marks['3 plants show at a wall\'s foot'] = { changed: +wf.toFixed(4), need: 0.05, pass: wf >= 0.05 };
{
  const a = get(`before-c-tree-${M}`), b = get(`plants-c-tree-${M}`), dark: number[] = [], same: number[] = [];
  let n = 0;
  for (let j = a.height / 2; j < a.height; j++) for (let i = 0; i < a.width; i++) {
    const k = j * a.width + i, p = labAt(a, k), q = labAt(b, k);
    if (p[0] - q[0] > 10) { dark.push(q[0]); n++; } else if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 2) same.push(q[0]);
  }
  const share = n / (a.width * a.height / 2), ratio = med(dark) / med(same);
  marks['4 crowns shade open ground'] = { darkened: +share.toFixed(4), ratio: +ratio.toFixed(3), need: 'darkened >= 0.03, ratio 0.55..0.75', pass: share >= 0.03 && ratio >= 0.55 && ratio <= 0.75 };
}
{
  // the card's pixels: those that differ between gain 1.0 and 1.3 (nothing else changes between the two)
  const g1 = get(`gain1-b09-meadow-${M}`), g13 = get(`gain13-b09-meadow-${M}`), ship = get(`plants-b09-meadow-${M}`), inf = get(`infl1-b09-meadow-${M}`);
  const card: number[] = [];
  for (let k = 0; k < g1.width * g1.height; k++) { const p = labAt(g1, k), q = labAt(g13, k); if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1.5) card.push(k); }
  const L = (img: Img) => med(card.map((k) => labAt(img, k)[0]));
  const mean = (img: Img, c: 1 | 2) => card.reduce((s, k) => s + labAt(img, k)[c], 0) / Math.max(1, card.length);
  const dL = L(ship) - L(g1);
  marks['5 the cards are brighter in sun'] = { cardPixels: card.length, shippedGain: ENV_LIGHTS.concept.cardSun, medianL: { gain1: +L(g1).toFixed(1), shipped: +L(ship).toFixed(1) }, dL: +dL.toFixed(1), need: '>= 2', pass: dL >= 2 };
  // influence 0 against a gain-only frame: the shipped frame is gain 1.1 at influence 0, so its colour shift against gain 1.0 is the gain alone
  const db = mean(inf, 2) - mean(ship, 2), da0 = Math.abs(mean(ship, 1) - mean(g1, 1)), db0 = Math.abs(mean(ship, 2) - mean(g1, 2));
  marks['6 the colour influence is its own value'] = { db_influence1_minus_0: +db.toFixed(2), neutralShift: { da: +da0.toFixed(2), db: +db0.toFixed(2) }, need: 'db >= 3; |da|, |db| < 1 at influence 0', pass: db >= 3 && da0 < 1 && db0 < 1 };
}
const results = { report, marks };
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));

// ---- the contact sheets ----
const cell = (src: string, cap: string, w = 420) => `<figure><img src="${src}" width="${w}"><figcaption>${cap}</figcaption></figure>`;
const page = await browser.newPage({ viewport: { width: 2200, height: 1000 } });
async function sheet(name: string, title: string, body: string) {
  fs.writeFileSync(path.join(out, `${name}.html`), `<!doctype html><meta charset="utf-8"><title>${title}</title><style>body{font:14px system-ui;margin:16px;background:#fafafa}.row{display:flex;gap:8px;flex-wrap:wrap}figure{margin:0}figcaption{font-size:12px;color:#555}h1{font-size:18px}h2{font-size:15px;margin:18px 0 6px}</style><h1>${title}</h1>${body}`);
  await page.goto('file://' + path.resolve(out, `${name}.html`));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
}
const conceptCell = (c: string) => (CONCEPT[c] ? cell(`${REF}/${CONCEPT[c]}`, `concept ${c}`) : '');
await sheet('contact-a', 'A. The vegetation at the three gameplay cameras (Tynamo, Charmander, Hariyama)', BENCH_POSES.map((pose) => `<h2>${pose.id}: ${pose.reads}</h2><div class="row">${Object.values(BENCH_SPECIES).map((sp) => cell(`plants-${pose.id}-${sp}.jpg`, sp)).join('')}${conceptCell(pose.concept)}</div>`).join('\n'));
await sheet('contact-b', 'B. Before (the bench without the vegetation) and with it, Charmander', [...TUNING, ...(holdout ? HELD : [])].map((pose) => `<h2>${pose.id}${pose.kind === 'holdout' ? ' (held out)' : ''}: ${pose.reads}</h2><div class="row">${cell(`before-${pose.id}-${M}.jpg`, 'before')}${cell(`plants-${pose.id}-${M}.jpg`, 'plants')}${conceptCell(pose.concept)}</div>`).join('\n'));
await sheet('contact-c', 'C. The Pokémon in the light: gain 1.0, the shipped gain 1.1 (neutral), gain 1.3, and the key light\'s full colour', [meadow, tree].map((pose) => `<h2>${pose.id}: ${pose.reads}</h2>${[M, BENCH_SPECIES.large].map((sp) => `<div class="row">${cell(`gain1-${pose.id}-${sp}.jpg`, `${sp}: gain 1.0`)}${cell(`plants-${pose.id}-${sp}.jpg`, `${sp}: shipped (1.1, neutral)`)}${cell(`gain13-${pose.id}-${sp}.jpg`, `${sp}: gain 1.3`)}${cell(`infl1-${pose.id}-${sp}.jpg`, `${sp}: full colour`)}</div>`).join('')}`).join('\n'));
const edge = BENCH_POSES_EA2C.find((p) => p.id === 'e-edge')! as Pose;
await sheet('contact-d', 'D. Beyond the play edge: the tall families and the great tree', `<div class="row">${cell(`before-${edge.id}-${M}.jpg`, 'before')}${cell(`plants-${edge.id}-${M}.jpg`, 'plants')}${conceptCell('03-basin-from-above')}${conceptCell('02-root-den-and-pool')}</div>`);
await browser.close();
