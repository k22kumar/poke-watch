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
import { partnerHeight } from '../src/rules/sizing';
import { createRun} from '../src/sim/run';
import { QF, SK} from '../src/sim/spatial';
import { combatFlags } from '../src/sim/aim';

// The painters build ImageData; Node has no such global (the browser does). A minimal stand-in: width, height, RGBA bytes.
class ImageDataShim {
  width: number; height: number; data: Uint8ClampedArray; colorSpace = 'srgb';
  constructor(a: number | Uint8ClampedArray, b: number, c?: number) {
    if (typeof a === 'number') { this.width = a; this.height = b; this.data = new Uint8ClampedArray(a * b * 4); }
    else { this.data = a; this.width = b; this.height = c ?? a.length / 4 / b; }
  }
}
(globalThis as { ImageData?: unknown }).ImageData ??= ImageDataShim;


// ------------------------------------------------------------------------------------------------ one height, every reader (G4)

// ------------------------------------------------------------------------------------------------ bodies (G5 – G8)

// ------------------------------------------------------------------------------------------------ shots and beams (G11)

test('wall tops: combatFlags opts every player attack trace in', () => {
  const on = createRun({ seed: 1, species: 'cyndaquil' });
  assert.equal(combatFlags(on) & QF.tops, QF.tops);
  assert.equal(combatFlags(on) & QF.foliage, QF.foliage, 'the foliage policy is unchanged');
  void SK; void partnerHeight;
});
