# EA2a: Environment art: Pokémon stand in the world

**Type:** production implementation behind a default-off switch (the range and today's look stay unchanged until the
owner approves). It ends "ready to play" for the owner's review (docs/POOL_BASIN.md M1).

**Written:** 2026-12-03, main b9dffe5.

**Assumes:** D29; D3 (pixel billboards); D16, D26; EA1's record and the owner's answer 2 (docs/ENVIRONMENT_ART.md part
11); docs/POOL_BASIN.md; F190.

## Goal

The owner's words (2026-12-03, EA1 answer 2): "Implement sprite-shaped cast shadows and investigate environmental
lighting and shading for Pokémon. Preserve the original sprite artwork, outlines, colours, pixel resolution and
filtering. Environmental lighting may affect their rendered appearance, but it must not unnecessarily compromise Pokémon
identification, visibility or combat readability. Make the relevant lighting, shading and shadow parameters data-driven
and configurable so that we can test and compare different treatments."

## Scope

1. **The cast shadow:** each Pokémon card casts the shadow of its own pixel silhouette (a double-sided shadow pass, a
   sun-facing copy so it does not swing with the camera: docs/ENVIRONMENT_ART.md part 5.2); today's oval stays only
   where the shadow map does not reach.
2. **Light in shade (F190):** the card darkens in a cliff's or canopy's shadow as the world does, and keeps its drawn
   colours in sun; investigate ambient and sky light on the card.
3. **The contact darkening** under the feet, tried again (EA1 found its sample faulty).
4. **Data:** every parameter (shadow strength and softness, shade share, ambient share, contact) in one data record in
   `src/rules/`, with named presets to compare (today's look as one preset); a URL parameter picks a preset.
5. **Readability checks:** identification and combat readability under each preset (I2c's contrast lint, VR's
   visibility checks), in sun and shade, small and large Pokémon (Charmander, Tynamo, Hariyama and one Extra Large).
6. **A sheet of frames** (docs/looksheet/README.md method: pass marks before capture) and the frame cost, on the range's
   3D view with the switch on and on EA2b's art bench when it exists.

## Out of scope

The sprite art itself, its outline (part 5.3's alternatives need the owner's ruling), the world's materials (EA2b),
signals (I2c), any change visible with the switch off.

## Open questions

- **Decide now:** none.
- **Needs play:** which preset; what to look for: does the Pokémon look like it stands in the world, in sun and in
  shade, and can you still pick it out instantly in a fight?

## Gate profile

`render`. With the switch off every frame is byte-identical to today's.

## Stop conditions

Any change to the sprite pixels, outline or filtering; a readability lint that fails in a preset that is offered as
recommended; a frame cost past the budget (docs/ENVIRONMENT_ART.md part 6.8) without measurement.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
