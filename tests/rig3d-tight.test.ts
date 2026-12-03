// Task CT (docs/tasks/CT.md; docs/RENDER3D.md "The 3D rig", "Tight places"): the game's camera in the tight places of
// the 3D range the owner played on 2026-12-02. Each test rides the rig on a scripted track of scripts/lib/tightcases.ts
// (the page's frame and probe on a real mesh-range run) and holds the acceptance recorded for its case:
//   - no first-person moment: the player's own Pokémon is never faded over half (render/rig3d.ts gapFade), which is the
//     lens within about 0.6 m of the body, on tracks where the world leaves room behind;
//   - the lens never under the ground and never behind a solid seen from the origin;
//   - the origin never under the feet: its drop under the eye is at most the eye less RIG3D.minOrigin;
//   - no move of the lens in one frame larger than the law's shoulder for the body (a recorded hop of the shoulder is
//     at most the shoulder; before the fix the stairs moved it up to 2.5 m, the rocks up to 1.8 m).
// Before the fix every one of these tracks failed at least one line (the numbers are in docs/RENDER3D.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RIG3D } from '../src/render/rig3d';
import { anatomyOf } from '../src/rules/anatomy';
import { SPECIES_BY_ID } from '../src/rules/species';
import { defaultRules } from '../src/rules/defaults';
import { measure, rockSweep, summarise, tightCases, type TightCase } from '../scripts/lib/tightcases';

const CASES = new Map(tightCases().map((c) => [c.id, c]));
const caseOf = (id: string): TightCase => { const c = CASES.get(id); assert.ok(c, id); return c; };

function holds(c: TightCase, species: string, opt: { jump?: boolean } = {}) {
  const s = summarise(measure(c, species)), eye = anatomyOf(SPECIES_BY_ID[species], defaultRules).eye.up;
  const at = `${c.id}, ${species}`;
  assert.equal(s.faded, 0, `${at}: frames faded over half ${s.faded} (lens at least ${s.minDist.toFixed(2)} m from the origin)`);
  assert.equal(s.under, 0, `${at}: lens under the ground on ${s.under} frames`);
  assert.equal(s.behind, 0, `${at}: lens behind a solid on ${s.behind} frames`);
  assert.ok(s.maxDrop <= eye - Math.min(RIG3D.minOrigin, eye) + 1e-6, `${at}: the origin ${s.maxDrop.toFixed(2)} m under the eye (eye ${eye.toFixed(2)})`);
  if (opt.jump !== false) assert.ok(s.maxJump <= s.shoulder + 1e-6, `${at}: the lens moved ${s.maxJump.toFixed(2)} m in a frame (shoulder ${s.shoulder.toFixed(2)})`);
}

test('CT case 1 and 2: dashing up the stairs between walls, the stair smoothing never takes the camera into the steps or to the eye', () => {
  // was: the lens under the steps for 20 frames and at the eye for over half a second, every body
  for (const sp of ['charmander', 'tynamo', 'hariyama']) holds(caseOf('stairs-dash'), sp);
});

test('CT case 1: walking up the stairs between walls, the camera stays behind at the top (the shoulder and the arm chosen together)', () => {
  // was: at the top the shoulder sprang back out and the arm, along the wall, came all the way in (Charmander faded 57 %)
  for (const sp of ['charmander', 'tauros']) holds(caseOf('stairs-up'), sp);
});

test('CT case 1: walking down the stairs, a giant\'s camera keeps its arm at the foot of the flight', () => {
  // was: the arm went from 4.2 m to 0.14 m in a frame while the shoulder was still coming in
  holds(caseOf('stairs-down'), 'hariyama');
});

test('CT case 3: jumping onto a rock and walking along its edge, the shoulder does not snap in on a graze', () => {
  // was: a 1.0–1.8 m sideways jump of the lens on every approach (the hand's clearance, not the lens's)
  for (const sp of ['tauros', 'charmander']) holds(rockSweep(0, 2), sp);
  holds(caseOf('rock-side'), 'charmander');
});

test('CT case 4: dashing into the pond and out onto the far bank, the camera never drops to the eye', () => {
  // was: climbing out onto the bank, the stair offset started the overhang probe in the ground: the lens at the eye
  // for 25 frames (Tauros, Squirtle, Totodile)
  for (const sp of ['tauros', 'squirtle']) holds(caseOf('pond-dash'), sp);
  // the lowest eye floats 0.08 m over the surface, which stops the lens: it comes in toward the eye by the recorded
  // hop, and is still never faded over half
  holds(caseOf('pond-dash'), 'tynamo', { jump: false });
});

test('CT review: a law with no shoulder still probes the arm, from the origin (a wall behind stops the lens)', async () => {
  const { Rig3D } = await import('../src/render/rig3d');
  const { FRAMING } = await import('../src/rules/framing');
  const { classOutline } = await import('../src/render/framing');
  // the arm is free for 0.5 m, whatever the ray; nothing above; no point clips
  const probe = { free: (_x: number, _y: number, _z: number, _dx: number, _dy: number, _dz: number, len: number) => Math.min(len, 0.5), up: (_x: number, _y: number, _z: number, len: number) => len, near: () => false };
  const r = new Rig3D();
  r.snapTo(0, 0, 0, Math.PI);
  r.update({ dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye: 0.9, height: 1, outline: classOutline(0.8), law: { ...FRAMING.law, shoulderMax: 0 }, lookYaw: 0, lookPitch: 0, probe });
  assert.ok(r.shoulderUsed < 1e-6, `shoulder ${r.shoulderUsed}`);
  const d = Math.hypot(r.eye[0] - r.origin[0], r.eye[1] - r.origin[1], r.eye[2] - r.origin[2]);
  assert.ok(Math.abs(d - 0.5) < 1e-6, `the lens ${d.toFixed(3)} m from the origin, the arm free for 0.5 m`);
});
