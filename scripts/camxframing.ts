// The experiment camera's framing against the owner's Garden Warfare 2 measurements (task TW3's presets, 2026-12-21;
// rules/camx.ts CAMX_PRESETS). A diagnostic, never a gate: the rig ridden in Node with real sprite outlines.
//   static     where a body stands on a 16:9 screen at rest (its picture's height on screen, its centre across, its head's
//              top, the camera's distance), for the bodies nearest 0.52, 1.44 and 3.8 m tall, per camera; the distance
//              share that gives the median body 55 % of the screen's height; a softer size law (exponents 0.7, 0.5)
//   scenes     the owner's checks per preset: a Tiny body's lens over the ground and the tall grass; Eternatus and the
//              crosshair; a jump and a drop; backing into a wall; a narrow corridor; standing in the tall grass
// usage: npx tsx scripts/camxframing.ts <static|scenes|calibrate>
import '../tests/setup/physics';
import '../tests/setup/nav';
import { CAMX, CAMX_PRESETS, applyCamxPreset, type CamX } from '../src/rules/camx';
import { Rig3D, gapFade, type Rig3DFrame, type RigProbe } from '../src/render/rig3d';
import { rigWorldFor } from '../src/render/rigworld';
import { classOutline, type Outline } from '../src/render/framing';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { cameraDistance, lawFor } from '../src/rules/framing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { defaultRules } from '../src/rules/defaults';
import { framedSpecies, spriteOutline } from './lib/silhouette';
import { createRun, disposeRun } from '../src/sim/run';
import { testMap, type Box } from '../tests/fixtures/testmaps';
import type { SimContext } from '../src/sim/types';
import type { MeshWorld } from '../src/sim/meshworld';

const what = process.argv[2];
const W = 1600, H = 900;
const pct = (v: number) => `${(v * 100).toFixed(0)}`;

/** a camera to compare: today's (the flag off), or the experiment with a preset and changes */
type Cam = { name: string; x: CamX };
const camOf = (name: string, preset: number | null, over: (x: CamX) => void = () => {}): Cam => {
  const x = structuredClone(CAMX) as CamX;
  if (preset === null) x.on = false; else { applyCamxPreset(preset, x); x.on = true; }
  over(x);
  return { name, x };
};
const CAMS: Cam[] = [camOf('today', null), ...CAMX_PRESETS.map((p, i) => camOf(i ? p.name : 'starting values', i))];

/** a body: its species, height, eye, outline (measured from its sprite where Node can read it) and footprint */
function bodyFor(id: string) {
  const sp = SPECIES_BY_ID[id], an = anatomyOf(sp, defaultRules), so = spriteOutline(id);
  const outline: Outline = so?.outline ?? classOutline(bodyOf(sp, defaultRules.size).visualM);
  return { id, sp, height: an.height, eye: an.eye.up, outline, measured: !!so, radius: partnerFootprint(sp, defaultRules) || an.height / 3 };
}
type Body = ReturnType<typeof bodyFor>;
const frameOf = (b: Body, x: number, y: number, z: number, probe: RigProbe | null, extra: Partial<Rig3DFrame> = {}): Rig3DFrame =>
  ({ dt: 1 / 60, x, y, z, grounded: true, eye: b.eye, height: b.height, outline: b.outline, law: lawFor(b.id), lookYaw: 0, lookPitch: 0, probe, radius: b.radius, ...extra });

/** a point on the screen (0..1 from the top left) of the rig's view, or null behind the lens */
function screen(rig: Rig3D, p: readonly number[]): [number, number] | null {
  const s = rig.sample(W, H), d = [p[0] - s.eye[0], p[1] - s.eye[1], p[2] - s.eye[2]];
  const f = s.dir, r = [-Math.cos(s.yaw), 0, Math.sin(s.yaw)], u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const ahead = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (ahead <= 1e-6) return null;
  const t = Math.tan(s.fov / 2);
  return [0.5 + (d[0] * r[0] + d[2] * r[2]) / ahead / (2 * t * s.aspect), 0.5 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / ahead / (2 * t)];
}

