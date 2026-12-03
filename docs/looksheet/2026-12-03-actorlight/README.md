# Pokémon in the world's light: the sheet (task EA2a)

The owner compares how Pokémon stand in the 3D world from these frames, then in play (docs/POOL_BASIN.md M1). Claude
builds the sheet and measures it; it does not pick. The treatments are the presets of `src/rules/actorlight.ts`, picked
on the page with `?actorlight=<preset>` (docs/RENDER3D.md "Pokémon in the world's light").

## Pass marks

Written 2026-12-03, before any frame of the sheet was captured, and committed on their own so the order is on record
(docs/looksheet/README.md method; docs/ENVIRONMENT_ART.md 7.3).

1. **The switch off is today's frame.** A frame with no `actorlight` parameter and a frame with `actorlight=today` are
   byte-identical to the same pose captured from a build of `main` (1711450), at every sheet pose.
2. **In sun, the sprite keeps its drawn colours.** On the sun pose, inside the card's opaque pixels away from the cast
   and contact shadows, each preset's pixels equal today's within ±2 (8-bit sRGB, per channel, median over the card).
3. **In shade, the card darkens as the preset says.** On the shade pose (the card fully inside a wall's shadow at the
   fixed hour), the median luminance of the card's pixels, against today's, is within 0.05 of the preset's
   `(1 − shade) × tint` in linear light.
4. **Readability.** For the recommended preset: the roster camouflage lint (Q18.6) with the lit sprite colours passes in
   sun and in full shade on the `meadow` and `basin` bindings (`tests/actorlight.test.ts`); the signal check
   (`tools/three-signal.mjs`) and the visibility check (`tools/vischeck.mjs`, VR) pass with the preset on. A preset that
   fails any of these is still shown, marked fail, and is never offered as recommended.
5. **The frame stays within budget.** GPU time ≤ 4.0 ms p95 (`src/rules/styles/budgets.ts`) by `tools/s2perf.mjs` at
   1920 × 1080 on the WebGL 2 backend, S2's scene (240 actors frozen, the camera orbiting), on the range, for every
   preset; the cost over today is listed (docs/ENVIRONMENT_ART.md 6.8).
6. **A written comparison per pose**, by the owner's question: does the Pokémon look like it stands in the world, in sun
   and in shade, and can you still pick it out at once?

## The grid

- **Presets** (columns): `today` (the control), `cast`, `shade` (recommended, provisional), `world`.
- **Species** (rows): Tynamo (Tiny, the lowest eye), Charmander, Hariyama (Extra Large, 2.6 m), Eternatus (Extra Large,
  4.0 m, the largest drawn).
- **Tuning poses**, at the fixed hour (11:00, the sun 75° up):
  - `sun`: the firing field, at (2, 6) looking toward (0, −6), the dummies in frame;
  - `shade`: the shaded strip on the west face of a north wall, at (−29, −57) looking toward (−20, −57) (found by a ray
    to the sun over the range's top field: the strip is about 1 m wide, so a tall Pokémon is only partly in shade);
  - `low-sun` (information only, not the fixed hour): the `sun` pose at `tod=16`, where the cast shadow's shape shows.
- **Hold-out poses**, captured only at the end, never tuned against: the pond (16, 16) toward (26, 26) and the terrace
  (−22, 4) toward (−27, −6).
