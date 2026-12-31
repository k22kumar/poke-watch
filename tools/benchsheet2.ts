// The environment base, round 2: the sheet (task EA2b-R; docs/looksheet/2026-12-03-envbase2, its README's marks).
//   npx tsx tools/benchsheet2.ts <build>/index.html <out dir> [--holdout] [--backend webgpu|webgl] [--only a,b]
// Frames of the art bench at 1280 × 720 in capture mode, Chrome's new headless mode on the real GPU (no window):
//   A  before and after: every tuning pose (and, with --holdout, the held-out ones) at the small, medium and large
//      Pokémon's gameplay camera; before = round 1 under today's light (`envround=1&envlight=today`), after = round 2
//      under the concept light (the bench's default)
//   B  each round-2 term taken away, at the medium camera, at the pose it is read at (mark 8)
//   C  close views: before, after, and after under today's light
//   D  the light: today, concept, concept with neutral cards, at the medium camera
// The measures of marks 1 to 9 go to <out>/results.json; the sheets to <out>/sheet-{a,b,c,d}.jpg (each with the concept
// picture beside its rows). Without --holdout the held-out poses are not rendered at all (the method: they are read once,
// on the final build).
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import { BENCH_POSES, BENCH_POSES_R2, BENCH_SPECIES } from '../src/rules/maps/artbench';
import { dE, edgeWidth as _edge, lab, medianLab, type Img } from './lib/colour';
// @ts-expect-error the PNG reader is plain JavaScript
import { decodePng } from '../scripts/lib/png.mjs';
import { recordPath } from '../scripts/lib/runcost';

const argv = process.argv.slice(2);
const flag = (k: string) => argv.includes(k);
const opt = (k: string, d: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const [file, out] = argv;
const holdout = flag('--holdout'), backend = opt('--backend', 'webgpu'), only = opt('--only', 'a,b,c,d').split(',');
fs.mkdirSync(out, { recursive: true });
void _edge;

const BEFORE = 'envround=1&envlight=today', AFTER = '';
const REF = path.resolve('docs/reference/range-concept');
const CONCEPT: Record<string, string> = { '04-pool-and-waterfall': '04-pool-and-waterfall.jpg', '07-root-arches': '07-root-arches.jpg', '09-central-clearing': '09-den-dam-and-waterfall.jpg' };
type Pose = { id: string; at: readonly number[]; look: readonly number[]; pitch: number; concept: string; reads: string; kind?: string; species?: string };
const TUNE: Pose[] = [...BENCH_POSES.filter((p) => !('species' in p)), ...BENCH_POSES_R2.filter((p) => p.kind === 'close')];
const MAIN: Pose[] = [...BENCH_POSES.filter((p) => !('species' in p)), ...(holdout ? BENCH_POSES_R2.filter((p) => p.kind === 'holdout') : [])];
const CLOSE: Pose[] = BENCH_POSES_R2.filter((p) => p.kind === 'close');
const pose = (id: string) => [...BENCH_POSES, ...BENCH_POSES_R2].find((p) => p.id === id) as Pose;
void TUNE;

const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });

async function shot(q: string, P: Pose, species: string, name: string): Promise<{ img: Img; page: Page }> {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('pageerror', String(e)));
  await p.goto(`file://${path.resolve(file)}?capture=1&mesh=artbench&go=1&mode=range&species=${species}&backend=${backend}${q ? '&' + q : ''}`);
  await p.waitForFunction(() => (window as any).pokewatch?.ready && !(window as any).pokewatch.loading && (window as any).pokewatch.ctx, null, { timeout: 120000 });
  await p.evaluate(({ at, look, pitch }) => {
    const W = (window as any).pokewatch, c = W.ctx, P = c.player;
    const y = c.world.height(at[0], at[1], 40);
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
  }, { at: P.at, look: P.look, pitch: (P.pitch * Math.PI) / 180 });
  await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
  await p.waitForFunction(() => !(window as any).pokewatch.loading, null, { timeout: 60000 });
  await p.waitForTimeout(700);
  const png = await p.screenshot({ type: 'png' });
  fs.writeFileSync(path.join(out, `${name}.jpg`), await p.screenshot({ type: 'jpeg', quality: 86 }));
  return { img: decodePng(png), page: p };
}
/** screen points of world points (null when behind the lens or off the frame) */
async function project(p: Page, pts: number[][]): Promise<([number, number] | null)[]> {
  return p.evaluate((pts) => {
    const R = (window as any).pokewatch.renderer, c = (window as any).pokewatch.ctx;
    return pts.map((q) => {
      const y = q.length === 3 ? q[1] : c.world.height(q[0], q[1], 40), x = q[0], z = q.length === 3 ? q[2] : q[1];
      const s = R.project(x, y, z);
      return s && s[0] >= 0 && s[1] >= 0 && s[0] < 1280 && s[1] < 720 ? [Math.round(s[0]), Math.round(s[1])] as [number, number] : null;
    });
  }, pts);
}
const at = (img: Img, s: [number, number] | null, r = 5) => (s ? medianLab(img, s[0], s[1], r) : null);
const de = (a: number[] | null, b: number[] | null) => (a && b ? +dE(a, b).toFixed(1) : null);

