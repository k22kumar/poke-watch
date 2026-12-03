# AR: Remove the ground aiming circle

**Type:** production implementation (removal of a mechanic the owner named).

**Written:** 2026-12-02, main 1ad9277.

**Assumes:** `docs/DESIGN.md` Aim and shooting row (validated: the screen centre is the aim); I2c (the signal registry,
the `aim` kind, docs/RENDER3D.md "Signals (I2c)"); D4; D8.

## Goal

The owner's words (2026-12-02, after playing `?mesh=range`):

> There is a targeting circle on the ground that follows the cursor. This appears to be a leftover mechanic that may no
> longer be necessary.
>
> For ranged attacks, I expect aiming to behave like a conventional third-person shooter. Remove the ground targeting
> indicator and review whether any associated targeting logic is still necessary.

## Scope

1. In the 3D view, stop drawing the aim preview (`src/render/signalfill.ts`, the `aim` kind):
   - the circle at the cursor's ground point and its three dots;
   - the marker where a direct shot stops (red on cover, white at the aim point) and its three dots along the shot's
     line.

   The crosshair keeps the shot feedback: `ReticleState` (`clear`, `blocked`, `far`) in `src/main.ts` and
   `src/ui/reticle.ts`.
2. Review every reader of the ground aim point (`renderer.aim`, set in `src/main.ts`; the camera's aim point in
   `src/render/camera.ts`) and of the `aim` signal kind:
   - remove what only served the circle;
   - keep what a move still needs, for example a move that lands where the crosshair ray meets the ground;
   - list each reader in the report with its verdict.
3. Remove the `aim` signal kind from the registry if nothing else uses it (D10). Update the signal lint, the signal docs
   and docs/CONTROLS.md where they name it.
4. A test proves that the 3D view's signal list has no ground aim entries while the player aims.

## Out of scope

- The crosshair's look.
- The sim's spatial aim (`ctx.aim`): shots still use it.
- The tile renderer. It keeps its ground reticle until X1b deletes it (D8); record that as an F-row.
- Ground-targeted moves' own telegraphs (`own-telegraph`).

## Records to read

- docs/RENDER3D.md "Signals (I2c)".
- docs/tasks/I2c.md.
- docs/CONTROLS.md.
- docs/THIRD_PERSON_IMPLEMENTATION.md (Phase 2B, the aim preview's origin).

## Open questions

- **Decide now:** none. The owner asked for conventional third-person aiming. The blocked-shot information stays in the
  crosshair.
- **Can wait:** none.
- **Needs play:** the owner aims at targets and at cover. Look for: no ground circle, and still knowing when a shot is
  blocked.

## Gate profile

`render`. Every replay and golden stays as recorded (render-only).

## Stop conditions

- A move needs the ground aim point in a way the crosshair cannot give.
- Any replay hash moves.

## Lanes

Render lane. It edits `src/render/signalfill.ts`, so run it before or after VR, never beside it.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-02 they were F176 and D29.

Set the row to its end state on the branch.
