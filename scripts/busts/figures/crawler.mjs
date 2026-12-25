/** Probe unit: a slim machine in scuffed white enamel, one glowing slit for an eye, a neck of pistons and cables, an antenna on its shoulder. */
import { bump, box, clamp, disc, ellipsoid, hose, join, lathe, limb, mix, pipe, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { BASE_BONES, coat, only } from './common.mjs';

const white = coat([0.475, 0.46, 0.425], { rough: 0.44, vary: 0.3, wear: 0.02 }), dark = coat([0.15, 0.152, 0.155], { rough: 0.4, metal: 0.8, vary: 0.25 }), rubber = coat([0.07, 0.072, 0.075], { rough: 0.5 });
const bare = coat([0.42, 0.42, 0.41], { rough: 0.34, metal: 1, vary: 0.2 }), soot = coat([0.09, 0.092, 0.095], { rough: 0.5, metal: 0.6, vary: 0.2 });

// ---- head -------------------------------------------------------------------------------------
const cranium = ellipsoid([0, 3.6, -1.1], [7.4, 8.7, 9.5]);
/** The jaw rises from the chin to the ear in a straight line. */
const jaw = (y, z) => (-y - 10.9 + 0.66 * Math.max(0, 6.2 - z)) * 0.84;
/** The skull runs down into a face with flat sides and a flat front that ends in a small chin. */
const form = (x, y, z) => {
  const ax = Math.abs(x), k = clamp((y + 11) / 12), hx = mix(4.7, 6.95, Math.pow(k, 0.75)), front = mix(7.3, 8.35, Math.pow(k, 0.7)) - 0.05 * ax;
  let lower = slab(x, z, 0, (front - 6) / 2, hx, (front + 6) / 2, 1.6);
  lower = smax(lower, ax * 0.72 + z * 0.69 - mix(6.7, 9.2, k), 1.4);
  lower = smax(lower, Math.max((y - 1.2) * 0.8, jaw(y, z)), 0.8);
  return smin(cranium(x, y, z), lower, 1.5);
};
/** The groove of the visor: negative inside. It narrows towards the ear. */
const slot = (x, y, z) => { const k = smooth(-0.5, 5.5, z); return Math.max(Math.abs(y - 0.1 - 0.1 * (1 - k)) - mix(0.55, 1.42, k), 0.4 - z); };
/** What is open between the cheek and the ear, where the machine shows. */
const gap = (x, y, z) => {
  const back = Math.max(z + 2.6, y + 2.2, -(z + 9)), t = z + 0.62 * (y + 5.6);
  // A window in the cheek, wide at the top.
  return Math.min(back, Math.max(slab(t, y, 1.75, -5.2, mix(0.45, 1.25, smooth(-7, -3.6, y)), 1.7, 0.35), 2 - Math.abs(x)));
};
const nape = (x, y, z) => -(y + mix(-1.2, 4.6, smooth(-1.5, -6.5, z)));
const shell = (x, y, z) => {
  const ax = Math.abs(x), front = smooth(1, 4, z);
  let d = form(x, y, z);
  // The brow stands out over the visor, the cheek a little less.
  d -= 0.1 * smooth(2.6, 1.6, y) * smooth(1.2, 1.7, y) * front;
  // Seams: over the crown, down the temple, along the front of the face and around the chin.
  const crown = Math.abs(z - 1.2 - 0.16 * (y - 2) + 0.1 * ax), middle = ax, temple = Math.max(Math.abs(y - 6.2 + 0.32 * (z + 1)), z - 1.4), rib = Math.max(Math.abs(ax - 2.3 - 0.1 * (y - 1)), 1.4 + 0.16 * (y - 2) - 0.1 * ax - z), brow = Math.max(Math.abs(y - 4.4 - 0.1 * ax), ax - 2.5, 1.6 - z);
  const edge = Math.max(Math.abs(ax - mix(2.5, 4.35, clamp((y + 8.4) / 7)) + 0.35 * bump(y + 4.8, 2.2)), y + 1, -8.6 - y, 2 - z), chin = Math.max(Math.abs(y + 8.4 - 0.1 * ax), 1 - z);
  if (y > 1) d += 0.26 * bump(crown, 0.17) + 0.2 * bump(middle, 0.14) * smooth(3, 3.6, y) * smooth(-9, -8, -Math.abs(z)) * (z < 1.2 ? 1 : 0) + 0.22 * bump(temple, 0.15) + 0.24 * bump(rib, 0.15) + 0.2 * bump(brow, 0.13);
  else d += 0.26 * bump(edge, 0.16) + 0.26 * bump(chin, 0.17);
  d = smax(d, -(d + 1.15), 0.15);
  d = smax(d, -slot(x, y, z), 0.22);
  d = smax(d, -gap(x, y, z), 0.25);
  return y < 0 || z < -1 ? smax(d, z < -1 ? nape(x, y, z) : -99, 0.3) : d;
};
/** Small caps of screws, dark in the enamel. */
const SCREWS = [[4.2, 8.6, 5.0], [6.4, 6.9, 1.9], [2.2, 10.7, 3.2], [5.6, 3.0, 5.9], [5.4, -3.0, 5.2], [3.9, -7.5, 3.9], [6.4, 7.6, -4.6]];
const screws = (x, y, z) => { const ax = Math.abs(x); let d = Infinity; for (const c of SCREWS) d = Math.min(d, Math.hypot(ax - c[0], y - c[1], z - c[2]) - 0.36); return Math.max(d, Math.abs(form(x, y, z)) - 0.12); };
const core = (x, y, z) => smax(form(x, y, z) + 0.85 - 0.1 * Math.abs(Math.sin(y * 2.4 + z * 0.8)) * smooth(-2, -4, y), -(y + 10), 0.4);
const inlay = (x, y, z) => Math.max(form(x, y, z) + 0.72, slot(x, y, z) - 0.35);
const SLIT = 0.0;
const slit = (x, y, z) => { const f = form(x, y, z) + 0.92; return Math.max(Math.hypot(f, (y - SLIT) * 1.0) - 0.34, 3.2 - z); };
/** A frame of steel that carries the jaw, over the opening. */
const frame = join(limb([6.1, -3.2, 1.2], [4.3, -8.0, 2.6], 0.4, 0.36), limb([6.2, -2.6, -3.0], [3.6, -10.0, 3.2], 0.5, 0.4), limb([5.2, -4.8, -3.6], [3.0, -9.8, 0.4], 0.34, 0.3), limb([5.5, -3.4, -5.2], [3.4, -7.4, -4.4], 0.6));

const EAR = [7.5, 0.4, -2.2], OUT = [1, 0.03, 0.06];
const cup = lathe(EAR, OUT, (a, o, w) => Math.min(slab(a, o, -0.4, 0, 1.5, 3.7, 0.35) + 0.16 * bump(Math.sin(w * 3) * o, 0.24) * smooth(3.0, 3.3, o), slab(a, o, 1.1, 0, 0.75, 2.95, 0.3)));
const rims = lathe(EAR, OUT, (a, o) => Math.min(Math.hypot(a - 1.15, o - 3.25) - 0.3, Math.hypot(a - 1.95, o - 2.15) - 0.42, Math.hypot(a - 1.9, o - 1.4) - 0.2));
const lampOf = lathe(EAR, OUT, (a, o) => slab(a + 0.1 * o * o, o, 1.6, 0, 0.55, 1.75, 0.15));
/** Dark machinery that arches over the ear and holds on to the skull. */
const arch = (x, y, z) => { const d = form(x, y, z), r = Math.hypot(y - EAR[1], z - EAR[2]), a = Math.atan2(y - EAR[1], z - EAR[2]); return smax(smax(d - 0.75 + 0.2 * bump(Math.sin(a * 6) * r, 0.5), Math.abs(r - 4.7) - 0.75, 0.25), Math.max(z - 1.2, -y - 1.5, 4 - x), 0.3); };

// ---- neck ---------------------------------------------------------------------------------------
const column = lathe([0, -13, -2.6], [0, 1, 0.12], (a, o) => slab(a, o, 0, 0, 7.4, 3.5, 0.5) - 0.34 * smooth(-0.2, 0.3, Math.sin(a * 2.6)));
const pistons = join(limb([3.6, -7.6, 2.6], [4.4, -12.2, 3.2], 0.62), limb([4.4, -12.0, 3.2], [5.0, -17.6, 4.0], 0.36), limb([4.5, -6.6, -4.4], [6.2, -12.4, -5], 0.75), limb([6.2, -12.0, -5], [7.4, -17.4, -5.2], 0.42), disc([3.6, -7.4, 2.6], [1, 0, 0], 0.85, 0.5), disc([4.5, -12.2, 3.2], [-0.1, 1, -0.1], 0.8, 0.3));
const wires = join(hose([[5.4, -4.4, -2.6], [7.6, -8.6, -2.4], [6.4, -13, 0.2], [7.0, -18, 1.4]], 0.6, 0.62, 0.13), pipe([[4.2, -5.6, -0.6], [5.4, -9.6, 0.4], [4.6, -13.6, 1.8], [6.2, -18, 2.6]], () => 0.38), pipe([[2.2, -8.8, 3.4], [2.7, -12, 2.4], [2.2, -15, 2.6], [3.2, -18.6, 4.8]], () => 0.42), pipe([[4.8, -4.6, -5], [8.2, -7.8, -6.2], [8.8, -12.6, -5.4], [9.4, -17, -4]], () => 0.5));

// ---- shoulders and chest --------------------------------------------------------------------------
const chestForm = (x, y, z) => smin(ellipsoid([0, -28, -2.4], [15.5, 12.6, 10.2])(x, y, z), limb([0, -20.4, -3], [12.5, -20.4, -3], 4.6, 3.8)(Math.abs(x), y, z), 3);
/** The chest plate lies around the neck like a yoke. */
const yoke = (x, y, z) => {
  const s = chestForm(x, y, z), ax = Math.abs(x), hole = Math.hypot(x * 0.95, z + 1.4) - 7.0 - 0.05 * (z + 2);
  let d = smax(smax(s - 0.7, -(s + 0.3), 0.15), -hole, 0.35);
  d += 0.3 * bump(Math.max(Math.abs(z - 1.0 - 0.2 * ax), 7 - ax), 0.18) + 0.3 * bump(Math.max(ax - 2.4 - 0.18 * (y + 22), -z), 0.18) + 0.24 * bump(Math.max(Math.abs(y + 21.6 - 0.24 * ax), ax - 10, -z), 0.16);
  return smax(d, ax - 11.8, 0.5);
};
const yokeRim = (x, y, z) => { const s = chestForm(x, y, z), hole = Math.hypot(x * 0.95, z + 1.4) - 7.0 - 0.05 * (z + 2); return Math.hypot(hole + 0.05, (s - 0.45) * 0.8) - 0.5; };
const inner = (x, y, z) => chestForm(x, y, z) + 0.1;
const PAD = [15.9, -21.6, -1.8], pad = ellipsoid(PAD, [7.0, 7.4, 7.6]);
const pads = (x, y, z) => {
  const ax = Math.abs(x), s = pad(ax, y, z);
  let d = smax(s, -(s + 1.1), 0.2);
  // An arch of dark machinery is left open towards the neck.
  d = smax(d, -(ax - 12.9 + 0.12 * (y + 18)), 0.3);
  d += 0.3 * bump(Math.abs(z - 0.6 - 0.1 * ax), 0.18) + 0.26 * bump(Math.max(Math.abs(y + 18.4 - 0.2 * z), z - 0.6), 0.16);
  return smax(d, -(y + 27), 0.4);
};
const joint = lathe([12.4, -20.6, -1.8], [1, 0.06, 0], (a, o, w) => Math.min(slab(a, o, 0, 0, 1.6, 5.9, 0.5) + 0.35 * smooth(0.55, 0.75, Math.sin(w * 11)) * smooth(4.6, 5, o), slab(a, o, -1.7, 0, 1.6, 4.9, 0.5)));
const straps = turned(box([11.0, -14.9, -0.6], [1.7, 0.5, 2.6], 0.3), [11.0, -14.9, -0.6], [0, 0, -0.36]);
const bolts = join(...[[4.6, -19.0, 7.2, 0.1, 0.7, 1], [8.6, -16.2, 4.6, 0.2, 1, 0.5], [16.6, -14.4, 1.8, 0.1, 1, 0.3], [18.6, -14.6, -3.4, 0.3, 1, 0], [11.0, -14.5, 0.8, 0.3, 1, 0]].map(([x, y, z, a, b, c]) => disc([x, y, z], [a, b, c], 0.62, 0.45, 0.15)));

// ---- antenna, on its right shoulder only ----------------------------------------------------------
const FOOT = [-10.6, -14.6, -5.2], TOP = [-13.6, 2.2, -7.4], on = (k) => FOOT.map((v, i) => mix(v, TOP[i], k)), AXIS = TOP.map((v, i) => v - FOOT[i]);
const rod = join(limb(on(0.1), on(0.42), 0.52, 0.46), limb(on(0.42), on(0.9), 0.3, 0.26));
const stubs = join(disc(on(0.02), AXIS, 1.5, 1.0, 0.3), disc(on(0.14), AXIS, 0.95, 0.7, 0.2), disc(on(0.42), AXIS, 0.72, 0.5, 0.15), disc(on(0.46), AXIS, 0.55, 0.9, 0.12), turned(box([-10.2, -15.4, -5], [2.3, 1.3, 2.4], 0.4), [-10.2, -15.4, -5], [0, 0, 0.2]));
const tip = limb(on(0.91), on(1.0), 0.55, 0.42), lead = pipe([on(0.12), [-12.8, -13.6, -4], [-13.2, -15.8, -2.4], [-12.4, -18, -1]], () => 0.32);

const B = only('body'), H = only('head'), flat = (f) => (x, y, z) => f(Math.abs(x), y, z);
const bend = (x, y) => { const k = smooth(-15.5, -9.5, y), h = smooth(-9.5, -5.5, y); return { body: 1 - k, neck: k * (1 - h), head: k * h }; };
export default {
  bones: BASE_BONES,
  parts: [
    { name: 'shell', kind: 'paint', f: shell, lo: [-8.5, -11.8, -12], hi: [8.5, 13, 9.5], v: 0.14, error: 0.011, worn: 0.45, paint: white, bones: H },
    { name: 'screws', kind: 'metal', f: screws, lo: [-8.5, -11, -7], hi: [8.5, 12.5, 9.5], v: 0.1, error: 0.02, paint: soot, bones: H },
    { name: 'inlay', kind: 'lens', f: inlay, lo: [-8, -2.4, 0], hi: [8, 2.6, 9], v: 0.16, error: 0.012, worn: 0, paint: (x, y) => ({ c: [0.02, 0.06, 0.03], rough: 0.1, metal: 0, glow: 0.2, mask: mix(0.7, 0.735, clamp(Math.abs(y - SLIT) / 0.8)) }), bones: H },
    { name: 'slit', kind: 'lens', f: slit, lo: [-8, -1, 2.6], hi: [8, 1, 9.4], v: 0.1, error: 0.01, worn: 0, paint: (x, y) => ({ c: [0.1, 0.4, 0.1], rough: 0.2, metal: 0, glow: 0.2, mask: 0.1 + 0.7 * Math.abs(y - SLIT) }), bones: H },
    { name: 'core', kind: 'metal', f: core, lo: [-8, -11.5, -11.5], hi: [8, 12, 8.5], v: 0.24, error: 0.035, paint: soot, bones: H },
    { name: 'frame', kind: 'metal', f: flat(frame), lo: [-8, -10, -6], hi: [8, -1.5, 5.5], v: 0.14, error: 0.024, paint: bare, bones: H },
    { name: 'arch', kind: 'metal', f: flat(arch), lo: [-9, -2, -9], hi: [9, 7, 2], v: 0.16, error: 0.02, paint: dark, bones: H },
    { name: 'cup', kind: 'metal', f: flat(cup), lo: [-10.5, -4, -7], hi: [10.5, 5, 2.5], v: 0.14, error: 0.014, paint: dark, bones: H },
    { name: 'rims', kind: 'metal', f: flat(rims), lo: [-10.8, -4, -7], hi: [10.8, 5, 2.5], v: 0.12, error: 0.022, paint: bare, bones: H },
    { name: 'lamp', kind: 'lens', f: flat(lampOf), lo: [-10.5, -2, -4.5], hi: [10.5, 3, 0], v: 0.12, error: 0.008, worn: 0, paint: (x, y, z) => ({ c: [0.02, 0.08, 0.03], rough: 0.08, metal: 0, glow: 0.5, mask: Math.hypot(y - EAR[1] - 0.05, z - EAR[2] - 0.1) / 1.6 }), bones: H },
    { name: 'column', kind: 'leather', f: column, lo: [-4.5, -21, -8], hi: [4.5, -5, 3], v: 0.2, error: 0.04, paint: rubber, bones: bend },
    { name: 'pistons', kind: 'metal', f: flat(pistons), lo: [-9, -19, -7], hi: [9, -5, 5.5], v: 0.14, error: 0.024, paint: bare, bones: bend },
    { name: 'wires', kind: 'leather', f: flat(wires), lo: [-11, -20, -8], hi: [11, -3, 6.5], v: 0.16, error: 0.04, paint: rubber, bones: bend },
    { name: 'inner', kind: 'metal', f: inner, lo: [-18, -30, -14], hi: [18, -14, 9], v: 0.32, error: 0.04, paint: soot, bones: B },
    { name: 'yoke', kind: 'paint', f: yoke, lo: [-13, -28, -13], hi: [13, -14, 9.5], v: 0.21, error: 0.024, worn: 0.5, paint: white, bones: B },
    { name: 'yokeRim', kind: 'metal', f: yokeRim, lo: [-9, -24, -10], hi: [9, -14, 8.5], v: 0.17, error: 0.025, paint: dark, bones: B },
    { name: 'joint', kind: 'metal', f: flat(joint), lo: [-15, -27, -9], hi: [15, -13.5, 5.5], v: 0.19, error: 0.025, paint: dark, bones: B },
    { name: 'pads', kind: 'paint', f: pads, lo: [-24, -28, -10.5], hi: [24, -13, 7], v: 0.24, error: 0.028, worn: 0.5, paint: white, bones: B },
    { name: 'bolts', kind: 'metal', f: flat(join(straps, bolts)), lo: [-20, -21, -5], hi: [20, -13, 9], v: 0.14, error: 0.02, paint: bare, bones: B },
    { name: 'rod', kind: 'metal', f: rod, lo: [-15, -14.5, -9], hi: [-10, 2, -4], v: 0.12, error: 0.014, paint: bare, bones: B },
    { name: 'stubs', kind: 'metal', f: join(stubs, lead), lo: [-15, -19, -9], hi: [-7, -5, 0], v: 0.15, error: 0.02, paint: dark, bones: B },
    { name: 'tip', kind: 'metal', f: tip, lo: [-15, -0.5, -9], hi: [-12, 3.5, -6], v: 0.11, error: 0.014, paint: bare, bones: B },
  ],
};
