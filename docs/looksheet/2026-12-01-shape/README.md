# The shape sheet (task G1b, 2026-12-01)

The render-side builders' `shape` block (src/rules/styles/profiles.ts; WORLDGEN3D Q23) on the 3D training range, for
the owner to pick from. The owner picks; Claude never picks. Until the owner picks, the neutral variant (b) ships,
marked provisional.

The owner's art direction for the rocks (docs/tasks/G1b.md answer 1) asks for "a small number of large, intentionally
shaped polygonal faces", "crisp edges with selective broad bevels", "balanced asymmetry" and "no excessive geometric
regularity". The variants move along that line: from boxes (a) to the boldest facets the proxy envelope allows (c), and
then add painted strokes (d).

## Pass marks (written before any capture)

A variant passes only when every mark holds:

1. **Mark 1**: every exposed top reads apart from its sides, ΔL\* ≥ 12 (`npx tsx scripts/toplint.ts --range`). The
   shape block changes geometry, not tone, so this mark is the same for every variant.
2. **The signal check still reads** sRGB (255, 102, 32) in every run (`node tools/three-signal.mjs <build>/index.html
   --query mesh=range`).
3. **The frame stays within 4.0 ms p95** of GPU time on the WebGL 2 backend at 1920 × 1080
   (`node tools/s2perf.mjs <build>/index.html 'mesh=range&backend=webgl&res=1920x1080&<variant>'`).
4. **The phantom-cover lint passes**: every gameplay-tier and kit piece is drawn within its tolerance of its proxy
   (`npx tsx scripts/rangelint.ts phantomCover --shape <chamfer>,<irr>,<strokes>`).

## Variants

| Id | Query | Chamfer (kit edges) | Irregularity (archetype facets) | Strokes per m² |
|---|---|---|---|---|
| a-flat | `chamfer=0&irr=0&strokes=0` | 0 | 0: proxy boxes | 0 |
| b-neutral (ships, provisional) | `chamfer=0.05&irr=0.5&strokes=0` | 0.05 m | 0.5 | 0 |
| c-bold | `chamfer=0.05&irr=1&strokes=0` | 0.05 m | 1: the full envelope | 0 |
| d-bold-strokes | `chamfer=0.05&irr=1&strokes=1.5` | 0.05 m | 1 | 1.5 |

The chamfer is capped at the kit tolerance (0.05 m), so no variant above 0.05 m is possible without a larger kit
tolerance. Frames: Charmander, the game camera at 11:00, three poses (the cover rocks, the terrace, the south waiting
stations): `<variant>-<pose>.jpg`. Command: `node tools/range3d.mjs <build>/index.html <dir> shape`.

## Results

Measured 2026-12-01 on the reference machine (Apple M3 Max, headed Chrome for Testing), branch `feat/g1b-range-render`.

| Variant | 1. Mark 1 (min ΔL\*) | 2. Signal (10 runs) | 3. GPU p95, WebGL 2, 1080p | 4. Phantom cover | Builders' triangles (kit / rocks / strokes) | Passes |
|---|---|---|---|---|---|---|
| a-flat | 12.8 (trunk on trunk) | 10 of 10 | 1.44 ms | pass | 1,462 / 40 / 0 | yes |
| b-neutral | 12.8 | 10 of 10 | 1.40 ms | pass | 2,719 / 198 / 0 | yes |
| c-bold | 12.8 | 10 of 10 | 1.42 ms | pass | 2,719 / 211 / 0 | yes |
| d-bold-strokes | 12.8 | 10 of 10 | 1.60 ms | pass | 54,599 / 351 / 52,076 | yes |

Every variant passes. The frames:

| Pose | a-flat | b-neutral | c-bold | d-bold-strokes |
|---|---|---|---|---|
| the cover rocks | [a](a-flat-cover-rocks.jpg) | [b](b-neutral-cover-rocks.jpg) | [c](c-bold-cover-rocks.jpg) | [d](d-bold-strokes-cover-rocks.jpg) |
| the terrace | [a](a-flat-terrace.jpg) | [b](b-neutral-terrace.jpg) | [c](c-bold-terrace.jpg) | [d](d-bold-strokes-terrace.jpg) |
| the south waiting stations | [a](a-flat-waiting-flight.jpg) | [b](b-neutral-waiting-flight.jpg) | [c](c-bold-waiting-flight.jpg) | [d](d-bold-strokes-waiting-flight.jpg) |

Notes for the pick:
- The rocks' proxy is a box (the owner's answer 1: no collider change), so even "c-bold" keeps every face within 10 cm
  of it: chunky, faceted blocks, not round boulders.
- Strokes (d) are cracks on rock and cliff sides and grain on trunks, about 52,000 triangles on the range (the strokes
  budget is 120,000); they cost about 0.2 ms of GPU time at p95.
- The owner offered an asset sheet for style cues (answer 1). It would help the next round: the facet count, the bevel
  width and the stroke style can all move toward it inside the same envelope.

## The owner's pick

Not yet made. b-neutral ships, provisional. The owner (2026-12-02) calls the faceted rocks temporary development
geometry: the next task redesigns them as natural formations with collision to match (ROADMAP F157). The chamfer and
stroke values still apply to the kit pieces.
