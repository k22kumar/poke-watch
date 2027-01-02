# Camera guide: what each setting does

This guide is for tuning the game's camera by hand. It needs no knowledge of camera systems. Each setting says what
you will see when you raise it or lower it. The same short explanation shows under each row in the game's panel.
The camera's rules are in docs/CAMERA.md.

## How to tune

1. Start the game with `npm run dev`.
2. Open one of these pages:
   - [Training range with the Pokémon picker](http://localhost:5173/)
   - [Shape test ground](http://localhost:5173/?mesh=shapeground&shapes=1)
3. Press backquote (`` ` ``) to free the mouse and open **Camera**. You can also open **Tuning panel** from Pause.
4. Search for a setting, drag its slider or type a value and press Enter. Turn off **Tips** for a shorter list.
   Search also understands “centered” and “FOV”.
5. Press backquote again or click **×** to play. If the browser leaves the cursor free, click the game to aim.

A reload keeps your changes: they are in the address. **Edited** filters the list to your changes. Use **↶** to restore
one setting or **Reset edits** to restore the game's camera. To test another Pokémon with the same seed, open
**Run → Play as**. The **Picture** tab contains the see-through, silhouette and resolution controls.

## See the camera's numbers while you play

1. Press backquote and open **Camera**.
2. Click **Values**. A small box shows on the left of the screen.
3. Press backquote again to play. The box stays and updates ten times a second.

Click **Values** again to hide it. A reload keeps your choice. You can also add `&values=1` to the page's address.

| Row | What it tells you |
|---|---|
| Looking | Your vertical angle now, below (down) or above (up) the horizon. |
| From start angle | How far you have moved the view from the starting angle. |
| Facing | The compass direction you look in. |
| Camera angle from eyes | How steeply the camera stands above or below your Pokémon's eyes. |
| Camera height from eyes, from feet | How far the camera is above or below them, in metres. |
| Distance from eyes | The straight line from your Pokémon's eyes to the camera. It changes as you look up or down. |
| Follow distance | The follow distance in use. It does not change when you look up or down. "(wants 4.50)" beside it means a wall or the ground holds it closer than it wants. |
| Distance set by | The setting that decides the distance now: Distance, Room behind, Room for wide Pokémon or the far limit. The camera uses the one that puts it farthest back, up to the far limit. |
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

The report lists each setting you changed (old value → new value), the Pokémon, your notes, and an
**Open it** link. The link starts the training range with the same Pokémon and the same camera, and your changes show
as edits.

To try a camera someone sent you:
- Click its **Open it** link, or
- Click **Share**, paste the whole report (or only the link) into **Paste a report or link**, and click **Load**.

Loading replaces your changes. A link made before 2026-12-30 with a preset other than 9 does not load: its numbers were
changes to a camera the game no longer has.

For a tester on the public site: press backquote and tune. Their changes stay in their own browser. They change nothing
for anyone else until you load their report.

## Where to start

Good Pokémon to compare: Tynamo (tiny), Charmander, Dugtrio (low and wide), Salamence (wings) and Hariyama (huge).

| To get more of this | Change | Now |
|---|---|---|
| Closer to first person | Lower **Room behind** | 3.15 |
| More view around your Pokémon | Raise **Room behind** or **Field of view** | 3.15, 63° |
| See landing spots | Raise **Starting look angle**, or raise **Gap to the crosshair** | 4°, 5° |
| Big Pokémon closer still | Raise **Closer to big Pokémon** (0 makes every Pokémon look equally big) | 0.32 |
| A lower camera behind every Pokémon | Lower **Stand over the typical head** (not to 0, which turns it off) | 0.75 |
| A lower camera behind big ones only | Raise **Lower over big Pokémon**, then lower **Closest pose** | 0.7, 1.5° |
| My Pokémon more solid | Lower **Crosshair see-through strength** | 0.8 |
| My Pokémon see-through less often | Lower **See-through near the crosshair** | 1.5° |
| A calmer change | Raise **See-through: change over** | 0.15 s |
| The camera comes in earlier near walls | Raise **Look ahead time** | 0.4 s |

## Clear crosshair (on trial)

An experiment (task CC). All three switches are off in the game. With "Values" on, read the camera's height in "Camera height from feet".

| Setting | What it changes |
|---|---|
| Keep the crosshair clear | On: the camera stands a little higher behind a Pokémon whose body covers the crosshair while it stands or moves. It rises only as far as it needs, and the height stays the same whatever the Pokémon does. Most Pokémon do not change. |
| Count every side | Works only with the row above on. Off: the camera rises for what covers the crosshair seen from behind. On: for every side, so strafing and backing off stay clear too. Some Pokémon are then seen from higher. |
| Fade during quick attacks | On: your whole Pokémon goes softly see-through while you repeat a quick attack whose pose covers the crosshair. Slow attacks never do it. |
| Covered share allowed | How much of the time a standing or moving Pokémon may cover the crosshair before the camera rises. Lower: higher cameras. |
| Most it rises | The most the camera rises for this. A Pokémon that needs more stays see-through while it stands or moves that way. |
| Attack: covered share that fades | How much of an attack's pose must cover the crosshair before your Pokémon fades. Lower: more attacks fade. |
| Attack: fade holds | How long the fade stays after each attack. An attack that repeats more slowly than this does not fade at all. |

## Camera

| Setting | What it changes |
|---|---|
| Distance | Sets the base distance. Room behind and Room for wide Pokémon usually keep the camera farther back, so a low value changes nothing. |
| Height | Raises or lowers the camera from its automatic height above the head. |
| Field of view | How wide the camera sees. Higher: a wider view where everything looks smaller and farther away. Lower: zoomed in. |
| Size exponent | How the distance changes between small and big Pokémon. 1: every Pokémon looks the same size on screen. Lower: big Pokémon look a bit bigger and small ones a bit smaller. |
| Height grows with size | On: the Height setting is for a medium Pokémon and grows for bigger ones, so every Pokémon is seen from the same angle. Off: the same height above every Pokémon. |
| Size reference | The Pokémon size that Distance and Height are set for. It matters only when one of the two rows above is changed. |
| Draw at the frame's moment | On: your Pokémon and the camera are drawn exactly where they are now. Off: drawn a split second behind, which can feel a little floaty. |
| Raw mouse | On: the camera turns by exactly how far you move the mouse, without your computer's mouse speed-up. Click into the game again after you change it. |

## Framing: where your Pokémon stands in the picture

| Setting | What it changes |
|---|---|
| Allow for wide bodies | How much width counts as size. 0: every Pokémon is equally tall on screen, so wide ones cover more. 0.5: every Pokémon covers the same area, so wide ones look shorter. |
| Closer to big Pokémon | How much closer the camera comes to Pokémon bigger than Charmander, and how much nearer the crosshair their heads stand. 0: every Pokémon looks the same size. Higher: big ones fill more of the screen. Smaller Pokémon do not change. |
| Closest pose | The least gap a big Pokémon's head keeps under the crosshair. |
| Stand over the typical head | The camera stands above the usual height of the middle of the body, seen from behind. Lower: the camera is lower, and more of the head may reach the crosshair. 0: it stands above the highest pose, so one raised arm or ear lifts it. |
| Lower over big Pokémon | 0: the camera looks over every head at the same angle, so it is much higher over big ones. 1: as many centimetres over a big head as over Charmander's. Smaller Pokémon do not change. |
| Room behind | How far behind your Pokémon the camera stands, in multiples of its size seen from behind, up to the far limit. Higher gives the feet more room above the move bar. |
| Gap to the crosshair | How far under the crosshair your Pokémon's head stands. Higher moves your Pokémon lower on screen. |
| Side offset | Moves your Pokémon left of the middle by about this many degrees, to uncover targets behind its head. Below 0 moves it right. 0: exactly in the middle. |
| See-through near the crosshair | Your Pokémon starts to go see-through when it reaches higher than this many degrees below the crosshair. It also limits how far the picture is lifted in the air. |
| Soft circle | On: only the part of your Pokémon round the crosshair goes see-through, with a soft edge. Off (the game's setting): your whole Pokémon goes see-through, softly, when it reaches the crosshair. |
| Soft circle: clear part | How far from the crosshair the circle is at its clearest. |
| Soft circle: solid from | How far from the crosshair your Pokémon is solid again. Higher: a wider, softer circle, and more of the head is see-through. |
| Soft circle: opens by | The most the circle widens while your Pokémon covers the crosshair, for example against a wall. 0: it keeps its size. |
| See-through: change over | How long your Pokémon takes to go see-through and to come back. Lower: quicker. Higher: calmer. |
| Crosshair see-through strength | How see-through it goes there. 1: the most. 0: never, so your Pokémon can cover what you aim at. It still goes see-through when the camera is right up against it. |
| Room for wide Pokémon | A wide Pokémon is seen from at least this many times its width away, so it fits on screen. Higher: more room for wide Pokémon. |
| Far limit per metre of height | The farthest the camera may go is this many times your Pokémon's height. Distance is a share of this limit. The limit never goes past 9 m (the levels are built for 9 m). |
| Far limit, smallest | The far limit is never shorter than this, so tiny Pokémon still get room. |

## Looking about

| Setting | What it changes |
|---|---|
| Starting look angle | How far down the camera looks when a match starts. The mouse moves it from there. Changing it tilts your current view by the same amount. Higher: more ground near you. Lower: more horizon. |
| Look up limit | How far above the horizon you can look. |
| Look down limit | How far below the horizon you can look. |

## Smoothing

Smoothing makes the camera follow softly, like on a spring. More smoothing looks smoother but trails behind your
Pokémon. The game's camera has none: it is stuck to your Pokémon.

| Setting | What it changes |
|---|---|
| Horizontal smoothing on / time | A soft spring for moves forward, back and sideways. Off or 0: glued. |
| Vertical smoothing on / time | A soft spring for steps and slopes. On with 0: glued, with no smoothing at all. Off: a gentle smoothing on steps only. |
| Jumps, falls, landings on | Springs for jumps and falls. Off: only the "Edges and landings" settings below work. |
| In the air | How softly the camera follows a jump or a fall. Higher: your Pokémon drifts on the screen in the air. 0: glued. |
| Landing catch | How softly the camera settles after a landing. Higher: a cushioned landing. 0: an instant stop. |
| Follow-through on / most / settle | The camera lags a little behind when you run, then catches up when you stop. "Most" is the largest lag; "settle" is how long the catch-up takes. |
| Turn smoothing on / time | A soft spring on the mouse turn. 0: the view turns exactly with your mouse. Higher: smoother but behind your hand. |

## Edges and landings

| Setting | What it changes |
|---|---|
| Smooth falls and landings | On: walking off an edge never lifts your Pokémon or the camera, the camera slows down before a landing, and a ledge behind you pushes it in smoothly. |
| Landing: slow down over | How long before touching down the camera starts to slow, and how long after it comes to rest. 0: it stops with your Pokémon. Higher: softer. |
| Landing: most sink | How far your Pokémon may sink in the picture while the camera slows. Lower: tighter. Higher: softer, mostly for small Pokémon. |
| Fall: look ahead | How far ahead along a fall the camera checks for a ledge or wall. 0: it moves in only when it is blocked. Higher: it moves in earlier and more slowly. |
| Feet line up over | In the air your Pokémon is drawn a little higher so its feet match its body. This is the height over the ground across which that comes in. Lower: feet line up sooner, but it moves faster near the ground. |
| Lift while falling | How much of the way fallen that lift may use. 0: none while falling. 1: your Pokémon can seem to hang at the edge. |
| Stay over the head when pushed in | On: a camera pushed in by a wall or ledge stays above your Pokémon's head, so the crosshair stays clear, and your Pokémon stands lower in the picture. Off: it drops toward the eyes, and your Pokémon covers the crosshair. |

## Walls and close-ups

| Setting | What it changes |
|---|---|
| Coming in | How fast the camera slides in when a wall comes between it and your Pokémon. Higher: snappier. Lower: gentler, but a wall can block the view for a moment. |
| Pull in at once | On: the camera jumps in front of a wall at once. It is never blocked, but it can snap. Off: it slides in at the "Coming in" speed. |
| Hold | After a wall is gone, how long the camera waits before it moves back out. Higher: steadier near walls. |
| Going out | How long the camera takes to move back out to its normal distance. |
| Look ahead / time / turn | On: the camera starts to move in early when you turn or move toward a wall, a corner or a roof, so it slides instead of snapping. A longer time: it comes in earlier and more often. "Turn" is how much of a fast mouse turn it takes into account. Off: it reacts only to where you are now. |
| Go down under roofs | On: in a tunnel or under an arch the camera goes down and stays behind your Pokémon. Off: it comes in close instead. |
| Space from walls | How close the camera may get to a wall or the ground before it moves. Lower: it hugs walls closer. Higher: it keeps more space. For a small Pokémon it never goes above half the height of its eyes. |
| See-through starts | When the camera gets this close to your Pokémon, your Pokémon starts to go see-through, so it does not fill the screen. The distance is for Charmander and follows each Pokémon's size. |
| Mostly see-through | By about this distance your Pokémon is mostly see-through. Keep it below "See-through starts". |

## Keeping your Pokémon in view

| Setting | What it changes |
|---|---|
| Keep in view on | On: when a wall or rock hides your Pokémon, the camera moves until you can see it. Off: the camera stays, and the outline shows instead. |
| Hidden share to move | How much of your Pokémon must be hidden before the camera moves. Lower: it reacts to small blocks too. |
| Hold / Come-back margin | How long it must stay hidden first, and how much clearer it must be before the camera goes back. Higher: steadier. |
| Highest rise | How far up the camera may rise to see your Pokémon over something. |
| Leaves and grass fade (1) / never (0) | 1: grass and bushes near the camera go see-through. 0: they stay solid, so enemies that hide in them stay hidden, but you can see leaves when you stand in grass. |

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
