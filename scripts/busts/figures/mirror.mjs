/** Darcy specialist: a calm young woman, dark curls pinned up under a circlet, and tubes of glowing water in rings behind her. */
import { ellipsoid, fbm, join, lathe, limb, mirrored, mix, noise, pipe, ring, slab, smax, smin, smooth, sphere } from '../sdf.mjs';
import { coat, only } from './common.mjs';
import { bonesAt, chance, collar, locks, over, person, reach, roll, scroll, sized, wire } from './people.mjs';

const brass = coat([0.74, 0.55, 0.3], { rough: 0.32, metal: 1, vary: 0.2 }), old = coat([0.5, 0.36, 0.2], { rough: 0.42, metal: 1, vary: 0.24 }), hide = coat([0.13, 0.092, 0.06], { rough: 0.5, vary: 0.2 }), black = coat([0.04, 0.042, 0.05], { rough: 0.8 }), teal = coat([0.17, 0.45, 0.5], { rough: 0.32, vary: 0.15 });
/** Her eyes lie a little deeper and closer than those of the others. */
const EYES = [3.1, 0.12, 6.8];
const face = person({
  man: 0, old: 0, fat: 0.68, slim: 0.86, oval: 0.2, nose: 0.72, lift: 0.55, lips: 1.36, eyes: 0.98, smile: 0.28, ball: 1.42, tilt: 0.13, at: EYES, high: 0.8, short: 1.1, even: 0.85, flush: 0.35, neck: 0.8, seed: 4, matter: 'cloth',
  skin: [0.62, 0.45, 0.375], browHair: false, lash: 0.5, lipstick: [0.36, 0.135, 0.13],
  keen: (x, y, z) => { const ax = Math.abs(x); return y < -12.5 ? 0.35 : z < 1 ? (ax > 6.2 ? 0.7 : 0.3) : y > 6.5 ? 0.3 : z > 5.5 && ax < 5 && y > -1.2 && y < 1.6 ? 1.9 : y < -5 && y > -8.2 && ax < 3 ? 2.1 : z > 7.5 && ax < 1.6 && y < -2.4 && y > -5 ? 2.2 : 1.1; },
});
const mouth = ellipsoid([0, -6.45, 5.9], [2.3, 1.4, 2.6]), cup = (x, y, z) => smax(Math.abs(mouth(x, y, z) - 0.3) - 0.17, z - 6.9, 0.05);
const browLine = (ax) => 2.2 + 0.24 * smooth(1.4, 4.0, ax) - 0.52 * smooth(3.9, 5.6, ax), brows = face.brows({ line: browLine, wide: (ax) => 0.23 * smooth(0.5, 2.6, ax) * (1 - 0.88 * smooth(3.2, 5.4, ax)) + 0.03 });

