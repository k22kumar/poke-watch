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

## Record (2026-12-30)

Branch `feat/qm8-idle-load`.

### Built

1. **No particle without sim time** (`src/render/renderer.ts`, `src/render/pixelfx.ts`). The frame made them on its own
   time, and they aged on the sim's, which stands in a pause. `PixelLayer.held` now refuses every one a frame makes while
   the sim stands. In play they are made as before, a hit stop's slowed frames too. `tests/particleclock.test.ts` runs the
   real frame model with each of the 13 sources alone: all 13 fail on the code before.
2. **The still gate** (`src/render/stillgate.ts`, `src/main.ts`): docs/RENDER3D.md "A screen that stands still". A pause
   is drawn once, then only when something changes it. An ended run plays its last effects out for 3 s, then stands.
3. **The time away is no frame's time**: the tab shown again restarts the frame clock, and neither the statistics nor
   dynamic resolution takes an interval in which frames were held back. The first 4 frames of play after a standing
   screen pass at most 33 ms each. Without that, a first draw slowed to 200 ms (forced) became a jump of 83 ms in play,
   once for each slow frame; with it the longest step is 33 ms. Ordinary resumes step by 17 ms.
4. **The title without the window's focus** draws 30 frames a second; its backdrop turns as fast.
5. **The HUD's looping CSS animations** stand with the screen. The banner's countdown and the balance rules' "why" text run
   on: they are text, and the rule file is edited beside a paused game.
6. `tools/stillcheck.mjs` plays all of it on the built page. It is the gate `still-3d` of the `render` profile. On the
   build before, its pause check reads 300 frames and 1500 render passes in 5 s.

### Measured

Method: the built page in Chrome's headless mode, 1728 x 1117 at pixel ratio 2, 60 frames a second, WebGL or WebGPU as
the page picks. One process tree a reading, 15 s, from the kernel's per-process counters: CPU time, graphics time,
instructions, bytes handed to the disk. Frames, passes and particles are counted in the page: they are exact. The CPU
share differs by up to 40 % between equal readings, because the system picks fast or slow cores (the title read 47 %
and 28 % on code that did not change for it), and other work ran on the machine. Read it for its size only. "Before" is
main 974c869.

| State | Frames, shadow maps a second | Render passes a second | CPU of one core | Graphics time | Particles over the reading |
|---|---|---|---|---|---|
| Title in use, before and after | 60, 60 | 300 | 47 %, 28 % | 14 %, 14 % | 25 |
| Title without the focus, before | 60, 60 | 300 | as in use | as in use | 25 |
| Title without the focus, after | 30, 30 | 150 | 39 % | 10 % | 25 |
| Play (the test bot), before and after | 60, 60 | 300 | 52 %, 47 % | 14 %, 22 % | about 30 |
| Play, standing still, before and after | 60, 60 | 300 | 41 %, 52 % | 18 %, 19 % | 25 |
| Pause, first seconds, before | 60, 60 | 300 | 30 % and 57 % | 14 % and 19 % | 100 to 628 |
| Pause, first seconds, after | 0, 0 | 0 | 5.5 % and 6.8 % | 0 % | 42 to 42 |
| Pause after ten minutes, before | 60, 60 | 300 | 32 % | 38 % | 2,501 (the limit) |
| Pause after ten minutes, after | 0, 0 | 0 | 5.7 % | 0 % | 31 to 31 |
| End screen (forced: no shipped mode ends), before | 60, 60 | 300 | 34 % | 11 % | 136 to 429 |
| End screen, after | 0, 0 | 0 | 6.1 % | 0 % | 28 to 28 |

- **The unfocused title's CPU share is not a fall in the table**: the reading fell on slow cores. Its instructions fell
  from 1.22 to 0.90 thousand million a second. Read in turn twice on one build: 1.25 to 0.72, and CPU 28.6 % to 18.2 %.
