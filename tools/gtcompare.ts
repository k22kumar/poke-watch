// The great tree's comparison sheet (task GT): two sets of tools/blender/gt_preview.py renders (the same cameras, light
// and scale) side by side, a row per mode and view, with each set's crown diagnostics, as one picture.
//   npx tsx tools/gtcompare.ts <out.jpg> <family> <dir A> <label A> <dir B> <label B> [--modes colour,neutral,wire]
//     [--views front,side,elevated,under]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const argv = process.argv.slice(2);
const val = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined);
const [out, fam, dirA, labA, dirB, labB] = argv.filter((a, i) => !a.startsWith('--') && !['--modes', '--views'].includes(argv[i - 1]));
const modes = (val('--modes') ?? 'colour,neutral,wire').split(','), views = (val('--views') ?? 'front,side,elevated,under').split(',');
const diag = (d: string) => { try { return JSON.parse(fs.readFileSync(path.join(d, `${fam}-diag.json`), 'utf8')); } catch { return null; } };
const line = (d: string, l: string) => { const g = diag(d); return g ? `${l}: ${g.foliageTriangles} foliage triangles in ${g.pieces} pieces (smallest ${g.smallestPiece}), ${g.piecesCutting} cutting through another; ${g.triangles} in all` : l; };
const img = (d: string, m: string, v: string) => 'file://' + path.resolve(d, `${fam}-${m}-${v}.png`);
const rows = views.flatMap((v) => modes.map((m) => `<div class="row"><span>${v}<br>${m}</span><img src="${img(dirA, m, v)}"><img src="${img(dirB, m, v)}"></div>`));
const html = `<!doctype html><meta charset="utf-8"><style>body{font:14px system-ui;margin:12px;background:#fafafa}.row{display:flex;gap:6px;align-items:center;margin:4px 0}span{width:80px}img{width:480px}h3{margin:4px 0;font-size:14px}</style>
<h3>${fam}: left ${labA}, right ${labB}</h3><div>${line(dirA, labA)}</div><div>${line(dirB, labB)}</div>${rows.join('')}`;
const page = path.join(path.dirname(path.resolve(out)), `${path.basename(out, '.jpg')}.html`);
fs.writeFileSync(page, html);
const browser = await chromium.launch({ headless: true, args: ['--allow-file-access-from-files'] });
const p = await browser.newPage({ viewport: { width: 1100, height: 400 }, deviceScaleFactor: 1 });
await p.goto('file://' + page);
await p.waitForLoadState('load');
fs.writeFileSync(out, await p.screenshot({ type: 'jpeg', quality: 80, fullPage: true }));
await browser.close();
