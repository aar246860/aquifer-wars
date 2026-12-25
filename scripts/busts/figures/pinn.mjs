/** Distiller: a heavy olive helmet over a gas mask with three glowing lenses, a thick hose behind it and a ring of glass around the neck in which something green runs. */
import { box, bump, clamp, disc, ellipsoid, fbm, hose, join, lathe, limb, mix, noise, pipe, ring, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { BASE_BONES, coat, only } from './common.mjs';

const olive = coat([0.255, 0.24, 0.158], { rough: 0.46, vary: 0.4, wear: 0.05 }), drab = coat([0.33, 0.305, 0.225], { rough: 0.44, metal: 0.6, vary: 0.3 }), steel = coat([0.5, 0.47, 0.39], { rough: 0.36, metal: 0.9, vary: 0.25 });
const gun = coat([0.27, 0.255, 0.215], { rough: 0.4, metal: 0.8, vary: 0.25 }), rubber = coat([0.1, 0.098, 0.09], { rough: 0.42 }), cloth = coat([0.09, 0.088, 0.066], { rough: 0.85 }), brass = coat([0.42, 0.32, 0.17], { rough: 0.38, metal: 1, vary: 0.25 });
const cutBox = (c, h, a, k, e = 0.3) => turned((x, y, z) => { const p = Math.abs(x - c[0]) / h[0], q = Math.abs(y - c[1]) / h[1], r = Math.abs(z - c[2]) / h[2]; return smax(box(c, h, e)(x, y, z), (Math.max(p + q, p + r, q + r) - k) * Math.min(...h) * 0.7, 0.2); }, c, a);

// ---- helmet -----------------------------------------------------------------------------------
const dome = ellipsoid([0, 3.2, -1.3], [8.7, 9.1, 10.4]), low = ellipsoid([0, -1.5, -3.2], [8.3, 7.2, 8.0]);
const outer = (x, y, z) => smin(dome(x, y, z), low(x, y, z), 2) + 0.07 * noise(x * 0.35, y * 0.35, z * 0.35);
/** The edge of the helmet: over the eyes, then down behind the ear. Negative where there is helmet. */
const hem = (x, y, z) => mix(4.0 - 0.1 * Math.abs(x), -5.4, smooth(3.4, -1.6, z)) - y;
const helmet = (x, y, z) => {
  const ax = Math.abs(x), o = outer(x, y, z);
  let d = o;
  // Raised plates: one over the middle, one on either side, and a band above the eyes.
  const middle = Math.max(ax - 2.5 + 0.06 * z, 5.6 - y - 0.16 * Math.min(0, z)), t = z + 0.3 * (y - 7), side = Math.max(Math.min(slab(t, y, 3.0, 8.4, 2.2, 3.3, 0.7), slab(t, y, -4.4, 6.9, 3.6, 5.2, 0.9)), 3.2 + 0.05 * z - ax), band = Math.max(hem(x, y, z) - 0.2, y - 5.0 + 0.1 * ax, 0.5 - z);
  d = Math.min(d, smax(o - 0.55, middle, 0.18), smax(o - 0.48, side, 0.18), smax(o - 0.4, band, 0.2));
  d += 0.26 * bump(Math.max(Math.abs(z - 2.4 + 0.1 * ax), ax - 2.4), 0.16) + 0.26 * bump(Math.max(Math.abs(z + 4.6), 2.6 - ax), 0.18) + 0.22 * bump(Math.max(Math.abs(y - 1.4 - 0.12 * z), z + 5), 0.17);
  // A slot in the middle plate.
  d = smax(d, -Math.max(slab(ax, z, 0, 5.2, 1.1, 0.28, 0.25), Math.abs(o) - 0.8), 0.12);
  return smax(smax(d, -(o + 0.8), 0.2), hem(x, y, z), 0.25);
};
const HEADS = [[2.0, 11.7, 3.4], [2.0, 12.2, -1.2], [2.1, 7.4, 7.2], [4.4, 10.3, -4.6], [6.6, 8.6, -4.4], [6.0, 8.3, 2.2], [7.9, 5.6, 1.6], [4.0, 4.4, 7.3], [6.6, 4.1, 5.2]];
const rivets = (x, y, z) => { const ax = Math.abs(x); let d = Infinity; for (const c of HEADS) d = Math.min(d, Math.hypot(ax - c[0], y - c[1], z - c[2]) - 0.9); return smax(d + 0.45, Math.abs(outer(x, y, z) - 0.3) - 0.36, 0.2); };
const lining = (x, y, z) => smax(ellipsoid([0, 0.8, -0.6], [7.7, 10.2, 9.2])(x, y, z), -(y + 9), 0.6) + 0.07 * Math.abs(Math.sin(y * 1.8));

// ---- mask ---------------------------------------------------------------------------------------
/** How far the snout reaches at this height. */
const reach = (y) => mix(9.3, 12.6, Math.pow(clamp((1.8 - y) / 6.6), 0.8)) - 1.0 * smooth(-6, -10, y);
const snout = (x, y, z) => {
  const ax = Math.abs(x), k = clamp((1.8 - y) / 8), hx = mix(1.5, 4.5, k), f = reach(y);
  let d = slab(x, z, 0, (f + 1) / 2, hx, (f - 1) / 2, 0.7) * 0.9;
  d = smax(d, ax * 0.78 + z * 0.62 - mix(6.7, 10.1, k), 0.5);
  d = smax(d, Math.max(y - 1.9, -(y + 9.7) + 0.35 * Math.max(0, 10 - z)), 1.1);
  // A ridge runs down the nose, and seams set off the cheeks.
  d -= 0.24 * smooth(0.18, -0.18, ax - mix(0.9, 2.3, k)) * smooth(-8.9, -8.4, y);
  return d + 0.24 * bump(Math.max(Math.abs(y + 3.0 - 0.35 * ax), 1.2 - ax), 0.17);
};
const plateOf = (x, y, z) => smax(smin(ellipsoid([0, -2.4, 2.4], [7.0, 7.6, 6.4])(x, y, z), snout(x, y, z), 0.9), -(z + 2), 0.4);
const grillAt = (x, y, z) => {
  const w = z - reach(y), o = slab(x, y, 0, -5.9, 2.05, 2.95, 0.8), frame = smax(Math.abs(o + 0.32) - 0.36, Math.abs(w - 0.2) - 0.7, 0.16);
  const upper = smax(slab(x, y, 0, -4.65, 1.15, 0.95, 0.3), Math.abs(w) - 0.55, 0.16), lower = smax(slab(x, y, 0, -7.05, 1.15, 1.05, 0.3), Math.abs(w - 0.1) - 0.62, 0.16);
  return Math.min(frame, upper + 0.2 * bump(((y + 9.4) * 1.6) % 1 - 0.5, 0.3), lower + 0.25 * smooth(0.65, 0.5, Math.hypot(x, y + 7.05)));
};
const EYES = [3.35, 1.1, 8.1], GAZE = [0.2, 0.0, 1];
const goggle = lathe(EYES, GAZE, (a, o, w) => Math.min(slab(a, o, -0.6, 0, 1.4, 2.75, 0.3) + 0.12 * bump(Math.sin(w * 5) * o, 0.3) * smooth(2.4, 2.7, o), smax(slab(a, o, 0.9, 0, 0.9, 2.3, 0.25), -slab(a, o, 1.6, 0, 1.3, 1.62, 0.2), 0.15)));
const bezel = lathe(EYES, GAZE, (a, o) => Math.min(Math.hypot(a - 1.75, o - 1.98) - 0.36, Math.hypot(a - 0.75, o - 2.45) - 0.26));
const pane = lathe(EYES, GAZE, (a, o) => slab(a + 0.1 * o * o, o, 0.75, 0, 0.6, 1.7, 0.1));
const THIRD = [0, 3.5, 9.0], UP = [0, 0.1, 1];
const socket = lathe(THIRD, UP, (a, o) => Math.min(smax(slab(a, o, 0, 0, 1.35, 1.5, 0.25), -slab(a, o, 1.6, 0, 1.0, 0.92, 0.1), 0.1), Math.hypot(a - 1.3, o - 1.2) - 0.28)), eye3 = lathe(THIRD, UP, (a, o) => slab(a + 0.12 * o * o, o, 0.45, 0, 0.6, 1.0, 0.1));
const FILTER = [5.5, -6.2, 7.0], OUT = [0.72, -0.08, 0.68];
const filter = lathe(FILTER, OUT, (a, o, w) => Math.min(slab(a, o, -0.6, 0, 2.2, 2.3, 0.4), slab(a, o, 1.3, 0, 0.9, 2.65, 0.3) + 0.2 * smooth(0.3, 0.7, Math.sin(w * 14)) * smooth(2.2, 2.5, o), slab(a, o, 2.1, 0, 0.7, 1.75, 0.25)));
const filterRing = lathe(FILTER, OUT, (a, o) => Math.min(Math.hypot(a - 2.25, o - 2.0) - 0.28, Math.hypot(a - 2.8, o - 1.15) - 0.26, slab(a, o, 2.5, 0, 0.65, 0.6, 0.2)));
/** From the filter back to the ear: a pipe in boxes. */
const cheek = join(limb([5.6, -5.6, 5.6], [7.0, -2.8, 0.8], 1.05, 0.95), cutBox([6.5, -4.3, 3.4], [1.4, 1.5, 1.2], [0.5, 0.3, 0], 1.6, 0.25), cutBox([6.9, 1.0, 5.3], [0.9, 1.45, 1.9], [0, 0.5, 0], 1.6, 0.25));
const clip = join(turned(box([7.75, 1.0, 5.6], [0.3, 0.7, 0.8], 0.2), [7.75, 1.0, 5.6], [0, 0.5, 0]));
const EAR = [7.9, 0.0, -1.6], SIDE = [1, 0.02, 0.05];
const cup = lathe(EAR, SIDE, (a, o, w) => Math.min(slab(a, o, 0, 0, 1.5, 4.5, 0.4) + 0.2 * bump(Math.sin(w * 4) * o, 0.3) * smooth(3.7, 4, o), slab(a, o, 1.5, 0, 0.75, 3.1, 0.35) + 0.2 * bump(o - 2.3, 0.18)));
const cupRing = lathe(EAR, SIDE, (a, o) => Math.min(Math.hypot(a - 1.45, o - 3.55) - 0.4, Math.hypot(a - 2.2, o - 2.75) - 0.24));

// ---- hoses, neck, ring of glass -------------------------------------------------------------------
const trunk = hose([[-7.4, 2.2, -5.6], [-11.4, 4.2, -7.2], [-14.6, 1.8, -7.6], [-16.0, -4.6, -6.4], [-15.8, -12, -5.0], [-14.6, -19, -4]], 1.95, 1.05, 0.32);
const cuff = lathe([-8.0, 2.4, -5.8], [-0.95, 0.35, -0.35], (a, o) => Math.min(slab(a, o, 0, 0, 1.5, 2.6, 0.3), Math.hypot(a - 1.2, o - 2.4) - 0.36));
const small = hose([[4.6, -9.0, 5.6], [6.4, -12.4, 5.6], [5.4, -16, 5.4], [6.6, -21, 6]], 0.95, 0.8, 0.18);
const throat = lathe([0, -13, -2.6], [0, 1, 0.12], (a, o) => slab(a, o, 0, 0, 7, 6.0, 1.2) - 0.35 * Math.abs(Math.sin(a * 1.7)));
/** The ring lies tilted: high behind the head, low in front, and open there. */
const HUB = [0, -13.9, -0.6], round = (w) => [HUB[0] + Math.sin(w) * 12.4, HUB[1] - Math.cos(w) * 3.4, HUB[2] + Math.cos(w) * 11.0];
const way = Array.from({ length: 19 }, (_, i) => round(mix(0.42, 2 * Math.PI - 0.42, i / 18)));
const glass = pipe(way, () => 1.42, 3);
const bands = join(...[0.78, 0.98, 1.32, 1.5, 1.95, 2.2, 2.75, 3.14, 3.55, 4.1, 4.4, 4.85, 5.1, 5.4].map((w) => { const p = round(w), q = round(w + 0.02); return ring(p, q.map((v, i) => v - p[i]), 1.4, 0.1 + 0.05 * bump(((w * 7) % 1) - 0.5, 0.4)); }));
/** Light that catches the edges of the glass. */
const edges = join(...[[0.55, 1.28], [-0.35, -1.34], [1.3, -0.5]].map(([out, up]) => pipe(way.map((p, i) => { const w = mix(0.42, 2 * Math.PI - 0.42, i / 18); return [p[0] + Math.sin(w) * out, p[1] + up, p[2] + Math.cos(w) * out]; }), () => 0.1, 2)));
const cuffs = join(...[0.42, 2 * Math.PI - 0.42].map((w, i) => { const p = round(w), q = round(w + (i ? -0.05 : 0.05)); return lathe(p, q.map((v, k) => v - p[k]), (a, o) => Math.min(slab(a, o, -0.3, 0, 1.2, 1.9, 0.25) + 0.15 * bump(((a + 0.3) * 1.5) % 1, 0.25), Math.hypot(a - 0.95, o - 1.72) - 0.34)); }));

// ---- coat -----------------------------------------------------------------------------------------
const bodyForm = (x, y, z) => smin(ellipsoid([0, -30, -2.6], [16.5, 13.4, 10.6])(x, y, z), limb([0, -21.6, -3], [13, -21.6, -3], 4.6, 4)(Math.abs(x), y, z), 3);
const torso = (x, y, z) => smax(bodyForm(x, y, z), -(y + 29), 0.5) + 0.22 * fbm(x * 0.35, y * 0.35, z * 0.35, 3);
const PAD = ellipsoid([16.4, -22.4, -1.6], [8.6, 8.0, 9.2]);
const pads = (x, y, z) => {
  const ax = Math.abs(x), s = PAD(ax, y, z) + 0.12 * noise(x * 0.3, y * 0.3, z * 0.3);
  // A cap riveted on, and a seam from front to back.
  let d = Math.min(s, smax(s - 0.4, -(y + 19.4 + 0.12 * z), 0.2));
  d = Math.min(d, smax(s - 0.42, Math.max(slab(ax, y, 15.4, -18.2, 2.7, 2.1, 0.5), 2 - z), 0.18));
  d += 0.28 * bump(z - 0.4, 0.18) + 0.26 * bump(Math.max(Math.abs(ax - 11.6 - 0.1 * (z - 2)), 0.4 - z), 0.17);
  return smax(smax(d, -(s + 1.2), 0.2), -(y + 28), 0.4);
};
const slabs = join(...[-1, 1].flatMap((s) => [cutBox([8.6 * s, -17.8, 3.6], [2.4, 1.1, 5.6], [0.42, 0.5 * s, 0.26 * -s], 1.65, 0.3), cutBox([11.4 * s, -16.6, -4.6], [2.7, 1.5, 4.4], [0.1, 0, 0.2 * -s], 1.6, 0.35)]), cutBox([0, -15.4, -10.4], [7.6, 4.6, 2.4], [-0.1, 0, 0], 1.65, 0.4));
const chest = join(cutBox([1.6, -20.4, 9.2], [4.2, 2.7, 1.9], [-0.3, 0, 0], 1.62, 0.3), cutBox([-6.2, -22.4, 8.0], [2.7, 2.6, 1.6], [-0.3, -0.4, 0], 1.55, 0.25), cutBox([8.6, -22.4, 7.4], [2.6, 2.6, 1.6], [-0.3, 0.45, 0], 1.55, 0.25));
const fittings = join(...[-1, 1].flatMap((s) => [[13.4, -17.0, 6.6], [17.4, -17.0, 6.3], [13.4, -19.6, 7.3], [17.4, -19.6, 7.1]].map(([x, y, z]) => ellipsoid([x * s, y, z - 0.35], [0.42, 0.42, 0.55]))), disc([3.6, -19.2, 11.2], [0, 0.32, 1], 1.15, 0.45, 0.18), disc([3.6, -19.1, 11.6], [0, 0.32, 1], 0.5, 0.45, 0.12), box([-0.2, -19.4, 11.0], [0.9, 0.5, 0.5], 0.2), disc([-16.4, -14.0, 3.0], [-0.1, 1, 0.45], 0.7, 0.45), disc([16.4, -14.0, 3.0], [0.1, 1, 0.45], 0.7, 0.45), disc([-19.4, -14.8, -3], [-0.4, 1, 0], 0.7, 0.45), disc([-9.4, -16.6, 5.4], [-0.2, 1, 0.4], 0.6, 0.4), disc([9.4, -16.6, 5.4], [0.2, 1, 0.4], 0.6, 0.4), limb([-15.8, -14.4, -4], [-13.6, -15.8, -6.4], 1.2, 1.2));

const B = only('body'), H = only('head'), flat = (f) => (x, y, z) => f(Math.abs(x), y, z);
const bend = (x, y) => { const k = smooth(-17, -11, y), h = smooth(-11, -7, y); return { body: 1 - k, neck: k * (1 - h), head: k * h }; };
/** The trunk hangs from the head and stands on the shoulder. */
const loose = (x, y, z) => { const k = smooth(-8, -15.5, x) * 0.6 + 0.4 * smooth(1, -8, y) * smooth(-10, -14, x); return { head: 1 - k, body: k }; };
const lens = (c, r) => (x, y, z) => ({ c: [0.02, 0.08, 0.03], rough: 0.07, metal: 0, glow: 0.4, mask: clamp(Math.hypot(Math.abs(x) - c[0] - 0.2, y - c[1]) / r) * 0.78 });
export default {
  bones: BASE_BONES,
  parts: [
    { name: 'helmet', kind: 'paint', f: helmet, lo: [-10, -6.5, -13], hi: [10, 13.5, 10.5], v: 0.16, error: 0.02, worn: 0.6, paint: olive, bones: H },
    { name: 'rivets', kind: 'metal', f: rivets, lo: [-9.5, 3, -6], hi: [9.5, 13.5, 9], v: 0.12, error: 0.024, paint: steel, bones: H },
    { name: 'lining', kind: 'leather', f: lining, lo: [-8.5, -10, -10.5], hi: [8.5, 11.5, 9.2], v: 0.26, error: 0.05, paint: rubber, bones: H },
    { name: 'mask', kind: 'metal', f: plateOf, lo: [-7.5, -11, -2.6], hi: [7.5, 5.8, 13.5], v: 0.15, error: 0.014, paint: drab, bones: H },
    { name: 'grill', kind: 'metal', f: grillAt, lo: [-2.6, -10.2, 10], hi: [2.6, -3, 14], v: 0.11, error: 0.016, paint: gun, bones: H },
    { name: 'goggles', kind: 'metal', f: join(flat(goggle), socket), lo: [-7.5, -2.3, 5.5], hi: [7.5, 5.4, 11.5], v: 0.12, error: 0.022, paint: gun, bones: H },
    { name: 'bezels', kind: 'metal', f: flat(bezel), lo: [-7, -2, 7], hi: [7, 4.2, 11], v: 0.12, error: 0.025, paint: steel, bones: H },
    { name: 'panes', kind: 'lens', f: flat(pane), lo: [-6, -1.2, 7.5], hi: [6, 3.4, 10.6], v: 0.12, error: 0.008, worn: 0, paint: lens(EYES, 1.6), bones: H },
    { name: 'pane3', kind: 'lens', f: eye3, lo: [-1.5, 2, 8], hi: [1.5, 5, 11], v: 0.1, error: 0.008, worn: 0, paint: (x, y) => ({ c: [0.02, 0.08, 0.03], rough: 0.07, metal: 0, glow: 0.4, mask: clamp(Math.hypot(x, y - 3.6) / 0.95) * 0.7 }), bones: H },
    { name: 'filters', kind: 'metal', f: flat(filter), lo: [-10, -9.5, 3.5], hi: [10, -3, 11.5], v: 0.15, error: 0.028, paint: gun, bones: H },
    { name: 'filterRings', kind: 'metal', f: flat(filterRing), lo: [-10, -9, 6.5], hi: [10, -3.5, 11.5], v: 0.11, error: 0.018, paint: steel, bones: H },
    { name: 'cheeks', kind: 'metal', f: flat(cheek), lo: [-9, -7.5, -1], hi: [9, 3, 7.8], v: 0.16, error: 0.02, paint: drab, bones: H },
    { name: 'clips', kind: 'metal', f: flat(clip), lo: [-9, -0.5, 4], hi: [9, 2.5, 7], v: 0.12, error: 0.02, paint: brass, bones: H },
    { name: 'cups', kind: 'paint', f: flat(cup), lo: [-11, -5.2, -7], hi: [11, 5.2, 4], v: 0.17, error: 0.028, worn: 0.6, paint: drab, bones: H },
    { name: 'cupRings', kind: 'metal', f: flat(cupRing), lo: [-11, -4.6, -6.5], hi: [11, 4.6, 3.5], v: 0.15, error: 0.03, paint: gun, bones: H },
    { name: 'trunk', kind: 'leather', f: trunk, lo: [-20, -20, -11], hi: [-6, 7.5, -1], v: 0.2, error: 0.05, paint: rubber, bones: loose },
    { name: 'cuff', kind: 'metal', f: cuff, lo: [-12, -1.5, -10], hi: [-5, 6.5, -2], v: 0.17, error: 0.025, paint: gun, bones: H },
    { name: 'throat', kind: 'cloth', f: throat, lo: [-7.5, -21, -10], hi: [7.5, -5, 5], v: 0.26, error: 0.06, paint: rubber, bones: bend },
    { name: 'smalls', kind: 'leather', f: flat(small), lo: [-8.5, -22, 3], hi: [8.5, -7, 8], v: 0.19, error: 0.055, paint: rubber, bones: bend },
    { name: 'glass', kind: 'tube', f: glass, lo: [-15, -20, -14], hi: [15, -8, 12.5], v: 0.2, error: 0.03, worn: 0, paint: (x, y, z) => ({ c: [0.03, 0.13, 0.07], rough: 0.06, metal: 0, glow: clamp(0.08 + 0.8 * fbm(x * 0.55, y * 0.55, z * 0.55, 3) + 0.2 * noise(x * 1.7, y * 1.7, z * 1.7), 0, 0.6) }), bones: B },
    { name: 'bands', kind: 'lens', f: join(bands, edges), lo: [-15, -20, -14], hi: [15, -8, 12.5], v: 0.12, error: 0.03, worn: 0, paint: () => ({ c: [0.1, 0.3, 0.15], rough: 0.2, metal: 0, glow: 0.2, mask: 0.3 }), bones: B },
    { name: 'cuffs', kind: 'metal', f: cuffs, lo: [-9, -20, 5], hi: [9, -13, 13], v: 0.15, error: 0.022, paint: brass, bones: B },
    { name: 'torso', kind: 'cloth', f: torso, lo: [-19, -30, -14], hi: [19, -16, 9.5], v: 0.34, error: 0.05, paint: cloth, bones: B },
    { name: 'pads', kind: 'paint', f: pads, lo: [-26, -29, -12], hi: [26, -13, 9], v: 0.26, error: 0.034, worn: 0.6, paint: olive, bones: B },
    { name: 'slabs', kind: 'paint', f: slabs, lo: [-16, -22, -14], hi: [16, -10, 10], v: 0.2, error: 0.022, worn: 0.6, paint: olive, bones: B },
    { name: 'chest', kind: 'paint', f: chest, lo: [-10, -27, 4], hi: [12, -16, 12.5], v: 0.18, error: 0.022, worn: 0.6, paint: olive, bones: B },
    { name: 'fittings', kind: 'metal', f: fittings, lo: [-21, -21, -9], hi: [18, -12, 13], v: 0.15, error: 0.024, paint: brass, bones: B },
  ],
};
