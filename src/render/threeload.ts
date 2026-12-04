// Loads the three.js side file and starts the 3D scene (docs/RENDER3D.md "How it loads"): only with ?render=three,
// the flag that stays off until X1a. The side file is a classic script (it also runs from file://, where module
// scripts do not), content-hashed by scripts/build.mjs like dist/physics/ and dist/nav/; it puts its factory on the
// window and the page calls it with a ThreeHost. Nothing here imports three.
import type { SimContext } from '../sim/types';
import { fromArenaMap } from '../world/adapter';
import type { ArenaMap } from '../world/tiles';
import { THREE_GLOBAL, type CreateThreeView, type ThreeHost, type ThreeSheet, type ThreeView, type ThreeWorld } from './threehost';
import { tileLamps } from './world3d/tilelamps';
import { MeshWorld } from '../sim/meshworld';
import { mapById } from '../rules/maps';
import { authoredModel } from '../world/gen';
import { presentAuthored } from '../world/gen/present';
import { HALO } from '../rules/styles/builders';
import { cuePlaces } from './world3d/present3d';
import { TopField } from './world3d/topfield';
import { devLayer } from './world3d/devlayer';
import { isArtKey } from '../rules/styles/bindings';
import { isProfileId } from '../rules/styles/profiles';
import { resolve } from '../rules/styles/resolve';
import { envelope } from '../rules/envelope';

/** a mesh world's map for the scene (task G1b, ROADMAP F147): the generated model the run plays, its style binding, its
 *  presentation record, its halo emitters as lamps and its other atmosphere emitters */
function meshThreeWorld(ctx: SimContext, W: MeshWorld, params: URLSearchParams): ThreeWorld {
  const map = mapById(ctx.rules.world.map)!;
  const e = authoredModel(map, ctx.rules);
  if (e.model !== W.model) throw new Error('threeload: the mesh world is not the authored map\'s model');
  // G1c, dev only: `art=<key>` draws the map on another binding (the concept sheet's `basin`), and the shape language the
  // scene resolves (`shapes=`) picks the dressing set, so the page and the scene read the same presentation
  const art = params.get('art'), artKey = isArtKey(art) ? art : map.style;
  if (art !== null && !isArtKey(art)) console.warn(`?art=${art}: no binding by that name`);
  const profile = params.get('profile'), language = resolve(isProfileId(profile) ? profile : 'lowpoly', artKey, { overlay: devLayer(params) }).shape.language;
  let presentation = presentAuthored(map, e, ctx.rules, language);
  // `worn=0`: the same look without worn ground (a named variable on the concept sheet)
  if (params.get('worn') === '0') presentation = { ...presentation, dressing: { ...presentation.dressing, instances: presentation.dressing.instances.filter((d) => d.archetype !== 'worn-patch') } };
  const em = presentation.dressing.emitters;
  const lamps = em.filter((q) => q.kind === 'halo').map((q) => ({ position: q.position, colour: HALO.colour, radius: q.radius, intensity: HALO.intensity }));
  const E = envelope(ctx.rules);
  return { model: W.model, artKey, lamps, presentation, atmosphere: em.filter((q) => q.kind !== 'halo'), cues: cuePlaces(W.model, presentation, TopField.of(W.model)), limits: { dressing: E.dressing, keepOut: E.camera.keepOut } };
}

/** the side file's URL, relative to the page (scripts/build.mjs, scripts/dev.mjs) */
declare const __THREE_URL__: string;

function loadScript(url: string): Promise<void> {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = url; s.async = true;
    s.onload = () => res();
    s.onerror = () => rej(new Error(`the three.js side file did not load: ${url}`));
    document.head.appendChild(s);
  });
}

/** the 3D view over the page's canvas; `sheet` reads the page renderer's sizing of each creature sheet */
export async function bootThree(under: HTMLCanvasElement, params: URLSearchParams, sheet: (id: string) => ThreeSheet | undefined): Promise<{ view: ThreeView; ms: number; url: string; world: (ctx: SimContext) => ThreeWorld }> {
  const t0 = performance.now();
  await loadScript(__THREE_URL__);
  const g = (window as unknown as Record<string, { create: CreateThreeView } | undefined>)[THREE_GLOBAL];
  if (!g) throw new Error('the three.js side file loaded but did not register');
  const canvas = document.createElement('canvas');
  canvas.id = 'scene3d';
  // above the page's canvas (which keeps the input), under the 2D overlay and the UI
  canvas.style.cssText = 'position:absolute;left:0;top:0;display:block;pointer-events:none';
  under.insertAdjacentElement('afterend', canvas);
  const cache = new WeakMap<ArenaMap, ThreeWorld>();
  const host: ThreeHost = {
    canvas, params, sheet,
    world(ctx: SimContext) {
      const m = ctx.world.map;
      let w = cache.get(m);
      if (!w && (ctx.world as unknown) instanceof MeshWorld) {
        w = meshThreeWorld(ctx, ctx.world as unknown as MeshWorld, params);
        cache.set(m, w);
      }
      if (!w) {
        const artKey = m.gen?.loc?.art ?? ctx.world.biome.id;
        w = { model: fromArenaMap(m), artKey, lamps: tileLamps(m, artKey, (x, z) => ctx.world.height(x, z)) };
        cache.set(m, w);
      }
      return w;
    },
  };
  const view = await g.create(host);
  return { view, ms: performance.now() - t0, url: __THREE_URL__, world: (ctx) => host.world(ctx) };
}
