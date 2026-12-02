# Style notes from the range concept art (task G1c, 2026-12-02)

Read off the owner's ten pictures in docs/reference/range-concept, before any builder work and before any capture.
These notes are the criteria for the concept sheet: a frame is tuned against a line here, never against taste. Each
line says what the art does and what today's rules let the range do with it.

How the numbers were read: each picture was decoded and its colours were grouped (k-means in CIE Lab, over the whole
picture and over named regions), and single patches were read as the median of a small rectangle. Lengths are read
against a body the art implies (a nest about 1 m across, a den mouth about 1.5 m high).

## 1. Colour

All values are sRGB as drawn in the art, so each already holds the art's light. "Lit" is a face the sun reaches;
"shadow" is a face it does not reach, or ground under a cast shadow.

| Material | Lit | Middle | Shadow | Where read |
|---|---|---|---|---|
| Stone on the rock sheet (neutral ground) | top `#f9caa8`, bevel `#fdd2a6` | sunlit side `#b293a3`, side `#917d90` | `#78719b`, deepest `#62668b` | picture 01 |
| Stone in the scenes | top `#e0bcad`, strongest `#f9bea6` | `#b0919d`, `#ad93a6`, `#c3a89f` | `#66647e`, `#5f5a77`, far cliffs `#646f84` | pictures 03, 04, 06, 10 |
| Ruin stone (greyer than the natural stone) | `#e1c2ab` | `#9a919f` | `#5f759b` | picture 06 |
| Grass | `#b5cf31`, `#c6d828` | `#9ebf2e`, `#699226` | `#48792c`, darkest `#2a5a2e` | pictures 03, 05, 10 |
| Dirt (paths, worn patches) | `#efc080`, `#fbcc83` | `#da8f5e` | `#a67258` | pictures 03, 05, 08 |
| Bark | `#d9975c` | `#835c4a` | `#443b2b` | picture 07 |
| Cut wood (endgrain, claw marks on wood) | `#f9d75f` to `#e0bcad` | | | pictures 07, 09 |
| Leaves (canopies, bushes, bamboo leaves) | `#c3d72b`, `#becf0a` | `#93a71f`, `#86a52a` | `#4a6f22`, `#40610a`, darkest `#2d5528` | pictures 02, 06 |
| Moss on roots and rock tops | `#8fac2f` | | | picture 07 |
| Water, shallow | `#13b0b7`, bed stones seen through it `#03bdc7` | | | picture 04 |
| Water, middle | `#2ba4be`, `#30b7e0` | | | picture 04 |
| Water, deep | `#128bac`, `#0780a9` | | | pictures 03, 04 |
| Foam, ripples, the waterfall's splash | `#e6eefc`, `#b4dcfc` | | | picture 04 |
| The waterfall's sheet | streaks `#98dcfb` | body `#61b8ed` | | picture 04 |
| Sky | low `#50aaf4`, haze at the horizon `#a4cffa` | `#3993f7` | zenith `#267aee` | picture 08 |
| Clouds | `#e6eefc` | underside `#a4cffa` | | pictures 04, 08 |
| Far mountain | snow `#d5e7fb` | rock `#8d95c3` | | pictures 03, 08 |
| Far forest (hazed) | `#769d56` | `#618c92`, `#4e9473` | `#3e7273` | pictures 03, 04 |
| Daisy | petals white, centre `#f9c10e` | | | picture 08 |
| Straw (nests) | `#f9d75f` | | | picture 05 |
| Wear marks | claw marks and cracks `#301412` (a dark red-brown line) | | | pictures 03, 06 |

What the colours say:

1. **Warm light, cool shadow.** Every lit top moves toward peach or yellow; every shadow moves toward blue-violet.
   Stone goes from `#f9caa8` to `#78719b`: the hue turns by about half the wheel while the lightness drops from L\* 84
   to L\* 51. A shadow is never grey and never black.
