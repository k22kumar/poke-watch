# The concept sheet (task G1c, 2026-12-02)

The 3D training range drawn in the language of the owner's concept art (docs/reference/range-concept), on today's
layout and collision, for the owner to pick from. The owner picks; Claude never picks. Until the pick, `?mesh=range`
draws what it drew before this task, and each variant is reached by dev URL parameters.

The criteria are the style notes: [STYLE_NOTES.md](STYLE_NOTES.md), written from the pictures before any builder work.

## Pass marks (written and committed before any capture)

A variant passes only when every mark holds. Marks 1 to 4 are G1b's (docs/looksheet/2026-12-01-shape), run on the
variant's own colour binding. Marks 5 to 9 are new.

1. **Mark 1:** every exposed top reads apart from its sides, ΔL\* ≥ 12, for every role and every top treatment the
   variant draws, muted variants included (`npx tsx scripts/toplint.ts --range` with the variant's parameters).
2. **The signal check reads** sRGB (255, 102, 32) within ±2 in every run, on both backends
   (`node tools/three-signal.mjs <build>/index.html --query '<variant>'`).
3. **The frame stays within 4.0 ms p95** of GPU time on the WebGL 2 backend at 1920 × 1080, S2's 240-actor crowd
   (`node tools/s2perf.mjs <build>/index.html '<variant>&backend=webgl&res=1920x1080'`).
4. **The phantom-cover lint passes:** every gameplay-tier and kit piece is drawn within its tolerance of its proxy.
5. **The affordance lint passes with no new exempt pair.** On the `meadow` binding the known pair stays the known pair
   (walkable against soil, ROADMAP F151). On the new binding no pair is exempt.
6. **Roster camouflage stays under G1b's line:** for every range target and featured hero, against every role it can
   stand before, under half of the sprite's opaque pixels are camouflaged (ΔL\* < 12 and ΔE < 20).
7. **Phantom concealment is 0:** no body is hidden on screen that the sim sees, and dressing covers no body point.
8. **Dressing faults are 0:** no decoration in reachable space is taller than the decoration limit (0.23 m today), none
   stands in a keep-out, and no backdrop piece stands within 9.30 m of the play edge.
9. **Each triangle budget holds:** world ≤ 150,000, dressing ≤ 250,000 and ≤ 6,000 instances, backdrop ≤ 150,000,
   strokes ≤ 120,000 (`RENDER_BUDGET`, WORLDGEN3D Q20).

Also checked for every variant, as the task's gates: the map fingerprints do not move (`range` 6170447a390f2134,
`range-slice` c2dcd2c4864ab720), and the page without variant parameters draws the same frames as `main`.

A variant that fails a mark is still shown, marked fail.

## Variants (one variable at a time)

| Id | What changes |
|---|---|
| a-today | nothing: `b-neutral` on `meadow`, the control |
| b-colour | the new binding's colour and light on today's shapes |
| c-shape | the new builders and dressing on today's colours |
| d-concept | everything: colour, light, shapes, plants, backdrop, water, shadows, wear marks |

`d-concept` is the variant the owner asked for. `b-colour` and `c-shape` show which change does what.

Named variables, each shown on `d-concept` with and without: the ink, the water's opacity (the owner's 0.78 against the
art's), worn ground, and the key share (the owner's 0.65 against the art's 0.72).

## Frames

The game camera at 11:00 with a creature in frame, 1280 × 720.

- Poses: the cover rocks, the terrace and the south waiting stations (G1b's three), the pond, the spawn looking at the
  firing field, and one view toward the backdrop.
- Every variant with Charmander. `d-concept` also with Tynamo (the lowest eye) and Hariyama.
- A contact sheet puts each `d-concept` frame beside the nearest concept picture.

Results, the frames and the owner's pick follow below once the captures exist.
