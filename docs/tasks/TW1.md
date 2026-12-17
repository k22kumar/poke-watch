# TW1: The test ground walk 1: movement, collision and grounding

- **Type:** production implementation (fixes), ending with the owner's check of grounding on the test ground.
- **Written:** 2026-12-17, `main` 7c47f0b, by `/design` after the owner's walk of the shape test ground.
- **Assumes:** D53 (the order TW1–TW9; each task ends with the owner's check), D30 (the ledge rule per Pokémon), D45
  (jumps and landings match what is seen; the 0.1 m catch), D27/D34/D49 (collision variant C), D3 (Pokémon as pixel
  cards), the SH4 put-out rule (docs/SHAPES.md 3.12). DESIGN: "Movement" (played-changes), "The owner's play notes
  (2026-12-17)".

## Goal

The owner (2026-12-17): "Review collision, surface positioning, and movement transitions across different Pokémon
sizes and environmental objects. Pokémon should appear physically grounded, and transitions between standing, sliding,
and falling should feel natural." Also: "Prioritize resolving shared architectural problems over introducing isolated
fixes or workarounds."

The camera rides the feet 1:1 (src/render/rig3d.ts header). Every body jolt this task removes is one the camera stops
showing. TW3 smooths what is left.

## Scope

1. **Measure the jolts first.** Write a harness that walks the five validation heroes (Pichu, Totodile, Croconaw,
   Tauros, Feraligatr; docs/SHAPES.md "The validation set") over the test ground's edges, the root and log structure,
   the terraces, the tunnel and the change yard. Make it log every tick where the body's position changes by more
   than its motion can explain: a sideways or backward shift, an upward snap, or a drop. Name the cause of each:
   - the roll-off rule (LOCOMOTION rule 5, F181);
   - the ledge catch (D30, D45);
   - a landing or a step-up;
   - the collision push (variant C);
   - knockback (`knock`, src/sim/combat.ts);
   - being put out of a moved object (SH4).
   Run it with and without enemies firing at the hero, because the owner was unsure whether being hit is involved.
   Report the counts per cause and per size class. These counts are diagnostics, not gates (feel thresholds are the
   owner's).
2. **Fix the sim causes at the shared rule, never per Pokémon or per object.** Examples: a cap per tick on the
   roll-off shift (a ledge rule number in `src/rules/`); knockback that cannot push a body off an edge in one tick;
   landings without an upward snap. Every number lives in `src/rules/` and is read from `ctx.rules`.
3. **The card cut by a wall corner.** A Pokémon's card is a flat picture, so a wall corner can cross the picture while
   the capsule is clear of the wall. Find how the card's depth is written (src/render/three/billboard.ts; the
   instance's depth `bias`). Make the world hide a card only where the body is really behind the solid. Keep the
   x-ray and the own silhouette working (I2c).
4. **Big Pokémon on small objects (the log).** Measure where the capsule rests on the log for each size class, and
   how far the card overhangs past the capsule. Decide whether the body is wrongly supported (the controller resting
   on the capsule's rounded edge) or only drawn too wide. Fix the cause. If the cause is the object's own collider
   (its fit, docs/SHAPES.md section 4), report it and do not change the fit rules (FM's work).
5. **The sudden slide off the root and log structure.** Reproduce it from the harness. Fix it with the cause it shares
   with item 2.
6. **Before and after, in numbers:** the jolt counts (item 1), `npx tsx scripts/camtight.ts --enclosed` and
   `scripts/rigstats.ts` for the camera's hops, and the stuck checks.
7. **Frames:** capture the corner, the log and the slide, before and after, from the gameplay camera
   (`node scripts/build.mjs --out <scratch>`, then `tools/cap.mjs`). Look at them before calling the work done.

## Out of scope

- The camera's own smoothing, distance and dials (TW3).
- Shots, aiming, projectiles and the look (TW2, TW4–TW8).
- The fit check's rules (FM) and the shape system's object rules.
- New traversal (climb, mantle; JL kept them out).

## Records to read

- docs/playtests/2026-12-17-test-ground.md (the owner's section 7, and "What the investigation found" 2 and 7).
- docs/LOCOMOTION.md "Model" and "Resolvers (I1b)" (the rules, rule 5), D30 and D45 in docs/ROADMAP.md, docs/tasks/JL.md.
- docs/COLLISION.md (variant C, the push, "Cost").
- docs/SHAPES.md 3.12 (the put-out rule) and section 11 (the test ground and the validation set).
- docs/RENDER3D.md "Enclosed places (task CE)" and "Pokémon in the world's light (EA2a)"; FRAMING.airFeet
  (src/rules/framing.ts, JL).
- ROADMAP F181, F263, F287, F288.

## Open questions

- **Decide now:** none.
- **Can wait:** the roll-off cap's value and any other feel number. Ship a first value from the measurements; the owner
  tunes it after the walk.
- **Needs play (the owner's check):** walk the test ground with a small and a big Pokémon. Look for:
  - a Pokémon never looks cut in half by a wall corner;
  - a big Pokémon stands on the log without sinking into it;
  - stepping, sliding and falling off the root and the log feel natural, including while being hit.

## Gate profile

`movement`. A replay hash that moves because of a named fix (items 2 and 5) is re-recorded once, with the reason in the
commit (D8). Any other moved hash is a stop.

## Stop conditions

Stop and report if:
- a fix needs a per-Pokémon or per-object exception;
- a fix changes the shape system's fit rules or a contract other systems read;
- an unexplained replay or `gameplayHash` moves;
- `stuckwatch-mesh` or `worldcheck` gets worse;
- anything on the docs/PROCESS.md stop list happens.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md). On 2026-12-17 the next
free numbers were F306 and D54.

Set the row to its end state on the branch.
