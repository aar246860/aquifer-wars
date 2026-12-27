/**
 * Reads what scripts/portraits/bake.py has written: the length of the mesh, the mesh (gzip: a header as JSON, then planes of
 * bytes that hold differences), and the paint (WebP).
 */
type Three = readonly [number, number, number];
export interface BustHeader {
  corners: number; triangles: number; lo: Three; hi: Three;
  /** Angle between the front of the figure and the quarter view, radians. */
  turn: number;
  /** Where a corner lies in the paint: u = x a + z b + c, v = y d + e. */
  view: Three; rows: readonly [number, number];
  /** Where the camera looks, and how much of the figure it sees, cm. The crown is at 0. */
  look: readonly [number, number]; tall: number;
  /** How much of a turn of the head this one makes: the broad ones less. */
  ease: number;
  /** So far the head may turn to the left, to the right and down before the paint is seen to stretch (scripts/portraits/stretch.py). */
  reach: [number, number, number];
  /** What the head turns about, and the jaw of those who have one. */
  neck: Three; jaw: Three | null;
}
export interface BustMesh extends BustHeader {
  /** x y z in cm */
  position: Float32Array;
  /** Signed bytes, four to a corner: x y z and nothing. */
  normal: Int8Array;
  /** How far a corner goes with the head, and with the jaw. */
  share: Uint8Array;
  index: Uint32Array;
}

/** The two halves of a file. */
export function split(file: Uint8Array): { mesh: Uint8Array; paint: Uint8Array } {
  const size = file.length < 4 ? Infinity : new DataView(file.buffer, file.byteOffset).getUint32(0, true);
  if (4 + size >= file.length) throw new Error('bust: file too short');
  return { mesh: file.subarray(4, 4 + size), paint: file.subarray(4 + size) };
}

export function unpack(raw: Uint8Array): BustMesh {
  const size = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + size))) as BustHeader, { corners: n, triangles, lo, hi } = header;
  let at = 4 + size;
  const plane = (count: number): Uint8Array => { const p = raw.subarray(at, at + count); if (p.length !== count) throw new Error('bust: file too short'); at += count; return p; };
  const bytes = (into: Uint8Array | Int8Array, stride: number, offset: number): void => { const p = plane(n); let v = 0; for (let i = 0; i < n; i++) { v = (v + p[i]) & 255; into[i * stride + offset] = v; } };

  const position = new Float32Array(n * 3);
  for (let q = 0; q < 3; q++) {
    const a = plane(n), b = plane(n), k = (hi[q] - lo[q]) / 16383;
    let v = 0;
    for (let i = 0; i < n; i++) { const z = a[i] | (b[i] << 8); v += z & 1 ? -(z + 1) / 2 : z / 2; position[3 * i + q] = lo[q] + v * k; }
  }
  const normal = new Int8Array(n * 4), share = new Uint8Array(n * 2);
  for (let q = 0; q < 3; q++) bytes(normal, 4, q);
  for (let q = 0; q < 2; q++) bytes(share, 2, q);
  // Every corner is named by its distance from the newest one.
  const count = triangles * 3, a = plane(count), b = plane(count), index = new Uint32Array(count);
  let top = 0;
  for (let i = 0; i < count; i++) { const v = top - (a[i] | (b[i] << 8)); if (v < 0 || v >= n) throw new Error('bust: broken index'); if (v === top) top++; index[i] = v; }
  return { ...header, position, normal, share, index };
}
