// SM spike (docs/spikes/SM-smoothness.md): how far the ground moves on screen per drawn frame for a lens, from the
// lens geometry smooth.mjs measured (height over the feet, view pitch, vertical FOV) and the Pokémon's speed. Flat
// ground, the lens moving straight ahead: a ground point at depression angle t turns at v sin²t / h rad/s.
//
//   node tools/smoothflow.mjs [speed m/s=5.88] [screen height px=1080]
const v = Number(process.argv[2] ?? 5.88), H = Number(process.argv[3] ?? 1080);
const LENSES = { tile: { h: 2.22, pitch: 11, fov: 64 }, '3D': { h: 0.81, pitch: 11, fov: 64 } };
for (const [name, L] of Object.entries(LENSES)) {
  const fov = (L.fov * Math.PI) / 180, pitch = (L.pitch * Math.PI) / 180, f = H / 2 / Math.tan(fov / 2);
  for (const row of [0.6, 0.75, 0.9, 1.0]) {
    const phi = Math.atan((row - 0.5) * 2 * Math.tan(fov / 2)), t = pitch + phi;
    const pxs = (f / Math.cos(phi) ** 2) * ((v * Math.sin(t) ** 2) / L.h);
    console.log(`${name.padEnd(4)} row ${(row * 100).toFixed(0).padStart(3)}% ground ${(L.h / Math.tan(t)).toFixed(1).padStart(4)} m ahead: ${(pxs / 60).toFixed(0).padStart(3)} px/frame at 60 Hz, ${(pxs / 120).toFixed(0).padStart(3)} at 120 Hz, ${(pxs / 144).toFixed(0).padStart(3)} at 144 Hz`);
  }
}