// ---- hair --------------------------------------------------------------------------------------
const C = [0, 3.7, -1.6], R = [7.75, 8.7, 9.5], KNOT = [-2.5, -3.0, -8.7], KR = [6.5, 5.7, 5.0];
const cap = ellipsoid(C, R), knot = ellipsoid(KNOT, KR), len = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); };
/** All hair runs from a parting over the brow to the knot: `turn` is the way around the line between them, `along` the way on it. */
const FROM = [0, 8.0, 7.2], AXIS = len([KNOT[0] * 0.4 - FROM[0], KNOT[1] - FROM[1], KNOT[2] - FROM[2]]), SIDE = len([AXIS[2] * -1, 0, AXIS[0]]), UP = [SIDE[1] * AXIS[2] - SIDE[2] * AXIS[1], SIDE[2] * AXIS[0] - SIDE[0] * AXIS[2], SIDE[0] * AXIS[1] - SIDE[1] * AXIS[0]].map((v, _, a) => (a[1] < 0 ? -v : v));
const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
/** Above 0 where hair grows: it leaves an oval free, falls over the temples and goes around the ear. */
const line = (x, y, z) => { const ax = Math.abs(x), front = y - 6.9 + 0.036 * ax ** 2.9; return Math.min(Math.max(front, -3.2 - z), ax > 5.8 ? (Math.hypot((y + 1.9) / 2.7, (z + 1.2) / 2.1) - 1) * 2 : 9); };
const relief = (x, y, z) => {
  const px = x - FROM[0], py = y - FROM[1], pz = z - FROM[2], s = dot(AXIS, px, py, pz), a = dot(SIDE, px, py, pz), b = dot(UP, px, py, pz);
  const u = Math.atan2(a, b), v = u + 0.1 * Math.sin(s * 0.95 + 5 * noise(u * 1.6, 2, 0)) + 0.05 * noise(u * 6, s * 0.12, 3);
  const locksOf = Math.abs(Math.sin(v * 13 + 1.5 * noise(v * 4, 0, 7))), fine = Math.abs(Math.sin(v * 41 + 0.6 * s));
  // The knot is wound up around its own middle.
  const kx = x - KNOT[0], ky = y - KNOT[1], o = Math.hypot(kx, ky), w = Math.atan2(ky, kx), wound = Math.abs(Math.sin(o * 0.95 - w * 1.0 + 0.5 * Math.sin(w * 3))), k = smooth(-6.4, -8.4, z);
  return mix(0.46 * (1 - locksOf) ** 1.6 + 0.1 * (1 - fine), 0.62 * (1 - wound) ** 1.6 + 0.12 * Math.abs(Math.sin(o * 4.2 - w * 2)), k);
};
const body = (x, y, z) => { const s = smin(cap(x, y, z), knot(x, y, z), 1.6); return z > 1.5 && y > -3 ? smin(s, face.f(x, y, z) - 0.1, 0.5) : s; };
const mass = (x, y, z) => {
  const s = body(x, y, z);
  if (s > 2.5) return s - 0.8;
  const q = line(x, y, z) + 0.3 * noise(x * 0.9, y * 0.9, z * 0.9), low = y + 8.6 + 0.2 * z;
  return smax(smax(s - 0.1 - 0.72 * smooth(-0.1, 2.0, q) * (z > 0 ? smooth(-3, 2.5, y) : 1) + relief(x, y, z) * smooth(0, 1.8, q), -q, 0.35), -low, 1.4);
};
const crown = ellipsoid([0, 3.8, -1.7], [8.75, 9.4, 10.0]), tilt = (y, z) => y - 3.2 - 0.52 * z;
// Flat ribbons that lie half sunk in the mass and break its outline.
const lock = [];
for (let row = 0; row < 3; row++) for (let i = 0; i < 19; i++) {
  const n = i * 7 + row * 41, u = (((i + 0.5 + 0.33 * row) / 19 - 0.5) * 2 * 2.05) + 0.1 * (chance(n) - 0.5), mid = [0, 1, 2].map((k) => UP[k] * Math.cos(u) + SIDE[k] * Math.sin(u)), go = (t) => { const w = t * Math.PI; return [0, 1, 2].map((k) => -AXIS[k] * Math.cos(w) + mid[k] * Math.sin(w)); };
  const a = [0.13, 0.26, 0.42][row] + 0.07 * chance(n + 1), b = a + 0.44 + 0.12 * chance(n + 2);
  lock.push({ p: over(C, R, [0, 0.25, 0.5, 0.75, 1].map((k) => go(mix(a, Math.min(b, 0.93), k))), { lift: 0.05, end: 0.35 + 0.55 * chance(n + 3), wave: 0.5 + 0.45 * chance(n + 4), waves: 1.4 + 0.9 * chance(n + 5), phase: chance(n + 6) * 6.3, n: 10 }), r: 0.62 + 0.4 * chance(n + 7), flat: 2.3, grooves: 2.4, depth: 0.24, root: 0.3, tip: 0.05, steps: 4, seed: n });
}
const ribbons = locks(lock), hairs = (x, y, z) => { const a = mass(x, y, z), q = line(x, y, z); const d = q < -0.1 ? a : smin(a, ribbons(x, y, z) + 0.5 * smooth(0.9, 0, q), 0.22); // Pressed down under the circlet.
  return Math.max(d, Math.min(crown(x, y, z) + 0.22, 1.05 - Math.abs(tilt(y, z)))); };
// A few strands have come loose.
const free = [
  { p: [[-5.7, 5.4, 5.4], [-6.5, 3.8, 5.2], [-6.3, 2.2, 5.6], [-6.9, 0.6, 5.0], [-6.5, -1.0, 5.2], [-6.9, -2.4, 4.7]], r: 0.16 },
  { p: [[-6.6, 3.6, 3.6], [-7.3, 1.6, 3.7], [-7.0, -0.4, 4.0], [-7.4, -2.6, 3.3], [-6.8, -4.6, 3.6], [-7.0, -5.8, 3.2]], r: 0.19 },
  { p: [[5.9, 5.2, 5.0], [6.9, 3.2, 4.9], [6.6, 1.0, 5.0], [7.4, -1.4, 4.5], [6.9, -3.6, 4.6], [7.4, -5.4, 4.2]], r: 0.18 },
  { p: [[-6.2, -5.4, -5.6], [-7.3, -7.4, -5.4], [-6.7, -9.2, -5.6], [-7.4, -11.0, -5.2]], r: 0.2 },
  { p: [[-5.2, 9.0, -4.6], [-6.9, 9.6, -6.4], [-8.4, 8.4, -8.0], [-8.6, 7.0, -8.6]], r: 0.14 },
].map((l, i) => ({ ...l, flat: 1.3, grooves: 1.2, root: 0.6, tip: 0.05, seed: i * 3, steps: 6 }));
const loose = locks(free), at = reach(free);

