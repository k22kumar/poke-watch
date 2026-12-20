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

## Record (task FPS, 2026-12-20, `feat/fps-counter`)

What was built: docs/RENDER3D.md "The clean picture (TW2)", Settings → Display, the "Show FPS" item.

- `src/ui/fpscounter.ts`: `fpsOf` (frames over the time they cover, a whole number) and `FpsMeter` (0.5 s windows).
  Pure, no DOM. `tests/fpscounter.test.ts` pins the number from lists of intervals, the window and the dropped pause.
- `src/ui/settings.ts`: `showFps`, On by default; `loadSettings` gives On to a save without the field and to any value
  that is not `false`. `tests/settings.test.ts` pins the default, the old save and a saved Off.
- `src/ui/ui.ts`: the `#fps` element beside `#plaque`, the "Show FPS" toggle under Settings → Display (after "Damage
  numbers"), and `fpsCounter(text | null)`, which writes to the page only when the text or the visibility changes.
- `src/ui/style.css`: `#fps`, top 118 px, right 12 px (top 122 px, right 8 px under 560 px wide).
- `src/main.ts` `frame()`: pushes the uncapped rAF interval (`rawMs`) after the capture-mode return, and shows the
  counter only while a run is live and no menu is open.

No HUD element moved. The sim, the renderer and the frame loop's timing are unchanged.

### Frames

Headless Chromium (WebGL 2), the range at `?go=1`, 1.5 s after the match's art arrived:

| Viewport | Counter box (left, top, w × h) | Map plaque box | Reads |
|---|---|---|---|
| 1920 × 1080 | 1858, 118, 50 × 19 | 1614, 66, 294 × 35 (box only; its rings and drop shadow end near 111) | `60 fps` |
| 1280 × 720 | 1218, 118, 50 × 19 | 974, 66, 294 × 35 | `60 fps` |
| 844 × 390 | 782, 118, 50 × 19 | 538, 66, 294 × 35 | `60 fps` |

At 844 × 390 the next element down on the right, the Evolve prompt, starts near y 197. In capture mode (`?capture=1`,
after `advance(1, {frames: 60})`) the counter stays hidden.

### Decided without asking (D10)

- **Window 0.5 s.** One new number about twice a second, steady to read and quick to show a slow stretch. Alternatives:
  0.25 s (four changes a second, harder to read; a window of 15 frames turns each frame's jitter into a change of the number), 1 s (a hitch shows late). Pinned by
  `tests/fpscounter.test.ts`.
- **An interval over 1 s is dropped and the window restarts.** It is a hidden tab or a sleeping machine, not a frame of
  play; counted, the counter would read 0 for half a second after a tab switch. Pinned by `tests/fpscounter.test.ts`.
- **Its own meter, not `PerfStats`.** `PerfStats` keeps 5 s of seven fields and sorts on every query; the counter needs
  only a sum over 0.5 s. The `?perf=1` graph is unchanged.
- **Hidden on the title and over every menu (pause, settings, end).** The brief let this be chosen. The title draws the
  backdrop, not play, and the counter would sit over the menus' boxes. Settings → Show FPS applies when the menu closes.
- **Place: top 118 px, right 12 px**, 7 px under the plaque's drop shadow, so the plaque never covers it when it slides
  in. Style: the console HUD's font (system-ui, tabular numbers), 12 px, white on a dark pill 60 % opaque.
