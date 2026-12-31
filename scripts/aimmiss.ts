// What aiming costs once a shot leaves the Pokémon (task TW4, docs/tasks/TW4.md "Measured"): a diagnostic, never a gate.
//
//   miss     the player aims just ahead of a running, a jumping or a flying enemy: how far the shot passes from the crosshair at
//            the enemy's distance, for an origin on the body's middle line and for one at its side
//   cover    low cover halfway to an enemy: who sees over it, and whose shot hits it
//   corners  the shape test ground: shots whose centre line is free, and how many of them a wider shot would lose (F241)
//   width    the drawn picture against the body that attacks hit (F317): how much of the picture a shot misses
//
// The camera is the game's (render/rig3d.ts) at rest behind each hero with its measured outline, on open ground for the
// first two and in the map for the third.
// usage: npx tsx scripts/aimmiss.ts [miss,cover,corners,width] [--shots n]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { Rng } from '../src/core/rng';
import { anatomyOf } from '../src/rules/anatomy';
import { shippedCamera } from '../src/rules/camera';
import { defaultRules } from '../src/rules/defaults';
import { FRAMING } from '../src/rules/framing';
import { PROTOTYPE } from '../src/rules/heroes';
import { enemyHeight, enemyRadius, partnerFootprint } from '../src/rules/sizing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { Rig3D, type RigProbe } from '../src/render/rig3d';
import { rigWorldFor } from '../src/render/rigworld';
import { TEXELS_PER_METRE } from '../src/assets/art';
import { createRun, disposeRun } from '../src/sim/run';
import { QF, RayHit, SK, SK_WORLD } from '../src/sim/spatial';
import { worldOf } from '../src/sim/worldquery';
import { frameAlpha, framedSpecies, spriteOutline } from './lib/silhouette';

const argv = process.argv.slice(2), at = argv.indexOf('--shots'), SHOTS = at >= 0 ? Number(argv.splice(at, 2)[1]) : 400;
const parts = (argv[0] ?? 'miss,cover,corners,width').split(',');
const D2R = Math.PI / 180, R = defaultRules, SHOT = R.archetypes.bolt.radius;
const quantile = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const f2 = (v: number) => v.toFixed(2), pc = (v: number) => (100 * v).toFixed(1) + ' %';

/** open ground at y = 0 for the lens */
const OPEN: RigProbe = {
  free: (_x, y, _z, _dx, dy, _dz, len) => (dy < -1e-9 ? Math.max(0, Math.min(len, (FRAMING.lensClear - y) / dy)) : len),
  up: (_x, _y, _z, len) => len,
  near: (_x, y) => y < FRAMING.lensClear - 1e-9,
};

const rigs = new Map<string, Rig3D>();
/** the lens of hero `id` with its feet at p and the crosshair on t (the pitch found by bisection) */
function lensOn(id: string, p: readonly number[], t: readonly number[], probe: RigProbe): [number, number, number] | null {
  const sp = SPECIES_BY_ID[id], an = anatomyOf(sp, R);
  let rig = rigs.get(id);
  if (!rig) { rigs.set(id, (rig = new Rig3D())); rig.x = shippedCamera(); }
  const yaw = Math.atan2(t[0] - p[0], t[2] - p[2]);
  let lo = -rig.x.look.up, hi = rig.x.look.down, off = 0;
  for (let k = 0; k < 24; k++) {
    const q = (lo + hi) / 2;
    rig.userPitch = q - rig.x.look.neutral;
    rig.snapTo(p[0], p[1], p[2], yaw);
    rig.update({ dt: 1 / 60, x: p[0], y: p[1], z: p[2], grounded: true, eye: an.eye.up, height: an.height, outline: spriteOutline(id)!.outline, radius: partnerFootprint(sp, R), lookYaw: 0, lookPitch: 0, probe });
    off = Math.atan2(rig.eye[1] - t[1], Math.hypot(t[0] - rig.eye[0], t[2] - rig.eye[2])) / D2R - q;
    if (off > 0) lo = q; else hi = q;
  }
  return Math.abs(off) < 0.5 ? [rig.eye[0], rig.eye[1], rig.eye[2]] : null;
}

