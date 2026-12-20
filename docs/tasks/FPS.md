# FPS: a frame-rate counter for players, on by default

- **Type:** production implementation (a player setting; no gameplay change).
- **Written:** 2026-12-20, `main` e9adad3, by `/design`.
- **Assumes:** the HUD kept as it is (owner, 2026-11-28: "We will keep the new HUD UI/UX"; docs/DESIGN.md "Systems",
  row HUD); TW2's Settings → Display (docs/RENDER3D.md "The clean picture (TW2)"); DESIGN "The owner's look at TW2
  (2026-12-20)", row "A frame-rate counter".

## Goal

The owner (2026-12-20): "if possible can you make permeant option for players to turn on fps count so i can see as i
gameplay? (keep on by default)". The owner's answers the same day (`/design`): **"FPS only"**, **"Top-right corner"**.

## Scope

1. **The counter.** A small page element (DOM, not drawn in the 3D scene) in the top-right corner, just under the map
   name panel (`#plaque`), that shows the frames drawn per second as a whole number with "fps" (for example `60 fps`).
   - Count real drawn frames (`requestAnimationFrame` to `requestAnimationFrame`, the page's `frame()` loop), averaged
     over about half a second, so the number is steady and readable. Choose the window (D10).
   - Keep it small and quiet: the HUD's font, a readable contrast on any ground, no panel larger than the text needs.
     It must not cover the map name panel, the crosshair or the console.
   - Update the text at most a few times a second (no per-frame DOM write).
2. **The setting.** Settings → Display: "Show FPS", On or Off, **On by default**, saved with the settings
   (`src/ui/settings.ts`; an old save without it gets On), applied live.
3. **Where it never shows:** capture mode (`?capture=1`: the tools step the sim themselves and the number would be
   meaningless), and the title and menu screens if the counter would sit over them (choose; D10). The `?perf=1`
   developer graph (`src/ui/perfhud.ts`) stays as it is; reuse `src/ui/perfstats.ts` if it fits.
4. **Tests.** Pin the default (On), the migration of an old save, and the number from a list of frame intervals (a
   pure function, no DOM).
5. **Records.** README's Settings → Display sentence; docs/RENDER3D.md "The clean picture (TW2)" or the HUD's doc,
   wherever the Display settings are listed.

## Out of scope

- Any other HUD change (the HUD's layout is the owner's; ask before moving anything).
- Frame time in ms, a graph, or the worst frame (the owner chose "FPS only").
- Any change to the sim, the renderer or the frame loop's timing.

## Records to read

- docs/tasks/hud-console.md and docs/tasks/hud-redesign.md (the HUD's layout and why it is kept).
- `src/ui/ui.ts` (Settings → Display, `#plaque`), `src/ui/settings.ts`, `src/ui/perfhud.ts`, `src/ui/perfstats.ts`,
  `src/main.ts` (`frame()`).

## Open questions

- **Decide now:** none (the owner's answers above).
- **Can wait:** the averaging window and the exact size and offset (D10, from a frame of the page).
- **Needs play:** is the number readable at a glance, and out of the way?

## Gate profile

`render` (the page's checks: `site-3d`, `range-3d`, `boot-3d` see the page with the counter). Every replay prints "as
recorded".

## Stop conditions

Stop and report if:
- the counter needs a change to the HUD's layout or covers a HUD element;
- a replay or a pixel check of the 3D scene changes;
- anything on the docs/PROCESS.md stop list happens.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md). On 2026-12-20 `main`
held F322 and D57.

Set the row to its end state on the branch.
