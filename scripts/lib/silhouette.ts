// A species' sprite outline in Node, for the headless camera diagnostics and tests (scripts/camframe.ts,
// scripts/camstats.ts, tests/camframe.test.ts). The browser measures the decoded atlas at load (assets/pack.ts buildArt);
// this decodes the same atlas from art.json with the dependency-free PNG codec and runs the same measurement
// (assets/measure.ts silhouetteOf) and the same visible-size rule (rules/sizing.ts speciesSizing), so the rig is framed
// from the same numbers in both places. Nothing here ships in the game.
import fs from 'node:fs';
import { TEXELS_PER_METRE, type AnimState, type Clip, type FrameRect, type Silhouette } from '../../src/assets/art';
import { resolveClips, type SourceAnim } from '../../src/assets/clips';
import { neutralExtent, overlayReach, silhouetteOf } from '../../src/assets/measure';
import { cardOf, outlineOf, type CardBounds, type Outline } from '../../src/render/framing';
import { bodyOf, speciesSizing } from '../../src/rules/sizing';
import { SPECIES_BY_ID } from '../../src/rules/species';
import { decodePng } from './png.mjs';
import { FRAME_GIANTS } from './giants';

type PackArt = { atlas: string; anims: Record<string, { frames: number[][][]; durations: number[]; hit?: number }> };
let bundle: Record<string, { art: PackArt }> | null = null;
const art = () => (bundle ??= (JSON.parse(fs.readFileSync(new URL('../../src/content/art.json', import.meta.url), 'utf8')) as { species: Record<string, { art: PackArt }> }).species);

/** add art for species this process alone knows (scripts/sizegiants.ts --pack: the capture-only giants), so their
 *  outline is measured exactly as the roster's is */
export function registerArt(species: Record<string, { art: PackArt }>): void {
  Object.assign(art(), species);
  for (const id of Object.keys(species)) cache.delete(id);
}

export interface SpriteOutline {
  id: string;
  clips: Record<AnimState, Clip>;
  silhouette: Silhouette;
  /** the multiplier the renderer draws the sprite with (SpeciesSizing.scale × the authored encounter scale) */
  scale: number;
  /** what the rig is told (render/chaseinput.ts ChaseSubject.outline) */
  outline: Outline;
}
const cache = new Map<string, SpriteOutline | null>();
/** each measured species' decoded atlas (frameAlpha reads it) */
const atlases = new Map<string, { w: number; data: Uint8Array }>();

/** A drawn frame's alpha, row-major from its top-left (`w` × `h` texels), with its anchor (texels from the top-left): the
 *  texels the card shader samples for that frame (render/three/billboard.ts). Null when the species has no art or the
 *  clip has no such frame (task TW2-P, scripts/cardclip.ts) */
export function frameAlpha(id: string, clip: AnimState, row: number, frame = 0): { w: number; h: number; ax: number; ay: number; alpha: Uint8Array } | null {
  const f = framePixels(id, clip, row, frame);
  if (!f) return null;
  const alpha = new Uint8Array(f.w * f.h);
  for (let k = 0; k < alpha.length; k++) alpha[k] = f.px[k * 4 + 3];
  return { w: f.w, h: f.h, ax: f.ax, ay: f.ay, alpha };
}
/** the opacity (0-255) of a species' atlas at an atlas texel; null when it has no art */
export function spriteAlpha(id: string): ((x: number, y: number) => number) | null {
  const A = spriteOutline(id) && atlases.get(id);
  return A ? (x, y) => A.data[(y * A.w + x) * 4 + 3] : null;
}
/** the same frame in colour (RGBA) */
export function framePixels(id: string, clip: AnimState, row: number, frame = 0): { w: number; h: number; ax: number; ay: number; px: Uint8Array } | null {
  const o = spriteOutline(id), A = atlases.get(id);
  const f = o && A ? o.clips[clip].frames[row]?.[frame] : undefined;
  if (!f || !A) return null;
  const px = new Uint8Array(f.w * f.h * 4);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w * 4; x++) px[y * f.w * 4 + x] = A.data[((f.y + y) * A.w + f.x) * 4 + x];
  return { w: f.w, h: f.h, ax: f.ax, ay: f.ay, px };
}

/** the species that have art and a size class (no authored encounter scale): the roster the framing is checked on */
export function framedSpecies(): string[] {
  return Object.keys(art()).filter((id) => SPECIES_BY_ID[id] && !bodyOf(SPECIES_BY_ID[id]).authored);
}

/** the measured outline of a species' sprite set, or null when it has no art */
export function spriteOutline(id: string): SpriteOutline | null {
  const hit = cache.get(id);
  if (hit !== undefined) return hit;
  const a = art()[id]?.art, sp = SPECIES_BY_ID[id];
  // a capture-only giant with no art here: its measured numbers from the fixture (scripts/lib/giants.ts)
  if ((!a || !sp) && FRAME_GIANTS[id]) { const g = FRAME_GIANTS[id].sprite as unknown as SpriteOutline; cache.set(id, g); return g; }
  if (!a || !sp) { cache.set(id, null); return null; }
  const src: Record<string, SourceAnim> = {};
  for (const [name, an] of Object.entries(a.anims)) {
    src[name] = { frames: an.frames.map((row) => row.map(([x, y, w, h, ax, ay]): FrameRect => ({ x, y, w, h, ax, ay }))), durations: an.durations.map((d) => d / 60), hit: an.hit };
  }
  const { clips } = resolveClips(src);
  const png = decodePng(Buffer.from(a.atlas.slice(a.atlas.indexOf(',') + 1), 'base64')), pw = png.width, pd = png.data;
  atlases.set(id, { w: pw, data: pd });
  const silhouette = silhouetteOf(clips, (x, y) => pd[(y * pw + x) * 4 + 3]);
  // the same pixels assets/pack.ts reads with getImageData(f.x, f.y, f.w, f.h)
  const f = clips.idle.frames[0][0], rgba = new Uint8Array(f.w * f.h * 4);
  for (let y = 0; y < f.h; y++) rgba.set(pd.subarray(((f.y + y) * pw + f.x) * 4, ((f.y + y) * pw + f.x + f.w) * 4), y * f.w * 4);
  const { heightPx, widthPx } = neutralExtent(rgba, f);
  const scale = speciesSizing(sp, heightPx / TEXELS_PER_METRE, widthPx / TEXELS_PER_METRE).scale * (sp.scale ?? 1);
  const out: SpriteOutline = { id, clips, silhouette, scale, outline: outlineOf(silhouette, scale) };
  cache.set(id, out);
  return out;
}

/** the gameplay clips the player's own sprite shows (the framing reserves room for all of them) */
export const PLAY_CLIPS: AnimState[] = ['idle', 'walk', 'attack', 'shoot', 'charge', 'hurt'];

/** every distinct drawn frame of the gameplay clips as a card (metres, the procedural offset at its furthest right and up) */
export function playFrames(o: SpriteOutline): { clip: AnimState; row: number; frame: number; card: CardBounds }[] {
  const out: { clip: AnimState; row: number; frame: number; card: CardBounds }[] = [];
  for (const clip of PLAY_CLIPS) {
    const ov = overlayReach(o.clips[clip]), rows = o.silhouette.frames[clip];
    for (let row = 0; row < rows.length; row++) for (let frame = 0; frame < rows[row].length; frame++) {
      const b = rows[row][frame];
      if (b) out.push({ clip, row, frame, card: cardOf(b, o.scale, ov.x, ov.y) });
    }
  }
  return out;
}
