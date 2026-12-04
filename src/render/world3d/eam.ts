// The environment art's mesh file (task EA2b; docs/RENDER3D.md "Environment art (EA2b)" and "(EA2c)"; written by the
// Blender scripts in tools/blender/). One file per asset family with every variant inside. Quantized: positions 16-bit
// over the file's own bounds, normals 8-bit, baked occlusion 8-bit, indices 16-bit. Pure (no three): Node tests read the
// same bytes the browser does.
//   EAM1  'EAM1' | u32 json length | json (padded to 4) | vertices | pad to 4 | indices
//         vertex = u16 x3 position, int8 x3 normal (x127), u8 occlusion (x255)                          (10 bytes)
//   EAM2  (EA2c) the same, and per vertex a u8 shade: a colour multiplier 0.5 + b / 255 (a painted value, 0.5..1.5),
//         and per variant its parts: index ranges, each drawn in one colour slot (the family's palette, src/rules/envart.ts
//         ENV_SLOTS)                                                                                    (11 bytes)
//   index32 (GT round 5) a file over 65,535 vertices says `index32: true` in its json: its indices are u32. Every
//         other file is unchanged (u16)
export interface EamPart { slot: string; ifirst: number; icount: number }
export interface EamVariant { name: string; seed: number; vfirst: number; vcount: number; ifirst: number; icount: number; parts?: EamPart[] }
export interface EamMeta { name: string; blender: string; seeds: number[]; min: number[]; max: number[]; variants: EamVariant[]; vertices: number; indices: number; index32?: boolean }
export interface EamFile {
  meta: EamMeta;
  /** metres, y up, dequantized */
  positions: Float32Array;
  normals: Float32Array;
  /** 0 (a crease) .. 1 (open) */
  ao: Float32Array;
  /** a colour multiplier per vertex (EAM2), 1 for EAM1 */
  shade: Float32Array;
  /** the file's indices (u32 when the json says `index32`) */
  indices: Uint16Array | Uint32Array;
}

export function parseEam(buf: ArrayBuffer): EamFile {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  const magic = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
  if (magic !== 'EAM1' && magic !== 'EAM2') throw new Error(`eam: bad magic ${JSON.stringify(magic)}`);
  const two = magic === 'EAM2', stride = two ? 11 : 10;
  const jl = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + jl))) as EamMeta;
  const n = meta.vertices;
  const positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), ao = new Float32Array(n), shade = new Float32Array(n).fill(1);
  let o = 8 + jl;
  const span = [0, 1, 2].map((i) => meta.max[i] - meta.min[i]);
  for (let v = 0; v < n; v++, o += stride) {
    for (let i = 0; i < 3; i++) positions[v * 3 + i] = meta.min[i] + (dv.getUint16(o + i * 2, true) / 65535) * span[i];
    let l = 0;
    for (let i = 0; i < 3; i++) { const c = dv.getInt8(o + 6 + i) / 127; normals[v * 3 + i] = c; l += c * c; }
    l = Math.sqrt(l) || 1;
    for (let i = 0; i < 3; i++) normals[v * 3 + i] /= l;
    ao[v] = dv.getUint8(o + 9) / 255;
    if (two) shade[v] = 0.5 + dv.getUint8(o + 10) / 255;
  }
  o += (4 - (o % 4)) % 4;
  const wide = !!meta.index32, indices = wide ? new Uint32Array(meta.indices) : new Uint16Array(meta.indices);
  for (let i = 0; i < meta.indices; i++, o += wide ? 4 : 2) indices[i] = wide ? dv.getUint32(o, true) : dv.getUint16(o, true);
  return { meta, positions, normals, ao, shade, indices };
}

/** one variant's parts: each slot's index range relative to the variant's own indices (EAM1: one part, `fallback`) */
export function partsOf(f: EamFile, k: number, fallback: string): EamPart[] {
  const v = f.meta.variants[k];
  if (!v.parts?.length) return [{ slot: fallback, ifirst: 0, icount: v.icount }];
  return v.parts.map((p) => ({ slot: p.slot, ifirst: p.ifirst - v.ifirst, icount: p.icount }));
}

/** one variant's arrays, indices from zero */
export function variantOf(f: EamFile, k: number): { positions: Float32Array; normals: Float32Array; ao: Float32Array; shade: Float32Array; indices: Uint16Array | Uint32Array } {
  const v = f.meta.variants[k];
  return {
    positions: f.positions.subarray(v.vfirst * 3, (v.vfirst + v.vcount) * 3), normals: f.normals.subarray(v.vfirst * 3, (v.vfirst + v.vcount) * 3), ao: f.ao.subarray(v.vfirst, v.vfirst + v.vcount),
    shade: f.shade.subarray(v.vfirst, v.vfirst + v.vcount),
    indices: v.vcount > 65536 ? Uint32Array.from(f.indices.subarray(v.ifirst, v.ifirst + v.icount), (i: number) => i - v.vfirst) : Uint16Array.from(f.indices.subarray(v.ifirst, v.ifirst + v.icount), (i: number) => i - v.vfirst),
  };
}

/** a variant's height and its plan radius about its origin (m): the placement rules and the decoration limit read these */
export function variantBounds(f: EamFile, k: number): { height: number; radius: number; min: number[]; max: number[] } {
  const p = variantOf(f, k).positions, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let r = 0;
  for (let i = 0; i < p.length; i += 3) {
    for (let c = 0; c < 3; c++) { min[c] = Math.min(min[c], p[i + c]); max[c] = Math.max(max[c], p[i + c]); }
    r = Math.max(r, Math.hypot(p[i], p[i + 2]));
  }
  return { height: max[1], radius: r, min, max };
}
