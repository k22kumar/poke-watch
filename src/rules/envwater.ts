// The look of water (task EA2e; docs/ENVIRONMENT_ART.md 3.6, 6.3, 6.4; docs/RENDER3D.md "Environment art (EA2e)"):
// presentation only, never hashed, drawn only where the environment base is on (`?envart=1`, or the art bench) and
// `envwater` is not 0. Every number the look moves is here, as data (EA1 answer 2; D29).
//
// The look reads the world's liquid volumes as bodies of water, whatever their shape: today the level boxes of the
// liquid spaces, later the water step's natural volumes (D31 item 6; D43: "keep the water representation modular and
// replaceable"). Falls are found, not authored: where a body's edge spills over a drop into a lower body (D43: "temporary
// visual effects for falling water where physical behavior is not yet supported").
//
// The colours were measured on the concept pictures before any frame (docs/looksheet/2026-12-04-water
// concept-measures.json): the pool's deep teal L* 55-57, its shallows and the bed's light cells L* 68-72, the fall's sheet
// L* 75-76 with darker streaks L* 72-73, the splash and the cascades' white L* 90-96.

/** sRGB 0..1 */
export type Rgb = [number, number, number];

export interface WaterLook {
  // ---- the surface ----
  /** the colour where the water is deep (at `deepDepth` and below) and where it is shallow (no depth) */
  deep: Rgb; shallow: Rgb;
  /** the depth (m) at which the colour reaches `deep`; and the opacity at no depth and at `deepDepth` */
  deepDepth: number; opacityShallow: number; opacityDeep: number;
  /** the bed seen through the water: large flat stones (a cell pattern), lighter cells and darker seams. `bedCell` the
   *  cells' size (m), `bed` the strength (0 builds no node), `bedDepth` the depth (m) past which the bed is not seen */
  bedCell: number; bed: number; bedDepth: number; bedLight: Rgb; bedSeam: Rgb;
  /** the foam at the shore and round anything standing out of the water: its width (m), the ragged part (m), its
   *  colour, and its strength (0 builds no node) */
  foamWidth: number; foamRagged: number; foam: number; foamColour: Rgb;
  /** ripple rings moving out from the shore and round rocks: how many, their spacing (m), their speed (m/s), how far
   *  they reach (m), their strength (0 builds no node) */
  rings: number; ringSpacing: number; ringSpeed: number; ringReach: number; ring: number;
  /** the flow drawn on a body that spills (streaks carried toward the lip) and where a fall lands (agitation carried
   *  away from it): the speed (m/s) at a lip and at a landing, how far a landing's push reaches (m), the streaks' size
   *  (m) and strength, the white water at high speed (strength) */
  lipSpeed: number; landSpeed: number; landReach: number; streakSize: number; streak: number; whiteWater: number;
  /** sun glints: small bright flecks where ripples face the sun; strength (0 builds no node) and the flecks' size (m) */
  glint: number; glintSize: number;
  /** the sky's colour taken at a grazing view (a cheap reflection): strength (0 builds no node) */
  sky: number;
  /** the share of the colour that is self-lit (water reads its colour in shade too); the rest takes the world's light. The
   *  falls and the splash take their own share: thin falling water and spray glow, lit through (concept 04 and 09) */
  selfLit: number; fallSelfLit: number;
  // ---- falls ----
  /** a fall needs at least this drop (m); a lip may stand this far (m) from the edge of the body it falls into */
  minDrop: number; reach: number;
  /** the water's speed over the lip (m/s): the sheet's throw outward follows it */
  throwSpeed: number;
  /** the sheet's colour, its streaks' colour, the white at the lip and the foot, the opacity */
  fallColour: Rgb; fallStreakColour: Rgb; fallWhite: Rgb; fallOpacity: number;
  /** the streaks: across the sheet (per m), how fast they fall (m/s) */
  fallStreaks: number; fallSpeed: number;
  /** the splash at a fall's foot: solid white puffs (STYLE_NOTES §10). How many per metre of width, their radius (m)
   *  for a 1 m drop and per extra metre of drop, the largest radius, how much they swell and how fast (per s) */
  splashPerM: number; splashR: number; splashPerDrop: number; splashMax: number; splashSwell: number; splashRate: number;
  splashColour: Rgb;
  /** the mist over a tall fall's foot (F152): soft puffs drifting up. Per metre of width, from this drop (m) up, their
   *  size (m), opacity, rise (m/s); 0 per metre builds none */
  mistPerM: number; mistFrom: number; mistSize: number; mistOpacity: number; mistRise: number;
  // ---- the bake ----
  /** the water field's cell (m): shore distance, depth and flow per cell (render/world3d/water.ts) */
  cell: number;
}

const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

/** the look the bench draws: after concept pictures 04 and 09 */
export const WATER_LOOK: WaterLook = {
  deep: hex('#0a96a8'), shallow: hex('#1fbfd0'), deepDepth: 1.3, opacityShallow: 0.72, opacityDeep: 0.94,
  bedCell: 1.7, bed: 0.8, bedDepth: 1.6, bedLight: hex('#3fd0d6'), bedSeam: hex('#078fa6'),
  foamWidth: 0.16, foamRagged: 0.1, foam: 1, foamColour: hex('#eaf6fb'),
  rings: 3, ringSpacing: 0.4, ringSpeed: 0.22, ringReach: 1.5, ring: 1,
  lipSpeed: 1.2, landSpeed: 1.2, landReach: 4.5, streakSize: 0.35, streak: 0.7, whiteWater: 0.9,
  glint: 0.5, glintSize: 0.06,
  sky: 0.12,
  selfLit: 0.45, fallSelfLit: 0.8,
  minDrop: 0.3, reach: 1.2,
  throwSpeed: 0.9,
  fallColour: hex('#86cbf3'), fallStreakColour: hex('#5abdf4'), fallWhite: hex('#e6f5fd'), fallOpacity: 0.92,
  fallStreaks: 7, fallSpeed: 2.4,
  splashPerM: 1.8, splashR: 0.22, splashPerDrop: 0.12, splashMax: 0.95, splashSwell: 0.14, splashRate: 2.1,
  splashColour: hex('#e4f1fc'),
  mistPerM: 1.5, mistFrom: 2, mistSize: 2.6, mistOpacity: 0.4, mistRise: 0.5,
  cell: 0.125,
};

/** what a page asks for: the look, or null for today's water. On only where the environment base is (`envOn`) and
 *  `envwater` is not 0. Strength overrides, each a multiple of the look's: `envwfoam`, `envwring`, `envwbed`,
 *  `envwstreak`, `envwglint`, `envwsplash` (the splash's radii), `envwmist` (its count) */
export function envWaterOf(q: URLSearchParams, envOn: boolean): WaterLook | null {
  if (!envOn || q.get('envwater') === '0') return null;
  const L: WaterLook = structuredClone(WATER_LOOK);
  const k = (key: string): number | undefined => { const v = q.get(key); if (v === null || v === '') return undefined; const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : undefined; };
  const scale = (key: string, f: (m: number) => void) => { const m = k(key); if (m !== undefined) f(m); };
  scale('envwfoam', (m) => { L.foam *= m; });
  scale('envwring', (m) => { L.ring *= m; });
  scale('envwbed', (m) => { L.bed *= m; });
  scale('envwstreak', (m) => { L.streak *= m; L.whiteWater *= m; });
  scale('envwglint', (m) => { L.glint *= m; });
  scale('envwsplash', (m) => { L.splashR *= m; L.splashPerDrop *= m; L.splashMax *= m; });
  scale('envwmist', (m) => { L.mistPerM *= m; });
  return L;
}