// ---- circlet, discs ----------------------------------------------------------------------------
const band = (x, y, z) => smax(smax(Math.abs(crown(x, y, z)) - 0.2, Math.abs(tilt(y, z)) - 0.72, 0.1), -z - 8, 0.2);
const rails = (x, y, z) => Math.max(Math.hypot(Math.abs(tilt(y, z)) - 0.78, crown(x, y, z) - 0.12) - 0.24, -z - 8);
const GEM = [0, 7.35, 8.05], G = [0, 0.42, 1];
const mount = join(
  lathe(GEM, G, (a, o, w) => Math.min(Math.hypot(a - 0.1, o - 1.28 - 0.06 * Math.cos(w * 6)) - 0.33, slab(a, o, -0.3, 0, 0.45, 1.45, 0.15))),
  ...[0, 1, 2, 3, 4, 5].map((i) => { const w = (i / 6) * Math.PI * 2 + 0.52, c = [Math.cos(w) * 1.75, 7.35 + Math.sin(w) * 1.6, 8.05 - Math.sin(w) * 0.7]; return ellipsoid(c, [0.42, 0.42, 0.42]); }),
  limb([1.6, 7.3, 7.9], [3.3, 7.2, 7.2], 0.5, 0.22), limb([-1.6, 7.3, 7.9], [-3.3, 7.2, 7.2], 0.5, 0.22), limb([0, 5.9, 8.75], [0, 5.0, 8.75], 0.32, 0.12),
);
const gem = lathe(GEM, G, (a, o) => Math.hypot(Math.max(0, a - 0.05) * 1.6, o) - 1.05 + Math.max(0, -a) * 2);
const D = [8.75, 3.1, 0.4], OUT = [1, 0.12, 0.3];
const plate = lathe(D, OUT, (a, o, w) => Math.min(slab(a, o, -0.2, 0, 0.55, 2.35, 0.2), Math.hypot(a - 0.35, o - 2.15) - 0.38, Math.hypot(a - 0.55, o - 1.35) - 0.3, Math.max(Math.hypot(a - 0.3, o - 1.75) - 0.2, 0.2 - Math.abs(Math.sin(w * 8)) * 0.4)));
const stone = lathe(D, OUT, (a, o) => Math.hypot(Math.max(0, a - 0.25) * 1.3, o) - 1.02 + Math.max(0, 0.2 - a) * 2);
const FIT = [8.3, -0.6, -5.4];
const chain = join(plate, limb([8.8, 1.2, -1.5], [8.6, -0.2, -4.0], 0.36, 0.42), sphere([8.85, 0.7, -2.5], 0.62), sphere([8.9, 3.0, 3.0], 0.5), limb([8.8, 3.0, 2.6], [8.0, 3.7, 4.5], 0.3, 0.2), lathe(FIT, [0.8, 0.05, -0.75], (a, o) => slab(a, o, 0.2, 0, 1.3, 1.25, 0.25) - 0.16 * smooth(0.5, 0.9, Math.abs(Math.sin(a * 2.6)))));
const earring = join(ring([-7.15, -4.1, -1.2], [0.4, 0, 1], 0.42, 0.11), ellipsoid([-7.2, -5.1, -1.2], [0.24, 0.55, 0.24]), sphere([-7.2, -5.85, -1.2], 0.2));

