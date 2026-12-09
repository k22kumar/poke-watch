// The navigation seam (task I3; sim/navseam.ts, docs/OVERHAUL_3D.md "Navigation (I3)"): the F2 shore search on the
// navmesh is bounded, and the navigation hash matches the one recorded on the Mac. X1b-1: the flag-off and single-flag
// tests went with the tile game (D8); the Hold scenario's steering test is G2b's and the run-time rebuild I4's (named
// skips, tests/x1bskips.test.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import './setup/physics';
import './setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { worldOf} from '../src/sim/worldquery';
import { NO_INPUT } from '../src/sim/types';
import { RANGE } from '../src/mods';
import { NAVHASH_MAPS, navHash } from '../scripts/navhash';

/** X1b-1: a run on the 3D range (the defaults); the tile runs on single flags went with the tile game (D8) */
const run = () => createRun({ mode: RANGE, seed: 1, species: 'totodile' });

test('F2 on the navmesh: a swimmer\'s shore search reads at most 289 locate buckets and lands on reached ground', () => {
  // X1b-1: the 3D range's pond (x 18 to 34, z 20 to 32, its surface 0.25 m under the field), in place of River Gorge's
  // tile river
  const ctx = run();
  try {
    const W = worldOf(ctx), B = ctx.nav!;
    step(ctx, NO_INPUT);
    let found = 0, worst = 0;
    for (let x = 18.5; x < 34; x += 1.5) for (let z = 20.5; z < 32; z += 1.5) {
      const y = -0.25;
      for (const [wide, diag] of [[false, false], [true, true], [true, false]] as const) {
        const s = B.shoreFor(W, x, y, z, wide, diag);
        const g = wide ? (diag ? 1 : 2) : 0, G = B.nav!.graphs[g];
        worst = Math.max(worst, G.visited);
        if (!s) continue;
        found++;
        const F = B.fieldOf(W, 'player', g)!, P = new Float64Array(3), p = G.locate(s[0], y, s[1], 0.05, P);
        assert.ok(p >= 0 && F.cost[p] < Infinity, 'on a polygon the player field reaches');
        assert.ok(Math.hypot(s[0] - x, s[1] - z) <= ctx.rules.nav.shoreReach + 1e-9);
      }
    }
    assert.ok(found > 10, `${found} shores found`);
    assert.ok(worst <= 289, `at most 289 buckets read (worst ${worst})`);
  } finally { disposeRun(ctx); }
});

test('the navigation hash of the shape test ground matches the one recorded on the Mac (tests/fixtures/navhash.json)', () => {
  // X1b-1: scripts/navhash.ts hashes the authored maps (the range and the shape test ground; River Gorge's tile map before)
  const want = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, 'fixtures/navhash.json'), 'utf8')).hashes as Record<string, string>;
  const [id, seed] = NAVHASH_MAPS[1];
  assert.equal(navHash(id, seed).hash, want[`${id}@${seed}`]);
});