- **Causes apart.** Of the ten-minute pause before: emptying its particle list took graphics time from 38 % to 25 % and
  instructions from 1.45 to 1.26. The rest was drawing an unchanged scene.
- **Power of the whole machine**, the builds in turn: paused 12.9 to 13.3 W before, 7.1 to 8.1 W after, 7.0 to 7.1 W with
  no game (docs/LOAD_AUDIT.md "The open game after QM8").
- **Memory** did not grow in any state, before or after (20 to 25 MB of page memory). **Disk**: 0 to 0.12 MB a reading,
  the browser's own.
- **What a pause still costs**: about half is the frame loop (3 of 6 % of a core), which polls the gamepad; the rest is the
  music and the browser.
- **Resuming**, the first 300 frames, from a click on Resume:

| Build, length of the pause | Particles: pausing, first frame, 1 s, 3 s, 6 s later | Longest step of play | Longest frame | Frames a second |
|---|---|---|---|---|
| Before, 78 s | 48, 437, 423, 417, 25 | 17 ms | 18 ms | 60 |
| After, 40 s | 44, 41, 33, 64, 25 | 17 ms | 18 ms | 60 |
| Before, 600 s | 50, 2497, 2479, 2478, 24 | 17 ms | 17 ms | 60 |
| After, 600 s | 50, 54, 33, 25, 25 | 17 ms | 18 ms | 60 |
- **Play is the same picture**: `tools/framecheck.mjs` against 974c869, once on WebGL 2 and once on WebGPU: the hero at
  the spawn, a shot and a crowd are pixel-identical. The title differs by 97 and 186 pixels, all air particles: capture
  mode gave the title no time for them, unlike the page, and now it does. The code of the first review was compared 12
  times more on WebGL 2. In 11 the three scenes were identical. In one, 2 pixels of the spawn and the shot differed, by at
  most 6 of 255: the old build's frame was the odd one, and both pixels lie where the HUD's move tiles are.
- **A redrawn pause is the same picture**: after a redraw, and after the window was resized and set back, no pixel of the
  scene differs (`still-3d`, 10 of 10 runs of the final code, six pages side by side). The check hides the HUD for this. After
  a resize the browser paints the HUD's move tiles a little differently on some pages: 1 to 175 pixels, by at most 18 of
  255, and it stays so. Where it happens was measured (the review), the cause was not looked for. It is not a stale
  picture: the scene under it is exact.

### Limits

- Headless Chrome cannot hide a tab. The hidden tab's own cost was not measured again: QM1 read 0 frames there, since
  the browser stops the frames. The return to the tab is tested with the page's own event.
- The owner's Chrome draws at 120 on the laptop's screen, twice these rates.
- Power is the whole machine's, read for a pause only. No tool here reads one program's graphics power. Heat was not read.

### Trade-offs

- **A pause is a still picture.** The creatures' idle movement, the fire's flicker, the rings and the damage numbers used
  to go on behind the menu, and the numbers and rings ran out there. Now they stand, and go on after the pause.
- **New code that changes a standing picture must owe it a frame.** A menu's own controls are covered by any key, click
  or input; a change from a timer or the network is not.
- The title without the focus moves in steps of 33 ms.

### Decided without asking (D10)

1. **No shadow map is kept between live frames.** The brief asks for it where it is safe. Measured on 899 frames each:
   what the shadow map reads changed on every frame of play and of standing still. On the title only the turning lens
   changes on 89 % of the frames, but the map depends on the lens (docs/RENDER3D.md). Keeping it there by force saved
   7 to 13 % of the frame's instructions and no graphics time that could be read. Criterion: a saving in play.
2. **The frame loop runs on in a pause.** Stopping it saves about 3 % of a core and needs another way to hear the
   gamepad's Start, which has no event. Criterion: a pause under 10 % of a core, and Start answered on the next frame.
3. **30 frames a second for a title without the focus.** The alternatives were a standing backdrop, which ends an
   intended animation, and no change. One constant: `UNFOCUSED_TITLE_FPS`. Criterion: half the render passes, the same
   speed of turn (`tests/stillgate.test.ts`).
