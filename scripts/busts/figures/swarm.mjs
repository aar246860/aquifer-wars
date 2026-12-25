/** Swarm soldier: plates of shell over raw flesh, a gaping maw between two tusks, eyes that light up when it strikes. */
import { bump, clamp, ellipsoid, fbm, horn, join, limb, mix, noise, pipe, ridged, smax, smin, smooth, sphere } from '../sdf.mjs';
import { only } from './common.mjs';

const BONES = [['body', null, [0, -24, -4]], ['neck', 'body', [0, -12, -5]], ['head', 'neck', [0, -3, -3]], ['maw', 'head', [0, -2.4, -1.5]], ['tongue', 'maw', [0, -6.2, 1.5]],
  ['mandibleL', 'head', [6.2, -2.2, 3.4]], ['mandibleR', 'head', [-6.2, -2.2, 3.4]], ...[[-9.5, -12, 5], [9.5, -12, 5], [-5, -15, 7], [5, -15, 7], [-13, -13, 1], [13, -13, 1]].map((p, i) => [`feeler${i}`, 'body', p])];

const shellPaint = (x, y, z, n, edge) => {
  const m = fbm(x * 0.28, y * 0.28, z * 0.28, 4), q = noise(x * 0.9 + 4, y * 0.9, z * 0.9), up = clamp(n[1] * 0.5 + 0.5);
  // Brown with a breath of violet on top, tan where an edge is worn.
  const tan = clamp(edge * 0.9), c = [0.3 + 0.12 * m - 0.03 * up + 0.2 * tan, 0.235 + 0.09 * m + 0.17 * tan, 0.235 + 0.1 * m + 0.05 * up + 0.12 * tan].map((v) => v * (1 + 0.16 * q + (edge < 0 ? 0.6 * edge : 0)));
  return { c: c.map((v) => clamp(v)), rough: 0.36 + 0.14 * m, metal: 0, wear: 0.1 * q };
};
const fleshPaint = (x, y, z, n, edge) => { const m = fbm(x * 0.6, y * 0.6, z * 0.6, 3), deep = smooth(4, -1, z) * smooth(8, 4, Math.abs(x)); return { c: [mix(0.38, 0.13, deep) + 0.12 * m, mix(0.235, 0.055, deep) + 0.09 * m, mix(0.23, 0.06, deep) + 0.08 * m].map((v) => clamp(v * (1 + 0.5 * Math.min(0, edge)))), rough: 0.3, metal: 0 }; };
const bonePaint = (base, tip, axis) => (x, y, z, n, edge) => { const k = clamp(axis(x, y, z)), m = fbm(x * 0.7, y * 0.7, z * 0.7, 3); return { c: [mix(base[0], tip[0], k), mix(base[1], tip[1], k), mix(base[2], tip[2], k)].map((v) => clamp(v * (1 + 0.25 * m + 0.4 * Math.min(0, edge)))), rough: 0.34, metal: 0, mask: 0.75 * (1 - k) }; };
const IVORY = [0.68, 0.6, 0.47], ROOT = [0.3, 0.215, 0.185];

