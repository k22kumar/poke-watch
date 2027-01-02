# Hit shapes that follow the animation: the architecture review (2027-01-01)

Task HB-V, for D80. It answers the owner's request: keep hits close to what is seen, with one authoritative result for everybody, and no
dependence on sprite frames or on a player's camera. Status: a trial with five Pokémon is built and ready to play, off by default (docs/tasks/HB2.md "Record"; docs/SIZING.md "The hit body").

## The proposal

**One moving body per Pokémon.** Two to four rounded pieces in the Pokémon's own 3D space. Their sizes never change. Their places follow the
pose. Three rules:

1. **The simulation owns the pose:** the action (stand, walk, later attack) and its clock. The picture and the hit shape both read it.
2. **An attack meets the body from its own direction,** never from a camera: the direction a shot flies, a beam points, a strike or a dash goes.
3. **The drawing's tilt is a property of the art, not of combat.** The sprites are drawn from above, so what is farther from the viewer stands
   higher in the picture. One number for all the art (0.42 m up for each metre farther away) describes it. An attack applies it along its own
   direction. For a 3D model the number is 0, and bones move the pieces. No rule of combat changes.

This replaces option C's form (a shape for each of the eight sides) and keeps its aim. C needs eight times the data, jumps at each
side's edge, and has no depth for an attack that is not seen from one of the eight sides.

## Measured

Every standing and walking picture of 24 Pokémon, from eight sides. Throwaway scripts, draft fits; HB's shapes as built (c9e18cf).

| | HB fixed | C: a shape per side | One moving body |
|---|---|---|---|
| Body outside the shape, median | 14 % | 4 % | 9 % |
| Empty space inside, median | 20 % | 9 % | 12 % |
| Outside on the worst picture and side, median | 30 % | 10 % | 20 % |
| The same, the worst Pokémon | 55 % | 22 % | 33 % |
| Numbers to store for 240 Pokémon | about 2,500 | about 8 × the one moving body | about 34,500 |

- **The tilt is what the sides disagreed about.** Without it, a moving body overlaps the pictures by 0.79 (median, first picture); with it, 0.83. Azurill:
  0.69 and 0.82 (at its own best tilt). One number does as well as a number per Pokémon.
- **Not solved:** 9 of 24 miss a mark without work by hand (Azurill, Butterfree, Chandelure, Dugtrio, Eelektrik, Geodude, Mewtwo, Pikachu,
  Salamence). Azurill also fails the new mark for stray pieces: in 36 % of its pictures the piece of its tail ball has less than 40 % of the
  body behind it. Charmeleon's arms and the end of Eelektrik's snout are partly outside. C fits closer.

### Steadiness between pictures (new mark)

| Per picture change | Each picture fitted alone | Fitted together with its neighbours |
|---|---|---|
| The largest move of a piece, median (share of the body's size) | 43 % | 23 % |
| The average move, median | 22 % | 10 % |
| The largest change of the hittable area, median | 9 % | 8 % (the picture itself: 6 %) |

Accuracy is the same in both columns. So steadiness costs nothing, and the fit must always use the neighbours.

**The red circle under Chandelure** (found by the owner) was a real piece: picture 6, three-quarter, the piece of the right arm. No
part of the picture lay behind it. Cause: draft C fitted each picture alone, and its search only kept a move that raised the overlap. This piece
started away from the arm, and shrank to a dot at the floor, where half of it is under the ground and counts for nothing. Started from
the picture before it, the same search puts the piece on the arm (overlap 0.87, not 0.75). Draft C had 5 such pieces among 1,032. Draft C's pieces
also changed body parts between pictures. HB's own fit has a rule against stray pieces; draft C did not.

## Each kind of attack

| Attack | Direction it uses | Shape |
|---|---|---|
| Travelling shot, thrown rock | its flight at the contact | the moving pieces at that tick |
| Beam, volley, cone | each ray's own | the moving pieces |
| Strike, dash | the attacker's swing or dash | the moving pieces; one hit for each attack, whatever pieces it meets |
| Explosion, area, cloud | none | the steady body: a pose must not dodge an area |
| Ground hazards, touch, walls, pushing | none | the movement body, as today |
| The point that homing shots and chains fly to | – | the middle of the largest piece, so it does not flap |

## High angles, several observers, multiplayer

- **High angles:** the game keeps a picture at full height up to 51° and leans it beyond that. The rule does the same, so the fit does not
  depend on the angle. Without the rule the body outside is 13 % level, 9 % from 30° and 10 % from 45°, and empty space grows to 20 %.
- **Between the eight sides** the body turns smoothly and the picture in steps: 10 % outside, where an exact side has 9 %.
- **Several observers:** the result comes from the pose, the facing and the attack's line. All three are simulation state, so each machine gets the same
  answer. A watcher at another angle can see a piece at another height than the one that counted: up to 0.32 m (median Pokémon, its
  farthest piece), 0.69 m for the worst. The attacker's view is the one that matches.
- A server can go back in time for a late shot: a pose is a few numbers.

## Fairness and exploits

- A shot at the middle of the body hits in 99 to 100 % of the pictures. The animation decides only at wings, tails and edges.
- The smallest picture of a cycle has 93 % of the average hittable size (median; 82 % for the worst).
- Standing against walking changes the size by −21 % to +27 %, mostly because the picture itself does. Stopping can make some Pokémon
  smaller: to watch in play.
- The pose clock runs by itself. A player can change action, but cannot hold a picture or pick one.

## Cost

- One test of a shot against one Pokémon: 28 ns, 5 ns today (bare arithmetic, this machine). The gate `perf-sim-mesh-50` has to confirm it in the game.
- The table fits in the page (34,500 short numbers).
- Work by hand: a colour list for each Pokémon with a flame, and a look at each one that misses a mark.

## What has to change in the game

- The walk clock (`animT`) and `facing` join the replay hash. The walk rate and the picture's number move from the renderer to data that
  both read. Your own standing picture runs on the renderer's clock today.
- `src/sim/spatial.ts` and the older flat checks (`effects.ts`, `moves.ts`) ask one function for the shape.

## Not known yet

- Attack poses of your own Pokémon: not measured, and the simulation does not know them today.
- How it feels, and whether the crosshair flickers at a beating wing. Only play answers this.

## The next step proposed

A small gameplay experiment before the roster: five Pokémon (Corviknight, Eelektrik, Azurill, Chandelure, Charmeleon) with moving bodies
on the range, behind a switch that is off by default, beside today's hits. Marks: the fit of each picture, the steadiness, no piece without
body behind it, equal results for two observers, the speed gate. Then the owner plays, and only then the other Pokémon follow.
