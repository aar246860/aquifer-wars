/** Theis vanguard: teal enamel and brass, a glowing monocle, a hose that runs over the shoulder. */
import { EYE, human } from '../face.mjs';
import { box, bump, disc, ellipsoid, fbm, hose, join, lathe, limb, pipe, plate, ring, slab, smax, smin, smooth, sphere, turned } from '../sdf.mjs';
import { HUMAN_BONES, coat, facial, only } from './common.mjs';

const TEAL = [0.15, 0.315, 0.35], BRASS = [0.72, 0.53, 0.3], IRON = [0.2, 0.2, 0.21], HIDE = [0.105, 0.085, 0.075];
const teal = coat(TEAL, { rough: 0.42, vary: 0.2, wear: 0.2 }), brass = coat(BRASS, { rough: 0.33, metal: 1, vary: 0.2 }), hide = coat(HIDE, { rough: 0.55 }), rubber = coat([0.055, 0.055, 0.06], { rough: 0.48 }), iron = coat(IRON, { rough: 0.45, metal: 1 });

const face = human({ jaw: 1.02, brow: 1.1, nose: 1.05, age: 1.2, cheek: 1.15, lips: 0.95, beard: 0.5, seed: 2 });

// ---- helmet ----------------------------------------------------------------------------------
const dome = ellipsoid([0, 2.2, -1.1], [8.75, 9.5, 10.5]), flap = ellipsoid([6.9, -3.6, -1.2], [2.1, 6.2, 7.2]);
const outer = (x, y, z) => smin(dome(x, y, z), flap(Math.abs(x), y, z), 2.4);
/** Negative where the face looks out; it rises towards the nose. */
const window = (x, y, z) => Math.min(slab(y, z, -9.2, 16.8, 13.1 + 0.06 * Math.abs(x), 13.7, 3.4));
const below = (x, y, z) => -(y + 8.6 + 0.35 * Math.min(0, z + 1) + 0.0 * x);
const cut = (x, y, z) => smax(-window(x, y, z), below(x, y, z), 0.8);
/** Seams that divide the helmet: a crest, two arcs beside it and a band over the brow. */
const bands = (x, y, z) => {
  const ax = Math.abs(x);
  return Math.min(ax - 0.55, Math.abs(ax - 5.0 - 0.055 * (y - 4) ** 2 * 0.3) - 0.34, Math.max(Math.abs(y - 6.3 - 0.05 * z) - 0.36, 1.2 - z), Math.max(Math.abs(z + 2.2) - 0.32, ax - 5));
};
const shell = (x, y, z) => { const o = outer(x, y, z); return smax(smax(o - 0.07 * bump(bands(x, y, z), 0.9), -(o + 0.75), 0.2), cut(x, y, z), 0.25); };
const trim = (x, y, z) => {
  const o = outer(x, y, z), c = cut(x, y, z), rim = Math.max(Math.hypot(c + 0.12, (o + 0.05) * 0.8) - 0.42, -0.32 - o), strip = smax(smax(Math.abs(o) - 0.17, bands(x, y, z), 0.12), c, 0.2);
  return Math.min(rim, strip);
};
const RIVETS = [[0.0, 11.9, 3.4], [0, 12.4, -1.5], [3.0, 6.7, 8.3], [5.05, 7.6, 5.0], [5.1, 9.6, 0.8]].flatMap(([x, y, z]) => (x ? [[x, y, z], [-x, y, z]] : [[x, y, z]]));
const rivets = (x, y, z) => { let d = Infinity; for (const c of RIVETS) d = Math.min(d, Math.hypot(x - c[0], y - c[1], z - c[2]) - 0.42); return Math.max(d, outer(x, y, z) - 0.34); };
const lining = (x, y, z) => { const o = outer(x, y, z) + 0.95, w = -window(x, y, z); return smax(smax(o - 0.12 * Math.abs(Math.sin(y * 1.7 + z * 0.6)), -(o + 1.0), 0.3), smax(w - 0.55, below(x, y, z) - 0.4, 0.4), 0.3); };

