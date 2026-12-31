// The third-person camera's shared maths (render/camera.ts): the arm's elevation for a pitch, the look band, the aim
// point under the crosshair and the bearings the HUD's objective arrow reads, driven by the game's 3D rig
// (render/rig3d.ts) on open ground (no probe: nothing in the way). Pure maths, no GL. Run with `npm test`.
// X1b-2 (D52): the tile game's chase rig and its tests went with it (the fixed views, its arm, clearance, deck, tilt and
// stair rules); the 3D rig's own behaviour is pinned in tests/rig3d*.test.ts, tests/camfollow.test.ts,
// tests/camlaw.test.ts, tests/freelook.test.ts and tests/viewsample.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHASE_CONFIG, RETICLE_Y, armElevation, bearingOf, chaseAim, lookPitchRange } from '../src/render/camera';
import { CAMERA } from '../src/rules/camera';
import { Rig3D, type Rig3DFrame } from '../src/render/rig3d';
import { classOutline } from '../src/render/framing';

const flat = () => 0;
/** a 1.1 m body on open ground, nothing in the way (the ideal arm) */
const frame = (o: Partial<Rig3DFrame> = {}): Rig3DFrame => ({ dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye: 0.8, height: 1.1, outline: classOutline(1.1), lookYaw: 0, lookPitch: 0, probe: null, ...o });
const settle = (r: Rig3D, f: Partial<Rig3DFrame>, secs: number) => { for (let t = 0; t < secs; t += 1 / 60) r.update(frame(f)); };
const D2R = Math.PI / 180;

test('one low framing, never a top-down one: with no input the arm rises from the view by the head\'s gap, and orbits up only as the player looks down', () => {
  const rest = armElevation(CAMERA.look.neutral, CAMERA.frame.side);
  assert.ok(rest <= 15, `arm elevation ${rest}° with no input`);
  assert.ok(CAMERA.look.neutral <= 12, `the view looks ${CAMERA.look.neutral}° below the horizon`);
  let last = -Infinity;
  for (let p = -CAMERA.look.up; p <= CAMERA.look.down; p += 1) {
    const e = armElevation(p, CAMERA.frame.side);
    assert.ok(e >= last - 1e-9 && e >= CHASE_CONFIG.elevation[0] && e < 90, `${p}°: ${e}`);
    last = e;
  }
});

test('pitch input is clamped to the absolute view limits, and moves the lens with the view', () => {
  // X1b-2: on the 3D rig (the tile ChaseRig before)
  const r = new Rig3D();
  settle(r, { lookPitch: 1 }, 0.1);
  assert.ok(r.userPitch <= lookPitchRange()[1] + 1e-9);
  assert.ok(Math.abs(r.viewPitch - CAMERA.look.down * D2R) < 1e-9, `down limit ${r.viewPitch / D2R}`);
  r.userPitch = 0;
  settle(r, { lookPitch: -1 }, 0.1);
  assert.ok(r.userPitch >= lookPitchRange()[0] - 1e-9);
  assert.ok(Math.abs(r.viewPitch + CAMERA.look.up * D2R) < 1e-9, `up limit ${r.viewPitch / D2R}`);
  // looking down raises the lens and tips the view down; looking up tips the view up
  const a = new Rig3D(), b = new Rig3D();
  a.userPitch = 12; b.userPitch = -10;
  settle(a, {}, 1); settle(b, {}, 1);
  assert.ok(a.eye[1] > b.eye[1] && a.viewPitch > b.viewPitch);
});

test('aim: 4..26 m from the Pokémon, along the camera yaw: the lens is on its axis', () => {
  for (const yaw of [0, 1, Math.PI, -2.2]) {
    const r = new Rig3D();
    r.snapTo(10, 0, -4, yaw);
    settle(r, { x: 10, z: -4 }, 3);
    const [ax, az] = chaseAim(r, 10, -4, 16 / 9, flat);
    const d = Math.hypot(ax - 10, az + 4);
    assert.ok(d >= 4 - 1e-6 && d <= 26 + 1e-6, `aim distance ${d}`);
    const ux = (ax - 10) / d, uz = (az + 4) / d;
    assert.ok(Math.abs(ux - Math.sin(r.yaw)) < 1e-6 && Math.abs(uz - Math.cos(r.yaw)) < 1e-6, 'along the camera yaw');
  }
});

