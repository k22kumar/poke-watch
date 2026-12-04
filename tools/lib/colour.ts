// Colour measures shared by the environment art's sheets (tools/conceptmeasure.ts, tools/benchsheet.ts): sRGB to CIE
// Lab (D65), ΔE76, the median Lab of a box, and the width of a material edge along a line.

export type Img = { width: number; height: number; data: Uint8Array };

export function lab(r: number, g: number, b: number): [number, number, number] {
  const f = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = f(r), G = f(g), B = f(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const h = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))];
}

export const dE = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/** the median Lab (per channel) of the pixels in the box of half-size r around (x, y) */
export function medianLab(img: Img, x: number, y: number, r: number): [number, number, number] {
  const L: number[] = [], A: number[] = [], B: number[] = [];
  for (let j = Math.max(0, y - r); j < Math.min(img.height, y + r + 1); j++) for (let i = Math.max(0, x - r); i < Math.min(img.width, x + r + 1); i++) {
    const k = (j * img.width + i) * 4, c = lab(img.data[k], img.data[k + 1], img.data[k + 2]);
    L.push(c[0]); A.push(c[1]); B.push(c[2]);
  }
  return [med(L), med(A), med(B)];
}

/** The width of an edge between two materials along a line from (x0, y0) to (x1, y1), in pixels: each sample's ΔE76 from
 *  the line's start colour (the median of its first 4 samples), as a share of the start-to-end difference (the end's
 *  median of 4); the width is the distance from the first sample past 10 % to the first sample past 90 %. A sharp
 *  painted edge is a few pixels; a blurred gradient is tens */
export function edgeWidth(img: Img, line: readonly [number, number, number, number]): { width: number; total: number; at: number } {
  const [x0, y0, x1, y1] = line, n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0)));
  const S: [number, number, number][] = [];
  for (let s = 0; s <= n; s++) S.push(medianLab(img, Math.round(x0 + ((x1 - x0) * s) / n), Math.round(y0 + ((y1 - y0) * s) / n), 1));
  const ends = (a: [number, number, number][]) => [0, 1, 2].map((c) => med(a.map((v) => v[c])));
  const A = ends(S.slice(0, 4)), B = ends(S.slice(-4)), total = dE(A, B);
  const t = S.map((v) => (total > 0 ? dE(A, v) / total : 0));
  const i10 = t.findIndex((v) => v >= 0.1), i90 = t.findIndex((v) => v >= 0.9);
  return { width: i10 >= 0 && i90 >= 0 ? Math.abs(i90 - i10) : -1, total: +total.toFixed(1), at: i10 };
}

/** the share of pixels that differ between two frames, in rows [r0, r1), or where `mask` is set */
export function diffShare(a: Img, b: Img, rows: [number, number] = [0, a.height], mask?: Uint8Array): number {
  let n = 0, tot = 0;
  for (let j = rows[0]; j < rows[1]; j++) for (let i = 0; i < a.width; i++) {
    const p = j * a.width + i, k = p * 4;
    if (mask && !mask[p]) continue;
    if (a.data[k] !== b.data[k] || a.data[k + 1] !== b.data[k + 1] || a.data[k + 2] !== b.data[k + 2]) n++;
    tot++;
  }
  return tot ? n / tot : 0;
}