// ---- ear cups, monocle ------------------------------------------------------------------------
const EAR = [-9.2, -1.2, -0.9], OUT = [-1, 0.04, 0.12];
const cup = lathe(EAR, OUT, (a, o) => Math.min(slab(a, o, -0.3, 0, 1.25, 3.55, 0.3), Math.hypot(a - 0.95, o - 3.05) - 0.62, Math.hypot(a - 1.05, o - 1.25) - 0.28));
const dial = lathe(EAR, OUT, (a, o, w) => Math.min(slab(a, o, 0.45, 0, 0.9, 2.7, 0.5) + 0.12 * bump(Math.sin(w * 3) * o, 0.35) * smooth(1.4, 1.8, o), sphere([1.35, 0, 0], 0.75)(a, o, 0)));
const other = turned(join(cup, dial), [0, 0, 0], [0, 0, 0]), farEar = (x, y, z) => other(-x, y, z);
const LENS = [-EYE[0] - 0.1, EYE[1] + 0.15, EYE[2] + 2.0], LOOK = [-0.3, 0.02, 1];
const barrel = lathe(LENS, LOOK, (a, o, w) => {
  const wall = Math.min(slab(a, o, -0.35, 2.2, 1.35, 0.42, 0.15), Math.hypot(a - 0.95, o - 2.28) - 0.46, slab(a, o, -1.5, 2.35, 0.32, 0.55, 0.12));
  return wall - 0.05 * bump(Math.sin(w * 14), 0.6) * bump(a + 0.2, 0.5);
});
const gasket = lathe(LENS, LOOK, (a, o) => Math.min(Math.hypot(a + 1.95, (o - 2.35) * 0.8) - 0.55, slab(a, o, 0.62, 1.78, 0.3, 0.16, 0.06)));
const glass = lathe(LENS, LOOK, (a, o) => slab(a + 0.085 * o * o, o, 0.42, 0, 0.35, 1.95, 0.1));
const strap = pipe([[-5.1, 0.35, 8.1], [-7.4, 0.3, 5.9], [-8.7, 0, 2.6], [-9.2, -0.5, 0.6]], () => 0);
const band = (x, y, z) => { const d = strap(x, y, z), mid = 0.35 - 0.07 * (8 - z); return smax(d - 1.25, Math.abs(y - mid) - 0.62, 0.3) - 0.0 + Math.max(0, d - 0.55) * 0.9; };
const buckle = turned(box([-7.65, 0.32, 5.6], [0.35, 0.85, 0.62], 0.16), [-7.65, 0.32, 5.6], [0, -0.75, 0]);

// ---- below the head ---------------------------------------------------------------------------
const tubeA = hose([[-7.2, -5.0, -5.2], [-11, -2.6, -8.6], [-16.5, -2.2, -9.5], [-21, -6.5, -8.5], [-22.6, -13, -6], [-22, -22, -4]], 2.05, 1.15, 0.34);
const neckRing = lathe([0, -15.5, -3.6], [0, 1, 0.16], (a, o) => slab(a, o, 0, 6.6, 3.2, 1.0, 0.8) - 0.18 * Math.abs(Math.sin(a * 2.4)));
/** A stand-up collar, open in front. */
const flare = (x, y, z) => { const k = (y + 21) / 11; return Math.hypot(x * 0.93, z + 3.4 - 0.7 * k) - (9.6 + 1.7 * k + 0.5 * k * k); };
const gap = (x, y, z) => (4.4 + (y + 20) * 0.36 - Math.abs(x)) + Math.max(0, 4 - z) * 0.9;
const top = (x, y, z) => y + 10.2 + 0.22 * Math.max(0, z) - 0.05 * Math.abs(x);
const cut2 = (x, y, z) => smax(gap(x, y, z), top(x, y, z), 1.6);
const collar = (x, y, z) => smax(smax(Math.abs(flare(x, y, z)) - 0.42, cut2(x, y, z), 0.25), -(y + 23), 0.3);
const piping = (x, y, z) => Math.max(Math.hypot(cut2(x, y, z) + 0.1, flare(x, y, z) * 0.85) - 0.48, -(y + 23));
const studs = (x, y, z) => { let d = Infinity; for (const [a, b] of [[7.3, -15.6], [7.1, -20]]) d = Math.min(d, Math.hypot(Math.abs(x) - a, y - b, (flare(x, y, z) - 0.42) * 1.6) - 0.62); return z > 0 ? d : 9; };
const pad = ellipsoid([17.6, -23.2, -2.6], [9.6, 8.6, 9.6]), padBands = (x, y, z) => Math.min(Math.abs(z + 2.4 - 0.12 * (x - 17)) - 0.5, Math.abs(z - 3.6 - 0.12 * (x - 17)) - 0.38, Math.abs(x - 17.3 - 0.1 * z) - 0.35);
const pads = (x, y, z) => { const s = pad(Math.abs(x), y, z); return smax(s, -(y + 27), 0.6); };
const padTrim = (x, y, z) => { const ax = Math.abs(x), s = pad(ax, y, z); return smax(smax(Math.abs(s - 0.08) - 0.22, padBands(ax, y, z), 0.12), -(y + 27), 0.3); };
const torso = (x, y, z) => smax(smin(ellipsoid([0, -30, -3], [17, 13.5, 9.5])(x, y, z), limb([-14, -23, -3.5], [14, -23, -3.5], 4.4)(x, y, z), 3), -(y + 29), 0.5) + 0.12 * fbm(x * 0.4, y * 0.4, z * 0.4);
const pipes = join(...[[0, 0], [2.3, -0.5], [4.4, -1.6]].map(([d, e], i) => hose([[-14.5 + d, -15.9 + e, -5], [-10.8 + d, -16.6 + e, 2.2 + i * 0.3], [-7 + d, -21 + e, 6.6], [-4 + d, -28 + e, 7.6]], 1.15 - i * 0.12, i === 1 ? 3.2 : 1.0, 0.2)));
const pack = join(turned(box([-11.5, -14.2, -8.5], [4.2, 2.6, 2.4], 0.7), [-11.5, -14.2, -8.5], [0, 0.2, 0.12]), box([10, -15.4, -9], [4, 3, 2.4], 0.7), limb([-9, -13, -5.6], [-9, -16, -4.6], 0.8));
const chest = plate((x, y, z) => ellipsoid([0, -30, -2.6], [16, 13.4, 10.4])(x, y, z), (x, y) => slab(Math.abs(x), y, 7.5, -26.5, 4.6, 3.4, 0.8), 0.7, 0.3);

