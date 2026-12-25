/**
 * A small ray caster for busts: front view, orthographic, quantised tones with an ordered dither and a dark
 * outline. No canvas in here, so the shapes can be tested without a browser.
 * Head space: x to the right of the picture, y down, z towards the viewer; one unit is one picture dot.
 */
export type V3 = readonly [number, number, number];
export interface Material { color: string; /** Strength of the highlight. */ shine?: number; /** Lights itself. */ glow?: boolean }
export type Shape =
  | { k: 'ball'; c: V3; r: V3; m: Material }
  | { k: 'rod'; a: V3; b: V3; r: number; m: Material }
  /** Convex body: the inside of all planes n·p <= d, around `c`. */
  | { k: 'hull'; c: V3; planes: readonly (readonly [number, number, number, number])[]; m: Material };

export interface Pose { yaw: number; pitch: number; roll: number }
export interface Raster { w: number; h: number; data: Uint8ClampedArray; depth: Float32Array }

export const ball = (c: V3, r: number | V3, m: Material): Shape => ({ k: 'ball', c, r: typeof r === 'number' ? [r, r, r] : r, m });
export const rod = (a: V3, b: V3, r: number, m: Material): Shape => ({ k: 'rod', a, b, r, m });
export const hull = (c: V3, planes: readonly (readonly [number, number, number, number])[], m: Material): Shape => ({
  k: 'hull', c, m, planes: planes.map(([x, y, z, d]) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l, d / l] as const; }),
});
export const box = (c: V3, half: V3, m: Material): Shape =>
  hull(c, [[1, 0, 0, half[0]], [-1, 0, 0, half[0]], [0, 1, 0, half[1]], [0, -1, 0, half[1]], [0, 0, 1, half[2]], [0, 0, -1, half[2]]], m);

