# Locomotion

How a Pokémon body's velocity becomes motion. Code: `src/sim/locomotion.ts`. Tests: `tests/locomotion.test.ts`.
Capabilities: `src/rules/traversal.ts`, `traversalOf` in `src/rules/profiles.ts`, tests `tests/traversal.test.ts`.
Roadmap: R6 in the architecture audit plan (R6a landed: the seam; R6b: capability data; neither changes behaviour;
R6c: the Jump control and the vertical intent, behaviour changed only for edge-sending input, see "Controls"). The 3D
overhaul's I1b (2026-11-25): the partner's body on Rapier's character controller behind `rules.physics.engine`, see
"Resolvers"; code `src/physics/controller.ts`, tests `tests/stepping.test.ts`.
Related: `docs/SIZING.md` (footprints, headroom, `World.moveBody`), `docs/HAZARDS.md` (liquids and falls),
`docs/CONTROLS.md` (bindings, the input side of the Jump edge, descend).

## Model

One shared body step, driven by an **intent**. The driver differs (player input today, AI steering after R7); the
physics does not.

| Piece | What it is | Where |
|---|---|---|
| Body | `LocoBody`: `x y z`, `vx vy vz`, knockback `kx kz`, `grounded`, and the jump acceptance `ctl` (R6c: buffered press, coyote ticks, airborne press spent). `Player` satisfies it directly; a pool driver loads one scratch body per creature (R7) | `locomotion.ts` |
| Intent | `LocoIntent`: planar wish `mx, mz` (length ≤ 1, world axes), held `jump`, and (R6c) the Jump edge `jumpPressed` (absent = the legacy held rule) and the vertical intent `my` (ascend − descend, −1..1; absent = 0) | built by the driver |
| Numbers | `LocoNumbers`: gravity, jump velocity, glide fall speed, step height, ground / air acceleration, knockback decay, jump buffer and coyote time (R6c). `rules.player` (R6b's capability templates carry only what their rows need; body numbers per template arrive with the integrators that use them, R6d / R6e) | `src/rules/defaults.ts` |
| Tick numbers | `LocoTick`: this tick's top speed and stance factor, surface speed and grip, `canJump`, `lift`, `airPress` (R6c), step-up, footprint, height, wide lattice. The caller turns its gameplay rules (buffs, Brace, liquids, carrying, footing) into these | caller |
| State | `LocoState = { integrator, medium }` (`Player.loco`) | `types.ts` |

### Integrators (closed set)

| Integrator | Drive (planar velocity) | Exists today as |
|---|---|---|
| `supported` | eases toward the wish at `groundAccel × grip`, wish scaled by the surface's footing speed | walking |
| `ballistic` | eases toward the wish at `airAccel` (air control) | jump, fall, glide |
| `scripted` | an ability owns planar velocity (direction × speed) | Dash, dash-shaped moves |
| `volume` | 3-axis thrust, drag, limits | **R6d** (not built) |

All three run the same body step after their drive (`advanceBody`): knockback decay, take-off, gravity and the lift row
(`driveVertical`), then a resolver: on the tile model the planar move (step rule, footprint through `World.moveBody`),
headroom, the support (landing with the footprint clear, an airborne footprint cleared at its new feet, slope stick,
leaving the support); on physics the character controller ("Resolvers"). Then the rock recovery on location maps. A
scripted tick keeps gravity and support under it: a dash off a ledge falls, a grounded dash can jump.

**Crossing above wall tops (R1b, docs/SIZING.md "Wall tops").** `LocoTick.over` is an explicit permission to cross above
a wall prop's finite top. It is separate from the integrator: no integrator grants it by itself, and no driver sets it
before R6d, where a traversal template that needs it adds the policy (with its first user, not before). With it, the
planar move passes over a top the feet clear (`World.moveBody` / `collides` with `over`), a descent stops at the top
(`World.topUnder`, from the feet at the start of the tick: downward speed spent, `grounded`, the integrator and the
support untouched, so it is a stop and not a landing), and the rock recovery leaves a body above a top alone
(`World.inRock`). Absent: every wall is solid to any height and every path is the one before R1b (the per-tick oracle in
ledger §23). Losing the permission while above a prop is R6d's declared transition (T31).

The integrator a tick runs is `selectIntegrator(scripted, grounded)` from the body's state at the start of the tick
(scripted wins, then support). Transitions within a tick: supported → ballistic (jump pressed, support ends), ballistic →
supported (contact). `Player.loco.integrator` records the state at the end of the player tick; other systems that change
the body later in the same tick (a lunge in `moves.ts`, a respawn in `hazards.ts`) are picked up by the next tick's
selection, which reads the body, not the record.

### Medium

`mediumAt(world, body, contact)`: a liquid the body is in contact with (`World.liquidAt`), else its support, else air.
Derived from the world, never chosen. Nothing reads it yet (camera envelopes and the volume integrator will, from R6d).

### Lift

`LocoTick.lift` is the glide row: holding Jump clamps the fall to `glideFallSpeed`. The player sets it from
`traversalOf(species, rules).glide` (the `glider` template).

### Controls (R6c)

`jumpControl(body, intent, tick, numbers, dt, integrator)` decides what Jump does this tick, inside the shared body step
(`moveVertical`, where the jump take-off always was), from the body's state at the start of the tick. It returns
`ACT.none | jump | airJump | takeoff`.

- **Legacy intent** (no `jumpPressed`): `jump && grounded && canJump` → jump, exactly the pre-R6c condition; `ctl` is
  not touched. Every driver that sends no edge (the bot, AI after R7, older replays) keeps it.
- **Edge intent**: the §12.6 table (`docs/CONTROLS.md` "In the sim"): a press jumps from a support or inside the coyote
  window, waits in the buffer otherwise, and gives an airborne press the template's one `airPress` meaning
  (`doubleJump` once per airtime; `takeoff` returns `ACT.takeoff`, which nothing acts on before R6d's volume integrator;
  `none`). Holding never jumps again; holding is the lift row (glide). A scripted tick (the Dash) keeps today's ground
  jump and ignores air presses.
- Windows are whole ticks: `round(jumpBuffer / dt)` = 7, `round(coyote / dt)` = 6 at the default rules.
- `my` is carried in the intent and read by no integrator here; look pitch is an input of nothing in this file.
- Allowed driver difference (contract below): only an edge-sending driver buffers. AI intents carry no edge.

## Resolvers (I1b)

The flag picks the resolver, never the integrator: the drives, the Jump control, gravity and the lift row are one code
path (`driveVertical` and the three drives), and `advanceBody` hands the tick's translation to the world's `mover` when
it has one (`rules.physics.engine = 'rapier'`: `World.mover`, `sim/physseam.ts` `PhysicsMover`), else to the tile
model. Only the partner moves on the controller: enemies and bodies stay on the tile World (I1c, owner O2). The crowd's
and a resting body's shove of the partner go through the same choice (`pushFootprint`).

**The body.** One capsule per footprint and height (`capsuleOf`, S1 §8): radius footprint − `offset`, the shape
`height − 2·offset − headMargin` tall, so the controller's envelope is the body with a 1 mm head margin (owner O5).
Tiny (0.30 m, 0.6 m) leaves no cylinder: a ball of 0.29 m, envelope 0.60 m, no head margin (S1 review finding 5; it
matters only for an exact 0.6 m gap). Per class (radius, cylinder half-height): Tiny 0.29, ball; Small 0.39, 0.0495;
Medium 0.45, 0.1395; Large 0.65, 0.1895; Extra Large 0.87, 0.3195 (`tests/stepping.test.ts` "capsules"). **The height
is the body's own on every map, and required (ROADMAP F72):** `LocoTick.height` and `BodyMove.h` have no fallback (the
player's tick and the summed shoves carry `partnerHeight`); a move without a positive height throws.
Numbers: `rules.physics.controller`: `offset` 0.01, `headMargin` 0.001, `maxSlopeDeg` and `minSlideDeg` 46, `snap` 0.35
(the support rule's stick), `probe` 0.25 (the support ray starts this far above the feet, inside every capsule), `rest`
0.015, `edge` 0.02, `backoff` 3, the roll's `step.tolerance` 0.002, `step.margin` 0.04 (the roll-off's reach),
`step.bisect` 14 (the halvings that find the roll-off's least shift) and `step.rollOff` 0.05 (the most a roll-off carries
a body in one tick; task TW1), `step.lead` 0.04 (the spacing of the probe that checks a roll leads onto a top; task TW1-R). The step height is `LocoTick.stepUp` (`rules.player.stepHeight`, 0.6, or the climb out of a liquid).
No other probe distance is a literal.

**Exact unless cut (ROADMAP F70).** A move Rapier's controller reports no collision on is the desired translation
itself, in 64-bit (its own answer is the f32 sum); a move it reports collisions on is its answer. "Cut" is read from the
collisions it reports, never from comparing its answer with the wish. Floor heights are the world model's:
`PhysicsWorld.supportBelow` returns a box's f64 top (a liquid's surface) when its ray enters the box from above, and the
height of a contact a cast meets is the touched box's f64 top (a cast's f32 witness is centimetres off along an edge a
round bottom barely overhangs). Meshes (the stair ramps) keep the f32 contact; on G1's generated terrain the exact height
must come from the model's triangles in 64-bit. Whether a capsule fits is decided in 64-bit too (`clearOf`, used by
`fits` and the harness's `clearAt`): the candidates are the colliders whose bounding boxes meet the capsule's (Rapier's
broad phase), and a box among them is tested exactly from the model's bounds (the distance from the vertical capsule's
core segment to the axis-aligned box, under its radius); a mesh or hull by Rapier's intersection test. Neither of
Rapier's own tests is exact within a centimetre: its intersection test reports a capsule over a box top as intersecting
at gaps up to its offset (at about a third of positions), and its contact query put a capsule 5 mm into a box's vertical
edge at +6e-5 m (`navwalk` mt-moon seed 5).

