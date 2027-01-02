# Pokémon collision

Pokémon bodies are solid to each other, and what a contact does is data. The owner's D27 (2026-12-02): "I want all
Pokémon, including player-controlled and AI-controlled Pokémon, to have physical collision by default." It is on by
default on the 3D stack (both the physics and the navigation flags on; task PC-P, after the owner played variant C and
kept it, 2026-12-03: "settle on c"). Off the 3D stack (the tile game, frozen until X1b: D8) no contact runs. The records
and the owner's answers: `docs/tasks/PC.md` (the experiment), `docs/tasks/PC-R.md` (variant C, the real-life push, D34),
`docs/tasks/PC-P.md` (the promotion, D49).

## Play it

`?mesh=range`: the 3D range plays with collision. An old link's `&collide=...` is ignored.

## How it works

Detection and response are separate.

1. **Detection** (`src/sim/contacts.ts` `firstContact`). Each Pokémon's body is an upright cylinder. Its radius and
   height come from `rules.size` (`partnerRadius` and `partnerHeight` for the player, `enemyRadius` and `enemyHeight`
   for an enemy). Its feet are where it stands, its hover included. A moving body reports the first body its move this
   tick meets. Only an approach is a contact: bodies that move apart or along each other never meet, so bodies that
   overlap can always part. Detection decides nothing. (What an attack meets is another body: docs/SIZING.md "The hit body".)
2. **The broad phase** (`src/sim/broadphase.ts`): which bodies a move can touch. It is the one place the detection asks
   it ("Cost" below).
3. **Response** (`src/rules/collision.ts`). The table picks, in this order:
   1. the exceptions (the first one that is on and matches);
   2. a move's own response (`byMove`, by the move's key), for a dash;
   3. the context's response (`responses`).
4. **Where it runs.** The player's step (`src/sim/player.ts`) and each enemy's move (`src/sim/enemies.ts`), before the
   world resolves the move. The mover always ends at the contact, never inside the other body.

### Contexts

| Context | The mover is | Examples |
|---|---|---|
| `move` | walking | ordinary movement, a crowd closing in |
| `dash` | in a move's dash, or an enemy charger's charge | Tauros' Tackle |
| `knock` | knocked faster than `knockMin` (2 m/s) | a shoved body, a hit's knockback |
| `other` | in the Reflex dash, holding Guard, carrying, winding up a charge or a throw | |

### Responses

| Context | Response |
|---|---|
| `move` | block, slide |
| `dash` | shove by momentum (`conserve`): bounce 0.2, forcePart 0.5, at most 30 m/s; no fixed hit knockback; stop, or bounce back |
| `knock` | block, stop |
| `other` | block, slide |

| Field | Meaning |
|---|---|
| `kind` | `block`: stop at the contact. `shove`: also push the other body. |
| `drive` | `conserve`: momentum conserved between the two bodies (below). The one drive. |
| `maxShove` | A shove's and a bounce's speed at most (m/s). |
| `bounce`, `forcePart` | The bounciness e (0 to 1) and k, the share of the move's knockback added to the mover's speed. |
| `hitKnock` | A dash only: the charge's hit keeps its own fixed knockback (true), or the shove alone pushes the Pokémon it hits (false). |
| `stop` | The mover's motion into the other ends. A dash or a charge stops. |
| `slide` | The mover keeps the part of its move along the other's side. The slide also stops at the first body on its way. |

**The `conserve` drive** (PC-R). The mover's momentum is p = mover mass × (its speed into the contact + `forcePart` × the
move's knockback); a move with no knockback (an enemy's charge) counts the speed alone.
- The other's shove speed = (1 + `bounce`) × p ÷ (mover mass + other mass) ÷ the other's resistance, at most `maxShove`.
- The mover's speed along the contact afterwards = its speed × (mover mass − `bounce` × other mass) ÷ (mover mass + other
  mass). When this is negative, the mover bounces back at that speed (at most `maxShove`): knockback on the mover, away
  from the other body. When it is positive, the mover stops ("Shove front one, stop").

