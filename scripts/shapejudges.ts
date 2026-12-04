// The two judges on the test ground's openings (task SH2; docs/tasks/SH2.md scope 10; docs/SHAPES.md 6.3, C4's fit
// agreement; method: G0b's scripts/g0b/judges.ts): for each opening, from a point on one side to a point on the other,
//   navmesh  is each width group routed through it (a polygon at the far point itself, and its route there no longer than
//            the straight line plus DETOUR m, or a polygon of the group within the climb of the ground at every 0.25 m of
//            the straight line: the corridor, added by SH3 because the field's distance over the open field's large
//            polygons reads several metres long on a straight walk)?
//   body     does the character controller carry each size class's capsule through, aimed at the far point, in 240 ticks
//            at 4 m/s (within 0.6 m of it in plan)?
// A dangerous disagreement: a group's navmesh routes through and one of its classes cannot pass (an enemy would plan
// through an opening its body cannot take). The safe one (a class passes, its group's navmesh does not) is reported. A
// report, never a gate: exit 1 only on a dangerous disagreement.
// usage: npx tsx scripts/shapejudges.ts
import '../tests/setup/physics';
import '../tests/setup/nav';
import { defaultRules } from '../src/rules/defaults';
import { SHAPEGROUND } from '../src/rules/maps/shapeground';
import { generateAuthored } from '../src/world/gen';
import { NavWorld } from '../src/nav/world';
import { PhysicsWorld } from '../src/physics/world';
import type { CharacterMove } from '../src/physics/controller';

const rules = defaultRules, DETOUR = 3, CLIMB = 0.6;
/** the openings of the west half (SH2) and the east half (SH3): a name, the near point and the far point (x, z), the classes the record expects
 *  through, and the height the ground under each point is found from (under an overhang: below its underside) */
const OPENINGS: [string, [number, number], [number, number], string, number][] = [
  ['the slope between its walls (3.0 m)', [-4.4, 14.5], [-9.2, 14.5], 'every class', 10],
  ['the worn stair between its walls (2.8 m)', [-9.6, 14.2], [-15.2, 14.2], 'every class', 10],
  ['the hollow\'s ramp between its cheeks (2.0 m)', [-22.6, 15.5], [-22.6, 6.4], 'every class', 10],
  ['under the overhang (2.0 m clear)', [-15.4, 0], [-18.2, 0], 'all but Extra Large', 1.5],
  // SH3's east half
  ['through the tunnel (1.4 m wide, 1.45 m clear)', [3.5, -16], [12.5, -16], 'Tiny to Medium', 1.0],
  ['under the root arch (3.70 m clear)', [13, -6.5], [13, -13.5], 'every class', 1.0],
  ['along the arch\'s crest (1.6 m wide, 4.30 m up)', [18.5, -10], [10.2, -10], 'every class (the navmesh: narrow and Large)', 5.0],
  ['under the root bridge (1.40 m clear)', [17.5, 3.5], [17.5, 12.5], 'Tiny to Medium', 1.0],
  ['over the root bridge (2.0 m wide)', [14, 8], [21, 8], 'every class', 3.0],
  ['the west terrace\'s slope between its walls (2.8 m)', [14, 18.4], [14, 11], 'every class', 3.0],
  ['the east terrace\'s slope between its walls (2.8 m)', [21, 18.4], [21, 11], 'every class', 3.0],
  ['the arch terrace\'s slope between its walls (2.8 m)', [21, -0.5], [21, -8.5], 'every class', 6.0],
];
const CLASSES: [string, number, number, number][] = [['tiny', 0.3, 0.6, 0], ['small', 0.4, 0.95, 0], ['medium', 0.46, 1.2, 0], ['large', 0.66, 1.7, 1], ['xl', 0.88, 2.4, 2]];

const M = generateAuthored(SHAPEGROUND, rules).model, N = NavWorld.build(M, rules), P = PhysicsWorld.build(M), C = rules.physics.controller;
let dangerous = 0;
try {
  for (const [name, a, b, expect, from] of OPENINGS) {
    const ya = P.bodySupportBelow(a[0], from, a[1]), yb = P.bodySupportBelow(b[0], from, b[1]), straight = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nav = N.names.map((_, g) => { const F = N.field(g, `judge-${name}-${g}`, b[0], yb, b[1], rules.nav.goalSnap); return F ? N.distance(g, F, a[0], ya, a[1], rules.nav.snap) : Infinity; });
    // through: the group has a polygon at the far point itself (the field snaps a goal up to rules.nav.goalSnap away) and
    // its route there is no longer than the straight line plus DETOUR
    const out = new Float64Array(3), here = N.names.map((_, g) => N.locate(g, b[0], yb, b[1], 0.3, out) >= 0);
    const corridor = N.names.map((_, g) => {
      for (let k = 0, n = Math.ceil(straight / 0.25); k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n, y = P.bodySupportBelow(x, from, z);
        if (N.locate(g, x, y, z, 0, out) < 0 || Math.abs(out[1] - y) > CLIMB) return false;
      }
      return true;
    });
    const navOpen = nav.map((d, g) => here[g] && (d <= straight + DETOUR || corridor[g]));
    const body = CLASSES.map(([, r, h]) => {
      const L = straight, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      const io = { x: a[0], y: ya, z: a[1], dx: 0, dy: 0, dz: 0, r, h, stepUp: rules.player.stepHeight, supported: true, onGround: true, ceiling: false, stepped: false, wx: 0, wz: 0, catchRise: 0, catchIntent: 0 } as unknown as CharacterMove;
      let vy = 0;
      for (let k = 0; k < 240 && Math.hypot(io.x - b[0], io.z - b[1]) > 0.3; k++) {
        io.dx = (4 * dx) / 60; io.dz = (4 * dz) / 60; vy = io.onGround ? 0 : vy - rules.player.gravity / 60; io.dy = vy / 60; io.supported = io.onGround;
        P.moveCharacter(io, C);
      }
      return Math.hypot(io.x - b[0], io.z - b[1]) <= 0.6;
    });
    const notes: string[] = [];
    CLASSES.forEach(([cls, , , g], i) => {
      if (navOpen[g] && !body[i]) { notes.push(`DANGEROUS: ${N.names[g]} routed through, ${cls} cannot pass`); dangerous++; }
      else if (!navOpen[g] && body[i]) notes.push(`safe: ${cls} passes, ${N.names[g]}'s navmesh does not route through`);
    });
    console.log(`${name} (the record: ${expect})`);
    console.log(`  navmesh ${N.names.map((n, g) => `${n} ${!here[g] ? 'no polygon there' : nav[g] === Infinity ? 'no route' : `${nav[g].toFixed(1)} m${navOpen[g] ? '' : ' (round)'}`}`).join(', ')}; straight ${straight.toFixed(1)} m`);
    console.log(`  body    ${CLASSES.map(([cls], i) => `${cls} ${body[i] ? 'passes' : 'stopped'}`).join(', ')}`);
    for (const n of notes) console.log(`  ${n}`);
  }
} finally { P.dispose(); N.dispose(); }
console.log(dangerous ? `judges: ${dangerous} dangerous disagreements` : 'judges: no dangerous disagreement');
process.exit(dangerous ? 1 : 0);
