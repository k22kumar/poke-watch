// The environment art's mesh file, EAM1 (task EA2b; docs/RENDER3D.md "Environment art (EA2b)"; written by
// tools/blender/ea2b_marker.py). One file per asset family with every variant inside. Quantized: positions 16-bit over the
// file's own bounds, normals 8-bit, baked occlusion 8-bit, indices 16-bit. Pure (no three): Node tests read the same bytes
// the browser does.
//   'EAM1' | u32 json length | json (padded to 4) | vertices | pad to 4 | indices
//   vertex = u16 x3 position, int8 x3 normal (x127), u8 occlusion (x255)   (10 bytes)
export interface EamVariant { name: string; seed: number; vfirst: number; vcount: number; ifirst: number; icount: number }
export interface EamMeta { name: string; blender: string; seeds: number[]; min: number[]; max: number[]; variants: EamVariant[]; vertices: number; indices: number }
export interface EamFile {
  meta: EamMeta;
  /** metres, y up, dequantized */
  positions: Float32Array;
  normals: Float32Array;
  /** 0 (a crease) .. 1 (open) */
  ao: Float32Array;
  /** per variant: indices relative to the variant's first vertex */
  indices: Uint16Array;
}

export function parseEam(buf: ArrayBuffer): EamFile {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  const magic = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
  if (magic !== 'EAM1') throw new Error(`eam: bad magic ${JSON.stringify(magic)}`);
  const jl = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + jl))) as EamMeta;
  const n = meta.vertices;
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), ao = new Float32Array(n);
  let o = 8 + jl;
  const span = [0, 1, 2].map((i) => meta.max[i] - meta.min[i]);
  for (let v = 0; v < n; v++, o += 10) {
    for (let i = 0; i < 3; i++) positions[v * 3 + i] = meta.min[i] + (dv.getUint16(o + i * 2, true) / 65535) * span[i];
    let l = 0;
    for (let i = 0; i < 3; i++) { const c = dv.getInt8(o + 6 + i) / 127; normals[v * 3 + i] = c; l += c * c; }
    l = Math.sqrt(l) || 1;
    for (let i = 0; i < 3; i++) normals[v * 3 + i] /= l;
    ao[v] = dv.getUint8(o + 9) / 255;
  }
  o += (4 - (o % 4)) % 4;
  const indices = new Uint16Array(meta.indices);
  for (let i = 0; i < meta.indices; i++, o += 2) indices[i] = dv.getUint16(o, true);
  return { meta, positions, normals, ao, indices };
}

/** one variant's arrays, indices from zero */
export function variantOf(f: EamFile, k: number): { positions: Float32Array; normals: Float32Array; ao: Float32Array; indices: Uint16Array } {
  const v = f.meta.variants[k];
  return {
    positions: f.positions.subarray(v.vfirst * 3, (v.vfirst + v.vcount) * 3), normals: f.normals.subarray(v.vfirst * 3, (v.vfirst + v.vcount) * 3), ao: f.ao.subarray(v.vfirst, v.vfirst + v.vcount),
    indices: Uint16Array.from(f.indices.subarray(v.ifirst, v.ifirst + v.icount), (i) => i - v.vfirst),
  };
}
