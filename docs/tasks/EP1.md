# EP1: the charged pond

- **Type:** gameplay experiment.
- **Written:** 2027-01-01, main fdc1919.
- **Assumes:** D82, D79, D58, D60, D72, D20, D22; docs/elements/ELECTRIC.md E2 to E8; the `docs/DESIGN.md` rows "Electric" and "Water".

**Do not start before WD is done and the owner has played it.** EP1 stands on WD's water query and runs with WD's switch on.

## Goal

An electric attack that touches the pond sends a pulse racing through the water. Everyone in its way is in danger, and can see it coming.

The owner (2027-01-01): "Electricity delivers energy that can propagate through conductive entities, interact with receivers and dissipate." On how it
moves the owner chose: "It races along, visibly". On who is hurt: "Everyone in it, you too".

## Scope

1. **Entering the water.** An electric attack enters the water where its path first meets the surface. Today shots pass through the surface and
   stop at the bed (`castWorld` leaves liquids out). A hit on a Pokémon that stands in the water does not charge the water.
2. **The path query.** One question to the world: which conductors touch this point, and how well do they carry. Water answers it now, through WD's
   query. Metal can answer it later (EP2) with no change for its callers. No rule of this task names a pond.
3. **The pulse** (E4): it spreads from the entry point at a set speed, weakens with the distance and ends at its reach. It acts once on each Pokémon that is
   in the water as the front passes. It leaves nothing behind.
4. **Who it acts on.** Everyone in the water, the Pokémon that fired it included. The sim records who sent it.
5. **Static.** Electric attacks and pulses fill one meter per Pokémon. It fades after a pause. An Electric Pokémon and a Ground Pokémon are never
   paralyzed; a pulse does nothing to a Ground Pokémon.
6. **Paralysis.** At a full meter the Pokémon cannot move or act for a short time. Then it is protected for a short time.
7. **The practice source.** A post beside the pond sends a pulse at a set interval. The owner can switch it on alone, to practise without an opponent.
8. **Cues.** Placeholder cues for: water that conducts, the front and its direction, static on yourself and on the target, paralysis, protection.
9. Everything applies the same way to the player, the targets and the sparring partner. The sparring partner can send a pulse and can jump one.

## Out of scope

- Metal, machines, generators (EP2). Puddles, rain, wetness and its faster static.
- The real status system (ST): the room, the axes, Rest, the final badges.
- A Ground Pokémon that blocks for others, and zero damage from direct attacks (F376 comes first).
- Heat, ignition, light. The parked bonus of a charged Electric Pokémon. Lightning Rod.
- The final look.

## Data

Names are proposals.

| Value | Table | Start |
|---|---|---|
| The switch; the practice source and its interval | a new block `rules.electric` in `src/rules/defaults.ts` | off |
| The speed, the loss per metre in water, the reach | the same | tuned in the task; the reach stays shorter than the pond's 16 m, so that its end can be seen |
| Damage and static of a pulse, against those of a direct hit | the same | one pulse never fills an empty meter |
| The meter's size, pause and drain; the length of paralysis and of the protection | the same | 5 (docs/STATUS.md S1); the rest is tuned |
| The electric payload of each move | the move rows (`src/rules/moves.ts`) | every damaging Electric move that the range's heroes and the sparring partner use |
| Never paralyzed; not affected by a pulse | a trait on the Electric and the Ground row (`src/rules/elements.ts`) | as written |

## Records to read

docs/elements/ELECTRIC.md sections 3, 6 and 7. docs/elements/WATER.md W5 and W6. docs/STATUS.md S1 to S4, R15, R46. docs/tasks/WD.md and its
record. docs/HAZARDS.md "Liquids". docs/THIRD_PERSON.md "Aiming and attacks".

## Open questions

- **Decide now:** none.
- **Can wait:** whether a floating Pokémon can avoid a pulse at all. It cannot jump, so its only answer is to stay out of deep water. The variant below
  keeps both answers open.
- **Needs play:** the four questions below.
- *D86 (2027-01-02):* **ask the owner before the build** what a Block stops besides damage. Static is the first meter in play. The owner leans to "damage part is
  blocked but not status build up". Build it as a setting with both positions (docs/COMBAT_RULES.md section 7).

## Hypothesis, variants, flag

- **Hypothesis:** a pulse that races through the water is easy to read, fair to avoid and worth setting up.
- **Flag:** the switch above, off by default. Off is today's game.
- **Variants:** off; on; on with half the speed; on with half the static for a floating Pokémon.
- **Faked:** the cues; paralysis and its protection are one small timer each, and ST replaces them.
- **With the switch on,** static replaces the random stun of Electric moves and the Charge coat. The two systems never run together.

**What to look for:**
1. Do you see the pulse coming, and do you know which way it runs?
2. Can you jump it from far away, and is it harder from close by?
3. When you hit yourself or get paralyzed, do you know why, and does it feel fair?
4. Do you lure the sparring partner into the water on purpose?

**Decide by:** two play sessions or 14 days after it is ready to play. Keep leads to EP2.

## Checks

- Switch off: every replay "as recorded".
- One new replay scenario with the switch on: a pulse that hits, a pulse that is jumped, a pulse that ends at its reach, a paralysis. The same input gives
  the same hash twice.
- Tests hold relations, not tuned values (D22): more distance never makes a pulse stronger; nothing beyond the reach is hit; a pulse acts once on a body; a
  body in the air is not hit; one pulse alone never fills an empty meter; a body outside the water is never hit; the sender is hit when it
  stands in the way; an Electric and a Ground body are never paralyzed; nothing extends a paralysis.
- The player, a target and the sparring partner get the same result from the same pulse.
- No code of the rule names a map, a pond, a species, a type or a move.

## Gate profile

`movement`, as WD. It holds `perf-sim-mesh-50`.

## Stop conditions

- A replay moves with the switch off.
- A wading body cannot jump under WD's rules. Then the main answer to a pulse is missing: report it before you build.
- The path query cannot serve metal later without a change for its callers.
- The task needs a change of `MODEL_VERSION` or of a map's `gameplayHash`.
- `perf-sim-mesh-50` fails with the switch on.

F- and D-numbers: take the next free ones across `main` and the branches in flight. Last seen: F376 and D82.

Set the row to its end state on the branch.
