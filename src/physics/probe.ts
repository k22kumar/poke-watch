// The physics half of the validator's probe (docs/WORLDGEN3D.md Q12.2; src/world/probe.ts): what stops a body, from the
// map's own Rapier world.
import type { PhysicsWorld } from './world';
import type { Probe } from '../world/probe';

export function physicsProbe(P: PhysicsWorld): Pick<Probe, 'support' | 'liquid'> {
  return {
    support: (x, y, z) => P.bodySupportBelow(x, y, z),
    liquid: (x, y, z) => P.liquidAt(x, y, z),
  };
}
