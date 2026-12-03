// The environment base's sheet (task EA2b; docs/looksheet/2026-12-03-envbase): the art bench's four poses in five variants,
// the marks that frames can answer (README marks 1 to 3), and a contact sheet beside the concept pictures. Mark 0 (the
// range is byte-identical to `main`'s) has its own mode.
//   frames    npx tsx tools/benchsheet.ts frames <build>/index.html <out dir> [--backend webgpu|webgl]
//             writes <out>/<variant>-<pose>.png, results.json and the contact sheet (contact.jpg, contact.html)
//   identity  npx tsx tools/benchsheet.ts identity <build>/index.html <main build>/index.html <out dir>
//             the range at four poses, no parameter, from both builds, compared byte for byte
// Chrome's new headless mode on the real GPU (no window), capture mode, 1280 × 720.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { BENCH_POSES } from '../src/rules/maps/artbench';
import { ENV_PATHS } from '../src/rules/envart';
// @ts-expect-error the PNG reader is plain JavaScript
import { decodePng } from '../scripts/lib/png.mjs';

const [mode, fileA, ...rest] = process.argv.slice(2);
const backend = rest.includes('--backend') ? rest[rest.indexOf('--backend') + 1] : 'webgpu';
const VARIANTS = [
  { id: 'off', q: 'envart=0' },
  { id: 'ao', q: 'envblend=0&envvar=0&envhue=0&envlit=0' },
  { id: 'blend', q: 'envao=0&envvar=0&envhue=0&envlit=0' },
  { id: 'colour', q: 'envao=0&envblend=0' },
  { id: 'all', q: '' },
];
const REF = '../../reference/range-concept';
const CONCEPT: Record<string, string> = { '04-pool-and-waterfall': '04-pool-and-waterfall.jpg', '07-root-arches': '07-root-arches.jpg', '09-central-clearing': '09-den-dam-and-waterfall.jpg' };

const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });

async function open(file: string, map: string, query: string, species = 'charmander') {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('pageerror', String(e)));
  await p.goto(`file://${path.resolve(file)}?capture=1&mesh=${map}&go=1&mode=range&species=${species}&backend=${backend}${query ? '&' + query : ''}`);
  await p.waitForFunction(() => (window as any).pokewatch?.ready && !(window as any).pokewatch.loading && (window as any).pokewatch.ctx, null, { timeout: 120000 });
  return p;
}
async function stand(p: Awaited<ReturnType<typeof open>>, at: readonly number[], look: readonly number[], pitchDeg: number) {
  await p.evaluate(({ at, look, pitch }) => {
    const W = (window as any).pokewatch, c = W.ctx, P = c.player;
    const y = c.world.height(at[0], at[1], 40);
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
  }, { at, look, pitch: (pitchDeg * Math.PI) / 180 });
  await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
  await p.waitForFunction(() => !(window as any).pokewatch.loading, null, { timeout: 60000 });
  await p.waitForTimeout(700);
}
const lab = (r: number, g: number, b: number): [number, number, number] => {
  const f = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = f(r), G = f(g), B = f(b), X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const h = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))];
};
type Img = { width: number; height: number; data: Uint8Array };
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
/** the median Lab of the pixels in a box */
function boxLab(img: Img, x: number, y: number, r: number): [number, number, number] {
  const L: number[] = [], A: number[] = [], B: number[] = [];
  for (let j = Math.max(0, y - r); j < Math.min(img.height, y + r + 1); j++) for (let i = Math.max(0, x - r); i < Math.min(img.width, x + r + 1); i++) {
    const k = (j * img.width + i) * 4, c = lab(img.data[k], img.data[k + 1], img.data[k + 2]); L.push(c[0]); A.push(c[1]); B.push(c[2]);
  }
  return [med(L), med(A), med(B)];
}
const dE = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function diff(a: Img, b: Img, rows: [number, number] = [0, a.height]) {
  let n = 0, tot = 0;
  for (let j = rows[0]; j < rows[1]; j++) for (let i = 0; i < a.width; i++) { const k = (j * a.width + i) * 4; if (a.data[k] !== b.data[k] || a.data[k + 1] !== b.data[k + 1] || a.data[k + 2] !== b.data[k + 2]) n++; tot++; }
  return n / tot;
}

if (mode === 'identity') {
  const [fileB, out] = rest;
  fs.mkdirSync(out, { recursive: true });
  const POSES = [{ id: 'spawn', at: [0, 12], look: [0, -4] }, { id: 'pond', at: [16, 16], look: [26, 26] }, { id: 'terrace', at: [-22, 4], look: [-27, -6] }, { id: 'cover', at: [-3, 3], look: [-6, -4] }];
  let same = 0;
  for (const pose of POSES) {
    const bytes: Buffer[] = [];
    for (const f of [fileA, fileB]) {
      const p = await open(f, 'range', '');
      await stand(p, pose.at, pose.look, 0);
      bytes.push(await p.screenshot({ type: 'png' }));
      await p.close();
    }
    const eq = bytes[0].equals(bytes[1]);
    if (eq) same++;
    fs.writeFileSync(path.join(out, `identity-${pose.id}.png`), bytes[0]);
    console.log(`${eq ? 'ok  ' : 'FAIL'} identity ${pose.id}: ${eq ? 'byte-identical' : `differs (${(diff(decodePng(bytes[0]), decodePng(bytes[1])) * 100).toFixed(3)} % of pixels)`}`);
  }
  console.log(`mark 0: ${same} of ${POSES.length} byte-identical`);
  await browser.close();
  process.exit(same === POSES.length ? 0 : 1);
}

