/** Extractor: a spider under a domed carapace, a cluster of blue eyes, two great mandibles and legs that never keep still. */
import { bump, clamp, ellipsoid, fbm, horn, join, limb, mix, noise, pipe, ridged, smax, smin, smooth } from '../sdf.mjs';
import { only } from './common.mjs';
import { IVORY, around, boneOf, fang, fleshOf, crag, gem, limbOf, lump, shellOf, sleeve, touch } from './brood.mjs';

/** From the picture (right, up, towards the viewer) to the figure, which stands turned by this much. */
const YAW = 0.5, P = (x, y, z) => [Math.cos(YAW) * x - Math.sin(YAW) * z, y, Math.sin(YAW) * x + Math.cos(YAW) * z];

// ---- legs --------------------------------------------------------------------------------------
/** Hip, knee, foot, as seen in the picture; thickness. */
const LEGS = [
  [P(-5, -15, 3), P(-11.6, -5.2, 6), P(-18, -22, 10), 2.7],
  [P(-4, -20, 5), P(-8.4, -16.4, 9.4), P(-5, -32, 14), 2.3],
  [P(-6, -12, -4), P(-15.4, -1.0, -5), P(-22, -17, -2), 2.4],
  [P(-6, -10, -8), P(-14.2, 6.6, -14), P(-22, -7, -16), 2.0],
  [P(6, -14, -2), P(15.4, -7.6, 1), P(20.5, -25, 5), 2.5],
  [P(4, -22, 4), P(12, -21.4, 3), P(16, -35, 7), 2.1],
  [P(6, -10, -8), P(16.4, 0.4, -9), P(22, -16, -9), 2.2],
  [P(6, -9, -11), P(13.0, 7.2, -16), P(20.5, -7, -19), 1.8],
];
const legs = LEGS.map(([hip, knee, foot, r], i) => {
  const lift = hip.map((v, q) => mix(v, knee[q], 0.55) + (q === 1 ? 2.2 : 0)), out = knee.map((v, q) => mix(v, foot[q], 0.4) + (knee[q] - hip[q]) * 0.2), up = [knee[0] - (hip[0] + foot[0]) / 2, 8, knee[2] - (hip[2] + foot[2]) / 2 + 2];
  /** Across: a keel on the outer side, flat flanks, a soft belly. */
  const across = (a) => 0.13 * bump(a, 0.55) - 0.07 * bump(Math.abs(a) - 0.75, 0.4) + 0.05 * bump(Math.abs(a) - 1.35, 0.4) - 0.1 * bump(Math.abs(a) - 2.0, 0.4) - 0.06 * smooth(2.2, 3, Math.abs(a));
  const thorns = (s, a, gap) => 0.34 * bump(a + 0.05, 0.3) * Math.max(0, Math.sin((s / gap) * Math.PI * 2)) ** 3;
  const femur = limbOf([hip, lift, knee], up, (s, k, a) => r * (0.62 + 0.3 * smooth(0, 0.75, k) - 0.12 * smooth(0.85, 1, k)) * (1 + across(a) + 0.16 * sleeve(k, 0.3, 0.86)), 6);
  // The shank: a cap at the knee, a long sleeve, and a thinner one below.
  const shank = limbOf([knee, out, foot], up, (s, k, a) => r * (0.86 + 0.2 * Math.sin(Math.PI * clamp((k + 0.05) / 0.62)) - 0.46 * smooth(0.52, 1, k)) * (1 + across(a) + 0.2 * sleeve(k, -0.1, 0.12) + 0.24 * sleeve(k, 0.12, 0.6) + 0.2 * sleeve(k, 0.6, 0.86) + thorns(s, a, r * 0.95) * smooth(0.14, 0.2, k)), 6);
  const f = (x, y, z) => {
    let d = smin(femur(x, y, z), Math.hypot(x - knee[0], y - knee[1], z - knee[2]) - r * 0.93, 0.5);
    d = Math.min(d, shank(x, y, z));
    return d + 0.1 * r * (ridged(x * 0.6 + i, y * 0.3, z * 0.6, 2) - 0.45) + 0.14 * fbm(x * 1.1, y * 1.1, z * 1.1, 3);
  };
  return { f, shank, hip, knee, foot, r, i };
});
const legShell = shellOf([0.2, 0.142, 0.132], [0.27, 0.175, 0.215], [0.32, 0.24, 0.16], { rough: 0.27 });

