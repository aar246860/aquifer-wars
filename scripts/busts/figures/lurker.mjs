/** Biomass siege: a beetle as heavy as a tower, plates that sweep back, one horn of ivory, and violet light behind its lips. */
import { clamp, ellipsoid, fbm, horn, join, limb, mix, noise, pipe, smax, smin, smooth } from '../sdf.mjs';
import { only } from './common.mjs';
import { IVORY, around, boneOf, crag, fleshOf, gem, leaf, limbOf, lump, shellOf, sleeve, touch } from './brood.mjs';

/** From the picture (right, up, towards the viewer) to the figure, which stands nearly in profile. */
const YAW = 1.15, P = (x, y, z) => [Math.cos(YAW) * x - Math.sin(YAW) * z, y, Math.sin(YAW) * x + Math.cos(YAW) * z];

// ---- head --------------------------------------------------------------------------------------
const form = (px, y, z) => {
  const x = Math.abs(px);
  let d = smin(ellipsoid([0, 2.8, -1.5], [6.6, 5.2, 8.8])(x, y, z), limb([0, 2.2, 4], [0, 1.0, 12], 5.0, 3.9)(x, y, z), 2.6);
  // The boss of the horn, a beak under it, and lips that run back to the cheeks.
  d = smin(d, ellipsoid([0, 0.6, 12.8], [3.2, 3.4, 2.8])(x, y, z), 1.6);
  d = smin(d, limb([0, -1.2, 13.0], [0, -4.4, 13.0], 2.2, 1.0)(x, y, z), 1.3);
  return smin(d, limb([3.3, -1.7, 11.2], [6.0, -1.2, 0.6], 1.0, 1.7)(x, y, z), 1.3);
};
const eyes = [1, -1].map((s) => { const at = touch(form, [0, 2.3, 6.0], [s, 0.0, 0.12]); return gem(`eye${s > 0 ? 'L' : 'R'}`, at, 1.05, [at.n[0], at.n[1] - 0.05, at.n[2] + 0.3], only('head'), { sink: 0.42, tall: 0.85, lip: 0.5 }); });
const skull = (px, y, z) => {
  const x = Math.abs(px);
  let d = form(px, y, z);
  if (d > 3) return d - 0.8;
  // Wrinkles that gather around the horn.
  const h = Math.hypot(x, y - 1.4, z - 13.4);
  d += 0.2 * Math.sin(h * 2.3 + 1.6 * noise(px * 0.5, y * 0.5, z * 0.5)) * smooth(8.5, 4.6, h) * smooth(2.6, 3.6, h);
  d = smax(d, -ellipsoid([0, -5.4, 4.6], [4.5, 4.5, 8.0])(x, y, z), 0.8);
  d = smax(d, -(y + 2.7 + 0.12 * Math.max(0, z - 9) ** 2), 0.8);
  const calm = smooth(0.2, 1.3, Math.min(eyes[0].hole(px, y, z), eyes[1].hole(px, y, z)));
  d += (lump(px, y, z, 0.7) + crag(px, y, z, 0.5)) * (0.2 + 0.8 * calm);
  for (const e of eyes) d = smax(smin(d, e.socket(px, y, z), 0.5), -e.hole(px, y, z), 0.12);
  return d;
};
const plateSize = (w, t, root = 0.55) => (k) => [w * mix(root, 1, smooth(0, 0.3, k)) * Math.pow(1 - k, 0.8) + 0.2, t * (1 - 0.6 * k) + 0.12];
/** On the head: the roof over the eye, the cheek with its spur, two rows of crests. Left side; the right one is its mirror. */
const CROWN = [
  leaf([[2.4, 4.6, 10.2], [5.4, 5.6, 5.0], [7.4, 6.2, -1.4], [8.6, 4.8, -10.4]], [1, 0.62, 0.2], plateSize(3.1, 0.95), { camber: 0.42, torn: 0.1, salt: 1 }),
  leaf([[3.0, -1.2, 11.4], [6.2, -0.1, 4.0], [8.0, 0.2, -3.4], [9.4, -4.4, -11.6]], [1, 0.25, 0], plateSize(3.0, 1.0, 0.12), { camber: 0.3, torn: 0.1, salt: 4 }),
  leaf([[1.8, 6.6, 6.0], [3.8, 9.0, 0], [5.0, 10.6, -5.6], [5.6, 13.8, -11.0]], [1, 0.6, 0.2], plateSize(3.3, 1.0), { camber: 0.35, torn: 0.1, salt: 7 }),
  leaf([[0, 5.0, 9.0], [0, 8.0, 3.6], [0, 9.8, -1.6], [0, 11.6, -7.0]], [0, 0.6, 1], plateSize(1.9, 1.1), { camber: 0.35, torn: 0.08, salt: 9 }),
];
const crown = (px, y, z) => { const x = Math.abs(px); let d = Infinity; for (const f of CROWN) d = Math.min(d, f(x, y, z)); return d < 2 ? d + 0.42 * lump(px, y, z) + crag(px, y, z, 0.3) : d; };
const great = limbOf([[0, 1.0, 11.6], [0, 2.0, 15.6], [0, 6.4, 17.8], [0, 13.4, 16.2]], [0, 1, -0.6], (s, k, a) => 3.2 * Math.pow(1 - k, 0.72) + 0.06 + (0.07 * Math.sin(s * 3.1 + 0.6 * Math.sin(a * 2)) + 0.16 * noise(Math.cos(a) * 2.2, s * 0.14, Math.sin(a) * 2.2)) * smooth(1, 0.4, k), 9);
const nubs = join(horn([[0, 8.6, 0.6], [0, 11.6, -2.0], [0, 14.6, -7.4]], 1.3, 0.05), horn([[0, 7.0, 5.0], [0, 9.0, 4.2], [0, 10.4, 2.0]], 0.8, 0.05), horn([[1.6, 4.4, 9.4], [1.9, 6.0, 9.8], [2.1, 7.2, 9.2]], 0.75, 0.05), horn([[5.6, 5.0, 2.4], [6.8, 6.8, 2.0], [7.4, 8.2, 0.8]], 0.8, 0.05), horn([[3.9, -1.6, 10.6], [4.9, -2.6, 11.2], [5.2, -3.9, 11.6]], 0.6, 0.05));

