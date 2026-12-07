// The 3D training range in the browser (task G1b; docs/RENDER3D.md "The 3D range"): `?mesh=range` (physics, navigation,
// the mesh world and the three.js scene on), Chrome's new headless mode on the real GPU (no window; --headed shows it), as tools/three-actors.mjs.
//   probe     load, play a second, print the scene's report and any console error, and capture the frame
//   stations  the station set: each core station, the pond, the tall grass and waiting stations, framed from the game
//             camera with each species (Tynamo, the lowest eye; Charmander; Hariyama), plus the plants beyond the near
//             fade from Tynamo's eye
//   shape     the shape sheet's frames: one pose per variant of the shape block (dev parameters chamfer, irr, strokes)
//   concept   the concept sheet's frames (task G1c, docs/looksheet/2026-12-02-concept): four variants over six poses with
//             Charmander, d-concept also with Tynamo and Hariyama, and each named variable with and without
//   ground    SH2-R's check: the blob shadows of the player and an enemy under the test ground's overhang lie on the
//             floor (ovals kept by alblob=keep); exits 1 on a miss. Use with --map shapeground
//   pose      one frame from anywhere: --at x,z --look x,z [--species id] [--name file] [--ref m], with --query's parameters
//   actorlight  the actor-light sheet's frames (task EA2a, docs/looksheet/2026-12-03-actorlight): every preset of
//             src/rules/actorlight.ts (and no parameter) × four species × its poses, each as <preset>-<pose>-<species>
//             .png (measured) and .jpg (viewed), plus mask-<pose>-<species>.png (the card flashed white, no parameter):
//             the card's pixels for tools/actorsheet.ts. Filter `holdout` captures the hold-out poses instead;
//             --presets a,b picks the presets (`none`: no parameter, the default `shade` since EA2a-P; a build from
//             before EA2a-P draws its unlit card there, the sheet's control)
//   turn      a strip of frames while the camera turns at one spot (task SF: joins between shape parts must keep one
//             colour while the camera moves): the pose of `pose` (--at, --look, --pitch, --ref, --species, --name), then
//             --steps frames (default 24) turning the view by --span degrees in all (default 3), the sim frozen
//             (advance(0)), so only the camera changes. Writes <name>-NN.png and a contact sheet <name>-sheet.png of the
//             --clip box (x,y,w,h in pixels; default the whole frame), and prints, per consecutive pair, the pixels in the
//             box whose colour moved more than --thr (default 48, the sum over R, G and B): run it on two builds at one
//             pose and compare (the turn itself moves edges by the same amount in both; a join drawn twice at one depth
//             adds speckle that the turn re-rolls every frame)
//   jump      (task JL) frame strips of a run-up jump at a face: --at x,z (the start) --look x,z (along the heading)
//             --species id, --rises a,b (the ledge rise of each strip, rules.locomotion.ledge.rise), --every n, --ticks n,
//             --view behind|side, --name file; each rise's frames as <name>-<rise>-t<tick>.png, the strip as
//             <name>-<rise>.jpg (the feet, grounded and the controller's catches printed under each frame) and
//             <name>.json (per tick: the feet, grounded, catches)
//   --map <id>: another map by name (`artbench`, EA2b's art bench; `shapeground`, SH2's shape test ground); any map but
//             the range opens with the shape switch, shapes=1. --pitch <rad> pitches the pose's view (EA2b)
// usage: node tools/range3d.mjs <build dir>/index.html <out dir> <probe|stations|shape|concept|pose|turn|ground|actorlight|jump> [--backend webgpu|webgl] [--query 'k=v&…'] [--map id] [--headed] [filter]
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : d);
const headed = argv.includes('--headed') && argv.splice(argv.indexOf('--headed'), 1).length > 0;
const backend = opt('--backend', 'webgpu'), extra = opt('--query', '');
// `--map <id>`: another map by name (EA2b: the art bench is `artbench`; SH2: the shape test ground is `shapeground`); the
// default is the range. Any map but the range opens with the shape switch (`shapes=1`), which changes nothing on a map
// without shape objects and lets one with them load
const mapId = opt('--map', 'range');
const mapQuery = mapId === 'range' ? 'mesh=range' : `mesh=${mapId}&shapes=1`;
const alPresets = opt('--presets', 'none,cast,shade,world');
const posePitch = Number(opt('--pitch', '0')), poseAt = opt('--at', ''), poseLook = opt('--look', ''), poseSpecies = opt('--species', 'charmander'), poseName = opt('--name', 'pose');
// `--ref <m>` (SH2-R): the pose stands on the surface under this height (default 40: the top one); under an overhang or a
// roof, a height under it (0.5) stands the Pokémon on the floor beneath
const poseRef = Number(opt('--ref', '40'));
// `turn` (SF): the strip's frames, the turn in degrees, the box measured and the colour threshold
const turnSteps = Number(opt('--steps', '24')), turnSpan = Number(opt('--span', '3')), turnClip = opt('--clip', ''), turnThr = Number(opt('--thr', '48'));
// `jump` (task JL): the strips' rises, the ticks between frames, the ticks in all, the start's distance from the face and
// the view (`behind`: the game camera as it follows; `side`: the rig turned a quarter to the heading's left)
const jumpRises = opt('--rises', '0.6,0.1').split(',').map(Number), jumpEvery = Number(opt('--every', '3')), jumpTicks = Number(opt('--ticks', '45'));
const jumpView = opt('--view', 'behind'), jumpFloor = Number(opt('--floor', 'NaN'));
const [file, out, what = 'probe', filter] = argv;
mkdirSync(out, { recursive: true });

