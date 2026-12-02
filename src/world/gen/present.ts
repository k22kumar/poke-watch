// The presentation record of an authored map (task G1b; src/world/presentation.ts): the skins `emit` wrote, the dressing
// `dress` places, and each station's presentation state from its record (rules/stationcues.ts). Pure and deterministic;
// it reads the model and never writes it, so nothing here can reach gameplayHash. G2a's generated maps take the same
// record: their skins come from `emit` and their stations from the recipe's station list.
import type { Rules } from '../../rules/defaults';
import { envelope } from '../../rules/envelope';
import { stationStateOf } from '../../rules/stationcues';
import type { ShapeLanguage } from '../../rules/styles/profiles';
import type { AuthoredMap } from '../ir';
import { PRESENTATION_VERSION, type Presentation, type StationCue } from '../presentation';
import { dress } from './dress';
import type { Emitted } from './emit';

const cache = new WeakMap<Emitted, Partial<Record<ShapeLanguage, Presentation>>>();

/** an authored map's presentation record (cached per emitted model and shape language; G1c: `set` picks the dressing
 *  set, the skins and the stations are the same in every language) */
export function presentAuthored(map: AuthoredMap, e: Emitted, rules: Rules, set: ShapeLanguage = 'block'): Presentation {
  let byLang = cache.get(e);
  if (!byLang) cache.set(e, (byLang = {}));
  let p = byLang[set];
  if (p) return p;
  const E = envelope(rules);
  const byName = new Map(e.model.markers.filter((m) => m.kind === 'station').map((m) => [m.name!, m]));
  // a station owns its space when no other station or marker stands in it (a pen, a pool tier, a shelf): its surfaces
  // are muted while it waits; a station on the shared field shows its plate only
  const users = new Map<string, number>();
  for (const s of map.ir.stations) users.set(s.space, (users.get(s.space) ?? 0) + 1);
  for (const m of map.ir.markers) users.set(m.space, (users.get(m.space) ?? 0) + 1);
  const stations: StationCue[] = map.ir.stations.map((s) => {
    const mk = byName.get(s.id);
    if (!mk) throw new Error(`present: station '${s.id}' has no marker in ${map.id}`);
    const c: StationCue = { name: s.id, position: [...mk.position], space: s.space, ownsSpace: users.get(s.space) === 1, reachable: s.reach.length > 0, state: stationStateOf(s.cue) };
    if (s.cue !== undefined) c.cue = s.cue;
    return c;
  });
  p = { version: PRESENTATION_VERSION, skins: e.skins, dressing: dress(e.model, map, E, 0, 0, set), stations };
  byLang[set] = p;
  return p;
}
