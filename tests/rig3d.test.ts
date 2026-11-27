// I2b: the 3D camera rig on CL's law (render/rig3d.ts; docs/CAMERA.md "Direction for the 3D camera", WORLDGEN3D CL-Q4,
// CL-Q5, CL-Q8, CL-Q9) and its world probe (render/rigworld.ts) on both engines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { FRAMING, cameraDistance } from '../src/rules/framing';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { boomElevation, CHASE_CONFIG } from '../src/render/camera';
import { classOutline } from '../src/render/framing';
import { Rig3D, RIG3D, gapFade, type RigProbe, type Rig3DFrame } from '../src/render/rig3d';
import { PropIndex, RigWorld } from '../src/render/rigworld';
import { createRun, disposeRun } from '../src/sim/run';
import { worldOf } from '../src/sim/worldquery';
import { fromArenaMap } from '../src/world/adapter';
import { QF, RayHit, SK_WORLD } from '../src/world/sight';

const D2R = Math.PI / 180;
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

/** a body with eye `eye` and height `h` at the origin, yaw π (looking −z), the given probe */
function frame(eye: number, h: number, probe: RigProbe | null, over: Partial<Rig3DFrame> = {}): Rig3DFrame {
  return { dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye, height: h, outline: classOutline(h * 0.8), lookYaw: 0, lookPitch: 0, probe, ...over };
}

/** a probe with one infinite wall: the plane z = zw (the lens keeps lensClear from it), and flat ground at y = 0 */
function wallProbe(zw: number): RigProbe & { rays: number } {
  const c = FRAMING.lensClear;
  return {
    rays: 0,
    free(ox, oy, oz, dx, dy, dz, len) {
      this.rays++;
      let t = len;
      if (dz > 1e-9 && oz < zw) t = Math.min(t, (zw - c - oz) / dz);
      if (dy < -1e-9) t = Math.min(t, (c - oy) / dy);
      return Math.max(0, t);
    },
    up(_x, _y, _z, len) { return len; },
    near(_x, y, z) { return z > zw - c || y < c; },
  };
}

test('CL-Q4, CL-Q8: at the neutral pitch the lens is at the eye\'s height, D = 3.5 × height back along the arm', () => {
  for (const [eye, h] of [[0.33, 0.55], [0.85, 1.0], [2.06, 2.29], [3.12, 3.9]]) {
    const r = new Rig3D();
    r.snapTo(0, 0, 0, Math.PI);
    r.update(frame(eye, h, null));
    assert.ok(near(r.eye[1], eye, 1e-9), `lens height ${r.eye[1]} for eye ${eye}`);
    const D = cameraDistance(h), e0 = boomElevation(0) * D2R;
    // behind along the view (yaw π looks −z, so behind is +z), the hand to the side
    assert.ok(near(r.eye[2] - r.origin[2], D * Math.cos(e0), 1e-9), `back ${r.eye[2]} want ${D * Math.cos(e0)}`);
    assert.ok(near(r.boomUsed, D));
    // the view is the player's: the neutral pitch, untouched by the law
    assert.ok(near(r.viewPitch, FRAMING.neutralPitch * D2R));
  }
});

test('CL-Q5: the floor min(0.60, eye) never lifts a low lens above its eye', () => {
  const r = new Rig3D();
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(0.33, 0.552, null));
  assert.ok(r.eye[1] <= 0.33 + 1e-12);
});

test('CL-Q4: looking down orbits the lens up by D × (sin e − sin e0), 40° at the cap', () => {
  const r = new Rig3D(), eye = 0.9, h = 1.0, D = cameraDistance(h);
  r.snapTo(0, 0, 0, Math.PI);
  // pitch offset that puts the arm at the orbit's cap (elevation = neutral + offset + reticle.below)
  const up = CHASE_CONFIG.elevation[1] - CHASE_CONFIG.reticle.below - CHASE_CONFIG.aimPitch.neutral;
  r.update(frame(eye, h, null, { lookPitch: up * D2R }));
  assert.ok(near(boomElevation(r.userPitch), 40, 1e-9));
  assert.ok(near(r.eye[1] - eye, D * (Math.sin(40 * D2R) - Math.sin(14 * D2R)), 1e-9), `rise ${r.eye[1] - eye}`);
});

