/** Broodmaster: a narrow mask of pale shell with a violet gem in the brow, a crown of frills, and arms that hang where a beard would be. */
import { bump, clamp, ellipsoid, fbm, horn, join, limb, mix, noise, smax, smin, smooth } from '../sdf.mjs';
import { only } from './common.mjs';
import { IVORY, around, boneOf, crag, fang, fleshOf, leaf, limbOf, lump, shellOf, unit } from './brood.mjs';

// ---- mask --------------------------------------------------------------------------------------
const form = (px, y, z) => {
  const x = Math.abs(px);
  let d = ellipsoid([0, 5.4, -2.4], [6.2, 7.4, 8.0])(x, y, z);
  // The ridge from the crown to the snout, cheekbones, and the skirt of the upper jaw.
  d = smin(d, limb([0, 9.6, 2.6], [0, 0.6, 6.6], 2.4, 2.2)(x, y, z), 3);
  d = smin(d, limb([0, 0.6, 6.6], [0, -5.2, 7.6], 2.1, 1.7)(x, y, z), 1.8);
  d = smin(d, limb([2.4, -0.6, 5.4], [7.2, 1.0, 1.0], 1.5, 1.5)(x, y, z), 1.8);
  return smin(d, limb([1.5, -4.6, 6.2], [3.8, -2.4, 3.4], 1.9, 2.3)(x, y, z), 2.2);
};
/** An eye lies in a frame of its own: long axis from the nose up to the temple. */
const eyeAt = (s) => {
  const n = unit([0.4 * s, 0.08, 0.91]), a = unit([0.8 * s, 0.5, -0.4]), b = unit([n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]), c = [3.55 * s, 1.35, 6.15];
  const at = (x, y, z, k = 1) => { const p = [x - c[0], y - c[1], z - c[2]], q = [a, b, n].map((w) => p[0] * w[0] + p[1] * w[1] + p[2] * w[2]); return ellipsoid([0, 0, 0], [1.75 * k, 0.86 * k, 0.9])(...q); };
  return { s, c, at, mask: (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]]; return Math.hypot((p[0] * a[0] + p[1] * a[1] + p[2] * a[2] + 0.12) / 1.75, (p[0] * b[0] + p[1] * b[1] + p[2] * b[2]) / 0.95) * 0.86; } };
};
const eyes = [eyeAt(1), eyeAt(-1)];
/** The gem in the brow: a tall diamond with facets. `lie` turns the figure's space to the plane of the brow. */
const GEM = [0, 7.6, 5.9], TILT = 0.42, lie = (x, y, z) => { const v = y - GEM[1], w = z - GEM[2]; return [x, v * Math.cos(TILT) - w * Math.sin(TILT), v * Math.sin(TILT) + w * Math.cos(TILT)]; };
const diamond = (x, y, z, k = 1) => { const [u, v, w] = lie(x, y, z); return (Math.abs(u) / (1.95 * k) + Math.abs(v) / (3.3 * k) + Math.abs(w) / 1.5 - 1) * 1.02; };
const outline = (u, v) => (Math.abs(u) / 1.95 + Math.abs(v) / 3.3 - 1) * 1.68;
const setting = (x, y, z) => { const [u, v, w] = lie(x, y, z); return Math.hypot(Math.max(0, Math.abs(outline(u, v) - 0.45) - 0.12), w - 0.25) - 0.42; };
const mask = (px, y, z) => {
  const x = Math.abs(px);
  let d = form(px, y, z);
  if (d > 3) return d - 1;
  // Brows: thick roofs that fall to the root of the nose.
  d = smin(d, limb([0.9, 0.9, 8.3], [4.5, 3.5, 6.9], 0.75, 1.0)(x, y, z), 0.6);
  d = smin(d, limb([4.5, 3.5, 6.9], [9.0, 5.8, 0.6], 1.0, 0.3)(x, y, z), 0.8);
  // A second fold over them and one that runs under the eye.
  d = smin(d, limb([2.4, 4.6, 7.0], [7.6, 8.0, 1.0], 0.5, 0.2)(x, y, z), 0.8);
  d = smin(d, limb([2.0, -0.7, 7.2], [6.8, 1.4, 3.4], 0.5, 0.75)(x, y, z), 0.6);
  // The nose: a blade.
  d = smin(d, limb([0, 4.4, 8.4], [0, -3.4, 9.6], 0.5, 0.42)(x, y, z), 1.1);
  // Hollow cheeks and long folds that run down to the teeth.
  d += 0.55 * bump(Math.hypot(x - 4.9, (y + 2.0) * 0.8, z - 4.2), 1.9);
  const low = smooth(0.6, -3, y);
  const fold = Math.atan2(x, z - 1) + 0.09 * noise(px * 0.5, y * 0.3, z * 0.5) + 0.02 * y;
  d -= (0.34 * (1 - Math.abs(Math.sin(fold * 9))) ** 2 + 0.14 * (1 - Math.abs(Math.sin(fold * 21 + 1))) - 0.16) * low;
  const near = Math.min(eyes[0].at(px, y, z, 1.1), eyes[1].at(px, y, z, 1.1), diamond(px, y, z, 1.25)), calm = smooth(0, 1.2, near);
  d += (lump(px, y, z, 0.6) + crag(px * 1.3, z, y, 0.5)) * (0.1 + 0.9 * calm);
  // The lower rim: torn between the teeth. Behind it the mouth.
  d = smax(d, -(y + 6.3 + 0.5 * Math.cos(Math.atan2(x, z - 2) * 6) - 0.1 * x), 0.5);
  d = smax(d, -ellipsoid([0, -6.6, 3.4], [3.3, 3.6, 4.0])(x, y, z), 0.5);
  for (const e of eyes) d = smax(d, -(e.at(px, y, z, 1.12) - 0.03), 0.25);
  d = smin(d, setting(px, y, z), 0.3);
  return smax(d, -(diamond(px, y, z) - 0.05), 0.08);
};

