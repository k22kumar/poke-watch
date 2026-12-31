// A stand-in for the browser's 2D canvas, for a test that drives the page's frame model (src/render/renderer.ts) in
// Node: the renderer paints its effect atlases once when it is made, and nothing in Node reads the pixels back. Import
// it before the renderer. It draws nothing and measures nothing.
class ImageDataStub {
  readonly data: Uint8ClampedArray;
  constructor(readonly width: number, readonly height: number) { this.data = new Uint8ClampedArray(width * height * 4); }
}
/** a 2D context whose every method does nothing and whose gradients take stops */
const context = (): unknown => new Proxy({} as Record<string, unknown>, {
  get: (t, k: string) => (k in t ? t[k] : k === 'createImageData' || k === 'getImageData'
    ? (a: number, b: number, c?: number, d?: number) => new ImageDataStub(c ?? a, d ?? b)
    : () => ({ addColorStop() {} })),
  set: (t, k: string, v) => { t[k] = v; return true; },
});
const canvas = () => ({ width: 1, height: 1, style: {} as Record<string, string>, getContext: context });

const g = globalThis as Record<string, unknown>;
g.ImageData ??= ImageDataStub;
g.document ??= { createElement: canvas };

/** a page canvas for `new Renderer(...)` */
export const pageCanvas = (): HTMLCanvasElement => canvas() as unknown as HTMLCanvasElement;
