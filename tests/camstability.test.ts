// Third-person camera stability (render/camera.ts, render/view.ts): smoothDamp (the 3D rig's easing), the host's order
// of look, sample and render under rapid turns, and the lists' draw radius against the fog. Pure maths and a headless
// rig, no GL. Run with `npm test`. X1b-2 (D52): the tile game's chase rig, its tests (clearance, cliffs, terraces,
// pillars, frame rate) and the tile stage's culling went; the 3D rig's own are tests/rig3d*.test.ts and
// tests/camfollow.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chaseAim, smoothDamp } from '../src/render/camera';
import { Rig3D, type Rig3DFrame } from '../src/render/rig3d';
import { classOutline } from '../src/render/framing';
import { CHASE_VIEW_R, chaseViewR, fogAt, FOG_VEIL, VIEW_MARGIN } from '../src/render/view';
import { SKY } from '../src/render/sky';

const flat = () => 0;
/** a 1.1 m body on open ground, nothing in the way (the 3D rig's ideal arm) */
const frame = (o: Partial<Rig3DFrame> = {}): Rig3DFrame => ({ dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye: 0.8, height: 1.1, outline: classOutline(1.1), lookYaw: 0, lookPitch: 0, probe: null, ...o });
const settle = (r: Rig3D, f: Partial<Rig3DFrame>, secs: number, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) r.update(frame({ ...f, dt })); };

test('smoothDamp: no overshoot, continuous speed, and the same curve at 30, 60 and 144 fps', () => {
  const curve = (fps: number) => { let x = 0, v = 0; const out: number[] = []; for (let t = 0; t < 1.5; t += 1 / fps) { [x, v] = smoothDamp(x, 1, v, 0.3, 1 / fps); out.push(x); if (x > 1 + 1e-9) assert.fail(`overshoot ${x}`); } return (t: number) => out[Math.min(out.length - 1, Math.round(t * fps) - 1)]; };
  const a = curve(30), b = curve(60), c = curve(144);
  for (const t of [0.1, 0.3, 0.6, 1]) { assert.ok(Math.abs(a(t) - b(t)) < 0.04 && Math.abs(c(t) - b(t)) < 0.03, `t=${t}: ${a(t)} ${b(t)} ${c(t)}`); }
  // maxSpeed caps it
  let x = 0, v = 0, top = 0; for (let i = 0; i < 60; i++) { const p = x; [x, v] = smoothDamp(x, 10, v, 0.05, 1 / 60, 2); top = Math.max(top, (x - p) * 60); }
  assert.ok(top <= 2 + 1e-6, `speed ${top}`);
});

test('rapid direction changes: the move direction and the aim follow the camera on the very frame it turns', () => {
  // in the host's order (render/hostframe.ts): the look input, then the sample the sim ticks aim with, then the render.
  // The aim is taken BEFORE this frame's update; this test used to update first, the opposite of main.ts, and passed
  // while the host aimed from last frame's lens (docs/THIRD_PERSON_IMPLEMENTATION.md, Phase 1)
  // (X1b-2: on the 3D rig; the tile ChaseRig before)
  const r = new Rig3D(); settle(r, {}, 1);
  for (const flip of [Math.PI, -2.2, 1.1, Math.PI, 0.4]) {
    r.look(flip, 0); // Renderer.look
    const want = r.yaw;
    const v = r.sample(1280, 720); // Renderer.viewSample, before the ticks
    const [fx, fz] = [Math.sin(v.yaw), Math.cos(v.yaw)];
    assert.ok(Math.abs(Math.atan2(Math.sin(v.yaw - want), Math.cos(v.yaw - want))) < 1e-9, 'the ticks move relative to the yaw the player set');
    // the lens is behind the Pokémon for the new yaw (not still where the old one put it)
    const back = -(v.eye[0] * fx + v.eye[2] * fz);
    assert.ok(back > 2, `lens ${back.toFixed(2)} m behind along the new view`);
    const [ax, az] = chaseAim(v, 0, 0, v.aspect, flat);
    assert.ok(ax * fx + az * fz > 3, 'the aim point is in front along the new view');
    r.update(frame({}));
    const [dx, dz] = chaseAim(r, 0, 0, 16 / 9, flat);
    assert.ok(Math.abs(Math.atan2(Math.sin(r.yaw - want), Math.cos(r.yaw - want))) < 1e-9, 'the yaw the player set is the yaw drawn');
    assert.ok(Math.hypot(ax - dx, az - dz) < 0.05, `the ticks aimed ${Math.hypot(ax - dx, az - dz).toFixed(3)} m from the crosshair drawn`);
  }
});

test('culling is bounded by the fog: everything past the draw radius is exactly the fog colour, on a map of any size', () => {
  // (X1b-2: the scene's fog, render/three/view.ts; the tile stage's FOG_GLSL before)
  assert.ok(readFileSync(new URL('../src/render/three/view.ts', import.meta.url), 'utf8').includes(`const FOG_VEIL = ${FOG_VEIL};`), 'the scene closes the fog over the same veil');
  for (const [name, sk] of Object.entries(SKY)) {
    const r = chaseViewR(sk.fogFar);
    // a billboard's nearest pixel is at most VIEW_MARGIN closer than its base
    assert.ok(fogAt(r - VIEW_MARGIN, sk.fogNear, sk.fogFar, sk.fog) >= 1 - 1e-9, `${name}: not fully fogged at the draw radius`);
    // and the fog inside the old far distance is what it was (the veil only adds beyond it)
    for (const d of [sk.fogNear, (sk.fogNear + sk.fogFar) / 2, sk.fogFar]) {
      const f = Math.min(1, Math.max(0, (d - sk.fogNear) / (sk.fogFar - sk.fogNear)));
      assert.ok(Math.abs(fogAt(d, sk.fogNear, sk.fogFar, sk.fog) - f * f * sk.fog) < 1e-9, `${name}: fog at ${d} m changed`);
    }
    assert.ok(r <= CHASE_VIEW_R);
  }
});
