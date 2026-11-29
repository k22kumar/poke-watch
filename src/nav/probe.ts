// The navigation half of the validator's probe (docs/WORLDGEN3D.md Q12.2; src/world/probe.ts): routes on a map's own
// navmeshes (the run's NavWorld, with its drop links, so a body that walks off a ledge has its way back).
import type { NavWorld } from './world';
import type { Rules } from '../rules/defaults';
import type { WidthGroup } from '../rules/envelope';
import type { Probe } from '../world/probe';
import type { Vec3 } from '../world/model';

const G: Record<WidthGroup, number> = { narrow: 0, large: 1, xl: 2 };

export function navProbe(N: NavWorld, rules: Rules): Pick<Probe, 'route' | 'noReturn'> {
  const R = rules.nav;
  let key = 0;
  return {
    route(g, a, b) {
      const F = N.field(G[g], `probe-${key++}`, b[0], b[1], b[2], R.goalSnap);
      return F ? N.distance(G[g], F, a[0], a[1], a[2], R.snap) : Infinity;
    },
    noReturn(g, home) {
      const gi = G[g], F = N.field(gi, `probe-${key++}`, home[0], home[1], home[2], R.goalSnap), Gr = N.graphs[gi], out: Vec3[] = [];
      for (let p = 0; p < Gr.n; p++) {
        if (F && F.cost[p] < Infinity) continue;
        let x = 0, y = 0, z = 0;
        const v0 = Gr.vOff[p], v1 = Gr.vOff[p + 1];
        for (let v = v0; v < v1; v++) { x += Gr.vx[v]; y += Gr.vy[v]; z += Gr.vz[v]; }
        const n = v1 - v0;
        out.push([x / n, y / n, z / n]);
      }
      return out;
    },
  };
}
