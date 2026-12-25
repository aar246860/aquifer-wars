/** Reads what scripts/busts/bake.mjs has written: a header as JSON, then planes of bytes that hold differences. */
export type BoneDef = readonly [name: string, parent: string | null, at: readonly [number, number, number]];
interface Header { corners: number; triangles: number; lo: readonly number[]; hi: readonly number[]; bones: readonly BoneDef[] }
export interface BustData {
  bones: readonly BoneDef[];
  corners: number; triangles: number;
  /** x y z in cm */
  position: Float32Array;
  /** Signed bytes. */
  normal: Int8Array;
  /** r g b, openness to the sky */
  color: Uint8Array;
  /** roughness, metal, wear, glow */
  surface: Uint8Array;
  /** kind of matter, mask: what it means is up to the matter */
  kind: Uint8Array;
  bone: Uint8Array; share: Uint8Array;
  index: Uint32Array;
}

export function unpack(raw: Uint8Array): BustData {
  const size = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  const { corners: n, triangles, lo, hi, bones } = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + size))) as Header;
  let at = 4 + size;
  const plane = (count: number): Uint8Array => { const p = raw.subarray(at, at + count); if (p.length !== count) throw new Error('bust: file too short'); at += count; return p; };
  const bytes = (into: Uint8Array | Int8Array, offset: number, stride = 4): void => { const p = plane(n); let v = 0; for (let i = 0; i < n; i++) { v = (v + p[i]) & 255; into[i * stride + offset] = v; } };
  const words = (count: number, use: (i: number, v: number) => void): void => { const a = plane(count), b = plane(count); for (let i = 0; i < count; i++) { const z = a[i] | (b[i] << 8); use(i, z & 1 ? -(z + 1) / 2 : z / 2); } };

  const position = new Float32Array(n * 3);
  for (let q = 0; q < 3; q++) { let v = 0; const k = (hi[q] - lo[q]) / 16383; words(n, (i, d) => { v += d; position[3 * i + q] = lo[q] + v * k; }); }
  const flat = new Int8Array(n * 2), normal = new Int8Array(n * 4);
  bytes(flat, 0, 2); bytes(flat, 1, 2);
  for (let i = 0; i < n; i++) {
    let x = flat[2 * i] / 127, y = flat[2 * i + 1] / 127;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const l = Math.hypot(x, y, z) / 127;
    normal[4 * i] = x / l; normal[4 * i + 1] = y / l; normal[4 * i + 2] = z / l;
  }
  const color = new Uint8Array(n * 4), surface = new Uint8Array(n * 4), kind = new Uint8Array(n * 4), bone = new Uint8Array(n * 4), share = new Uint8Array(n * 4);
  for (let q = 0; q < 3; q++) bytes(color, q);
  bytes(surface, 0); bytes(surface, 1); bytes(surface, 2);
  bytes(color, 3); bytes(surface, 3); bytes(kind, 1); bytes(kind, 0);
  for (let q = 0; q < 4; q++) bytes(bone, q);
  for (let q = 1; q < 4; q++) bytes(share, q);
  for (let i = 0; i < n; i++) share[4 * i] = Math.max(0, 255 - share[4 * i + 1] - share[4 * i + 2] - share[4 * i + 3]);
  const index = new Uint32Array(triangles * 3);
  let top = 0;
  words(triangles * 3, (i, d) => { const v = top - d; if (v === top) top++; if (v < 0 || v >= n) throw new Error('bust: broken index'); index[i] = v; });
  return { bones, corners: n, triangles, position, normal, color, surface, kind, bone, share, index };
}