// ---- mouth -------------------------------------------------------------------------------------
const jaw = (px, y, z) => {
  const x = Math.abs(px), a = Math.atan2(x, z - 1), r = Math.hypot(x / 0.62, z - 1);
  let d = Math.hypot(r - 8.2, (y + 9.2 - 0.1 * (z - 5)) * 0.85) - (1.15 + 0.25 * Math.cos(a * 2));
  d = smax(d, -(z + 2), 1);
  d = smin(d, limb([5.2, -2.6, -2.6], [5.3, -8.6, 0.6], 2.0, 1.7)(x, y, z), 1.6);
  d = smin(d, limb([0, -9.6, 8.6], [0, -8.2, 11.2], 1.4, 0.4)(x, y, z), 1.2);
  return d + 0.7 * lump(px, y, z) + crag(px, y, z, 0.4);
};
/** The light: a body of glowing matter that fills the mouth, drawn out into threads. */
const fibre = (x, y, z) => { const a = Math.atan2(x, z - 1), w = noise(x * 0.5, y * 0.45, z * 0.5); return 0.6 * (1 - Math.abs(noise(a * 5 + 1.6 * w, y * 0.22, 3))) ** 2 + 0.4 * (1 - Math.abs(noise(a * 11 + 2.5 * w, y * 0.3, 8))) ** 2; };
const ember = (x, y, z) => ellipsoid([0, -5.4, 2.6], [3.1, 4.4, 6.6])(x, y, z) - 0.8 * (fibre(x, y, z) - 0.5);
const string = (i, rim, r) => {
  const s = i % 2 ? 1 : -1, h = (q) => noise(i * 3.7 + q * 1.3, q * 2.1 + 0.5, 2.5), a = 0.1 + 1.55 * ((i >> 1) + 0.5 + 0.5 * h(1)) / 9, b = a + 0.5 * h(2);
  const top = [s * Math.sin(a) * 4.5 * rim, -1.8, 3.2 + Math.cos(a) * 7.8 * rim], low = [s * Math.sin(b) * 4.6 * rim, -9.4, 2.2 + Math.cos(b) * 7.4 * rim], mid = top.map((v, q) => mix(v, low[q], 0.5) + 1.3 * h(5 + q));
  return pipe([top, mid, low], (w, k) => r * (1 + 0.7 * h(9)) * (1.5 - 2.4 * k * (1 - k)), 6);
};
const web = (n, rim, r, salt) => { const fs = Array.from({ length: n }, (_, i) => string(i + salt, rim, r)); return (x, y, z) => { let d = Infinity; for (const f of fs) d = smin(d, f(x, y, z), 0.3); return d; }; };
const threads = web(18, 0.84, 0.14, 0), sinews = web(18, 1, 0.21, 40);
/** Raw gums that hang from the lips in strings. */
const gums = (px, y, z) => {
  const x = Math.abs(px);
  let d = limb([4.0, -2.2, 9.4], [5.4, -2.4, 0], 0.9, 1.6)(x, y, z);
  d = smin(d, limb([5.4, -2.6, 1.0], [5.0, -9.2, 0.8], 1.9, 1.3)(x, y, z), 1.2);
  return d + 0.36 * Math.sin(z * 2.7 + 2 * noise(px * 0.3, y * 0.25, z * 0.5)) * smooth(-1, -3, y) + 0.2 * fbm(px, y, z);
};
const hook = limbOf([[4.2, -1.0, -5.6], [7.8, -3.2, -2.2], [8.6, -7.0, 1.6], [8.0, -12.4, 4.6], [6.4, -17.8, 5.6]], [1, 0.2, 0.4], (s, k, a) => (2.25 * Math.pow(1 - k, 0.62) + 0.1) * (1 + (0.1 * Math.sin(a * 5 + s * 0.4) + 0.14 * noise(Math.cos(a) * 2, s * 0.18, Math.sin(a) * 2)) * (1 - 0.7 * k)) + 0.26 * Math.abs(Math.sin(s * 1.5 + 0.5 * noise(a, s * 0.3, 2))) ** 3 * (1 - k), 8);
const FEELERS = [
  [P(8.6, -7.7, 1.5), P(12.0, -8.2, 3.0), P(15.4, -6.0, 3.4), P(18.2, -2.6, 2.6), P(20.6, -3.4, 2)],
  [P(8.8, -8.3, 2.4), P(12.6, -9.8, 4.0), P(16.6, -8.6, 4.8), P(20.0, -7.0, 4), P(21.4, -10.4, 3.4)],
  [P(8.4, -8.7, 3.2), P(11.6, -11.2, 5.0), P(15.2, -12.0, 6.0), P(18.6, -11.4, 5), P(20.0, -15.2, 4.4)],
  [P(7.6, -8.9, 3.6), P(10.0, -12.0, 5.8), P(13.4, -14.6, 6.8), P(16.2, -15.4, 6.4), P(17.2, -19.6, 6)],
  [P(6.6, -9.1, 4.0), P(8.2, -12.6, 6.2), P(11.0, -16.4, 7.2), P(12.6, -20.4, 7), P(11.4, -25.0, 6.6)],
  [P(8.0, -8.5, -1.0), P(11.4, -11.4, -1.4), P(14.0, -11.0, -2), P(16.6, -14.0, -2.4), P(19.4, -14.4, -3)],
  [P(5.6, -9.5, 3.6), P(6.2, -13.4, 5.4), P(8.0, -18.0, 6.2), P(7.6, -23.0, 6), P(9.0, -27, 5.6)],
];
const feelers = FEELERS.map((p, i) => pipe(p, (s, k) => (0.62 - 0.03 * i) * Math.pow(1 - k, 0.7) + 0.13 + 0.03 * Math.sin(s * 5) * (1 - k), 8));

