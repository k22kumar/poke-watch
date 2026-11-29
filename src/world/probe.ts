// The validator's probe (docs/WORLDGEN3D.md Q12.2): the game's own structures, passed into the gates, so the validator
// and the game cannot disagree and src/world still imports neither src/physics nor src/nav. Implemented by
// src/nav/probe.ts (routes on the navmesh) and src/physics/probe.ts (Rapier's support and liquids); scripts/worldcheck.ts
// joins them over a run's own physics world and navmeshes.
import type { WidthGroup } from '../rules/envelope';
import type { Vec3 } from './model';

export interface Probe {
  /** the route length (m) on width group g's navmesh from feet at a to feet at b, Infinity when there is none */
  route(g: WidthGroup, a: Vec3, b: Vec3): number;
  /** the navmesh polygons of group g that have no route to `home` (a pit: Q21.3), as a sample point each */
  noReturn(g: WidthGroup, home: Vec3): Vec3[];
  /** what a body at (x, y, z) stands or lands on (liquids at their surface), -Infinity over open air */
  support(x: number, y: number, z: number): number;
  /** the liquid at the point (0: none) */
  liquid(x: number, y: number, z: number): number;
}