// ---- frames ----
const out = rest[0];
fs.mkdirSync(out, { recursive: true });
const frames: Record<string, Img> = {};
const info: Record<string, unknown> = {};
for (const v of VARIANTS) for (const pose of BENCH_POSES) {
  const p = await open(fileA, 'artbench', v.q, 'species' in pose ? pose.species : 'charmander');
  await stand(p, pose.at, pose.look, pose.pitch);
  const png = await p.screenshot({ type: 'png' }), jpg = await p.screenshot({ type: 'jpeg', quality: 84 });
  fs.writeFileSync(path.join(out, `${v.id}-${pose.id}.png`), png); fs.writeFileSync(path.join(out, `${v.id}-${pose.id}.jpg`), jpg);
  frames[`${v.id}|${pose.id}`] = decodePng(png);
  // screen points for the marks: the path's centre and the meadow beside it, the wall's foot and the ground 4 m from it
  info[`${v.id}|${pose.id}`] = await p.evaluate((pts) => {
    const R = (window as any).pokewatch.renderer, c = (window as any).pokewatch.ctx;
    return Object.fromEntries(Object.entries(pts).map(([k, [x, z]]) => { const q = R.project(x, c.world.height(x, z, 40), z); return [k, q ? [Math.round(q[0]), Math.round(q[1])] : null]; }));
  }, { path: [8, 9], beside: [8, 4], foot: [-22, -5.4], away: [-22, 0] });
  if (v.id === 'all' && pose.id === BENCH_POSES[0].id) console.log('report', JSON.stringify(await p.evaluate(() => { const r = (window as any).pokewatchThree.report(); return { world: r.world, envProps: r.envProps, boot: r.boot }; })));
  await p.close();
}

const results: Record<string, unknown> = { marks: {} as Record<string, unknown> };
const marks = results.marks as Record<string, unknown>;
const skyRows: [number, number] = [0, Math.round(720 * 0.12)];
const m1: Record<string, unknown> = {};
for (const pose of BENCH_POSES) {
  const off = frames[`off|${pose.id}`], row: Record<string, unknown> = {};
  for (const v of VARIANTS.slice(1)) {
    const f = frames[`${v.id}|${pose.id}`];
    row[v.id] = { changed: +diff(off, f).toFixed(4), skyChanged: +diff(off, f, skyRows).toFixed(4) };
  }
  m1[pose.id] = row;
}
marks['1 each term does something, only where meant'] = m1;
// mark 2: the path against the meadow beside it, on b09-meadow (the screen points are the ground at (8, 9) and (8, 4))
const pts = (v: string, pose: string) => info[`${v}|${pose}`] as Record<string, [number, number] | null>;
const m2: Record<string, unknown> = {};
for (const v of ['all', 'blend', 'colour', 'ao']) {
  const P = pts(v, 'b09-meadow'), img = frames[`${v}|b09-meadow`];
  m2[v] = P.path && P.beside ? { path: P.path, beside: P.beside, dE76: +dE(boxLab(img, ...P.path, 6), boxLab(img, ...P.beside, 6)).toFixed(1) } : 'a point is off screen';
}
marks['2 the ground carries a path (dE76 path against meadow)'] = m2;
const m3: Record<string, unknown> = {};
for (const v of ['all', 'ao', 'off']) {
  const P = pts(v, 'b07-wall-foot'), img = frames[`${v}|b07-wall-foot`];
  if (P.foot && P.away) { const a = boxLab(img, ...P.foot, 5)[0], b = boxLab(img, ...P.away, 5)[0]; m3[v] = { foot: P.foot, away: P.away, footL: +a.toFixed(1), awayL: +b.toFixed(1), darker: +((b - a) / b).toFixed(3) }; } else m3[v] = 'a point is off screen';
}
marks['3 the wall foot is darker than open ground (share of L*)'] = m3;
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));

// the contact sheet: each pose in its five variants beside its concept picture
const cell = (src: string, cap: string) => `<figure><img src="${src}" width="400"><figcaption>${cap}</figcaption></figure>`;
const rows = BENCH_POSES.map((pose) => `<h2>${pose.id}: ${pose.reads}</h2><div class="row">${VARIANTS.map((v) => cell(`${v.id}-${pose.id}.jpg`, v.id)).join('')}${CONCEPT[pose.concept] ? cell(`${REF}/${CONCEPT[pose.concept]}`, `concept ${pose.concept}`) : ''}</div>`).join('\n');
fs.writeFileSync(path.join(out, 'contact.html'), `<!doctype html><meta charset="utf-8"><title>The environment base: the art bench</title><style>body{font:14px system-ui;margin:16px;background:#fafafa}.row{display:flex;gap:8px;flex-wrap:wrap}figure{margin:0}figcaption{font-size:12px;color:#555}h2{font-size:15px;margin:18px 0 6px}</style>${rows}`);
const page = await browser.newPage({ viewport: { width: 2600, height: 1000 } });
await page.goto('file://' + path.resolve(out, 'contact.html'));
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, 'contact.jpg'), type: 'jpeg', quality: 80, fullPage: true });
await browser.close();
void ENV_PATHS;
