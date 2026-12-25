/** Commander of the rig: a broad man with a dark beard in chipped orange power armour. */
import { box, bump, ellipsoid, fbm, lathe, limb, mirrored, mix, noise, pipe, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { HUMAN_BONES, coat, only } from './common.mjs';
import { bearded, brows, crewman, fur, hang, shadow, headOf } from './crew.mjs';

const ORANGE = [0.64, 0.275, 0.08];
const orange = coat(ORANGE, { rough: 0.54, vary: 0.26, wear: 0.19 }), steel = coat([0.5, 0.49, 0.475], { rough: 0.45, metal: 0.9, vary: 0.25 }), dark = coat([0.25, 0.245, 0.24], { rough: 0.5, metal: 0.85, vary: 0.25 }), rubber = coat([0.07, 0.066, 0.064], { rough: 0.6 }), cloth = coat([0.075, 0.07, 0.068], { rough: 0.9 }), yellow = coat([0.74, 0.5, 0.16], { rough: 0.55, vary: 0.16, wear: 0.2 });


// ---- hair --------------------------------------------------------------------------------------
/** Combed back from the brow; it leaves the temples free and comes down before the ears. */
const hairline = (x, y, z) => {
  const ax = Math.abs(x), wave = 0.22 * noise(x * 1.1, 2.5, 1) + 0.16 * noise(x * 3.1, 5, 1), line = 6.5 - 0.7 * bump(ax, 1.9) + 1.0 * bump(ax - 3.6, 2.2) + wave;
  const over = y - line, behind = 2.7 + 0.35 * Math.max(0, y - 2.5) + 0.25 * noise(y * 1.7, 3, 1) - z;
  return [over, behind];
};
const scalp = (x, y, z) => { const [over, behind] = hairline(x, y, z); return smooth(-1.6, -0.2, Math.max(over, behind)) * smooth(-9, -7, y); };
const face = crewman({ jaw: 1.12, brow: 1.18, nose: 1.1, age: 1.75, cheek: 1.05, lips: 0.9, bags: 1.35, beard: 0.5, skin: [0.535, 0.37, 0.3], seed: 4.1, fat: 0.95, hood: 1.15, broad: 0.55, stubble: (x, y, z) => Math.max(shadow({ line: 0.3 })(x, y, z), scalp(x, y, z)) });
const mane = (x, y, z) => {
  const [over, behind] = hairline(x, y, z);
  const low = y + 9 + 0.8 * z, rise = Math.max(0.14 * smooth(-0.05, 0.25, over) + 0.86 * smooth(0, 3.4, over), 0.3 * smooth(-0.1, 0.4, behind) + 0.7 * smooth(0, 3.2, behind) * mix(0.62, 1, smooth(3, 7, y)));
  return Math.min(rise, smooth(0, 2, low)) * (mix(1.2, 2.3, smooth(3.5, 10, y)) + 0.7 * bump(z - 4.5, 5.5) * smooth(7, 10.5, y)) - 0.04;
};
/** Locks run from the brow over the crown: which one a place belongs to is the angle around the head. */
const lock = (x, y, z) => { const a = Math.atan2(x, y - 0.5) * 8 + 0.5 * noise(x * 0.4, y * 0.25, z * 0.2) + 0.035 * z * (x / (Math.abs(x) + 1)), big = noise(a * 0.9, 3.7, z * 0.07), fine = noise(a * 2.6, 8.1, z * 0.1); return 0.42 * big + 0.14 * fine - 0.18 * bump(Math.abs(big) - 0.05, 0.16); };
const skull = (x, y, z) => smin(face.f(x, y, z), ellipsoid([0, 3.2, -1.9], [7.3, 8.4, 9.2])(x, y, z), 0.6);
const hair = (x, y, z) => {
  const h = mane(x, y, z), s = skull(x, y, z);
  if (h <= 0) return s + 0.35 - h;
  // The band of the headset presses it down.
  return smax(s - h - lock(x, y, z) * smooth(0, 0.7, h), arch(x, y, z, -0.42) - 3 * smooth(1.0, 3.2, Math.abs(z + 1.1 + 0.06 * y)), 0.4);
};

/** Dark, with grey at the temples and down the middle of the beard. */
const hue = (g) => [0.165 + g * 0.6, 0.128 + g * 0.62, 0.104 + g * 0.62];
// Over the brow the locks rise, so the shader draws them upright there.
const hairPaint = (x, y, z, n) => ({ c: hue(smooth(0.15, 0.6, noise(x * 0.9, y * 0.9, z * 0.25) * 0.5 + 0.75 * smooth(6, 0.5, y)) * 0.3), rough: 0.72, metal: 0, mask: n[2] > 0.62 ? 0 : 1 });
const chinned = (x, y, z) => smin(face.f(x, y, z), ellipsoid([0, -11.0, 6.2], [4.0, 2.6, 2.8])(x, y, z), 1.6);
const beard = fur(chinned, bearded({ full: 1.15, chin: 0.6, line: 0.3, lip: 0.85 }), { rough: 1.1 });
const beardPaint = (x, y, z) => { const ax = Math.abs(x), g = smooth(0.1, 0.8, 0.8 * noise(x * 1.9, y * 0.35, z * 1.9) + 0.75 * bump(ax - 0.6, 2.6) * smooth(-8.6, -10.5, y)) * 0.34; return { c: hue(g * 1.2), rough: 0.78, metal: 0, mask: 0 }; };

// ---- headset -----------------------------------------------------------------------------------
const EAR = [8.0, -1.5, -0.7], OUT = [1, 0.03, 0.1], onEar = (profile) => { const f = lathe(EAR, OUT, profile); return (x, y, z) => f(Math.abs(x), -1.5 + (y + 1.5) * 0.8, -0.7 + (z + 0.7) * 0.92); };
const pad = onEar((a, o) => Math.hypot(a * 0.9, o - 2.6) - 0.95), cup = onEar((a, o) => slab(a, o, 0.95, 0, 0.75, 3.1, 0.45)), cap = onEar((a, o, w) => Math.min(slab(a, o, 1.85, 0, 0.55, 2.45, 0.4) + 0.12 * bump(o - 1.35, 0.22), slab(a, o, 2.2, 0, 0.5, 0.85, 0.25))), capRim = onEar((a, o) => Math.hypot(a - 1.6, o - 2.75) - 0.3);
const arch = (x, y, z, r) => { const px = x, py = y - 0.5, a = 9.0 + r, b = 13.9 + r, k0 = Math.hypot(px / a, py / b), k1 = Math.hypot(px / (a * a), py / (b * b)); return (k0 * (k0 - 1)) / Math.max(k1, 1e-6); };
const band = (x, y, z) => { const d = arch(x, y, z, 0), zz = z + 1.1 + 0.06 * y; return smax(smax(Math.abs(d) - 0.3, Math.abs(zz) - 1.05 + 0.25 * smooth(2, 0, y), 0.15), 1.2 - y, 0.2); };
const yoke = (x, y, z) => { const ax = Math.abs(x); return Math.min(box([9.35, 1.9, -1.0], [0.42, 1.7, 0.85], 0.2)(ax, y, z), box([9.7, 0.8, -1.0], [0.4, 0.8, 1.3], 0.2)(ax, y, z)); };
const boom = pipe([[8.9, -3.6, 0.6], [8.9, -5.4, 3.2], [7.7, -6.7, 6.6], [5.7, -7.3, 9.2]], () => 0.21), mic = ellipsoid([5.0, -7.35, 9.75], [0.95, 0.6, 0.6]);

// ---- armour ------------------------------------------------------------------------------------
const dents = (x, y, z) => 0.12 * noise(x * 0.3, y * 0.3, z * 0.3) + 0.04 * fbm(x, y, z, 2);
const ball = ellipsoid([17.0, -20.0, -1.6], [11.4, 12.0, 12.2]), inner = (x, y, z) => 10.2 - 0.12 * (y + 18) - x + 0.012 * (z + 1) ** 2;
const ribs = (x, y, z) => Math.min(Math.abs(Math.atan2(z + 1.2, x - 7.8) - 0.42) * (x - 6), Math.abs(x - 17.0 - 0.16 * z + 0.1 * (y + 20)), Math.abs(y + 19.8 + 0.12 * (x - 15)) + Math.max(0, 1 - z));
const shoulder = (x, y, z) => { const ax = Math.abs(x), s = ball(ax, y, z); if (s > 4) return s; const d = s + dents(x, y, z) + 0.26 * bump(ribs(ax, y, z), 0.3); return smax(smax(d, -(s + 1.3), 0.2), inner(ax, y, z), 0.35); };
const lining = (x, y, z) => { const ax = Math.abs(x), s = ball(ax, y, z); return smax(s + 1.25, inner(ax, y, z) + 0.2, 0.3); };
const trim = (x, y, z) => { const ax = Math.abs(x), s = ball(ax, y, z), i = inner(ax, y, z); return smax(smax(s - 0.42, -(s + 1.0), 0.15), Math.max(i - 0.25, -(i + 0.75)), 0.2); };
/** A bow of steel over either shoulder, between the pad and the neck. */
const bow = (x, y, z) => { const ax = Math.abs(x), t = ax - 8.9 + 0.2 * (y + 12), r = Math.hypot((y + 20.6) * 0.96, z + 0.8) - 10.7; return smax(Math.min(slab(r, t, 0, 0, 0.62, 1.0, 0.18) + 0.14 * bump(t, 0.3), slab(r, t, -0.35, -0.2, 0.7, 1.35, 0.2)), -(y + 24), 0.3); };
const block = (x, y, z) => { const ax = Math.abs(x); return Math.min(turned(box([8.9, -18.4, 8.6], [1.9, 1.5, 1.3], 0.3), [8.9, -18.4, 8.6], [-0.55, 0.3, 0.1])(ax, y, z)); };
/** Breastplate with a collar that is cut out before the throat. */
const around = (x, y, z) => { const k = smooth(-15, -26, y); return (Math.hypot(x * 0.9, z + 2.8) - (8.7 + 5.4 * k)) * 0.86; };
const lipLine = (x, z) => { const ax = Math.abs(x); return -18.7 + 2.9 * smooth(3.0, 6.2, ax) + 0.9 * smooth(2, -6, z); };
const breast = (x, y, z) => { const ax = Math.abs(x), s = around(x, y, z), g = Math.min(Math.abs(ax - 4.6 - 0.35 * (y + 20)), Math.abs(y + 22.3 + 0.15 * ax)); return smax(smax(Math.abs(s + 0.3) - 0.55 + dents(x, y, z) + 0.22 * bump(g, 0.28), y - lipLine(x, z), 0.3), ax - 12.5, 0.4); };
const lip = (x, y, z) => { const s = around(x, y, z), e = y - lipLine(x, z); return smax(Math.hypot(e * 0.85, s + 0.25) - 0.72, Math.abs(x) - 12, 0.2); };
const lampBox = turned(box([-7.6, -19.6, 8.6], [1.7, 1.35, 0.9], 0.25), [-7.6, -19.6, 8.6], [-0.35, -0.55, 0.08]), lampGlass = turned(box([-7.75, -19.5, 9.2], [1.2, 0.85, 0.6], 0.15), [-7.75, -19.5, 9.2], [-0.35, -0.55, 0.08]);
const PADBOLT = [13.9, -21.0, 10.0], AXIS = [-0.22, 0.05, 1];
const bigBolt = lathe(PADBOLT, AXIS, (a, o) => Math.min(slab(a, o, 0, 0, 0.6, 1.75, 0.2), Math.abs(o - 1.15) + Math.abs(a - 0.6) * 0.9 - 0.42, slab(a, o, 0.65, 0, 0.35, 0.65, 0.12)));
const RIVETS = [[2.2, -20.8], [6.6, -18.4], [9.6, -21.4], [3.6, -23.8]];
const rivets = (x, y, z) => { let d = 9; const ax = Math.abs(x), s = around(x, y, z); if (z < 0) return 9; for (const [a, b] of RIVETS) d = Math.min(d, Math.hypot(ax - a, y - b, (s - 0.25) * 1.7) - 0.5); for (const [a, b, c] of [[12.1, -10.4, 1.6], [12.0, -11.6, 4.8], [12.1, -10.2, -2.2]]) d = Math.min(d, Math.hypot(ax - a, y - b, z - c) - 0.52); return d; };
const collar = lathe([0, -15.6, -3.2], [0, 1, 0.12], (a, o) => slab(a, o, 0, 7.0, 3.2, 0.9, 0.7) - 0.2 * Math.abs(Math.sin(a * 1.8)));
/** Warning marks on the front of the right pad. */
const mark = (x, y, z) => { const s = ball(-x, y, z) + dents(x, y, z); return s > 3 ? s : smax(smax(s - 0.3, -(s + 0.2), 0.1), Math.max(slab(x + 0.25 * (y + 15), y, -18.0, -14.2, 2.7, 1.9, 0.4), 2 - z), 0.16); };
const torso = (x, y, z) => smax(smin(ellipsoid([0, -30, -3], [15, 12.5, 8.5])(x, y, z), Math.min(limb([-14, -23, -3.5], [14, -23, -3.5], 4.6)(x, y, z), limb([2, -16.5, -5.5], [13, -20.5, -5], 4.0)(Math.abs(x), y, z)), 3), -(y + 29), 0.5);

const B = only('body'), H = only('head');
export default {
  bones: HUMAN_BONES,
  parts: [
    ...headOf(face, 0.78),
    brows(face, () => [0.115, 0.08, 0.06], { high: 0.1, tall: 0.6, lift: -0.12 }),
    { name: 'hair', kind: 'hair', f: hair, lo: [-10, -9, -13], hi: [10, 15.5, 10], v: 0.16, error: 0.02, worn: 0, paint: hairPaint, bones: H },
    { name: 'beard', kind: 'hair', f: beard, lo: [-9, -17, -2], hi: [9, -2, 13], v: 0.13, error: 0.016, worn: 0, paint: beardPaint, bones: hang(face) },
    { name: 'pad', kind: 'leather', f: pad, lo: [-10, -7, -6], hi: [10, 4, 5], v: 0.17, error: 0.025, paint: rubber, bones: H },
    { name: 'cup', kind: 'gloss', f: (x, y, z) => Math.min(cup(x, y, z), boom(x, y, z)), lo: [-11, -8, -6], hi: [11, 4, 11], v: 0.14, error: 0.02, paint: rubber, bones: H },
    { name: 'mic', kind: 'leather', f: mic, lo: [3.5, -8.5, 8.5], hi: [6.5, -6, 11], v: 0.14, error: 0.02, paint: rubber, bones: H },
    { name: 'cap', kind: 'paint', f: cap, lo: [-12, -6, -5], hi: [12, 3, 4], v: 0.14, error: 0.016, paint: orange, bones: H },
    { name: 'band', kind: 'metal', f: (x, y, z) => Math.min(band(x, y, z), yoke(x, y, z), capRim(x, y, z)), lo: [-11.5, -6, -5], hi: [11.5, 16, 4], v: 0.15, error: 0.018, paint: dark, bones: H },
    { name: 'collar', kind: 'cloth', whole: true, f: collar, lo: [-9, -20, -12], hi: [9, -10.5, 6], v: 0.25, error: 0.05, paint: cloth, bones: (x, y) => { const k = smooth(-18, -12, y); return { body: 1 - 0.6 * k, neck: 0.6 * k }; } },
    { name: 'shoulder', kind: 'paint', f: shoulder, lo: [-33, -31, -14], hi: [33, -6.5, 12], v: 0.26, error: 0.028, paint: orange, bones: B },
    { name: 'mark', kind: 'paint', f: mark, lo: [-23, -18, 2], hi: [-12, -10, 12], v: 0.18, error: 0.025, paint: (x, y, z, n, e) => ({ ...yellow(x, y, z, n, e), mask: 0.05 + 0.6 * ((x + 23) * 0.8 + (y + 18) * 0.6) / 13 }), bones: B },
    { name: 'lining', kind: 'leather', f: lining, lo: [-28, -29, -14], hi: [28, -10, 11], v: 0.4, error: 0.08, paint: rubber, bones: B },
    { name: 'trim', kind: 'metal', f: trim, lo: [-20, -31, -15], hi: [20, -6, 12.5], v: 0.2, error: 0.025, paint: steel, bones: B },
    { name: 'bow', kind: 'metal', f: (x, y, z) => Math.min(bow(x, y, z), block(x, y, z)), lo: [-14, -25, -13], hi: [14, -7, 12], v: 0.2, error: 0.025, paint: steel, bones: B },
    { name: 'breast', kind: 'paint', f: breast, lo: [-14, -30, -4], hi: [14, -14, 14], v: 0.22, error: 0.025, paint: orange, bones: B },
    { name: 'lip', kind: 'metal', f: lip, lo: [-13, -20.5, -12], hi: [13, -13, 9], v: 0.18, error: 0.022, paint: steel, bones: B },
    { name: 'studs', kind: 'metal', f: (x, y, z) => Math.min(rivets(x, y, z), mirrored(bigBolt)(x, y, z), lampBox(x, y, z)), lo: [-19, -25, -4], hi: [19, -11.5, 13], v: 0.15, error: 0.018, paint: dark, bones: B },
    { name: 'lamp', kind: 'gloss', f: lampGlass, lo: [-10, -21, 7.5], hi: [-5.5, -18, 11], v: 0.14, error: 0.02, paint: coat([0.03, 0.035, 0.04], { rough: 0.15 }), bones: B },
    { name: 'torso', kind: 'cloth', f: torso, lo: [-20, -30, -13], hi: [20, -11, 9], v: 0.4, error: 0.08, paint: cloth, bones: B },
  ],
};
