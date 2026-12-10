// WM (docs/OVERHAUL_3D.md "WorldModel"): the WorldModel contract. The tile adapter's tests (every tile map source
// reproduced at every tile centre, its contract shape, its cover rule) went with src/world/adapter.ts at X1b-3
// (docs/tasks/X1b-3.md "Record"); the generated maps' model tests are tests/worldgen.test.ts's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODEL_VERSION } from '../src/world/model';
import { MATERIAL_ROLES, isMaterialRole } from '../src/rules/materialroles';

test('WorldModel contract: version 4, the role union of Q16.2 with endgrain (F111)', () => {
  assert.equal(MODEL_VERSION, 4);
  assert.deepEqual([...MATERIAL_ROLES], ['ground', 'path', 'soil', 'rock', 'cliff', 'bed', 'floor', 'wall', 'roof', 'trim', 'cover', 'foliage', 'trunk', 'endgrain', 'objective', 'hazard']);
  assert.ok(!isMaterialRole('terrain') && !isMaterialRole('water'));
});
