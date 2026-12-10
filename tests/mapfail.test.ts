// The map-failure message (src/ui/mapfail.ts; X1b-3 D10 item 12): the reason, then that nothing started; no menu that
// is gone (Settings → World went at X1b-2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapFailMessage } from '../src/ui/mapfail';

test('the map-failure message gives the reason, says no match started, and names no Settings menu', () => {
  for (const e of [new Error("rules.world.map: no authored map 'nowhere'"), 'a string']) {
    const m = mapFailMessage(e);
    assert.ok(m.startsWith(e instanceof Error ? e.message : e), m);
    assert.ok(m.endsWith('No match was started.'), m);
    assert.ok(!/Settings|seed/.test(m), m);
  }
});