// ---- crown -------------------------------------------------------------------------------------
const spur = (w, t) => (k) => [w * mix(0.8, 1, bump(k - 0.3, 0.3)) * Math.pow(1 - k, 0.85) + 0.2, t * (1 - 0.65 * k) + 0.14];
/** The frill of one side: spurs in a fan with skin of shell between them. */
const FAN = [
  leaf([[3.0, 9.4, 1.0], [6.0, 12.4, -1.4], [7.4, 15.0, -2.8], [7.6, 17.4, -3.6]], [0.1, 0.35, 1], spur(1.8, 0.85), { camber: 0.3, torn: 0.1, salt: 2 }),
  leaf([[4.4, 8.0, 1.4], [9.0, 10.4, -1.0], [12.0, 12.6, -2.2], [13.6, 15.4, -2.8]], [0.1, 0.3, 1], spur(2.0, 0.85), { camber: 0.3, torn: 0.1, salt: 5 }),
  leaf([[5.4, 6.0, 1.8], [11.0, 6.8, -0.6], [15.0, 8.0, -1.6], [17.4, 12.0, -2.0]], [0.05, 0.25, 1], spur(2.7, 1.0), { camber: 0.3, torn: 0.1, salt: 8 }),
  leaf([[5.6, 3.6, 2.2], [10.4, 3.2, 0.2], [14.0, 3.6, -0.8], [16.2, 6.6, -1.2]], [0.05, 0.1, 1], spur(1.9, 0.85), { camber: 0.3, torn: 0.1, salt: 11 }),
  leaf([[5.6, 1.4, 2.6], [9.2, 0.2, 1.2], [12.0, -0.4, 0.4], [14.2, 1.6, 0]], [0.05, 0, 1], spur(1.5, 0.75), { camber: 0.25, torn: 0.1, salt: 14 }),
];
const web = (x, y, z) => { const c = (a, b, r) => limb(a, b, r, r * 0.8)(x, y, z); return Math.max(Math.min(c([4, 7.6, 0.4], [9.6, 9.6, -1.6], 3.0), c([5, 4.4, 1.0], [11.0, 5.2, -0.8], 3.2), c([5, 1.6, 1.6], [9.0, 1.4, 0.4], 2.4)), Math.abs(z - 2.6 + 0.4 * x) - 0.42); };
const CREST = [leaf([[0, 10.4, 3.4], [0, 13.0, 0.4], [0, 13.8, -3.4], [0, 14.6, -7.4]], [0, 1, 0.8], spur(1.3, 0.8), { camber: 0.5, torn: 0.08, salt: 20 }), leaf([[1.6, 10.8, 2.4], [2.8, 12.8, -0.4], [3.8, 13.8, -3], [4.4, 15.6, -5.6]], [0.2, 0.8, 0.8], spur(1.1, 0.7), { camber: 0.4, torn: 0.08, salt: 23 })];
/** Small barbs between the spurs. */
const barbs = join(...[[[7.6, 11.6, -1.2], [9.4, 14.2, -2.6]], [[12.0, 9.2, -1.2], [14.8, 10.4, -2.4]], [[11.4, 4.8, -0.2], [14.4, 5.0, -1.4]], [[9.0, 1.4, 0.8], [11.4, 1.6, -0.2]], [[8.0, -0.6, 1.8], [10.0, -2.4, 1.2]], [[5.4, 12.2, -0.8], [5.8, 14.8, -2.6]]].map(([a, b]) => horn([a, a.map((v, i) => mix(v, b[i], 0.6) - (i === 1 ? 0.5 : 0)), b], 0.6, 0.04)));
const LEAVES = [...FAN, ...CREST];
const crown = (px, y, z) => {
  const x = Math.abs(px);
  let d = web(x, y, z);
  let tip = 1;
  for (const f of LEAVES) { const e = f(x, y, z); if (e < 0.5) tip = Math.min(tip, smooth(1, 0.7, f.line.share)); d = smin(d, e, 0.7); }
  d = Math.min(d, barbs(x, y, z));
  if (d > 2) return d;
  // Ribs run out to the spurs.
  const a = Math.atan2(y - 4.5, x - 2);
  return d + 0.12 * Math.sin(a * 21 + 1.5 * noise(x * 0.4, y * 0.4, px > 0 ? 1 : 5)) * smooth(4, 6.5, x) + tip * (0.35 * lump(px, y, z) + 0.12 * fbm(px, y, z));
};

