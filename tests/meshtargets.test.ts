// Targets on markers (task X1a, docs/tasks/X1a.md item 8; WORLDGEN3D Q22.4): the 3D range's target set anchors to the
// range's named markers, at the places RANGE_TARGETS' spawn offsets gave; a set that names a marker the map lacks
// throws when the run starts. The tile range keeps RANGE_TARGETS on the spawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { MESH_TARGETS, RANGE_MESH_TARGETS, RANGE_TARGETS, type TargetSet } from '../src/rules/targets';
import { SHIPPED_RULES } from '../src/rules/shipped';
import { RANGE } from '../src/mods';
import { createRun, disposeRun, step } from '../src/sim/run';
import { replayHash } from '../src/sim/checksum';
import { botInput } from '../src/sim/bot';
import { targetGoal } from '../src/sim/targets';
import { worldOf } from '../src/sim/worldquery';

const run = (targets: TargetSet, overrides: unknown = SHIPPED_RULES) => createRun({ seed: 1, species: 'charmander', mode: RANGE, targets, ruleOverrides: overrides as never });

test('the 3D range plays its marker set; its places are RANGE_TARGETS\' spawn offsets', () => {
  assert.equal(MESH_TARGETS.range, RANGE_MESH_TARGETS);
  const ctx = run(RANGE_MESH_TARGETS);
  try {
    const T = ctx.targets!, [sx, sz] = worldOf(ctx).spawn;
    assert.equal(T.slot.length, RANGE_TARGETS.targets.length);
    RANGE_TARGETS.targets.forEach((r, k) => {
      const d = RANGE_MESH_TARGETS.targets[k];
      assert.deepEqual([d.species, d.kind], [r.species, r.kind], `target ${k}`);
      assert.equal(T.ax[k] + d.dx, sx + r.dx, `target ${k} x`);
      assert.equal(T.az[k] + d.dz, sz + r.dz, `target ${k} z`);
      // the patrol's loop is the same loop on the ground
      if (r.path) r.path.forEach(([px, pz], i) => {
        assert.equal(T.ax[k] + d.path![i][0], sx + px, `patrol point ${i} x`);
        assert.equal(T.az[k] + d.path![i][1], sz + pz, `patrol point ${i} z`);
      });
    });
  } finally { disposeRun(ctx); }
});

test('the marker set plays exactly as the spawn-offset set did on the 3D range', () => {
  const a = run(RANGE_MESH_TARGETS), b = run(RANGE_TARGETS);
  try {
    for (let t = 0; t < 600; t++) {
      step(a, botInput(a)); step(b, botInput(b));
      for (let k = 0; k < 4; k++) { const ia = a.targets!.slot[k], ib = b.targets!.slot[k]; if (ia >= 0 && ib >= 0) { const ga = targetGoal(a, ia), gb = targetGoal(b, ib); assert.deepEqual(ga, gb); } }
    }
    assert.equal(replayHash(a), replayHash(b));
  } finally { disposeRun(a); disposeRun(b); }
});

test('a target set that names a marker the map lacks throws when the run starts', () => {
  const missing: TargetSet = { id: 'missing', targets: [{ species: 'geodude', kind: 'dummy', from: 'marker', marker: 'no-such-marker', dx: 0, dz: 0 }] };
  assert.throws(() => run(missing), /no marker 'no-such-marker'/);
  // the tile range has no named markers
  assert.throws(() => run(RANGE_MESH_TARGETS, { worldgen: { arena: 'range' } }), /no marker 'target-1'/);
});
