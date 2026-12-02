// The dev experiment layer (WORLDGEN3D Q18.4a; docs/RENDER3D.md "Dev parameters"): URL overrides on the resolved
// style, dev only. The 3D scene and scripts/toplint.ts read variants through this one parser. No three.
import { MATERIAL_ROLES } from '../../rules/materialroles';
import type { LookLayer } from '../../rules/styles/resolve';
import { RENDER_ROLES } from '../../rules/styles/bindings';
import { isShapeLanguage, type ShapeLanguage } from '../../rules/styles/profiles';

/** the overlay a page URL asks for, or undefined when it asks for none */
export function devLayer(q: URLSearchParams): LookLayer | undefined {
  const num = (k: string) => (q.has(k) ? Number(q.get(k)) : undefined);
  const L: LookLayer = {};
  if (q.has('ink')) L.ink = { weight: num('ink')! };
  if (q.has('bloom') || q.has('bloomres')) L.bloom = { ...(q.has('bloom') ? { strength: num('bloom')! } : {}), ...(q.has('bloomres') ? { resolution: num('bloomres')! } : {}) };
  const paint: LookLayer['paint'] = {};
  if (q.has('edge')) paint.edgeLight = num('edge');
  if (q.has('facet')) paint.facetTone = num('facet');
  if (q.has('vgrad')) paint.verticalGradient = num('vgrad');
  if (q.has('strata')) paint.strata = num('strata');
  if (Object.keys(paint).length) L.paint = paint;
  if (q.has('bands') || q.has('inkshare')) {
    const ramp = q.has('bands') ? { ramp: { bands: num('bands')!, soft: num('soft') ?? 0.15 } } : {};
    const ink = q.has('inkshare') ? { ink: num('inkshare')! } : {};
    L.roles = Object.fromEntries([...MATERIAL_ROLES, ...RENDER_ROLES].map((r) => [r, { ...ramp, ...ink }]));
  }
  if (q.has('grade')) {
    const [lift, gamma, gain, sat] = q.get('grade')!.split(',').map(Number);
    L.grade = { lift: [lift, lift, lift], gamma: [gamma, gamma, gamma], gain: [gain, gain, gain], saturation: sat };
  }
  // the shape block (G1b's shape sheet): chamfer=<m>, irr=<0..1>, strokes=<per m²>
  const shape: LookLayer['shape'] = {};
  if (q.has('chamfer')) shape.chamfer = num('chamfer');
  if (q.has('irr')) shape.irregularity = num('irr');
  if (q.has('strokes')) shape.strokeDensity = num('strokes');
  // G1c: the shape language (the concept sheet's c-shape and d-concept): shapes=concept
  if (isShapeLanguage(q.get('shapes'))) shape.language = q.get('shapes') as ShapeLanguage;
  if (Object.keys(shape).length) L.shape = shape;
  // G1c: the liquids' opacity (the owner's 0.78 is the profile's; the sheet shows the art's water): wopacity=<0..1>
  if (q.has('wopacity')) L.liquid = { opacity: num('wopacity')! };
  if (q.has('key')) L.keyShare = num('key');
  if (q.has('amb')) L.ambientShare = num('amb');
  return Object.keys(L).length ? L : undefined;
}
