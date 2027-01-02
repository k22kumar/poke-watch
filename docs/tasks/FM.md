# FM: The fit check by gameplay consequence

*2027-01-01 (D85): **stale, and the row is on hold.** It serves the environment art, which waits until the fight is proven.*

**Type:** production implementation (foundation, the shape lane). The check is a tool: it changes no rule a player
meets. The task ends "ready to look": the owner looks at the calibration scene and confirms the proposed defaults (D20).

**Written:** 2026-12-03, main 382e35f, by `/design FM`.

**Assumes:** D32 item 3 (no universal tolerance); D36 (tolerances by gameplay consequence; F205 answered); D37 (the
owner's answers to `/design FM`: collision profiles, hybrid limits, shots by their visible core); D20 (only the owner's
verdict validates); D22 (feel values in rules, never in a test); D25 (general capability over bespoke objects).
docs/SHAPES.md section 4 as the design this task replaces. SH3 merged.

## Goal

The owner's words (2026-12-03, D36): "The objective is for the environment to behave consistently with reasonable player
expectations while allowing sufficient artistic freedom to create natural, organic environments. Do not simply relax the
existing threshold arbitrarily. Establish and validate appropriate tolerances based on actual gameplay consequences."

The check answers one question per object: does the difference between the drawn shape and the colliders change what a
Pokémon can do, or mislead what a player sees? Detail that changes neither passes, whatever its size.

## Scope

1. **Fix F240's causes.**
   - Take cover and shoot past get a real size term. The cover room (keep-away less the eye-to-top margin) is 0 for the
     smallest class and must not be a size term.
   - A ray that hits only one of the two shapes reads the miss distance: the distance from the ray to the other shape's
     silhouette, not ±Infinity.
   - A face sample whose normal line misses the drawn shape reads the distance to the nearest drawn surface, not
     Infinity.
2. **Structural and decorative geometry** (D37 answer 1).
   - Structural geometry is the object's parts. It must match the drawn structure for every interaction.
   - Decorative geometry is drawn only. Each decorative piece names a **collision profile**.
   - The drawn input to the check is the structural mesh plus the decorative pieces, each with its profile.
3. **Collision profiles in data** (D37 answer 1).
   - A profile states one response per interaction: movement, shots and sight. A response is one of: solid, pass, or
     pass within a depth (m).
   - Ship reusable defaults: at least `hard` (solid for all), `soft` (moss, grass tufts, lichen: movement passes within
     a depth, shots pass, sight passes) and one that matches today's foliage material rule (`blocksShots` false).
   - An asset may override a profile only by name in its data. The report lists every override.
   - The tunables live in `src/rules/` and are passed in. The check never reads a literal.
   - No soft material is simulated. The running game gets no new collision response (see "Decided in the brief").
4. **World-space limits** (D37 answer 2).
   - Limits in metres per surface role (walkable, obstacle face, cover face, silhouette edge) and per Pokémon size
     class that meets the surface, from the envelope (src/rules/envelope.ts).
   - Walkable surfaces, obstacles and cover get the strictest limits.
   - Measure both directions: a collider outside the drawing (an invisible obstruction) and a drawing outside the
     collider (visible mass that stops nothing).
   - A world-space failure is a failure even where no camera sees it. Screen-space never excuses it.
5. **Screen-space limits** (D37 answer 2).
   - Measure the visible mismatch in pixels at a reference resolution (data) from representative gameplay camera poses:
     the small, medium and large classes, at the 3D rig's follow distance and its closest pull-in.
   - The camera poses come from `src/rules/framing.ts` data. The measure takes the poses as input and stays pure:
     `src/world/` must not import `src/render/` (tests/imports.test.ts).
   - A screen-space failure on decoration only is reported as cosmetic. A world-space failure is reported as gameplay.
6. **Shots by their visible core** (D37 answer 3).
   - Add a visible core size per attack kind (bolt, orb, beam and the other kinds in `rules.moves`) in data. It is
     separate from the move's radius against bodies and from its effects (glow, trail, particles). Effects never set a
     collision boundary.
   - The shot grey zone is a share of the visible core, under a maximum in metres. Both are data.
   - Trace each shot with today's world collision (`rules.aim.worldRadius`, `beamWorldRadius`). The check measures
     against whatever that rule is; it does not change it.