/** a pose: stand at (x, z), look toward (tx, tz), the view pitched by `pitch` rad (+ down) */
const STATIONS = [
  { id: 'spawn-north', at: [0, 12], look: [0, -4] },
  { id: 'firing-field', at: [2, 6], look: [0, -6] },
  { id: 'cover-rocks', at: [-3, 3], look: [-6, -4] },
  { id: 'terrace', at: [-22, 4], look: [-27, -6] },
  { id: 'jump-block', at: [18, -4], look: [25, -12] },
  { id: 'pond', at: [16, 16], look: [26, 26] },
  { id: 'tall-grass', at: [-6, 22], look: [-12, 17.5] },
  { id: 'throwables', at: [0.5, 11], look: [0.5, 5] },
  { id: 'ramp-step-wall', at: [-40, 10], look: [-52, 4] },
  { id: 'north-gaps', at: [0, -36], look: [0, -50] },
  { id: 'waiting-south', at: [40, 40], look: [52, 56] },
  { id: 'waiting-flight', at: [46, 46], look: [56, 58] },
];
const SPECIES = ['tynamo', 'charmander', 'hariyama'];
const SHAPES = [
  { id: 'a-flat', q: 'chamfer=0&irr=0&strokes=0' },
  { id: 'b-neutral', q: 'chamfer=0.05&irr=0.5&strokes=0' },
  { id: 'c-bold', q: 'chamfer=0.05&irr=1&strokes=0' },
  { id: 'd-bold-strokes', q: 'chamfer=0.05&irr=1&strokes=1.5' },
];
const SHAPE_POSES = [STATIONS[2], STATIONS[3], STATIONS[11]];
// the concept sheet (G1c): G1b's three poses, the pond, the spawn looking at the firing field, and a view toward the
// backdrop (the west cliffs and the waterfall, over the play edge)
const BACKDROP_POSE = { id: 'backdrop', at: [-30, 42], look: [-78, 42] };
const CONCEPT_POSES = [STATIONS[2], STATIONS[3], STATIONS[11], STATIONS[5], STATIONS[0], BACKDROP_POSE];
const CONCEPT = [
  { id: 'a-today', q: '' },
  { id: 'b-colour', q: 'art=basin' },
  { id: 'c-shape', q: 'shapes=concept&irr=1&strokes=0.55' },
  { id: 'd-concept', q: 'look=concept' },
];
// named variables, each on d-concept: the frame with the variable moved (the d-concept frame of the same pose is its pair)
const CONCEPT_VARS = [
  { id: 'no-ink', q: 'look=concept&ink=0', pose: STATIONS[2] },
  { id: 'art-water', q: 'look=concept&wopacity=0.62', pose: STATIONS[5] },
  { id: 'no-worn', q: 'look=concept&worn=0', pose: STATIONS[0] },
  { id: 'key-072', q: 'look=concept&key=0.72', pose: STATIONS[0] },
  { id: 'no-canopy-shadow', q: 'look=concept&canopyshadow=0', pose: { id: 'tree', at: [-41, 44], look: [-44, 50] } },
];