4. **3 s of settling after a run ends**: longer than every ring, number and faint. Only a mode without a respawn gets
   there.
5. **The testing panel keeps a pause live**, since it changes the picture on every slider step and the owner judges by
   eye there.

### Found, not fixed

F344 (docs/ROADMAP.md).

## Follow-up: the title in use (2026-12-30)

Branch `feat/qm8-title-60`. The owner's answer to the question QM8 left open (D67): "cap the focused title screen at 60
FPS. Keep the unfocused title at 30 FPS and let gameplay use the full display refresh rate. Please check that the backdrop
still turns at the same speed and that starting a game restores the full frame rate."

### Built

- `TitlePacer` (`src/render/stillgate.ts`) has two rates: `TITLE_FPS` 60, `UNFOCUSED_TITLE_FPS` 30. What a drawn frame is
  late by counts towards the next one. Without that a 144 Hz display would draw 48 and 28.8, not 60 and 30.
- The hero pick and the other title menus stand over the same backdrop, so they have the same rate.
- A resize asks for the next frame (`TitlePacer.ask`). It clears the canvas, and a frame that waits would show it empty.
  The title without the focus had that fault since QM8: the check reads 8 of 20 resizes drawn at once on the code before,
  20 of 20 now.
- `still-3d` plays the title and the start of a match on a simulated 144 Hz display. Its picture comparison now hides the
  menus as well as the HUD (all of `#ui`). The scene and the damage numbers are still compared.
- Changed assertion: `tests/stillgate.test.ts` "the title" asked for every frame with the focus. It now asks for the
  display's rate up to 60, on nine displays from 30 to 240 Hz.

### Measured

The built page in headless Chrome. Displays of 120 and 144 Hz are simulated: a timer calls the page's animation frames.

| At 144 Hz (`still-3d`) | Before | After |
|---|---|---|
| Title with the focus, frames a second | 144.2 | 59.9 |
| Title without the focus, frames a second | 28.7 | 30.0 |
| Turn of the backdrop, with and without the focus (set: 0.0800 rad/s) | 0.0801 and 0.0798 rad/s | 0.0799 and 0.0800 rad/s |
| Hero pick, frames a second | 143.2 | 59.9 |
| A match started through the menus, frames a second | 143.9 of 143.9 | 143.9 of 143.9 |

| Title with the focus at 120 Hz, 1728 x 1117 at pixel ratio 2, two readings of 8 s each in turn | Before | After |
|---|---|---|
| Frames a second | 121.2, 120.8 | 60.4, 60.4 |
| Graphics time | 53.5 %, 53.3 % | 22.1 %, 22.2 % |
| Instructions, thousand million a second | 2.12, 2.08 | 1.34, 1.26 |
| CPU of one core | 27.8 %, 28.6 % | 21.5 %, 19.0 % |

- `tools/framecheck.mjs` against a clean build of main: the title, its backdrop, the spawn, a shot and a crowd are
  pixel-identical on WebGL 2 and WebGPU.
- Power was not read, and nothing was read on a real 120 or 144 Hz display.

### Trade-off

60 is not an even share of 144: on such a display the title's frames are 2 or 3 display frames apart (five frames in
every twelve). An even step would be 48 or 72 a second. The turn is slow, and its angle is right on every frame.

### Decided without asking (D10)

- The average is 60 where the display's rate has no even share of it, not the nearest even step under it. The alternative
  was 48 at 144 Hz. Criterion: 600 frames in 10 s, one more or less, on the faster ones of the nine tested rates.
- A frame up to 1 ms early counts as on time, so that a 60 Hz display's uneven frames are all drawn. A few other rates
  therefore draw a little more than 60: 62.5 at 125, 250 and 500 Hz (the review), and never more than 64.

### Found, not fixed

F350 (docs/ROADMAP.md), closed: the gate `camx-conceal` failed beside other graphics work, and TW3-P removed it.
