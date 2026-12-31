# QM8: an open game costs less when nobody plays

**Type:** engineering, page code (`src/main.ts`, `src/render/`). No sim change.
**Written:** 2026-12-30, main 974c869, from the owner's request of the same day.
**Assumes:** D10, D47, D50, D63, D64, docs/LOAD_AUDIT.md findings 13 and 14.

## Goal

A screen on which nothing changes costs almost nothing: a pause for as long as it lasts, the end screen, a tab that is
not in use. Play is not touched: the same frames, the same picture, the same sim.

## Scope

1. No particle is made on a frame on which none ages: every source (weather, air, burning, charged and steaming ground,
   steam clouds, projectiles, bodies, the low-health aura).
2. A pause and an ended run are drawn only when something on them changes.
3. Unchanged shadows are not drawn again where that is safe.
4. Hidden, unfocused and idle states. The resume has no jump, no burst and no missing effect.

The owner's limits: "Do not reduce active gameplay FPS, resolution, graphics quality, simulation accuracy or visual
effects", and "Preserve intentional menu animations, controller input, audio behaviour, resizing and immediate
responsiveness when resuming."

Accept when: a pause draws nothing after its first frame and its particle count stands still, also after ten minutes;
the same for the end screen; each of a resize, a setting, art that arrives, the balance rules and the tab shown again
redraws it; the first frames after a pause advance the sim by their own time only; play is pixel-identical to main on
both backends; every replay prints "as recorded".

## Out of scope

The dev server (QM3). The frame rate of play and of the title in use: the owner's choice. A second shadow map for the
still world (an architecture change).

## Records to read

docs/LOAD_AUDIT.md findings 13 and 14, "The open game" and "The open game after QM8". docs/RENDER3D.md "A screen that
stands still". docs/THIRD_PERSON.md "Resume waits for the mouse".

## Gate profile

`render`.

## Stop conditions

Play differs from main in any pixel. A replay hash moves. A gate has to be weakened.
