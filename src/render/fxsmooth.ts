// The smooth effect sprites (task TW2; owner, 2026-12-17, D54 item 5: "I want projectile visuals to look clean and smooth
// rather than like enlarged, low-resolution pixel art"; docs/RENDER3D.md "The clean picture (TW2)", "Actors and effects").
// Each projectile and particle kind of render/pixelart.ts fxSprite, redrawn with Canvas 2D paths at 64 × 64 (four times the
// pixel design, the same 1 m quad on screen): the same shapes, positions and colour ramps, shaded by smooth gradients from
// the same top-left light, with no dark outline and no pixels. Energy kinds (fire, lightning, psychic, ghost) add a soft
// glow of their own colour inside the cell. The texture is filtered and mipmapped (render/three/effects.ts
// smoothAtlasTexture), so a sprite stays smooth at any size and distance.
// Not here: the hit impacts (`impact`, `impactBig`: hit feedback is TW6's) and the bodies (the rock painter's boulders),
// which stay in the pixel atlas. Brawl's projectile, which drew the impact burst, has its own kind, `blow` (ELEMENT_FX).

/** the design grid (texels of the pixel sprite) and the cell's pixels per design unit */
const GRID = 16, K = 4, CELL = GRID * K;
/** each cell sits in a slot with a transparent gutter, so the smaller mip levels never bleed a neighbour in */
const SLOT = CELL + 8;

type Ramp = readonly string[];
type G = CanvasRenderingContext2D;