const b = await chromium.launch({ headless: !headed, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
const rows = [];

async function open(species, q) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const logs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
  p.on('pageerror', (e) => logs.push(String(e)));
  await p.goto(`file://${file}?capture=1&${mapQuery}&go=1&mode=range&species=${species}&backend=${backend}${q ? '&' + q : ''}${extra ? '&' + extra : ''}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
  return { p, logs };
}

async function pose(p, s) {
  await p.evaluate(({ at, look, pitch, ref }) => {
    const W = window.pokewatch, c = W.ctx, P = c.player;
    const y = c.world.height(at[0], at[1], ref ?? 40);
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    const want = Math.atan2(look[0] - at[0], look[1] - at[1]);
    // Rig3D.look turns by −dyaw; its forward is (sin yaw, cos yaw)
    W.renderer.look(W.renderer.rig.yaw - want, pitch ?? 0);
  }, s);
  await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
  await p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
  await p.waitForTimeout(80);
}

const report = (p) => p.evaluate(() => {
  const t = window.pokewatchThree.report(), c = window.pokewatch.ctx;
  return { source: c.rules.world.source, map: c.rules.world.map, physics: c.rules.physics.engine, nav: c.rules.nav.engine, backend: t.backend, calls: t.calls, triangles: t.triangles, frameMs: t.frameMs, gpuMs: t.gpuMs, mesh: t.mesh, world: t.world, boot: t.boot, cue: document.querySelector('#stationcue.show')?.textContent ?? null };
});

if (what === 'probe') {
  const { p, logs } = await open('charmander', 'perf=1');
  await p.evaluate('window.pokewatch.advance(1, { frames: 60 })');
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/probe.png` });
  const r = await report(p);
  console.log(JSON.stringify(r, null, 1));
  if (logs.length) console.log('console:\n  ' + logs.slice(0, 12).join('\n  '));
  rows.push({ id: 'probe', ...r, logs });
  await p.close();
} else if (what === 'stations') {
  for (const sp of SPECIES) {
    const { p, logs } = await open(sp, '');
    for (const s of STATIONS) {
      if (filter && !s.id.includes(filter)) continue;
      await pose(p, s);
      await p.screenshot({ path: `${out}/${s.id}-${sp}.jpg`, type: "jpeg", quality: 82 });
      const r = await report(p);
      rows.push({ id: `${s.id}-${sp}`, cue: r.cue, logs: logs.splice(0) });
      console.log(`${s.id}-${sp}${r.cue ? '  [' + r.cue + ']' : ''}`);
    }
    await p.close();
  }
} else if (what === 'shape') {
  for (const v of SHAPES) {
    const { p, logs } = await open('charmander', v.q);
    for (const s of SHAPE_POSES) {
      await pose(p, s);
      await p.screenshot({ path: `${out}/${v.id}-${s.id}.jpg`, type: "jpeg", quality: 82 });
    }
    const r = await report(p);
    rows.push({ id: v.id, query: v.q, mesh: r.mesh, logs });
    console.log(`${v.id}: ${JSON.stringify(r.mesh?.builders ?? {})}`);
    await p.close();
  }
}
else if (what === 'ground') {
  // SH2-R: the blob shadows under the bodies read the ground from their feet. The shape test ground's overhang with the
  // ovals kept everywhere (`alblob=keep`: the default light draws them only outside the shadow map's reach), the player
  // and the dummy under the slab on the floor; every oval at a body must lie on the floor (+0.06 m), not on the slab's
  // top. Prints one line per body and exits 1 on a miss (run it with --map shapeground)
  const { p, logs } = await open(poseSpecies, 'alblob=keep');
  await pose(p, { at: [-17.4, 0], look: [-21, 0], pitch: 0, ref: 0.5 });
  const res = await p.evaluate(() => {
    const W = window.pokewatch, c = W.ctx, E = c.enemies, P = c.player, w = c.world;
    let e = -1, best = 1e9;
    for (let i = 0; i < E.hi; i++) if (E.alive[i]) { const d = Math.hypot(E.x[i] + 17.9, E.z[i]); if (d < best) { best = d; e = i; } }
    if (e >= 0) { E.x[e] = E.px[e] = -18.2; E.z[e] = E.pz[e] = 1.2; E.y[e] = w.height(-18.2, 1.2, 0.5) + E.hover[e]; E.vx[e] = E.vz[e] = 0; }
    return e;
  });
  await p.evaluate('window.pokewatch.advance(1 / 60, { frames: 1 })');
  await p.waitForTimeout(80);
  const rowsG = await p.evaluate((e) => {
    const W = window.pokewatch, c = W.ctx, E = c.enemies, P = c.player, w = c.world, f = W.renderer.frame3.decals;
    const bodies = [{ who: 'player', x: P.x, z: P.z, feet: P.y }];
    if (e >= 0) bodies.push({ who: 'enemy', x: E.x[e], z: E.z[e], feet: E.y[e] - E.hover[e] });
    return bodies.map((b) => {
      let y = null;
      for (let i = 0; i < f.count; i++) { const s = i * 12; if (f.data[s + 8] === 0 && Math.abs(f.data[s] - b.x) < 0.05 && Math.abs(f.data[s + 2] - b.z) < 0.05) y = f.data[s + 1]; }
      return { ...b, oval: y, floor: w.height(b.x, b.z, b.feet) + 0.06, sky: w.height(b.x, b.z) + 0.06 };
    });
  }, res);
  let bad = 0;
  for (const r of rowsG) {
    const ok = r.oval !== null && Math.abs(r.oval - r.floor) < 0.02;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'MISS'} ${r.who}: oval ${r.oval === null ? 'none' : r.oval.toFixed(3)}, floor ${r.floor.toFixed(3)}, sky-down ${r.sky.toFixed(3)}`);
  }
  if (rowsG.length < 2) { bad++; console.log('MISS no enemy to check'); }
  rows.push({ id: 'ground', rows: rowsG, logs });
  await p.close();
  if (bad) process.exitCode = 1;
}
else if (what === 'pose') {
  const { p, logs } = await open(poseSpecies, '');
  await pose(p, { at: poseAt.split(',').map(Number), look: poseLook.split(',').map(Number), pitch: posePitch, ref: poseRef });
  await p.waitForTimeout(450);
  await p.screenshot({ path: `${out}/${poseName}.jpg`, type: 'jpeg', quality: 82 });
  const fade = await p.evaluate(() => { const b = window.pokewatch.renderer.subjectBox?.(); return b ? { dissolve: b.dissolve, depth: b.depth } : null; });
  console.log(`${poseName}: subject ${JSON.stringify(fade)}`);
  rows.push({ id: poseName, fade, logs });
  await p.close();
}
else if (what === 'turn') {
  const { p, logs } = await open(poseSpecies, '');
  await pose(p, { at: poseAt.split(',').map(Number), look: poseLook.split(',').map(Number), pitch: posePitch, ref: poseRef });
  await p.waitForTimeout(450);
  const step = (turnSpan * Math.PI) / 180 / Math.max(1, turnSteps - 1), shots = [];
  // half the span to the left first, so the strip is centred on the pose
  await p.evaluate((d) => window.pokewatch.renderer.look(d, 0), (turnSpan * Math.PI) / 360);
  for (let k = 0; k < turnSteps; k++) {
    if (k) await p.evaluate((d) => window.pokewatch.renderer.look(-d, 0), step);
    await p.evaluate('window.pokewatch.advance(0, { frames: 1 })');
    await p.waitForTimeout(60);
    const buf = await p.screenshot({ path: `${out}/${poseName}-${String(k).padStart(2, '0')}.png` });
    shots.push(buf.toString('base64'));
  }
  const clip = turnClip ? turnClip.split(',').map(Number) : null;
  const m = await p.evaluate(async ({ shots, clip, thr }) => {
    const dec = async (b64) => {
      const bin = atob(b64), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const bm = await createImageBitmap(new Blob([u], { type: 'image/png' })), c = new OffscreenCanvas(bm.width, bm.height), g = c.getContext('2d');
      g.drawImage(bm, 0, 0);
      return { img: g.getImageData(0, 0, bm.width, bm.height), bm };
    };
    const F = [];
    for (const s of shots) F.push(await dec(s));
    const W = F[0].img.width, H = F[0].img.height, [x0, y0, w, h] = clip ?? [0, 0, W, H], changed = [];
    for (let k = 1; k < F.length; k++) {
      const a = F[k - 1].img.data, b = F[k].img.data;
      let n = 0;
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        const i = 4 * (y * W + x);
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > thr) n++;
      }
      changed.push(n);
    }
    // the contact sheet: eight frames of the box, evenly through the strip, in two rows
    const pick = Array.from({ length: Math.min(8, F.length) }, (_, i) => Math.round((i * (F.length - 1)) / Math.max(1, Math.min(8, F.length) - 1)));
    const cols = Math.ceil(pick.length / 2), S = new OffscreenCanvas(cols * w, 2 * h), g = S.getContext('2d');
    pick.forEach((k, i) => g.drawImage(F[k].bm, x0, y0, w, h, (i % cols) * w, Math.floor(i / cols) * h, w, h));
    const blob = await S.convertToBlob({ type: 'image/png' }), ab = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < ab.length; i += 0x8000) bin += String.fromCharCode(...ab.subarray(i, i + 0x8000));
    return { changed, area: w * h, sheet: btoa(bin) };
  }, { shots, clip, thr: turnThr });
  writeFileSync(`${out}/${poseName}-sheet.png`, Buffer.from(m.sheet, 'base64'));
  const mean = m.changed.reduce((s, v) => s + v, 0) / m.changed.length, max = Math.max(...m.changed);
  console.log(`${poseName}: changed px per frame mean ${mean.toFixed(0)} max ${max} of ${m.area} (${((100 * mean) / m.area).toFixed(2)} %)${logs.length ? '  console: ' + logs.slice(0, 3).join(' | ') : ''}`);
  rows.push({ id: poseName, changed: m.changed, area: m.area, mean, max, logs });
  await p.close();
}
else if (what === 'jump') {
  const at = poseAt.split(',').map(Number), look = poseLook.split(',').map(Number);
  const hl = Math.hypot(look[0] - at[0], look[1] - at[1]), hx = (look[0] - at[0]) / hl, hz = (look[1] - at[1]) / hl;
  const log = {};
  for (const rise of jumpRises) {
    const { p, logs } = await open(poseSpecies, '');
    await pose(p, { at, look, pitch: posePitch, ref: Number.isNaN(jumpFloor) ? poseRef : jumpFloor + 0.3 });
    await p.evaluate(({ rise, side, hx, hz }) => {
      const W = window.pokewatch, c = W.ctx;
      c.rules.locomotion.ledge.rise = rise; // the default ledge rule, read by reference (traversalOf: no ledge row)
      if (side) W.renderer.look(W.renderer.rig.yaw - (Math.atan2(hx, hz) - Math.PI / 2), 0);
    }, { rise, side: jumpView === 'side', hx, hz });
    await p.evaluate('window.pokewatch.advance(0.25, { frames: 15 })');
    const ticks = [], shots = [];
    for (let t = 0; t <= jumpTicks; t++) {
      const st = await p.evaluate(({ t, hx, hz }) => {
        const W = window.pokewatch, c = W.ctx, P = c.player;
        W.advance(1 / 60, { frames: 1, input: { mx: hx, mz: hz, jump: t < 12, jumpPressed: t === 0 } });
        const k = c.world.physics?.worldFor(c.world).characterStats;
        return { t, y: P.y, x: P.x, z: P.z, grounded: P.grounded, catches: k?.catches ?? 0 };
      }, { t, hx, hz });
      ticks.push(st);
      if (t % jumpEvery === 0) {
        await p.waitForTimeout(30);
        const path = `${out}/${poseName}-${rise}-t${String(t).padStart(2, '0')}.png`;
        await p.screenshot({ path });
        shots.push({ path, ...st });
      }
    }
    log[rise] = ticks;
    // the strip: the frames in a row of six per line, each with its tick, feet and state, as one page screenshot
    const c0 = ticks[0].catches;
    const cells = shots.map((s) => `<figure><img src="data:image/png;base64,${readFileSync(s.path).toString('base64')}"><figcaption>t${s.t} feet ${s.y.toFixed(2)} m ${s.grounded ? 'ground' : 'air'}${s.catches > c0 ? ' caught' : ''}</figcaption></figure>`).join('');
    const html = `<html><body style="margin:0;background:#111;color:#eee;font:13px sans-serif"><h3 style="margin:6px">${poseName}: ${poseSpecies}, ledge rise ${rise} m, view ${jumpView}</h3><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;padding:4px">${cells}</div><style>figure{margin:0}img{width:100%;display:block}figcaption{padding:2px 4px}</style></body></html>`;
    const sp = await b.newPage({ viewport: { width: 1800, height: 400 }, deviceScaleFactor: 1 });
    await sp.goto('about:blank');
    await sp.setContent(html, { waitUntil: 'load' });
    await sp.screenshot({ path: `${out}/${poseName}-${rise}.jpg`, type: 'jpeg', quality: 84, fullPage: true });
    await sp.close();
    const end = ticks[ticks.length - 1];
    console.log(`${poseName} rise ${rise}: end feet ${end.y.toFixed(3)} ${end.grounded ? 'ground' : 'air'}, catches ${end.catches - c0}${logs.length ? '  console: ' + logs.slice(0, 3).join(' | ') : ''}`);
    rows.push({ id: `${poseName}-${rise}`, logs });
    await p.close();
  }
  writeFileSync(`${out}/${poseName}.json`, JSON.stringify(log, null, 1));
}
else if (what === 'concept') {
  // (the wait lets a station message from the pose before fade out)
  const shoot = async (p, s, name) => { await pose(p, s); await p.waitForTimeout(450); await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 }); };
  for (const v of CONCEPT) {
    if (filter && !v.id.includes(filter) && !filter.startsWith('pose:')) continue;
    for (const sp of v.id === 'd-concept' ? SPECIES : ['charmander']) {
      const { p, logs } = await open(sp, v.q);
      for (const s of CONCEPT_POSES) { if (filter?.startsWith('pose:') && !s.id.includes(filter.slice(5))) continue; await shoot(p, s, `${v.id}-${s.id}${sp === 'charmander' ? '' : '-' + sp}`); }
      if (sp === 'charmander') {
        // the tree, for the canopy and its shadow (d-concept's pair for the no-canopy-shadow frame)
        if (v.id === 'd-concept' && !filter?.startsWith('pose:')) await shoot(p, CONCEPT_VARS[4].pose, 'd-concept-tree');
        const r = await report(p);
        rows.push({ id: v.id, query: v.q, mesh: r.mesh, world: r.world, calls: r.calls, triangles: r.triangles, boot: r.boot, logs });
        console.log(`${v.id}: ${r.calls} calls, ${r.triangles} triangles, layers ${JSON.stringify(r.mesh?.layers ?? {})}`);
        if (logs.length) console.log('  console: ' + logs.slice(0, 6).join(' | '));
      }
      await p.close();
    }
  }
  if (!filter || filter === 'vars') for (const v of CONCEPT_VARS) {
    const { p, logs } = await open('charmander', v.q);
    await shoot(p, v.pose, `d-concept-${v.id}-${v.pose.id}`);
    rows.push({ id: `d-concept-${v.id}`, query: v.q, logs });
    console.log(`d-concept-${v.id}`);
    await p.close();
  }
}
else if (what === 'actorlight') {
  // the poses (docs/looksheet/2026-12-03-actorlight "The grid"): tuning, or the hold-outs with the filter `holdout`
  const TUNING = [
    { id: 'sun', at: [2, 6], look: [0, -6] },
    { id: 'shade', at: [-29, -57], look: [-20, -57] },
    { id: 'low-sun', at: [2, 6], look: [0, -6], q: 'tod=16' },
  ];
  const HOLDOUT = [{ id: 'pond', at: [16, 16], look: [26, 26] }, { id: 'terrace', at: [-22, 4], look: [-27, -6] }];
  const poses = filter === 'holdout' ? HOLDOUT : TUNING;
  const PRESETS = alPresets.split(',');
  const AL_SPECIES = ['tynamo', 'charmander', 'hariyama', 'eternatus'];
  // draw one more frame with no sim time (the card's pose unchanged)
  const still = (p) => p.evaluate('window.pokewatch.advance(0, { frames: 1 })');
  for (const sp of AL_SPECIES) for (const pr of PRESETS) for (const s of poses) {
    const { p, logs } = await open(sp, [pr === 'none' ? '' : `actorlight=${pr}`, s.q ?? ''].filter(Boolean).join('&'));
    await pose(p, s);
    await p.waitForTimeout(450);
    await still(p);
    const name = `${pr}-${s.id}-${sp}`;
    await p.screenshot({ path: `${out}/${name}.png` });
    await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86 });
    if (pr === 'none') {
      // the mask: the same frame with the card flashed (renderer: hurt flash 0.9 toward white), nothing else moved
      await p.evaluate(() => { window.pokewatch.ctx.player.hurtFlash = 100; });
      await still(p);
      await p.screenshot({ path: `${out}/mask-${s.id}-${sp}.png` });
    }
    const t = await p.evaluate(() => window.pokewatchThree.report());
    rows.push({ id: name, actorLight: t.actorLight ?? null, logs });
    console.log(`${name}${logs.length ? '  console: ' + logs.slice(0, 3).join(' | ') : ''}`);
    await p.close();
  }
}
await b.close();
writeFileSync(`${out}/report${what === 'actorlight' && filter ? '-' + filter : ''}.json`, JSON.stringify(rows, null, 1));