**One tick on the controller** (`resolveOnController`, then `CharacterKit.move`; positions are kept as the feet, the
centre is the capsule's lift above them only for Rapier's calls):
1. The vertical drive sets `vy`; the desired translation is `(vx + kx, vy, vz + kz) · dt`.
2. Rapier's controller slides it against everything that stops a body (collision mode `MODE_MOVE`: the model's
   colliders, liquids at their surface, the map edge, a wall prop's column above its top, the stair wedges). Autostep
   and Rapier's snap are off. A supported body sends a planar move only (Rapier returns no movement at all for a capsule
   resting at its offset asked to move even slightly into the floor). No collision: the exact desired move.
3. **The roll (ROADMAP F69).** A supported move the controller cut, and the move of a body resting on an edge ahead of
   its wish (its feet more than `rest` above the support under its axis: part way up a rise, or on a ramp), goes the
   tick's own travel, lifted by the least height at which the capsule fits there:
   - where the capsule fits at its own height there is nothing to roll over (the controller's 1 cm skin cut the move
     short of a face it has not reached): the move is the desired one, and a body part way up an edge holds its height
     (the support would set it back down onto the edge by its skin);
   - else the planar carry is the controller's own move at the body's height with what it may roll over left out (the
     boxes whose top is within the step of what it rests on, and since SH2 any shape object's solid part, a turned box,
     a hull or a closed mesh, whose top (its highest vertex) is within it: ROADMAP F202; Rapier's query predicate): the wish itself, or slid at its
     full radius along what stands higher (a corner where a higher block meets the rise, the location maps' diagonal
     staircases: the tile footprint glides off the higher block as it steps up). Then lift the capsule by the step
     height plus two offsets (a ceiling cuts it short), carry it over (a slab refuses it), cast it down onto what is under
     it, and take it when what it lands on is a rise (above the support under its axis), its top no more than the step
     (+ `tolerance`) above what it rested on, the landing lifts it, it fits, **and it leads onto a top** (task TW1-R,
     D55): from where the round bottom lands, inward (away from the axis), the support every `step.lead` m (0.04),
     probed from the highest top the step allows, stays at most the step above what it rested on until the surface rises
     no steeper than the climb angle, along the walk and to one side across it (a top or a walkable slope); a surface
     higher there reads as the probe's start and refuses the roll. What it rested on: its feet when they
     stand on the support under its axis (within `rest` of it: a block edge it is pressed against is not what it rests
     on); perched higher, the top of the edge under its round bottom where that is a top (an axis box's top, a part's
     top within `rest` of its highest point, or a contact within the climb angle: a wide body climbs a diagonal
     staircase from block edge to block edge) no more than the step above its feet (a wide round bottom's side touches
     tops it does not rest on), else its feet (task TW1-R). Top to top, never past the step (S1's
     over-climb).
     **Up only by a step or a slope (task TW1-R; the owner, 2026-12-17, D55: "walking into an obstacle should not
     automatically lift the Pokémon onto it or cause it to ride up a steep or rounded side").** Before TW1-R the top a
     roll landed on was the height of the contact, which on the side of a rounded part (the yard root, a boulder's
     flank) is below its top, and a perched body measured the next roll from that contact: Pichu rolled onto the
     0.85 m log, 0.45 → 0.63 → 0.83 → 0.85 m, one roll a tick (ROADMAP F71's chain), and the big bodies rode part way up
     its side. `scripts/climb.ts` walks the validation set into every obstacle of every authored map from eight headings
     at three aims with no jump, and judges each rising tick against the rule (the heights under the body's path, and
     one footprint round it: a stretch steeper than the climb angle rises at most the step before a top or a walkable
     slope begins): docs/tasks/TW1-R.md "Record".
   The round bottom rolls up the edge tick by tick at the body's own speed and arrives on the top as its axis crosses
   the edge, as the tile body rises onto it then. Every tick of a roll is grounded (a Jump press there is a ground
   jump). I1b's first cut carried the capsule a hop of up to the step height and radius + 4 cm in one tick (a flight of
   steps 20–57 % faster than flat ground); S1's "tick's own travel" rule perched and fell back at slow and 45°
   approaches (the skin stopped a body slower than 0.6 m/s short of the face for good, and the support set a body part
   way up back down onto the edge): the roll's first case answers both.
4. **The support rule (ROADMAP F66, owner 2026-11-25: the tile model's, for every size class).** A supported body stays
   supported while its feet after the tick's gravity (the support under its axis at the start, plus `vy·dt`) are less
   than `snap` above the support under its axis at the end: the tile model's `STICK` (`b.y − g < 0.35`). Drops up to
   0.3583 m (0.35 + g·dt²) are walked down, every deeper drop is a fall, whatever the class, speed or approach. A body
   perched above the support under its axis (its round bottom on a rock's shoulder or a ledge's edge) measures from its
   own feet (task TW1): measured from the support under its axis, a Small body perched 0.33 m up the shape test ground's
   boulder step was set down 0.53 m in one tick. No replay moved for it. A body
   walking down is set down by a shape cast onto what is under it: the floor under its axis, or the edge of the ledge
   its round bottom then rides down over the next ticks (the tile body drops the full height in one tick). A fall leaves
   the support this tick: ballistic from the next, with coyote time and the air press as on tiles. The contact's own
   slope does not decide it: a round bottom on a ledge's edge reads as a walkable slope until it has ridden 0.3 × its
   radius down, which is what made I1b's first cut walk Medium to Extra Large down 0.5 m and Extra Large 0.6 m.
5. **Landing.** A falling body lands as the tile body does: feet at or below the support under its axis (the world
   model's height) land on it on that tick, else the fall goes on. A fall the controller met only floors on (every
   reported collision a stand) keeps the exact desired planar end and height (its offset cut such a fall a hair above
   the floor, a tick early: F70). A ledge's edge that cuts a fall is not a landing (the tile body falls past it, its
   footprint over the ledge; the edge is a contact whose tangent plane, carried to the axis, passes more than `edge`
   above the support there, or a contact steeper than the climb angle): the capsule is carried clear by the least
   horizontal shift away from the ledge (its direction from a ring of eight support rays at 0.9 × the radius; its length
   by bisection on the fit, task TW1) that lets the tick's fall go on, its round bottom rolling off the edge, and it falls
   on. **At most `step.rollOff` a tick (task TW1; ROADMAP F181):** where the least shift is more, the body goes that far,
   its centre falls only as low as the capsule fits there (its round bottom stays on the edge), and its fall speed
   becomes the fall it made this tick (`BodyMove.held`; locomotion.ts, as a ceiling spends a jump), so it tips off the
   edge over a few ticks instead of hanging on it. Before TW1 the shift's length came from a cast back from its far
   point, which stopped on whatever it met first: at the shape test ground's first terrace the 25° slope's wall beside
   the path carried Feraligatr 0.83 m in one tick where 0.11 m let the fall go on; and a fast fall onto the log's edge
   near the axis took 0.28 m in one tick (Extra Large). Two exceptions: where the tick's own planar
   move once more takes the axis over a support higher than the one under it and at or above its feet (a corner cut
   across the corner of a chasm: the tile body falls one tick and lands back up there), the capsule waits on the edge,
   airborne, and lands there next tick; where the shift has no room, it lands on the edge, perched.
   - **A face beside the capsule cuts no fall (EG).** A body that slides down a wall, or presses into one, rests within
     its offset of it, so the fall's cast keeping the offset stops at once on a contact that faces sideways (its normal
     within 3° of horizontal: `SIDEWAYS` in `src/physics/controller.ts`). The cast is repeated keeping no offset. Before
     EG such a face was read as a ledge's edge, and the roll-off carried the body off by its footprint + 4 cm in one
     tick (0.44 m Small to 0.89 m Extra Large), most often on landing at the foot of a rock after a jump that fell short.
   - **An airborne move never ends above its own arc (task JL; the owner, 2026-12-04, ROADMAP D45).** Rapier's slide
     turns planar motion into lift where a round bottom meets an edge: it lets a rising body climb any contact (its
     "climbing intent") and a falling one any contact within the climb angle. Before JL a run-up jump at a wall rose over
     the edge faster than its arc (1.70 → 1.90 m where the free arc peaks at 1.75 m) and, with the catch off, ended on
     tops up to 0.15 m (Tiny to Medium) and 0.25 m (Large, Extra Large) above its arc. Now, when the controller's answer
     for an airborne move ends higher than the move's own height (the start, plus the rise of a rising move, within
     `step.tolerance`), the move keeps that height and as much of the controller's planar carry as fits there (halved
     until it fits). Where the start itself does not fit there (a cast that grazed an edge left the capsule a few
     millimetres into it, F58), it is lifted at its start only as far as it must be to fit. No replay moved for this.
     What is left: a landing whose axis crosses the edge in the tick the arc is at its highest stands the feet on the
     top up to 2 cm above them (the landing above; `tests/jumplanding.test.ts` allows 3 cm).
   - **A move reported clear is checked when airborne (JL).** Rapier reports no collision for some moves of a capsule
     that starts within its offset of an edge (rolling off one, sliding down a face), so "exact unless cut" took them
     into the world: 4.7 cm into a face in a fall beside it, 2.5 cm into a top's edge after a ledge catch (the body then
     walked on inside the top), and 7 of `scripts/jlsweep.ts`'s 25,920 jumps ended on tops past the catch's rise. Where
     an airborne move reported clear does not fit at its exact end but its start does, it goes as far along itself as
     fits (bisected); the next tick goes on from there. With it the sweep's overlapping ticks fell from 11,407 to 25
     (8,452 before JL at the same rise); the 25 left are older than JL (ROADMAP F269). No replay moved for it.
   - **The ledge catch (EG; the owner, 2026-12-02, ROADMAP D30; its tolerance D45, task JL).** A third exception, from
     the body's ledge rule ("Capabilities": `traversalOf(species).ledge`, the default `rules.locomotion.ledge`). With
     `catch` `'intent'`, a body whose round bottom catches the edge lands on it, perched, when all hold: the player's
     wish points onto the edge (the cosine between the wish and the direction from the axis to the contact at least
     `intent`), the top it would stand on is no more than `rise` above its perched feet (and never more than the step),
     and the controller's move this tick took the body toward the edge. The top it would stand on (JL) is the caught
     top (a box's exact top), or the support one footprint inward from the contact where the surface goes on rising (a
     hull's rounded shoulder, a mesh): the contact's own height is below the top there, and before JL the roll then
     carried the body up the shoulder past the rise (the shape test ground's boulder: up to 0.41 m above the feet's
     highest point, Pichu included, whose round bottom reaches only 0.29 m). The probe starts at the highest feet the
     catch allows, so a higher surface inward reads as at least that high and refuses the catch. From the next tick the roll (rule 3: a body resting on an edge ahead of its move) carries it
     onto the top at its own speed. Otherwise, and always with `'rollOff'` or a `rise` of 0, it rolls off as above. The
     catch follows the wish on the tick it happens; afterwards the body's momentum is its own: let go on the edge and its
     ground glide (as on flat ground) may still carry it the last few centimetres onto the top (EG measured up to 0.21 m
     from the edge), and pushing away rolls it off. A shove has no wish and never catches; the tile resolver has its own
     airborne step and ignores the rule (D8). Measured on a 1.45 m face at 6 m/s (`tests/rockedges.test.ts`), EG with
     its `rise` of 0.6 m: every class landed on the top from every run-up of 0 to 3.0 m and never moved back (0 m in
     every tick; the test allows 5 cm); the catch band ended at 3.14 to 3.42 m (without it, the roll-off band ended at
     2.20 to 2.76 m), widest for the largest bodies, whose round bottom reaches the edge first. JL, `rise` 0.1 m (the arc
     clears this face by 0.30 m): every class lands from every run-up of 0 to 2.58 m (Extra Large) up to 2.92 m (Tiny),
     catching at most 0.10 m; at 0.6 m on JL's controller, 3.00 to 3.14 m. The controller counts catches
     (`characterStats.catches`).
     **What the tolerance does (JL, D45).** The held jump's arc peaks at 1.75 m at 60 ticks a second for every class
     (`(jumpVelocity² / 2·gravity)` is 1.84 m between ticks). With EG's 0.6 m a body ended on tops its feet passed up to
     0.25 m (Tiny), 0.35 m (Small, Medium), 0.55 m (Large) and 0.65 m (Extra Large) below, the round bottom's reach
     bounding the small ones: Large reached 2.3 m tops and Extra Large 2.4 m. With 0.1 m every class ends on a top at
     most 0.1 m above its arc's highest feet, on every surface (`tests/jumplanding.test.ts`: box faces every class, the
     shape test ground's hulls, slabs, terrace, walls, bridge deck and root leg with the validation set's heroes). The
     0.6 m stays one balance rule away (`ledge rise = 0.6`). The 2.0 m terraces and bridge deck of the shape test ground
     are no longer jumpable (they have slopes); the boulder's top from its 0.45 m step, a knife edge (0.45 + 1.75 =
     2.20 m), stays reachable for every hero of the validation set (Extra Large by a catch; at a `rise` of 0 it is not).
     Balance rules (docs/BALANCE_RULES.md; task BR, ROADMAP F183) set `catch`, `rise` and `intent` per Pokémon (`ledge
     catch`, `ledge rise`, `ledge intent`) over the body's ledge rule; the ground glide is `acceleration` (F182).
   - **Decided without asking (EG, D10).** Each can be undone without moving a recorded decision; each is tested.
     - *Sideways is within 3° of horizontal* (`SIDEWAYS` 0.05 on the contact normal's up component). Alternatives:
       1e-3 (missed a Tiny ball's contact on a face, which reads 0.011 in f32); comparing the contact's height with the
       round bottom's centre (needs the cast's witness height, centimetres noisy at an edge). Test: the wall drops of
       `tests/rockedges.test.ts` (2475 cases, 0 carried off; red before the fix).
     - *The defaults* `rise` 0.6 m and `intent` 0.5 (the rise replaced by D45: 0.1 m since JL, the owner's pick from JL's frames,
       2026-12-07, as the initial tolerance). The rise equals the step (`rules.player.stepHeight`), so a catch
       never climbs higher above the feet than a walking body may step; the intent lets the wish be within 60° of the
       edge, so a 45° approach to a straight edge catches and a wish along the edge does not. Both are rule data
       (`rules.locomotion.ledge`), probed by the rule-switch test (a rise of 0.05 reaches fewer tops; a wish along the
       edge makes no catch), not pinned.
     - *The catch lands the body perched, not riding airborne.* The first version kept the body airborne on the edge:
       the growing fall speed pressed into the slanted contact, progress faded, and on deep catches it rolled off after
       six ticks with a 0.164 m jolt (Large, 2.86 m run-up). Perched, the existing roll carries it on at its own speed:
       0 m backward in every tick, every class, run-ups 0 to 3.0 m (the catch test).
     - *Momentum is kept after the catch.* The catch reads the wish only on its own tick. Turning a body that still moves
       forward back off the edge would be the abrupt backward displacement D30 rules out. Pushing away rolls it off (the
       push-away test); letting go may still carry it on (a play item).
     - *The catch needs the move to have gone toward the edge*, so a body pressed against something it cannot pass rolls
       off instead of hanging on the edge (covered by the catch and push-away tests: every catch ends on the top or on
       the floor).
     - *No `ledge` template is shipped.* `tests/traversal.test.ts` pins the shipped template ids; a Pokémon's own rule
       comes from a rule set's template row listed in its traversal (the ledge-rule test). ROADMAP F183: BR's
       registry should reach it.
6. **Rest.** A grounded body whose feet end within `rest` of the support under its axis stands exactly at that height,
   where the capsule fits: the tile model's feet on its support, and the dip Rapier lets a walking capsule sink where
   two boxes meet (S1 §7 "Seams") lifted out. A capsule on a ramp or rolling over an edge stands where the controller
   left it.
7. A rising move cut by a ceiling (a reported collision with a surface facing down within the climb angle of straight
   down) spends the jump's speed; grounded is "on the ground and not rising"; x and z keep the tile model's clamp to
   the map bound.

**Not on the controller:** `LocoTick.over` (R1b's crossing permission; no driver sets it before R6d, so a wall prop's
column is solid to any height here) and the landing clear (a capsule never stands in a lip). The rock recovery runs on
both resolvers.

**Liquids** keep today's behaviour (owner, 2026-11-25): the adapter puts no bed under a liquid (F25), so a liquid is a
floor at its surface for the controller, as the tile model supports a body at the surface; contact (`liquidContact`),
exposure and the shipped `swim` kind are unchanged. WORLDGEN3D Q9's wade, float, dive and depth-relative damage are
I4's, with the liquids registry, on maps that have beds.

**State.** The capsule colliders (collision groups 0: no query meets them) are moved to the body before each move, and
the controller object holds settings only: the Rapier world keeps nothing a later tick reads, so nothing of it is in
the replay hash (ROADMAP F62). A restored snapshot reuses the capsule colliders by handle.

**Where it differs from the tile resolver** (all measured on the adapter maps):
- A rise is rolled up, not popped: the tile body walks its axis to the edge at full speed, overlapping the step, and
  rises onto it in one tick; the capsule's round bottom meets the edge first and rises over the ticks until its axis
  crosses the edge, at the same speed. Crossing time is the same: a flight of four 0.3 m or 0.5 m steps (1 m treads) is
  crossed in exactly the ticks of flat ground by every class at 0.5, 2, 6 and 9 m/s on both resolvers, and no tick
  moves a body further than its own travel (ROADMAP F69).
- A round bottom rides small lips: the controller climbs a lip lower than about 0.3 × the radius as a slope, and a body
  perched on a block's edge stands up to that much below the block's top.
- Walking off a ledge: supported and airborne exactly as on tiles (rule 4), from the tick the axis crosses the edge
  (the stepping test's 420 walks: identical, tick for tick). The round bottom rides the edge down a drop it walks down
  (x identical to the tile body's), and rolls off the edge of one it falls from (rule 5): up to 0.154 m beyond the
  tick's own travel in one tick (Extra Large walking at 0.5 m/s), 0.78 m in all over a 0.8 m fall; at 6 m/s up to
  0.114 m. The roll-off is the one place a tick moves a body further than its own travel. After a fall the tile body
  is elsewhere too: its footprint is cleared of the ledge at its new feet (a Large body off 0.6 m at 2 m/s moves
  1.32 m in its first airborne tick on tiles), so x differs by up to 1.6 m after a fall.
- The crowd's and resting bodies' shoves of the partner are summed over their system's loop and resolved in one move
  (`Shoves`, `flushShoves`): the tile model moves the footprint at each shove, so a later shove there starts from where
  the earlier one left it.
- Free moves are the tile model's own: on flat ground the controller's x, y and z are the tile body's bit for bit (a
  3 m walk at 0.5, 3 and 9 m/s: 0 difference; the first cut drifted 0.7 mm), a flat-floor jump flies the tile arc and
  lands on the tile's tick at y === 0, and `jumptiming --physics rapier` taps jump at ticks 12 54 96 as on tiles.

**Checks.** `tests/grounding.test.ts` (TW1, 4 cases: the roll-off's least shift past a wall beside it; no roll-off tick
past `step.rollOff`, every class off the log, the terraces, the boulder and the bridge; no supported tick lowers the feet
past the snap and a tick of gravity, perched or not; the card pull reaches its instance). `scripts/jolts.ts` (TW1) walks
the validation set over the shape test ground's edges, tops and passages, with and without hits, and counts every tick
where a body moves more than its own motion explains, by cause and size class (docs/tasks/TW1.md "Record"). `scripts/climb.ts` (TW1-R) walks the validation set into every
obstacle of every authored map with no jump and counts each walk whose feet rise past what D55's rule allows (a step
or a walkable slope), with the mechanism that lifted it (docs/tasks/TW1-R.md "Record"). `tests/climbrule.test.ts` (TW1-R, 3 cases): no body walks onto
the log or from beside it onto the yard box without a jump, and the yard slab stays a step.
`tests/rockedges.test.ts` (EG, 7 cases: drops beside a wall, the 3D range rock's stand and edge walk, the ledge catch, its let-go, its rule switches and its range repro). `tests/jumplanding.test.ts` (JL, 5 cases: no airborne move ends above its arc; no jump ends on a top past the rise above its arc, and a rise of the step does; the shape test ground's surfaces with the validation set; the jump stations stay reachable; sizes × run speeds × jump speeds × approach angles, with no overlap after a catch). The harnesses: `scripts/jlsweep.ts` (the owner's verification sweep, 25,920 jumps; `--case` one jump), `scripts/jlmeasure.ts` (box faces, every class, by height and run-up; `--trace` one jump), `scripts/jlground.ts` (the shape test ground's faces), `scripts/jltrace.ts` (one jump there, tick by tick). `tests/stepping.test.ts` (11 cases): the capsules; every class climbs 0.3, 0.5, 0.55 and 0.6 m at 0.5–9 m/s
head-on and at 45° and refuses 0.62, 0.65 and 0.8 m; crease stalls (risk R13) 0 ticks on the climbs and on the range's
stair flight; the 2.4 m underpass; **the drops (F66):** every class at 0.5–9 m/s from two starts off 0.3, 0.3582,
0.359, 0.4, 0.5, 0.6 and 0.8 m, grounded per tick from the edge as on tiles (420 walks, 0 differences), coyote time on
every fall; **liquids:** a plain body walks into a deep pool and rests at its surface in contact on both resolvers, and
`scripts/hazplay.ts`'s wade-in on Shrine Gorge seed 3 runs on the flag (Totodile swims safely at the surface, Rattata is
exposed, takes damage and wades out); **collision groups:** with a capsule at the body, the shot and aim ray, beam and
orb sweeps, sight, solidAt, overlaps, the support below and the liquid at a point all pass through it in every query
mode; **the roll (F69):** over every controller move of the step matrices no tick moves the body further than its own
travel along the wish or at all, and on every climb each tick from the first roll to standing on the top is grounded,
goes its whole travel and never sinks; a four-step flight takes the ticks of flat ground, every class, both resolvers;
**exact unless cut (F70):** a free walk, fall and take-off return the desired 64-bit translation, and a flat-floor jump
flies the tile arc bit for bit and lands at y === 0 on the tile tick. The tile tests ran on the flag with a preload
(`tests/setup/physics-on.ts`, 27 of 27; the test inputs give each tick its height, ROADMAP F72); X1b-1 removed the preload
and its gate: the defaults are the 3D stack, so `npm test` runs these files' runs on it. The cases about tile geometry,
not feel:
- `locomotion: the medium is derived from the world` reads the tile model's liquids on a map edited after the physics
  world was built (`mediumAt` asks `liquidContact`, which stays on the tile World on both resolvers): it passes, but
  says nothing about the controller (the stepping test's liquids case does).
- `coyote time` and `jump buffer` walk off a 2 m ledge and fall from 3 m on a flat tile map: they pass, on adapter
  geometry.
- `a press that cannot jump yet (exposed in a liquid)` and `jump takes off … a liquid that forbids the jump` set
  `canJump` false on dry ground: the liquid is only the reason given; they pass.
`scripts/navwalk.ts all 5 --physics rapier` (the trainer of every size class to every mandatory target, capsule clear
of the physics world every tick) and `scripts/stuckwatch.ts all 3 --physics rapier` (TRAPPED by the controller's own
headings) are the reachability gates.

## Capabilities (R6b)

What a body CAN do to get around is data: reusable **template rows** in `rules.locomotion.templates`, a **list of
template ids** per species, and one accessor, `traversalOf(species, rules)`, that every system reads (sim, world,
render, UI). Elemental type and named abilities are never read: a Flying type does not imply flight, and the Levitate
ability (`rules/abilities.ts`) stays a Ground-damage immunity.

| Kind | Template (shipped) | What it does today | Driver today | Reader |
|---|---|---|---|---|
| `glide` | `glider` | ballistic lift row: Jump held in the air clamps the fall to `rules.player.glideFallSpeed` | player | `player.ts` → `LocoTick.lift` |
| `hover` | `fixed-hover` (`height` 0.9, `step` 0.05, `levels` 10, `bob` 0.15, `bobRate` 3) | wild body at `height + ((slot × 37) mod levels) × step` above the terrain, bobbing; no footprint, no wall test | AI (`enemies.ts`, until R7) | `enemies.ts` spawn and bob |
| `swim` | `surface-swimmer` | safe in open water: no exposure, `rules.hazards.water.safeSpeed` | both | `canSwim` → `hazards.safeIn` |
| `ledge` | none shipped; every body without one reads `rules.locomotion.ledge` (`catch` `'intent'`, `rise` 0.1 since JL, D45 (EG's 0.6 before), `intent` 0.5) | what an airborne body does when its round bottom catches a ledge's edge: rides onto the top while the wish pushes onto it (`'intent'`), or rolls off (`'rollOff'`); "Resolvers" rule 5 (D30) | player | `player.ts` → `LocoTick.ledge` → the controller |
| `fly` | reserved, R6d | sustained flight: volume × air | — | validator rejects |
| `levitate` | reserved, R6e | constrained, timed levitation above the support: volume × air | — | validator rejects |
| `dive` | reserved, R8 | underwater movement: volume × liquid | — | validator rejects |

A species may hold several templates (Charizard: `glider` + `fixed-hover`), at most one per kind. Glide and hover are
separate rows on purpose: they are the two different things the roster's `flying` flag meant (the player's glide, the
wild float), and each driver uses the row it can drive. R7 puts both drivers on the same rows.

**Where the list comes from.** `SPECIES_OVERRIDES[id].traversal` (`src/rules/profiles.ts`) when present, replacing
everything below (`[]` = no capability). Otherwise derived: the roster's legacy `flying: true` → `LEGACY_FLYING`
(`glider`, `fixed-hover`); a type in `rules.hazards.water.safeTypes` (the Water type) → `LEGACY_SWIM`
(`surface-swimmer`), the swim rule the older layers keep. `traversalOf` is the only reader of the `flying` field
(`tests/traversal.test.ts` gates the source). Swimming lent by a move (Surf, `rules.hazards.water.safeMoves`) stays in
`canSwim`: it depends on the move set, not the species (R6f's `grant` primitive is its eventual home).

**Policies.** The old flag also decided rules that are not movement. They are separate fields of `Traversal`, each with
its own readers, defaulted from the capabilities:

| Field | Meaning | Default | Readers |
|---|---|---|---|
| `air` | holds an air capability (glide or hover) | derived | camera framing (`chaseinput.ts` → `ChaseFrame.flying`), roster label "flies" (`ui.ts`) |
| `groundNav` | a wild body routes on the ground: footprint, walkable placement and relocation, spawn room check, Hold raid parties, habitat ground profiles, spawn-pool `fly` filter | no hover row (derived; R7 separates it when fliers get real altitude and wall tests) | `enemies.ts`, `director.ts`, `compositions.ts`, `spawning.ts`, `habitat/mode.ts` |
| `ventImmune` | habitat vents do not hurt the trainer's partner standing on them (wild bodies are judged by height) | `air`; `SPECIES_OVERRIDES[id].ventImmune` overrides | `hazards.ts` |

Spawn *permission* (`requires` / `avoids`, `docs/SPAWNING.md`) is unrelated and untouched.

**Numbers and caching.** Rows are rules data, so a rule set may retune them (`ruleOverrides.locomotion.templates`).
`traversalOf` caches one resolution per rules object and species object (rules are cloned per run and not mutated
after). Content-time readers without a run (`spawning.ts` filters, `compositions.ts` jobs) use the default rules, as
`habitatAllows` does. `validateTraversal(rules)` reports unknown kinds, reserved kinds, bad hover numbers, unknown or
duplicate template ids in a species list; `tests/traversal.test.ts` asserts none for the shipped data.

## Acceptance (R6c)

Every `scripts/checksum.ts` line identical to R6b (60 of 60). The R6b per-tick oracle, extended with input variants
(bot; held Jump injected without an edge; the same plus `my` every tick; bot plus `jumpPressed: false`), on the
pre-R6c tree and the R6c tree: identical. `tests/jumpcontrol.test.ts`: legacy and edge rules, buffer and coyote windows
tick by tick, `airPress` meanings, the Dash, `my` and look pitch inert, determinism. `docs/CONTROLS.md` has the input
side and `scripts/jumptiming.ts`.

## Contract for later phases

- Functions take numbers and an intent and write to caller-owned scratch. No `Player`, no pool, no `ctx`, no
  allocation (500 enemies).
- Allowed driver differences, each with its reason: float32 storage in pools (the caller rounds before the wall test and
  on store); no input buffering for AI (an AI intent sends no `jumpPressed`, so `jumpControl` takes the legacy path and
  `ctl` stays zero); relocation and spawn placement are director rules, not physics.
- R6d acts on `ACT.takeoff` (→ volume × air) and reads `my` in `stepVolume`; the volume rows of the §12.6 table (Jump
  pressed: nothing; held: ascend; descend held: descend, landing on support contact) belong there.
- Enemy motion stays in `src/sim/enemies.ts` until R7 moves it here behind its flag (one planned hash migration). Shared
  now: the landing clear (`clearLanding`), which was already the same `World.moveBody` call on both sides.
- `tests/locomotion.test.ts` gates the player half of T38: `src/sim/player.ts` holds no gravity, jump, glide, support,
  headroom or wall arithmetic, and the player controller and a plain body on the shared step move bit-identically.

## Acceptance (R6b)

Every `scripts/checksum.ts` line identical to R6a; the R6a per-tick oracle, extended to every enemy's hover height,
footprint and roles, hazard events, gliders, hoverers and swimmers as the player and two habitat maps (vents, river):
identical. Pure policy readers (spawn tables and filters, composition jobs, habitat ground profiles, `canSwim`,
spawn placement per species, the camera's air flag) and a vent-exposure run of every species: identical.

## Acceptance (R6a)

Every `scripts/checksum.ts` line identical; `navwalk all 5` and `stuckwatch all 3` unchanged; `perf-sim --gate` passes.
The checksum hash skips `vy`, knockback and `grounded`, and the bot never jumps, so R6a was also checked with a stricter
per-tick oracle (every player motion field and every enemy's height, bot input plus injected jumps, Charizard for the
glide row, seven rule sets): identical before and after.
