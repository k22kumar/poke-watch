// The camera lab's rig (render/lab/rig.ts; ?camlab): the game's 3D rig with one-change switches for the owner's A/B
// comparisons. Experimental: these tests hold what makes a comparison honest (the baseline is the game's rig; a switch
// changes one thing) and what any camera must keep (the lens clear of solids, the view the player's own).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { FRAMING, cameraDistance } from '../src/rules/framing';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { boomElevation } from '../src/render/camera';
import { classOutline } from '../src/render/framing';
import { Rig3D, type RigProbe, type Rig3DFrame } from '../src/render/rig3d';
import { LabRig } from '../src/render/lab/rig';
import { LAB_CAMERAS, LAB_LADDER, LAB_SPECIES } from '../src/ui/camlab';
import { shoulderFor } from '../src/render/framing';
import { CHASE_CONFIG } from '../src/render/camera';
import { bodyOf } from '../src/rules/sizing';
import { controlRoster } from '../src/sim/playability';
import { defaultRules } from '../src/rules/defaults';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { createRun, disposeRun } from '../src/sim/run';
import { worldOf } from '../src/sim/worldquery';
import { fromArenaMap } from '../src/world/adapter';

const D2R = Math.PI / 180;
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

function frame(eye: number, h: number, probe: RigProbe | null, over: Partial<Rig3DFrame> = {}): Rig3DFrame {
  return { dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye, height: h, outline: classOutline(h * 0.8), lookYaw: 0, lookPitch: 0, probe, ...over };
}

/** one infinite wall at z = zw and flat ground at y = 0 (the lens keeps lensClear from both) */
function wallProbe(zw: number): RigProbe {
  const c = FRAMING.lensClear;
  return {
    free(_ox, oy, oz, _dx, dy, dz, len) {
      let t = len;
      if (dz > 1e-9 && oz < zw) t = Math.min(t, (zw - c - oz) / dz);
      if (dy < -1e-9) t = Math.min(t, (c - oy) / dy);
      return Math.max(0, t);
    },
    up(_x, _y, _z, len) { return len; },
    near(_x, y, z) { return z > zw - c || y < c; },
  };
}

const state = (r: Rig3D) => ({ eye: [...r.eye], target: [...r.target], origin: [...r.origin], yaw: r.yaw, userPitch: r.userPitch, viewPitch: r.viewPitch, fov: r.fov, back: r.boomUsed, shoulder: r.shoulderUsed, gap: r.lensGap, pulled: r.pulled, near: r.near, step: r.stepOffset });

test('with every switch off the lab rig is the game\'s rig, frame for frame', () => {
  const a = new Rig3D(), b = new LabRig();
  a.snapTo(0, 0, 0, Math.PI); b.snapTo(0, 0, 0, Math.PI);
  const P = wallProbe(2.2);
  for (let k = 0; k < 400; k++) {
    // a walk with turns, looks up and down, a jump, a step up, a wall coming and going, a body change
    const air = k > 120 && k < 160, y = air ? Math.sin(((k - 120) / 40) * Math.PI) * 1.8 : k > 220 ? 0.5 : 0;
    const big = k > 300;
    const f = frame(big ? 2.06 : 0.81, big ? 2.29 : 0.95, k > 60 && k < 260 ? P : null, {
      x: Math.sin(k * 0.05) * 2, y, z: -k * 0.04, grounded: !air,
      lookYaw: Math.sin(k * 0.11) * 0.03, lookPitch: Math.cos(k * 0.07) * 0.02,
    });
    a.update(f); b.update(f);
    if (k % 37 === 0) { a.look(0.2, -0.1); b.look(0.2, -0.1); }
    assert.deepEqual(state(b), state(a), `frame ${k}`);
  }
});

