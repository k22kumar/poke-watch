# EA2b: Environment art: the pipeline, materials, light and the art bench

**Type:** production implementation behind dev parameters (the range and today's look stay unchanged). It ends with the
owner's review of the first contact sheet (docs/POOL_BASIN.md M2).

**Written:** 2026-12-03, main b9dffe5.

**Assumes:** D29; D11, D12, D14 (the material family, the profile registry, the renderer); EA1's record (docs/ENVIRONMENT_ART.md
parts 3, 4, 6) and the owner's answers of 2026-12-03; docs/POOL_BASIN.md.

## Goal

The base every asset family stands on, reusable across maps and biomes. The owner's words (2026-12-03, EA1 answer 4):
"Prioritize reusable, modular, data-driven environmental systems and asset families rather than solutions specific to
this scene."

## Scope

1. **The pipeline** (docs/ENVIRONMENT_ART.md part 6.1): asset-family records in `src/rules/` (presentation, never
   hashed); Blender scripts in the repository with the version pinned (Blender 5.3.0 is installed); outputs committed,
   quantized and copied to `dist/art/env/`, content-hashed and fetched at load, never in `dist/index.html`; the loader
   (three's glTF loader or a format of our own: a D10 choice by measured size and load time).
2. **The material base:** I2a's family extended, not replaced: baked ambient occlusion (offline), ground blend weights
   (grass, dirt, moss, banks), world-space colour variation, lit-top tint (part 6.3); lighting and atmosphere values
   (part 6.4) as data per map.
3. **The art bench:** a walkable dev page with the gameplay camera and controls, the concept poses of pictures 04, 02,
   07 and 09 set up as fixed views, Pokémon present, assets laid out for review. Not the pool basin and not a
   collision test: pieces without the shape system have no collider or a plain box.
4. **The first round:** ground, paths, banks and the light at the bench's poses; a contact sheet beside the concept
   pictures (part 7.3 method: pass marks before capture), the frame cost against the budget (part 6.8).

## Out of scope

Rocks, cliffs and roots in their final form (EA2d, on the shape system), trees and plants (EA2c), water (EA2e), the
Pokémon card (EA2a), the range, the pool basin map (EA2f).

## Open questions

- **Decide now:** none (the loader is D10).
- **Needs the owner:** the contact sheet: does the ground and light read like the concept?

## Gate profile

`render`. Without the dev parameters every frame is byte-identical to today's; the page size stays under its limit.

## Stop conditions

A paid tool, an external asset or a large download (ask first); a frame cost past the budget without measurement; a
change visible on the range.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
