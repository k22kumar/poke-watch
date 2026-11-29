// The narrow clear-width rung against the navmesh (owner, D14, 2026-11-25; ROADMAP F77): on generated maps a 1.20 m neck
// is open to the 5-cell narrow agent at every plan offset and refused to Large. The neck is built with the 3D kit (a
// wall across a field with one gap, scripts/lib/necks.ts) and moved by 0..9 cm against the navmesh's 0.1 m cells.
// scripts/rungcheck.ts prints the same for every width (the Large rung's result is in docs/tasks/G1a.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup/nav';
import { defaultRules } from '../src/rules/defaults';
import { neckOpen } from '../scripts/lib/necks';

test('D14: a 1.20 m neck is open to the 5-cell narrow agent at every plan offset and refused to Large', () => {
  assert.equal(defaultRules.gen.widths.narrow, 1.2);
  assert.equal(defaultRules.nav.groups.narrow.radius, 5);
  const open = neckOpen(defaultRules.gen.widths.narrow, defaultRules);
  assert.equal(open.length, 10);
  open.forEach(([narrow, large, xl], k) => {
    assert.ok(narrow, `narrow through 1.20 m at +${k} cm`);
    assert.ok(!large && !xl, `Large and Extra Large refused at +${k} cm`);
  });
});