test('comparison B (hold the lens): aiming level changes the lens height and nothing else', () => {
  for (const [eye, h] of [[0.33, 0.552], [0.81, 0.95], [2.06, 2.29]]) {
    const D = cameraDistance(h), e0 = boomElevation(0) * D2R;
    for (const viewDeg of [11, 5, 0, -10, -30]) {
      const a = new Rig3D(), b = new LabRig();
      b.holdLens = true;
      a.snapTo(0, 0, 0, Math.PI); b.snapTo(0, 0, 0, Math.PI);
      const f = frame(eye, h, null, { lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R });
      a.update(f); b.update(f);
      const e = boomElevation(viewDeg - FRAMING.neutralPitch) * D2R;
      // the game's rig swings down with the view; the held lens stays at the eye's height
      assert.ok(near(a.eye[1], eye + D * (Math.sin(e) - Math.sin(e0))), `A lens ${a.eye[1]} at ${viewDeg}°`);
      assert.ok(near(b.eye[1], eye), `B lens ${b.eye[1]} at ${viewDeg}°, eye ${eye}`);
      // everything else is the game's: where the lens is over the ground plan, the view, the shoulder, the distance law
      assert.ok(near(b.eye[0], a.eye[0]) && near(b.eye[2], a.eye[2]), `lens plan at ${viewDeg}°`);
      assert.equal(b.viewPitch, a.viewPitch); assert.equal(b.yaw, a.yaw); assert.equal(b.fov, a.fov);
      assert.equal(b.shoulderUsed, a.shoulderUsed); assert.equal(b.backWant, a.backWant);
      assert.deepEqual(b.origin, a.origin);
    }
    // looking further down than the neutral pitch, B is the game's rig exactly (the rise is CL-Q4's)
    for (const viewDeg of [12, 25, 40, 70]) {
      const a = new Rig3D(), b = new LabRig();
      b.holdLens = true;
      a.snapTo(0, 0, 0, Math.PI); b.snapTo(0, 0, 0, Math.PI);
      const f = frame(eye, h, null, { lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R });
      a.update(f); b.update(f);
      assert.deepEqual(state(b), state(a), `looking ${viewDeg}° down`);
    }
  }
});

for (const engine of ['tiles', 'rapier'] as const) {
  // A relative gate: the lab's variant must not put the lens within the clearance anywhere the game's rig does not.
  // The game's rig itself ends within it on one sample of this grid (Charmander 0.3 m south of a range rock, the lens
  // 1.4 cm off the rock's corner; ROADMAP F130): a baseline defect, reported there, not something B adds.
  test(`comparison B on ${engine}: aiming level, B puts the lens within the clearance nowhere the game's rig does not`, () => {
    const mode = { seed: 1, species: 'charmander', ruleOverrides: { worldgen: { arena: 'range' }, ...(engine === 'rapier' ? { physics: { engine: 'rapier' } } : {}) } };
    const ctx = createRun(mode as never);
    try {
      const W = new RigWorld(worldOf(ctx), new PropIndex(fromArenaMap(ctx.world.map)));
      /** the grid samples where the composed lens ends within the clearance, for a rig held at `lookDeg` about the neutral pitch */
      const within = (id: string, hold: boolean, lookDeg: number) => {
        const an = anatomyOf(SPECIES_BY_ID[id], ctx.rules), r = new LabRig(), P = ctx.player, bad: number[] = [];
        r.holdLens = hold;
        r.snapTo(P.x, P.y, P.z, Math.PI);
        r.look(0, lookDeg * D2R);
        let n = 0;
        for (let k = 0; k < 240; k++) {
          const x = P.x + (k % 20) * 2.3 - 22, z = P.z + Math.floor(k / 20) * 3.1 - 30, y = worldOf(ctx).surfaceAt(x, P.y + 3, z);
          if (!Number.isFinite(y)) continue;
          r.look(0.37, 0);
          r.update(frame(an.eye.up, an.height, W, { x, y, z, dt: 1 }));
          n++;
          if (W.near(r.eye[0], r.eye[1], r.eye[2]) && Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) > 0.05) bad.push(k);
        }
        assert.ok(n > 80, `${id}: samples ${n}`);
        return bad;
      };
      for (const id of ['tynamo', 'charmander', 'hariyama']) {
        // B aiming level has the lens where the game's rig has it at the neutral pitch: at the eye's height
        const base = new Set(within(id, false, 0)), b = within(id, true, -FRAMING.neutralPitch);
        assert.deepEqual(b.filter((k) => !base.has(k)), [], `${id}: B within the clearance where the game's rig is not`);
        assert.ok(base.size <= 1, `${id}: the game's rig within the clearance on ${base.size} samples (F130 records 1 for Charmander)`);
      }
    } finally { disposeRun(ctx); }
  });
}