test('pull-in: a wall behind brings the lens in at once, never within lensClear, along the arm toward the eye', () => {
  const r = new Rig3D(), eye = 0.85, h = 1, P = wallProbe(1.5);
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(eye, h, P));
  assert.ok(r.eye[2] <= 1.5 - FRAMING.lensClear + 1e-9, `lens z ${r.eye[2]}`);
  assert.ok(r.pulled);
  // the view direction does not move for it
  assert.ok(near(r.viewPitch, FRAMING.neutralPitch * D2R));
  // a wall at the hand: the lens ends at the origin's height and within the shoulder of it
  const r2 = new Rig3D();
  r2.snapTo(0, 0, 0, Math.PI);
  r2.update(frame(eye, h, wallProbe(0.3)));
  assert.ok(near(r2.eye[1], eye, 1e-9) && r2.eye[2] <= r2.origin[2] + 1e-9, `lens ${r2.eye}`);
});

test('pull-in comes in at RIG3D.in m/s and hops only where the lens itself is blocked', () => {
  const r = new Rig3D(), eye = 0.85, h = 1;
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(eye, h, null));
  const z0 = r.eye[2];
  // a wall appears 1 m behind the lens (it does not reach the lens): the lens comes in at the capped speed
  const P = wallProbe(z0 - 0.2);
  r.update(frame(eye, h, { ...P, near: () => false }));
  assert.ok(near(z0 - r.eye[2], RIG3D.in / 60, 1e-6), `moved ${z0 - r.eye[2]}`);
  // with the lens's own point blocked, it hops to what is free at once
  const r2 = new Rig3D();
  r2.snapTo(0, 0, 0, Math.PI);
  r2.update(frame(eye, h, null));
  r2.update(frame(eye, h, wallProbe(1.0)));
  assert.ok(r2.eye[2] <= 1.0 - FRAMING.lensClear + 1e-9, `hopped to ${r2.eye[2]}`);
});

test('pull-in eases back out only after RIG3D.hold s of room, over about RIG3D.out s', () => {
  const r = new Rig3D(), eye = 0.85, h = 1;
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(eye, h, wallProbe(1.2)));
  const inZ = r.eye[2];
  // the wall goes: nothing moves before the hold
  let t = 0;
  while (t + 1 / 60 < RIG3D.hold - 1e-9) { r.update(frame(eye, h, null)); t += 1 / 60; assert.ok(near(r.eye[2], inZ, 1e-9), `moved at ${t}`); }
  for (let k = 0; k < 15; k++) r.update(frame(eye, h, null));
  assert.ok(r.eye[2] > inZ + 0.05, 'it eases out once the hold is over');
  for (let k = 0; k < 240; k++) r.update(frame(eye, h, null));
  const D = cameraDistance(h), e0 = boomElevation(0) * D2R;
  assert.ok(near(r.eye[2] - r.origin[2], D * Math.cos(e0), 1e-3), `out ${r.eye[2]}`);
});

test('the body fades by the lens\'s distance to it (today\'s thresholds)', () => {
  assert.equal(gapFade(1.2), 0);
  assert.equal(gapFade(RIG3D.fadeFrom), 0);
  assert.ok(near(gapFade(0.7), 0.5));
  assert.equal(gapFade(RIG3D.fadeMid), 0.75);
  assert.ok(near(gapFade(0.3), 0.95));
});

