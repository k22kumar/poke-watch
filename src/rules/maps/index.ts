// Every map a run can play with rules.world.source 'mesh': the authored maps (src/rules/maps/range.ts, every one
// under the world gates and the golden fingerprints) and the dev benches (EA2b's art bench), which are reached by name
// only and sit outside those gates. Callers that look a map up by id read this; callers that list the maps for a gate
// read `AUTHORED_MAPS`.
import type { AuthoredMap } from '../../world/ir';
import { AUTHORED_MAPS } from './range';
import { ART_BENCH } from './artbench';

export const BENCH_MAPS: Record<string, AuthoredMap> = { [ART_BENCH.id]: ART_BENCH };

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** the map named by `?mesh=` or `rules.world.map`, or undefined */
export function mapById(id: string): AuthoredMap | undefined {
  return has(AUTHORED_MAPS, id) ? AUTHORED_MAPS[id] : has(BENCH_MAPS, id) ? BENCH_MAPS[id] : undefined;
}

export const ALL_MAP_IDS = (): string[] => [...Object.keys(AUTHORED_MAPS), ...Object.keys(BENCH_MAPS)];