test('the lab\'s size ladder: every size class, shortest first, each body playable, the first test\'s three on it', () => {
  const tiers = new Map(controlRoster(defaultRules, []).map((r) => [r.id, r.tier]));
  const classes = new Set<string>();
  let last = 0;
  for (const id of LAB_LADDER) {
    const sp = SPECIES_BY_ID[id];
    assert.ok(sp, `${id} is a species`);
    assert.notEqual(tiers.get(id), 'unavailable', `${id} can be played`);
    const h = anatomyOf(sp).height;
    assert.ok(h >= last, `${id} (${h.toFixed(2)} m) stands after a taller body (${last.toFixed(2)} m)`);
    last = h;
    classes.add(bodyOf(sp, defaultRules.size).sizeClass);
  }
  assert.deepEqual([...classes], defaultRules.size.classes.map((c) => c.id), 'every size class, in order');
  for (const id of LAB_SPECIES) assert.ok(LAB_LADDER.includes(id), `${id} is on the ladder`);
  // the ends the review needs: the lowest eye and the tallest eye the roster has ready
  assert.equal(LAB_LADDER[0], 'tynamo');
  assert.ok(anatomyOf(SPECIES_BY_ID.celesteela).eye.up > 3.1);
});

// ------------------------------------------------------------------------------------------------- the closer cameras

const CLOSE = LAB_CAMERAS.filter((c) => c.close);

test('the lab\'s cameras: A is the game\'s rig, B holds the lens, the closer two are B with a framing', () => {
  assert.deepEqual(LAB_CAMERAS.map((c) => [c.id, c.hold, !!c.close]), [['a', false, false], ['b', true, false], ['c', true, true], ['x', true, true]]);
  assert.deepEqual(CLOSE.map((c) => c.close!.dist), [0.7, 0.5]);
  assert.equal(new Set(LAB_CAMERAS.map((c) => c.key)).size, LAB_CAMERAS.length, 'one key each');
});

test('a closer camera: its share of B\'s distance, B\'s field of view, a lens that stays put at level aim, the eye line `rise` over the crosshair', () => {
  for (const cam of CLOSE) for (const [eye, h] of [[0.33, 0.552], [0.81, 0.95], [2.06, 2.29]]) {
    const F = cam.close!, B = cameraDistance(h);
    const lens: number[] = [];
    for (const viewDeg of [11, 5, 0, -10, -30]) {
      const b = new LabRig(), r = new LabRig();
      b.holdLens = true; r.holdLens = cam.hold; r.close = F;
      b.snapTo(0, 0, 0, Math.PI); r.snapTo(0, 0, 0, Math.PI);
      const f = frame(eye, h, null, { lookPitch: (viewDeg - FRAMING.neutralPitch) * D2R });
      b.update(f); r.update(f);
      assert.ok(near(r.backWant, B * F.dist), `${cam.id}: distance ${r.backWant} of B's ${B}`);
      assert.equal(r.fov, b.fov); assert.equal(r.viewPitch, b.viewPitch); assert.equal(r.yaw, b.yaw);
      assert.deepEqual(r.origin, b.origin);
      // the eye line shows `rise` degrees over the crosshair's level: the lens is under the eye by its reach × tan(rise)
      // (yaw π looks −z: the lens is behind along +z; the shoulder is along x and plays no part in the height)
      const back = Math.abs(r.eye[2] - r.origin[2]);
      assert.ok(back > 0 && near(Math.atan2(eye - r.eye[1], back) / D2R, F.rise, 1e-6), `${cam.id} at ${viewDeg}°: eye line ${Math.atan2(eye - r.eye[1], back) / D2R}° up`);
      lens.push(r.eye[1]);
    }
    // steady: from the neutral pitch up to 30° above the horizon the lens moves by under 2 cm (the reach's cosine only)
    assert.ok(Math.max(...lens) - Math.min(...lens) < 0.02 * Math.max(1, h), `${cam.id} eye ${eye}: lens heights ${lens.map((v) => v.toFixed(3))}`);
  }
});