2. **Shadows are deep.** Lit grass is L\* 79 and shadowed grass L\* 46; lit dirt L\* 81 and shadowed dirt L\* 53. That is
   a lit-to-shadow light ratio of about 3.5, a key share near 0.72. The owner's key share is 0.65 (a ratio of 2.9).
   The sheet keeps 0.65 and shows 0.72 as a named variable.
3. **Few colours, each vivid.** One stone, one grass, one dirt, one bark, one leaf green, one water. Variation inside
   a material is light, not hue: a face differs from its neighbour by which way it faces.
4. **The stone is mauve, not grey.** Its middle tone `#b0919d` has more red than green. Ruin stone is the same stone
   with less colour.
5. **Grass is yellow-green and the leaves are the same family**, a little deeper. Far trees lose yellow and gain blue.
6. **Water is turquoise and clear.** The bed shows through as large flat stones. Depth reads as a darker, bluer
   turquoise, never as an opaque blue.

## 2. Light

- The sun is high (short shadows) and to one side. The owner's 11:00 (the sun 75° up) matches.
- Shadows on the ground are crisp and coloured. Tree canopies throw dappled patches over paths and rocks; in seven of
  the nine scenes a canopy shadow crosses the foreground.
- No outline is drawn. Edges read by the tone step between two faces. Where two lit faces meet, the edge is a thin
  light line (a bevel that catches the sun).
- Haze: the far forest and the mountains fade toward the sky's blue, not toward white.

## 3. Rocks (picture 01, and the scene rocks)

- **Faces:** 6 to 10 faces show from one side, so a rock has about 12 to 18 in all. The largest face is 40 to 60 % of
  the rock's width. The smallest is a bevel, 10 to 15 % of its width.
- **The top** is one broad plane, tilted 5° to 15°, never level and never a point.
- **Bevels:** one or two broad bevels join the top to the sides. A bevel is 0.15 to 0.30 m wide on a 1.6 m rock. The
  vertical corners are cut too, each by a face of its own width.
- **Shoulders:** four of the ten rocks have a stepped shoulder: a lower second mass against one side, a third to two
  thirds of the height.
- **Sides** lean inward 5° to 20°. No side is vertical and no two sides are parallel.
- **No symmetry.** No rock has a mirror plane. No two rocks share a silhouette.
- **Surface:** flat colour per face. No noise, no cracks on the sheet.
- **In the scenes** some boulders sit in the grass with a few blades against their foot, and rocks beside water or
  under trees carry a green tint on their top. Most rock tops are bare stone.

What today's rules allow: a rock's drawn surface stays within 0.10 m of its collision box, so the relief is at most
0.20 m. Bevels up to about 0.28 m wide fit. A shoulder fits as a step of at most 0.20 m. The tall rock, the layered
rock and every lean over 0.20 m do not fit: those wait for collision that follows the drawn shape (ROADMAP F157).

## 4. Ledges, terraces and cliffs

- A ledge is a row of stone blocks, each 1 to 3 m wide, side by side, each with its own slight lean and its own depth.
  The joints between blocks are vertical or nearly so, and uneven.
- A ledge's top is grass. The grass hangs over the stone's edge as a lip: an uneven band 5 to 15 % of the ledge's
  height, with pointed lobes.
- High cliffs show two or three bands of blocks stacked, each band set back a little.
- Steps are worn stone slabs with rounded, uneven fronts (picture 10).

What today's rules allow: a kit piece's drawn surface stays within 0.05 m of its collider. Blocks can differ in depth
by at most 0.10 m and the grass lip can stand at most 0.05 m proud of the face.

## 5. Wood

- **Trunks** are short and thick with a strong root flare: the foot is 1.3 to 2 times the trunk's width. Bark is long
  vertical facets, 6 to 9 round a trunk.
- **Cut wood** (logs, stumps) shows a pale end with one or two ring strokes.
- **Canopies** are layered clusters of large, leaf-shaped facets: 4 to 7 clusters per tree, the upper ones lighter.
  A canopy is wider than it is tall (about 2 : 1) and starts close above the trunk's top.