const B = only('body'), H = only('head');
const loose = (x, y, z) => { const k = smooth(-10, -18, x) * 1 + (y < -8 && x > -10 ? 1 : 0); return { head: Math.max(0, 1 - k), body: Math.min(1, k) }; };
export default {
  bones: HUMAN_BONES,
  parts: [
    ...facial(face, { right: false }),
    { name: 'shell', kind: 'paint', f: shell, lo: [-11, -11, -13], hi: [11, 14, 11], v: 0.2, error: 0.02, paint: teal, bones: H },
    { name: 'trim', kind: 'metal', f: join(trim, rivets), lo: [-11, -11, -13], hi: [11, 14, 11], v: 0.16, error: 0.018, paint: brass, bones: H },
    { name: 'lining', kind: 'leather', f: lining, lo: [-10, -10, -11], hi: [10, 12, 9.5], v: 0.2, error: 0.03, paint: hide, bones: H },
    { name: 'cup', kind: 'metal', f: (x, y, z) => Math.min(cup(x, y, z), farEar(x, y, z)), lo: [-12.5, -6, -6], hi: [12.5, 4, 4.5], v: 0.15, error: 0.016, paint: brass, bones: H },
    { name: 'dial', kind: 'paint', f: dial, lo: [-12.5, -5, -5], hi: [-8, 3, 3.5], v: 0.15, error: 0.016, paint: teal, bones: H },
    { name: 'barrel', kind: 'metal', f: join(barrel, buckle), lo: [-9, -3.5, 3.5], hi: [0.5, 4, 12], v: 0.11, error: 0.01, paint: brass, bones: H },
    { name: 'gasket', kind: 'leather', f: gasket, lo: [-7, -3.5, 5], hi: [0.5, 4, 12], v: 0.12, error: 0.014, paint: rubber, bones: H },
    { name: 'glass', kind: 'lens', f: glass, lo: [-7, -3, 7], hi: [0, 3.5, 12], v: 0.13, error: 0.008, worn: 0, bones: H, paint: (x, y, z) => ({ c: [0.02, 0.09, 0.11], rough: 0.08, metal: 0, glow: 1, mask: Math.hypot(x - LENS[0] + 0.3 * (z - LENS[2]), y - LENS[1]) / 2 }) },
    { name: 'band', kind: 'leather', f: band, lo: [-11, -2, -1], hi: [-4, 2, 9.5], v: 0.14, error: 0.018, paint: coat([0.2, 0.13, 0.08], { rough: 0.55 }), bones: H },
    { name: 'hose', kind: 'leather', f: tubeA, lo: [-26, -24, -13], hi: [-5, 1.5, -1], v: 0.2, error: 0.03, paint: rubber, bones: loose },
    { name: 'neck', kind: 'cloth', f: neckRing, lo: [-9, -20, -12], hi: [9, -10.5, 5], v: 0.22, error: 0.03, paint: coat([0.045, 0.047, 0.055], { rough: 0.85 }), bones: (x, y) => { const k = smooth(-18, -12, y); return { body: 1 - 0.6 * k, neck: 0.6 * k }; } },
    { name: 'collar', kind: 'paint', f: collar, lo: [-14, -24, -17], hi: [14, -8, 9], v: 0.2, error: 0.022, paint: teal, bones: B },
    { name: 'piping', kind: 'metal', f: join(piping, studs), lo: [-14, -24, -17], hi: [14, -8, 9.5], v: 0.18, error: 0.022, paint: brass, bones: B },
    { name: 'pads', kind: 'paint', f: pads, lo: [-28, -28, -13], hi: [28, -13.5, 8], v: 0.3, error: 0.03, paint: teal, bones: B },
    { name: 'padTrim', kind: 'metal', f: padTrim, lo: [-28, -28, -13], hi: [28, -13.5, 8], v: 0.24, error: 0.03, paint: brass, bones: B },
    { name: 'torso', kind: 'cloth', f: torso, lo: [-20, -30, -13], hi: [20, -16, 9], v: 0.35, error: 0.05, paint: hide, bones: B },
    { name: 'pipes', kind: 'leather', f: pipes, lo: [-17, -29, -7], hi: [3, -13, 10], v: 0.19, error: 0.03, paint: coat([0.14, 0.11, 0.095], { rough: 0.5 }), bones: B },
    { name: 'pack', kind: 'metal', f: join(pack, chest), lo: [-18, -29.5, -13], hi: [18, -10, 9.5], v: 0.25, error: 0.03, paint: iron, bones: B },
  ],
};