/** a shot's origin at the feet (0, 0, 0) facing +z: the mouth, moved `side` footprints to the right */
function origin(id: string, side: number): [number, number, number] {
  const sp = SPECIES_BY_ID[id], m = anatomyOf(sp, R).attacks.mouth;
  return [side * partnerFootprint(sp, R), m.up, m.fwd];
}

const heroes = PROTOTYPE.filter((id) => spriteOutline(id));

if (parts.includes('miss')) {
  const E = 10, tall = 1.0;
  console.log(`\naiming just ahead of a ${f2(tall)} m enemy ${E} m away, ${heroes.length} heroes, the shot aimed at what the crosshair rests on`);
  console.log('scene                              origin  side miss med (worst)  height miss med (worst)  whose 0.4 m shot passes under');
  for (const [name, y, back] of [['on flat ground', 0, Infinity], ['jumping, 1 m up, flat ground', 1, Infinity], ['2 m up, a wall at 40 m', 2, 40], ['2 m up, open sky', 2, Infinity], ['4 m up, open sky', 4, Infinity]] as [string, number, number][]) {
    for (const side of [0, 0.8]) {
      const sideMiss: number[] = [], low: number[] = [];
      let under = 0, over = 0, n = 0;
      for (const id of heroes) {
        const mid = y + tall / 2, L = lensOn(id, [0, 0, 0], [0, mid, E], OPEN);
        if (!L) continue;
        n++;
        // the crosshair's line past the enemy: the ground, the wall, or the end of the aim's sight
        const dy = (mid - L[1]) / (E - L[2]);
        let z = Math.min(back, L[2] + R.aim.sightRange);
        if (dy < 0) z = Math.min(z, L[2] - L[1] / dy);
        const o = origin(id, side), ty = L[1] + dy * (z - L[2]), k = (E - o[2]) / (z - o[2]);
        const x = o[0] * (1 - k), h = o[1] + (ty - o[1]) * k;
        sideMiss.push(Math.abs(x)); low.push(mid - h);
        if (h + SHOT < y) under++;
        if (h - SHOT > y + tall) over++;
      }
      const wl = low.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);
      console.log(`${name.padEnd(34)} ${side ? 'side  ' : 'middle'}  ${f2(quantile(sideMiss, 0.5))} (${f2(Math.max(...sideMiss))})            ${f2(quantile(low, 0.5))} low (${f2(wl)})         ${under} of ${n}${over ? `, over: ${over}` : ''}`);
    }
  }
}

if (parts.includes('cover')) {
  console.log('\nlow cover 5 m away, a 1.0 m enemy on the ground 10 m away: heroes who see its middle over the cover, and of those the shots that hit the cover');
  for (const h of [0.45, 0.9, 1.45]) {
    let see = 0, hit = 0;
    for (const id of heroes) {
      const L = lensOn(id, [0, 0, 0], [0, 0.5, 10], OPEN);
      if (!L || L[1] + ((0.5 - L[1]) * (5 - L[2])) / (10 - L[2]) <= h) continue;
      see++;
      const o = origin(id, 0);
      if (o[1] + ((0.5 - o[1]) * (5 - o[2])) / (10 - o[2]) <= h) hit++;
    }
    console.log(`  ${f2(h)} m: ${see} see over it, ${hit} hit it`);
  }
}

