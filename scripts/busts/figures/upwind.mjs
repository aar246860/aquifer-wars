/** Upwind infantry: a battered steel helmet, a shoulder plate with hazard stripes, an old face that has seen it all. */
import { human } from '../face.mjs';
import { box, bump, disc, ellipsoid, fbm, hose, join, lathe, limb, noise, plate, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { HUMAN_BONES, coat, facial, only } from './common.mjs';

const STEEL = [0.5, 0.495, 0.485], YELLOW = [0.66, 0.43, 0.12];
const steel = coat(STEEL, { rough: 0.5, metal: 0.9, vary: 0.26 }), dark = coat([0.31, 0.305, 0.295], { rough: 0.52, metal: 0.85, vary: 0.25 }), yellow = coat(YELLOW, { rough: 0.55, vary: 0.16, wear: 0.3 });
const rubber = coat([0.075, 0.07, 0.066], { rough: 0.6 }), copper = coat([0.42, 0.24, 0.15], { rough: 0.45, metal: 0.9, vary: 0.25 });

const face = human({ jaw: 1.1, brow: 1.12, nose: 1.12, age: 1.7, cheek: 0.85, lips: 0.85, bags: 1.5, beard: 0.36, skin: [0.53, 0.4, 0.34], seed: 7.3, browLift: 0.05 });

// ---- helmet ----------------------------------------------------------------------------------
const dome = ellipsoid([0, 2.9, -1.2], [9.3, 9.2, 11]), flap = ellipsoid([7.3, -3.2, -1.6], [2.2, 6.0, 7.0]);
const dents = (x, y, z) => 0.13 * noise(x * 0.32, y * 0.32, z * 0.32) + 0.05 * fbm(x, y, z, 2);
const outer = (x, y, z) => smin(dome(x, y, z), flap(Math.abs(x), y, z), 2.2) + dents(x, y, z);
const window = (x, y, z) => slab(y, z, -9.4, 17.2, 13.3 + 0.05 * Math.abs(x), 13.7, 2.8);
const below = (x, y, z) => -(y + 7.4 + 0.3 * Math.min(0, z + 1));
const cut = (x, y, z) => smax(-window(x, y, z), below(x, y, z), 0.7);
const brim = (x, y, z) => smax(ellipsoid([0, 3.9, 0.6], [10.3, 1.7, 12.9])(x, y - 0.045 * (z - 8) + 0.016 * x * x, z), Math.max(2.5 - z, -(y - 3.0 + 0.016 * x * x)), 0.35);
/** Raised plates: over the crown from front to back, and one on either side. */
const crown = (x, y, z) => Math.max(slab(x, z, 0, -2, 4.3 - 0.1 * z, 9.2, 1.0), 5 - y), sides = (x, y, z) => slab(z, y, -2.6, 4.6, 4.6, 2.4, 0.7);
const shell = (x, y, z) => {
  let o = outer(x, y, z);
  o = smin(o, brim(x, y, z), 0.5);
  o = plate(() => o, crown, 0.42, 0.18)(x, y, z);
  o = plate(() => o, sides, 0.36, 0.18)(x, y, z);
  o += 0.16 * bump(y - 5.1 - 0.02 * z, 0.16) * smooth(-4, 0, z);
  return smax(smax(o, -(outer(x, y, z) + 0.8), 0.2), cut(x, y, z), 0.25);
};
const badge = (x, y, z) => smax(outer(x, y, z) - 0.72, Math.max(slab(x, z, 0, 4.6, 3.1, 2.9, 0.5), 6 - y, -(outer(x, y, z) + 0.1)), 0.16);
const lip = (x, y, z) => { const c = cut(x, y, z), o = outer(x, y, z); return Math.max(Math.hypot(c + 0.05, o * 0.8) - 0.4, -0.35 - o); };
const lining = (x, y, z) => { const o = outer(x, y, z) + 0.9; return smax(smax(o - 0.1 * Math.abs(Math.sin(y * 1.9)), -(o + 1.1), 0.3), smax(-window(x, y, z) - 0.7, below(x, y, z) - 0.5, 0.4), 0.3); };
const guard = (x, y, z) => { const ax = Math.abs(x); return Math.min(smax(box([9.3, -1.6, -1.0], [1.15, 3.7, 3.1], 0.35)(ax, y, z), (ax - 9.3) * 0.75 + Math.abs(y + 1.6) * 0.45 - 2.3, 0.2), box([10.4, -0.6, -1.2], [0.5, 1.7, 1.7], 0.25)(ax, y, z), box([8.4, -6.2, 0.9], [0.8, 1.9, 1.8], 0.4)(ax, y, z)); };
const bolts = join(...[[10.45, -4.2, 0.9], [10.45, -4.2, -2.9], [10.9, -0.6, -1.2]].map(([x, y, z], i) => disc([x, y, z], [1, 0, 0], i === 2 ? 1.1 : 0.5, 0.25, 0.12)), disc([8.9, 5.4, 3.0], [0.9, 0.35, 0.35], 0.85, 0.5, 0.2));
const strap = (x, y, z) => { const ax = Math.abs(x), a = limb([7.3, -5.6, 2.4], [4.4, -11.2, 3.4], 0.32, 0.32)(ax, y, z); return a; };

// ---- shoulders and chest -----------------------------------------------------------------------
const padL = ellipsoid([-16.6, -21.0, -0.6], [11.4, 10.6, 11.0]), padR = ellipsoid([17.6, -23.5, -2], [9.5, 8.6, 9.6]);
const pads = (x, y, z) => { const s = Math.min(padL(x, y, z), padR(x, y, z)) + dents(x, y, z); return smax(smax(s, -(s + 1.4), 0.2), -(y + 27), 0.5); };
/** The striped plate lies on the pad, cut to a shape with corners. */
const field = (x, y, z) => Math.max(slab(x, z, -17.6, 1.6, 6.4, 7.6, 0.6), (x + 17) * 0.55 + (z - 1) * 0.62 - 5.6, -(y + 21.5));
const striped = (x, y, z) => { const s = padL(x, y, z) + dents(x, y, z); return s > 3 ? s : smax(smax(s - 0.5, -(s + 0.2), 0.1), field(x, y, z), 0.2); };
const rim = (x, y, z) => { const s = padL(x, y, z) + dents(x, y, z), f = field(x, y, z); return smax(smax(s - 0.78, -(s + 0.2), 0.1), Math.max(f - 0.95, -(f - 0.12)), 0.22); };
const gorget = lathe([0, -17.8, -3], [0, 1, 0.22], (a, o) => slab(a, o + 0.22 * a, 0, 9.4, 2.6, 0.55, 0.3));
const breast = turned(box([7.5, -22.6, 6.4], [6.6, 3.7, 1.3], 0.5), [7.5, -22.6, 6.4], [-0.25, 0.42, 0]), breastL = turned(box([-6.2, -23.6, 6.6], [4.6, 3.6, 1.2], 0.5), [-6.2, -23.6, 6.6], [-0.25, -0.35, 0]);
const chest = (x, y, z) => { const d = Math.min(breast(x, y, z), breastL(x, y, z)); return Math.min(d + dents(x, y, z), box([2.6, -21.3, 8.2], [0.4, 1.4, 0.5], 0.2)(x, y, z)); };
const heads = join(...[[3.2, -20.4, 9.0], [11.4, -20.8, 5.6], [-3.8, -21.6, 8.7]].map((c) => disc(c, [0.12, 0.28, 1], 0.85, 0.5, 0.18)));
const neck = lathe([0, -15.4, -3.6], [0, 1, 0.16], (a, o) => slab(a, o, 0, 6.9, 3.2, 1.0, 0.8) - 0.2 * Math.abs(Math.sin(a * 1.9)));
const back = hose([[-7.4, -9.6, -9], [-12.5, -7.4, -10.5], [-18, -7.6, -10.5], [-22.5, -11.5, -9], [-24, -20, -8]], 2.2, 1.35, 0.3);
const clamps = join(turned(box([-10.5, -10.8, -7.2], [3.0, 1.7, 2.2], 0.5), [-10.5, -10.8, -7.2], [0, 0.2, 0.25]), box([10.5, -13.8, -8], [3.4, 2.8, 2.6], 0.6));
const pipes = join(hose([[-8.2, -12.6, -3], [-8.8, -15.4, 3.5], [-6.6, -19.2, 7.4], [-2.6, -25, 8.6]], 0.95, 2.6, 0.12), hose([[-10.2, -12.8, -2.4], [-10.8, -15.6, 4.2], [-8.6, -19.8, 8.0], [-4.6, -26, 9.2]], 0.7, 0.8, 0.12));
const torso = (x, y, z) => smax(smin(ellipsoid([0, -30, -3], [17, 13.5, 9.5])(x, y, z), limb([-14, -22, -3.5], [14, -23, -3.5], 4.4)(x, y, z), 3), -(y + 29), 0.5);

const B = only('body'), H = only('head');
export default {
  bones: HUMAN_BONES,
  parts: [
    ...facial(face),
    { name: 'shell', kind: 'metal', f: shell, lo: [-12, -9.5, -14], hi: [12, 13.5, 14], v: 0.19, error: 0.02, paint: steel, bones: H },
    { name: 'badge', kind: 'paint', f: badge, lo: [-4, 5, 0], hi: [4, 13, 10], v: 0.16, error: 0.02, paint: yellow, bones: H },
    { name: 'lip', kind: 'leather', f: lip, lo: [-11, -9.5, -13], hi: [11, 6, 11], v: 0.18, error: 0.025, paint: rubber, bones: H },
    { name: 'lining', kind: 'cloth', f: lining, lo: [-10.5, -9, -11], hi: [10.5, 12, 10], v: 0.22, error: 0.035, paint: coat([0.09, 0.08, 0.07], { rough: 0.9 }), bones: H },
    { name: 'guard', kind: 'metal', f: guard, lo: [-11.5, -9, -5], hi: [11.5, 3, 4], v: 0.16, error: 0.02, paint: dark, bones: H },
    { name: 'bolts', kind: 'metal', f: (x, y, z) => bolts(Math.abs(x), y, z), lo: [-12, -5.5, -5], hi: [12, 7, 4.5], v: 0.12, error: 0.016, paint: steel, bones: H },
    { name: 'strap', kind: 'leather', f: strap, lo: [-8.5, -12.5, 1], hi: [8.5, -4.5, 5], v: 0.14, error: 0.02, paint: rubber, bones: (x, y) => { const k = smooth(-6.5, -10, y); return { head: 1 - k, jaw: k }; } },
    { name: 'neck', kind: 'cloth', f: neck, lo: [-9, -20, -12], hi: [9, -10.5, 5], v: 0.22, error: 0.03, paint: coat([0.075, 0.07, 0.066], { rough: 0.9 }), bones: (x, y) => { const k = smooth(-18, -12, y); return { body: 1 - 0.6 * k, neck: 0.6 * k }; } },
    { name: 'gorget', kind: 'metal', f: (x, y, z) => gorget(x, y, z) + dents(x, y, z), lo: [-12, -23, -14], hi: [12, -12, 9], v: 0.22, error: 0.03, paint: dark, bones: B },
    { name: 'pads', kind: 'metal', f: pads, lo: [-29, -28, -13], hi: [28, -9, 11.5], v: 0.27, error: 0.03, paint: steel, bones: B },
    // `mask` runs evenly across the plate; the shader cuts it into stripes.
    { name: 'striped', kind: 'paint', f: striped, lo: [-25, -23, -8], hi: [-9, -8.5, 12], v: 0.22, error: 0.022, paint: (x, y, z, n, e) => ({ ...yellow(x, y, z, n, e), mask: 0.05 + 0.62 * ((x + 25) * 0.86 - (z - 10) * 0.42) / 24 }), bones: B },
    { name: 'rim', kind: 'metal', f: rim, lo: [-27, -23.5, -9], hi: [-8, -8, 13], v: 0.2, error: 0.025, paint: steel, bones: B },
    { name: 'chest', kind: 'metal', f: join(chest, heads), lo: [-13, -28.5, 0], hi: [16, -17, 12], v: 0.2, error: 0.025, paint: steel, bones: B },
    { name: 'hose', kind: 'leather', f: back, lo: [-28, -22, -14], hi: [-4, -4, -5], v: 0.22, error: 0.035, paint: rubber, bones: B },
    { name: 'clamps', kind: 'metal', f: clamps, lo: [-15, -18, -12], hi: [15, -8, -4], v: 0.22, error: 0.03, paint: dark, bones: B },
    { name: 'pipes', kind: 'metal', f: pipes, lo: [-13, -27, -5], hi: [0, -10, 11], v: 0.17, error: 0.03, paint: copper, bones: B },
    { name: 'torso', kind: 'cloth', f: torso, lo: [-20, -30, -13], hi: [20, -16, 9], v: 0.35, error: 0.05, paint: coat([0.09, 0.08, 0.07], { rough: 0.85 }), bones: B },
  ],
};
