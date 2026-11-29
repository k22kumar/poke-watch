// The browser half of scripts/worldhash.ts: every authored map's gameplayHash, computed in the page (bundled by esbuild)
import { AUTHORED_MAPS } from '../../src/rules/maps/range';
import { defaultRules } from '../../src/rules/defaults';
import { generateAuthored } from '../../src/world/gen';
import { gameplayHash } from '../../src/world/hash';
(globalThis as unknown as { WORLDHASH: Record<string, string> }).WORLDHASH = Object.fromEntries(Object.entries(AUTHORED_MAPS).map(([id, m]) => [id, gameplayHash(generateAuthored(m, defaultRules).model)]));
