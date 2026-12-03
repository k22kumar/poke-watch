# CT: The camera in tight spaces

**Type:** production implementation (bug fix on a validated mechanic). Start with the `diagnosing-bugs` loop: one
deterministic repro per case before any fix.

**Written:** 2026-12-02, main 1ad9277.

**Assumes:** D4; the owner's camera decision of 2026-11-28 (camera T is the game's camera: docs/CAMERA.md "The game's
camera", docs/tasks/camera-review.md "The owner's decision"); WORLDGEN3D CL-Q8 and CL-Q9 as amended; follow-through
rejected (2026-11-28); `docs/DESIGN.md` Camera row (validated).

## Goal

The owner's words (2026-12-02, after playing `?mesh=range`):

> When moving up stairs with walls on both sides, the camera sometimes appears to switch into a first-person
> perspective. This happens during normal movement and sometimes when dashing.
>
> The camera also appears to clip into the Pokémon or the ground, although I could not determine exactly what was
> happening.
>
> The camera should maintain a stable and intuitive third-person perspective, including when moving through confined
> spaces and dashing near geometry.
>
> Jumping onto the edges of rocks from the side sometimes causes unexpected camera behaviour. [...] Review camera
> behaviour and movement when jumping onto, landing on, and moving along the edges of rocks. Both should feel stable and
> predictable.
>
> Sometimes, when I enter the water and travel downward, the camera suddenly behaves abnormally. I cannot pinpoint
> exactly what is happening, but the transition feels abrupt and broken. [...] The camera should remain stable and
> provide a smooth, consistent third-person view throughout the transition.

## Scope

Four cases, on the 3D range (`?mesh=range`), the camera side only:
1. **Stairs between walls.** The lens reaches the eye (a first-person view) while walking and while dashing.
2. **The lens inside the Pokémon or the ground.** Find where it happens first: the owner could not say.
3. **Jumping onto a rock's edge from the side**, landing on it and moving along it.
4. **Entering water and going down.** Suspect first: `LENS_MASK` in `src/render/rigworld.ts` stops the lens at liquid
   surfaces, so the arm may snap in when the lens crosses the surface.

For each case:
- Reproduce it headless with a scripted input track. Record the lens path per frame (distance to the eye, pull-in
  state, hops).
- Name the cause in the record.
- Fix it inside the camera law: the numbers stay in `src/rules/framing.ts` (`FRAMING.law`, `FRAMING.lawOf`) and the
  rig in `src/render/rig3d.ts` / `src/render/rigworld.ts`.
- Pin it with a regression test beside `tests/rig3d.test.ts`.
- Set a measurable acceptance per case (D10): for example the lens never closer to the eye than a set share of the
  arm except where the law allows it, the lens never inside the body's card or a solid, and no frame-to-frame lens jump
  above a set size except a recorded hop. Derive the numbers from the law's own values and record them.

## Out of scope

- The framing values for open spaces (validated).
- Follow-through (rejected).
- The tile camera (frozen, D8).
- Room sizes (F138, a map rule).
- The body's movement on rock edges: task EG. If a case is caused by the body, name it and hand it to EG.
- The fade of props between the lens and the Pokémon (I2b), unless a case needs it.

## Records to read

- docs/CAMERA.md "The game's camera".
- docs/tasks/camera-review.md "The owner's decision".
- docs/WORLDGEN3D.md CL-Q2 to CL-Q13, CL-Q8 and CL-Q9 in particular.
- The `src/render/rig3d.ts` header, and `src/render/rigworld.ts`.
- docs/RENDER3D.md (the rig and the props).
- ROADMAP F100, F121, F131, F132, F136, F165.

## Open questions

- **Decide now (ask the owner in one batch, before code, with frames):** what the camera does where there is no room
  behind the Pokémon, for example on narrow stairs between walls. Candidate answers include: the lens rises above the
  head and looks down, the lens slides along the stairs, or the walls near the lens fade. This is a look-and-feel
  question for the owner, so you cannot decide it alone.
- **Can wait:** none.
- **Needs play:** the owner walks the four places after the fix. Look for: no first-person moment on the stairs, nothing
  seen from inside the Pokémon or the ground, and no jolt at a rock edge or at the water.

## Gate profile

`render`. All replays and goldens stay as recorded: the camera is render-only.

## Stop conditions

- A fix needs a change to the camera law beyond a confined-space case. The owner validated the law.
- Any replay hash or golden moves.
- A case turns out to be caused by movement (hand it to EG).

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-02 they were F176 and D29.

Set the row to its end state on the branch.
