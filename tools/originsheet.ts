// The attack origins on the pictures (task TW4, D53 item 6): every playable Pokémon standing, from its side and from its
// front, with its named origins (src/rules/anatomy.ts) as dots: the mouth red, the hands blue, the body green, the eye
// yellow. The grey box is the body that attacks hit. The sheet holds game sprites: it stays out of the repo (`--out`, a
// local file). The numbers it prints: which origins lie off the drawn picture, and by how much.
// usage: npx tsx tools/originsheet.ts --out <file.png> [species,species]
import { writeFileSync } from 'node:fs';
import { TEXELS_PER_METRE } from '../src/assets/art';
import { anatomyOf, type BodyPoint } from '../src/rules/anatomy';
import { PROTOTYPE } from '../src/rules/heroes';
import { SPECIES_BY_ID } from '../src/rules/species';
import { encodePng } from '../scripts/lib/png.mjs';
import { framePixels, spriteOutline } from '../scripts/lib/silhouette';

const argv = process.argv.slice(2), at = argv.indexOf('--out');
if (at < 0) throw new Error('usage: npx tsx tools/originsheet.ts --out <file.png> [species,species]');
const out = argv.splice(at, 2)[1], ids = (argv[0]?.split(',') ?? PROTOTYPE).filter((id) => spriteOutline(id));
const CELL = 150, COLS = 12, rows = Math.ceil((ids.length * 2) / COLS), W = COLS * CELL, H = rows * CELL, px = new Uint8Array(W * H * 4).fill(255);
const put = (x: number, y: number, c: readonly number[]) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) px.set(c, (y * W + x) * 4); };
const COLOUR: Record<string, number[]> = { mouth: [230, 30, 30, 255], hands: [40, 90, 255, 255], body: [20, 160, 60, 255], eye: [250, 200, 0, 255] };
const off: string[] = [];
ids.forEach((id, n) => {
  const an = anatomyOf(SPECIES_BY_ID[id]), k = spriteOutline(id)!.scale / TEXELS_PER_METRE;
  // row 2 faces right, row 0 faces the viewer (its right hand on the left of the picture)
  for (const [q, row] of [[0, 2], [1, 0]]) {
    const F = framePixels(id, 'idle', row) ?? framePixels(id, 'idle', 0)!, cell = n * 2 + q, z = Math.min(CELL / F.w, CELL / F.h, CELL / (1.4 * an.height / k)) * 0.8;
    const cx = (cell % COLS) * CELL + CELL / 2, cy = Math.floor(cell / COLS) * CELL + CELL * 0.88;
    const sx = (m: number) => cx + (m / k) * z, sy = (m: number) => cy - (m / k) * z;
    for (let y = 0; y < F.h * z; y++) for (let x = 0; x < F.w * z; x++) {
      const i = (Math.floor(y / z) * F.w + Math.floor(x / z)) * 4;
      if (F.px[i + 3] > 127) put(cx + x - F.ax * z, cy + y - F.ay * z, [F.px[i], F.px[i + 1], F.px[i + 2], 255]);
    }
    for (let m = -an.width / 2; m <= an.width / 2; m += k / z) for (const h of [0, an.height]) put(sx(m), sy(h), [150, 150, 150, 255]);
    for (let h = 0; h <= an.height; h += k / z) for (const m of [-an.width / 2, an.width / 2]) put(sx(m), sy(h), [150, 150, 150, 255]);
    for (const [name, p] of [...Object.entries(an.attacks), ['eye', an.eye]] as [string, BodyPoint][]) {
      const across = q === 0 ? p.fwd : -(p.side ?? 0), X = sx(across), Y = sy(p.up), r = 3;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) put(X + x, Y + y, x * x + y * y > r * r - 3 ? [0, 0, 0, 255] : COLOUR[name] ?? [255, 0, 255, 255]);
      // m from the nearest drawn texel
      let near = Infinity;
      for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) if (F.px[(y * F.w + x) * 4 + 3] > 127) near = Math.min(near, Math.hypot((x + 0.5 - F.ax) * k - across, (F.ay - y - 0.5) * k - p.up));
      if (name !== 'eye' && near > 0.1) off.push(`${id} ${name} ${q ? 'front' : 'side'} ${near.toFixed(2)} m`);
    }
  }
});
writeFileSync(out, encodePng(W, H, px));
console.log(`${ids.length} Pokémon, ${W} × ${H}; origins more than 0.1 m off the picture: ${off.length ? off.join(', ') : 'none'}`);
