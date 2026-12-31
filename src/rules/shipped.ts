// The page's URL setup (task X1a, the cutover; X1b-1, D52). Since X1b-1 the rule defaults (`src/rules/defaults.ts`) are
// the shipped game: Rapier, the navmesh, the generated 3D range and the player's aimed attacks along the crosshair's line
// (D51). The page has no tile game: `?tiles=1` and the old flags (`?physics=`, `?nav=`, `?render=`) are retired and, like
// the tile-only parameters, print a warning and change nothing. `?mesh=<map>` still opens another authored 3D map.
//
// pageSetup turns the page's URL parameters into the map the page plays and the rule overrides each run gets. Pure:
// tests/shipped.test.ts pins it in Node.
import type { DeepPartial } from '../core/util';
import { defaultRules, type Rules } from './defaults';

/** URL parameters that only the tile game read: the page prints a warning for each and changes nothing (X1a item 7) */
export const TILE_ONLY_PARAMS = ['loc', 'map', 'world', 'stage', 'stageTime', 'tp'] as const;
/** the retired dev parameters (X1b-1, D52): the tile game (`?tiles=1`) and the flags that turned the 3D pieces on one by
 *  one before the cutover. The page prints a warning for each and changes nothing */
export const RETIRED_PARAMS = ['tiles', 'physics', 'nav', 'render'] as const;
/** the retired camera experiment (TW3-P, D69): its switch and its saved cameras. The game opens with its own camera, which
 *  is the one the experiment chose; `?cam=<path>:<value>,…` carries changes to it (src/rules/camera.ts) */
export const RETIRED_CAMERA_PARAMS = ['camx', 'campreset'] as const;
/** the retired HUD switch (HC-P, D77): the game has one HUD, the one that `?hud=split` opened as a trial */
export const RETIRED_HUD_PARAMS = ['hud'] as const;

/** what the page needs to know about the authored 3D maps (src/rules/maps, src/world/gen needsShapes) */
export interface MapCatalogue {
  /** an authored 3D map by that id exists */
  has(id: string): boolean;
  /** the map has shape objects (it loads only with the shape switch, `?shapes=1`) */
  needsShapes(id: string): boolean;
  ids(): string[];
}

export interface PageSetup {
  /** the authored 3D map a run plays */
  mesh: string;
  /** the shape switch (`?shapes=1`) */
  shapes: boolean;
  /** the rule overrides every run on this page starts from (the page adds its own per-run choices over them) */
  overrides: DeepPartial<Rules>;
  /** tile-only and retired parameters the page ignored */
  ignored: string[];
  /** a console warning for each parameter the page could not honour */
  warnings: string[];
}

/** The page's setup from its URL parameters (see the file header) */
export function pageSetup(params: URLSearchParams, maps: MapCatalogue): PageSetup {
  const warnings: string[] = [];
  const shapes = params.getAll('shapes').includes('1');
  // ?mesh=<map>: another authored 3D map (the shape test ground, the art bench). A map with shape objects loads only
  // with the shape switch
  const meshParam = params.get('mesh');
  let mesh = meshParam !== null && maps.has(meshParam) ? meshParam : null;
  if (meshParam !== null && !mesh) warnings.push(`?mesh=${meshParam}: no authored 3D map by that name; known maps: ${maps.ids().join(', ')}`);
  if (mesh && !shapes && maps.needsShapes(mesh)) { warnings.push(`?mesh=${mesh} has shape objects: it loads only with the shape switch, ?shapes=1`); mesh = null; }
  const ignored: string[] = [];
  for (const k of TILE_ONLY_PARAMS) if (params.has(k)) { ignored.push(k); warnings.push(`?${k}= is a tile-game parameter: the game ignores it (the tile game was removed at X1b)`); }
  for (const k of RETIRED_PARAMS) if (params.has(k)) { ignored.push(k); warnings.push(`?${k}= is retired: the game ignores it (the 3D game is the only game since X1b)`); }
  for (const k of RETIRED_CAMERA_PARAMS) if (params.has(k)) { ignored.push(k); warnings.push(`?${k}= is retired: the game opens with its own camera (TW3-P)`); }
  for (const k of RETIRED_HUD_PARAMS) if (params.has(k)) { ignored.push(k); warnings.push(`?${k}= is retired: the game has one HUD (HC-P)`); }
  const cam = params.get('cam');
  // changes to one of the experiment's other cameras would mean something else on this one; and before `cam` carried
  // values, it named a fixed view (D4)
  if (cam !== null && params.has('campreset') && params.get('campreset') !== '9') { ignored.push('cam'); warnings.push('?cam= holds changes to a saved camera the game no longer has: the game ignores them (TW3-P)'); }
  else if (cam && !cam.includes(':')) { ignored.push('cam'); warnings.push(`?cam=${cam}: no camera values in it (path:value,...); the fixed views are retired`); }
  const map = mesh ?? defaultRules.world.map;
  return { mesh: map, shapes, overrides: { world: { map, shapes } }, ignored, warnings };
}