// ---- tubes -------------------------------------------------------------------------------------
const RINGS = [
  [[-8.6, -0.6, -5.7], [-11.0, 0.6, -7.9], [-13.6, -0.9, -9.6], [-15.2, -4.6, -10.6], [-15.4, -9.4, -10.6], [-14.2, -14.0, -10.0], [-12.4, -18.0, -9.6], [-9.5, -21, -8.5]],
  [[-8.4, -1.4, -6.0], [-10.4, -2.6, -8.4], [-12.0, -5.4, -9.8], [-12.4, -9.4, -10.0], [-11.4, -13.6, -9.6], [-9.4, -18.0, -9.0]],
  [[8.4, -0.6, -5.8], [11.6, -0.4, -6.8], [14.4, -2.8, -7.6], [15.6, -7.0, -8.0], [15.0, -11.6, -8.0], [12.6, -15.8, -7.8], [9.6, -19.0, -7.6]],
];
const tubes = RINGS.map((p, i) => pipe(p, () => [0.86, 0.74, 0.86][i], 7)), water = join(...tubes);
const cuffs = join(...RINGS.flatMap((p, i) => [[3, 4], [p.length - 3, p.length - 2]].map(([a, b], k) => { const c = p[a], d = p[b], q = [0, 1, 2].map((j) => c[j] * 0.75 + d[j] * 0.25), w = [0, 1, 2].map((j) => d[j] - c[j]); return lathe(q, w, (s, o) => Math.max(Math.min(slab(s, o, 0, 1.0, 0.55, 0.22, 0.1), Math.hypot(Math.abs(s) - 0.5, o - 1.12) - 0.2), k && i === 1 ? 0 : -9)); })));
const drag = (x, y) => { const k = smooth(-1, -13, y) * 0.55 + smooth(-12, -17, y) * 0.45; return { head: 1 - k, body: k }; };

// ---- clothes -----------------------------------------------------------------------------------
const neckline = collar({ radius: 8.1, grow: 1.1, top: -11.0, drop: 0.3, open: 3.4, back: -3.4, thick: 0.4, cord: 0.4, round: 2.2 });
const front = (x, y, z) => neckline.flare(x, y, z) - 0.42;
const vines = wire(front, (x, y, z) => { const [u, v] = neckline.flat(x, y, z), e = -neckline.cut(x, y, z), rail = Math.abs(e - 1.0); return Math.min(rail, e < 1.3 ? 9 : Math.min(scroll(u, v + 14.2, 3.0, 1.5), scroll(u + 1.5, v + 17.2, 3.0, 1.5)) * 0.9); }, { width: 0.17, high: 0.16 });
const stud = (x, y, z) => { const c = [6.0, -15.6, 3.9], d = Math.hypot(Math.abs(x) - c[0], y - c[1], z - c[2]); return Math.min(d - 0.7, Math.hypot(d - 1.0, front(x, y, z) - 0.1) - 0.2); };
const pad = ellipsoid([16.4, -24.2, -2.6], [10.2, 8.8, 9.8]), dome = (x, y, z) => pad(Math.abs(x), y, z);
const EDGE = (x, y, z) => { const ax = Math.abs(x); return Math.hypot((ax - 17) * 0.95, z + 1.2) - 7.9; };
const pads = (x, y, z) => { const s = dome(x, y, z); return smax(smin(smax(s, EDGE(x, y, z), 0.3), s + 0.55, 0.1), -(y + 28), 0.5); };
const padRim = (x, y, z) => { const s = dome(x, y, z); return Math.hypot(EDGE(x, y, z), s) - 0.42; };
const padVines = wire(dome, (x, y, z) => { const ax = Math.abs(x) - 17, q = z + 1.2, e = EDGE(x, y, z); if (e > -1.4) return 9; const o = Math.hypot(ax, q), w = Math.atan2(q, ax); return Math.min(Math.abs(o - 3.0), o < 3 ? scroll(ax + 1.4, q, 2.9, 1.5) : scroll(w * 5.0, o - 5.0, 3.14, 1.5)); }, { width: 0.18, high: 0.16 });
const torso = (x, y, z) => smax(smin(ellipsoid([0, -30, -3], [16, 13, 9])(x, y, z), limb([-13, -24, -3.5], [13, -24, -3.5], 4.2)(x, y, z), 3), -(y + 29), 0.5) + 0.12 * fbm(x * 0.4, y * 0.4, z * 0.4);