// ---- head --------------------------------------------------------------------------------------
const form = (px, y, z) => {
  const x = Math.abs(px);
  let d = smin(ellipsoid([0, 3.4, -1.6], [8.7, 7.7, 9.6])(x, y, z), ellipsoid([0, 0.6, 4.4], [6.8, 6.4, 6.4])(x, y, z), 3);
  return smin(d, limb([0, -1.2, 8.4], [0, -4.2, 9.4], 2.5, 1.7)(x, y, z), 2.6);
};
/** Lower rim of the carapace: high at the back, down to the root of the mandibles in front. Negative above it. */
const rim = (x, y, z) => mix(4.4, -2.7, smooth(-8.5, 5.5, z)) + 0.35 * Math.sin(z * 1.3 + 0.6) + 0.5 * noise(z * 0.7, 3, x > 0 ? 1 : 4) - y;
const EYES = [['A', [3.1, 0, 1], 5.5, 1.75], ['B', [3.0, 0, 1], 1.4, 1.65], ['C', [8.0, 0, 6.2], 3.0, 1.2], ['D', [8.2, 0, 4.4], 7.0, 0.85]];
const hull = (x, y, z) => form(x, y, z) - 0.5;
const eyes = [1, -1].flatMap((s) => EYES.map(([name, d, y, r]) => {
  // The front pair looks ahead, the others to the sides.
  const front = name < 'C', at = front ? touch(hull, [d[0] * s, y, 0], [0, 0, 1]) : touch(hull, [0, y - 1.5, 0], [d[0] * s, 1, d[2]]);
  return gem(`eye${name}${s > 0 ? 'L' : 'R'}`, at, r, [at.n[0] * 0.75 - 0.18, at.n[1] * 0.6 + 0.05, at.n[2] + 0.35], only('head'), { sink: 0.42, tall: name === 'A' ? 1.1 : 1, lip: 0.3 + 0.14 * r });
}));
/** Swept ridges: over the upper eyes to the crown, and from the side eyes to the brim. */
const folds = join(pipe([[1.2, 6.4, 8.0], [3.4, 8.6, 6.4], [5.4, 9.9, 1.4], [5.0, 10.6, -4]], (s, k) => 0.62 * (1 - 0.7 * k) + 0.1, 6), pipe([[5.6, 4.9, 6.6], [8.1, 5.4, 2.2], [9.4, 6.0, -3], [9.6, 6.6, -8]], (s, k) => 0.6 * (1 - 0.4 * k), 6), pipe([[4.6, -0.4, 8.0], [7.4, 0.2, 5.0], [9.4, 2.4, -0.6]], (s, k) => 0.5 * (1 - 0.5 * k), 6));
const carapace = (x, y, z) => {
  const ax = Math.abs(x), d = form(x, y, z), e = rim(x, y, z), back = smooth(0, -8, z);
  if (d > 4) return d - 1.6;
  // The plate stands off at the back like the brim of a helmet, and its lip is rolled.
  let s = d - 0.5 - 2.2 * back * smooth(-5, -0.4, e) - 0.34 * bump(e + 0.45, 0.6) + 0.3 * bump(e + 1.5, 0.6);
  // A mask down the middle, wide at the brow and narrow at the mouth, between two seams.
  const mask = ax - (0.9 + 0.2 * Math.max(0, y + 3)), front = smooth(2.5, 6, z);
  s += 0.42 * bump(mask, 0.42) * front - 0.3 * smooth(0.2, -0.8, mask) * front;
  // Seams over the crown, wrinkles above the mouth.
  s += 0.3 * bump(ax - 2.4 - 0.12 * (4 - z), 0.35) * smooth(5, 1, z) * smooth(5, 8, y) + 0.22 * bump(z + 1.4 - 0.2 * ax, 0.4) * smooth(4, 7, y);
  s += 0.2 * Math.sin(y * 3.4 + ax * 1.6) * smooth(0.5, -2, y) * smooth(5, 8, z);
  s = smax(s, -(s + 1.2), 0.3);
  s = smax(s, e, 0.4);
  const calm = smooth(0.2, 1.4, Math.min(...eyes.map((q) => q.hole(x, y, z))));
  s = mix(s, smin(s, folds(ax, y, z), 0.9), calm);
  s += (lump(x, y, z, 0.8) + crag(x, y, z, 0.62)) * (0.15 + 0.85 * calm);
  for (const eye of eyes) s = smin(s, eye.socket(x, y, z), 0.4);
  for (const eye of eyes) s = smax(s, -eye.hole(x, y, z), 0.12);
  return s;
};
/** What bulges out under the carapace: cheeks in folds, and the ball joints of the mandibles. */
const cheeks = (px, y, z) => {
  const x = Math.abs(px);
  let d = ellipsoid([0, -0.2, -1.2], [8.5, 6.6, 8.8])(x, y, z);
  d = smin(d, ellipsoid([5.0, -3.6, 5.2], [2.7, 2.9, 3.4])(x, y, z), 1.6);
  d = smin(d, ellipsoid([0, -3.6, 4.4], [4.2, 3.4, 5.0])(x, y, z), 1.8);
  return d + 0.5 * Math.sin(z * 1.5 + y * 0.9 + 1.5 * noise(px * 0.4, y * 0.4, z * 0.4)) * smooth(4, 0, z) + 0.3 * fbm(px * 0.7, y * 0.7, z * 0.7);
};
const pincer = horn([[5.2, -3.6, 6.6], [7.7, -6.8, 9.8], [7.6, -12.0, 12.0], [3.6, -17.6, 11.4]], 2.35, 0.03);
/** The cuff of shell from which a mandible grows. */
const cuffLine = pipe([[5.0, -3.0, 5.8], [6.5, -5.0, 8.2], [7.5, -7.0, 9.8]], (s, k) => 2.45 - 0.12 * k + 0.2 * Math.sin(s * 3.6), 6);
const cuffs = (px, y, z) => { const x = Math.abs(px), d = cuffLine(x, y, z), w = cuffLine.way; return smax(d, (w - 3.9 - 0.8 * noise(x * 0.8, y * 0.8, z * 0.8)) * 0.8, 0.3) + 0.2 * fbm(px, y, z); };
const PALPS = [[1.0, -4.6, 10.4, 4.6, 0.62], [2.35, -4.0, 9.6, 5.2, 0.6], [3.6, -4.0, 8.4, 4.0, 0.5]];
const palps = join(...PALPS.map(([x, y, z, l, r], i) => fang([x, y, z], [0.1 * i - 0.12, -1, 0.34 - 0.1 * i], l, r)));
const lip = (px, y, z) => { const x = Math.abs(px); let d = Infinity; for (const [a, b, c, , r] of PALPS) d = smin(d, limb([a * 0.9, b + 1.2, c - 1.2], [a, b - 0.5, c + 0.1], r * 1.5, r * 1.35)(x, y, z), 0.4); return d + 0.12 * fbm(px * 1.4, y * 1.4, z * 1.4); };

