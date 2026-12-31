// The crosshair's shapes (src/ui/reticle.ts; tasks HU and TW4). The test stood in tests/hudmodel.test.ts until the corner
// HUD it shared that file with went (HC-P).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reticleSize, reticleSvg } from '../src/ui/reticle';

test('the reticle: a blocked shot is a change of shape, not only of colour', () => {
  // (X1b-2: the old HUD's ticks and its 28 px box went with it, F139; the ring is the crosshair)
  const ring = reticleSvg('plain'), open = reticleSvg('blocked');
  assert.ok(ring.includes('<circle r="15"') && !ring.includes('rotate('), 'a whole ring');
  assert.ok(!open.includes('<circle r="15"') && (open.match(/rotate\(/g) ?? []).length === 8 && open.includes('M -13 13 L 13 -13'), 'blocked: four corners (drawn twice, edge and line) and a bar across');
  assert.equal(reticleSvg('far'), ring, 'past the reach it is the plain shape, dimmed (RETICLE.far.opacity)');
  assert.match(reticleSize(), /vh/, 'it scales with the view');
});