A shove is knockback on the other body. Its own move carries it through walls and the navmesh like any knockback. A
shoved body that meets another blocks there (the `knock` context), so nothing chains through a crowd. The owner's
answer of 2026-12-03 for a dash into a packed corridor: "Shove front one, stop". A bounce moves the same way: a bouncing
body that meets another blocks there.

What it gives on the 3D range (measured, PC-R): Tauros' Tackle shoves Rattata at 30 m/s (the cap; it slides about
4.5 m), Geodude at 27.9 m/s (4.2 m) and Snorlax at 5.5 m/s (0.8 m), and Tauros all but stops (a 0.16 m/s bounce).
Squirtle's Tackle (9 kg) into Snorlax shoves it at 0.7 m/s (0.1 m) and bounces Squirtle back at 4.3 m/s (0.5 m).

### A charge's hit

The owner's answers of 2026-12-03 ("One hit per Pokémon") and 2026-12-06 (D49 item 1, "Keep as played"): on the 3D stack
a charge strikes each Pokémon once. The dash's hit zone (its radius around the dasher) checks every 0.08 s; a struck
Pokémon is skipped for the rest of that charge, and a charge that touches a Pokémon before the zone has struck it strikes
it at the touch, since a 24 m/s dash can reach a body between two checks and shove it out of reach. Dash damage is
unchanged. The tile game, frozen, keeps its strikes until X1b: there a dash that passes through a Pokémon strikes it at
every check it is inside the zone.

The charge's hit has no fixed knockback on any Pokémon it strikes (`hitKnock` false; the owner: "Weight push replaces
it"), the player's charge and an enemy charger's alike: the shove alone pushes the one it touches.

### Exceptions

| Id | On | What it does |
|---|---|---|
| `teammates` | off | Teammates pass through each other. The owner, 2026-12-03: "Solid, pass-through as a switch". |
| `overlap` | on | Teammates that already overlap (a spawn, a landing) keep a soft spacing instead of blocking. Opponents that overlap are never pushed deeper. |
| `queue` | on | A Pokémon held up by its own side for 0.75 s in a row stops blocking on them and keeps a soft spacing while it is still pressed against them, so a queue in a narrow place never deadlocks. Its clock resets on a tick it meets none of its own side. |
| `flyers` | off | A hovering Pokémon and a walking one pass each other. Off: they meet where their heights overlap. |

"Soft spacing" is the enemies' existing spacing force (`rules.enemy.separationForce`).

### Mass and resistance

Both are balance values (`docs/BALANCE_RULES.md`): `mass` (kg, the canonical weight; `defaultMass`, 30 kg, when a
Pokémon has none) and `resistance` (1). A balance rule can change either for any Pokémon, the player's or an enemy.

### Other changes on the 3D stack