// ---- head -------------------------------------------------------------------------------------
const lump = (x, y, z, k = 1) => k * (0.34 * fbm(x * 0.42 + 2, y * 0.42, z * 0.42, 4) + 0.32 * (ridged(x * 0.23, y * 0.3, z * 0.16, 2) - 0.5));
/** A horn pressed flat, thin across its height. */
const blade = (points, r, k) => { const h = horn(points, r, 0.05), a = points[0], b = points[2]; return (x, y, z) => { const t = clamp((Math.abs(z - a[2]) + Math.abs(x - a[0])) / (Math.abs(b[2] - a[2]) + Math.abs(b[0] - a[0]))), m = mix(a[1], b[1], t); return h(x, m + (y - m) / k, z) * k; }; };
const FRILL = [blade([[5.6, 5.0, 3.0], [9.6, 5.4, -1.8], [13.6, 4.4, -7.4]], 2.6, 0.42), blade([[6.0, 1.9, 1.6], [9.4, 1.4, -2.6], [12.2, -0.6, -7.6]], 2.5, 0.42), blade([[3.0, 7.2, 1.4], [5.6, 8.6, -4.4], [7.6, 9.0, -10.4]], 2.4, 0.42), blade([[5.4, 0.2, 6.2], [7.9, -0.8, 3.2], [9.6, -3.0, -0.4]], 1.5, 0.5)];
const skull = (px, y, z) => {
  const x = Math.abs(px);
  let d = smin(ellipsoid([0, 3.0, -2.4], [7.0, 4.7, 9.4])(x, y, z), ellipsoid([0, 1.9, 6.4], [4.9, 2.9, 6.2])(x, y, z), 2.8);
  d = smin(d, ellipsoid([4.9, 0.6, 3.0], [2.8, 2.6, 4.4])(x, y, z), 2);
  // Brows like roofs over the eyes, a crest, and a snout with a hooked plate.
  d = smin(d, limb([1.3, 3.9, 10.6], [7.6, 5.0, 1.6], 0.7, 1.15)(x, y, z), 0.7);
  d = smin(d, limb([0, 4.6, 9.4], [0, 8.2, -5], 0.7, 1.5)(x, y, z), 1.5);
  d = smin(d, limb([0, 2.2, 11.4], [1.6, 0.5, 11.8], 0.7, 0.55)(x, y, z), 1.0);
  // Plates that sweep back over the cheeks and end in points.
  d = smin(d, Math.min(...FRILL.map((h) => h(x, y, z))), 0.45);
  d += 0.2 * Math.abs(Math.sin(z * 0.9 + x * 0.5 - y * 0.35)) ** 4 * smooth(3, -1, z);
  d = smax(d, -sphere([4.6, 2.2, 7.7], 1.5)(x, y, z), 0.5);
  d = smax(d, -sphere([3.1, 2.5, 10.55], 0.85)(x, y, z), 0.35);
  // The roof of the maw.
  d = smax(d, -ellipsoid([0, -2.6, 5.2], [4.6, 3.3, 7.0])(x, y, z), 0.8);
  return smax(d + lump(px, y, z), -(y + 1.6 + 0.16 * Math.max(0, z)), 1.0);
};
const EYES = [[4.35, 2.2, 7.5, 1.3], [2.9, 2.5, 10.25, 0.78]];
const flesh = (px, y, z) => {
  const x = Math.abs(px);
  let d = ellipsoid([0, -2.4, 0.2], [6.2, 5.6, 7.6])(x, y, z);
  d = smin(d, limb([5.7, 0.2, 4.4], [5.0, -7.2, 4.2], 1.7, 1.25)(x, y, z), 1.8);
  d = smin(d, limb([4.4, -0.5, 7.4], [1.4, -0.2, 11.0], 0.75, 0.6)(x, y, z), 0.8);
  d = smax(d, -ellipsoid([0, -3.6, 6.0], [4.3, 4.6, 7.8])(x, y, z), 0.9);
  // Folds run from jaw to jaw.
  return d + 0.24 * Math.sin(z * 2.4 + 1.2 * noise(px * 0.4, y * 0.35, z * 0.4) + x * 0.6) * smooth(3, 5.4, x) + 0.22 * fbm(px * 0.7, y * 0.7, z * 0.7);
};
const chin = (px, y, z) => {
  const x = Math.abs(px), a = Math.atan2(x, z - 0.5), r = Math.hypot(x / 0.78, z - 0.5);
  // A horseshoe that hangs open.
  let d = Math.hypot(r - 6.8, (y + 8.3 - 0.16 * (z - 6)) * 0.8) - (1.0 + 0.2 * Math.cos(a * 2));
  d = smax(d, -(z + 1.5), 1);
  d = smin(d, limb([4.9, -3.2, -1.2], [5.4, -7.6, 1.2], 1.6, 1.4)(x, y, z), 1.6);
  d = smin(d, limb([0, -9, 7.0], [0, -11.4, 7.6], 1.3, 0.35)(x, y, z), 1.2);
  return d + 0.7 * lump(px, y, z);
};
const floor = (x, y, z) => smax(ellipsoid([0, -8.4, 2.4], [4.7, 1.3, 5.4])(x, y, z), -(z + 3), 0.5) + 0.12 * fbm(x, y, z);
const tongueLine = pipe([[0, -6.6, -0.5], [0.2, -6.0, 3], [-0.3, -6.4, 6.4], [0.4, -7.3, 9.0]], (s, k) => 1.15 * (1 - k) + 0.2);
const tongue = (x, y, z) => tongueLine(x, y * 1.0 + 0.12 * bump(x, 0.35), z) - 0.06 * Math.sin(z * 5);

