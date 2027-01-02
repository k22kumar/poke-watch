// The visible extent of a sprite's neutral reference pose (the front-facing idle frame): what rules/sizing.ts scales
// against. Pure (no DOM), so the browser loader (assets/pack.ts) and the Node camera diagnostics measure the same pixels
// the same way.
import { ANIM_STATES, BODY_CLIPS, CROWN_HALF, OVERLAY, REAR_ROWS, clipLength, hitTime, type AnimState, type Clip, type FrameBounds, type FrameRect, type Silhouette } from './art';

/** `rgba`: the frame's own pixels (f.w x f.h, RGBA8, rows top-down). Height runs from the first opaque row down to the
 *  frame's anchor (its feet), at least 8 texels; width counts the opaque columns. */
export function neutralExtent(rgba: ArrayLike<number>, f: FrameRect): { heightPx: number; widthPx: number } {
  let top = f.ay;
  for (let y = 0; y < f.h && top === f.ay; y++) for (let x = 0; x < f.w; x++) if (rgba[(y * f.w + x) * 4 + 3] > 0) { top = y; break; }
  const heightPx = Math.max(8, f.ay - top);
  let x0 = f.w, x1 = -1;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (rgba[(y * f.w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  const widthPx = x1 >= x0 ? x1 - x0 + 1 : heightPx;
  return { heightPx, widthPx };
}

/** the alpha at which the creature shader keeps a texel (render/renderer.ts CREATURE_FS: `c.a < 0.5` is discarded) */
const OPAQUE = 128;

/** The opaque extent of a frame around its anchor (texels). `alpha(x, y)`: the atlas's alpha (0-255) at an atlas texel.
 *  Null for a frame with no opaque texel */
function frameBounds(alpha: (x: number, y: number) => number, f: FrameRect): FrameBounds | null {
  let x0 = f.w, x1 = -1, y0 = f.h, y1 = -1;
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (alpha(f.x + x, f.y + y) >= OPAQUE) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { l: f.ax - x0, r: x1 + 1 - f.ax, t: f.ay - y0, b: y1 + 1 - f.ay };
}

/** how far a clip's procedural overlay can move its frames (m): sideways (either way) and up */
export function overlayReach(c: Clip): { x: number; y: number } {
  return c.overlay === 'lunge' ? { x: OVERLAY.lunge, y: OVERLAY.lunge * OVERLAY.lungeLift } : c.overlay === 'bob' ? { x: 0, y: OVERLAY.bob } : { x: 0, y: 0 };
}

/** Silhouette.crown: the quantiles of the column tops round the middle of the body, seen from behind */
function crownOf(clips: Record<AnimState, Clip>, frames: Silhouette['frames'], alpha: (x: number, y: number) => number): number[] | undefined {
  const F: { f: FrameRect; b: FrameBounds }[] = [];
  for (const st of BODY_CLIPS) for (const r of REAR_ROWS) {
    const row = clips[st].frames[r] ? r : 0;
    clips[st].frames[row]?.forEach((f, i) => { const b = frames[st][row][i]; if (b) F.push({ f, b }); });
  }
  if (!F.length) return undefined;
  const widths = F.map(({ b }) => b.l + b.r).sort((a, b) => a - b), half = Math.max(1, CROWN_HALF * widths[widths.length >> 1]), tops: number[] = [];
  for (const { f, b } of F) for (let x = Math.max(0, f.ax - b.l); x < Math.min(f.w, f.ax + b.r); x++) {
    if (Math.abs(x + 0.5 - f.ax) > half) continue;
    // the first opaque texel from the top; a column with none (a gap in the middle of a body) counts as the ground
    let y = f.ay - b.t;
    while (y < f.ay && alpha(f.x + x, f.y + y) < OPAQUE) y++;
    tops.push(f.ay - y);
  }
  if (!tops.length) return undefined;
  tops.sort((a, b) => a - b);
  return Array.from({ length: 11 }, (_, i) => tops[Math.round((i / 10) * (tops.length - 1))]);
}

/** Silhouette.poses: in every frame, how high each column round the middle of the body reaches (the same columns the crown is measured in,
 *  at least two to each side), with the frames' times */
function posesOf(clips: Record<AnimState, Clip>, frames: Silhouette['frames'], alpha: (x: number, y: number) => number): NonNullable<Silhouette['poses']> {
  const widths = BODY_CLIPS.flatMap((st) => REAR_ROWS.flatMap((r) => (frames[st][r] ?? frames[st][0] ?? []).flatMap((b) => (b ? [b.l + b.r] : [])))).sort((a, b) => a - b);
  const n = Math.max(2, Math.ceil(CROWN_HALF * (widths[widths.length >> 1] ?? 0))), known = new Map<FrameBounds, number[]>();
  const topsOf = (f: FrameRect, b: FrameBounds | null): number[] => {
    let t = b ? known.get(b) : undefined;
    if (!t) {
      t = Array.from({ length: 2 * n }, (_, i) => {
        const x = f.ax - n + i;
        if (!b || x < 0 || x >= f.w) return f.ay - f.h;
        let y = f.ay - b.t;
        while (y < f.h && alpha(f.x + x, f.y + y) < OPAQUE) y++;
        return f.ay - y;
      });
      if (b) known.set(b, t);
    }
    return t;
  };
  return Object.fromEntries(ANIM_STATES.map((st) => {
    const c = clips[st];
    return [st, { seconds: c.durations.slice(), hit: Math.min(hitTime(c), clipLength(c)), loops: c.loop, up: overlayReach(c).y, tops: c.frames.map((row, r) => row.map((f, i) => topsOf(f, frames[st][r][i]))) }];
  })) as unknown as NonNullable<Silhouette['poses']>;
}

/** The outline of a sprite set: every frame's opaque bounds, the ordinary body (idle + walk, all rows), the
 *  crown and how the middle of the body moves (see Silhouette). Pure: the browser loader and the Node diagnostics measure the same
 *  texels the same way */
export function silhouetteOf(clips: Record<AnimState, Clip>, alpha: (x: number, y: number) => number): Silhouette {
  const seen = new Map<string, FrameBounds | null>();
  const of = (f: FrameRect) => {
    const k = `${f.x},${f.y},${f.w},${f.h},${f.ax},${f.ay}`;
    let b = seen.get(k);
    if (b === undefined) seen.set(k, (b = frameBounds(alpha, f)));
    return b;
  };
  const frames = {} as Silhouette['frames'];
  for (const st of ANIM_STATES) frames[st] = clips[st].frames.map((row) => row.map(of));
  const body: FrameBounds = { l: 0, r: 0, t: 0, b: 0 }, bodyOver = { x: 0, y: 0 };
  for (const st of BODY_CLIPS) {
    const o = overlayReach(clips[st]);
    bodyOver.x = Math.max(bodyOver.x, o.x); bodyOver.y = Math.max(bodyOver.y, o.y);
    for (const row of frames[st]) for (const b of row) if (b) { body.l = Math.max(body.l, b.l); body.r = Math.max(body.r, b.r); body.t = Math.max(body.t, b.t); body.b = Math.max(body.b, b.b); }
  }
  const crown = crownOf(clips, frames, alpha);
  return { frames, body, bodyOver, ...(crown ? { crown } : {}), poses: posesOf(clips, frames, alpha) };
}