// ---- body --------------------------------------------------------------------------------------
const trunk = (x, y, z) => {
  const ax = Math.abs(x);
  let d = smin(ellipsoid([0, -17, -7], [10.5, 9.5, 11])(x, y, z), limb([0, -4, -6], [0, -13, -5], 5.6, 7.2)(x, y, z), 4);
  d = smin(d, ellipsoid([0, -27, -2], [11.5, 10, 9.5])(x, y, z), 3);
  // Sinews under the head, a seam down the middle of the chest.
  d += 0.42 * Math.sin(ax * 2.0 + 2.2 * noise(x * 0.3, y * 0.2, z * 0.3)) * smooth(-6, -10, y) * smooth(-6, 0, z);
  return smax(d + 0.6 * fbm(x * 0.4, y * 0.35, z * 0.4), -(y + 29), 0.5);
};
const PLATES = [[[0, -7.4, -7.6], [9.6, 7.6, 8.4], -7.4], [[0, -13.4, -8.4], [13.2, 9.4, 10.4], -13.6], [[0, -20.4, -8.6], [15.4, 10.4, 11.6], -21]];
const plates = (x, y, z) => {
  let d = Infinity;
  for (const [i, [c, r, low]] of PLATES.entries()) {
    const s = ellipsoid(c, r)(x, y, z), a = Math.atan2(x, z - c[2]), torn = low + 1.3 * Math.abs(((a * 2.1 + i * 0.5) % 1 + 1) % 1 - 0.5) * 2 + 0.5 * noise(a * 7, i, 1);
    d = Math.min(d, smax(smax(smax(s, -(s + 1), 0.3), torn - y, 0.45), smooth(-3, 7, z - c[2]) * 8 - Math.abs(x) * 0.8, 0.9));
  }
  return d + lump(x, y, z, 1.1);
};