/** an edge along a world line A → B: each of n samples' colour as a share of the way from A's to B's (ΔE76); the screen
 *  pixels between the 10 % and the 90 % crossings, and the 50 % crossing's distance from A in metres */
async function worldEdge(p: Page, img: Img, A: number[], B: number[], n = 48) {
  const pts = Array.from({ length: n + 1 }, (_, i) => [A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n]);
  const S = await project(p, pts);
  if (S.some((s) => !s)) return null;
  const C = S.map((s) => medianLab(img, s![0], s![1], 1));
  const ends = (k: number[]) => [0, 1, 2].map((c) => { const v = k.map((i) => C[i][c]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; });
  const a = ends([0, 1, 2, 3]), b = ends([n - 3, n - 2, n - 1, n]), total = dE(a, b);
  const t = C.map((c) => (total > 0 ? dE(a, c) / total : 0));
  // the edge is read around its 50 % crossing: the last sample under 10 % before it and the first over 90 % after it, so
  // a fleck inside the soil (a sample that moves early) is not read as a soft edge
  const i50 = t.findIndex((v) => v >= 0.5);
  if (i50 < 0) return { total: +total.toFixed(1), px: null, at: null };
  let i10 = i50; while (i10 > 0 && t[i10] >= 0.1) i10--;
  let i90 = i50; while (i90 < n && t[i90] < 0.9) i90++;
  if (t[i90] < 0.9) return { total: +total.toFixed(1), px: null, at: null };
  const px = Math.hypot(S[i90]![0] - S[i10]![0], S[i90]![1] - S[i10]![1]);
  return { total: +total.toFixed(1), px: +px.toFixed(1), at: +((Math.hypot(B[0] - A[0], B[1] - A[1]) * i50) / n).toFixed(2) };
}

/** mark 7: the ground's grass across the frame's lower part in 5 × 4 tiles, the HUD's corners and the Pokémon's middle
 *  left out: the spread of the tiles' median L* (coherent variation), and the median spread inside 9 × 9 boxes (noise) */
function grassSpread(img: Img) {
  const tiles: number[] = [], noise: number[] = [];
  const x0 = 0, y0 = Math.round(720 * 0.4), W = 1280 / 5, H = (720 - y0) / 4;
  for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 5; tx++) {
    const cx = x0 + (tx + 0.5) * W, cy = y0 + (ty + 0.5) * H;
    if ((tx === 4 && ty >= 2) || (tx === 2 && ty <= 2)) continue; // the HUD's console, the Pokémon
    const L: number[] = [];
    for (let j = Math.round(cy - H / 2); j < cy + H / 2; j += 3) for (let i = Math.round(cx - W / 2); i < cx + W / 2; i += 3) {
      const k = (j * 1280 + i) * 4, c = lab(img.data[k], img.data[k + 1], img.data[k + 2]);
      if (c[1] < -8 && c[2] > 15) L.push(c[0]);
    }
    if (L.length < 0.6 * Math.round(W / 3) * Math.round(H / 3)) continue;
    L.sort((a, b) => a - b); tiles.push(L[Math.floor(L.length / 2)]);
    for (const [bx, by] of [[cx - W / 4, cy], [cx + W / 4, cy]]) {
      const b: number[] = [];
      for (let j = Math.round(by) - 4; j <= Math.round(by) + 4; j++) for (let i = Math.round(bx) - 4; i <= Math.round(bx) + 4; i++) { const k = (j * 1280 + i) * 4, c = lab(img.data[k], img.data[k + 1], img.data[k + 2]); if (c[1] < -8 && c[2] > 15) b.push(c[0]); }
      if (b.length > 60) { const m = b.reduce((s, v) => s + v, 0) / b.length; noise.push(Math.sqrt(b.reduce((s, v) => s + (v - m) ** 2, 0) / b.length)); }
    }
  }
  noise.sort((a, b) => a - b);
  return { tiles: tiles.length, spreadL: tiles.length > 1 ? +(Math.max(...tiles) - Math.min(...tiles)).toFixed(1) : null, noiseL: noise.length ? +noise[Math.floor(noise.length / 2)].toFixed(2) : null };
}
/** the share of pixels below the frame's top 12 % whose colour moves by ΔE76 ≥ 2 */
function moved(a: Img, b: Img) {
  let n = 0, t = 0;
  for (let j = Math.round(720 * 0.12); j < 720; j += 2) for (let i = 0; i < 1280; i += 2) {
    const k = (j * 1280 + i) * 4; t++;
    if (dE(lab(a.data[k], a.data[k + 1], a.data[k + 2]), lab(b.data[k], b.data[k + 1], b.data[k + 2])) >= 2) n++;
  }
  return +(n / t).toFixed(4);
}

