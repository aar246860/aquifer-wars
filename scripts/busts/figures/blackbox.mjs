/** Black-box trooper: no face at all, only a visor of black glass with dots behind it, and plates of dark armour. */
import { box, bump, clamp, disc, ellipsoid, hose, join, lathe, limb, ring, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { BASE_BONES, coat, only } from './common.mjs';

const jet = coat([0.105, 0.11, 0.115], { rough: 0.24, metal: 0.25, vary: 0.12 }), armour = coat([0.2, 0.208, 0.212], { rough: 0.42, metal: 0.55, vary: 0.2, wear: -0.08 });
const dull = coat([0.12, 0.125, 0.13], { rough: 0.6, metal: 0.5, vary: 0.2 }), rubber = coat([0.07, 0.072, 0.075], { rough: 0.55 }), bare = coat([0.34, 0.35, 0.355], { rough: 0.4, metal: 1, vary: 0.2 });

// ---- head -------------------------------------------------------------------------------------
const skull = ellipsoid([0, 2.4, -1.4], [8.3, 9.8, 9.8]), front = ellipsoid([0, -1.6, 2.0], [6.9, 10.4, 7.4]), chin = ellipsoid([0, -8.4, 4.4], [3.7, 3.4, 4.3]);
const form = (x, y, z) => {
  let d = smin(skull(x, y, z), front(x, y, z), 3.4);
  d = smin(d, chin(x, y, z), 3.2);
  // A soft ridge down the middle, and planes on either side of the jaw.
  d -= 0.42 * bump(x, 2.6) * smooth(1, 6, z) * smooth(9, 2, y);
  return smax(d, (Math.abs(x) * 0.86 + z * 0.3 - y * 0.24) - 9.0, 2.2);
};
/** Where the visor ends: a curve from the crown past the ear to the jaw. Negative inside the visor. */
const edge = (x, y, z) => -(z - 2.1 - 0.16 * Math.max(0, y - 1) ** 1.35 + 0.2 * Math.max(0, -3 - y)) + 0.0 * x;
const visor = (x, y, z) => { const d = form(x, y, z); return smax(smax(d + 0.02, -(d + 1.2), 0.1), Math.max(edge(x, y, z) + 0.16, y - 9.6), 0.14); };
const shell = (x, y, z) => {
  const d = form(x, y, z), ax = Math.abs(x);
  let s = d - 0.16 + 0.24 * bump(edge(x, y, z) + 1.6, 0.17) + 0.2 * bump(ax - 3.4, 0.13) * smooth(2, 4, y);
  s = smax(s, -(d + 1.4), 0.2);
  const open = Math.max(edge(x, y, z), y - 9.75);
  return smax(smax(s, -open, 0.2), -(y + 9.2 + 0.25 * z), 0.4);
};
const core = (x, y, z) => form(x, y, z) + 0.75;
const vents = (x, y, z) => { const ax = Math.abs(x); return Math.max(form(x, y, z) - 0.42, slab(z, y, 0.6, -7.2, 1.7, 1.0, 0.3), -(Math.abs(((y * 1.7) % 1 + 1) % 1 - 0.5) - 0.24) * 0.5, 2 - ax); };
const ear = lathe([8.2, -0.6, -1.0], [1, 0.02, 0.1], (a, o, w) => Math.min(slab(a, o, 0, 0, 1.05, 3.5, 0.3), Math.hypot(a - 1.0, o - 3.0) - 0.42, slab(a, o, 0.9, 0, 0.75, 2.15, 0.35) + 0.14 * bump(o - 1.35, 0.18) + 0.1 * bump(Math.sin(w * 2) * o, 0.22) * smooth(1.4, 1.6, o)));
const ears = (x, y, z) => ear(Math.abs(x), y, z), halo = ring([9.35, -0.62, -0.85], [1, 0.02, 0.1], 2.5, 0.17);

// ---- neck and body ------------------------------------------------------------------------------
const neck = lathe([0, -14, -2.8], [0, 1, 0.14], (a, o) => slab(a, o, 0, 0, 6, 4.7, 0.6) - 0.28 * Math.abs(Math.sin(a * 2.2)));
const pistons = join(limb([5.0, -8, 0.6], [6.4, -17.5, 2.6], 0.62), limb([2.2, -9.4, 3.0], [3.0, -18, 5.0], 0.5), limb([5.6, -7, -4], [7.4, -17, -5], 0.7));
const block = (c, h, a, e = 0.35) => turned(box(c, h, e), c, a);
/** Cuts the corners off a box, the way armour plate is cut. */
const cutBox = (c, h, a, k, e = 0.3) => turned((x, y, z) => { const p = Math.abs(x - c[0]) / h[0], q = Math.abs(y - c[1]) / h[1], r = Math.abs(z - c[2]) / h[2]; return smax(box(c, h, e)(x, y, z), (Math.max(p + q, p + r, q + r) - k) * Math.min(...h) * 0.7, 0.2); }, c, a);
const collar = join(cutBox([-7.6, -14.6, -3.4], [2.9, 3.2, 5.6], [0.1, 0.12, 0.42], 1.55), cutBox([7.6, -14.6, -3.4], [2.9, 3.2, 5.6], [0.1, -0.12, -0.42], 1.55), cutBox([0, -13.4, -9], [6.2, 4.2, 2.4], [-0.15, 0, 0], 1.6));
const shoulder = (s) => join(cutBox([17.4 * s, -20.2, -1.6], [7.0, 5.6, 7.6], [0.05, 0, -0.3 * s], 1.45, 0.35), cutBox([19.2 * s, -17.6, -1.4], [5.0, 4.4, 5.4], [0.05, 0, -0.34 * s], 1.5, 0.3), cutBox([18.6 * s, -25.6, 0.4], [6.2, 4.6, 7.4], [0, 0, -0.2 * s], 1.5, 0.3));
const pads = join(shoulder(1), shoulder(-1));
const yoke = join(cutBox([-10.2, -16.8, 1.4], [2.6, 1.4, 7.6], [0.34, 0.25, 0.3], 1.6, 0.25), cutBox([10.2, -16.8, 1.4], [2.6, 1.4, 7.6], [0.34, -0.25, -0.3], 1.6, 0.25), cutBox([0, -22.4, 6.4], [8.6, 4.0, 2.6], [-0.3, 0, 0], 1.55, 0.3), cutBox([-9.6, -22.8, 5.8], [3.4, 3.0, 2.4], [-0.25, -0.4, 0], 1.5, 0.25), cutBox([9.6, -22.8, 5.8], [3.4, 3.0, 2.4], [-0.25, 0.4, 0], 1.5, 0.25));
const latches = join(...[-1, 1].flatMap((s) => [block([10.4 * s, -15.6, 5.2], [1.7, 0.6, 1.1], [0.34, -0.25 * s, -0.3 * s], 0.2), block([10.0 * s, -15.2, 1.2], [1.5, 0.55, 0.7], [0.34, -0.25 * s, -0.3 * s], 0.2), disc([16.6 * s, -13.6, 1.6], [-0.3 * s, 1, 0.1], 0.75, 0.55), disc([5.2 * s, -20.4, 8.6], [0, 0.28, 1], 0.7, 0.5), block([19.6 * s, -14.0, -3.6], [1.6, 0.7, 1.1], [0.05, 0, -0.34 * s], 0.2)]));
const cables = join(...[-1, 1].flatMap((s) => [hose([[5 * s, -11, -5.5], [9.4 * s, -10.8, -7.5], [13 * s, -13.6, -7.4], [14.6 * s, -19, -6]], 0.95, 0.85, 0.16), hose([[12.4 * s, -18, 6], [13.4 * s, -20.4, 7.4], [12.6 * s, -25, 7.2]], 1.25, 0.95, 0.2)]));
const torso = (x, y, z) => smax(smin(ellipsoid([0, -30, -3], [17, 13.5, 9.5])(x, y, z), limb([-14, -22, -3], [14, -22, -3], 4)(x, y, z), 3), -(y + 29), 0.5);
const pack = cutBox([0, -17, -11], [11.5, 5.4, 3.2], [0, 0, 0], 1.6, 0.4);

const B = only('body'), H = only('head');
export default {
  bones: BASE_BONES,
  parts: [
    { name: 'visor', kind: 'led', f: visor, lo: [-9, -13, 0], hi: [9, 11, 12], v: 0.18, error: 0.007, worn: 0.1, paint: (x, y) => ({ c: [0.075, 0.08, 0.082], rough: 0.12, metal: 0, wear: 0, mask: clamp(smooth(5.2, 1.4, Math.abs(x)) * smooth(2.8, -1.2, y) * smooth(-10, -6.2, y)) }), bones: H },
    { name: 'shell', kind: 'gloss', f: shell, lo: [-10, -12, -13], hi: [10, 14, 11], v: 0.18, error: 0.012, paint: jet, bones: H },
    { name: 'core', kind: 'leather', f: core, lo: [-9.5, -12, -12], hi: [9.5, 12, 10.5], v: 0.3, error: 0.04, paint: rubber, bones: H },
    { name: 'vents', kind: 'metal', f: vents, lo: [-9.5, -9, -2], hi: [9.5, -5, 4], v: 0.13, error: 0.02, paint: dull, bones: H },
    { name: 'ears', kind: 'gloss', f: ears, lo: [-11, -5, -6], hi: [11, 4, 4], v: 0.14, error: 0.012, paint: jet, bones: H },
    { name: 'halo', kind: 'metal', f: (x, y, z) => halo(Math.abs(x), y, z), lo: [-11, -4, -5], hi: [11, 3, 3], v: 0.1, error: 0.014, paint: bare, bones: H },
    { name: 'neck', kind: 'leather', f: neck, lo: [-6, -21, -9], hi: [6, -7.5, 4], v: 0.2, error: 0.03, paint: rubber, bones: (x, y) => { const k = smooth(-17, -11, y); return { neck: k, body: 1 - k }; } },
    { name: 'pistons', kind: 'metal', f: (x, y, z) => pistons(Math.abs(x), y, z), lo: [-9, -19, -7], hi: [9, -5.5, 6.5], v: 0.16, error: 0.02, paint: bare, bones: (x, y) => { const k = smooth(-15, -10, y); return { neck: k, body: 1 - k }; } },
    { name: 'collar', kind: 'paint', f: collar, lo: [-13, -21, -13], hi: [13, -8, 4], v: 0.2, error: 0.018, paint: armour, bones: B },
    { name: 'pads', kind: 'paint', f: pads, lo: [-28, -28.5, -11], hi: [28, -11, 10], v: 0.24, error: 0.02, paint: armour, bones: B },
    { name: 'yoke', kind: 'paint', f: yoke, lo: [-16, -28, -9], hi: [16, -12, 11.5], v: 0.2, error: 0.018, paint: armour, bones: B },
    { name: 'latches', kind: 'metal', f: latches, lo: [-22, -22, -6], hi: [22, -11.5, 10.5], v: 0.14, error: 0.018, paint: bare, bones: B },
    { name: 'cables', kind: 'leather', f: cables, lo: [-17, -26, -10], hi: [17, -9, 10], v: 0.18, error: 0.03, paint: rubber, bones: B },
    { name: 'torso', kind: 'cloth', f: torso, lo: [-20, -30, -13], hi: [20, -16, 9], v: 0.35, error: 0.05, paint: rubber, bones: B },
    { name: 'pack', kind: 'paint', f: pack, lo: [-13, -24, -15], hi: [13, -10, -7], v: 0.28, error: 0.03, paint: armour, bones: B },
  ],
};