// ---- body --------------------------------------------------------------------------------------
const HULL = [
  leaf([[4.6, 3.4, -4.6], [8.4, 3.6, -8.6], [11.0, 1.6, -13.0], [12.0, -3.4, -18.6]], [0.9, 0.5, 0], plateSize(4.8, 1.2), { camber: 0.3, torn: 0.1, salt: 12 }),
  leaf([[2.4, 7.0, -6.0], [5.2, 9.0, -11.0], [7.4, 8.8, -16.0], [9.6, 6.0, -22]], [0.6, 0.85, 0], plateSize(4.6, 1.2), { camber: 0.35, torn: 0.1, salt: 15 }),
  leaf([[6.0, -4.4, -3.6], [9.2, -5.4, -7.0], [10.8, -7.6, -11.0], [11.6, -12.0, -15.6]], [1, 0.2, 0], plateSize(3.6, 1.1), { camber: 0.3, torn: 0.1, salt: 18 }),
  leaf([[7.2, -11.0, -6.0], [11.2, -12.0, -9.6], [13.0, -15.0, -13.6], [13.4, -20.4, -17.6]], [1, 0.35, 0], plateSize(4.0, 1.1), { camber: 0.3, torn: 0.1, salt: 21 }),
];
const hull = (px, y, z) => { const x = Math.abs(px); let d = Infinity; for (const f of HULL) d = Math.min(d, f(x, y, z)); return d < 2 ? d + 0.6 * lump(px, y, z) + crag(px, y, z, 0.42) : d; };
const LIMBS = [
  [[[5, -11, -7], [10.8, -13.0, -4.4], [12.4, -19, -1.6], [10.8, -31, 0]], 3.1], [[[6, -13, -11], [12.0, -18, -10.4], [14.0, -24, -9.4], [13.6, -33, -8]], 3.0], [[[3, -10, -3], [5.4, -16, 0.6], [6.6, -23, 3.0], [6.0, -33, 3.6]], 2.3],
];
const limbs = LIMBS.map(([p, r], i) => limbOf(p, [1, 0.3, 0.2], (s, k, a) => r * (0.85 + 0.28 * Math.sin(Math.PI * clamp(k * 1.5)) - 0.18 * k) * (1 + 0.07 * Math.sin(a * 4 + s * 0.35 + i) + 0.2 * sleeve(k, 0.05, 0.34) + 0.2 * sleeve(k, 0.34, 0.6) + 0.18 * sleeve(k, 0.6, 0.85)) + 0.1 * Math.sin(s * 1.7 + noise(a, s, i)), 7));
const trunk = (px, y, z) => {
  const x = Math.abs(px);
  let d = smin(ellipsoid([0, -10, -12], [9.6, 13, 13])(x, y, z), limb([0, 0, -5], [0, -9, -7], 6.2, 8)(x, y, z), 4);
  d = smin(d, ellipsoid([0, -23, -5], [10.5, 9, 10.5])(x, y, z), 3);
  d += (0.36 * Math.sin(z * 1.7 + y * 0.35 + 2.4 * noise(px * 0.3, y * 0.18, z * 0.3)) + 0.4 * Math.sin(Math.atan2(x, z + 5) * 11 + 2 * noise(px * 0.3, y * 0.15, z * 0.3)) * smooth(-3, 1, z)) * smooth(0, -6, y);
  return smax(d + 0.5 * fbm(px * 0.45, y * 0.35, z * 0.45) + crag(z, x, y, 0.45), -(y + 29), 0.5);
};

