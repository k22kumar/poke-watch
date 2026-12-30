# Camera guide: what each setting does

This guide is for tuning the experiment camera by hand. It needs no knowledge of camera systems. Each setting says what
you will see when you raise it or lower it. The same short explanation shows under each row in the game's panel.

## How to tune

1. Start the game with `npm run dev`.
2. Open one of these pages:
   - [Training range with the Pokémon picker](http://localhost:5173/?camx=1&campreset=5)
   - [Shape test ground](http://localhost:5173/?mesh=shapeground&shapes=1&camx=1&campreset=5)
3. Press backquote (`` ` ``) to free the mouse and open **Camera**. You can also open **Tuning panel** from Pause.
4. Click a preset to try it. Use the **On** switch next to its name to go back to the normal game camera.
5. Search for a setting, drag its slider or type a value and press Enter. Turn off **Tips** for a shorter list.
   For preset 6 try **Room when centred** first. Search also understands “centered” and “FOV”.
6. Press backquote again or click **×** to play. If the browser leaves the cursor free, click the game to aim.

The panel remembers each preset's edits separately. A reload keeps the preset in use and its edits (they are in
the address); the other presets' edits are lost. A coloured dot marks an edited preset.
**Edited** filters the list to just your changes. Use **↶** to restore one setting or **Reset edits** to
restore the current preset. To test another Pokémon with the same seed, open **Run → Play as**.
The **Picture** tab contains the see-through, silhouette and resolution controls.

## See the camera's numbers while you play

1. Press backquote and open **Camera**.
2. Click **Values**. A small box shows on the left of the screen.
3. Press backquote again to play. The box stays and updates ten times a second.

Click **Values** again to hide it. A reload keeps your choice. You can also add `&values=1` to the page's address.

| Row | What it tells you |
|---|---|
| Looking | Your vertical angle now, below (down) or above (up) the horizon. |
| From start angle | How far you have moved the view from the preset's starting angle. |
| Facing | The compass direction you look in. |
| Camera angle from eyes | How steeply the camera stands above or below your Pokémon's eyes. |
| Camera height from eyes, from feet | How far the camera is above or below them, in metres. |
| Distance from eyes | The straight line from your Pokémon's eyes to the camera. It changes as you look up or down. |
| Follow distance | The follow distance in use. It does not change when you look up or down. "(wants 4.50)" beside it means a wall or the ground holds it closer than it wants. |
| Distance set by | The setting that decides the distance now, when centred: Distance, Room when centred, Room for wide Pokémon or the far limit. The camera uses the one that puts it farthest back, up to the far limit. |
| Field of view | The vertical field of view. |
| Pokémon on screen | How much of the screen's height your Pokémon takes up, including any part off the screen. |
| Its top from crosshair | The gap between the crosshair and the top of your Pokémon. |
| Its middle from crosshair | How far left or right of the crosshair your Pokémon stands. |
| See-through | How far your Pokémon has faded: 0% is solid. |
| Speed | Your Pokémon's speed over the ground. |

Under a low ceiling the "from eyes" rows measure from a point a little below the eyes, as the camera does.

## Send your camera, or load a friend's

The address bar always holds the camera you are using. A reload keeps your settings, and the address opens the same
camera on another computer.

To send your camera:
1. Open the panel and click **Share**.
2. Optional: type what felt good or bad in the notes box. Say which Pokémon and which place.
3. Click **Copy report**, then paste it into a message.

The report lists the preset, each setting you changed (old value → new value), the Pokémon, your notes, and an
**Open it** link. The link starts the training range with the same Pokémon and the same camera, and your changes show
as edits.

To try a camera someone sent you:
- Click its **Open it** link, or
- Click **Share**, paste the whole report (or only the link) into **Paste a report or link**, and click **Load**.

Loading replaces that preset's edits. Your edits to the other presets stay.

For a tester on the public site: open the site's address with `?camx=1&campreset=6` at the end (or `5`), press
backquote, and tune. Their changes stay in their own browser. They change nothing for anyone else until you load
their report.

## The presets

With the experiment camera on, press **0–9** during play to pick a preset. Press **C** to swap between
the last two. The name appears briefly on screen. Custom gameplay bindings take priority, and the camera lab
keeps its number keys for changing Pokémon. The buttons in the panel always work.

| Number | Name | What it is |
|---|---|---|
| 0 | Starting values | The first experiment camera: some smoothing, a little lag when you run. |
| 1 | GW2 tight | A rigid camera, stuck to your Pokémon, high over its eyes, looking down on it. |
| 2 | GW2 soft | The first, softer GW2 try. |
| 3 | GW2 tight + swap | GW2 tight, and the camera moves to your left shoulder at a wall on your right. |
| 4 | Sticky at eye height | GW2 tight's stickiness with the camera level with your Pokémon's eyes. |
| 5 | Balanced at eye height | Tracks your Pokémon immediately, gives wide poses more room and starts closer to level aim. |
| 6 | Balanced centred | Looks directly over your Pokémon's head. The camera adjusts to its height so the crosshair stays clear while walking. |
| 7 | Fit every Pokémon | The owner's Charmander camera, fitted to every Pokémon. Big Pokémon fill more of the screen. |
| 8 | Fit, smooth falls | Preset 7 with softer edges, falls and landings. Standing and walking on level ground, the two are the same. |
| 9 | Fit, low and clear | Preset 8 with a lower camera behind big Pokémon, and only a soft circle round the crosshair goes see-through. |

### Try preset 7

Start the range as [Charmander](http://localhost:5173/?go=1&camx=1&campreset=7&values=1&species=charmander&seed=1),
then open **Run → Play as** to change Pokémon. Good extremes: Tynamo (tiny), Dugtrio (low and wide), Salamence
(wings) and Hariyama (huge). The camera is always directly behind your Pokémon. Pokémon up to Charmander's size all look
equally big, with their heads 3.5° under the crosshair. The camera comes closer to bigger ones, their heads stand nearer
the crosshair, and the biggest may lose their feet off the bottom. A Pokémon that raises its wings or arms while walking
stands lower.

| To get more of this | Change | Now |
|---|---|---|
| Closer to first person | Lower **Room when centred** | 3.15 |
| More view around your Pokémon | Raise **Room when centred** or **Field of view** | 3.15, 63° |
| See landing spots | Raise **Starting look angle**, or raise **Gap to the crosshair** | 4°, 3.5° |
| Shots start closer to your Pokémon | Lower **Gap to the crosshair** | 3.5° |
| Big Pokémon closer still | Raise **Fit: closer to big Pokémon** (0 makes every Pokémon look equally big) | 0.32 |

Preset 7 ignores **Line up the standing pose**: it always does that. See [how it works](tasks/TW3.md#the-camera-that-fits-every-pokémon-2026-12-29).

### Try preset 9

Press **8** and **9** in play to compare. Big Pokémon show it best: Hariyama, Salamence, Tauros, Corviknight. Charmander and
smaller Pokémon are framed as in preset 8.

| To get more of this | Change | Now |
|---|---|---|
| A lower camera behind every Pokémon | Lower **Fit: stand over the typical head** (not to 0, which turns it off) | 0.75 |
| A lower camera behind big ones only | Raise **Fit: lower over big Pokémon**, then lower **Fit: closest walking pose** | 0.7, 1.5° |
| More of the head solid | Lower **Soft circle: solid from** or **Crosshair see-through strength** | 4°, 0.8 |
| A clearer view when your Pokémon is in the way | Raise **Soft circle: opens by** | 5° |
| A calmer change | Raise **Soft circle: change over** | 0.15 s |
| Preset 8's see-through back, to compare | Turn **Soft circle** off | on |

### Compare presets 5 and 6

Start the same range as Charmander with [6 · Centred](http://localhost:5173/?go=1&camx=1&campreset=6&species=charmander&seed=1)
or [5 · Shoulder](http://localhost:5173/?go=1&camx=1&campreset=5&species=charmander&seed=1).
With either link, press **C** to switch back and forth immediately. You can also press **5** or **6** directly.
The switch keeps your mouse adjustment and shifts the starting angle by 9°. Reload either link for a fresh start.

Both use a 72° vertical field of view and respond immediately to movement and aiming. Preset 6 starts 12° down
and puts the top of the walking poses 4° below the crosshair on open ground. It reserves 2.15 times the drawn
height for distance, with a far limit of 5.2 times body height, capped at 9 m. The full idle and walking outline
takes up about 35% of the screen height across the five playable size classes. Change **Room when centred** to
bring the camera closer or move it back.

Try strafing past a nearby target, then backing into a wall while firing. The centred view opens up both
sides of the screen. Your Pokémon can fade more often during attacks and in tight spaces.
See [the comparison](tasks/TW3.md#balanced-centred).

### Try preset 5

Open the same training range as [Tynamo](http://localhost:5173/?go=1&camx=1&campreset=5&species=tynamo),
[Charmander](http://localhost:5173/?go=1&camx=1&campreset=5&species=charmander),
[Dugtrio](http://localhost:5173/?go=1&camx=1&campreset=5&species=dugtrio) or
[Hariyama](http://localhost:5173/?go=1&camx=1&campreset=5&species=hariyama).
Try tracking the moving target, jumping and backing up against cover. Switch between 4 and 5 in the panel to
compare. For a fresh starting angle, reload the page with `campreset=4` or `campreset=5`.

| Setting | Preset 5 |
|---|---|
| Height | 0 m above each Pokémon's own eyes |
| Distance / Size exponent | 0.55 / 1.00 |
| Far limit per metre of height / smallest | 3.7 / 1.8 m |
| Room for wide Pokémon | 1.35 times the width of the idle and walking poses |
| Gap to the crosshair / Most side offset | 9° / 0.75 |
| Field of view / Starting look angle | 72° vertical before your Settings offset / 3° down |
| Pull in at once / Coming in / Hold / Going out | Off / 15 m/s / 0.25 s / 0.45 s |

The other settings match preset 4. The camera follows running, turning and jumping immediately. It can slide in
near walls and still moves at once if a wall blocks the slide. The wider gap helps keep attacks clear of the
crosshair. It can make a target right beside a wide Pokémon harder to line up.

At the starting angle, the median height of the full idle and walking outline across the five playable size
classes ranges from 50% to 57% of the screen. Preset 4 spans 44% to 67%. A single pose usually looks smaller.
See [the measurements](tasks/TW3.md#balanced-at-eye-height) for the comparison and its limits.

## Camera

| Setting | What it changes |
|---|---|
| Experiment camera on / off | 1 uses every setting below. 0 is the normal game camera, and nothing below does anything. |
| Distance | Sets the base distance. Room for wide Pokémon and Room when centred can push the camera farther back. The normal camera uses 0.6. |
| Height | Raises or lowers the camera from eye level, or from the automatic height above the head when centred. |
| Field of view | How wide the camera sees. Higher: a wider view where everything looks smaller and farther away. Lower: zoomed in. 0 keeps the game's 64°. |
| Size exponent | How the distance changes between small and big Pokémon. 1: every Pokémon looks the same size on screen. Lower: big Pokémon look a bit bigger and small ones a bit smaller. When centred it changes Room when centred too. |
| Height grows with size | On: the Height setting is for a medium Pokémon and grows for bigger ones, so every Pokémon is seen from the same angle. Off: the same height above every Pokémon's eyes. |
| Size reference | The Pokémon size that Distance and Height are set for. 1.21 m is a medium Pokémon. You rarely need to change it. |
| Draw at the frame's moment | On: your Pokémon and the camera are drawn exactly where they are now. Off: drawn a split second behind, which can feel a little floaty. |
| Raw mouse | On: the camera turns by exactly how far you move the mouse, without your computer's mouse speed-up. Click into the game again after you change it. |

## Framing: where your Pokémon stands in the picture

| Setting | What it changes |
|---|---|
| Centre behind Pokémon | Places the camera directly behind your Pokémon and turns off shoulder swaps. |
| Fit every Pokémon | On: the camera measures each Pokémon as you see it from behind, so the same numbers suit all of them. Off: it goes by the largest pose from any side. Only when centred. |
| Fit: allow for wide bodies | With Fit on, how much width counts as size. 0: every Pokémon is equally tall on screen, so wide ones cover more. 0.5: every Pokémon covers the same area, so wide ones look shorter. |
| Fit: closer to big Pokémon | With Fit on, how much closer the camera comes to Pokémon bigger than Charmander, and how much nearer the crosshair their heads stand. 0: every Pokémon looks the same size. Higher: big ones fill more of the screen. Smaller Pokémon do not change. |
| Fit: closest walking pose | With Fit on, no idle or walking pose seen from behind comes nearer the crosshair than this many degrees. The camera also rises in a jump to keep it. |
| Room when centred | Minimum distance in multiples of the full idle and walking height (with Fit on, of its size seen from behind), up to the far limit. Higher gives the feet more room above the move bar. |
| Gap to the crosshair | Higher moves your Pokémon farther left in shoulder view or lower on screen when centred. When centred, a gap under "See-through near the crosshair" can make your Pokémon go see-through. |
| Side offset when centred | Moves your Pokémon left of the middle by about this many degrees, to uncover targets behind its head. Below 0 moves it right. It has no effect in shoulder view. |
| Line up the standing pose | On: the gap is measured from your Pokémon standing still, seen from behind, so standing heads line up between Pokémon. Many walking poses are taller and may go see-through. If that bothers you, lower "Crosshair see-through strength". Off: measured from the tallest standing or walking pose. Only when centred. |
| See-through near the crosshair | Your Pokémon starts to go see-through when it reaches higher than this many degrees below the crosshair. Lower: it can stand closer to the crosshair and stay solid. The normal camera uses 3. |
| Crosshair see-through strength | How see-through it goes there. 1 is the normal camera. 0 is never, so your Pokémon can cover what you aim at. It still goes see-through when the camera is right up against it. |
| Vertical gap | Moves your Pokémon lower on screen in shoulder view, by roughly this many degrees (with preset 5, 8 moves Charmander's head down about 6°). The camera swings up over it and stays as far away. High values can push the feet off the bottom of the screen; presets 1 to 3 already cut them off at 0. It does less when you look steeply down, because the camera stops short of straight overhead. 0 turns it off. It has no effect when centred: use **Gap to the crosshair** there. |
| Most side offset | Limits how far the camera can slide sideways in shoulder view. Lower values push the camera farther back before moving your Pokémon toward the centre. The normal camera uses 0.75. |
| Room for wide Pokémon | A wide Pokémon is seen from at least this many times its width away, so it fits on screen. Higher: more room for wide Pokémon. The normal camera uses 0.9. |
| Far limit per metre of height | The farthest the camera may go is this many times your Pokémon's height. Distance is a share of this limit. Higher: everything can sit farther back, also farther than the normal game allows. The limit never goes past 9 m (the levels are built for 9 m). The normal camera uses 3.5. |
| Far limit, smallest | The far limit is never shorter than this, so tiny Pokémon still get room. The normal camera uses 1.8 m. |

## Looking about

| Setting | What it changes |
|---|---|
| Starting look angle | How far down the camera looks when a match starts. The mouse moves it from there. Changing it tilts your current view by the same amount. Higher: more ground near you. Lower: more horizon. The normal camera uses 11. |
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

## Edges and landings

These work only with **Centre behind Pokémon** and **Fit every Pokémon** on. Preset 8 turns them on.

| Setting | What it changes |
|---|---|
| Smooth falls and landings | On: walking off an edge never lifts your Pokémon or the camera, the camera slows down before a landing, and a ledge behind you pushes it in smoothly. Off: preset 7. |
| Landing: slow down over | How long before touching down the camera starts to slow, and how long after it comes to rest. 0: it stops with your Pokémon. Higher: softer. |
| Landing: most sink | How far your Pokémon may sink in the picture while the camera slows. Lower: tighter. Higher: softer, mostly for small Pokémon. |
| Fall: look ahead | How far ahead along a fall the camera checks for a ledge or wall. 0: it moves in only when it is blocked. Higher: it moves in earlier and more slowly. |
| Feet line up over | In the air your Pokémon is drawn a little higher so its feet match its body. This is the height over the ground across which that comes in. Lower: feet line up sooner, but it moves faster near the ground. |
| Lift while falling | How much of the way fallen that lift may use. 0: none while falling. 1: your Pokémon can seem to hang at the edge. |
| Stay over the head when pushed in | On: a camera pushed in by a wall or ledge stays above your Pokémon's head, so the crosshair stays clear, and your Pokémon stands lower in the picture. Off: it drops toward the eyes, and your Pokémon covers the crosshair. |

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
| See-through starts | When the camera gets this close to your Pokémon, your Pokémon starts to go see-through, so it does not fill the screen. The normal camera uses 0.95. With Fit on, the distance is for Charmander and follows each Pokémon's size. |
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