test('a closer camera gives a wide silhouette room and reserves the attack frames; it is never farther than B', () => {
  for (const cam of CLOSE) {
    const F = cam.close!, h = 1, B = cameraDistance(h);
    const at = (o: Rig3DFrame['outline']) => { const r = new LabRig(); r.holdLens = true; r.close = F; r.snapTo(0, 0, 0, Math.PI); r.update(frame(0.85, h, null, { outline: o })); return r; };
    // an ordinary body (about half as wide as B's distance): the camera's own share
    assert.ok(near(at({ top: 1.2, right: 0.6, left: 0.6, combat: [] }).backWant, B * F.dist));
    // a wide one: no closer than `wide` × its full width
    const wide = at({ top: 1.2, right: 1.4, left: 1.4, combat: [] });
    assert.ok(near(wide.backWant, Math.max(B * F.dist, F.wide * 2.8)) && wide.backWant <= B, `${cam.id}: wide at ${wide.backWant}`);
    // wider than B itself has room for: B's distance, not more
    assert.ok(near(at({ top: 1.2, right: 3, left: 3, combat: [] }).backWant, B));
    // an attack frame that reaches further right than the body, at any height, is inside the space reserved
    const plain = at({ top: 1.2, right: 0.6, left: 0.6, combat: [] }), atk = at({ top: 1.2, right: 0.6, left: 0.6, combat: [[1.0, 0.5]] });
    const want = shoulderFor({ top: 1.2, right: 1.0, left: 0.6, combat: [] }, atk.backWant, { ...CHASE_CONFIG.reticle, side: F.side }, F.shoulderMax).shoulder;
    assert.ok(near(atk.shoulderWant, want) && atk.shoulderWant > plain.shoulderWant + 0.3, `${cam.id}: shoulder ${atk.shoulderWant} for the attack frame, ${plain.shoulderWant} without`);
    // the frame's right edge is at least `side` degrees left of the crosshair's line
    const reach = atk.backWant * Math.cos(boomElevation(0) * D2R);
    assert.ok(Math.atan2(atk.shoulderWant - 1.0, reach) / D2R >= F.side - 0.6, `${cam.id}: the attack frame's edge ${Math.atan2(atk.shoulderWant - 1.0, reach) / D2R}° left`);
    // an attack frame that reaches far: the camera stays where the frame still clears the crosshair, the offset at its
    // cap and not past it (a capped offset would let the frame in, and the sprite would dissolve)
    const far = at({ top: 1.2, right: 0.6, left: 0.6, combat: [[1.4, 0.5]] }), k = Math.cos(CHASE_CONFIG.reticle.below * D2R) * Math.tan(F.side * D2R);
    assert.ok(far.backWant >= 1.4 / (F.shoulderMax - k) - 1e-9 && far.backWant <= B, `${cam.id}: held at ${far.backWant}`);
    assert.ok(near(far.shoulderWant, 1.4 + far.backWant * k) && far.shoulderWant <= F.shoulderMax * far.backWant + 1e-9, `${cam.id}: offset ${far.shoulderWant}, not capped`);
  }
});

for (const engine of ['tiles', 'rapier'] as const) {
  test(`the closer cameras on ${engine}: aiming level across the range, the lens is within its clearance nowhere the game's rig is not`, () => {
    const ctx = createRun({ seed: 1, species: 'charmander', ruleOverrides: { worldgen: { arena: 'range' }, ...(engine === 'rapier' ? { physics: { engine: 'rapier' } } : {}) } } as never);
    try {
      const W = new RigWorld(worldOf(ctx), new PropIndex(fromArenaMap(ctx.world.map)));
      const within = (id: string, cam: (typeof LAB_CAMERAS)[number], lookDeg: number) => {
        const an = anatomyOf(SPECIES_BY_ID[id], ctx.rules), r = new LabRig(), P = ctx.player, bad: number[] = [];
        r.holdLens = cam.hold; r.close = cam.close;
        r.snapTo(P.x, P.y, P.z, Math.PI);
        r.look(0, lookDeg * D2R);
        for (let k = 0; k < 240; k++) {
          const x = P.x + (k % 20) * 2.3 - 22, z = P.z + Math.floor(k / 20) * 3.1 - 30, y = worldOf(ctx).surfaceAt(x, P.y + 3, z);
          if (!Number.isFinite(y)) continue;
          r.look(0.37, 0);
          r.update(frame(an.eye.up, an.height, W, { x, y, z, dt: 1 }));
          if (W.near(r.eye[0], r.eye[1], r.eye[2]) && Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) > 0.05) bad.push(k);
        }
        return bad;
      };
      for (const id of ['tynamo', 'dugtrio', 'charmander', 'hariyama', 'wailord']) {
        const base = new Set(within(id, LAB_CAMERAS[0], 0));
        for (const cam of CLOSE) assert.deepEqual(within(id, cam, -FRAMING.neutralPitch).filter((k) => !base.has(k)), [], `${id}, camera ${cam.id}`);
      }
    } finally { disposeRun(ctx); }
  });
}