/** a filled ellipse shaded from the ramp's highlight (toward the top-left light) to its deepest shade */
function orb(g: G, cx: number, cy: number, rx: number, ry: number, ramp: Ramp) {
  const x = cx * K, y = cy * K, r = Math.max(rx, ry) * K;
  const gr = g.createRadialGradient(x - rx * K * 0.35, y - ry * K * 0.4, r * 0.05, x, y, r * 1.05);
  const n = ramp.length;
  ramp.forEach((c, i) => gr.addColorStop(n === 1 ? 0 : 0.05 + (0.95 * i) / (n - 1), c));
  g.fillStyle = gr;
  g.beginPath(); g.ellipse(x, y, rx * K, ry * K, 0, 0, Math.PI * 2); g.fill();
}
/** a soft round highlight */
function dot(g: G, cx: number, cy: number, colour: string, r = 0.7) {
  const x = cx * K, y = cy * K;
  const gr = g.createRadialGradient(x, y, 0, x, y, r * K);
  gr.addColorStop(0, colour); gr.addColorStop(0.6, colour); gr.addColorStop(1, withAlpha(colour, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * K, 0, Math.PI * 2); g.fill();
}
/** a stroke with round ends, width in design units; a two-colour stroke draws a lighter core on top */
function line(g: G, pts: [number, number][], w: number, colour: string, core?: string) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  const path = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * K, y * K) : g.moveTo(x * K, y * K))); };
  g.strokeStyle = colour; g.lineWidth = w * K; path(); g.stroke();
  if (core) { g.strokeStyle = core; g.lineWidth = w * K * 0.45; path(); g.stroke(); }
}
/** a soft glow of a colour behind what is drawn next (radius in design units, kept inside the cell) */
function glow(g: G, cx: number, cy: number, r: number, colour: string, strength = 0.55) {
  const x = cx * K, y = cy * K, rr = Math.min(r, 7.6) * K;
  const gr = g.createRadialGradient(x, y, 0, x, y, rr);
  gr.addColorStop(0, withAlpha(colour, strength)); gr.addColorStop(0.5, withAlpha(colour, strength * 0.4)); gr.addColorStop(1, withAlpha(colour, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
}
function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** each kind drawn into its cell (origin at the cell's top-left, design units of the 16 × 16 pixel sprite) */
const DRAW: Record<string, (g: G) => void> = {
  fireball: (g) => { glow(g, 8, 8, 7.5, '#ff8020'); orb(g, 3, 4, 1.8, 1.5, ['#ff8020', '#d84010', '#a02808']); orb(g, 5, 6, 3, 2.5, ['#ffd040', '#ff8020', '#d84010']); orb(g, 9, 9, 5.5, 5, ['#fff8c0', '#ffd040', '#ff8020', '#d84010']); dot(g, 10, 8, '#ffffff', 0.9); },
  flame: (g) => { glow(g, 8, 8, 7, '#ff8020', 0.4); orb(g, 8, 10, 4.5, 4.5, ['#fff0a0', '#ffb030', '#f06018']); orb(g, 8, 6, 2.5, 3.5, ['#ffd040', '#ff8020', '#d84010']); orb(g, 8, 2.6, 0.9, 1.2, ['#ff8020', '#d84010']); },
  ember: (g) => { glow(g, 8, 8, 4.5, '#ff8020', 0.6); orb(g, 8, 8, 2.5, 2.5, ['#ffffa0', '#ffc030', '#f07018']); },
  bubble: (g) => { orb(g, 8, 8, 6, 6, ['#e8f8ff', '#80c8ff', '#3890e8', '#2068c0']); orb(g, 8, 8, 4, 4, ['#c8ecff', '#a8dcff', '#80c8ff']); dot(g, 6, 5, '#ffffff', 0.9); dot(g, 5, 6, '#ffffff', 0.7); dot(g, 10, 11, '#3890e8', 0.7); },
  drop: (g) => {
    const gr = g.createLinearGradient(6 * K, 4 * K, 10 * K, 13 * K); gr.addColorStop(0, '#c8ecff'); gr.addColorStop(0.5, '#70b8f8'); gr.addColorStop(1, '#3088e0');
    g.fillStyle = gr; g.beginPath(); g.moveTo(8 * K, 4.5 * K); g.quadraticCurveTo(10.6 * K, 8 * K, 11 * K, 10 * K); g.arc(8 * K, 10 * K, 3 * K, 0, Math.PI); g.quadraticCurveTo(5.4 * K, 8 * K, 8 * K, 4.5 * K); g.fill();
    dot(g, 7, 9, '#ffffff', 0.8);
  },
  leaf: (g) => {
    const gr = g.createLinearGradient(8 * K, 4.8 * K, 8 * K, 11.2 * K); gr.addColorStop(0, '#c8f080'); gr.addColorStop(0.45, '#78c840'); gr.addColorStop(0.8, '#4a9828'); gr.addColorStop(1, '#2f7020');
    g.fillStyle = gr; g.beginPath(); g.moveTo(1.5 * K, 8 * K); g.quadraticCurveTo(8 * K, 2.6 * K, 14.5 * K, 8 * K); g.quadraticCurveTo(8 * K, 13.4 * K, 1.5 * K, 8 * K); g.fill();
    line(g, [[3, 8], [13, 8]], 0.55, '#2f7020'); dot(g, 5, 7, '#e8ffb0', 0.7);
  },
  petal: (g) => { orb(g, 8, 8, 2, 1.5, ['#ffe0f0', '#ffa8d0', '#e070a8']); },
  spark: (g) => { glow(g, 8, 8, 7, '#fff060', 0.5); for (const p of [[[8, 1.5], [8, 14.5]], [[1.5, 8], [14.5, 8]], [[4, 4], [12, 12]], [[12, 4], [4, 12]]] as [number, number][][]) line(g, p, 1.1, '#f0c000', '#fffff0'); orb(g, 8, 8, 2.5, 2.5, ['#ffffff', '#ffffe0', '#fff060']); },
  voltball: (g) => { glow(g, 8, 8, 7.6, '#fff060', 0.5); orb(g, 8, 8, 5.5, 5.5, ['#ffffe0', '#fff060', '#f0c000', '#c09000']); line(g, [[2, 3], [3.6, 5.2], [3, 5.6], [5, 6.4]], 0.6, '#fffff0'); line(g, [[14, 12], [12.4, 10.8], [13, 10.2], [11, 9]], 0.6, '#fffff0'); line(g, [[13, 2], [12.2, 3.6], [11, 5]], 0.6, '#fffff0'); dot(g, 7, 6, '#ffffff', 0.9); },
  shard: (g) => {
    const gr = g.createLinearGradient(5 * K, 2 * K, 11 * K, 14 * K); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#c8f4ff'); gr.addColorStop(0.7, '#78d8f8'); gr.addColorStop(1, '#40a8d8');
    g.fillStyle = gr; g.beginPath(); g.moveTo(8 * K, 1 * K); g.lineTo(11.5 * K, 8 * K); g.lineTo(8 * K, 15 * K); g.lineTo(4.5 * K, 8 * K); g.closePath(); g.fill();
    dot(g, 7, 4.5, '#ffffff', 0.8);
  },
  snow: (g) => { line(g, [[8, 3], [8, 13]], 0.75, '#ffffff'); line(g, [[3, 8], [13, 8]], 0.75, '#ffffff'); line(g, [[5, 5], [11, 11]], 0.65, '#e0f4ff'); line(g, [[11, 5], [5, 11]], 0.65, '#e0f4ff'); },
  psi: (g) => { glow(g, 8, 8, 7.6, '#ff80c8', 0.45); orb(g, 8, 8, 6, 6, ['#ffd0f0', '#ff80c8', '#d050a0', '#a03080']); orb(g, 8, 8, 3, 3, ['#ffffff', '#ffe0f4', '#ffb0e0']); },
  star: (g) => {
    const gr = g.createRadialGradient(8 * K, 8 * K, 0, 8 * K, 8 * K, 6 * K); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#ffe8ff'); gr.addColorStop(1, '#ffa8e0');
    g.fillStyle = gr; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, r = i % 2 ? 1.6 : 6; g.lineTo((8 + Math.cos(a) * r) * K, (8 + Math.sin(a) * r) * K); }
    g.closePath(); g.fill();
  },
  goo: (g) => { orb(g, 8, 9, 5.5, 4.5, ['#e0a8ff', '#b060e0', '#8838b8', '#602090']); orb(g, 6, 6, 2, 1.5, ['#f0d0ff', '#e0a8ff', '#b060e0']); },
  gooDrop: (g) => { orb(g, 8, 9, 3, 3, ['#e0a8ff', '#b060e0', '#8838b8']); },
  rockChunk: (g) => { orb(g, 8, 9, 5.5, 4.5, ['#e0d0b0', '#b8a080', '#907858', '#6a5840']); orb(g, 6, 7, 2.5, 2, ['#f0e4c8', '#e0d0b0', '#b8a080']); },
  dust: (g) => { glow(g, 8, 8, 4.5, '#c8b898', 0.5); orb(g, 8, 8, 3.5, 3, ['#e8dcc0', '#c8b898', '#a89878']); },
  wind: (g) => { const pts: [number, number][] = []; for (let a = 0; a <= 20; a++) { const t = a / 20; pts.push([3 + t * 10, 11.5 - Math.sin(t * Math.PI) * 7]); } line(g, pts, 1.4, '#a8c8e8', '#ffffff'); },
  feather: (g) => { orb(g, 8, 8, 2, 5.5, ['#ffffff', '#e8f0f8', '#c0d0e0']); line(g, [[8, 3], [8, 13]], 0.4, '#a0b0c0'); },
  shadow: (g) => { glow(g, 8, 8.5, 7, '#6a50a8', 0.4); orb(g, 8, 9, 5.5, 5.5, ['#9a80d8', '#6a50a8', '#483080', '#2a1858']); orb(g, 8, 5, 3, 3, ['#b8a0f0', '#8a70c8', '#6a50a8']); dot(g, 7, 8, '#ffe060', 0.75); dot(g, 10, 8, '#ffe060', 0.75); },
  wisp: (g) => { glow(g, 8, 8.5, 6.5, '#9a80e8', 0.5); orb(g, 8, 10, 4, 4, ['#d8c8ff', '#9a80e8', '#6a50c0']); orb(g, 8, 6, 2, 3, ['#b8a0f0', '#8a70d0', '#6a50c0']); },
  metal: (g) => { orb(g, 8, 8, 5.5, 5.5, ['#ffffff', '#d8e0e8', '#a0acb8', '#707c88']); orb(g, 8, 8, 2, 2, ['#707c88', '#505c68', '#404850']); },
  // brawl's projectile: the impact burst it drew before (render/pixelart.ts `impact`), smooth
  blow: (g) => {
    glow(g, 8, 8, 7.4, '#ffe080', 0.45);
    for (let a = 0; a < 8; a++) { const ang = (a / 8) * Math.PI * 2, r = a % 2 ? 5.5 : 7.2; line(g, [[8, 8], [8 + Math.cos(ang) * r, 8 + Math.sin(ang) * r]], 1.1, '#ffe080', '#fffbe0'); }
    orb(g, 8, 8, 3.5, 3.5, ['#ffffff', '#fffbe0', '#ffe080']);
  },
  heart: (g) => {
    const gr = g.createLinearGradient(5 * K, 5 * K, 11 * K, 13 * K); gr.addColorStop(0, '#ffd0e0'); gr.addColorStop(0.5, '#ff6890'); gr.addColorStop(1, '#d04068');
    g.fillStyle = gr; g.beginPath(); g.moveTo(8 * K, 13 * K); g.bezierCurveTo(2 * K, 9 * K, 3.6 * K, 4.4 * K, 8 * K, 7 * K); g.bezierCurveTo(12.4 * K, 4.4 * K, 14 * K, 9 * K, 8 * K, 13 * K); g.fill();
  },
  oran: (g) => { orb(g, 8, 9.5, 4.2, 3.8, ['#a8d8ff', '#5890f0', '#3060c8', '#204890']); orb(g, 8, 5.5, 2.2, 1.2, ['#a8e070', '#58a840', '#3a8030']); dot(g, 6.5, 7.5, '#e8f8ff', 0.8); },
  xp: (g) => {
    const gr = g.createLinearGradient(6 * K, 5 * K, 10 * K, 12 * K); gr.addColorStop(0, '#e8fbff'); gr.addColorStop(0.4, '#80e0ff'); gr.addColorStop(0.75, '#30a8e8'); gr.addColorStop(1, '#1878c0');
    g.fillStyle = gr; g.beginPath(); g.moveTo(8 * K, 5 * K); g.lineTo(11 * K, 8 * K); g.lineTo(8 * K, 12.5 * K); g.lineTo(5 * K, 8 * K); g.closePath(); g.fill(); dot(g, 7, 7, '#ffffff', 0.7);
  },
};

/** the kinds drawn smooth (every effect kind but the hit impacts, which stay pixel art until TW6, and the bodies) */
export const SMOOTH_KINDS = Object.keys(DRAW);

/** the atlas: a canvas with one slot per kind, and each kind's uv rectangle (u0 v0 u1 v1) */
export function smoothAtlas(): { canvas: HTMLCanvasElement; map: Map<string, [number, number, number, number]> } {
  const per = Math.floor(1024 / SLOT), rows = Math.ceil(SMOOTH_KINDS.length / per);
  const W = 1024, H = Math.max(64, 2 ** Math.ceil(Math.log2(rows * SLOT)));
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  const map = new Map<string, [number, number, number, number]>();
  SMOOTH_KINDS.forEach((k, i) => {
    const x = (i % per) * SLOT + 4, y = Math.floor(i / per) * SLOT + 4;
    g.save(); g.translate(x, y);
    g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip();
    DRAW[k](g);
    g.restore();
    map.set(k, [x / W, y / H, (x + CELL) / W, (y + CELL) / H]);
  });
  return { canvas, map };
}