const H = only('head'), spine = (x, y, z) => { const k = smooth(-15, -7, z) * smooth(-13, -5, y); return { neck: k, body: 1 - k }; };
const hide = shellOf([0.225, 0.158, 0.165], [0.38, 0.235, 0.34], [0.4, 0.29, 0.19], { rough: 0.33 });
/** Where the nearest plate ends in a spur, it is bare horn. */
const spurred = (leaves) => (x, y, z, n, e) => { let best = Infinity, k = 0; for (const f of leaves) { const d = f(Math.abs(x), y, z); if (d < best) { best = d; k = f.line.share; } } const s = rimmed(x, y, z, n, e), m = 0.85 * smooth(0.78, 0.97, k); return { ...s, c: [mix(s.c[0], 0.58, m), mix(s.c[1], 0.46, m), mix(s.c[2], 0.34, m)] }; };
/** Tan along the rims of the plates, which are thin there. */
const rimmed = (x, y, z, n, e) => { const s = hide(x, y, z, n, e), m = 0.75 * smooth(0.25, 0.75, e); return { ...s, c: [mix(s.c[0], 0.5, m), mix(s.c[1], 0.36, m), mix(s.c[2], 0.26, m)] }; };
const light = (from, to, c = [0, -6.4, 6.5]) => (x, y, z) => ({ c: [0.16, 0.05, 0.2], rough: 0.2, metal: 0, glow: 1, mask: clamp(from + (to - from) * clamp(Math.hypot(x - c[0], (y - c[1]) * 1.3, z - c[2]) / 8) + 0.16 * fbm(x * 1.6, y * 0.6, z * 1.6)) });
const strain = (x, y) => { const k = smooth(-2.6, -8.6, y); return { head: 1 - k, maw: k }; };
export default {
  bones: [['body', null, [0, -24, -4]], ['neck', 'body', [0, -5, -11]], ['head', 'neck', [0, 0, -6]], ['maw', 'head', [0, -2.2, -2.6]], ['mandibleL', 'head', [5.8, -3.0, -1.6]], ['mandibleR', 'head', [-5.8, -3.0, -1.6]], ...FEELERS.map((p, i) => [`feeler${i}`, 'maw', p[0]])],
  parts: [
    { name: 'skull', kind: 'shell', f: skull, lo: [-9, -6, -11], hi: [9, 9.5, 17], v: 0.18, error: 0.026, soft: 0.09, paint: rimmed, bones: H },
    ...eyes.map((e) => e.part),
    { name: 'crown', kind: 'shell', f: crown, lo: [-11, -6, -13], hi: [11, 16, 12.5], v: 0.18, error: 0.028, soft: 0.09, paint: spurred(CROWN), bones: H },
    { name: 'horn', kind: 'bone', f: great, lo: [-4.2, -3, 9], hi: [4.2, 15.5, 23], v: 0.17, error: 0.014, worn: 0, paint: boneOf([0.36, 0.22, 0.17], IVORY, (x, y, z) => (y + 0.6 * z - 9) / 8), bones: H },
    { name: 'nubs', kind: 'bone', f: (x, y, z) => nubs(Math.abs(x), y, z), lo: [-9, -5, -8.5], hi: [9, 15.5, 13], v: 0.14, error: 0.02, worn: 0, paint: boneOf([0.26, 0.18, 0.16], IVORY, (x, y) => (Math.abs(y - 1) - 4) / 7), bones: H },
    { name: 'jaw', kind: 'shell', f: jaw, lo: [-9, -13.4, -6], hi: [9, -0.6, 13], v: 0.19, error: 0.032, soft: 0.09, paint: rimmed, bones: only('maw') },
    { name: 'ember', kind: 'gem', f: ember, lo: [-5, -10.6, -5.5], hi: [5, -0.5, 11.5], v: 0.18, error: 0.022, worn: 0, paint: (x, y, z, n) => { const q = light(0.22, 0.66)(x, y, z, n), f = fibre(x, y, z); return { ...q, mask: clamp(q.mask + 0.7 * smooth(0.7, 0.25, f)) }; }, bones: strain },
    { name: 'threads', kind: 'gem', f: threads, lo: [-6.5, -10.4, -0.5], hi: [6.5, -1.2, 12.5], v: 0.12, error: 0.018, worn: 0, paint: light(0.32, 0.8), bones: strain },
    { name: 'sinews', kind: 'flesh', f: sinews, lo: [-6.5, -10.4, -0.5], hi: [6.5, -1.2, 12.5], v: 0.13, error: 0.02, worn: 0, paint: (x, y, z) => { const k = smooth(2.2, 0.6, Math.abs(y + 5)); return { c: [mix(0.4, 0.5, k), mix(0.2, 0.18, k), mix(0.34, 0.75, k)], rough: 0.2, metal: 0 }; }, bones: strain },
    { name: 'gums', kind: 'flesh', f: gums, lo: [-8.5, -11.5, -3], hi: [8.5, 0, 11], v: 0.17, error: 0.028, worn: 0, paint: fleshOf([0.42, 0.2, 0.32], 0.14, 0.24), bones: strain },
    { name: 'hooks', kind: 'bone', f: (x, y, z) => hook(Math.abs(x), y, z), lo: [-11.5, -20, -8.5], hi: [11.5, 0.5, 7], v: 0.18, error: 0.022, worn: 0, paint: boneOf([0.25, 0.165, 0.15], [0.66, 0.54, 0.4], (x, y) => (-5.5 - y) / 9), bones: (x) => ({ [x > 0 ? 'mandibleL' : 'mandibleR']: 1 }) },
    ...feelers.map((f, i) => ({ name: `feeler${i}`, kind: 'flesh', f, ...around(FEELERS[i], 1.4), v: 0.15, error: 0.022, worn: 0, paint: (x, y, z) => { f(x, y, z); const k = f.way / 12; return { c: [mix(0.42, 0.37, k), mix(0.18, 0.205, k), mix(0.6, 0.36, k)], rough: 0.2, metal: 0 }; }, bones: (x, y, z) => { const k = smooth(0.3, 4, Math.hypot(x - FEELERS[i][0][0], y - FEELERS[i][0][1], z - FEELERS[i][0][2])); return { maw: 1 - k, [`feeler${i}`]: k }; } })),
    // Fills the figure, so that nothing shines through where a raised head uncovers what is never seen at rest.
    { name: 'core', kind: 'flesh', whole: true, f: join(limb([0, 1, -3], [0, -8, -9], 5.4, 7.4), limb([0, -3.6, -3.4], [0, -14, -6], 5.0, 8), ellipsoid([0, -22, -7], [8.6, 9, 9])), lo: [-10, -32, -18], hi: [10, 7, 5], v: 0.8, error: 0.2, worn: 0, paint: () => ({ c: [0.1, 0.055, 0.06], rough: 0.5, metal: 0 }), bones: (x, y, z) => { const k = smooth(-13, -6, y); return { body: 1 - k, neck: 0.5 * k, head: 0.5 * k }; } },
    { name: 'hull', kind: 'shell', f: hull, lo: [-17, -22, -24], hi: [17, 12.5, 0], v: 0.24, error: 0.045, soft: 0.11, paint: spurred(HULL), bones: spine },
    { name: 'limbs', kind: 'shell', f: (x, y, z) => { const ax = Math.abs(x); let d = Infinity; for (const f of limbs) d = Math.min(d, f(ax, y, z)); return d < 2 ? d + 0.5 * lump(x, y, z) + crag(z, x, y, 0.6) : d; }, lo: [-18.5, -29, -14], hi: [18.5, -5, 11], v: 0.24, error: 0.045, soft: 0.1, paint: (...a) => { const s = rimmed(...a); return { ...s, c: s.c.map((v) => v * 0.78) }; }, bones: only('body') },
    { name: 'trunk', kind: 'flesh', f: trunk, lo: [-13, -30, -26], hi: [13, 6, 7], v: 0.32, error: 0.055, worn: 0, soft: 0.12, paint: fleshOf([0.165, 0.1, 0.11], 0.12, 0.42), bones: spine },
  ],
};
