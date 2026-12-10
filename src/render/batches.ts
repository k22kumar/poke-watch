// Instance lists (begin / push): flat Float32Array rows the page fills every frame and the three.js scene draws
// (render/threehost.ts ThreeList: `data` and `count`). CPU only since task X1b-2: the WebGL buffers went with the tile
// stage. The layout of each list is its reader's (render/three/).

export class InstanceBatch {
  data: Float32Array;
  count = 0;
  readonly stride: number;
  cap: number;

  /** @param layout sizes of the per-instance fields, in order (their sum is the row's stride) */
  constructor(readonly layout: number[], cap = 256) {
    this.stride = layout.reduce((a, b) => a + b, 0);
    this.cap = cap;
    this.data = new Float32Array(cap * this.stride);
  }

  begin() { this.count = 0; }

  /** returns float offset to write `stride` floats into this.data */
  push(): number {
    if (this.count >= this.cap) this.grow();
    return this.count++ * this.stride;
  }

  private grow() {
    this.cap *= 2;
    const nd = new Float32Array(this.cap * this.stride);
    nd.set(this.data);
    this.data = nd;
  }
}