const results: Record<string, any> = { build: recordPath(path.dirname(file), process.cwd()), holdout, backend, marks: {} };
const M = results.marks;
const sheets: Record<string, { title: string; rows: { title: string; cells: [string, string][]; concept?: string }[] }> = {};

// ---- sheet A: before and after, three cameras ----
if (only.includes('a')) {
  sheets.a = { title: 'Before (round 1, today\'s light) and after (round 2, the concept light), at the small, medium and large Pokémon\'s cameras', rows: [] };
  for (const P of MAIN) {
    const cells: [string, string][] = [];
    for (const [when, q] of [['before', BEFORE], ['after', AFTER]] as const) for (const [size, sp] of Object.entries(BENCH_SPECIES)) {
      const name = `a-${P.id}-${when}-${size}`, { img, page } = await shot(q, P, sp, name);
      cells.push([`${name}.jpg`, `${when}, ${size} (${sp})`]);
      if (size === 'medium') {
        const r: Record<string, unknown> = {};
        if (P.id === 'b09-meadow' || P.id === 'h-path-west') {
          const [pp, bb] = P.id === 'b09-meadow' ? [[8, 9], [8, 4]] : [[-4, 4], [-1.4, 0.96]];
          const s = await project(page, [pp, bb]);
          r['1 path against grass (dE76)'] = de(at(img, s[0], 6), at(img, s[1], 6));
        }
        if (P.id === 'b04-pool-bank' || P.id === 'h-pond-east') {
          const rows = P.id === 'b04-pool-bank' ? [12, 15, 18].map((z) => [[13, z], [15, z], [15.8, z], [16.6, z]]) : [12, 15, 18].map((z) => [[35, z], [33, z], [32.2, z], [31.4, z]]);
          const bands = [];
          for (const row of rows) { const s = await project(page, row); const c = s.map((q) => at(img, q, 3)); bands.push({ grassSoil: de(c[0], c[1]), soilWet: de(c[1], c[2]), wetWater: de(c[2], c[3]) }); }
          r['6 bank bands (dE76 between neighbours, three rows)'] = bands;
        }
        r['7 grass spread'] = grassSpread(img);
        M[`${P.id} ${when}`] = r;
      }
      await page.close();
    }
    sheets.a.rows.push({ title: `${P.id}${P.kind === 'holdout' ? ' (held out)' : ''}: ${P.reads}`, cells, concept: CONCEPT[P.concept] });
  }
}