/** the body's picture on the screen at the rig's view: its head's top, its feet row, its left and right edges, as the
 *  card is drawn (camera-facing, on the body's axis: TW1's depth pull keeps the same pixels) */
function picture(rig: Rig3D, b: Body, x: number, y: number, z: number) {
  const s = rig.sample(W, H), rx = -Math.cos(s.yaw), rz = Math.sin(s.yaw), o = b.outline, mid = y + (o.top - (o.drop ?? 0)) / 2;
  const top = screen(rig, [x, y + o.top, z])!, foot = screen(rig, [x, y - (o.drop ?? 0), z])!, axis = screen(rig, [x, mid, z])!;
  const right = screen(rig, [x + rx * o.right, mid, z + rz * o.right])!, left = screen(rig, [x - rx * o.left, mid, z - rz * o.left])!;
  const visible = Math.min(1, foot[1]) - Math.max(0, top[1]);
  const covers = right[0] >= 0.5 && left[0] <= 0.5 && top[1] <= 0.5 && foot[1] >= 0.5;
  return { top: top[1], foot: foot[1], whole: foot[1] - top[1], visible, centre: (left[0] + right[0]) / 2, right: right[0], covers };
}

/** the rig at rest on open ground (no world), the body at the origin looking +z */
function atRest(b: Body, x: CamX) {
  const rig = new Rig3D();
  rig.x = x;
  rig.snapTo(0, 0, 0, 0);
  for (let t = 0; t < 120; t++) rig.update(frameOf(b, 0, 0, 0, null));
  const P = picture(rig, b, 0, 0, 0);
  const dist = Math.hypot(rig.eye[0] - rig.origin[0], rig.eye[2] - rig.origin[2]);
  return { ...P, dist, follow: rig.backWant, lensUp: rig.eye[1] };
}

/** the framed species nearest each height (the anatomy table's), and the roster's median */
function nearest(h: number, ids: string[]) { return ids.reduce((a, id) => (Math.abs(anatomyOf(SPECIES_BY_ID[id], defaultRules).height - h) < Math.abs(anatomyOf(SPECIES_BY_ID[a], defaultRules).height - h) ? id : a)); }

