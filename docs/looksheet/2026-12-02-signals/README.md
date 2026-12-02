# The signal sheet (task I2c, 2026-12-02)

The owner picks the look of the signal language from these frames (D16). Claude builds the sheet and measures it; it
does not pick. Until the owner picks, the game ships the neutral values of `SIGNAL_LOOK` (`src/rules/signals.ts`),
marked provisional. Method: docs/looksheet/README.md.

## Pass marks

Written 2026-12-02, before any capture of this sheet existed, and committed on their own so the order is on record.

1. **The signal lint passes** for the variant: `npx tsx scripts/signallint.ts --query '<variant>'` exits 0. That is:
   every kind declares a shape, an icon and one occlusion rule; kinds differ by two or more static non-colour traits,
   the teams by two; meaningful variants by a static non-colour trait; no environment cue combines two reserved traits
   (the station cue uses none); a keyline tone reaches **3:1** (WCAG 2.x non-text contrast) against the lightest, the
   darkest and the most saturated resolved ground of every binding the 3D view can draw, at its fixed hour, in colour,
   greyscale and simulated protanopia, deuteranopia and tritanopia; every team colour preset keeps own and hostile
   **ΔE ≥ 20** apart in all five renderings.
2. **Signals keep their colour.** `node tools/three-signal.mjs <build>/index.html --query '<variant>'` prints `ok` on all
   20 lines: the check cards read (255, 102, 32) within ±2, and every scene kind's stroke reads its side's colour in the
   plain run and that value within ±2 in the four other variants, on both backends.
3. **The frame stays within budget.** GPU time ≤ 4.0 ms p95 by `tools/s2perf.mjs` at 1920 × 1080 on the WebGL 2 backend
   (the budget's baseline), S2's crowd live on the player, the range. WebGPU is listed for information.

A variant that fails any mark is still shown, marked fail.

## The grid

2 × 2 × 2 = 8 variants, the dev parameters of `signalLookFrom` (`src/rules/signals.ts`):

| | 0 | 1 |
|---|---|---|
| k: keyline (each band, a share of the mark's radius; at least 1 px) | thin, 0.025 (`sigkey=0.025`) | thick, 0.06 (`sigkey=0.06`) |
| u: underlay under ground areas (opacity) | light, 0.2 (`sigunder=0.2`) | strong, 0.55 (`sigunder=0.55`) |
| p: the hostile telegraph's area pattern | dashes (`sigpat=dash`) | chevrons (`sigpat=chevron`) |

The values are sample points, not picks. The shipped neutral values sit between them (keyline 0.035, underlay 0.35,
chevrons).

**Frames per variant** (1280 × 720, the 3D canvas alone, the HUD hidden):
- **The grounds the lint names.** Every scene kind, one mark each, over the lightest, the darkest and the most saturated
  resolved ground across all bindings (`scripts/signallint.ts --grounds`), as flat colour behind the signal composite
  (`?signalcheck&sigbg=`).
- **In play.** The game camera with Charmander and two Raiders in frame, a hostile area and line warning, an own warning,
  a thrown boulder, the coat and the guard, on: the tile range, River Gorge (seed 1), Chargestone Cave (seed 1), the
  dusk lagoon (Cascade Lagoon, its `dusk` variant, seed 1), and the generated 3D range (`?mesh=range`).

**One contact sheet per variant**: a row per frame, and columns for colour, greyscale and simulated protanopia,
deuteranopia and tritanopia (computed from the captured frame, `src/render/signalcolour.ts`).

**Also shown, once:** each team colour preset on one frame (the shipped neutral look); the occlusion rules on one Raider
(behind cover, then in view); the own silhouette before and after F125 (`main` against this branch at G1c's pond pose,
F160), behind a wall, and behind a dissolving prop.