// ---- sheet B: each term taken away (mark 8) ----
if (only.includes('b')) {
  const TERMS: [string, string, string][] = [
    ['path edge', 'envpath=0&envwidth=0', 'c-path-edge'], ['grass', 'envgrass=0', 'b09-meadow'], ['contact', 'envcontact=0', 'c-wall-foot'],
    ['wall moss', 'envwallmoss=0', 'c-wall-foot'], ['damp', 'envdamp=0', 'c-wall-foot'], ['bank', 'envbank=0', 'c-bank'], ['light', 'envlight=today', 'b09-meadow'],
  ];
  sheets.b = { title: 'Each round-2 term taken away (medium camera): the term\'s pose with everything, then without the term', rows: [] };
  const all: Record<string, Img> = {}, m8: Record<string, unknown> = {};
  for (const [term, q, pid] of TERMS) {
    const P = pose(pid);
    if (!all[pid]) { const r = await shot(AFTER, P, BENCH_SPECIES.medium, `b-${pid}-all`); all[pid] = r.img; await r.page.close(); }
    const r = await shot(q, P, BENCH_SPECIES.medium, `b-${pid}-no-${term.replace(/ /g, '-')}`);
    m8[term] = { pose: pid, moved: moved(all[pid], r.img) };
    await r.page.close();
    sheets.b.rows.push({ title: `${term} (${pid})`, cells: [[`b-${pid}-all.jpg`, 'everything'], [`b-${pid}-no-${term.replace(/ /g, '-')}.jpg`, `without ${term}`]], concept: CONCEPT[P.concept] });
  }
  M['8 each term moves the frame (share of pixels, dE76 >= 2)'] = m8;
}

// ---- sheet C: close views (marks 2, 3, 5, 6) ----
if (only.includes('c')) {
  sheets.c = { title: 'Close views (medium camera): before, after, after under today\'s light', rows: [] };
  for (const P of CLOSE) {
    const cells: [string, string][] = [];
    for (const [when, q] of [['before', BEFORE], ['after', AFTER], ['after-today-light', 'envlight=today']] as const) {
      const name = `c-${P.id}-${when}`, { img, page } = await shot(q, P, BENCH_SPECIES.medium, name);
      cells.push([`${name}.jpg`, when]);
      const r: Record<string, unknown> = {};
      if (P.id === 'c-path-edge') {
        // the first path's segment (3, 10) → (8, 9): its normal, scans from near the centre outward on both sides
        const n = [0.196, 0.981], lines = [];
        for (const t of [0.2, 0.4, 0.6, 0.8]) {
          const c = [3 + 5 * t, 10 - t];
          for (const s of [1, -1]) lines.push(await worldEdge(page, img, [c[0] + n[0] * 0.2 * s, c[1] + n[1] * 0.2 * s], [c[0] + n[0] * 2.4 * s, c[1] + n[1] * 2.4 * s]));
        }
        r['2 3 path edge scans (px between 10 and 90 %, the 50 % crossing in m from the scan start)'] = lines;
      }
      if (P.id === 'c-wall-foot') {
        const s = await project(page, [[-24.5, -5.6], [-24.5, -2], [-24.5, 0.2, -5.97], [-24.5, 1.5, -5.97]]);
        r['5 wall foot (Lab)'] = { foot: at(img, s[0], 4), away: at(img, s[1], 4), wallBase: at(img, s[2], 4), wallHigh: at(img, s[3], 4), wallBaseHigh: de(at(img, s[2], 4), at(img, s[3], 4)) };
      }
      if (P.id === 'c-bank') {
        const bands = [];
        for (const z of [14, 15.5, 17]) { const s = await project(page, [[13, z], [15, z], [15.8, z], [16.6, z]]); const c = s.map((q) => at(img, q, 3)); bands.push({ grassSoil: de(c[0], c[1]), soilWet: de(c[1], c[2]), wetWater: de(c[2], c[3]) }); }
        r['6 bank bands (dE76 between neighbours, three rows)'] = bands;
      }
      M[`${P.id} ${when}`] = r;
      await page.close();
    }
    sheets.c.rows.push({ title: `${P.id}: ${P.reads}`, cells, concept: CONCEPT[P.concept] });
  }
  // mark 5's separations: the foot with and without contact, damp, wall moss (after)
  const P = pose('c-wall-foot'), sep: Record<string, unknown> = {};
  const base = await shot(AFTER, P, BENCH_SPECIES.medium, 'c5-all'), pts = await project(base.page, [[-24.5, -5.6], [-24.5, 0.2, -5.97], [-24.5, 1.5, -5.97]]);
  const A0 = pts.map((s) => at(base.img, s, 4)); await base.page.close();
  for (const [k, q] of [['contact', 'envcontact=0'], ['damp', 'envdamp=0'], ['no wall terms', 'envwallmoss=0&envdamp=0&envcontact=0']] as const) {
    const r = await shot(q, P, BENCH_SPECIES.medium, `c5-${k.replace(/ /g, '-')}`), B = pts.map((s) => at(r.img, s, 4)); await r.page.close();
    sep[k] = { footL: A0[0] && B[0] ? +(A0[0][0] / B[0][0]).toFixed(3) : null, footDE: de(A0[0], B[0]), wallBaseHigh: de(B[1], B[2]) };
  }
  M['5 wall foot separations (after; footL = L* with the term / without)'] = sep;
}

