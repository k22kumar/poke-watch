# Seven faults and how to repeat them

The strategy report of 2026-12-31 found seven faults in the game of that day (`main` c65b659 and before). This file holds the recipe of each.
HB2 rewrote the aiming code after the report. The five aiming recipes ran again on `main` df6a4b1 on 2027-01-01.

| # | Fault | On df6a4b1 | Task |
|---|---|---|---|
| 1 | The crosshair is red for a far enemy when a nearer Pokémon or boulder stops your charge | repaired by HB2 | FX: a test |
| 2 | On a ramp the crosshair says "blocked", but the charge climbs the ramp and hits | repaired by HB2 | FX: a test |
| 3 | Homing and draining moves say "on target" over a low wall, then curve into the wall | repaired by HB2 in every case of the recipe | FX: a test |
| 4 | Near the edge of the map the crosshair says "blocked" at empty sky | **still there** | FX |
| 5 | An enemy close beside you, but not under the crosshair, throws your shot steeply upward | **still there** | FX |
| 6 | In every jump, the picture of the Pokémon moves at twice the speed of its body at take-off and landing | still in the code; not run again | DF |
| 7 | A pause just after you were hit can hide your Pokémon for the whole pause | still in the code; not run again | DF |

Run recipes 1 to 5 from the repository root:

```
node --import tsx docs/research/prototypes/aim-fault-recipes.mjs
```

## 1. A charge with something in the way

A charge is the main attack of 12 of the 58 heroes.

- **Set up:** the move Tackle. An enemy of 0.5 m stands 2.5 m ahead, and one of 1.4 m stands 5.5 m ahead, under the crosshair. Then the same with a
  boulder at 2.5 or 3 m and an enemy at 6 m.
- **Before HB2:** "on target" for the far enemy. The charge stopped at the nearer one, or at the boulder.
- **Now:** with a nearer Pokémon it says "on target" and hurts that Pokémon. This is right by D81. With a boulder it says "blocked" and hurts nobody,
  in 6 of 6 cases.

## 2. A charge up a ramp

- **Set up:** the ramp of the training range (grade 0.25). Geodude, Makuhita and Rookidee stand on it. An enemy stands 3 to 5.5 m farther up.
- **Before HB2:** "blocked", and the charge hit.
- **Now:** "on target" and a hit in 90 of 90 views for each of the three.

## 3. A homing or draining move over a low wall

- **Set up:** Hariyama and Corviknight. A wall 1.45 m high stands 2 to 5 m ahead, and an enemy of 2.2 m stands 9 m ahead. The crosshair is at 0.75, 0.85 and
  0.95 of its height. The moves are Swift, Absorb and Water Gun.
- **Before HB2:** Swift and Absorb said "on target" and hit the wall. Water Gun hit.
- **Now:** in all 72 cases the crosshair and the attack agree.
- **Not run again:** the opposite case. Charmander, a kerb of 0.45 m at 6 m, an enemy at 12 m, and the crosshair at 0.1 of its height said "blocked", yet Swift and Absorb
  hit. FX repeats it.

## 4. Empty sky near the edge of the map

- **Set up:** Charmander with Water Gun on a flat map. The crosshair is 10° up. The hero stands 10, 5 and 2 m from the edge.
- **Result:** "blocked" (kind 1, the invisible edge of the map). In the middle of the map it is plain.
- In the report, on the shipped range with Ember, 630 of 3,298 looks at the sky did this, up to about 25 m from the edge.
- **Right:** empty space shows the plain crosshair (D66). No hit is lost. Only the sign is wrong.

## 5. An enemy close beside you

- **Set up:** the move Water Gun, and the crosshair on the ground, 12° down. An enemy stands beside the hero, not under the crosshair.

| Hero | Enemy at (side, ahead) in m | Launch angle | Without the enemy |
|---|---|---|---|
| Charmander | 1.3, 0.8 | 12.4° up | 5.0° down |
| Charmander | 0.5, 0.87 | 41.2° up | 5.0° down |
| Hariyama | 1.3, 0.8 | 30.2° up | 5.4° down |
| Hariyama | 0.5, 0.87 | 45.6° up | 5.4° down |

- In the report, the shot also jumped by 15 to 30° when the view turned a hair further, and a big Pokémon could miss an enemy next to it with a close
  attack. TW4's pass mark is at most 3° for a turn of 1°, with no step.
- **Where:** `aimDistance` and `consider` in `src/sim/aim.ts`.

## 6. The picture in a jump

- **Read in code, and seen in a trace of a flat jump.** In the last frames before landing, the feet are at 0.325, 0.167 and 0 m, and the lift of the picture is 0.268, 0.167 and
  0 m. So the picture drops 26 and 33 cm while the body drops 16 and 17 cm.
- All 58 playable bodies peak near 2.0 times the speed of the body. The middle value with the intended curve is 1.28.
- It also makes 14 of the 58 bodies 10 to 40 % see-through in a plain jump (Dugtrio most). With the intended curve none do.
- **Cause:** in the air, `edgeLift` returns the old straight line, and `smoothLift` takes the larger of the two. Near the ground the picture must move exactly as the
  body does, and it does not.
- **Where:** `smoothLift` in `src/render/airfeet.ts`, called in `src/render/renderer.ts` and `src/render/rig3d.ts`.

## 7. A pause after a hit

- **Read in code.** After a hit the Pokémon blinks. The blink reads the drawing clock, and that clock stands still in a pause. So a pause can hold a moment in which the
  Pokémon is not drawn.
- It can happen for 0.55 s after a hit, and around a faint and a respawn.
- A player who stands still in front of the range's shooter is in such a moment 7 % of the time. A player who strafes is in one 5 % of the time.
- **Where:** `blink` and the test that skips the card in `src/render/renderer.ts`, and the still frames in `src/main.ts`.