const fang = (root, dir, l, r) => horn([root, root.map((v, i) => v + dir[i] * l * 0.55), [root[0] + dir[0] * l * 0.85, root[1] + dir[1] * l, root[2] + dir[2] * l * 0.55]], r, 0.02);
const teeth = (n, wide, make) => join(...Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n - 0.5) * wide; return make(a, i); }));
const upperTeeth = teeth(23, 3.7, (a, i) => fang([Math.sin(a) * 4.5, 0.1 + 0.1 * Math.cos(a), 3.9 + Math.cos(a) * 7.2], [Math.sin(a) * 0.12, -1, 0.1 + 0.12 * Math.cos(a)], (i % 2 ? 1.7 : 2.7) + (Math.abs(a) < 0.5 ? 0.4 : 0) + 0.6 * noise(i * 3.1, 1, 1), i % 2 ? 0.34 : 0.46));
const lowerTeeth = teeth(21, 3.5, (a, i) => fang([Math.sin(a) * 5.1, -7.8 + 0.1 * Math.cos(a), 0.6 + Math.cos(a) * 6.8], [Math.sin(a) * -0.05, 1, 0.12], (i % 2 ? 1.6 : 2.6) + 0.6 * noise(i * 2.3, 5, 1), i % 2 ? 0.33 : 0.45));
const tusk = horn([[6.4, -1.6, 4.0], [8.0, -4.2, 7.2], [7.4, -9.0, 10.6], [4.9, -14.6, 12.6]], 1.75, 0.035), tuskRoot = (x, y, z) => ellipsoid([6.3, -1.4, 3.6], [2.2, 2.4, 2.4])(x, y, z) + 0.25 * fbm(x * 0.8, y * 0.8, z * 0.8);
const HORNS = [[[0, 7.6, -1.0], [0, 10.6, -3.4], [0, 12.0, -7.6], 1.15], [[2.6, 7.0, -3.4], [4.6, 10.0, -6.0], [5.6, 11.4, -10.0], 1.15], [[1.5, 6.2, 5.0], [2.0, 7.9, 3.8], [2.3, 8.9, 1.8], 0.6], [[4.6, 5.0, 4.8], [6.0, 6.9, 3.6], [6.9, 7.8, 1.4], 0.62]];
const horns = join(...HORNS.map(([a, b, c, r]) => horn([a, b, c], r, 0.05)));

// ---- back -------------------------------------------------------------------------------------
/** Plates that overlap like tiles, each with a torn rim. */
const PLATES = [[[0, -6.5, -6.0], [12.4, 9.4, 9.0], -8.0], [[0, -13.0, -5.4], [17.4, 10.8, 11.0], -14.5], [[0, -20.5, -5.0], [21.5, 12.5, 12.6], -23]];
const plates = (x, y, z) => {
  let d = Infinity;
  for (const [i, [c, r, low]] of PLATES.entries()) {
    const s = ellipsoid(c, r)(x, y, z), a = Math.atan2(x, z - c[2]), torn = low + 1.5 * Math.abs(((a * 2.3 + i * 0.5) % 1 + 1) % 1 - 0.5) * 2 + 0.5 * noise(a * 7, i, 1) + 0.1 * Math.abs(x);
    let e = smax(s, -(s + 1.05), 0.3);
    e = smax(e, torn - y, 0.45);
    // Open in front, where the throat is.
    e = smax(e, smooth(0, 9, z - c[2]) * 9 - Math.abs(x) * 0.95 + (i === 0 ? 1 : 0), 0.9);
    d = Math.min(d, e);
  }
  return d + lump(x, y, z, 1.15);
};
const SPIKES = [[[9.8, -2.0, -8], [13.0, 1.6, -10], [14.4, 4.4, -13.4], 1.5], [[13.6, -5.4, -6], [17.8, -2.4, -7.2], [20.8, -0.6, -10.4], 1.7], [[16.6, -10.6, -3], [21.0, -8.6, -3.2], [24.6, -8.4, -5.8], 1.5], [[11.4, -6.0, 1.0], [13.8, -4.4, 1.2], [15.6, -3.9, 0], 0.85], [[15.2, -13.4, 3.6], [18.0, -12.4, 4.2], [20.2, -12.6, 3.4], 0.9], [[19.0, -16.0, -2], [23.4, -15.0, -2], [26.6, -15.6, -3.6], 1.3]];
const spikes = join(...SPIKES.map(([a, b, c, r]) => horn([a, b, c], r, 0.05)));
const body = (x, y, z) => {
  let d = smin(ellipsoid([0, -20, -5], [15.5, 14.5, 9.6])(x, y, z), limb([0, -6, -5], [0, -16, -4.2], 6.4, 8.4)(x, y, z), 4);
  const ax = Math.abs(x);
  d = smin(d, limb([15.0, -17, -1], [18.2, -28, 3], 4.2, 3.6)(ax, y, z), 2.2);
  // Sinews.
  d += 0.38 * Math.sin(ax * 2.1 + 1.1 * noise(x * 0.3, y * 0.18, z * 0.3) * 2) * smooth(-7, -11, y) * smooth(-4, 1, z);
  return smax(d + 0.55 * fbm(x * 0.4, y * 0.3, z * 0.4), -(y + 29), 0.5);
};
const FEELERS = [[[-9.5, -12, 5], [-11.4, -15, 8.4], [-9.6, -19.4, 10.6], [-11.6, -23, 11]], [[9.5, -12, 5], [11.6, -14.6, 8.2], [10.4, -19, 10.8], [12.6, -22.4, 11.6]], [[-5, -15, 5.6], [-5.6, -18, 9.2], [-3.4, -21.6, 10.2], [-4.6, -25, 9.6]], [[5, -15, 5.6], [5.2, -18.4, 9.4], [6.6, -22, 10.2], [5.0, -25.4, 9.8]], [[-13, -13, 1], [-17, -14.4, 5], [-17.4, -18.6, 8.4], [-20, -21, 9]], [[13, -13, 1], [17, -15, 4.4], [18.6, -19, 7], [17.6, -23, 9]]];
const feelers = FEELERS.map((p) => pipe(p, (s, k) => 0.95 * (1 - k) ** 0.8 + 0.12 + 0.07 * Math.sin(s * 4)));

