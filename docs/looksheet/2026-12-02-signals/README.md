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

## Results (2026-12-02)

Build: `feat/i2c-signal-language`, three 0.187.0, Apple M3 Max, headed Chrome for Testing, real GPU, WebGPU frames. The
marks, the presets, the occlusion and the silhouette frames are from `467654c`; the variant frames (grounds and in play)
from `c468216`, whose signals draw the same (the silhouette changed after it; none of those frames shows it).
Marks: `npx tsx tools/signalsheet.ts <build>/index.html docs/looksheet/2026-12-02-signals marks` (`results.json` holds
every number). The machine was shared with other work during the frame-time runs; paired runs against `main` are in
docs/RENDER3D.md "Signals (I2c)".

**8 of 8 variants pass every mark.**

| Variant | Keyline | Underlay | Hostile area pattern | 1. Lint | 2. Signals | 3. GPU p50 / p95 WebGL 2, live (≤ 4.0) | WebGPU p50 / p95 | Result | Sheet |
|---|---|---|---|---|---|---|---|---|---|
| k0u0p0 | thin 0.025 | light 0.2 | dashes | pass | pass (20/20) | pass 1.99 / 2.67 | 3.6 / 5.02 | **pass** | [contact](contact-k0u0p0.jpg) |
| k0u0p1 | thin 0.025 | light 0.2 | chevrons | pass | pass (20/20) | pass 2.04 / 2.67 | 3.68 / 5.15 | **pass** | [contact](contact-k0u0p1.jpg) |
| k0u1p0 | thin 0.025 | strong 0.55 | dashes | pass | pass (20/20) | pass 2.04 / 2.66 | 3.75 / 5.2 | **pass** | [contact](contact-k0u1p0.jpg) |
| k0u1p1 | thin 0.025 | strong 0.55 | chevrons | pass | pass (20/20) | pass 1.93 / 2.68 | 3.76 / 5.14 | **pass** | [contact](contact-k0u1p1.jpg) |
| k1u0p0 | thick 0.06 | light 0.2 | dashes | pass | pass (20/20) | pass 1.99 / 2.68 | 3.74 / 5.12 | **pass** | [contact](contact-k1u0p0.jpg) |
| k1u0p1 | thick 0.06 | light 0.2 | chevrons | pass | pass (20/20) | pass 2 / 2.73 | 3.81 / 5.18 | **pass** | [contact](contact-k1u0p1.jpg) |
| k1u1p0 | thick 0.06 | strong 0.55 | dashes | pass | pass (20/20) | pass 1.87 / 2.61 | 3.61 / 5.06 | **pass** | [contact](contact-k1u1p0.jpg) |
| k1u1p1 | thick 0.06 | strong 0.55 | chevrons | pass | pass (20/20) | pass 1.88 / 2.66 | 3.75 / 5.33 | **pass** | [contact](contact-k1u1p1.jpg) |

**Reading a contact sheet.** Rows, top to bottom: every scene kind (a mark each: own marker, own coat, aim, guard, own
warning; hostile warning, incoming, Raider tag; objective, hazard warning) over the lightest ground (a petal top, white,
`chargestone`), the darkest (a station glyph's side in shadow, `basin`) and the most saturated (lava, `meadow`); then in
play on the tile range, River Gorge, Chargestone Cave, the dusk lagoon and the generated 3D range. Columns: colour,
greyscale, simulated protanopia, deuteranopia, tritanopia.

**Also on the sheet** (`frames/`):
- `preset-*.jpg` and `contact-presets.jpg`: the four presets on the generated range, the shipped neutral look (rows:
  standard, protanopia, deuteranopia, tritanopia).
- `occlusion-hidden.jpg`, `occlusion-seen.jpg`: a Raider behind the 1.45 m cover rock draws nothing, body or tag (3
  enemies drawn); beside the rock, its body and tag (4 drawn).
- `silhouette-pond-main.jpg`, `silhouette-pond-i2c.jpg`: F160 at G1c's pond pose: `main` stipples Charmander with
  nothing in front of it; this branch does not. `silhouette-wall.jpg`: a wall between the lens and the Pokémon: the
  silhouette shows: the body's shape in the own colour's checker with a two-pixel dark keyline. `silhouette-prop.jpg`: a dissolving prop: no stipple (F125).

The owner picks: a variant, or parts of one (the keyline, the underlay, the pattern), and the presets. Claude does not
pick.