// ---- mouth -------------------------------------------------------------------------------------
const FANGS = [[0.55, 4.0, 0.5], [1.45, 3.4, 0.46], [2.25, 2.7, 0.42], [2.95, 2.3, 0.38], [3.6, 1.8, 0.34], [4.15, 1.4, 0.3]];
const fangs = join(...FANGS.map(([x, l, r]) => fang([x, -5.6, 8.1 - 0.25 * x * x], [-0.06 * x, -1, 0.12], l, r)));
const under = join(...[0.7, 1.7, 2.5].map((x, i) => fang([x, -9.1, 6.5 - 0.36 * x * x], [0.05, 1, 0.12], 1.6 - 0.25 * i, 0.32)));
const jaw = (px, y, z) => {
  const x = Math.abs(px), r = Math.hypot(x / 0.72, z - 2.4);
  let d = smax(Math.hypot(r - 4.0, (y + 9.5 - 0.3 * bump(x, 1.4)) * 0.8) - 0.95, -(z - 0.6), 0.6);
  d = smin(d, limb([3.0, -4.6, 0.6], [3.1, -9, 1.6], 1.1, 1.0)(x, y, z), 0.9);
  return d + 0.25 * Math.sin(Math.atan2(x, z - 2) * 11) * smooth(-10, -11, y) + 0.4 * lump(px, y, z);
};
const throat = (x, y, z) => ellipsoid([0, -7.4, 2.2], [2.5, 2.8, 2.6])(x, y, z) + 0.22 * Math.sin(Math.atan2(x, z) * 9 + y);

