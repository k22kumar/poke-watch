// The single framing source (src/rules/framing.ts, WORLDGEN3D Q7c, CL-Q8) and the anatomy table (src/rules/anatomy.ts,
// CL-Q2, CL-Q6): the camera's far bound, which the maps are sized for, and the generator's numbers are pinned here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultRules } from '../src/rules/defaults';
import { SPECIES, SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf } from '../src/rules/sizing';
import { ANATOMY_OVERRIDES, anatomyOf, maxEyeFraction } from '../src/rules/anatomy';
import { FRAMING, cameraClearance, cameraDistance, tallestBody } from '../src/rules/framing';
import { CAMERA, shippedCamera } from '../src/rules/camera';

const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

test('CL-Q8: the camera\'s far bound grows with the body between its least and the 9 m the maps are sized for, whatever the camera\'s values', () => {
  assert.equal(FRAMING.farMax, 9.0);
  assert.equal(cameraDistance(0.01), CAMERA.frame.min);
  assert.equal(cameraDistance(50), FRAMING.farMax);
  const x = shippedCamera((c) => { c.frame.k = 3; c.frame.min = 1; });
  assert.ok(near(cameraDistance(1.2, x), 3.6));
  assert.equal(cameraDistance(1, shippedCamera((c) => { c.frame.k = 50; c.frame.min = 50; })), FRAMING.farMax);
});

test('CL-Q8: the generator\'s camera numbers from the rules alone: ceiling 3.66, short side 10.18, keep-out 9.30 m', () => {
  assert.ok(near(tallestBody(), 4.0 * (2.4 / 2.69)), `the tallest body ${tallestBody()}`);
  assert.equal(maxEyeFraction(), 0.9);
  const c = cameraClearance();
  assert.equal(c.eye.toFixed(2), '3.21');
  assert.equal(c.ceiling.toFixed(2), '3.66');
  assert.ok(c.ceiling < 3.7, 'inside the 3.70 m clear height (Q7)');
  assert.equal(c.shortSide.toFixed(2), '10.18');
  assert.equal(c.keepOut.toFixed(2), '9.30');
  // no real species' eye exceeds the bound the generator is sized for
  for (const sp of SPECIES) if (!bodyOf(sp).authored) assert.ok(anatomyOf(sp).eye.up <= c.eye + 1e-9, `${sp.id}`);
});

test('CL-Q2, CL-Q6: the anatomy defaults by shape, no overrides; TW4: the attack origins by shape', () => {
  assert.deepEqual(ANATOMY_OVERRIDES, {}, 'CL adds no override (the lint finds every default eye inside its sprite)');
  const R = defaultRules, A = R.anatomy;
  for (const sp of SPECIES) {
    const a = anatomyOf(sp), b = bodyOf(sp), f = A.eye[sp.canon?.shape ?? ''] ?? A.eyeUnknown;
    assert.ok(near(a.height, b.height), `${sp.id}: the sim height`);
    assert.ok(near(a.eye.up, b.height * f.up) && near(a.eye.fwd, b.body * f.fwd), `${sp.id}: the eye from its shape`);
    assert.ok(a.eye.fwd <= b.body + 1e-12, `${sp.id}: the eye inside the footprint`);
    assert.ok(near(a.length, 2 * b.body) && near(a.width, 2 * b.body), `${sp.id}: length and width = the footprint diameter`);
    for (const [name, rows] of Object.entries(A.origins)) {
      const row = rows[sp.canon?.shape ?? ''] ?? rows.any, o = a.attacks[name];
      assert.ok(near(o.up, b.height * row.up) && near(o.fwd, b.body * row.fwd) && near(o.side ?? 0, b.body * (row.side ?? 0)), `${sp.id}: ${name} from its shape`);
      assert.ok(o.up < b.height && Math.hypot(o.fwd, o.side ?? 0) <= b.body * 1.15, `${sp.id}: ${name} on the body`);
    }
  }
  // the class enters only through the body: a continuous giant's eye grows with it
  const onix = anatomyOf(SPECIES_BY_ID.onix), steelix = anatomyOf(SPECIES_BY_ID.steelix);
  assert.ok(steelix.height > onix.height && steelix.eye.up > onix.eye.up, 'Steelix stands and sees higher than Onix');
  assert.ok(near(anatomyOf(SPECIES_BY_ID.tynamo).eye.up, 0.552 * 0.6, 1e-3), 'Tynamo, the lowest hero eye, 0.33 m');
});
