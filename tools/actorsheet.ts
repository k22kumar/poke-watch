// The actor-light sheet's marks and contact sheets (task EA2a; docs/looksheet/2026-12-03-actorlight): reads the frames
// tools/range3d.mjs `actorlight` captured from this build and from a reference build from before EA2a-P (main 7570199,
// whose frames with no parameter are the unlit card: the control), measures pass marks 1 to 3 on the card's pixels,
// writes results.json and a results table, and renders the contact sheets (whole frames, and crops around the card) as
// .jpg into the sheet dir.
//   mark 1  (EA2a-P) the frames with no parameter equal the reference build's `actorlight=shade` frames, pixel for
//           pixel; and each preset's frames equal the reference build's (the dev presets unchanged)
//   mark 2  sun pose: each preset's card pixels against the control's, the median per channel within ±2 (8-bit sRGB)
//   mark 3  shade pose: each preset's card median linear luminance over the control's, within 0.05 of 1 − shade
// The card's pixels: the reference build's mask frame (the card flashed toward white, nothing else moved) against its
// frame with no parameter: every pixel that brightened by more than 60 in each channel. `--tag <t>` names the outputs
// results-<t>[-holdout].json and <pose>[-crops]-<t>.jpg, so a later run keeps EA2a's.
// usage: npx tsx tools/actorsheet.ts <frames dir> <reference frames dir> <sheet dir> [--holdout] [--tag <t>]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { decodePng, type Rgba } from '../scripts/lib/png';
import { recordPath } from '../scripts/lib/runcost';
import { ACTOR_LIGHT, ACTOR_LIGHT_PRESETS, shadeTint, type ActorLightPreset } from '../src/rules/actorlight';
import { rangeLintCtx } from '../scripts/lib/rangelint';

const args = process.argv.slice(2);
const holdout = args.includes('--holdout');
const tag = args.includes('--tag') ? args.splice(args.indexOf('--tag'), 2)[1] : '';
const sfx = tag ? `-${tag}` : '';
const [framesDir, refDir, sheetDir] = args.filter((a) => !a.startsWith('--')).map((a) => resolve(a));
const SPECIES = ['tynamo', 'charmander', 'hariyama', 'eternatus'];
const POSES = holdout ? ['pond', 'terrace'] : ['sun', 'shade', 'low-sun'];
const PRESETS = ['cast', 'shade', 'world'] as const;
const lin = (c: number) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const Y = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const median = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const png = (dir: string, name: string): Rgba | null => { const p = `${dir}/${name}.png`; return existsSync(p) ? decodePng(readFileSync(p)) : null; };
const same = (a: Rgba | null, b: Rgba | null) => !!a && !!b && a.w === b.w && a.h === b.h && Buffer.compare(Buffer.from(a.px), Buffer.from(b.px)) === 0;

