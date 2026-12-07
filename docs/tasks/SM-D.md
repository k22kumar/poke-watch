# SM-D: no hitch at the start of a match

**Type:** production implementation. A player feels the change, so the report carries a feel check.

**Written:** 2026-12-07, main facfa7e (`/design`, with the X1a brief). Start it on the `main` that X1a merged to.

**Assumes:**
- D50 (2026-12-07): the owner's answer "Separate fix, right after". SM-D runs directly after X1a, before X1b
  (X1a → SM-D → X1b). D50 also adds the graphics setting, so the WebGL 2 backend becomes a player's choice
  (Compatibility).
- docs/spikes/SM-smoothness.md (the SM spike): candidate 2, "Found on the way", and its task table row SM-D.
- F186 (docs/ROADMAP.md).
- D47 (Chrome only), D12 (one fixed time of day), D11 (`lowpoly`).

## Goal

The first moment of a match runs smoothly. Today, the picture stutters once after you pick a Pokémon and the range
appears, and an effect seen for the first time can stall the picture.

The owner's answer (2026-12-07, D50): "Separate fix, right after".

## Today

From the SM spike (main 38323e4; docs/spikes/SM-smoothness.md, F186):
- Every match-start run on the 3D page had one frame of 33 to 50 ms, at 0.03 to 0.05 s into the match, with about 3 ms
  of main-loop JS in it. This happened on both backends, in six runs. The tile page had none.
- On the WebGL 2 backend, the three render stalled once per run during play: 81 ms (capped) and 159 ms (uncapped).
- Both look like first-use GPU pipeline and shader compilation.
- The measuring tool, `tools/smooth.mjs`, exists only on `spike/sm-smoothness`.

## Scope

1. **A measuring harness that sees the hitch.** Port `tools/smooth.mjs` from `spike/sm-smoothness`. It must run in Chrome's
   new headless mode on the real GPU (`channel: 'chromium'`), never in a visible window.
   - Start recording before Start is pressed, on the title and the hero pick.
   - Measure the first 2 s from the first gameplay frame.
   - During the run, trigger a first-use effect: an effect the match has not drawn yet (for example, the hero's first
     move hitting a target).
   - Run on both backends: Automatic (WebGPU) and Compatibility (WebGL 2).
2. **Prove the harness first.** On the `main` that X1a merged to, before any fix, the harness must show the existing
   hitch on both backends, and the WebGL 2 stall during play. If it does not, stop and report: the harness is wrong, or
   the hitch has gone.
3. **The fix.** Prepare the 3D pipelines and materials before the match starts. Three's `compileAsync` on the match's
   scene is the expected way. This includes the materials and effects the match can show, so their first use does not
   compile. The loading line may stay up a little longer, but a match starts only when its pipelines are ready.
4. **Measure the fix** with the same harness, the same runs and the same build options as item 2.
5. **Records.** Update docs/RENDER3D.md (where pipelines are prepared, and the harness) and docs/spikes/SM-smoothness.md
   (a dated note: SM-D done). Close F186 in docs/ROADMAP.md.

## Acceptance

- In six runs per backend, no frame is over 25 ms in the first 2 s from the first gameplay frame.
- In those runs no first-use effect stalls the picture, on either backend. The WebGL 2 stall of 81 to 159 ms is gone.
- The time from pressing Start to the first gameplay frame is reported before and after the fix.

## Out of scope

- The low, close lens (F184; SM-A to SM-C).
- The two overlapping `?perf=1` overlays (F185; SM-E).
- Frame pacing at 120–144 Hz on the real display (F187).
- Changing which backend Automatic picks, or any look value.

## Records to read

- docs/spikes/SM-smoothness.md: "How it was measured", candidate 2, "For the owner", the task table.
- docs/ROADMAP.md: F184–F187, D50, the SM-D row.
- docs/RENDER3D.md: the renderer, the budget rule, "Dev parameters".
- docs/TESTING.md "Browsers"; tools/README.md.

## Open questions

- Decide now: none.
- Needs play: the start of a match on the owner's display, on Automatic and then on Compatibility.

## Feel check (in the report)

Under `## For you to do`: open the built site (served), pick Charmander, and watch the first second of the match. Then
switch Settings → Display to Compatibility, reload, and do it again.

## Gate profile

`render`. Nothing may be skipped: the browser gates are required.

## Stop conditions

Stop and report if:
- the harness does not show the existing hitch before the fix (item 2);
- the fix changes how anything looks (any frame-comparison or signal gate moves);
- the fix puts any GPU or frame budget over its line;
- a replay or `gameplayHash` moves (SM-D changes no sim code);
- anything on the docs/PROCESS.md stop list.

## Lanes

Render. It may run beside a world task. Never run it beside another task that changes `src/main.ts` or the three view's
boot.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight when the task writes rows
(docs/PROCESS.md "F-numbers and D-numbers").

Set the row to its end state on the branch.
