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

## Record (task TW1, 2026-12-17, `fix/tw1-grounding`)

### Item 1: the jolts, measured

`npx tsx scripts/jolts.ts` (the validation set's five heroes; 22 walks per hero and heading over the shape test ground:
the log and its ends, a jump onto the log, the yard's boulder, slab and box, the slab moving under the body and the box
turning beside it, the boulder and its step, the turned boulder, both ledges, both terraces, the drop, the bridge, the
arch's crest, the west and east terraces, the tunnel and under the arch; eight headings each, 90 ticks; 135,100 ticks
in all, with and without a hit every 0.25 s). A jolt is a tick whose feet move over 2 cm more than the tick's own motion
(the integrator's velocity times dt, knockback excluded) sideways or backward, up or down. Counts: jolts / over 5 cm /
over 10 cm / the largest (m). `main` 26bb151 against the branch:

| Cause | No hits, before | No hits, after | With hits, before | With hits, after |
|---|---|---|---|---|
| roll-off (LOCOMOTION rule 5) | 382 / 172 / 30 / 0.80 | 173 / 18 / 0 / 0.09 | 510 / 331 / 115 / 0.66 | 501 / 212 / 42 / 0.12 |
| walk-down (the support rule's set-down) | 1105 / 512 / 229 / 0.52 | 504 / 116 / 27 / 0.31 | 1149 / 656 / 249 / 0.69 | 668 / 323 / 85 / 0.32 |
| step-up (the roll) | 442 / 201 / 89 / 0.49 | 473 / 202 / 89 / 0.42 | 625 / 312 / 124 / 0.61 | 657 / 318 / 125 / 0.61 |
| landing | 4 / 0 / 0 / 0.03 | none | 268 / 109 / 14 / 0.12 | 302 / 129 / 19 / 0.12 |
| ledge catch | none | none | 3 / 0 / 0 / 0.04 | 4 / 0 / 0 / 0.04 |
| collision push (variant C) | 10 / 5 / 1 / 0.11 | 10 / 4 / 0 / 0.09 | 235 / 77 / 20 / 0.18 | 233 / 79 / 19 / 0.23 |
| knockback | 21 / 5 / 0 / 0.08 | 18 / 5 / 0 / 0.08 | about 18,400 ticks, at most 0.13 m a tick | the same |
| put-out of a moved object (SH4) | 4 / 4 / 4 / 0.30 | 4 / 4 / 4 / 0.60 | 3 / 3 / 2 / 0.19 | 3 / 3 / 2 / 0.48 |
| carry by a moved object (SH4) | 5 at 2.00 | 5 at 2.00 | 5 at 1.95 to 2.05 | the same |

The largest roll-off per class (Tiny, Small, Medium, Large, Extra Large), no hits: before 0.27, 0.08, 0.45, 0.10, 0.80 m;
after 0.06, 0.08, 0.08, 0.09, 0.08 m. With hits: before 0.36, 0.17, 0.52, 0.66, 0.46 m; after 0.12 m for every class (the
cap plus the hit's own 0.13 m a tick). The largest walk-down per class, no hits: before 0.41, 0.52, 0.46, 0.37, 0.24 m;
after 0.31, 0.23, 0.12, 0.26, 0.12 m. The jolts over 5 cm, by site, after: the log's ends 51, the yard boulder 47, the
boulder step 46, the jump onto the log 42, the first terrace 37, the log 32, the boulder 32, the yard slab 30.

Notes on the table:
- The carry rows are the yard's slab moved 2 m in one tick by the change (`G` on the page): the body on it moves with it
  (SH4's carry, docs/SHAPES.md 3.12). The harness of the "before" run named them `other`, `push` or `knockback`; it names
  them `carry` since. The put-out's larger "after" value is the same box turn with the body settled 2 to 20 cm elsewhere
  before it.
- Knockback (rules.player.knockback, 9 m/s, decaying at 8/s) moves a body at most 0.13 m a tick, never off an edge in one
  tick. Over several ticks hits knock bodies off tops, in the walks with hits: before, Tiny 126, Small 124, Medium 125,
  Large 140, Extra Large 137; after, 137, 132, 134, 154, 164 (a capped roll-off keeps a body nearer the edge it left).
- The collision push with hits leaves out the slab's carries (the carry row).
- With hits the landings are a hit's knockback on the tick of landing, not a snap upward. No landing raised the feet.

### Items 2 and 5: the causes and the fixes

1. **The roll-off's length** (src/physics/controller.ts `clearEdge`). The least shift was found by casting the capsule
   back from its far point (footprint + 4 cm out) toward the body; the cast stopped on whatever it met first. At the first
   terrace's edge it met the 25° slope's wall beside the path and carried Feraligatr 0.83 m in one tick where 0.11 m let
   the fall go on (`--trace terrace-1:1:feraligatr`). Now the shift is found by bisection on the fit itself
   (`step.bisect`, 14 halvings: 0.06 mm). This alone took the roll-off jolts without hits from 382 to 152 and the worst
   from 0.80 to 0.27 m.
2. **The roll-off's speed** (F181's cap; the brief's "a cap per tick on the roll-off shift"). What was left was real
   geometry: a body falling fast onto an edge near its axis needs a large shift to fall on (Feraligatr's near miss on the
   log: 0.28 m in one tick at a 7.5 m/s fall). A roll-off now carries a body at most `rules.physics.controller.step
   .rollOff` (0.05 m, 3 m/s at 60 ticks) a tick; where the least shift is more, the body's round bottom stays on the
   edge, its centre falls only as low as it fits, and its fall speed becomes the fall it made (`BodyMove.held`), so it
   tips off over a few ticks (the same near miss: 0.044, 0.046, 0.023 m on three ticks, then a free fall).
3. **The perched walk-down** (the support rule, LOCOMOTION rule 4). A body whose round bottom rests on a rock's shoulder
   stands above the support under its axis; the rule measured the drop from that support, so a Small body perched 0.33 m
   up the boulder's step was set down 0.53 m in one tick. It now measures from the feet when they are higher: deeper than
   the snap is a fall, as the rule says.
4. **The sudden slide off the root and log** (item 5): reproduced by the harness at the log's ends and in the jump onto
   the log; its cause is the roll-off of items 1 and 2 (`log-jump` was the site of the largest remaining roll-off before
   the cap). Being hit adds the knockback's own 0.13 m a tick to it.

Replays: the least-shift fix moved `range-charmander` (from its 20 s checkpoint) and `shapes-change`; the cap moved
`shapes-change` again. Both re-recorded once in 535d1fe with the reasons (D8). The support-rule fix and the card pull
move no replay.

### Item 3: the card cut by a wall corner

The card is a flat picture through the body's axis, so a wall the body stands beside meets it about one footprint to the
side when the camera looks along the wall, and everything past that was hidden. Each card's corners now move along their
own line of sight toward the camera by the body's footprint (`FRAMING.cardDepth`): the same pixels, the depth of the body's
front. The x-ray and the own silhouette take the same depth. docs/RENDER3D.md "Cards at the body's front (task TW1)".

### Item 4: big Pokémon on the log

`npx tsx scripts/logrest.ts`: every class stands exactly on the log's top (the yard root's flat top, 0.85 m, about
0.45 m wide: feet minus the surface under the axis 0.000 m) while its axis is within 0.2 m of the log's middle, and rolls
off it past 0.25 m. The body is correctly supported. The card is drawn much wider than the body: card half-width against
footprint, Pichu 0.49 / 0.30 m, Totodile 0.81 / 0.40, Croconaw 0.89 / 0.46, Tauros 1.55 / 0.66, Feraligatr 1.77 / 0.88
m; and a PMD sprite draws its nearer feet below the anchor (Feraligatr 0.59 m), which the log's top edge hid. The cause
is the drawing; item 3's depth fixes it (the frames below). The log's collider is not the cause; the fit rules are
unchanged.

### Item 6: before and after

- The jolts: the table above.
- The camera (`npx tsx scripts/camtight.ts --enclosed`): runs with a lens move over 0.5 m against the unblocked camera 67
  → 66, frames 133 → 135, the largest 3.32 → 3.22 m, frames behind a solid 0 → 0, faded over half 938 → 940.
  (`npx tsx scripts/rigstats.ts`): pulled 16.4 → 16.5 %, fading while moving 1.8 → 1.9 %, hops 9 → 9, clip 0 → 0. These
  tracks seldom roll off an edge; the camera's own hops are TW3's.
- The stuck checks: `stuckwatch-mesh` and `worldcheck` in the gate run (the report).

### Item 7: frames

`node tools/tw1frames.mjs <build>/index.html <out>`, on a build of `main` 26bb151 and one of the branch, looked at:
- `corner-wall-*`: each hero 2 cm clear of the slope's south wall, the camera looking west along it. Before, the wall's
  edge cut the card (Tauros: the card's right third hidden); after, the card draws over the wall's face. The lens is near
  the wall in these frames, so the player's own card is partly faded in both (the keep-out fade).
- `log-*`: Feraligatr, Tauros and Croconaw on the log. Before, the log's top edge hid the feet; after, they draw over the
  log's near side.
- `slide-*`: Feraligatr walking off the log's east end, a frame every 3 ticks. In the frame window of the roll-off the
  feet moved 0.40 m before (0.30 m of it the walk) and 0.34 m after.
- Seen on the way: on the 25° slope the ramp rising in front of a body cut its card's lowest rows; after, they draw.

### Decided without asking (D10)

1. **The roll-off's least shift by bisection on the fit** (`step.bisect` 14). Alternative: keep the cast back and skip
   contacts that face sideways (an irregular terrace edge or a hull still stops it early). Criterion: the terrace walk's
   largest shift within the cap (it was 0.827 m; tests/grounding.test.ts, red on `main`). Undo: the cast back.
2. **The cap as a controller rule** (`rules.physics.controller.step.rollOff`, 0.05 m a tick), not a field of the ledge rule
   per Pokémon. Every move of the body rolls off through the same code (its step, the contact's clipped move, the shoves),
   and the shoves and the contact move carry no ledge rule. Alternatives: 0.033 m (2 m/s), 0.1 m (6 m/s, the run speed:
   no smoothing at a run). The value is the brief's "can wait" feel number, for the owner's walk. Criterion: no roll-off
   tick past the rule's value, every class (tests/grounding.test.ts reads the rule); the jolt table. Undo: a large value
   (the replays then print the least-shift fix's hashes).
3. **A held fall's speed is the fall it made** (`BodyMove.held`). Alternatives: hold the body perched and grounded on the
   edge (its fall speed reset every tick: a slow creep off the edge) or airborne with its speed growing (it hangs, then
   drops fast). Criterion: the log near miss tips off in three ticks with no drop jolt (`--trace log-jump:5:feraligatr`).
4. **The support rule from the feet when perched.** Alternative: leave it (the rule's own words, "every deeper drop is a
   fall", were broken by perched bodies). Criterion: no grounded tick lowers the feet past the snap and a tick of gravity
   (tests/grounding.test.ts, red on `main` at 0.530 m); no replay moved.
5. **The card pull: the footprint, at most half the distance to the eye, carried in the local-light attribute's free
   lane.** Alternatives: a fragment depth (three's shadow pass takes a material's depth node too, so the sun's shadow
   map would read it); a shift along the camera's forward (moves the card on the screen); a 21st float in the page's
   card list (every reader of the list changes). Criterion: the frames above; the batch test. Undo: `pull` 0.
6. **The frames use the hero beside a wall with the lens on the open side.** The owner's corner had the lens clear; with
   the lens near a wall the player's own card fades (the keep-out), which no depth rule changes.

### Not changed, and why (deviations from the brief's examples)

- **Knockback** ("knockback that cannot push a body off an edge in one tick"): it already cannot. A hit moves a body at
  most 0.13 m a tick; near an edge it carries the body off over several ticks, which is the hit's designed reaction
  (`rules.player.knockback`, a balance value). The roll-off it starts is now capped like any other. ROADMAP F308.
- **Landings** ("landings without an upward snap"): no landing raised the feet in 135,100 ticks; the four landing jolts
  without hits are at most 3 cm sideways.
- **Step-ups**: the roll lifts a body by a whole step when the face is taller than its round bottom (Pichu 0.42 m in one
  tick at the log's ends). This is the recorded step rule (ROADMAP F69, the owner's "the roll"), not a fault; the camera
  smooths grounded steps. ROADMAP F306.
- **The yard's put-out and carry** (SH4's object rules, out of this brief's scope): a moved object moves what stands on
  it in the same tick (2 m for the slab's `G` move). ROADMAP F307.
