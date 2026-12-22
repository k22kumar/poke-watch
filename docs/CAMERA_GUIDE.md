# Camera guide: what each setting does

This guide is for tuning the experiment camera by hand. It needs no knowledge of camera systems. Each setting says what
you will see when you raise it or lower it. The same short explanation shows under each row in the game's panel.

## How to tune

1. Start the game with `npm run dev`.
2. Open one of these pages:
   - The training range: `http://localhost:5173/?camx=1&campreset=4`
   - The shape test ground: `http://localhost:5173/?mesh=shapeground&shapes=1&camx=1&campreset=4`
3. Press the backquote key (`` ` ``, top left of the keyboard). Scroll to "Testing values".
4. Find the groups whose names start with "Camera".
5. Move one slider at a time. Play for a few seconds after each change.
6. Write down the values you like. The panel does not save them: a page reload puts every value back.
7. Tell Claude the values, or describe what you want in your own words ("the camera snaps at walls", "my Pokémon is too
   big on screen").

To compare with the normal game camera, set "Experiment camera on (1) / off (0)" to 0 and back to 1.

## The presets

"Preset" sets every row at once. After a preset, you can still change any row.

| Number | Name | What it is |
|---|---|---|
| 0 | Starting values | The first experiment camera: some smoothing, a little lag when you run. |
| 1 | GW2 tight | A rigid camera, stuck to your Pokémon, high over its eyes, looking down on it. |
| 2 | GW2 soft | The first, softer GW2 try. |
| 3 | GW2 tight + swap | GW2 tight, and the camera moves to your left shoulder at a wall on your right. |
| 4 | Sticky at eye height | GW2 tight's stickiness with the camera level with your Pokémon's eyes. |

The address part `campreset=4` picks a preset when the page opens.

## Camera

| Setting | What it changes |
|---|---|
| Experiment camera on / off | 1 uses every setting below. 0 is the normal game camera, and nothing below does anything. |
| Distance | How far behind your Pokémon the camera sits. Higher: farther back, your Pokémon smaller, more world in view. Lower: closer and bigger. The normal camera uses 0.6. |
| Height | How high the camera sits compared with your Pokémon's eyes. 0: level with its eyes. Higher: you look down on it and see more ground ahead. Below 0: lower, looking up a little. |
| Field of view | How wide the camera sees. Higher: a wider view where everything looks smaller and farther away. Lower: zoomed in. 0 keeps the game's 64°. |
| Size exponent | How the distance changes between small and big Pokémon. 1: every Pokémon looks the same size on screen. Lower: big Pokémon look a bit bigger and small ones a bit smaller. |
| Height grows with size | On: the Height setting is for a medium Pokémon and grows for bigger ones, so every Pokémon is seen from the same angle. Off: the same height above every Pokémon's eyes. |
| Size reference | The Pokémon size that Distance and Height are set for. 1.21 m is a medium Pokémon. You rarely need to change it. |
| Draw at the frame's moment | On: your Pokémon and the camera are drawn exactly where they are now. Off: drawn a split second behind, which can feel a little floaty. |
| Raw mouse | On: the camera turns by exactly how far you move the mouse, without your computer's mouse speed-up. Click into the game again after you change it. |

## Framing: where your Pokémon stands in the picture

| Setting | What it changes |
|---|---|
| Gap to the crosshair | How far left of the crosshair your Pokémon stands. Higher: further left, more open space around the crosshair. Lower: nearer the middle. The normal camera uses 7. |
| Most side offset | The most the camera may slide sideways to keep that gap. Lower: the camera first moves farther back to keep the gap, so every Pokémon looks smaller; only when it can go no farther does your Pokémon move toward the middle. The normal camera uses 0.75. |
| Room for wide Pokémon | A wide Pokémon is seen from at least this many times its width away, so it fits on screen. Higher: more room for wide Pokémon. The normal camera uses 0.9. |
| Far limit per metre of height | The farthest the camera may go is this many times your Pokémon's height. Distance is a share of this limit. Higher: everything can sit farther back, also farther than the normal game allows. The limit never goes past 9 m (the levels are built for 9 m). The normal camera uses 3.5. |
| Far limit, smallest | The far limit is never shorter than this, so tiny Pokémon still get room. The normal camera uses 1.8 m. |

## Looking about

| Setting | What it changes |
|---|---|
| Starting look angle | How far down the camera looks when a match starts (and after a respawn). The mouse moves it from there. Changing it tilts your current view by the same amount. Higher: more ground near you. Lower: more horizon. The normal camera uses 11. |
| Look up limit | How far above the horizon you can look. 89 is almost straight up. |
| Look down limit | How far below the horizon you can look. 89 is almost straight down. |

## Smoothing

Smoothing makes the camera follow softly, like on a spring. More smoothing looks smoother but trails behind your
Pokémon. No smoothing makes the camera feel stuck to your Pokémon. For a sticky camera, turn the springs off or set them to
0.

| Setting | What it changes |
|---|---|
| Horizontal smoothing on / time | A soft spring for moves forward, back and sideways. Off or 0: glued. |
| Vertical smoothing on / time | A soft spring for steps and slopes. On with 0: glued, with no smoothing at all. Off: the normal game's gentle smoothing on stairs. |
| Jumps, falls, landings on | Springs for jumps and falls. Off: the normal game, which is glued in the air. |
| In the air | How softly the camera follows a jump or a fall. Higher: your Pokémon drifts on the screen in the air. 0: glued. |
| Landing catch | How softly the camera settles after a landing. Higher: a cushioned landing. 0: an instant stop. |
| Follow-through on / most / settle | The camera lags a little behind when you run, then catches up when you stop. "Most" is the largest lag; "settle" is how long the catch-up takes. |
| Turn smoothing on / time | A soft spring on the mouse turn. 0: the view turns exactly with your mouse. Higher: smoother but behind your hand. |

## Walls and close-ups

| Setting | What it changes |
|---|---|
| Obstacle moves on | On: use your own numbers below for how the camera moves at walls. Off: the normal game's numbers. |
| Coming in | How fast the camera slides in when a wall comes between it and your Pokémon. Higher: snappier. Lower: gentler, but a wall can block the view for a moment. |
| Pull in at once | On: the camera jumps in front of a wall at once. It is never blocked, but it can snap. Off: it slides in at the "Coming in" speed. |
| Hold | After a wall is gone, how long the camera waits before it moves back out. Higher: steadier near walls. |
| Going out | How long the camera takes to move back out to its normal distance. |
| Look ahead / time / turn | On: the camera starts to move in early when you turn or run toward a wall, so it slides instead of snapping. Off: it reacts only to where you are now. |
| Space from walls | How close the camera may get to a wall or the ground before it moves. Lower: it hugs walls closer. Higher: it keeps more space. For a small Pokémon it never goes above half the height of its eyes, so raising it changes nothing there. The normal camera uses 0.3. |
| See-through starts | When the camera gets this close to your Pokémon, your Pokémon starts to go see-through, so it does not fill the screen. The normal camera uses 0.95. |
| Mostly see-through | By about this distance your Pokémon is mostly see-through. Keep it below "See-through starts". The normal camera uses 0.45. |

## A wall on your right

| Setting | What it changes |
|---|---|
| Swap shoulder (1) / move in (0) | With a wall close on your right: 1 moves the camera to your left shoulder; 0 slides it in closer behind you. |
| Room to swap / to swap back | When the swap happens and when it goes back. Keep "swap back" above "to swap", or the camera flickers between sides. |
| Swap hold / time | How long the room must stay before a swap, and how long the move across takes. |

## Keeping your Pokémon in view

| Setting | What it changes |
|---|---|
| Keep in view on | On: when a wall or rock hides your Pokémon, the camera moves until you can see it. Off: the camera stays, and the outline shows instead. |
| Hidden share to move | How much of your Pokémon must be hidden before the camera moves. Lower: it reacts to small blocks too. |
| Hold / Come-back margin | How long it must stay hidden first, and how much clearer it must be before the camera goes back. Higher: steadier. |
| Highest rise | How far up the camera may rise to see your Pokémon over something. |
| Leaves and grass fade (1) / never (0) | 1: grass and bushes near the camera go see-through, as normal. 0: they stay solid, so enemies that hide in them stay hidden, but you can see leaves when you stand in grass. |

## The outline behind walls

| Setting | What it changes |
|---|---|
| Shows from | Your Pokémon's coloured outline appears once this much of it is hidden behind something. Higher: it shows less often. |
| Goes margin | How much less must be hidden before the outline goes. Higher: no flicker at edges. |
| Fade speed | How fast the outline fades in and out. |

The "See-through props" and "Own silhouette" groups above the camera groups set how see-through bushes and rocks get, and
the outline's colour and strength.

## What does not change here

- Mouse speed: Settings → Controls → "Look speed".
- The crosshair's place on the screen: it stays in the middle, because every shot aims through it.
- The farthest the camera can ever go (9 m): the maps are built for it.