// ---- arms --------------------------------------------------------------------------------------
/** Way of each arm, its thickness, the side on which the suckers sit, and the bone it hangs from. The left ones; the right ones differ a little. */
const ARMS = [
  { p: [[5.6, -2.6, 0.4], [8.6, -8.2, 2.6], [13.2, -8.8, 3.6], [15.6, -3.0, 3.2], [16.6, 1.8, 2.4], [20.4, 4.6, 1.6]], r: 1.95, up: [-0.6, 1, 0.3], on: 'head' },
  { p: [[5.4, -4.4, 1.0], [8.4, -12.6, 4.2], [13.0, -15.6, 5.4], [17.2, -13.2, 5.0], [18.2, -8.6, 4.2], [16.4, -6.6, 4.4]], r: 1.8, up: [-0.3, 1, 0.3], on: 'body' },
  { p: [[5.6, -5.4, 1.6], [8.8, -15.0, 5.4], [11.4, -21.6, 6.8], [16.2, -22.8, 6.4], [21, -19.4, 5.4]], r: 1.9, up: [-0.2, 1, 0.35], on: 'body' },
  { p: [[4.0, -3.4, 3.8], [5.9, -9.8, 7.2], [4.2, -16.4, 9.2], [7.4, -23.0, 9.4], [5.4, -31, 8.6]], r: 1.85, up: [-1, 0, 0.12], on: 'head' },
  { p: [[5.2, -4.6, 2.2], [8.8, -11.6, 5.0], [7.6, -18.6, 6.6], [11.4, -24.2, 7.4], [15.4, -25.6, 7.0], [16.8, -23.2, 6.6]], r: 1.6, up: [0.9, 0.5, 0.25], on: 'body' },
  { p: [[1.9, -9.0, 4.8], [3.1, -14.0, 7.0], [1.3, -19.4, 8.0], [2.7, -24.4, 8.4], [1.9, -27.6, 9.4]], r: 1.15, up: [0.9, 0, 0.3], on: 'maw' },
  { p: [[0.7, -9.8, 4.0], [0.4, -15.6, 5.4], [1.6, -22.0, 6.2], [0.2, -31, 6.0]], r: 1.3, up: [-0.8, 0, 0.35], on: 'maw' },
];
const arms = ARMS.flatMap(({ p, r, up, on }, i) => [1, -1].map((s) => {
  const j = 2 * i + (s > 0 ? 0 : 1), points = p.map((q, k) => [q[0] * s + (s < 0 ? 0.9 * k * 0.35 * noise(i * 3.1, k * 1.7, 2) : 0), q[1] + (s < 0 ? 1.5 * noise(i * 2.3, k * 1.9, 6) * Math.min(1, k * 0.6) : 0), q[2]]);
  const width = (k) => r * (1.06 * Math.pow(1 - k, 0.62) * (1 - 0.18 * smooth(0, 0.12, 0.12 - k)) + 0.1);
  const cell = (way, k, a) => { const w = width(k), step = w * 0.86 + 0.12, l = ((way / step + (a > 0 ? 0 : 0.5)) % 1 + 1) % 1 - 0.5, q = (Math.abs(a) - 0.5) * w; return Math.hypot(l * step, q) / (w * 0.37); };
  const line = limbOf(points, [up[0] * s, up[1], up[2]], (way, k, a) => {
    const w = width(k), o = cell(way, k, a), sucker = o < 1.5 ? 0.13 * bump(o - 0.78, 0.45) - 0.1 * bump(o, 0.6) : 0;
    // Rings of muscle on the back, a flat belly for the suckers.
    return w * (1 - 0.07 * bump(a, 0.9) + sucker) + 0.05 * w * Math.sin(way * 4.4 + 0.8 * Math.cos(a) + noise(way * 0.5, j, 1)) * smooth(0.7, 1.3, Math.abs(a)) + 0.06 * w * noise(way * 0.7, a * 1.2, j);
  }, 7);
  return { j, points, line, cell, on, r };
}));
const armPaint = ({ line, cell, j }) => (x, y, z, n, edge) => {
  line(x, y, z);
  const k = line.share, a = line.turn, o = cell(line.way, k, a), m = fbm(x * 0.35, y * 0.35, z * 0.35 + j, 3), belly = smooth(1.1, 0.7, Math.abs(a)), ring = smooth(1.35, 1.0, o), pit = smooth(0.55, 0.2, o);
  let c = [mix(0.265, 0.275, k), mix(0.155, 0.15, k), mix(0.2, 0.26, k)].map((v) => v + 0.13 * m);
  c = c.map((v, i) => mix(v, [0.32, 0.195, 0.23][i], belly * 0.7)); c = c.map((v, i) => mix(v, [0.5, 0.33, 0.335][i], ring * 0.8)); c = c.map((v, i) => mix(v, [0.17, 0.075, 0.11][i], pit * 0.9));
  return { c: c.map((v) => clamp(v * (1 + 0.4 * Math.min(0, edge)))), rough: 0.24, metal: 0 };
};

