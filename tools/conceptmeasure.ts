// Measure the concept pictures the environment art copies (task EA2b-R; docs/looksheet/2026-12-03-envbase2): the colour
// of sample boxes, the differences the sheet's marks compare (path against grass, sun against shade, the bank's sand),
// the spread of sunlit grass, and the width of a material edge along a line. The marks are set as bands around these
// values, so "match the strength, not the presence" has a number (D33).
//   npx tsx tools/conceptmeasure.ts <samples.json> <out dir>
// writes <out>/concept-measures.json and an annotated copy of each picture (<name>-samples.jpg). Headless Chromium
// decodes the JPEG (no image library in the repository).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { lab, dE, medianLab, edgeWidth, type Img } from './lib/colour';

const [samplesFile, out] = process.argv.slice(2);
if (!samplesFile || !out) { console.error('usage: npx tsx tools/conceptmeasure.ts <samples.json> <out dir>'); process.exit(2); }
const S = JSON.parse(fs.readFileSync(samplesFile, 'utf8')) as { pictures: Record<string, { boxes: Record<string, [number, number, number]>; lines?: Record<string, [number, number, number, number]> }> };
const REF = path.resolve('docs/reference/range-concept');
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
const blank = path.resolve(out, '.blank.html');
fs.writeFileSync(blank, '<!doctype html><body style="margin:0"><canvas id=c></canvas>');
await page.goto('file://' + blank);

const result: Record<string, unknown> = {};
for (const [name, spec] of Object.entries(S.pictures)) {
  const src = 'file://' + path.join(REF, name);
  const raw = await page.evaluate(async (src) => {
    const i = new Image(); i.src = src; await i.decode();
    const c = document.getElementById('c') as HTMLCanvasElement; c.width = i.width; c.height = i.height;
    const x = c.getContext('2d')!; x.drawImage(i, 0, 0);
    return { width: i.width, height: i.height, data: Array.from(x.getImageData(0, 0, i.width, i.height).data) };
  }, src);
  const img: Img = { width: raw.width, height: raw.height, data: Uint8Array.from(raw.data) };
  const box: Record<string, { lab: number[]; hex: string }> = {};
  for (const [k, [x, y, r]] of Object.entries(spec.boxes)) {
    const L = medianLab(img, x, y, r);
    const k0 = (y * img.width + x) * 4;
    box[k] = { lab: L.map((v) => +v.toFixed(1)), hex: '#' + [0, 1, 2].map((c) => img.data[k0 + c].toString(16).padStart(2, '0')).join('') };
  }
  const pair = (a: string, b: string) => (box[a] && box[b] ? +dE(box[a].lab, box[b].lab).toFixed(1) : null);
  const ratio = (shade: string, sun: string) => (box[shade] && box[sun] ? +(box[shade].lab[0] / box[sun].lab[0]).toFixed(3) : null);
  // b* is yellow (+) against blue (-): sun warm, shade cool shows as a fall in b* from sun to shade
  const coolShift = (shade: string, sun: string) => (box[shade] && box[sun] ? +(box[sun].lab[2] - box[shade].lab[2]).toFixed(1) : null);
  const suns = Object.keys(box).filter((k) => k.startsWith('grass-sun')).map((k) => box[k].lab);
  const spreadL = suns.length > 1 ? +(Math.max(...suns.map((l) => l[0])) - Math.min(...suns.map((l) => l[0]))).toFixed(1) : null;
  const spreadE = suns.length > 1 ? +Math.max(...suns.flatMap((a) => suns.map((b) => dE(a, b)))).toFixed(1) : null;
  const lines: Record<string, unknown> = {};
  for (const [k, l] of Object.entries(spec.lines ?? {})) lines[k] = edgeWidth(img, l);
  result[name] = {
    boxes: box,
    'path against grass (dE76, both in sun)': pair('dirt-sun', 'grass-sun'),
    'grass sun against shade (dE76)': pair('grass-sun', 'grass-shade'),
    'grass shade lightness (shade L / sun L)': ratio('grass-shade', 'grass-sun'),
    'grass shade cool shift (b* sun - b* shade)': coolShift('grass-shade', 'grass-sun'),
    'dirt sun against shade (dE76)': pair('dirt-sun', 'dirt-shade'),
    'dirt shade lightness (shade L / sun L)': ratio('dirt-shade', 'dirt-sun'),
    'dirt shade cool shift (b* sun - b* shade)': coolShift('dirt-shade', 'dirt-sun'),
    'bank sand against grass (dE76)': pair('bank-sand', 'grass-sun-3'),
    'bank sand against water (dE76)': pair('bank-sand', 'water'),
    'sunlit grass spread (L* range, max dE76)': spreadL === null ? null : { L: spreadL, dE: spreadE },
    lines,
  };
  // the annotated picture: each box and line drawn over it
  await page.evaluate(async ({ src, boxes, lines }) => {
    const i = new Image(); i.src = src; await i.decode();
    const c = document.getElementById('c') as HTMLCanvasElement; c.width = i.width; c.height = i.height;
    const x = c.getContext('2d')!; x.drawImage(i, 0, 0); x.lineWidth = 2; x.font = 'bold 13px sans-serif';
    for (const [k, [bx, by, r]] of Object.entries(boxes)) { x.strokeStyle = '#f0f'; x.strokeRect(bx - r, by - r, 2 * r + 1, 2 * r + 1); x.fillStyle = '#fff'; x.fillText(k, bx + r + 3, by + 4); }
    for (const [k, [x0, y0, x1, y1]] of Object.entries(lines)) { x.strokeStyle = '#0ff'; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.fillStyle = '#0ff'; x.fillText(k, x1 + 3, y1); }
  }, { src, boxes: spec.boxes, lines: spec.lines ?? {} });
  await page.setViewportSize({ width: img.width, height: img.height });
  await page.screenshot({ path: path.join(out, name.replace(/\.jpg$/, '-samples.jpg')), type: 'jpeg', quality: 78 });
}
fs.rmSync(blank);
fs.writeFileSync(path.join(out, 'concept-measures.json'), JSON.stringify(result, null, 1) + '\n');
console.log(JSON.stringify(result, null, 1));
await browser.close();
void lab;