/** A crystal: hexagonal shaft from `foot` along `dir`, pointed at the far end. */
export function crystal(foot: V3, dir: V3, length: number, r: number, m: Material): Shape {
  const l = Math.hypot(...dir), n: V3 = [dir[0] / l, dir[1] / l, dir[2] / l];
  const side: V3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = unit(cross(n, side)), v = cross(n, u), planes: [number, number, number, number][] = [[-n[0], -n[1], -n[2], 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, c = Math.cos(a), s = Math.sin(a);
    const e: V3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
    planes.push([e[0], e[1], e[2], r]);
    // The point begins at two thirds of the way.
    const k = r / (length / 3);
    planes.push([e[0] + n[0] * k, e[1] + n[1] * k, e[2] + n[2] * k, r + ((length * 2) / 3) * k]);
  }
  return hull(foot, planes, m);
}

/** Irregular gem: an ellipsoid cut into facets. The same numbers give the same stone. */
export function gem(c: V3, r: V3, facets: number, m: Material, turn = 0): Shape {
  const planes: [number, number, number, number][] = [];
  for (let i = 0; i < facets; i++) {
    const y = 1 - (2 * (i + 0.5)) / facets, q = Math.sqrt(1 - y * y), a = i * 2.39996 + turn;
    const n: V3 = [Math.cos(a) * q, y, Math.sin(a) * q];
    planes.push([n[0] / r[0], n[1] / r[1], n[2] / r[2], 1]);
  }
  return hull(c, planes, m);
}

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rgb = (hex: string): V3 => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as V3;

/** Rows of the matrix that turns head space into view space. */
export function rotation({ yaw, pitch, roll }: Pose): [V3, V3, V3] {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  // Yaw, then pitch (positive nods towards the viewer), then roll in the plane of the picture.
  const a: V3 = [cy, 0, sy], b: V3 = [-sp * sy, cp, sp * cy], c: V3 = [-cp * sy, -sp, cp * cy];
  return [
    [a[0] * cr - b[0] * sr, a[1] * cr - b[1] * sr, a[2] * cr - b[2] * sr],
    [a[0] * sr + b[0] * cr, a[1] * sr + b[1] * cr, a[2] * sr + b[2] * cr],
    c,
  ];
}
export const turn = (m: readonly [V3, V3, V3], p: V3): V3 => [
  m[0][0] * p[0] + m[0][1] * p[1] + m[0][2] * p[2], m[1][0] * p[0] + m[1][1] * p[1] + m[1][2] * p[2], m[2][0] * p[0] + m[2][1] * p[1] + m[2][2] * p[2],
];

const LIGHT = unit([-0.55, -0.62, 0.62]);
const HALF = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const TONES = 7;
const INK = [13, 16, 19] as const;

/** Farthest distance along the ray at which it enters a shape, with the normal there; null for a miss. */
function strike(s: Shape, o: V3, d: V3): [number, V3] | null {
  if (s.k === 'ball') {
    const px = (o[0] - s.c[0]) / s.r[0], py = (o[1] - s.c[1]) / s.r[1], pz = (o[2] - s.c[2]) / s.r[2];
    const dx = d[0] / s.r[0], dy = d[1] / s.r[1], dz = d[2] / s.r[2];
    const a = dx * dx + dy * dy + dz * dz, b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - 1, q = b * b - a * c;
    if (q < 0) return null;
    const t = (-b - Math.sqrt(q)) / a;
    return [t, unit([(px + dx * t) / s.r[0], (py + dy * t) / s.r[1], (pz + dz * t) / s.r[2]])];
  }
  if (s.k === 'rod') {
    const ax: V3 = [s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]], len = Math.hypot(...ax), n = unit(ax);
    const p: V3 = [o[0] - s.a[0], o[1] - s.a[1], o[2] - s.a[2]];
    const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2], pn = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
    const e: V3 = [d[0] - n[0] * dn, d[1] - n[1] * dn, d[2] - n[2] * dn], f: V3 = [p[0] - n[0] * pn, p[1] - n[1] * pn, p[2] - n[2] * pn];
    const a = e[0] ** 2 + e[1] ** 2 + e[2] ** 2, b = e[0] * f[0] + e[1] * f[1] + e[2] * f[2], c = f[0] ** 2 + f[1] ** 2 + f[2] ** 2 - s.r * s.r;
    let best: [number, V3] | null = null;
    if (a > 1e-9) {
      const q = b * b - a * c;
      if (q < 0) return null;
      const t = (-b - Math.sqrt(q)) / a, h = pn + dn * t;
      if (h >= 0 && h <= len) best = [t, unit([f[0] + e[0] * t, f[1] + e[1] * t, f[2] + e[2] * t])];
    } else if (c > 0) return null;
    if (Math.abs(dn) > 1e-9) for (const [h, sign] of [[0, -1], [len, 1]] as const) {
      const t = (h - pn) / dn;
      if (dn * sign >= 0 || (best && t >= best[0])) continue;
      if ((f[0] + e[0] * t) ** 2 + (f[1] + e[1] * t) ** 2 + (f[2] + e[2] * t) ** 2 <= s.r * s.r) best = [t, [n[0] * sign, n[1] * sign, n[2] * sign]];
    }
    return best;
  }
  let near = -Infinity, far = Infinity, normal: V3 = [0, 0, 1];
  for (const [x, y, z, w] of s.planes) {
    const dist = w - ((o[0] - s.c[0]) * x + (o[1] - s.c[1]) * y + (o[2] - s.c[2]) * z), v = d[0] * x + d[1] * y + d[2] * z;
    if (Math.abs(v) < 1e-9) { if (dist < 0) return null; continue; }
    const t = dist / v;
    if (v < 0) { if (t > near) { near = t; normal = [x, y, z]; } } else if (t < far) far = t;
    if (near > far) return null;
  }
  return near === -Infinity ? null : [near, normal];
}

const corners = new WeakMap<Shape, V3[]>();
/** Corners of a convex body: where three of its planes meet inside all the others. */
function cornersOf(s: Shape & { k: 'hull' }): V3[] {
  let out = corners.get(s);
  if (out) return out;
  out = [];
  const p = s.planes;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) for (let k = j + 1; k < p.length; k++) {
    const a: V3 = [p[i][0], p[i][1], p[i][2]], b: V3 = [p[j][0], p[j][1], p[j][2]], c: V3 = [p[k][0], p[k][1], p[k][2]];
    const bc = cross(b, c), ca = cross(c, a), ab = cross(a, b), det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2];
    if (Math.abs(det) < 1e-6) continue;
    const v = [0, 1, 2].map((q) => (bc[q] * p[i][3] + ca[q] * p[j][3] + ab[q] * p[k][3]) / det) as unknown as V3;
    if (p.every((e) => e[0] * v[0] + e[1] * v[1] + e[2] * v[2] <= e[3] + 1e-3)) out.push([v[0] + s.c[0], v[1] + s.c[1], v[2] + s.c[2]]);
  }
  corners.set(s, out);
  return out;
}