- The crowd's soft push of the player is off: solid bodies replace it.
- A touch (contact damage, a charge's hit) counts up to `touchPad` (0.12 m) past contact, since solid bodies stop at it.
- A charge strikes each Pokémon once (above).

## Tuning

Every number is in `rules.collision` (`src/rules/collision.ts`, `COLLISION_DEFAULT`): the `responses` table, `byMove`,
the exceptions, `defaultMass`, `knockMin`, `touchPad` and `skin`. Per-Pokémon mass and resistance are in the balance
rule file. To give one move its own response, add it to `byMove` by the move's key, for example
`byMove: { tackle: { ...COLLISION_RESPONSES.dash, hitKnock: true } }`.

## Cost

The owner's D49 (2026-12-07): "Preserve solid-body collision and establish a scalable collision architecture now",
"meets the existing budget under realistic gameplay conditions", "Retain the 500-Pokémon stress test as a scalability
benchmark", and "Do not sacrifice collision accuracy, gameplay consistency, physical presence, or competitive fairness
for performance".

### The budget and the benchmark

- **The budget** (p95 ≤ 2 ms, p99 ≤ 3 ms, min of 3) holds on the 3D stack, collision and hazards on, at a crowd of 50
  Pokémon: the gate `perf-sim-3d-50`, `npx tsx scripts/perf-sim.ts 50 --repeat 3 --gate --physics rapier --nav navmesh`.
  Why 50 (docs/tasks/PC-P.md Scope item 8): today's largest fight is the Hold's raid party of 5 with the player, a 3v3
  with raid parties stays under 20; 50 leaves more than twice that and stays below the crowds deferred to co-op waves.
  The number is `REALISTIC_CROWD` in `scripts/lib/gateprofiles.ts`. Measured after PC-P: p95 0.317 ms, p99 0.415 ms.
- **The benchmark**: the 500-Pokémon crowd on the 3D stack, collision on (`perf-sim-3d`, the same command with 500).
  perf-sim prints its line as `benchmark ...`, and the gate runner reports it ("reported") and never judges it; only a run
  that does not finish fails it. After PC-P: p95 1.882 ms, p99 2.100 ms (before: 7.917 / 9.060 ms).
- On the tile stack perf-sim's `--gate` judges the bar at any crowd, as before.
- `scripts/contactcost.ts` breaks collision's cost down by crowd size: the tick, the contacts' own time, navigation, the
  3D moves, the detection's work per body and the crowd's packing. perf-sim and contactcost keep their bot alive in a
  lethal liquid (F200: `scripts/lib/crowd.ts` `keepBotAlive`), so a shove into the water never ends a run.

### The broad phase

`src/sim/broadphase.ts` answers "which bodies can this move touch", and nothing else asks it. Today it walks the enemy
pool's uniform grid (3 m cells, rebuilt each tick) cell by cell without copying, so the detection can stop as soon as it
has its answer. The detection widens the circle by how far a body may have moved since the rebuild (0.4 m for an enemy's
move, 0.8 m for the player's, which reads last tick's grid). A finer grid, a hierarchy or batching later changes only this
module: the detection (`firstContact`, `meetsTeammate`) and its callers stay as they are.

### The teammate shortcut

A Pokémon whose own side the exceptions let through in every case (the queue exception: held up by its side for 0.75 s
in a row) can only be stopped by the player. The detection then asks the player alone, and whether the move meets any
teammate before the player stops at the first one found (the queue exception's clock needs only that). Which teammates
the exceptions let through is read from the table: an exception that matches a teammate contact without its own facts
(overlapping, flying against walking) matches it with them too. The answer is the one every body against every body gives
(the reference pin, `tests/contactref.test.ts`).

### Where the cost goes (task PC-P Scope item 1, 2026-12-07)

Measured on the branch's first commit (`d44ea5e`: main `4c41318` with the counters and the tool), before PC's flag went.
Command: `npx tsx scripts/contactcost.ts 50,100,200,300,500 --repeat 3 --collide both`: perf-sim's crowd on the 3D stack
(Rapier and the navmesh), hazards on, the three runs (totodile 1, cyndaquil 2, bulbasaur 3) to 240 s, the bot kept alive
(F200), ticks sampled while the crowd is within ±10 % of its size; p95 and p99 are the min of 3, as perf-sim's gate
reads them; the rest is the mean of the first pass. "C" is PC's flag on with preset C; "off" is the flag off. Collision's
added time is C less off at the same size.

| Bodies | off p95 / p99 (ms) | C p95 / p99 (ms) | added p95 (µs per body) | added mean (µs per body) | contacts, ms per tick (µs per body) |
|---|---|---|---|---|---|
| 50 | 0.366 / 0.526 | 0.321 / 0.416 | −0.045 ms (−0.91) | 0.031 ms (0.62) | 0.043 (0.86) |
| 100 | 0.510 / 0.679 | 0.480 / 0.599 | −0.030 ms (−0.30) | 0.067 ms (0.67) | 0.109 (1.09) |
| 200 | 0.780 / 0.953 | 1.116 / 1.355 | 0.336 ms (1.68) | 0.257 ms (1.28) | 0.370 (1.85) |
| 300 | 1.057 / 1.233 | 2.321 / 2.944 | 1.264 ms (4.21) | 0.675 ms (2.25) | 0.798 (2.66) |
| 500 | 1.547 / 1.868 | 7.917 / 9.060 | 6.370 ms (12.74) | 2.554 ms (5.11) | 2.704 (5.41) |

The detection's work, per body per tick with C (`ctx.contactStats`), and the crowd's packing (every 60th sampled tick):

| Bodies | queries | candidates (per query) | sweeps (per query) | exception checks | of them let through | within 4 m of the player, off → C | overlapping pairs, off → C |
|---|---|---|---|---|---|---|---|
| 50 | 1.13 | 17.4 (15.4) | 3.40 (3.00) | 1.31 | 1.13 | 3.9 → 17.7 | 23 → 67 |
| 100 | 1.17 | 42.0 (36.0) | 11.33 (9.72) | 5.93 | 5.73 | 9.6 → 35.9 | 130 → 435 |
| 200 | 1.19 | 74.0 (62.2) | 30.73 (25.84) | 17.27 | 17.00 | 16.5 → 110.5 | 650 → 2,723 |
| 300 | 1.22 | 109.8 (90.0) | 48.95 (40.13) | 27.62 | 27.32 | 29.1 → 157.9 | 2,142 → 6,365 |
| 500 | 1.40 | 221.6 (158.6) | 125.40 (89.78) | 73.10 | 72.61 | 70.2 → 246.2 | 8,044 → 18,752 |

By part, at 500 bodies (a CPU profile of the same scene, 200 s per run, sampled every 0.25 ms):
- **The detection: 66 % of the run's time.** `firstContact` (inclusive) 64 %: its own loop, the reach reject and the
  swept test, 33 %; the exception filter on each contact it meets (`excepted`, `exceptionFor`) 18 %; the grid query's copy
  of whole cells 6 %.
- **The slide's second query:** queries per body per tick grow from 1.13 to 1.40: more moves slide along the body they
  meet. Its cost is inside the detection's.
- **The exceptions:** 72.6 of the 73.1 contacts a body meets per tick at 500 are teammates the exceptions let through
  (the queue exception; the overlap one at spawns). The filter is called on every one.
- **The response:** shoves and bounces 0.4 % (this crowd has no chargers; the bot's own dashes are rare).
- **The enemies' soft spacing:** 3.4 % for the whole enemy update, which holds it; it reads at most 24 neighbours.
- **Navigation:** its time falls with collision (500: 0.138 → 0.056 ms per tick): a body held at the player asks for
  fewer new directions. Not a cost.
- **The 3D moves** (the navmesh walk, the Rapier sweeps of knocked bodies): 0.368 → 0.283 ms per tick at 500. Not a cost.

Why the work per body grows: the player is solid and the crowd is not solid to itself once it is held up. A Pokémon held
up by its own side for 0.75 s goes soft on them (the queue exception), so the crowd that cannot reach the player piles
into itself around the player: 246 of 500 bodies within 4 m of the player, 125 neighbours within 3 m of a body, 18,752
overlapping pairs (without collision the crowd pushes the player away and spreads: 70, 87 and 8,044). The detection
handles a held-up mover's move like any other: it walks the whole 3 m grid cells around it (159 bodies at 500), sweeps
every body within reach (90) and asks the exceptions about each teammate it approaches (73), though the exceptions let
every one of them through and only the player can stop the move. The pile's density grows with the crowd, so the work
per body grows with it: from 200 to 500 bodies the candidates per query grow 2.5 times, the sweeps 3.5 times and the
exception checks 4.2 times, and the added p95 per body 7.6 times (the brief's measurement on 5e3676a: 6.7 times; this
one runs on JL's main, with the bot kept alive).

Classified (docs/tasks/PC-P.md Scope item 7):
1. **Fundamental, fixed now:** a mover whose own side the exceptions all let through is checked against every teammate in
   reach. The work per body grows with the pile's density. The fix asks the player alone, and stops at the first teammate
   the move meets (the queue exception's clock needs only that one).
2. **Fundamental, fixed now:** the broad phase was a grid query inside the detection that copied whole cells into a
   shared buffer, so no caller could stop early and a finer structure would have changed the detection. It is now one
   module, walked without copying (`src/sim/broadphase.ts`).
3. **Not a cost of the detection:** the pile itself, a crowd that cannot reach the player overlapping itself, is how
   variant C and the queue exception behave on main. It stays as it is (Out of scope: C's behaviours). F270.

### After the fixes

Command: `npx tsx scripts/contactcost.ts 50,100,200,300,500 --repeat 3 --against <the base's results>` on the fix's
commit (`b3cc926`): the same scene, collision on by default; the "off" rows are the base's above. The crowd's packing is
the same as the base's with C at every size (the same behaviour).

| Bodies | p95 / p99 (ms) | added p95 (µs per body) | added mean (µs per body) | contacts, ms per tick (µs per body) | candidates per query | sweeps per query |
|---|---|---|---|---|---|---|
| 50 | 0.319 / 0.420 | −0.047 ms (−0.94) | 0.037 ms (0.74) | 0.041 (0.82) | 9.4 | 1.43 |
| 100 | 0.457 / 0.590 | −0.053 ms (−0.53) | 0.016 ms (0.16) | 0.062 (0.62) | 13.6 | 1.32 |
| 200 | 0.816 / 0.909 | 0.036 ms (0.18) | 0.012 ms (0.06) | 0.131 (0.66) | 18.0 | 1.69 |
| 300 | 1.161 / 1.294 | 0.104 ms (0.35) | 0.044 ms (0.15) | 0.206 (0.69) | 21.8 | 1.85 |
| 500 | 1.890 / 2.119 | 0.343 ms (0.69) | 0.207 ms (0.41) | 0.399 (0.80) | 26.8 | 1.98 |

The brief's target, the added p95 per body at 500 at most 1.5 times its value at 200: **not met by that measure**
(0.69 against 0.18 µs, 3.8 times; before the fixes 12.74 against 1.68, 7.6 times). What the ratio shows, and why what is
left is not fundamental:
- At 200 collision's added tick is near zero: its contacts cost 0.131 ms per tick, and with the crowd held at the
  player, navigation and the 3D moves cost 0.098 ms less than without collision. A ratio of a difference that small is
  not a measure of growth. The contacts' own time per body grows 1.2 times from 200 to 500 (0.66 to 0.80 µs), within the
  target; before the fixes 2.9 times (1.85 to 5.41 µs).
- The work per body, from 200 to 500 (`scripts/contactcost.ts 200,500`, one pass): sweeps, the narrow phase, grow
  from 2.70 to 3.62 (1.3 times). The candidates the broad phase walks grow from 28.7 to 49.1 (1.7 times): the moves that
  do not take the shortcut (57 to 59 % of them: a body not yet held up for 0.75 s, a knocked body, a charge) walk whole 3 m
  cells, and the teammate scan walks cells until it finds one (8.8 to 15.8). Each candidate the move cannot reach is
  rejected by one distance test.
- That growth is the broad phase's coarseness, a constant factor inside the seam: a finer grid or a walk from the mover's
  own cell outward cuts it, and changes only `src/sim/broadphase.ts`. By the brief's rule it is specialised work, deferred
  to co-op waves (T1): F271.
- The benchmark at 500 meets the old bar (p95 1.882, p99 2.100 ms); the realistic gate at 50 has 6 times the headroom.

## Tests

`tests/collision.test.ts` holds behaviour pins of C (the owner played it and kept it): walking blocks and slides; a
charge shoves the front Pokémon and stops; a packed line does not chain; heavier targets are shoved slower (Rattata, then
Geodude, then Snorlax, still above zero); a light charger bounces back off a heavy one; an enemy charger bounces off a
heavy player; one hit per Pokémon per charge; C's charge has no fixed push on a Pokémon it strikes, unless the move's own
entry keeps it; a crowd reaches the player and never enters it; the queue exception; determinism; no body ends inside
another body or inside geometry. They pin behaviour, never a feel value: the numbers live in `rules.collision`.

`tests/contactref.test.ts` is the reference pin, an invariant: on seeded crowd scenes the game's detection finds the same
contacts, tick by tick, as every body against every body with no shortcut.

The replays `range-charmander-3d` and `gorge-hold-3d` run collision, and each must meet at least one contact (the
`contacts` counter, `tests/fixtures/scenarios.ts`).