if (parts.includes('corners')) {
  // random standing places on the test ground and random aim points on the bodies and surfaces the camera sees; a shot
  // counts when the camera's line and the shot's centre line from the mouth are both free
  const ctx = createRun({ seed: 1, species: 'cyndaquil', ruleOverrides: { world: { map: 'shapeground', shapes: true } } } as never);
  const W = worldOf(ctx), rng = new Rng(5), probe = rigWorldFor(ctx, ctx.world.model), hit = new RayHit(), F = QF.foliage | QF.tops;
  const line = (a: readonly number[], b: readonly number[], r: number, h: number, far = 0.05): number => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
    return W.raycast(a[0], a[1], a[2], d[0] / L, d[1] / L, d[2] / L, L - far, SK_WORLD, hit, r, h, F) ? L - hit.t : 0;
  };
  const place = (): [number, number, number] => {
    for (;;) { const x = rng.range(-22, 22), z = rng.range(-18, 18); if (W.walkableAt(x, 0, z)) return [x, W.surfaceAt(x, 0, z), z]; }
  };
  const sizes = [0.1, 0.2, 0.3, 0.4, 0.7, 0.9];
  const ids = ['pichu', 'charmander', 'croconaw', 'tauros', 'hariyama', 'avalugg'].filter((id) => SPECIES_BY_ID[id]);
  console.log(`\nthe shape test ground: shots at a 1.0 m enemy the camera sees, their centre line free (${SHOTS} a Pokémon). The share a wider shot loses; "side" tests the width only, "full" the height too`);
  console.log(`${'Pokémon'.padEnd(12)} test ${sizes.map((s) => `${f2(s)} m`.padStart(8)).join('')}`);
  const sum: Record<string, number[]> = { side: sizes.map(() => 0), full: sizes.map(() => 0) };
  let total = 0, tried = 0, cut = 0;
  for (const id of ids) {
    const lost: Record<string, number[]> = { side: sizes.map(() => 0), full: sizes.map(() => 0) };
    const an = anatomyOf(SPECIES_BY_ID[id], R);
    let n = 0;
    for (let guard = 0; n < SHOTS && guard < SHOTS * 60; guard++) {
      const p = place(), e = place(), d = Math.hypot(e[0] - p[0], e[2] - p[2]);
      if (d < 4 || d > 18) continue;
      const t = [e[0], e[1] + 0.5, e[2]], L = lensOn(id, p, t, probe);
      if (!L || line(L, t, 0, 0) > 0) continue;
      const hx = (e[0] - p[0]) / d, hz = (e[2] - p[2]) / d, m = an.attacks.mouth;
      const o = [p[0] + hx * m.fwd, p[1] + m.up, p[2] + hz * m.fwd];
      if (!W.segmentClear(p[0], o[1], p[2], o[0], o[1], o[2], SK_WORLD, F)) continue;
      tried++;
      if (line(o, t, 0, 0) > 0) { cut++; continue; }
      n++;
      sizes.forEach((s, k) => {
        // stopped short of the enemy's body by a wall, not by the floor under it
        const reach = 0.5 + s;
        if (line(o, t, s, 0, reach) > 0) lost.side[k]++;
        if (line(o, t, s, s, reach) > 0) lost.full[k]++;
      });
    }
    total += n;
    for (const w of ['side', 'full']) { lost[w].forEach((v, k) => (sum[w][k] += v)); console.log(`${(w === 'side' ? id : '').padEnd(12)} ${w} ${lost[w].map((v) => pc(v / n).padStart(8)).join('')}`); }
  }
  for (const w of ['side', 'full']) console.log(`${(w === 'side' ? 'all' : '').padEnd(12)} ${w} ${sum[w].map((v) => pc(v / total).padStart(8)).join('')}`);
  console.log(`of ${tried} enemies the camera sees, ${cut} (${pc(cut / tried)}) have solid ground, a wall or cover on the centre line already`);
  disposeRun(ctx);
}

