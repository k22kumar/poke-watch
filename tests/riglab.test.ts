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
import { LAB_LADDER, LAB_SPECIES } from '../src/ui/camlab';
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
