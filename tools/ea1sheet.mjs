// EA1 spike: a contact sheet from rows of images, rendered by headless Chromium (no image tools needed).
// usage: node tools/ea1sheet.mjs <sheet.json> <out.jpg> [--width 1800]
// sheet.json: { "title": "...", "cols": ["concept", "a-today", "d-concept"], "rows": [{ "label": "...", "images": ["/abs/a.jpg", ...] }] }
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const argv = process.argv.slice(2);
const wi = argv.indexOf('--width');
const width = wi >= 0 ? Number(argv.splice(wi, 2)[1]) : 1800;
const [src, out] = argv;
const S = JSON.parse(readFileSync(src, 'utf8'));
const base = dirname(resolve(src));
const abs = (p) => (p.startsWith('/') ? p : resolve(base, p));
const n = Math.max(...S.rows.map((r) => r.images.length));
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#1d1f24;color:#e8e8e8;font:14px/1.3 -apple-system,Helvetica,sans-serif;padding:12px}
h1{font-size:18px;margin:0 0 8px}
.g{display:grid;grid-template-columns:repeat(${n},1fr);gap:6px;margin-bottom:10px}
.h{font-weight:600;color:#bcd}
.l{grid-column:1/-1;margin-top:6px;color:#ffd27a}
img{width:100%;display:block;aspect-ratio:16/9;object-fit:cover;background:#000}
.c{position:relative}.c span{position:absolute;left:4px;top:4px;background:#000a;padding:1px 5px;font-size:12px}
</style><h1>${S.title ?? ''}</h1><div class="g">${(S.cols ?? []).map((c) => `<div class="h">${c}</div>`).join('')}
${S.rows.map((r) => `<div class="l">${r.label}</div>${r.images.map((im, i) => `<div class="c"><img src="file://${abs(im)}"><span>${(r.tags ?? S.cols ?? [])[i] ?? ''}</span></div>`).join('')}`).join('\n')}</div>`;
const tmp = out.replace(/\.jpg$/, '.html');
writeFileSync(tmp, html);
const b = await chromium.launch({ headless: true, args: ['--allow-file-access-from-files'] });
const p = await b.newPage({ viewport: { width, height: 800 }, deviceScaleFactor: 1 });
await p.goto(`file://${resolve(tmp)}`);
await p.waitForLoadState('networkidle');
await p.screenshot({ path: out, type: 'jpeg', quality: 80, fullPage: true });
await b.close();
console.log(out);