if (what === 'static') {
  const ids = framedSpecies().filter((id) => SPECIES_BY_ID[id] && !bodyOf(SPECIES_BY_ID[id], defaultRules.size).authored);
  const hs = ids.map((id) => anatomyOf(SPECIES_BY_ID[id], defaultRules).height).sort((a, b) => a - b);
  console.log(`roster: ${ids.length} framed species; anatomy height median ${hs[Math.floor(hs.length / 2)].toFixed(2)} m, range ${hs[0].toFixed(2)}–${hs.at(-1)!.toFixed(2)} m (heights come in size-class steps); field of view ${(new Rig3D().fov * 180 / Math.PI).toFixed(0)}° vertical, 16:9, the neutral look ${11}° down`);
  const B = [0.52, 1.21, 1.58, 3.8].map((h) => bodyFor(nearest(h, ids)));
  console.log('\nat rest, standing still, the neutral look: head top % down / centre % across / height on screen % (visible) / right edge % across / camera m behind the axis / lens m over the feet');
  for (const b of B) {
    console.log(`${b.id}: height ${b.height.toFixed(2)} m, eye ${b.eye.toFixed(2)} m; drawn ${b.outline.top.toFixed(2)} m tall over the feet, ${(b.outline.left + b.outline.right).toFixed(2)} m wide; far bound ${cameraDistance(b.height).toFixed(2)} m${b.measured ? '' : ' (class outline: no art)'}`);
    for (const c of CAMS) {
      const r = atRest(b, c.x);
      console.log(`   ${c.name.padEnd(18)} ${pct(r.top).padStart(3)} / ${pct(r.centre).padStart(2)} / ${pct(r.visible).padStart(2)} / ${pct(r.right)} / ${r.dist.toFixed(2)} m / ${r.lensUp.toFixed(2)} m${r.covers ? ' / COVERS the crosshair' : ''}`);
    }
  }
  for (const med of [B[1], B[2]]) {
    console.log(`\n${med.id}: the distance share against its picture (height +0.3, as the presets)`);
    for (const share of [0.3, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.8]) {
      const x = structuredClone(CAMX) as CamX; applyCamxPreset(1, x); x.on = true; x.distance = share;
      const r = atRest(med, x);
      console.log(`  share ${share.toFixed(2)}: height ${pct(r.visible)} %, centre ${pct(r.centre)} % across, right edge ${pct(r.right)} %, head top ${pct(r.top)} % down, camera ${r.dist.toFixed(2)} m (follow ${r.follow.toFixed(2)} m)`);
    }
  }
  // the lens raised past the row's cap (+0.3 m): the view's direction is the same, so the picture is projected from the
  // lens moved up (open ground, no world)
  console.log('\nthe lens over the eye past the row\'s cap (projected), each body at the share that gives it about 55 % high at +0.3');
  for (const [med, share] of [[B[1], 0.75], [B[2], 0.57]] as const) {
    const x = structuredClone(CAMX) as CamX; applyCamxPreset(1, x); x.on = true; x.distance = share; x.height = 0;
    const rig = new Rig3D(); rig.x = x; rig.snapTo(0, 0, 0, 0);
    for (let t = 0; t < 120; t++) rig.update(frameOf(med, 0, 0, 0, null));
    const cells: string[] = [];
    for (const lift of [0, 0.3, 0.6, 1.0, 1.4]) {
      const e0 = [...rig.eye]; rig.eye[1] = e0[1] + lift;
      const r = picture(rig, med, 0, 0, 0);
      rig.eye[0] = e0[0]; rig.eye[1] = e0[1]; rig.eye[2] = e0[2];
      cells.push(`+${lift.toFixed(1)} m: head top ${pct(r.top)} % down, ${pct(r.visible)} % high`);
    }
    console.log(`  ${med.id} (share ${share}): ${cells.join('; ')}`);
  }
  // a softer size law: the follow distance f(h) = f(median) × (h / median)^p, with the presets' share at the median
  const med = B[1];
  console.log(`\na softer size law (share 0.6, height +0.3; f(h) = f(${med.id}) × (h / ${med.height.toFixed(2)})^p; never past each body's far bound, which the maps are sized for)`);
  const x0 = structuredClone(CAMX) as CamX; applyCamxPreset(1, x0); x0.on = true; x0.distance = 0.6;
  const fMed = atRest(med, x0).follow;
  for (const p of [1, 0.7, 0.5]) {
    const cells = B.map((b) => {
      const want = fMed * Math.pow(b.height / med.height, p), far = cameraDistance(b.height), x = structuredClone(x0) as CamX;
      x.distance = Math.min(1, want / far);
      const r = atRest(b, x);
      return `${b.id} ${pct(r.visible)} % high, ${pct(r.centre)} % across, ${r.dist.toFixed(2)} m${want > far + 1e-6 ? ` (wants ${want.toFixed(2)} m: past the far bound ${far.toFixed(2)})` : r.follow > want + 1e-3 ? ` (wants ${want.toFixed(2)} m: held back by its drawn width)` : ''}`;
    });
    console.log(`  exponent ${p.toFixed(1)}: ${cells.join('; ')}`);
  }
} else if (what === 'calibrate') {
  // "GW2 tight"'s distance and height (the owner, 2026-12-21: "Calibrate toward 0.57–0.75, targeting approximately 55 %
  // screen coverage for medium-sized Pokémon"; "test a camera position 1.2–1.5 m above eye level"): the preset's other
  // values, every pair, each size class's body
  const ids = framedSpecies().filter((id) => SPECIES_BY_ID[id] && !bodyOf(SPECIES_BY_ID[id], defaultRules.size).authored);
  const B = [0.52, 0.9, 1.21, 1.58, 3.8].map((h) => bodyFor(nearest(h, ids)));
  const med = B[2];
  console.log(`${med.id} (medium): height on screen % / head top % down / centre % across, at each distance share × height over the eye`);
  for (const share of [0.55, 0.6, 0.65, 0.7, 0.75, 0.8]) {
    const cells: string[] = [];
    for (const h of [1.2, 1.35, 1.5]) {
      const x = structuredClone(CAMX) as CamX; applyCamxPreset(1, x); x.on = true; x.distance = share; x.height = h;
      const r = atRest(med, x);
      cells.push(`+${h.toFixed(2)} m: ${pct(r.visible)} / ${pct(r.top)} / ${pct(r.centre)} (${r.dist.toFixed(2)} m)`);
    }
    console.log(`  share ${share.toFixed(2)}: ${cells.join('   ')}`);
  }
  // a preset at eye height (index from --preset, default 4 "Sticky at eye height"): the share for about 55 %
  const pi = Number(process.argv[process.argv.indexOf('--preset') + 1] ?? 4) || 4;
  console.log(`\n${CAMX_PRESETS[pi]?.name}: ${med.id}'s height on screen % / head top % down / centre % across at each share`);
  for (const share of [0.57, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9]) {
    const x = structuredClone(CAMX) as CamX; applyCamxPreset(pi, x); x.on = true; x.distance = share;
    const r = atRest(med, x);
    console.log(`  share ${share.toFixed(2)}: ${pct(r.visible)} / ${pct(r.top)} / ${pct(r.centre)} (${r.dist.toFixed(2)} m)`);
  }
  for (const k of [1, pi]) {
    const x = structuredClone(CAMX) as CamX; applyCamxPreset(k, x); x.on = true;
    console.log(`\n${CAMX_PRESETS[k].name} as set (share ${x.distance}, +${x.height} m, ${x.fov}°, exponent ${x.size.exponent}), every size class: height % / head top % / centre % / right edge % / camera m / covers the crosshair`);
    for (const b of B) {
      const r = atRest(b, x);
      console.log(`  ${b.id.padEnd(11)} ${b.height.toFixed(2)} m: ${pct(r.visible)} / ${pct(r.top)} / ${pct(r.centre)} / ${pct(r.right)} / ${r.dist.toFixed(2)} m${r.covers ? ' / COVERS' : ''}`);
    }
  }
} else if (what === 'scenes') {
  const presets = CAMS.slice(1);
  const ids = framedSpecies().filter((id) => SPECIES_BY_ID[id] && !bodyOf(SPECIES_BY_ID[id], defaultRules.size).authored);
  const small = bodyFor('tynamo'), med = bodyFor(nearest(1.44, ids)), eter = bodyFor('eternatus');
  // 1. a Tiny body's lens over the ground, at rest, at each pitch
  console.log(`1. Tynamo (eye ${small.eye.toFixed(2)} m): the lens's height over the ground (the generator keeps dressing under 0.50 m; the tall grass is 1.45 m)`);
  for (const c of [CAMS[0], ...presets]) {
    const out: string[] = [];
    for (const pitch of [-20, 0, 20]) {
      const rig = new Rig3D(); rig.x = c.x; rig.snapTo(0, 0, 0, 0); rig.userPitch = pitch;
      for (let t = 0; t < 60; t++) rig.update(frameOf(small, 0, 0, 0, null));
      out.push(`${pitch > 0 ? 'down' : pitch < 0 ? 'up' : 'level'} ${rig.eye[1].toFixed(2)} m`);
    }
    console.log(`   ${c.name.padEnd(18)} ${out.join(', ')}`);
  }
  // 2. Eternatus and the crosshair
  console.log(`\n2. Eternatus (height ${eter.height.toFixed(2)} m, drawn ${eter.outline.top.toFixed(2)} m tall, ${(eter.outline.left + eter.outline.right).toFixed(2)} m wide${eter.measured ? '' : ', class outline'}): its picture at rest`);
  for (const c of [CAMS[0], ...presets]) {
    const r = atRest(eter, c.x);
    console.log(`   ${c.name.padEnd(18)} right edge ${pct(r.right)} % across, head top ${pct(r.top)} % down, height ${pct(r.visible)} %, camera ${r.dist.toFixed(2)} m${r.covers ? ': COVERS the crosshair' : ': clear of the crosshair'}`);
  }
  // 3. a jump and a drop (the sim's gravity 30 m/s² and jump speed 10.5 m/s; the drop: off a 3.6 m edge at 6 m/s)
  const g = defaultRules.player.gravity, vj = defaultRules.player.jumpVelocity;
  console.log(`\n3. ${med.id}: a jump in place (${vj} m/s up, gravity ${g}) and a run off a 3.6 m edge at 6 m/s: the body's centre on the screen against where it rests (the largest dip or rise, % of the screen's height; the time until it is back within 1 %)`);
  const ride = (c: Cam, path: (t: number) => [number, number, boolean], ticks: number, yawAlong = 0) => {
    const rig = new Rig3D(); rig.x = c.x; rig.snapTo(0, 0, 0, yawAlong);
    for (let t = 0; t < 30; t++) rig.update(frameOf(med, 0, 0, 0, null));
    const rest = picture(rig, med, 0, 0, 0);
    const restMid = (rest.top + rest.foot) / 2;
    let most = 0, mostAt = 0, back = -1;
    for (let t = 0; t < ticks; t++) {
      const [z, y, gr] = path(t / 60);
      rig.update(frameOf(med, 0, y, z, null, { grounded: gr }));
      const p = picture(rig, med, 0, y, z), dy = (p.top + p.foot) / 2 - restMid;
      if (Math.abs(dy) > Math.abs(most)) { most = dy; mostAt = t; }
      if (Math.abs(dy) > 0.01) back = t;
    }
    return `${most >= 0 ? 'dips' : 'rises'} ${(Math.abs(most) * 100).toFixed(1)} % at ${(mostAt / 60).toFixed(2)} s, settled ${back < 0 ? 'throughout' : `by ${((back + 1) / 60).toFixed(2)} s`}`;
  };
  const tj = (2 * vj) / g;
  const jump = (t: number): [number, number, boolean] => (t < tj ? [0, vj * t - 0.5 * g * t * t, false] : [0, 0, true]);
  const tf = Math.sqrt((2 * 3.6) / g);
  const drop = (t: number): [number, number, boolean] => { const z = 6 * t; return t < 0.2 ? [z, 0, true] : t < 0.2 + tf ? [z, -0.5 * g * (t - 0.2) ** 2, false] : [z, -3.6, true]; };
  for (const c of [CAMS[0], ...presets]) console.log(`   ${c.name.padEnd(18)} jump: ${ride(c, jump, 90)};   drop: ${ride(c, drop, 90)}`);
  // 4 and 5: a wall behind and a narrow corridor, on test maps, the experiment's probe
  const inWorld = (c: Cam, b: Body, boxes: Box[], path: (t: number) => [number, number], ticks: number) => {
    const ctx: SimContext = createRun({ seed: 1, species: b.id, ruleOverrides: { world: { map: testMap(boxes, 30, [20, 20]) } } } as never);
    try {
      ctx.enemies.clear();
      const probe = rigWorldFor(ctx, (ctx.world as unknown as MeshWorld).model, null, c.x.on);
      const rig = new Rig3D(); rig.x = c.x;
      const [x0, z0] = path(0); rig.snapTo(x0, 0, z0, 0);
      let jerk = 0, faded = 0, minDist = Infinity, hidden = 0, sil = 0, last: number[] | null = null, lastB: number[] | null = null;
      for (let t = 0; t < ticks; t++) {
        const [x, z] = path(t / 60);
        rig.update(frameOf(b, x, 0, z, probe));
        const e = rig.eye;
        if (last && lastB) jerk = Math.max(jerk, Math.hypot(e[0] - last[0] - (x - lastB[0]), e[1] - last[1], e[2] - last[2] - (z - lastB[1])));
        last = [...e]; lastB = [x, z];
        if (gapFade(rig.lensGap) > 0.5) faded++;
        minDist = Math.min(minDist, Math.hypot(e[0] - x, e[2] - z));
        hidden = Math.max(hidden, rig.ownHidden); sil = Math.max(sil, rig.silhouette);
      }
      return `largest lens move against the body ${jerk.toFixed(2)} m/frame, nearest ${minDist.toFixed(2)} m, faded over half ${faded} frames, most hidden ${pct(hidden)} %${c.x.on ? `, silhouette up to ${sil.toFixed(2)}` : ''}`;
    } finally { disposeRun(ctx); }
  };
  console.log('\n4. backing into a wall: the body walks backward (−z) at 2 m/s from 4 m in front of a 2.0 m wall until 0.05 m from it, looking +z');
  for (const b of [small, med]) for (const c of [CAMS[0], ...presets]) {
    const face = -0.8, wall: Box[] = [{ x0: -4, x1: 4, z0: face - 0.4, z1: face, top: 2 }];
    console.log(`   ${b.id.padEnd(11)} ${c.name.padEnd(18)} ${inWorld(c, b, wall, (t) => [0, Math.max(face + b.radius + 0.05, face + 4 - 2 * t)], 150)}`);
  }
  console.log('\n5. a narrow corridor: walls 2.0 m high, 2.4 m apart, 30 m long; the body runs +z down its middle at 6 m/s');
  const corridor: Box[] = [{ x0: -1.6, x1: -1.2, z0: -10, z1: 30, top: 2 }, { x0: 1.2, x1: 1.6, z0: -10, z1: 30, top: 2 }];
  for (const b of [small, med]) for (const c of [CAMS[0], ...presets]) console.log(`   ${b.id.padEnd(11)} ${c.name.padEnd(18)} ${inWorld(c, b, corridor, (t) => [0, Math.min(24, -6 + 6 * t)], 300)}`);
  // 6. the tall grass on the range: the lens inside its concealment volume (x −14..−10, z 16..19, up to 1.45 m)?
  console.log('\n6. standing in the range\'s tall grass (x −12, z 17.5, looking north): where the lens is');
  for (const b of [small, med]) for (const c of [CAMS[0], ...presets]) {
    const ctx: SimContext = createRun({ seed: 1, species: b.id, ruleOverrides: { world: { map: 'range' } } } as never);
    try {
      ctx.enemies.clear();
      const probe = rigWorldFor(ctx, (ctx.world as unknown as MeshWorld).model, null, c.x.on), y = ctx.world.height(-12, 17.5, 40);
      const rig = new Rig3D(); rig.x = c.x; rig.snapTo(-12, y, 17.5, 0);
      for (let t = 0; t < 90; t++) rig.update(frameOf(b, -12, y, 17.5, probe));
      const e = rig.eye, inside = e[0] >= -14 && e[0] <= -10 && e[2] >= 16 && e[2] <= 19 && e[1] - y <= 1.45;
      console.log(`   ${b.id.padEnd(11)} ${c.name.padEnd(18)} lens ${(e[1] - y).toFixed(2)} m over the ground, ${Math.hypot(e[0] + 12, e[2] - 17.5).toFixed(2)} m behind: ${inside ? 'inside the grass (the near-lens fade clears it, as today; the row at 0 keeps it solid)' : 'outside the grass'}`);
    } finally { disposeRun(ctx); }
  }
} else { console.error('usage: npx tsx scripts/camxframing.ts <static|scenes|calibrate>'); process.exit(2); }
