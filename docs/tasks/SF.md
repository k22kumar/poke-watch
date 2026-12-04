# SF: Joins between shapes flicker when the camera turns

**Type:** production implementation (a rendering fix; frames looked at).

**Written:** 2026-12-04, main 09a1914 (`/design`, from the owner's walk 2 of the shape test ground).

**Assumes:** D32 (one shape system; the drawn form starts from the parts, "one shape source"); SH2 (the `part-solid`
builder, docs/SHAPES.md 3.9 item 7: `cutBetween` not called for parts); SH3 merged.

## Goal

The owner's words (2026-12-04, walk 2): "When I rotate the camera, the areas where the bridge connects to other surfaces
appear to flicker or change colour. The flickering appears to occur only during movement. Investigate the rendering
behaviour at these connection points. Their appearance should remain visually consistent during camera movement."

## Scope

1. **Confirm the cause.** The root bridge's deck (top 2.0 m, role `path`) runs 0.5 m into each terrace (top 2.0 m, role
   `ground`): two coplanar faces of different colours at one depth, so the depth test picks either from frame to frame.
   Check every other join on the test ground (the crest onto the arch terrace, the slopes' tops, the stair's steps, the
   legs under the crest) and the range for the same: coplanar, overlapping or touching faces drawn by two parts.
2. **Fix it in the renderer, generally:** a part's face that lies inside another collide part, or coplanar with another
   part's face and covered by it, is not drawn twice at one depth (cut it with `cutBetween`, src/render/world3d/solid.ts,
   or drop the covered piece, with a rule for which part's face wins, recorded). It must hold for any composed formation
   (D32 composition), not only the bridge. Collision, navigation and the hash do not change (the fix is the drawn form
   only: every golden and replay as recorded).
3. **Pin it:** a test over the built render faces: no two faces of different parts overlap coplanar in the presentation
   of the test ground (and of a yard of overlapping forms); the range's render triangles unchanged or the change named.
4. **Frames looked at** while the camera turns at each join (`tools/range3d.mjs`, headless; a short strip of frames, not
   one): no colour change between frames.

## Out of scope

The map's layout (the overlap stays: it keeps the collision seamless); depth-buffer precision for the whole scene,
unless the cause is shown to be that (report); the concept look's own builders (G1c), unless they show the same fault.

## Records to read

docs/SHAPES.md 3.5 (one shape source), 3.9 (items 5, 7), 3.10, 11; docs/RENDER3D.md (the world's builders, the
presentation); `src/render/world3d/builders.ts` (`SHAPE_BUILDERS`, `part-solid`), `src/render/world3d/solid.ts`
(`cutBetween`); `tests/presentation.test.ts`.

## Open questions

- **Decide now:** none.
- **Can wait:** which colour wins at a join (the bridge's path or the terrace's ground): record the rule chosen; the
  owner sees it in the frames.
- **Needs play:** turn the camera at the bridge's ends: steady colour?

## What to look for

- Turn the camera while standing at either end of the root bridge: the join keeps one colour, with no flicker.

## Gate profile

`render`.

## Stop conditions

A cause outside the world's builders (the depth buffer, a shader); a fix that changes collision, navigation or a
golden; a join the art pipeline (EA2d) must own instead.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
