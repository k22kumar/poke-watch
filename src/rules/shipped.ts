// The shipped game's rules (task X1a, the cutover; D9, D46): the 3D training range on the 3D stack. The page, the mesh
// replay scenarios, the mesh-world gates and the developer roster's grading read SHIPPED_RULES; `src/rules/defaults.ts`
// keeps the tile defaults until X1b deletes the flags and their off paths, when these become the defaults (D8: no churn
// in tile-only code; docs/OVERHAUL_3D.md "Migration rules").
//
// pageSetup turns the page's URL parameters into what the page boots and the rule overrides each run gets. No query is
// the shipped game. `?tiles=1` (a dev parameter, until X1b) is the page as it was before the cutover: the frozen tile
// game, with the old flags (`?mesh=`, `?physics=rapier`, `?nav=navmesh`, `?render=three`) turning the 3D pieces on one by
// one, for the tile browser gates. Pure: tests/shipped.test.ts pins it in Node.
import { deepMerge, type DeepPartial } from '../core/util';
import { defaultRules, type Rules } from './defaults';

/** the shipped game's rule overrides over the defaults: Rapier, the navmesh, the generated 3D range, and the player's
 *  aimed attacks along the crosshair's line (D51, task AC; the eye rule, CL and F51, stays on for what the line does not
 *  decide: the replay aimbot's lens and pick). The shape switch stays off (D32) */
export const SHIPPED_RULES = {
  physics: { engine: 'rapier' },
  nav: { engine: 'navmesh' },
  world: { source: 'mesh', map: 'range' },
  aim: { viewSight: true, crosshairLine: true },
} as const satisfies DeepPartial<Rules>;

/** the defaults with SHIPPED_RULES over them: the shipped game's whole rule set (the roster's grading reads it) */
export const shippedRules = (): Rules => deepMerge(defaultRules, SHIPPED_RULES as DeepPartial<Rules>);

/** URL parameters that only the tile game reads: on the 3D page each prints a warning and changes nothing (X1a item 7;
 *  `cam` is the retired fixed views, D4) */
export const TILE_ONLY_PARAMS = ['loc', 'map', 'world', 'stage', 'stageTime', 'tp', 'cam'] as const;

/** what the page needs to know about the authored 3D maps (src/rules/maps, src/world/gen needsShapes) */
export interface MapCatalogue {
  /** an authored 3D map by that id exists */
  has(id: string): boolean;
  /** the map has shape objects (it loads only with the shape switch, `?shapes=1`) */
  needsShapes(id: string): boolean;
  ids(): string[];
}

export interface PageSetup {
  /** `?tiles=1`: the frozen tile game (dev only, until X1b) */
  tiles: boolean;
  physics: 'tiles' | 'rapier';
  nav: 'flow' | 'navmesh';
  render: 'tiles' | 'three';
  /** the authored 3D map a run plays, or null: the tile World */
  mesh: string | null;
  /** the shape switch (`?shapes=1`) */
  shapes: boolean;
  /** the rule overrides every run on this page starts from (the page adds its own per-run choices over them) */
  overrides: DeepPartial<Rules>;
  /** tile-only parameters the 3D page ignored */
  ignored: string[];
  /** a console warning for each parameter the page could not honour */
  warnings: string[];
}

/** The page's setup from its URL parameters (see the file header) */
export function pageSetup(params: URLSearchParams, maps: MapCatalogue): PageSetup {
  const warnings: string[] = [];
  const tiles = params.get('tiles') === '1';
  const shapes = params.getAll('shapes').includes('1');
  // ?mesh=<map>: another authored 3D map (the shape test ground, the art bench). A map with shape objects loads only
  // with the shape switch
  const meshParam = params.get('mesh');
  let mesh = meshParam !== null && maps.has(meshParam) ? meshParam : null;
  if (meshParam !== null && !mesh) warnings.push(`?mesh=${meshParam}: no authored 3D map by that name; known maps: ${maps.ids().join(', ')}`);
  if (mesh && !shapes && maps.needsShapes(mesh)) { warnings.push(`?mesh=${mesh} has shape objects: it loads only with the shape switch, ?shapes=1`); mesh = null; }
  if (tiles) {
    // the page before the cutover: every 3D piece off unless its old flag (or ?mesh=, which needs all of them) asks
    const physics = mesh || params.get('physics') === 'rapier' ? 'rapier' : 'tiles';
    const nav = mesh || params.get('nav') === 'navmesh' ? 'navmesh' : 'flow';
    const render = mesh || params.get('render') === 'three' ? 'three' : 'tiles';
    const overrides: DeepPartial<Rules> = { physics: { engine: physics }, nav: { engine: nav }, ...(mesh ? { world: { source: 'mesh', map: mesh, shapes } } : {}) };
    return { tiles, physics, nav, render, mesh, shapes, overrides, ignored: [], warnings };
  }
  const ignored = TILE_ONLY_PARAMS.filter((k) => params.has(k));
  for (const k of ignored) warnings.push(`?${k}= is a tile-game parameter: the 3D game ignores it (add ?tiles=1 for the old tile game, until it is deleted)`);
  const map = mesh ?? SHIPPED_RULES.world.map;
  const overrides = deepMerge<DeepPartial<Rules>>({}, SHIPPED_RULES as DeepPartial<Rules>, { world: { map, shapes } });
  return { tiles, physics: 'rapier', nav: 'navmesh', render: 'three', mesh: map, shapes, overrides, ignored, warnings };
}
