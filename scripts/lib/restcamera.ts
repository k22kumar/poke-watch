// The game's camera at rest on open ground, for the tools that measure a space by the arm it needs (scripts/camprobe.ts,
// shapecam.ts, lib/cardclip.ts): the shipped rig itself (render/rig3d.ts), so no tool holds a copy of its rule.
import { Rig3D } from '../../src/render/rig3d';
import { shippedCamera } from '../../src/rules/camera';
import { classOutline, type Outline } from '../../src/render/framing';
import { defaultRules } from '../../src/rules/defaults';

/** how far behind a body `height` m tall the camera stands (m); without a measured outline, the size class's */
export function followBack(height: number, outline?: Outline): number {
  const xl = defaultRules.size.classes.at(-1)!, rig = new Rig3D();
  rig.x = shippedCamera();
  rig.update({ dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye: 0.8 * height, height, outline: outline ?? classOutline((height * xl.visual) / xl.height), lookYaw: 0, lookPitch: 0, probe: null });
  return rig.backWant;
}