/** the card's pixel indices and its box */
function cardMask(base: Rgba, flash: Rgba) {
  const idx: number[] = [];
  let x0 = base.w, y0 = base.h, x1 = 0, y1 = 0;
  for (let i = 0; i < base.w * base.h; i++) {
    const k = i * 4;
    if (flash.px[k] - base.px[k] > 60 && flash.px[k + 1] - base.px[k + 1] > 60 && flash.px[k + 2] - base.px[k + 2] > 60) {
      idx.push(i); const x = i % base.w, y = Math.floor(i / base.w);
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return { idx, box: [x0, y0, x1, y1] as [number, number, number, number] };
}

const C = rangeLintCtx();
const rows: Record<string, unknown>[] = [];
const boxes: Record<string, [number, number, number, number]> = {};
for (const pose of POSES) for (const sp of SPECIES) {
  // the control: the reference build's frame with no parameter (the unlit card before EA2a-P), and its mask, so the
  // card's pixels are the ones EA2a measured (a lit card's mask in shade takes more of its darker pixels)
  const none = png(framesDir, `none-${pose}-${sp}`), mask = png(refDir, `mask-${pose}-${sp}`), today = png(refDir, `none-${pose}-${sp}`);
  if (!none || !mask || !today) { console.log(`${pose}-${sp}: frames missing`); continue; }
  const m = cardMask(today, mask);
  boxes[`${pose}-${sp}`] = m.box;
  const presetsEqualRef = Object.fromEntries(PRESETS.map((pr) => [pr, same(png(framesDir, `${pr}-${pose}-${sp}`), png(refDir, `${pr}-${pose}-${sp}`))]));
  const row: Record<string, unknown> = { pose, species: sp, cardPixels: m.idx.length, mark1: { noneEqualsRefDefault: same(none, png(refDir, `${ACTOR_LIGHT.default}-${pose}-${sp}`)), presetsEqualRef } };
  for (const pr of PRESETS) {
    const f = png(framesDir, `${pr}-${pose}-${sp}`);
    if (!f) continue;
    const dr: number[] = [], dg: number[] = [], db: number[] = [], ratio: number[] = [];
    for (const i of m.idx) {
      const k = i * 4;
      dr.push(f.px[k] - today.px[k]); dg.push(f.px[k + 1] - today.px[k + 1]); db.push(f.px[k + 2] - today.px[k + 2]);
      const yt = Y(today.px[k], today.px[k + 1], today.px[k + 2]);
      if (yt > 0.01) ratio.push(Y(f.px[k], f.px[k + 1], f.px[k + 2]) / yt);
    }
    const A = ACTOR_LIGHT_PRESETS[pr as ActorLightPreset], t = shadeTint(C.L.ambOpen, A.ambient);
    const want = (1 - A.shade) * (0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2]);
    const med = [median(dr), median(dg), median(db)], lum = +median(ratio).toFixed(3);
    row[pr] = {
      medianDiff: med, lumRatio: lum, expectShade: +want.toFixed(3),
      mark2: pose === 'sun' ? med.every((d) => Math.abs(d) <= 2) : undefined,
      mark3: pose === 'shade' ? Math.abs(lum - want) <= 0.05 : undefined,
    };
  }
  rows.push(row);
  console.log(JSON.stringify(row));
}

if (!holdout) writeFileSync(`${sheetDir}/results${sfx}.json`, JSON.stringify({ frames: recordPath(framesDir, process.cwd()), reference: recordPath(refDir, process.cwd()), default: ACTOR_LIGHT.default, rows, boxes }, null, 1));
else writeFileSync(`${sheetDir}/results${sfx}-holdout.json`, JSON.stringify({ frames: recordPath(framesDir, process.cwd()), reference: recordPath(refDir, process.cwd()), rows, boxes }, null, 1));

// ---- contact sheets ------------------------------------------------------------------------------------------------
// columns: the control (the reference build's frame with no parameter), then this build's presets
const COLS = ['control', ...PRESETS] as const;
const LABEL: Record<string, string> = { control: 'before EA2a: the unlit card (control)', cast: 'cast: its own shadow', shade: 'shade: + a quarter darker in shade (the default)', world: 'world: + as dark as the ground in shade (fails the lint)' };
const { chromium } = await import('playwright');
const b = await chromium.launch({ channel: 'chromium' });
for (const pose of POSES) for (const crop of [false, true]) {
  const cols = COLS.length;
  let body = COLS.map((pr) => `<div class="h">${LABEL[pr]}</div>`).join('');
  for (const sp of SPECIES) for (const pr of COLS) {
    const src = pr === 'control' ? `file://${refDir}/none-${pose}-${sp}.jpg` : `file://${framesDir}/${pr}-${pose}-${sp}.jpg`, bx = boxes[`${pose}-${sp}`];
    if (!crop || !bx || bx[2] < bx[0]) { body += `<div><img src="${src}"><div class="c">${sp}</div></div>`; continue; }
    // a square around the card and its shadow: the card's box grown by 60 % (wider below for the cast and contact)
    const w = bx[2] - bx[0], h = bx[3] - bx[1], s = Math.max(w, h) * 1.6, cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2 + h * 0.15;
    const x = Math.max(0, cx - s / 2), y = Math.max(0, cy - s / 2), k = 300 / s;
    body += `<div><div class="crop" style="background-image:url('${src}');background-size:${1280 * k}px ${720 * k}px;background-position:-${x * k}px -${y * k}px"></div><div class="c">${sp}</div></div>`;
  }
  const html = `<!doctype html><meta charset="utf-8"><style>body{margin:12px;background:#1d2026;color:#e8eaf0;font:14px/1.3 system-ui,sans-serif}
h1{font-size:18px;margin:0 0 10px}.g{display:grid;grid-template-columns:repeat(${cols},${crop ? '300px' : '1fr'});gap:8px}.g img{width:100%;display:block;border-radius:3px}
.crop{width:300px;height:300px;border-radius:3px;background-repeat:no-repeat;image-rendering:pixelated}.h{font-weight:600}.c{color:#aab0c0;font-size:12px;padding:2px 0 6px}</style>
<h1>Pokémon in the world's light: ${pose}${crop ? ', around the card' : ''}</h1><div class="g">${body}</div>`;
  const name = `${pose}${crop ? '-crops' : ''}${sfx}`;
  writeFileSync(`${framesDir}/${name}.html`, html);
  const p = await b.newPage({ viewport: { width: crop ? 1300 : 1800, height: 400 }, deviceScaleFactor: 1 });
  await p.goto(`file://${framesDir}/${name}.html`);
  await p.waitForLoadState('load');
  await p.screenshot({ path: `${sheetDir}/${name}.jpg`, type: 'jpeg', quality: 82, fullPage: true });
  await p.close();
  console.log(`${sheetDir}/${name}.jpg`);
}
await b.close();
