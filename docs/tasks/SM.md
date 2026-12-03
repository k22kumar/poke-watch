# SM: Why the old range felt smoother

**Type:** technical investigation. The spike branch is `spike/sm-smoothness`: push it and never merge it. The record
goes to `main` as `docs/spikes/SM-smoothness.md`.

**Written:** 2026-12-02, main 1ad9277.

**Assumes:** D2 (fixed 1/60 s ticks); D14; the owner's headless-only rule (2026-12-02; F175).

## Goal

The owner's words (2026-12-02, after playing the tile range and `?mesh=range`):

> The older version of the range felt smoother to play. It almost felt like it had a higher frame rate, but I cannot
> identify the exact difference. This is a subjective observation, not a confirmed performance regression.
>
> Investigate whether anything has changed that could explain the perceived reduction in gameplay smoothness.

## Scope

Compare the tile range (`?go=1&mode=range`) with the 3D range (`?mesh=range&go=1&mode=range`). Use the same species, the
same inputs and the same window size. Measure, and name each candidate cause with its numbers:

1. **Presentation between ticks.** Does the 3D view draw the bodies, the camera and the effects interpolated between
   1/60 s sim steps, as the tile renderer does, or at the step? On a display faster than 60 Hz, motion drawn at the step
   repeats frames.
2. **Frame time and frame pacing.** Use the frame-interval percentiles and the worst frames (`?perf=1`,
   `tools/stutter.mjs`, `tools/s2perf.mjs`), and look for long tasks and garbage-collection drops.
3. **Mouse-look latency and smoothing.** Compare the tile chase camera's smoothing with `rig3d`.
4. **Render resolution and backend.** Check the pixel scale, WebGL 2 against WebGPU, and the post-processing passes.
5. **Anything else the measurements show.**

Measure headless (channel `chromium` for the GPU). If a cause can only be confirmed on the owner's machine, give the
owner exact steps (the `?perf=1` overlay on both pages) under "For you to do".

## Out of scope

- Fixing anything. The record proposes fix tasks with their costs.
- Changing the sim tick.

## Records to read

- ROADMAP item 2 (P5: the live stutter) and F14 (mouse-look smoothing, parked).
- docs/RENDER3D.md (frame budget and measurements).
- tools/README.md (`?perf=1`, stutter, s2perf).
- `src/render/renderer.ts` (the tile presentation offsets), `src/render/rig3d.ts`, `src/render/threehost.ts`.

## Open questions

- **Decide now:** none.
- **Can wait:** which fix to build. The owner chooses from the record.
- **Needs play:** after a fix, the owner compares the two ranges again.

## Gate profile

None. The spike merges nothing. The record commit on `main` is docs only.

## Stop conditions

- A cause needs data from the owner's machine (ask, with steps).
- A measurement shows a sim problem, such as ticks per frame falling behind. Report it.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-02 they were F176 and D29.

Set the row to its end state on the branch.