const H = only('head'), B = only('body'), M = only('maw');
const ball = ([x0, y0, z0, r], s) => ({
  name: `eye${s > 0 ? 'L' : 'R'}${r}`, kind: 'gem', whole: true, f: sphere([x0 * s, y0, z0], r), lo: [x0 * s - r - 0.4, y0 - r - 0.4, z0 - r - 0.4], hi: [x0 * s + r + 0.4, y0 + r + 0.4, z0 + r + 0.4], v: 0.15, error: 0.01, worn: 0, bones: H,
  // `mask` is the way from the middle of the pupil, which looks a little to the side.
  paint: (x, y, z) => { const v = [(x - x0 * s) / r, (y - y0) / r, (z - z0) / r], l = Math.hypot(0.42 * s, 0.1, 0.9); return { c: [0.05, 0.06, 0.2], rough: 0.06, metal: 0, glow: 1, mask: Math.acos(clamp((v[0] * 0.42 * s + v[1] * 0.1 + v[2] * 0.9) / l, -1, 1)) / 1.7 }; },
});
export default {
  bones: BONES,
  parts: [
    { name: 'skull', kind: 'shell', f: skull, lo: [-15, -5, -13], hi: [15, 11.5, 14.5], v: 0.18, error: 0.03, soft: 0.09, paint: shellPaint, bones: H },
    ...EYES.flatMap((e) => [ball(e, 1), ball(e, -1)]),
    { name: 'flesh', kind: 'flesh', f: flesh, lo: [-9, -10, -9], hi: [9, 5, 12.5], v: 0.2, error: 0.036, worn: 0, soft: 0.08, paint: fleshPaint, bones: (x, y) => { const k = smooth(-1.5, -7, y); return { head: 1 - k, maw: k }; } },
    { name: 'chin', kind: 'shell', f: chin, lo: [-9, -13.5, -5], hi: [9, -1, 11], v: 0.19, error: 0.034, soft: 0.09, paint: shellPaint, bones: M },
    { name: 'floor', kind: 'flesh', f: floor, lo: [-6, -11, -4], hi: [6, -6, 9], v: 0.22, error: 0.035, worn: 0, paint: fleshPaint, bones: M },
    { name: 'tongue', kind: 'flesh', f: tongue, lo: [-2.5, -9.5, -2.5], hi: [2.5, -4, 10], v: 0.16, error: 0.02, worn: 0, paint: (x, y, z) => ({ c: [0.52, 0.2, 0.26], rough: 0.2, metal: 0 }), bones: only('tongue') },
    { name: 'fangsU', kind: 'bone', f: upperTeeth, lo: [-6.5, -4.5, 0], hi: [6.5, 2.5, 13], v: 0.11, error: 0.016, worn: 0, paint: bonePaint(ROOT, IVORY, (x, y) => (0.7 - y) / 1.1), bones: H },
    { name: 'fangsD', kind: 'bone', f: lowerTeeth, lo: [-6.5, -9, -1.5], hi: [6.5, -3.5, 10], v: 0.11, error: 0.016, worn: 0, paint: bonePaint(ROOT, IVORY, (x, y) => (y + 7.6) / 1.1), bones: M },
    { name: 'tusks', kind: 'bone', f: (x, y, z) => tusk(Math.abs(x), y, z), lo: [-10.5, -16, 2], hi: [10.5, 1, 14.5], v: 0.15, error: 0.018, worn: 0, paint: bonePaint([0.4, 0.22, 0.2], IVORY, (x, y) => (-2.5 - y) / 7), bones: (x) => ({ [x > 0 ? 'mandibleL' : 'mandibleR']: 1 }) },
    { name: 'roots', kind: 'flesh', f: (x, y, z) => tuskRoot(Math.abs(x), y, z), lo: [-9.5, -5, 0], hi: [9.5, 2, 7], v: 0.2, error: 0.03, worn: 0, paint: fleshPaint, bones: (x) => ({ head: 0.5, [x > 0 ? 'mandibleL' : 'mandibleR']: 0.5 }) },
    { name: 'horns', kind: 'bone', f: (x, y, z) => horns(Math.abs(x), y, z), lo: [-15, 2, -10], hi: [15, 15, 7], v: 0.16, error: 0.022, worn: 0, paint: bonePaint([0.2, 0.15, 0.145], [0.56, 0.46, 0.35], (x, y, z) => Math.max((y - 7.6) / 5, (Math.abs(x) - 7) / 5)), bones: H },
    { name: 'plates', kind: 'shell', f: plates, lo: [-24, -25, -19], hi: [24, 4.5, 9], v: 0.28, error: 0.05, soft: 0.12, paint: shellPaint, bones: (x, y) => { const k = smooth(-9, 0, y); return { neck: k, body: 1 - k }; } },
    { name: 'spikes', kind: 'bone', f: (x, y, z) => spikes(Math.abs(x), y, z), lo: [-28, -18, -15], hi: [28, 6, 6], v: 0.19, error: 0.026, worn: 0, paint: bonePaint([0.2, 0.15, 0.145], [0.58, 0.47, 0.36], (x, y) => (Math.hypot(x, y + 12) - 15) / 7), bones: (x, y) => { const k = smooth(-8, 0, y); return { neck: k, body: 1 - k }; } },
    // Fills the figure, so that nothing shines through where a raised head uncovers what is never seen at rest.
    { name: 'core', kind: 'flesh', whole: true, f: join(limb([0, -3, -5], [0, -12, -5], 4.2, 6), ellipsoid([0, -20, -5.5], [13, 11, 7.6])), lo: [-14, -32, -14], hi: [14, 2, 3], v: 0.8, error: 0.2, worn: 0, paint: () => ({ c: [0.1, 0.05, 0.05], rough: 0.5, metal: 0 }), bones: (x, y) => { const k = smooth(-14, -5, y); return { neck: k, body: 1 - k }; } },
    { name: 'body', kind: 'shell', f: body, lo: [-24, -30, -16], hi: [24, -1, 9], v: 0.32, error: 0.06, soft: 0.12, paint: (x, y, z, n, e) => { const s = shellPaint(x, y, z, n, e), k = 0.55 * smooth(8, 3, Math.abs(x)); return { ...s, c: [mix(s.c[0], 0.36, k), mix(s.c[1], 0.225, k), mix(s.c[2], 0.2, k)] }; }, bones: (x, y) => { const k = smooth(-14, -5, y); return { neck: k, body: 1 - k }; } },
    ...feelers.map((f, i) => ({ name: `feeler${i}`, kind: 'flesh', f, lo: [0, 1, 2].map((q) => Math.min(...FEELERS[i].map((p) => p[q])) - 2), hi: [0, 1, 2].map((q) => Math.max(...FEELERS[i].map((p) => p[q])) + 2), v: 0.19, error: 0.045, worn: 0, paint: (x, y, z) => ({ c: [0.3, 0.19, 0.22], rough: 0.28, metal: 0 }), bones: (x, y) => { const k = smooth(FEELERS[i][0][1] - 0.5, FEELERS[i][0][1] - 4, y); return { body: 1 - k, [`feeler${i}`]: k }; } })),
  ],
};
