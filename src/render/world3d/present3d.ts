// The presentation record as builder parts (task G1b): every skin through its builder, the dressing and the backdrop,
// tall grass over each concealment volume, and a plate at each inactive station. Also where each plate goes, which the
// page's station message reads too (one placement for the plate and the message). Pure arrays, no three.
import type { ShapeBlock } from '../../rules/styles/profiles';
import { footprintBox, type WorldModel, type Vec3 } from '../../world/model';
import type { Presentation, Skin, StationCue } from '../../world/presentation';
import { GeoSink, buildDressing, buildPlate, buildSkin, buildTallGrass, type BuildCtx, type Part } from './builders';
import type { TopField } from './topfield';
import { partJoins } from './joins';
import { STATION_CUES, stationLabel } from '../../rules/stationcues';
import { wearAt } from '../../rules/styles/concept';

/** where an inactive station's plate stands: on its marker, or, for a station a walker cannot reach (a pool tier, a
 *  shelf, a pen) or one under a liquid, on the walkable ground just outside it toward the spawn */
export interface CuePlace { cue: StationCue; at: Vec3; facing: [number, number] }

export function cuePlaces(model: WorldModel, P: Presentation, field: TopField): CuePlace[] {
  const sp = model.markers.find((m) => m.kind === 'spawn')!.position;
  const liquids = model.volumes.filter((v) => v.kind === 'liquid');
  const inLiquid = (x: number, z: number) => liquids.some((v) => x >= v.box.min[0] - 0.5 && x <= v.box.max[0] + 0.5 && z >= v.box.min[2] - 0.5 && z <= v.box.max[2] + 0.5);
  const out: CuePlace[] = [];
  for (const c of P.stations) {
    if (c.state !== 'inactive' || !c.cue) continue;
    let [x, , z] = c.position;
    const space = model.spaces.find((s) => s.id === c.space);
    const sb = space ? footprintBox(space.footprint) : null;
    const inSpace = (px: number, pz: number) => !!sb && px > sb[0] - 0.5 && px < sb[2] + 0.5 && pz > sb[1] - 0.5 && pz < sb[3] + 0.5;
    const out0 = inLiquid(x, z) || (!c.reachable && c.ownsSpace && inSpace(x, z));
    if (out0) {
      const dx = sp[0] - x, dz = sp[2] - z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      let k = 0;
      while (k < 400 && (inLiquid(x, z) || (c.ownsSpace && inSpace(x, z)) || !Number.isFinite(field.at(x, z)))) { x += ux * 0.25; z += uz * 0.25; k++; }
      x += ux * 1.4; z += uz * 1.4;
    }
    const y = Number.isFinite(field.at(x, z)) ? field.at(x, z) : c.position[1];
    const fx = x - sp[0], fz = z - sp[2];
    out.push({ cue: c, at: [x, y, z], facing: Math.hypot(fx, fz) > 1e-6 ? [fx, fz] : [0, -1] });
  }
  return out;
}

/** the inactive station whose plate is nearest (x, z) within `radius` m in plan (or inside its own space), or null: the
 *  station message the page shows (owner's answer 2) */
export function cueNear(places: CuePlace[], model: WorldModel, x: number, z: number, radius: number): { name: string; label: string; reason: string; cue: string } | null {
  let best: CuePlace | null = null, bd = radius;
  for (const p of places) {
    const d = Math.hypot(p.at[0] - x, p.at[2] - z);
    const sp = p.cue.ownsSpace ? model.spaces.find((s) => s.id === p.cue.space) : undefined;
    const b = sp ? footprintBox(sp.footprint) : null;
    const inside = !!b && x > b[0] && x < b[2] && z > b[1] && z < b[3];
    if (d < bd || (inside && !best)) { best = p; bd = Math.min(d, bd); }
  }
  if (!best) return null;
  return { name: best.cue.name, label: stationLabel(best.cue.name), reason: STATION_CUES[best.cue.cue!].reason, cue: best.cue.cue! };
}

/** the spaces whose surfaces are muted: an inactive station's own space */
export const mutedSpaces = (P: Presentation): Set<string> => new Set(P.stations.filter((c) => c.state === 'inactive' && c.ownsSpace).map((c) => c.space));

/** SH4: the builder parts of some skins alone (a shape object's own node: its parts, and the joins between them), with no
 *  dressing, tall grass or plates */
export function skinParts(model: WorldModel, skins: readonly Skin[], shape: ShapeBlock, field: TopField, topTreatment?: BuildCtx['topTreatment']): Part[] {
  const G = new GeoSink(), joins = skins.some((s) => s.kind === 'part') ? partJoins([...skins]).faces : undefined;
  const C: BuildCtx = { shape, field, muted: new Set(), wear: (x, z) => wearAt(model.markers, x, z), ...(topTreatment ? { topTreatment } : {}), ...(joins ? { joins } : {}) };
  for (const s of skins) buildSkin(G, s, C);
  return [...G.parts.values()];
}

/** every builder part of a presentation; `G` reports the builders' triangle counts */
export function presentationParts(model: WorldModel, P: Presentation, shape: ShapeBlock, field: TopField, G = new GeoSink(), topTreatment?: BuildCtx['topTreatment']): Part[] {
  const muted = mutedSpaces(P);
  // G1c: the wear field over the map's markers (wear marks stand near its sources and nowhere else)
  // SF: the joins between shape parts, once for the map (none on a map without parts)
  const joins = P.skins.some((s) => s.kind === 'part') ? partJoins(P.skins).faces : undefined;
  const C: BuildCtx = { shape, field, muted, wear: (x, z) => wearAt(model.markers, x, z), ...(topTreatment ? { topTreatment } : {}), ...(joins ? { joins } : {}) };
  for (const s of P.skins) buildSkin(G, s, C);
  for (const d of P.dressing.instances) buildDressing(G, d, C, false);
  for (const d of P.dressing.backdrop) buildDressing(G, d, C, true);
  model.volumes.forEach((v, i) => { if (v.kind === 'concealment') buildTallGrass(G, { min: [...v.box.min], max: [...v.box.max] }, `${model.meta.id}:${i}`); });
  for (const p of cuePlaces(model, P, field)) buildPlate(G, p.at, p.facing, p.cue.cue!);
  return [...G.parts.values()];
}
