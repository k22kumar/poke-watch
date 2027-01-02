// The hit bodies on the pictures (task HB2; docs/PIPELINE.md "The hit bodies"): one PNG for each Pokémon, a line for each standing
// and walking picture, its eight sides from left to right. Grey: body inside the pieces. Red: body left outside. Yellow: empty
// space inside. Pale: what does not count (flames, thin details). Blue: the edge of each piece. The outlines are the game's
// sprites, so the sheets stay out of the repo.
// usage: npx tsx tools/hitsheet.ts --out <folder> [--shape fixed | moving] [species,species]   (default: moving, the trial's five)
import { mkdirSync, writeFileSync } from 'node:fs';
import { DIRS } from '../src/assets/art';
import { defaultRules } from '../src/rules/defaults';
import { artOf, hitBodyRow, type HitShape } from '../src/rules/hitbodies';
import { bodiesOf, cover, picturesOf } from '../scripts/lib/hitfit';
import { encodePng } from '../scripts/lib/png.mjs';

const argv = process.argv.slice(2), take = (f: string) => { const i = argv.indexOf(f); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
const out = take('--out'), shape = (take('--shape') ?? 'moving') as HitShape, Z = 3;
if (!out) throw new Error('usage: npx tsx tools/hitsheet.ts --out <folder> [--shape fixed | moving] [species,species]');
mkdirSync(out, { recursive: true });
for (const id of argv[0]?.split(',') ?? defaultRules.hitBody.trial) {
  const row = hitBodyRow(id, shape);
  if (!row) throw new Error(`${id} has no ${shape} body`);
  const Ps = picturesOf(id, artOf(shape).tilt), B = bodiesOf(Ps, row), { w, h } = Ps[0], W = w * DIRS * Z, px = new Uint8Array(W * h * Ps.length * Z * 4);
  Ps.forEach((P, n) => {
    const inside = new Uint8Array(P.body.length);
    for (let p = 0; p < row.r.length; p++) cover(P, B[n], p, 0, (i) => { inside[i] |= 1 << p; });
    for (let side = 0; side < DIRS; side++) for (let q = 0; q < h; q++) for (let c = 0; c < w; c++) {
      const i = (side * h + q) * w + c, v = inside[i], edge = (c > 0 && inside[i - 1] !== v) || (q > 0 && inside[i - w] !== v);
      const ink = P.body[i] ? (v ? [110, 115, 110] : [225, 40, 30]) : v ? [255, 225, 110] : P.whole[i] ? [205, 205, 215] : [255, 255, 255];
      for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) {
        // (a picture's rows count up from the ground)
        const o = ((n * h + h - 1 - q) * Z + y) * W * 4 + ((side * w + c) * Z + x) * 4, line = edge && (x === 0 || y === Z - 1);
        px.set(line ? [30, 90, 220, 255] : [...ink, 255], o);
      }
    }
  });
  writeFileSync(`${out}/${id}-${shape}.png`, encodePng(W, h * Ps.length * Z, px));
  console.log(`${out}/${id}-${shape}.png: ${Ps.map((P) => `${P.action} ${P.k}`).join(', ')}`);
}
