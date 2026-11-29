// The narrow clear-width rung against the navmesh (owner, D14, 2026-11-25; ROADMAP F77): on generated maps a 1.20 m neck
// is open to the 5-cell narrow agent at every plan offset and refused to Large. The neck is built with the 3D kit (a
// wall across a field with one gap, scripts/lib/necks.ts) and moved by 0..9 cm against the navmesh's 0.1 m cells.
// The Large rung (1.60 m, owner 2026-11-28, ROADMAP F142) is held the same way against the 7-cell Large agent.
// scripts/rungcheck.ts prints the same for every width (docs/tasks/G1a.md has the table).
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

test('F142 (owner, 2026-11-28): a 1.60 m gap is open to the 7-cell Large agent, there and back, at every plan offset, and refused to Extra Large', () => {
  assert.equal(defaultRules.gen.widths.large, 1.6);
  assert.equal(defaultRules.nav.groups.large.radius, 7);
  const open = neckOpen(defaultRules.gen.widths.large, defaultRules, true);
  assert.equal(open.length, 10);
  open.forEach(([narrow, large, xl], k) => {
    assert.ok(narrow && large, `narrow and Large through 1.60 m and back at +${k} cm`);
    assert.ok(!xl, `Extra Large refused at +${k} cm`);
  });
});