7. **Sight.** Keep see past (the share of body sample points whose seen-or-hidden answer differs), per class, from the
   same viewpoints as shoot past.
8. **Representative scenarios.**
   - The smallest, a medium and the largest Pokémon class.
   - Small, medium and large shots.
   - Irregular edges, corners and narrow gaps, as synthetic shapes in the tests and as test-ground objects.
   - Several viewing angles per class (the camera poses of item 5).
9. **The report.** `scripts/shapefit.ts` reports per object, per interaction and per scenario: pass or fail, gameplay or
   cosmetic, with the worst sample's place. The old per-function distances stay as a diagnostic column. `--json` keeps
   working.
10. **The calibration scene.**
    - On the test ground (`?mesh=shapeground&shapes=1`), behind a dev parameter: rocks with decorative detail pushed
      out by graded amounts, in `hard` and `soft` profiles, beside a cover face, a walkable top and an edge shots cross.
    - Capture frames at the camera poses of item 5 (headless, `tools/cap.mjs`, a private build).
    - Propose the default limits from the scene: for each limit, the amount that first fails, the amount the owner is
      shown, and why. The defaults are provisional until the owner confirms them.
11. **Docs.** Rewrite docs/SHAPES.md section 4 to the check as built. Point docs/ENVIRONMENT_ART.md 6.6 at it. Update
    the DESIGN row "Collision fidelity (the fit check)". Update the ROADMAP row and close F240.
12. **Tests** pin the method on known shapes (a part against itself passes every interaction; a soft piece within its
    depth passes movement and fails as `hard`; a one-sided ray reads a finite miss distance; a world-space failure is
    not excused by a screen-space pass). They read the tunables from a rules object and never pin a default value (D22).

## Out of scope

- Changing how wide shots are against the world (`aim.worldRadius`, `beamWorldRadius`). That is a game rule: F241.
- Any new in-game collision response, soft collision at run time, or simulated soft material.
- EA2d's art, and drawing any final rock.
- Wiring the check into the map checker as a hard gate (SHAPES 4.4, class F). The report may run in `worldcheck` as a
  diagnostic only.
- SH4 (objects that change), the range, the pool basin.
- The frozen tile game.

## Records to read

- docs/ROADMAP.md: D32, D36, D37, F205, F240, F241, the FM and EA2d rows.
- docs/SHAPES.md: 3.8 (the library as built), 3.9 (the integration), 4 (the fit measure), 11 (the test ground).
- docs/ENVIRONMENT_ART.md 6.6.
- docs/CAMERA.md "The game's camera"; `src/rules/framing.ts` (`FRAMING.law`, the follow distance).
- docs/RENDER3D.md "Signals (I2c)" (how shots are drawn).
- `src/rules/defaults.ts`: `aim.worldRadius`, `aim.beamWorldRadius`, `moves`.
- `src/rules/envelope.ts`, `src/rules/worldshapes.ts`, `src/world/shapes/fit.ts`, `scripts/shapefit.ts`,
  `tests/shapefit.test.ts`.

## Open questions

- **Decide now:** none. The owner answered the design questions on 2026-12-03 (D37).
- **Can wait:** the default limits. The task builds every limit as data and proposes defaults from the calibration
  scene; the owner confirms them after looking.
- **Can wait:** the class F pass marks (a later map-checker step).
- **Needs looking:** the calibration frames. What to look for: does pushed-out moss look like it floats or clips at play
  distance? Does a shot that stops at a rock edge look like it hit the rock? Does a Pokémon behind decorated cover look
  hidden when it is hidden?

## Decided in the brief

Soft detail stays drawn only, so the running game needs no new collision rule. The game already lets some things block
movement but not shots (the foliage material rule). Profiles feed the check and the art. Any profile response that needs
a new in-game rule becomes its own ROADMAP row, through `/design`.

## Gate profile

`world`. No replay hash and no `gameplayHash` may move: the check is a report and is never hashed.

## Stop conditions

- Any replay checkpoint or `gameplayHash` moves.
- A limit cannot be measured without importing `src/render/` into `src/world/` or `src/rules/`.
- A test-ground object fails a world-space limit with its own parts as the drawing (offset 0): the check is wrong.
- A shipped profile needs a new in-game collision response to mean what its name says.
- The visible core of an attack kind cannot be read from data that exists (stop and propose its source).

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
