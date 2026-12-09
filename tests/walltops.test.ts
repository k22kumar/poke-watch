// R1b wall tops (docs/SIZING.md "Wall tops", ledger §23): a wall prop (tree, fence, boulder, building) is solid only up to
// its measured height (PROP_RULES top → World.wallTop) for every reader that opts in: the player's spatial attack traces
// (QF.tops through combatFlags) and a body given the crossing permission (`over`; no driver gives it
// before R6d). Bare walls and the map edge stay infinite; without the opt-in every wall is infinite, as before R1b.
//
// The scenes run on a private flat world copied from the authored meadow (as tests/aim3d.test.ts does), with props written
// the way the map builder writes them and the wall tops rebuilt from them (world/tiles.ts wallTopsOf).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { readFileSync } from 'node:fs';
import { partnerHeight } from '../src/rules/sizing';
import { createRun} from '../src/sim/run';
import { QF, SK} from '../src/sim/spatial';
import { combatFlags } from '../src/sim/aim';
import { PROP_RULES, type ArenaPropKind } from '../src/world/tiles';
import { arenaSprites } from '../src/render/tileart';
import { TEXELS_PER_METRE } from '../src/assets/art';

// The painters build ImageData; Node has no such global (the browser does). A minimal stand-in: width, height, RGBA bytes.
class ImageDataShim {
  width: number; height: number; data: Uint8ClampedArray; colorSpace = 'srgb';
  constructor(a: number | Uint8ClampedArray, b: number, c?: number) {
    if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); }
    else { this.data = a; this.width = b; this.height = c ?? a.length / 4 / b; }
  }
}
(globalThis as { ImageData?: unknown }).ImageData ??= ImageDataShim;


// ------------------------------------------------------------------------------------------------ the height table (G10)

const BIOME_PALETTES = ['meadow', 'badlands', 'frost', 'dusk', 'forest', 'moon', 'chargestone', 'volcano'];
/** the sprite keys a prop kind is drawn with (render/tilestage.ts: a `tree` draws `tree` or `tree3` by its variant) */
const SPRITE_KEYS: Partial<Record<ArenaPropKind, string[]>> = { tree: ['tree', 'tree3'] };
/** a sprite's drawn height (m): its highest pixel the billboard shader keeps (alpha ≥ 0.5) above the card's foot, at the
 *  card's unstretched size (TEXELS_PER_METRE px per m) */
function drawnHeight(im: { width: number; height: number; data: Uint8ClampedArray }): number {
  for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) if (im.data[(y * im.width + x) * 4 + 3] / 255 >= 0.5) return (im.height - y) / TEXELS_PER_METRE;
  return 0;
}

test('wall tops: every wall prop carries its tallest unstretched drawn height, rounded up to 0.05 m (painter drift gate)', () => {
  // the conventions the measurement copies from the renderer, checked in its source so a change there fails here
  const stage = readFileSync(new URL('../src/render/tilestage.ts', import.meta.url), 'utf8');
  assert.ok(stage.includes("if (p.kind === 'tree') key = ['tree', 'tree3', 'tree'][p.variant % 3];"), 'tree variants: tree, tree3');
  assert.ok(stage.includes('d[o + 3] = e.w / 16; d[o + 4] = e.h / 16;'), 'a prop card is its sprite at 16 px per m');
  assert.ok(stage.includes('if (c.a < 0.5) discard;'), 'the billboard shader keeps alpha ≥ 0.5');
  assert.ok(stage.includes('const y = m.elev[(p.y + p.h - 1) * W + p.x];'), "a card stands on its bottom-left tile's elevation (wallTopsOf's footing)");
  assert.equal(TEXELS_PER_METRE, 16);
  const sets = BIOME_PALETTES.map((b) => arenaSprites(b));
  for (const kind of Object.keys(PROP_RULES) as ArenaPropKind[]) {
    const R = PROP_RULES[kind];
    if (!R.wall) { assert.equal(R.top, undefined, `${kind}: only wall props carry a top (low props have their platform)`); continue; }
    let max = 0;
    for (const S of sets) for (const key of SPRITE_KEYS[kind] ?? [kind]) {
      const im = S.get(key);
      assert.ok(im, `${kind}: sprite ${key} painted`);
      max = Math.max(max, drawnHeight(im as never));
    }
    const want = Math.ceil(max / 0.05 - 1e-9) * 0.05;
    assert.ok(R.top !== undefined && Math.abs(R.top - want) < 1e-9, `${kind}: table top ${R.top} m; the art is ${max} m, so ${want.toFixed(2)} m`);
    assert.ok(R.top! >= max - 1e-9, `${kind}: the top never sits under the drawn prop`);
  }
});

// ------------------------------------------------------------------------------------------------ one height, every reader (G4)

// ------------------------------------------------------------------------------------------------ bodies (G5 – G8)

// ------------------------------------------------------------------------------------------------ shots and beams (G11)

test('wall tops: combatFlags opts every player attack trace in', () => {
  const on = createRun({ seed: 1, species: 'cyndaquil' });
  assert.equal(combatFlags(on) & QF.tops, QF.tops);
  assert.equal(combatFlags(on) & QF.foliage, QF.foliage, 'the foliage policy is unchanged');
  void SK; void partnerHeight;
});