const B = only('body'), H = only('head'), dark = [0.1, 0.066, 0.05];
const strands = coat(dark, { rough: 0.66, vary: 0.25, mask: (x, y, z) => (y < -1 && z > -7 ? 0 : 1) });
const gemPaint = (x, y, z) => ({ c: [0.02, 0.1, 0.12], rough: 0.06, metal: 0, glow: 0.5, mask: Math.hypot(x, (y - 7.6) * 1.05) / 1.25 });
const stonePaint = (x, y, z) => ({ c: [0.02, 0.1, 0.12], rough: 0.06, metal: 0, glow: 0.5, mask: 0.25 + Math.hypot(y - 3.2, z - 0.7) / 1.35 });
export default {
  bones: bonesAt(EYES),
  parts: sized(12.8, [
    ...face.parts({ error: 0.0075 }), ...face.lashes(), brows,
    // The back of the mouth: the bake leaves out skin that a closed mouth hides.
    { name: 'gullet', kind: 'cloth', whole: true, f: cup, lo: [-3.2, -8.8, 2.4], hi: [3.2, -4.2, 7.4], v: 0.16, error: 0.04, worn: 0, paint: coat([0.03, 0.009, 0.009], { rough: 0.9 }), bones: () => ({ head: 1 }) },
    { name: 'hair', kind: 'hair', f: hairs, lo: [-10.5, -9.5, -16], hi: [10.5, 14.5, 9.5], v: 0.17, error: 0.02, weight: (x, y, z) => (z < -7 ? 0.7 : 1), paint: strands, bones: H, worn: 0 },
    { name: 'loose', kind: 'hair', f: loose, lo: at.lo, hi: at.hi, v: 0.12, error: 0.022, paint: coat(dark, { rough: 0.62, vary: 0.2, mask: 0 }), bones: H, worn: 0 },
    { name: 'band', kind: 'paint', f: band, lo: [-10, -4, -10], hi: [10, 10, 10], v: 0.17, error: 0.018, paint: teal, bones: H, worn: 0.2 },
    { name: 'rails', kind: 'metal', f: rails, lo: [-10, -4, -10], hi: [10, 10, 10], v: 0.14, error: 0.018, paint: brass, bones: H },
    { name: 'mount', kind: 'metal', f: mount, lo: [-4.2, 4, 5], hi: [4.2, 10.4, 11], v: 0.12, error: 0.013, paint: brass, bones: H },
    { name: 'gem', kind: 'lens', f: gem, lo: [-1.6, 5.8, 7], hi: [1.6, 9.2, 10.2], v: 0.13, error: 0.004, paint: gemPaint, bones: H, worn: 0 },
    { name: 'chain', kind: 'metal', f: mirrored(chain), lo: [-11, -3, -8], hi: [11, 6.5, 5.2], v: 0.14, error: 0.015, paint: brass, bones: H },
    { name: 'stone', kind: 'lens', f: mirrored(stone), lo: [-10.9, 1.4, -1.4], hi: [10.9, 5, 2.4], v: 0.13, error: 0.005, paint: stonePaint, bones: H, worn: 0 },
    { name: 'earring', kind: 'metal', f: earring, lo: [-8, -6.4, -2], hi: [-6.4, -3.2, -0.4], v: 0.09, error: 0.012, paint: brass, bones: H },
    { name: 'water', kind: 'tube', f: water, lo: [-18.5, -21, -13.5], hi: [17.5, 2, -4], v: 0.24, error: 0.022, paint: (x, y, z) => ({ c: [0.05, 0.2, 0.22], rough: 0.1, metal: 0, glow: 0.85, mask: 0 }), bones: drag, worn: 0 },
    { name: 'cuffs', kind: 'metal', f: cuffs, lo: [-19, -20, -14], hi: [18, 0, -6], v: 0.17, error: 0.022, paint: brass, bones: drag },
    { name: 'collar', kind: 'leather', f: neckline.sheet, lo: [-11, -24, -14], hi: [11, -9, 7.5], v: 0.2, error: 0.025, paint: hide, bones: B },
    { name: 'piping', kind: 'metal', f: (x, y, z) => Math.min(neckline.piping(x, y, z), z > 0 ? stud(x, y, z) : 9), lo: [-11.5, -24, -14.5], hi: [11.5, -9, 8], v: 0.16, error: 0.022, paint: brass, bones: B },
    { name: 'vines', kind: 'metal', f: vines, lo: [-11.5, -22, -3], hi: [11.5, -9.5, 8], v: 0.13, error: 0.035, paint: old, bones: B },
    { name: 'inner', kind: 'cloth', f: roll({ radius: 5.7, high: 2.4 }), lo: [-9, -22, -12], hi: [9, -11.5, 6], v: 0.2, error: 0.03, paint: black, bones: B },
    { name: 'pads', kind: 'leather', f: pads, lo: [-23, -23.2, -13], hi: [27, -14, 9], v: 0.28, error: 0.04, paint: hide, bones: B },
    { name: 'padRim', kind: 'metal', f: padRim, lo: [-23, -23.2, -13], hi: [27, -14, 9.5], v: 0.2, error: 0.036, paint: brass, bones: B },
    { name: 'padVines', kind: 'metal', f: padVines, lo: [-23, -23, -9.5], hi: [27, -14, 8], v: 0.15, error: 0.04, paint: old, bones: B },
    { name: 'torso', kind: 'cloth', f: torso, lo: [-20, -23.2, -13], hi: [20, -17, 8], v: 0.35, error: 0.05, paint: black, bones: B },
  ]),
};