// ---- body --------------------------------------------------------------------------------------
const trunk = (px, y, z) => {
  const x = Math.abs(px);
  let d = smin(ellipsoid([0, -22, -5], [13, 13, 9])(x, y, z), limb([0, 0, -4], [0, -12, -3.4], 5.6, 7.4)(x, y, z), 4);
  d = smin(d, limb([4, -12, -4], [17, -20, -5], 4.6, 4.2)(x, y, z), 3);
  return smax(d + 0.5 * Math.sin(x * 1.6 + 2 * noise(px * 0.3, y * 0.15, z * 0.3)) * smooth(-4, -9, y) + 0.5 * fbm(px * 0.4, y * 0.3, z * 0.4), -(y + 30), 0.5);
};
const MANTLE = [
  leaf([[3.0, -4.0, -6.0], [9.0, -5.4, -6.6], [14.6, -8.0, -7.0], [20.6, -7.4, -7.6]], [0, 0.6, 1], (k) => [4.0 * Math.pow(1 - k, 0.7) + 0.2, 1.1 - 0.6 * k], { camber: 0.3, torn: 0.12, salt: 31 }),
  leaf([[5.0, -9.0, -3.0], [11.0, -12.0, -2.4], [16.6, -15.4, -2.8], [22.4, -15.6, -3.6]], [0, 0.6, 1], (k) => [4.2 * Math.pow(1 - k, 0.7) + 0.2, 1.2 - 0.6 * k], { camber: 0.3, torn: 0.12, salt: 34 }),
];
const mantle = (px, y, z) => { const x = Math.abs(px), d = Math.min(MANTLE[0](x, y, z), MANTLE[1](x, y, z)); return d < 2 ? d + 0.7 * lump(px, y, z) : d; };