if (parts.includes('width')) {
  // the pictures of a standing and a walking enemy from its eight sides, against the upright cylinder attacks meet
  interface Hit { body: number; shot: number; empty: number; rows: { half: number; mid: number }[]; r: number; tall: number; dots: { x: number; y: number; row: number }[] }
  const measure = (id: string): Hit => {
    const sp = SPECIES_BY_ID[id], k = spriteOutline(id)!.scale / TEXELS_PER_METRE, r = enemyRadius(sp, 1, R), tall = enemyHeight(sp, 1, R);
    const dots: Hit['dots'] = [], rows: Hit['rows'] = [];
    let box = 0, full = 0;
    for (let row = 0; row < 8; row++) {
      const A = frameAlpha(id, 'idle', row) ?? frameAlpha(id, 'idle', 0)!;
      let l = Infinity, h = -Infinity;
      const on = new Set<string>();
      for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) if (A.alpha[y * A.w + x] > 127) {
        const px = (x + 0.5 - A.ax) * k, py = (A.ay - y - 0.5) * k;
        dots.push({ x: px, y: py, row }); on.add(`${x - A.ax},${A.ay - y}`);
        l = Math.min(l, px); h = Math.max(h, px);
      }
      rows.push({ half: (h - l + k) / 2, mid: (h + l) / 2 });
      for (let y = 0.5; y * k < tall; y++) for (let x = Math.ceil(-r / k); x * k <= r; x++) { box++; if (!on.has(`${x},${Math.ceil(y)}`)) full++; }
    }
    const out = (pad: number) => dots.filter((d) => Math.abs(d.x) > r + pad || d.y > tall + pad || d.y < -pad).length / dots.length;
    return { body: out(0), shot: out(SHOT), empty: full / box, rows, r, tall, dots };
  };
  for (const [name, ids] of [['the playable heroes', heroes], ['every measured species', framedSpecies()]] as [string, string[]][]) {
    const M = ids.map((id) => ({ id, ...measure(id) }));
    const show = (label: string, v: number[]) => console.log(`  ${label.padEnd(72)} median ${pc(quantile(v, 0.5)).padStart(7)}  worst tenth ${pc(quantile(v, 0.9)).padStart(7)}  most ${pc(Math.max(...v)).padStart(7)}`);
    console.log(`\n${name} as targets (${ids.length}), standing, from eight sides`);
    show('of the picture, the crosshair is not on the body', M.map((m) => m.body));
    show(`of the picture, a ${f2(SHOT)} m shot at that dot misses the body`, M.map((m) => m.shot));
    show('of the body seen from the side, no picture there', M.map((m) => m.empty));
    // a body as wide as the picture: a round one (the mean over the eight sides) and one that follows the facing
    const round = M.map((m) => m.rows.reduce((a, q) => a + q.half, 0) / 8);
    const a = M.map((m) => (m.rows[2].half + m.rows[6].half) / 2), b = M.map((m) => (m.rows[0].half + m.rows[4].half) / 2);
    const miss = (half: (i: number, row: number) => number, pad: number) => M.map((m, i) => m.dots.filter((d) => Math.abs(d.x) > half(i, d.row) + pad || d.y > Math.max(m.tall, 0) + pad || d.y < -pad).length / m.dots.length);
    show('the same shot, a round body as wide as the picture on average', miss((i) => round[i], SHOT));
    show('the same shot, an oval body that turns with the Pokémon', miss((i, row) => Math.sqrt((a[i] * Math.sin((row * Math.PI) / 4)) ** 2 + (b[i] * Math.cos((row * Math.PI) / 4)) ** 2), SHOT));
    const ratio = M.map((m, i) => round[i] / m.r);
    console.log(`  the round body's width over today's: median ${f2(quantile(ratio, 0.5))}, the narrowest tenth ${f2(quantile(ratio, 0.1))}, the widest tenth ${f2(quantile(ratio, 0.9))}`);
    const worst = [...M].sort((p, q) => q.shot - p.shot).slice(0, 8);
    console.log('  most missed: ' + worst.map((m) => `${m.id} ${pc(m.shot)}`).join(', '));
  }
}
void SK;
