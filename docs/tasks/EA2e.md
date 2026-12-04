# EA2e: Environment art: the look of water

**Type:** production implementation (shaders and effects, shown on the art bench). It ends with the owner's review of
the round (docs/POOL_BASIN.md M6).

**Written:** 2026-12-03, main b9dffe5.

**Assumes:** D29; D31 item 6 (water as a reusable volume, built by the shape system's water step); EA2b merged; EA1's
record (docs/ENVIRONMENT_ART.md parts 3.6, 4.5); docs/POOL_BASIN.md.

## Goal

The concept's pool, stream, falls and splash, drawn from the shape system's water volumes so every map and biome can use
them (and later lava and mud: D31 item 6). The owner's words (2026-12-03, D31 item 6): "Ensure that rendering, spatial
queries, environmental boundaries and navigation use a consistent authoritative representation."

## Scope

1. **Shaders and effects** (TSL on both backends): surface, depth colour, shore and bank blend, flowing streams, the
   waterfall, splash and mist; parameters in data.
2. **Drawn from the volume form:** surface, bed and volume as the water step defines them. Until that step lands, the
   bench shows the shaders on a stand-in volume clearly marked as such and kept out of every map.
3. **A round on the bench:** contact sheet beside pictures 04 and 09, the frame cost.

## Out of scope

The water volume's shape, navigation and rules (the shape system's water step), swimming and hazards (I4), the pool
basin map.

## Open questions

- **Needs the owner:** the round's contact sheet.

## Gate profile

`render`.

## Stop conditions

A water look that needs its own geometry representation apart from the shape system's volumes; a frame cost past the
budget without measurement.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.

## Record

### The owner's answers (2026-12-04, before any code; D43)

1. The stream and the waterfall before the water-shapes step: "Proceed with real water, stepped, as recommended. Keep the
   water representation modular and replaceable. Do not introduce permanent architectural constraints or design the
   terrain around temporary limitations of the current water system. Preserve the intended natural appearance of the
   stream, cascades and waterfall. Use temporary visual effects for falling water where physical behavior is not yet
   supported. Implement and validate the remaining water interactions during the water-shapes step."
   - Scope 2's stand-in volume is not built. The bench's stream is a chain of level pools, each a real liquid space that
     swims as today. The falls are drawn effects on real rock faces.
2. Water reacting to Pokémon: deferred to task WR, recorded as planned work (D43 item 2). This round keeps the water's
   surface shading open to a later reaction input.

### The round (2026-12-04)

- Built: docs/RENDER3D.md "Environment art (EA2e)". The sheet, its marks and results: docs/looksheet/2026-12-04-water.
- Deviations from the brief:
  - Scope 2's stand-in volume is replaced by real water, stepped (D43 item 1). The bench gained a cliff, a head pool, two
    stream pools on ledges, a bowl bed for the pond and two stepping stones.
  - "Drawn from the volume form": the look reads the model's liquid volumes as bodies with outlines of any shape. Today
    those are level boxes; the water step's volumes need the level-surface assumption lifted (F260).
- Open for the owner: the round's contact sheets (`sheet-a.jpg`, `sheet-b.jpg`), with the flow streaks under their mark
  at the stream pose (F257).