test('an overhang pulls the origin down: the lens never starts inside or above a slab', () => {
  const P: RigProbe = { free: (_a, _b, _c, _d, _e, _f, len) => len, up: (_x, y, _z, len) => Math.min(len, 1.2 - y), near: () => false };
  const r = new Rig3D();
  r.snapTo(0, 0, 0, Math.PI);
  r.update(frame(2.0, 2.3, P));
  assert.ok(near(r.origin[1], 1.2 - FRAMING.lensClear, 1e-9), `origin ${r.origin[1]}`);
});

for (const engine of ['tiles', 'rapier'] as const) {
  test(`rig world on ${engine}: props never stop the lens, cliffs do; a composed lens keeps its clearance`, () => {
    const ctx = createRun({ seed: 1, species: 'charmander', ruleOverrides: engine === 'rapier' ? { physics: { engine: 'rapier' } } : {} } as never);
    try {
      const model = fromArenaMap(ctx.world.map), props = new PropIndex(model), W = new RigWorld(worldOf(ctx), props);
      assert.ok(props.size > 100, `props ${props.size}`);
      // through a trunk box: from 3 m outside it, at half its height, toward its centre
      // (the trunk nearest the start, 0.25 m under its top: clear of the ground it stands in)
      const boxes = model.colliders.filter((c) => c.role === 'trunk' && c.shape === 'box' && c.half[1] > 0.6);
      const tr = boxes.sort((a, b) => (a.shape === 'box' && b.shape === 'box' ? Math.hypot(a.centre[0], a.centre[2]) - Math.hypot(b.centre[0], b.centre[2]) : 0))[0];
      assert.ok(tr && tr.shape === 'box');
      if (tr.shape !== 'box') return;
      const [cx, cy, cz] = tr.centre, y = cy + tr.half[1] - 0.25, ox = cx - tr.half[0] - 3;
      const len = tr.half[0] * 2 + 3.5;
      const H = new RayHit();
      assert.ok(worldOf(ctx).raycast(ox, y, cz, 1, 0, 0, len, SK_WORLD, H, 0, 0, QF.tops) && H.t < 3.05, 'the trunk is solid to a plain ray');
      assert.ok(W.ray(ox, y, cz, 1, 0, 0, len) > 3 + tr.half[0] * 2, `a trunk stopped the lens at ${W.ray(ox, y, cz, 1, 0, 0, len)}`);
      // into a cliff box: stopped at its face
      const cl = model.colliders.find((c) => c.role === 'cliff' && c.shape === 'box' && c.half[0] < 4 && c.half[2] < 4)!;
      if (cl && cl.shape === 'box') {
        const ex = cl.centre[0] - cl.half[0], sy = cl.centre[1];
        const t = W.ray(ex - 3, Math.min(sy, cl.centre[1] + cl.half[1] - 0.5), cl.centre[2], 1, 0, 0, 6);
        assert.ok(t <= 3 + 0.05, `cliff at ${t}`);
      }
      // the composed lens over a walk across the map keeps lensClear from every non-prop solid
      const an = anatomyOf(SPECIES_BY_ID.charmander, ctx.rules), r = new Rig3D(), P = ctx.player;
      r.snapTo(P.x, P.y, P.z, Math.PI);
      let bad = 0, n = 0;
      for (let k = 0; k < 200; k++) {
        const x = P.x + (k % 20) * 1.3 - 12, z = P.z + Math.floor(k / 20) * 1.7 - 8, y = worldOf(ctx).surfaceAt(x, P.y + 1, z);
        if (!Number.isFinite(y)) continue;
        r.look(0.37, 0);
        r.update(frame(an.eye.up, an.height, W, { x, y, z, dt: 1 }));
        n++;
        if (W.near(r.eye[0], r.eye[1], r.eye[2]) && Math.hypot(r.eye[0] - r.origin[0], r.eye[2] - r.origin[2]) > 0.05) bad++;
      }
      assert.ok(n > 50, `samples ${n}`);
      assert.equal(bad, 0, `${bad} of ${n} lenses within the clearance`);
    } finally { disposeRun(ctx); }
  });
}