test('aim: with a lens to the side of the Pokémon (the Side offset row) the shot converges on the crosshair', () => {
  // a shoulder view (X1b-2: the tile rig's settled view before; the 3D rig's low lens meets flat ground inside aim.min):
  // looking north (yaw pi) from 3.2 m behind the Pokémon at (3, 0, 2), 0.9 m to its right and 1.8 m up, 12° down
  const shoulder = 0.9, yaw = Math.PI, r = { eye: [3 + shoulder, 1.8, 2 + 3.2] as const, yaw, viewPitch: 12 * D2R, fov: CAMERA.fov * D2R, shoulderUsed: shoulder };
  const [ax, az] = chaseAim(r, 3, 2, 16 / 9, flat);
  // the ground point under the crosshair: march the same ray
  const ty = Math.tan(r.fov / 2) * (0.5 - RETICLE_Y) * 2, ang = r.viewPitch - Math.atan(ty);
  const s = r.eye[1] / Math.tan(ang), sy = Math.sin(r.yaw), cy = Math.cos(r.yaw);
  const hx = r.eye[0] + sy * s, hz = r.eye[2] + cy * s;
  // (the sideways part is eased in over the first 16 m, so a close target does not swing the shot: at this range the aim
  // point is the crosshair's ground point less (1 - along / 16) of the lens' own offset)
  const along = -(az - 2), short = r.shoulderUsed * (1 - Math.min(1, along / 16));
  assert.ok(Math.abs(Math.hypot(ax - hx, az - hz) - short) < 0.3, `aim (${ax.toFixed(1)}, ${az.toFixed(1)}) vs crosshair hit (${hx.toFixed(1)}, ${hz.toFixed(1)}), ${short.toFixed(2)} m short of it sideways`);
  assert.ok(ax > 3, 'right of the Pokémon\'s own line, where the lens is');
  // it is a small correction, not a sideways shot: under 8 degrees from the camera yaw at working range
  const dev = Math.atan2(ax - 3, -(az - 2));
  assert.ok(Math.abs(dev) < 8 * D2R, `${(dev / D2R).toFixed(1)}° off the camera yaw`);
});

test('aim stops at a hill in front instead of going through it', () => {
  // a shoulder view whose crosshair meets flat ground past the hill (X1b-2: the tile rig's settled view before; the 3D
  // rig's lens at the eye meets flat ground inside aim.min, where both aims clamp): looking north from 3.2 m behind the
  // Pokémon at the origin, 0.9 m to its right and 1.8 m up, 8° down
  const r = { eye: [0.9, 1.8, 3.2] as const, yaw: Math.PI, viewPitch: 8 * D2R, fov: CAMERA.fov * D2R };
  const hill = (_x: number, z: number) => (z < -6 ? 8 : 0);
  const [, az] = chaseAim(r, 0, 0, 16 / 9, hill);
  const [, az0] = chaseAim(r, 0, 0, 16 / 9, flat);
  assert.ok(Math.abs(az0) > 6, `the flat aim is past the hill (${az0.toFixed(2)})`);
  assert.ok(Math.abs(az) < Math.abs(az0), `the hill stops it nearer (${az.toFixed(2)} vs ${az0.toFixed(2)})`);
});

test('awareness: bearings are relative to the camera (the objective arrow, Renderer.projectEdge)', () => {
  // facing north (yaw pi): north is ahead (0), east is to the right (+pi/2), south is behind (±pi)
  assert.ok(Math.abs(bearingOf(Math.PI, 0, 0, 0, -5)[0]) < 1e-9);
  assert.ok(Math.abs(bearingOf(Math.PI, 0, 0, 5, 0)[0] - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(Math.abs(bearingOf(Math.PI, 0, 0, 0, 5)[0]) - Math.PI) < 1e-9);
  assert.ok(Math.abs(bearingOf(0, 0, 0, 0, 5)[0]) < 1e-9, 'turning the camera turns the bearing with it');
  assert.ok(Math.abs(bearingOf(Math.PI, 0, 0, 3, -4)[1] - 5) < 1e-9, 'and the distance');
});