const H = only('head'), pale = shellOf([0.4, 0.31, 0.31], [0.47, 0.37, 0.41], [0.36, 0.28, 0.2], { rough: 0.36 }), dark = shellOf([0.24, 0.17, 0.175], [0.34, 0.22, 0.29], [0.36, 0.26, 0.18], { rough: 0.34 });
const spurred = (leaves, paint) => (x, y, z, n, e) => { let best = Infinity, k = 0; for (const f of leaves) { const d = f(Math.abs(x), y, z); if (d < best) { best = d; k = f.line.share; } } const s = paint(x, y, z, n, e), m = 0.8 * smooth(0.62, 0.95, k); return { ...s, c: [mix(s.c[0], 0.62, m), mix(s.c[1], 0.46, m), mix(s.c[2], 0.37, m)] }; };
const maskPaint = (x, y, z, n, e) => {
  const s = pale(x, y, z, n, e), low = 0.6 * smooth(-1, -5.5, y), eye = 0.7 * smooth(0.9, 0.1, Math.min(eyes[0].at(x, y, z, 1.12), eyes[1].at(x, y, z, 1.12))), [u, v] = lie(x, y, z), rim = 0.7 * bump(outline(u, v) - 0.45, 0.6) * smooth(2, 4, z);
  let c = s.c.map((q, i) => mix(q, [0.56, 0.45, 0.36][i], low)); c = c.map((q, i) => mix(q, [0.62, 0.5, 0.42][i], rim)); c = c.map((q, i) => mix(q, [0.2, 0.09, 0.17][i], eye));
  return { ...s, c: c.map((q) => clamp(q)) };
};
export default {
  bones: [['body', null, [0, -24, -4]], ['neck', 'body', [0, -11, -4]], ['head', 'neck', [0, -2, -3]], ['maw', 'head', [0, -4.6, 0.6]], ...arms.map(({ j, points, on }) => [`feeler${j}`, on, points[1]])],
  parts: [
    { name: 'mask', kind: 'shell', f: mask, lo: [-10.5, -8, -11.5], hi: [10.5, 14, 12], v: 0.15, error: 0.016, soft: 0.07, weight: (x, y, z) => (z < 1 ? 0.4 : 1.2), paint: maskPaint, bones: H },
    ...eyes.map((e) => ({ name: `eye${e.s > 0 ? 'L' : 'R'}`, kind: 'gem', whole: true, f: e.at, lo: e.c.map((v) => v - 2.2), hi: e.c.map((v) => v + 2.2), v: 0.11, error: 0.008, worn: 0, bones: H, paint: (x, y, z) => ({ c: [0.1, 0.03, 0.14], rough: 0.06, metal: 0, glow: 1, mask: clamp(0.03 + 1.05 * e.mask(x, y, z) ** 1.45) }) })),
    // Facets catch the light, the middle and the edges of the cut glow.
    { name: 'gem', kind: 'gem', whole: true, f: diamond, lo: [-2.4, 3.6, 3.4], hi: [2.4, 11.6, 8.4], v: 0.13, error: 0.0012, soft: 0.03, worn: 0, bones: H, paint: (x, y, z) => { const [u, v] = lie(x, y, z), q = Math.abs(u) / 1.95 + Math.abs(v) / 3.3, cut = Math.max(bump(u, 0.16), bump(v, 0.2)); return { c: [0.12, 0.03, 0.16], rough: 0.05, metal: 0, glow: 1, mask: clamp(0.3 + 0.46 * q - 0.2 * cut * (1 - 0.5 * q) + (u * v > 0 ? 0.12 : 0), 0.21, 1) }; } },
    { name: 'crown', kind: 'shell', f: crown, lo: [-19, -4, -9], hi: [19, 20, 6.5], v: 0.19, error: 0.026, soft: 0.08, paint: spurred(LEAVES, pale), bones: H },
    { name: 'fangs', kind: 'bone', f: (x, y, z) => fangs(Math.abs(x), y, z), lo: [-5, -10, 2.5], hi: [5, -4.4, 10], v: 0.11, error: 0.012, worn: 0, paint: boneOf([0.42, 0.31, 0.25], IVORY, (x, y) => (-5.6 - y) / 2), bones: H },
    { name: 'under', kind: 'bone', f: (x, y, z) => under(Math.abs(x), y, z), lo: [-3.6, -11, 3], hi: [3.6, -7.4, 8.4], v: 0.11, error: 0.014, worn: 0, paint: boneOf([0.36, 0.25, 0.22], IVORY, (x, y) => (y + 9) / 1.3), bones: only('maw') },
    { name: 'jaw', kind: 'flesh', f: jaw, lo: [-5.5, -13, -1.5], hi: [5.5, -3, 8.5], v: 0.17, error: 0.03, worn: 0, paint: fleshOf([0.24, 0.13, 0.17], 0.1, 0.3), bones: (x, y) => { const k = smooth(-4.4, -7.5, y); return { head: 1 - k, maw: k }; } },
    { name: 'throat', kind: 'gem', f: throat, lo: [-3.2, -11.6, -1], hi: [3.2, -4.4, 6.2], v: 0.2, error: 0.03, worn: 0, paint: (x, y, z) => ({ c: [0.14, 0.04, 0.16], rough: 0.25, metal: 0, glow: 1, mask: clamp(0.56 + 0.35 * fbm(x * 1.4, y * 0.8, z) + 0.08 * Math.abs(y + 8.4)) }), bones: (x, y) => { const k = smooth(-6, -10, y); return { head: 1 - k, maw: k }; } },
    ...arms.map((q) => ({
      name: `feeler${q.j}`, kind: 'flesh', f: q.line, ...around(q.points, q.r * 1.35), v: 0.18, error: 0.028, soft: 0.07, worn: 0, paint: armPaint(q),
      bones: (x, y, z) => { q.line(x, y, z); const w = q.line.way, k = smooth(1.5, 8, w); return q.on === 'body' ? { head: (1 - k) * 0.7, neck: (1 - k) * 0.3, [`feeler${q.j}`]: k } : { [q.on]: 1 - k, [`feeler${q.j}`]: k }; },
    })),
    // Fills the figure, so that nothing shines through where a raised head uncovers what is never seen at rest.
    { name: 'core', kind: 'flesh', whole: true, f: join(limb([0, 2, -4], [0, -12, -3.6], 5.0, 7), limb([0, -9, -1], [0, -16, 0], 3.6, 6), ellipsoid([0, -22, -4], [11, 10, 7.4])), lo: [-12, -33, -12], hi: [12, 7.5, 7], v: 0.8, error: 0.2, worn: 0, paint: () => ({ c: [0.1, 0.05, 0.07], rough: 0.5, metal: 0 }), bones: (x, y) => { const k = smooth(-14, -4, y); return { body: 1 - k, neck: k }; } },
    { name: 'mantle', kind: 'shell', f: mantle, lo: [-23.5, -21, -13], hi: [23.5, 1, 2], v: 0.3, error: 0.06, soft: 0.12, paint: spurred(MANTLE, dark), bones: only('body') },
    { name: 'trunk', kind: 'flesh', f: trunk, lo: [-22, -31, -15], hi: [22, 5, 6], v: 0.35, error: 0.08, worn: 0, soft: 0.12, paint: fleshOf([0.17, 0.09, 0.12], 0.08, 0.34), bones: (x, y) => { const k = smooth(-14, -4, y); return { neck: k, body: 1 - k }; } },
  ],
};