// ---- sheet D: the light (mark 4) ----
if (only.includes('d')) {
  sheets.d = { title: 'The light (medium camera): today, the concept light, the concept light with neutral cards', rows: [] };
  for (const pid of ['b09-meadow', 'b07-wall-foot', ...(holdout ? ['h-path-west'] : [])]) {
    const P = pose(pid), cells: [string, string][] = [];
    for (const [k, q] of [['today', 'envlight=today'], ['concept', ''], ['concept-neutral-cards', 'envcard=neutral']] as const) {
      const r = await shot(q, P, BENCH_SPECIES.medium, `d-${pid}-${k}`); cells.push([`d-${pid}-${k}.jpg`, k]); await r.page.close();
    }
    sheets.d.rows.push({ title: pid, cells, concept: CONCEPT[P.concept] });
  }
  // mark 4: the same ground point lit and shaded (the shadow map off against on), under each light
  const m4: Record<string, unknown> = {};
  for (const [pid, pt] of [['b07-wall-foot', [-26, -5.4]], ['b07-wall-foot', [-23, -5.3]], ...(holdout ? [['h-path-west', [-13.3, -1.6]]] : [])] as [string, number[]][]) {
    for (const [k, q] of [['concept', ''], ['today', 'envlight=today']] as const) {
      const lit = await shot(`${q}${q ? '&' : ''}shadow=0`, pose(pid), BENCH_SPECIES.medium, `d9-${pid}-${k}-noshadow`);
      const s = (await project(lit.page, [pt]))[0], a = at(lit.img, s, 3); await lit.page.close();
      const sh = await shot(q, pose(pid), BENCH_SPECIES.medium, `d9-${pid}-${k}`), b = at(sh.img, s, 3); await sh.page.close();
      m4[`${pid} (${pt.join(", ")}) ${k}`] = a && b ? { lit: a.map((v) => +v.toFixed(1)), shade: b.map((v) => +v.toFixed(1)), ratioL: +(b[0] / a[0]).toFixed(3), coolShift: +(a[2] - b[2]).toFixed(1) } : 'off screen';
    }
  }
  M['4 sun against shade on the same ground (shadow map off against on)'] = m4;
}

fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1) + '\n');
console.log(JSON.stringify(results.marks, null, 1));

// ---- the contact sheets ----
for (const [id, s] of Object.entries(sheets)) {
  const fig = (src: string, cap: string, w = 300) => `<figure><img src="${src}" width="${w}"><figcaption>${cap}</figcaption></figure>`;
  const rows = s.rows.map((r) => `<h2>${r.title}</h2><div class="row">${r.cells.map(([src, cap]) => fig(src, cap)).join('')}${r.concept ? fig(`file://${path.join(REF, r.concept)}`, `concept ${r.concept}`) : ''}</div>`).join('\n');
  const html = path.join(out, `sheet-${id}.html`);
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><title>Round 2: sheet ${id}</title><style>body{font:14px system-ui;margin:16px;background:#fafafa}.row{display:flex;gap:6px;flex-wrap:wrap}figure{margin:0}figcaption{font-size:12px;color:#555}h1{font-size:17px}h2{font-size:14px;margin:16px 0 6px}</style><h1>${s.title}</h1>${rows}`);
  const page = await browser.newPage({ viewport: { width: 2300, height: 900 } });
  await page.goto('file://' + html);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(out, `sheet-${id}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
  await page.close();
}
await browser.close();
