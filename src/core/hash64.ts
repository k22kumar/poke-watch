// A 64-bit FNV-1a hash in pure integer code (docs/WORLDGEN3D.md Q19.4, owner 2026-11-28: "64-bit FNV-1a"). The map
// fingerprint (`gameplayHash`, src/world/hash.ts) is built on it; a 32-bit hash is too short to identify a map.
//
// The 64-bit state is four 16-bit limbs (h0 lowest), so every product stays far inside 2^53 and every engine computes the
// same bits: no BigInt, no float rounding. FNV-1a per byte: h ^= byte, then h *= 0x100000001b3 (mod 2^64). The prime is
// 2^40 + 0x1b3, so the multiply is h * 0x1b3 plus h shifted left by 40.
//
// Multi-byte values are written little-endian. A plain number goes in as its IEEE 754 64-bit pattern (f64) and a typed
// array element at its own width, so the bytes carry exactly the precision the data holds; −0 is written as +0, and a
// non-finite value is refused (the generator's `emit` never writes one).

const LO = 0x01b3;

export class Hash64 {
  private h0 = 0x2325; private h1 = 0x8422; private h2 = 0x9ce4; private h3 = 0xcbf2;
  private readonly dv = new DataView(new ArrayBuffer(8));

  /** one byte (0..255) */
  byte(b: number): this {
    const h0 = (this.h0 ^ (b & 0xff)) & 0xffff, h1 = this.h1, h2 = this.h2, h3 = this.h3;
    const c0 = h0 * LO;
    const c1 = h1 * LO + (c0 >>> 16);
    const c2 = h2 * LO + ((h0 << 8) & 0xffff) + (c1 >>> 16);
    const c3 = h3 * LO + (((h0 >>> 8) | (h1 << 8)) & 0xffff) + (c2 >>> 16);
    this.h0 = c0 & 0xffff; this.h1 = c1 & 0xffff; this.h2 = c2 & 0xffff; this.h3 = c3 & 0xffff;
    return this;
  }
  /** an unsigned 32-bit integer, little-endian */
  u32(x: number): this {
    if (!Number.isInteger(x) || x < 0 || x > 0xffffffff) throw new Error(`hash64: ${x} is not a u32`);
    return this.byte(x).byte(x >>> 8).byte(x >>> 16).byte(x >>> 24);
  }
  /** a number as its 64-bit IEEE 754 pattern, little-endian (−0 as +0; non-finite refused) */
  f64(x: number): this {
    if (!Number.isFinite(x)) throw new Error(`hash64: a non-finite number (${x})`);
    this.dv.setFloat64(0, x === 0 ? 0 : x, true);
    for (let i = 0; i < 8; i++) this.byte(this.dv.getUint8(i));
    return this;
  }
  /** a number as its 32-bit IEEE 754 pattern (the value must already be a float32: a Float32Array element) */
  f32(x: number): this {
    if (!Number.isFinite(x)) throw new Error(`hash64: a non-finite number (${x})`);
    this.dv.setFloat32(0, x === 0 ? 0 : x, true);
    for (let i = 0; i < 4; i++) this.byte(this.dv.getUint8(i));
    return this;
  }
  /** a boolean as one byte */
  bool(b: boolean): this { return this.byte(b ? 1 : 0); }
  /** a string: its UTF-8 byte length (u32), then the bytes */
  str(s: string): this {
    const b = utf8(s);
    this.u32(b.length);
    for (let i = 0; i < b.length; i++) this.byte(b[i]);
    return this;
  }
  /** a Float32Array: its length (u32), then each element's 32-bit pattern */
  f32s(a: Float32Array): this { this.u32(a.length); for (let i = 0; i < a.length; i++) this.f32(a[i]); return this; }
  /** a Uint32Array or Int32Array (as u32 bits): its length, then each element */
  u32s(a: Uint32Array | Int32Array): this { this.u32(a.length); for (let i = 0; i < a.length; i++) this.u32(a[i] >>> 0); return this; }
  /** a Uint8Array: its length, then its bytes */
  u8s(a: Uint8Array): this { this.u32(a.length); for (let i = 0; i < a.length; i++) this.byte(a[i]); return this; }
  /** the hash as 16 lowercase hex digits */
  hex(): string {
    const h = (v: number) => v.toString(16).padStart(4, '0');
    return h(this.h3) + h(this.h2) + h(this.h1) + h(this.h0);
  }
}

/** UTF-8 bytes of a string, by hand (no TextEncoder: the same code path in every engine and in Node) */
function utf8(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

/** FNV-1a 64 of a string's UTF-8 bytes (no length prefix: the published test vectors' form) */
export function fnv1a64(s: string): string {
  const h = new Hash64(), b = utf8(s);
  for (let i = 0; i < b.length; i++) h.byte(b[i]);
  return h.hex();
}
