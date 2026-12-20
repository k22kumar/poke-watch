// The picture rule's measure (task TW2-P, docs/tasks/TW2-P.md Stage 0; docs/research/sprite-body-mismatch.md "Step 5:
// Validation plan"). A report, never a gate. For each Pokémon, site, camera distance, camera yaw (a full turn) and
// facing row, the opaque texels of the idle frame are placed where the card shader draws them (render/framing.ts
// cardPoint, its CPU twin) and each is tested against the world with the physics world's segment query (what the
// world's colliders hide, a stand-in for the drawn world's depth):
//   reference  the owner's rule (research Step 1.1 item 3): a texel is hidden exactly when the line from the lens to the
//              body point at the same height, at the same sideways offset clamped to the body's width, is blocked; the
//              height is clamped to the body's (from `EPS` above the feet to its class height)
//   axis       the card at its axis (before task TW1)
//   tw1        task TW1's rule (FRAMING.cardDepth): every texel pulled toward the lens by the footprint, at most half
//              the distance (the shipped rule)
//   cyl        Stage 1a: inside the body's width the pull is the front of the body's cylinder, sqrt(r² − s²); outside,
//              TW1's
//   w1         Stage 1b, the shipped picture rule (research W1; render/three/billboard.ts pictureRule, PICTURE.cardRule):
//              inside the body's rectangle, the cylinder's front; outside it, the occlusion of the body's edge or top
//              point at the same height and offset, read `edgePixels` inside the edge (at 1080p, the rig's 64° view);
//              hidden only where the world stands more than `tolerance` nearer; the rows below the feet keep TW1's
//              depth (PICTURE.cardRule.feet off, the shipped default)
//   w1f        the same with the feet switch on: the rows below the feet take the rule too
// slice = opaque texels hidden while their reference is visible; leak = visible while the reference is hidden; each as
// a share of the card's opaque texels, one share per pose; printed as p50 / p95 / p99 / max over the poses of a site
// and distance. `grazing`: at a wall site, the poses whose view runs within 30° of the wall's face (60–90° from its
// normal) with the lens on the body's side (the research's case A; the brief's stop line: 10 m).
// usage: npx tsx scripts/cardclip.ts [--species a,b,…|--roster] [--yaw 15] [--site name,…] [--stride n]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { PROTOTYPE } from '../src/rules/heroes';
import { DEFAULT_SPECIES, VARIANTS, measureCards, quantile, type Tally } from './lib/cardclip';

const argv = process.argv.slice(2);
const opt = (k: string, d: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const tallies = measureCards({
  species: argv.includes('--roster') ? [...PROTOTYPE] : opt('--species', DEFAULT_SPECIES.join(',')).split(','),
  yaw: Number(opt('--yaw', '15')), stride: Number(opt('--stride', '0')), sites: opt('--site', '').split(',').filter(Boolean),
  rule: process.env.CARDCLIP_EDGEPX ? { edgePixels: Number(process.env.CARDCLIP_EDGEPX) } : {},
  log: (l) => console.log(l),
});
const pc = (v: number) => (Number.isNaN(v) ? '   -' : `${(100 * v).toFixed(1).padStart(5)}`);
const cells = (arr: number[]) => { const s = [...arr].sort((u, w) => u - w); return `${pc(quantile(s, 0.5))}${pc(quantile(s, 0.95))}${pc(quantile(s, 0.99))}${pc(s[s.length - 1])}  `; };
for (const [what, pick] of [['slice (every texel)', (t: Tally) => t.slice], ['slice above the feet (texels drawn below the feet left out: the ground in front of a standing body)', (t: Tally) => t.above], ['leak', (t: Tally) => t.leak]] as const) {
  console.log(`\n== ${what}: % of the card's opaque texels per pose, p50 / p95 / p99 / max over the poses`);
  console.log(`${'site | distance'.padEnd(30)} ${'poses'.padStart(6)}  ${VARIANTS.map((v) => v.padEnd(22)).join('')}`);
  for (const [key, t] of tallies) console.log(`${key.padEnd(30)} ${String(t.axis.slice.length).padStart(6)}  ${VARIANTS.map((v) => cells(pick(t[v]))).join('')}`);
}