const H = only('head'), M = only('maw'), spine = (x, y) => { const k = smooth(-14, -5, y); return { neck: k, body: 1 - k }; };
const crown = shellOf([0.225, 0.175, 0.162], [0.29, 0.218, 0.232], [0.36, 0.28, 0.19], { rough: 0.33 }), soft = fleshOf([0.29, 0.18, 0.165], 0.1, 0.32);
const root = boneOf([0.36, 0.2, 0.15], IVORY, (x, y) => (-5 - y) / 9);
export default {
  bones: [['body', null, [0, -24, -4]], ['neck', 'body', [0, -10, -6]], ['head', 'neck', [0, -3, -4]], ['maw', 'head', [0, -3, 4]], ['mandibleL', 'head', [5.0, -3.4, 5.4]], ['mandibleR', 'head', [-5.0, -3.4, 5.4]], ...LEGS.map(([hip], i) => [`feeler${i}`, 'body', hip])],
  parts: [
    { name: 'carapace', kind: 'shell', f: carapace, lo: [-11.5, -8, -13.5], hi: [11.5, 13, 13], v: 0.18, error: 0.028, soft: 0.09, paint: (x, y, z, n, e) => { const near = Math.min(...eyes.map((q) => q.socket(x, y, z))), s = crown(x, y, z, n, near < 0.5 ? e * 0.4 : e), v = 0.6 * smooth(0.7, 0, near), k = 0.6 * bump(rim(x, y, z) + 0.35, 0.7); return { ...s, c: [mix(mix(s.c[0], 0.46, k), 0.17, v), mix(mix(s.c[1], 0.32, k), 0.105, v), mix(mix(s.c[2], 0.23, k), 0.16, v)] }; }, bones: H },
    ...eyes.map((e) => e.part),
    { name: 'cheeks', kind: 'flesh', whole: true, f: cheeks, lo: [-10, -8.5, -11], hi: [10, 7.5, 11], v: 0.24, error: 0.05, worn: 0, soft: 0.09, paint: soft, bones: H },
    { name: 'pincers', kind: 'bone', f: (x, y, z) => pincer(Math.abs(x), y, z), lo: [-10, -19.5, 4], hi: [10, -1, 14.5], v: 0.15, error: 0.017, worn: 0, paint: root, bones: (x) => ({ [x > 0 ? 'mandibleL' : 'mandibleR']: 1 }) },
    { name: 'cuffs', kind: 'shell', f: cuffs, lo: [-10.5, -10.5, 2.5], hi: [10.5, 0, 13], v: 0.17, error: 0.026, paint: crown, bones: (x) => ({ head: 0.35, [x > 0 ? 'mandibleL' : 'mandibleR']: 0.65 }) },
    { name: 'palps', kind: 'bone', f: (x, y, z) => palps(Math.abs(x), y, z), lo: [-5, -10.5, 7], hi: [5, -3, 13.5], v: 0.11, error: 0.014, worn: 0, paint: boneOf([0.34, 0.2, 0.15], IVORY, (x, y) => (-5 - y) / 3.4), bones: M },
    { name: 'lip', kind: 'flesh', f: lip, lo: [-5.5, -6.5, 5], hi: [5.5, -1, 12.5], v: 0.16, error: 0.025, worn: 0, paint: soft, bones: M },
    { name: 'plates', kind: 'shell', f: plates, lo: [-17, -22, -21], hi: [17, 2, 4], v: 0.28, error: 0.055, soft: 0.12, paint: crown, bones: spine },
    { name: 'trunk', kind: 'flesh', f: trunk, lo: [-13, -30, -19], hi: [13, 2, 9], v: 0.32, error: 0.07, worn: 0, soft: 0.12, paint: fleshOf([0.17, 0.1, 0.1], 0.08, 0.34), bones: spine },
    // Fills the figure, so that nothing shines through where a raised head uncovers what is never seen at rest.
    { name: 'core', kind: 'flesh', whole: true, f: join(limb([0, -2, -3], [0, -12, -5], 5.2, 6.6), limb([0, -3.6, 3.6], [0, -9, 0], 3.0, 4.6), ellipsoid([0, -22, -5], [8.8, 9, 8])), lo: [-10, -32, -14], hi: [10, 4.5, 8], v: 0.8, error: 0.2, worn: 0, paint: () => ({ c: [0.1, 0.055, 0.055], rough: 0.5, metal: 0 }), bones: (x, y, z) => { const k = smooth(-13, -7, y); return { body: 1 - k, neck: k * smooth(-3, -9, y), head: k * smooth(-9, -3, y) }; } },
    ...legs.map(({ f, shank, hip, knee, foot, r, i }) => ({
      name: `leg${i}`, kind: 'shell', f, ...around([hip, knee, [knee[0], knee[1] + 2, knee[2]], foot], r * 1.7), v: 0.22, error: i % 4 === 3 ? 0.07 : 0.04, soft: 0.09,
      // Rings of rust at the joints, violet on the swellings.
      paint: (x, y, z, n, e) => { const s = legShell(x, y, z, n, e), w = (shank(x, y, z), shank.way), k = 0.35 * bump(w - 1, 1.6), far = i % 4 === 3 ? 0.7 : 1; return { ...s, c: [mix(s.c[0], 0.42, k), mix(s.c[1], 0.25, k), mix(s.c[2], 0.19, k)].map((v) => v * far) }; },
      // Half of the sway of a feeler is enough for a leg.
      bones: (x, y, z) => { const k = 0.6 * smooth(1, 6, Math.hypot(x - hip[0], y - hip[1], z - hip[2])); return { body: 1 - k, [`feeler${i}`]: k }; },
    })),
  ],
};
