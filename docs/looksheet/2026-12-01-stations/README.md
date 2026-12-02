# The 3D range's station set (task G1b, 2026-12-01)

The 3D training range (`?mesh=range`) from the game camera at 11:00, with the shipped (provisional) shape block, for
three bodies: Tynamo (the lowest eye, 0.33 m), Charmander and Hariyama. File names are `<pose>-<species>.jpg`. Command:
`node tools/range3d.mjs <build>/index.html <dir> stations`.

| Pose | What it shows |
|---|---|
| spawn-north | the spawn, looking north over the firing field; the ground cover near the lens and beyond its fade (Tynamo: G1a answer 4) |
| firing-field | the targets' field |
| cover-rocks | a 1.45 m cover rock (answer 1) |
| terrace | the 2 m terrace and its stair flight with its 3.70 m cheeks |
| jump-block | the 1.45 m jump block |
| pond | the pond's three tiers; the "Diving pool" plate and message |
| tall-grass | the tall grass (a concealment volume) and its plate |
| throwables | the three loose bodies beside the spawn |
| ramp-step-wall | the west movement stations |
| north-gaps | the clearance and gap rungs |
| waiting-south | the south stations off the practice route |
| waiting-flight | the soft-soil pen (muted) with its plate and the "Soft soil" message |

What to look for (needs play): whether decoration near Tynamo's lens hides anything that matters; whether the large flat
faces give a sense of scale from the low camera; whether the pixel Pokémon read against the ground; whether a waiting
station is clear at a glance.
