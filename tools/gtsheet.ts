// The great tree's sheet (task GT, round 2 of the great tree): the art bench at the sheet's poses (src/rules/maps/artbench.ts
// BENCH_POSES_GT and EA2c's `e-edge`) at the gameplay cameras of a small, a medium and a large Pokémon, for a build and,
// optionally, a reference build (the round before), beside the concept pictures; one contact sheet.
//   npx tsx tools/gtsheet.ts <build>/index.html <out dir> [--ref <reference build>/index.html] [--backend webgpu|webgl]
//     [--query <extra page query, e.g. ink=0>] [--poses gt-edge,gt-far] [--species charmander]
// Chrome's new headless mode on the real GPU (no window), capture mode, 1280 × 720, the HUD shown as in play.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { BENCH_POSES_EA2C, BENCH_POSES_GT, BENCH_SPECIES } from '../src/rules/maps/artbench';

const argv = process.argv.slice(2);
const val = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
const [file, out] = argv.filter((a, i) => !a.startsWith('--') && !['--backend', '--ref', '--query', '--poses', '--species'].includes(argv[i - 1]));
const extra = val('--query') ?? '';
const onlyPoses = val('--poses')?.split(','), onlySpecies = val('--species')?.split(',');
const ref = val('--ref');
const backend = val('--backend') ?? 'webgpu';
fs.mkdirSync(out, { recursive: true });
type Pose = { id: string; at: readonly number[]; look: readonly number[]; pitch: number; concept: string; reads: string };
const POSES: Pose[] = [...BENCH_POSES_GT, ...BENCH_POSES_EA2C.filter((p) => p.id === 'e-edge')].filter((p) => !onlyPoses || onlyPoses.includes(p.id));
const REF = 'file://' + path.resolve('docs/reference/range-concept');
const CONCEPT: Record<string, string> = { '02-root-den-and-pool': '02-root-den-and-pool.jpg', '03-basin-from-above': '03-basin-from-above.jpg' };

const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });

/** one page per frame (the rig's look turns by deltas); each pose captured once the vegetation has loaded */
async function capture(tag: string, html: string, species: string, pose: Pose) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', (e) => console.log('pageerror', String(e)));
  await p.goto(`file://${path.resolve(html)}?capture=1&mesh=artbench&go=1&mode=range&species=${species}&backend=${backend}${extra ? '&' + extra : ''}`);
  await p.waitForFunction(() => (window as any).pokewatch?.ready && !(window as any).pokewatch.loading && (window as any).pokewatch.ctx, null, { timeout: 120000 });
  await p.evaluate(({ at, look, pitch }) => {
    const W = (window as any).pokewatch, c = W.ctx, P = c.player;
    const y = c.world.height(at[0], at[1], 40);
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
  }, { at: pose.at, look: pose.look, pitch: (pose.pitch * Math.PI) / 180 });
  await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
  await p.waitForFunction(() => (window as any).pokewatchThree?.report?.().envProps, null, { timeout: 60000 });
  await p.waitForFunction(() => !(window as any).pokewatch.loading, null, { timeout: 60000 });
  await p.evaluate('window.pokewatch.advance(0.1, { frames: 6 })');
  await p.waitForTimeout(700);
  const name = `${tag}-${pose.id}-${species}.jpg`;
  fs.writeFileSync(path.join(out, name), await p.screenshot({ type: 'jpeg', quality: 84 }));
  await p.close();
  return name;
}

const rows: string[] = [];
for (const pose of POSES) {
  const cells: string[] = [];
  for (const species of Object.values(BENCH_SPECIES).filter((s) => !onlySpecies || onlySpecies.includes(s))) {
    if (ref) cells.push(`<figure><img src="${await capture('before', ref, species, pose)}"><figcaption>reference, ${species}</figcaption></figure>`);
    cells.push(`<figure><img src="${await capture('gt', file, species, pose)}"><figcaption>this build, ${species}</figcaption></figure>`);
  }
  cells.push(`<figure><img src="${REF}/${CONCEPT[pose.concept]}"><figcaption>concept ${pose.concept}</figcaption></figure>`);
  rows.push(`<h2>${pose.id}: ${pose.reads}</h2><div class="row">${cells.join('')}</div>`);
  console.log('gtsheet:', pose.id);
}
fs.writeFileSync(path.join(out, 'sheet.html'), `<!doctype html><meta charset="utf-8"><title>Great tree sheet</title><style>body{font:13px system-ui;margin:16px;background:#fafafa}.row{display:flex;flex-wrap:nowrap;gap:8px}figure{margin:0;width:300px}img{width:300px}h2{font-size:15px}</style>${rows.join('')}`);
// the contact sheet: the page above as one picture
const page = await browser.newPage({ viewport: { width: (ref ? 7 : 4) * 308 + 32, height: 400 }, deviceScaleFactor: 1 });
await page.goto('file://' + path.resolve(out, 'sheet.html'));
await page.waitForLoadState('load');
fs.writeFileSync(path.join(out, 'contact.jpg'), await page.screenshot({ type: 'jpeg', quality: 80, fullPage: true }));
await browser.close();