- **Roots, dens and root bridges** are the art's centrepiece. Today's layout has none (they need collision and a
  layout change: G0b and G1d).

## 6. Plants

- **Broad-leaf clumps:** a rosette of 5 to 9 pointed leaves, each leaf one fold of two facets. They stand at the foot
  of rocks, along water and beside paths.
- **Grass tufts:** 3 to 7 pointed blades, against rock feet and along path edges. Open grass is clean: no tuft on most
  of it.
- **Daisies:** white, 5 or 6 petals, a yellow centre, in groups of 2 to 5.
- **Low ferns** and **berry bushes** fill the shade under trees and along ledges.
- **Tall plants:** purple foxglove spikes, bamboo stands (5 to 12 segmented stalks with leaf fans), berry trees (a round
  faceted crown with red dots), tall reed clumps.
- **Density:** plants gather where two things meet (rock and grass, water and bank, path and meadow). The middle of a
  clearing is open.

What today's rules allow: in reachable space nothing drawn without collision is taller than 0.23 m, so the range takes
the clumps, the tufts, the daisies and the low ferns as low forms. Foxgloves, bamboo, bushes and reeds are taller: they
stand only in the backdrop, more than 9.30 m beyond the play edge.

## 7. Worn ground

- Dirt shows where feet go: paths between places, and bare patches in the clearing.
- A patch has a soft, uneven outline and a few small stones in or beside it. A path is 1.5 to 2.5 m wide.
- Dirt is lighter and warmer than the grass round it.

## 8. Wear marks

- **Sparse.** Over six scenes: claw marks on about one rock in twelve and on one trunk or log in three; a crack on
  about one rock in twenty. The owner (2026-12-02): "not all rocks need cracks or claw marks few in areas where makes
  sense fights have happened enough."
- A claw mark is three parallel slashes, 0.3 to 0.6 m long, slightly curved, on a side face.
- A crack is one branching line of three to five segments, from an edge inward.
- On wood the slash is pale (cut wood). On stone it is dark.

## 9. Things made by Pokémon, and ruins

- Twig nests (a ring of sticks with straw), stone rings (8 to 12 small stones round a bare patch), stick dams, wooden
  frames, lean-tos, hanging charms.
- Ruins (pillars, arches, stairs) are the owner's "stylistic references only": a small handful, far away.

What today's rules allow: nests and stone rings fit under 0.23 m. Dams, frames and lean-tos are taller and would need
collision: not in this task. Ruins stand in the backdrop only.

## 10. Water

- A white foam line, 0.05 to 0.10 m wide, follows the shore and rings every rock in the water.
- One or two thin ripple arcs lie outside a foam ring.
- The bed is visible as large flat stones, lighter than the water over them.
- The waterfall is a pale blue sheet with lighter vertical streaks. Its foot is chunky white splash, drawn as solid
  shapes, not as mist.

## 11. The backdrop

- Cliffs of the same mauve stone enclose the basin, 6 to 15 m high, grass on top.
- Trees stand on the cliff tops; bamboo stands in groups; berry trees dot the slopes.
- One great tree, several times the height of the others, stands over the basin.
- A waterfall drops from the cliffs.
- One or two mountains stand far behind, violet-blue, one with snow.
- Clouds are few, white, flat-bottomed and chunky.

## 12. What to call wrong in a frame

Fix a frame before the report when it shows any of these:

1. a grey or black shadow;
2. a stone that reads grey, tan or brown (today's `meadow` stone and cliff) under the new colours;
3. a rock that reads as a box: a level top, a vertical side, two parallel sides, or one that mirrors;
4. two rocks with the same silhouette;
5. noise: many small faces, or wear marks on most rocks;
6. a long ledge drawn as one unbroken plane;
7. a grass top that meets stone in a straight line;
8. plants spread evenly over open ground;
9. a plant, a mark or a lip that hides a body or reads as cover;
10. opaque or dark-blue water, or a shore with no foam line;
11. a backdrop that ends in a straight row, or fades to white;
12. a Pokémon sprite that is hard to pick out against the ground or the stone behind it.
