// Pokémon in the world's light, the per-frame lists (task EA2a; rules/actorlight.ts): the contact discs under the cards
// and the page's decal list without the ovals the sun's shadow map now draws (the default since EA2a-P). No three.js:
// render/three/actorlight.ts and render/three/view.ts draw them, and tests/actorlight.test.ts reads them in Node.
import { TEXELS_PER_METRE } from '../../assets/art';
import { blobDrawn, type ActorLight } from '../../rules/actorlight';

/** an instance list (render/threehost.ts ThreeList) */
export interface List { data: Float32Array; count: number }

/** one contact disc per card the page lists (20 floats each: x y z scale | w h ax ay | uv | flash dissolve dx bias |
 *  rgb dy) where the oval is not drawn (8 floats: x y z r | opacity 0 0 0); a card fading in or out takes its disc
 *  with it */
export function contactList(A: Pick<ActorLight, 'blob' | 'contactSize'>, shadows: boolean, px: number, pz: number, lists: Iterable<List>, out: List, reach?: number): List {
  let n = 0;
  for (const l of lists) for (let i = 0; i < l.count; i++) {
    const s = i * 20, x = l.data[s], y = l.data[s + 1], z = l.data[s + 2];
    if (blobDrawn(A, shadows, x, z, px, pz, reach)) continue;
    const width = (l.data[s + 4] / TEXELS_PER_METRE) * l.data[s + 3];
    if (out.data.length < (n + 1) * 8) { const d = new Float32Array(Math.max(64, out.data.length * 2, (n + 1) * 8)); d.set(out.data); out.data = d; }
    out.data.set([x, y + 0.02, z, Math.max(0.05, width * A.contactSize), 1 - Math.min(1, l.data[s + 13]), 0, 0, 0], n * 8);
    n++;
  }
  out.count = n;
  return out;
}

/** a decal list (12 floats each: x y z r | rgba | kind th prog rot) without the blob shadows (kind 0) the sun's shadow
 *  map now draws; the list itself when every oval stays */
export function blobsFiltered(A: Pick<ActorLight, 'blob'>, shadows: boolean, px: number, pz: number, src: List | null | undefined, out: List, reach?: number): List | null | undefined {
  if (!src || A.blob === 'keep' || !shadows) return src;
  if (out.data.length < src.count * 12) out.data = new Float32Array(src.count * 12);
  let n = 0;
  for (let i = 0; i < src.count; i++) {
    const s = i * 12;
    if (src.data[s + 8] < 0.5 && !blobDrawn(A, shadows, src.data[s], src.data[s + 2], px, pz, reach)) continue;
    out.data.set(src.data.subarray(s, s + 12), n * 12);
    n++;
  }
  out.count = n;
  return out;
}
