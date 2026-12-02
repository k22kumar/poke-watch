// A small PNG decoder for Node (task G1b's roster camouflage lint): the creature atlases in src/content/art.json are
// data URLs of non-interlaced PNGs; this turns one into RGBA bytes. Bit depth 8 for greyscale, RGB, grey + alpha and
// RGBA; 1, 2, 4 or 8 for a palette (with tRNS). Tools only, never the page.
import { inflateSync } from 'node:zlib';

export interface Rgba { w: number; h: number; px: Uint8Array }

export function decodePng(buf: Uint8Array): Rgba {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let o = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  const idat: Uint8Array[] = [];
  let plte: Uint8Array | null = null, trns: Uint8Array | null = null;
  while (o < buf.length) {
    const len = dv.getUint32(o), kind = String.fromCharCode(buf[o + 4], buf[o + 5], buf[o + 6], buf[o + 7]), d = buf.subarray(o + 8, o + 8 + len);
    if (kind === 'IHDR') { w = dv.getUint32(o + 8); h = dv.getUint32(o + 12); depth = d[8]; type = d[9]; interlace = d[12]; }
    else if (kind === 'PLTE') plte = d;
    else if (kind === 'tRNS') trns = d;
    else if (kind === 'IDAT') idat.push(d);
    else if (kind === 'IEND') break;
    o += 12 + len;
  }
  if (interlace) throw new Error('png: interlaced images are not supported');
  const ch = type === 0 ? 1 : type === 2 ? 3 : type === 3 ? 1 : type === 4 ? 2 : 4;
  if (type !== 3 && depth !== 8) throw new Error(`png: bit depth ${depth} for colour type ${type} is not supported`);
  const raw = inflateSync(Buffer.concat(idat)), bpp = Math.max(1, (ch * depth) >> 3), stride = Math.ceil((w * ch * depth) / 8);
  const rows = new Uint8Array(h * stride);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), cur = rows.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = src[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    prev = cur;
  }
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = rows.subarray(y * stride), q = (y * w + x) * 4;
    if (type === 3) {
      const per = 8 / depth, byte = r[Math.floor(x / per)], shift = 8 - depth * ((x % per) + 1), idx = (byte >> shift) & ((1 << depth) - 1);
      px[q] = plte![idx * 3]; px[q + 1] = plte![idx * 3 + 1]; px[q + 2] = plte![idx * 3 + 2]; px[q + 3] = trns && idx < trns.length ? trns[idx] : 255;
    } else if (type === 0) { px[q] = px[q + 1] = px[q + 2] = r[x]; px[q + 3] = 255; }
    else if (type === 4) { px[q] = px[q + 1] = px[q + 2] = r[x * 2]; px[q + 3] = r[x * 2 + 1]; }
    else if (type === 2) { px[q] = r[x * 3]; px[q + 1] = r[x * 3 + 1]; px[q + 2] = r[x * 3 + 2]; px[q + 3] = 255; }
    else { px[q] = r[x * 4]; px[q + 1] = r[x * 4 + 1]; px[q + 2] = r[x * 4 + 2]; px[q + 3] = r[x * 4 + 3]; }
  }
  return { w, h, px };
}

export const decodeDataUrl = (url: string): Rgba => decodePng(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