/** Left, top, right and bottom of a turned shape, seen from the front. */
function extent(s: Shape, m: readonly [V3, V3, V3]): [number, number, number, number] {
  let points: V3[], rx = 0, ry = 0;
  if (s.k === 'ball') {
    points = [s.c];
    rx = Math.hypot(m[0][0] * s.r[0], m[0][1] * s.r[1], m[0][2] * s.r[2]);
    ry = Math.hypot(m[1][0] * s.r[0], m[1][1] * s.r[1], m[1][2] * s.r[2]);
  } else if (s.k === 'rod') { points = [s.a, s.b]; rx = ry = s.r; } else points = cornersOf(s);
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const p of points) { const v = turn(m, p); left = Math.min(left, v[0]); right = Math.max(right, v[0]); top = Math.min(top, v[1]); bottom = Math.max(bottom, v[1]); }
  return [left - rx - 1, top - ry - 1, right + rx + 1, bottom + ry + 1];
}

/** Draws shapes into a picture of w x h dots; the origin of head space lies at (cx, cy). `rim` colours the light from behind. */
export function raster(shapes: readonly Shape[], pose: Pose, w: number, h: number, cx: number, cy: number, rim: string): Raster {
  const data = new Uint8ClampedArray(w * h * 4), depth = new Float32Array(w * h).fill(-Infinity), m = rotation(pose), edge = rgb(rim);
  const back = (x: number, y: number, z: number): V3 => [m[0][0] * x + m[1][0] * y + m[2][0] * z, m[0][1] * x + m[1][1] * y + m[2][1] * z, m[0][2] * x + m[1][2] * y + m[2][2] * z];
  const d = back(0, 0, -1), colors = shapes.map((s) => rgb(s.m.color));
  // Nearest hit of every dot; each shape is asked only about the dots it can cover.
  const hits = new Int16Array(w * h).fill(-1), normals = new Array<V3>(w * h);
  shapes.forEach((s, i) => {
    const [left, top, right, bottom] = extent(s, m);
    for (let y = Math.max(0, Math.floor(top + cy)); y < Math.min(h, bottom + cy); y++) for (let x = Math.max(0, Math.floor(left + cx)); x < Math.min(w, right + cx); x++) {
      const r = strike(s, back(x + 0.5 - cx, y + 0.5 - cy, 200), d), q = y * w + x;
      if (r && 200 - r[0] > depth[q]) { depth[q] = 200 - r[0]; normals[q] = r[1]; hits[q] = i; }
    }
  });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x, hit = hits[q];
    if (hit < 0) continue;
    const mat = shapes[hit].m, c = colors[hit], v = turn(m, normals[q]);
    let k = 1, gloss = 0;
    if (!mat.glow) {
      const lit = Math.max(0, v[0] * LIGHT[0] + v[1] * LIGHT[1] + v[2] * LIGHT[2]);
      const tone = 0.2 + 0.95 * lit;
      k = Math.floor(tone * TONES + BAYER[(y % 4) * 4 + (x % 4)] / 16) / TONES;
      gloss = (mat.shine ?? 0) * Math.max(0, v[0] * HALF[0] + v[1] * HALF[1] + v[2] * HALF[2]) ** 26;
      // A whole facet would turn white at once: flat faces only brighten.
      gloss = shapes[hit].k === 'hull' ? (gloss > 0.3 ? 0.16 : 0) : gloss > 0.55 ? 0.85 : gloss > 0.2 ? 0.35 : 0;
    }
    const behind = mat.glow ? 0 : Math.max(0, v[0] * 0.75 + v[1] * 0.1 - 0.35) * (1 - Math.max(0, v[2])) * 0.9;
    for (let i = 0; i < 3; i++) data[q * 4 + i] = Math.min(255, c[i] * k + gloss * 235 + edge[i] * behind);
    data[q * 4 + 3] = 255;
  }
  ink(data, depth, w, h);
  return { w, h, data, depth };
}

/** Dark line around the silhouette, and darker dots where one part stands well in front of another. */
function ink(data: Uint8ClampedArray, depth: Float32Array, w: number, h: number): void {
  const line: number[] = [], seam: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x, z = depth[q];
    const near = [x > 0 ? depth[q - 1] : -Infinity, x < w - 1 ? depth[q + 1] : -Infinity, y > 0 ? depth[q - w] : -Infinity, y < h - 1 ? depth[q + w] : -Infinity];
    if (z === -Infinity) { if (near.some((n) => n > -Infinity)) line.push(q); } else if (near.some((n) => n > z + 4)) seam.push(q);
  }
  for (const q of line) { data[q * 4] = INK[0]; data[q * 4 + 1] = INK[1]; data[q * 4 + 2] = INK[2]; data[q * 4 + 3] = 255; }
  for (const q of seam) for (let i = 0; i < 3; i++) data[q * 4 + i] *= 0.45;
}
