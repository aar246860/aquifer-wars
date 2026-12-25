/** Siege operator: an old man with a grey beard, a visor pushed up on his helmet, a respirator under the chin, hoses and a tank. */
import { box, bump, disc, ellipsoid, fbm, hose, join, lathe, limb, mix, noise, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { HUMAN_BONES, coat, only } from './common.mjs';
import { bearded, brows, crewman, fur, hang, shadow, headOf } from './crew.mjs';

const steel = coat([0.42, 0.41, 0.39], { rough: 0.47, metal: 0.88, vary: 0.3, wear: 0.12 }), dark = coat([0.25, 0.24, 0.225], { rough: 0.5, metal: 0.85, vary: 0.28 }), brass = coat([0.45, 0.35, 0.23], { rough: 0.48, metal: 0.9, vary: 0.3 }), bronze = coat([0.36, 0.315, 0.255], { rough: 0.5, metal: 0.88, vary: 0.3 });
const rubber = coat([0.095, 0.085, 0.078], { rough: 0.55 }), black = coat([0.04, 0.038, 0.036], { rough: 0.7 }), cloth = coat([0.085, 0.078, 0.07], { rough: 0.9 }), glass = coat([0.055, 0.075, 0.085], { rough: 0.14, vary: 0.1 });

const LINE = { line: 0.5 };
const face = crewman({ jaw: 1.08, brow: 1.15, nose: 1.18, age: 2, cheek: 1.05, lips: 0.8, bags: 1.7, beard: 0.5, skin: [0.55, 0.385, 0.315], seed: 11.6, fat: 0.95, hood: 1.35, broad: 0.4, ears: true, stubble: shadow(LINE) });

// ---- beard and what hair the helmet leaves -------------------------------------------------------
const hue = (g) => [0.21 + 0.29 * g, 0.196 + 0.285 * g, 0.184 + 0.28 * g];
const chinned = (x, y, z) => smin(face.f(x, y, z), ellipsoid([0, -11.2, 6.3], [4.2, 2.9, 3.0])(x, y, z), 1.6);
const beard = fur(chinned, bearded({ ...LINE, full: 0.95, chin: 0.7, lip: 0.9 }), { rough: 1.3 });
const beardPaint = (x, y, z) => ({ c: hue(smooth(-0.7, 0.7, 1.1 * noise(x * 2.1, y * 0.35, z * 2.1) + 0.5 * bump(Math.abs(x), 3) * smooth(-8, -10, y) - 0.3 * smooth(4, 6.5, Math.abs(x)) - 0.15 * smooth(-7, -5, y))), rough: 0.85, metal: 0, mask: 0 });
const temples = fur(face.f, (x, y, z) => { const ax = Math.abs(x); return Math.min(smooth(0, 1.6, 3.0 + 1.8 * smooth(0.5, -3.5, y) + 0.4 * noise(y * 1.5, 3, 1) - z), smooth(0, 0.8, z + 0.6 - 0.2 * y), smooth(-6.5, -3, y)) * 0.42 * smooth(4, 5, ax) + smooth(-3.4, -4.6, z) * smooth(-10, -7, y) * 0.9 - 0.04; }, { rough: 0.9 });

// ---- helmet --------------------------------------------------------------------------------------
const dome = ellipsoid([0, 3.4, -1.1], [9.1, 9.3, 11.0]), dents = (x, y, z) => 0.13 * noise(x * 0.32, y * 0.32, z * 0.32) + 0.05 * fbm(x, y, z, 2);
const outer = (x, y, z) => dome(x, y, z) + dents(x, y, z);
/** Its edge: high over the brow, over the top of the ears, low at the nape. */
const edge = (x, y, z) => { const k = smooth(-0.5, -7, z); return (y - (3.45 - 1.35 * smooth(8, 1, z) - 5.8 * k)) * mix(1, 0.8, k); };
const theta = (x, z) => Math.atan2(Math.abs(x), z + 1.4);
const crown = (x, y, z) => Math.max(slab(x, z, 0, -3, 2.3, 9.5, 0.8), 6 - y), back = (x, y, z) => Math.max(z + 3.2, 3.2 - Math.abs(x));
const shell = (x, y, z) => {
  let o = outer(x, y, z);
  o = smax(o - 0.4, crown(x, y, z), 0.2) < o ? smax(o - 0.4, crown(x, y, z), 0.2) : o;
  o = Math.min(o, smax(o - 0.34, Math.max(back(x, y, z), y - 7.5), 0.2));
  return smax(smax(o, -(outer(x, y, z) + 0.8), 0.2), -edge(x, y, z), 0.25);
};
/** The visor lies on the brow of the helmet: a frame that runs from ear to ear with dark glass in it. */
const pane = (x, y, z) => slab(theta(x, z) * 9.6, y - 0.05 * (z - 8), 0, 7.0, 8.6 - 0.35 * (y - 7), 1.55, 0.5);
const frame = (x, y, z) => { const o = outer(x, y, z), p = pane(x, y, z); return o > 3 ? o : smax(smax(o - 1.0 - 0.18 * bump(p - 0.35, 0.35), -(o + 0.1), 0.15), Math.max(p - 1.15, -p), 0.22); };
const window = (x, y, z) => { const o = outer(x, y, z); return smax(smax(o - 0.72, -(o + 0.1), 0.1), pane(x, y, z) - 0.1, 0.1); };
const rim = (x, y, z) => { const o = outer(x, y, z), e = edge(x, y, z), k = smooth(-1, 5, z); return slab(e, o, 0.4, 0.3 + 0.35 * k, 0.6, 0.5 + 0.4 * k, 0.28) + 0.1 * bump(e - 0.45, 0.16); };
const hinge = join(disc([9.0, 5.2, -0.6], [1, 0.2, 0.05], 1.55, 0.75, 0.2), box([9.0, 3.4, -0.6], [0.55, 1.5, 0.8], 0.25)), knob = join(disc([9.7, 5.35, -0.6], [1, 0.2, 0.05], 0.85, 0.5, 0.15), ...[[3.1, 11.9, 1.5], [3.1, 12.2, -3], [7.75, 7.6, -4.6], [8.6, 2.6, -4.6]].map(([a, b, c]) => disc([a, b, c], [a / 82, (b - 3.4) / 86, (c + 1.1) / 121], 0.6, 0.42, 0.15)));
const inside = (x, y, z) => { const o = outer(x, y, z) + 0.85; return smax(smax(o, -(o + 0.9), 0.2), -edge(x, y, z) + 0.15, 0.3); };

// ---- respirator ------------------------------------------------------------------------------------
const M = [0, -16.1, 11.2], tilt = (f) => turned(f, M, [-0.32, 0, 0]), K = 1.22, big = (f) => (x, y, z) => K * f((x - M[0]) / K + M[0], (y - M[1]) / K + M[1], (z - M[2]) / K + M[2]);
const wedge = (x, y, z) => { const v = (y - M[1]) / 3.2; return slab(x, y, 0, M[1], 3.1 - 0.5 * v * v - 0.35 * v, 3.1, 1.1); };
const mask = tilt((x, y, z) => { const w = wedge(x, y, z), d = z - M[2]; return Math.min(smax(w, Math.abs(d + 0.6) - 1.5, 0.7), smax(w + 0.75, Math.abs(d - 0.4) - 1.25, 0.35), smax(Math.abs(w + 1.0) - 0.28, Math.abs(d - 1.2) - 0.9, 0.2)); });
const grille = tilt((x, y, z) => { const w = wedge(x, y, z), d = z - M[2]; return smax(smax(w + 1.2, Math.abs(d - 1.0) - 0.72, 0.1), -Math.max(Math.abs(((y - M[1] + 20) % 0.92) - 0.46) - 0.2, 0.9 - d), 0.05); });
const snout = tilt(join(box([0, M[1] + 2.7, M[2] + 1.1], [1.25, 0.5, 0.8], 0.2), box([0, M[1] - 2.7, M[2] + 1.0], [1.0, 0.45, 0.8], 0.2)));
const CAN = [5.3, -16.4, 9.4], WAY = [0.86, -0.08, 0.42], can = lathe(CAN, WAY, (a, o) => Math.min(slab(a, o, -0.4, 0, 1.7, 1.75, 0.25), slab(a, o, 1.2, 0, 1.15, 2.15, 0.3) + 0.12 * bump(Math.abs(a - 1.2) - 0.45, 0.2) * smooth(1.7, 2, o))), ends = lathe(CAN, WAY, (a, o, w) => Math.min(slab(a, o, 2.35, 0, 0.4, 1.7, 0.18) + 0.2 * bump(Math.sin(w * 3) * o, 0.45) * smooth(0.6, 0.9, o) * smooth(1.6, 1.3, o), Math.hypot(a - 0.1, o - 1.95) - 0.3));
const side = (f) => (x, y, z) => f(Math.abs(x), y, z);
/** Plates that hold it to the collar. */
const stays = side(join(turned(box([6.7, -13.9, 6.0], [0.5, 1.2, 3.1], 0.3), [6.7, -13.9, 6.0], [0.35, -0.62, 0]), turned(box([8.3, -12.6, 1.4], [0.5, 1.4, 2.2], 0.3), [8.3, -12.6, 1.4], [0.25, -0.12, 0])));

// ---- hoses, tank, shoulders ---------------------------------------------------------------------------
const front = hose([[-8.5, -9.5, -9.5], [-12.4, -8.0, -5.0], [-13.6, -9.8, 0.6], [-12.0, -14.0, 5.6], [-9.8, -19.4, 8.8], [-9.0, -26, 9.6]], 2.0, 1.15, 0.32), far = hose([[7.5, -9.5, -9], [11.4, -8.4, -4.5], [12.8, -10.4, 0.8], [11.4, -14.6, 5.4], [9.4, -20, 8.4], [8.8, -26, 9]], 1.9, 1.15, 0.32);
const up = hose([[-4.6, 0.6, -10.6], [-9.6, 2.0, -12.4], [-14.2, 0.6, -12.6], [-16.4, -4.2, -11.4], [-16.2, -10, -9.6]], 1.75, 1.05, 0.3);
const TANK = [-17.6, -9.4, -7.4], FACE = [-0.42, 0.22, 0.88], drum = lathe(TANK, FACE, (a, o) => Math.min(slab(a, o, -1.5, 0, 3.2, 4.5, 0.6), slab(a, o, 1.0, 0, 0.75, 4.95, 0.25), Math.hypot(a + 2.2, o - 4.5) - 0.42)), lid = lathe(TANK, FACE, (a, o) => slab(a + 0.075 * o * o, o, 2.6, 0, 0.9, 3.9, 0.4)), valve = lathe(TANK, FACE, (a, o, w) => Math.min(slab(a, o, 3.6, 0, 0.5, 0.95, 0.15), Math.hypot(a - 1.75, (o - 4.45) * 1, Math.sin(w * 4) * 1.1) - 0.42));
const padL = ellipsoid([-17.0, -22.8, -0.8], [10.4, 10.2, 10.8]), padR = ellipsoid([16.6, -23.2, -1.6], [9.4, 9.2, 10]), pads = (x, y, z) => Math.min(padL(x, y, z), padR(x, y, z)) + dents(x, y, z);
const panels = (x, y, z) => Math.min(Math.abs(Math.abs(x) - 20.5 - 0.1 * z), Math.abs(z + 3.5) + Math.max(0, 14 - Math.abs(x)) * 2);
const pad = (x, y, z) => { const s = pads(x, y, z); return s > 3 ? s : smax(smax(s + 0.24 * bump(panels(x, y, z), 0.3), -(s + 1.3), 0.2), -(y + 29), 0.4); };
/** A band over the pad with an edge of brass and a latch. */
const across = (x, y, z) => Math.abs(Math.abs(x) - 14.6 - 0.12 * (z - 2) - 0.1 * (y + 14)) - 2.1;
const belt = (x, y, z) => { const s = pads(x, y, z); return s > 3 ? s : smax(smax(s - 0.55, -(s + 0.2), 0.1), across(x, y, z), 0.2); };
const beltEdge = (x, y, z) => { const s = pads(x, y, z); return s > 3 ? s : Math.max(Math.hypot(s - 0.5, across(x, y, z) + 0.1) - 0.4, -(s + 0.2)); };
const latch = join(turned(box([-14.4, -14.4, 6.6], [1.5, 1.0, 0.55], 0.2), [-14.4, -14.4, 6.6], [-0.75, 0, 0.08]), turned(box([-20.6, -14.6, 1.5], [1.6, 0.6, 2.3], 0.25), [-20.6, -14.6, 1.5], [0.2, 0, 0.45]));
const PINS = [[17.6, 5.4], [18.2, 1.2], [17.8, -2.4], [11.9, 7.4], [13.8, 9.2]], pins = (x, y, z) => { const s = pads(x, y, z); if (s > 2 || y < -24) return 2; let d = 9; for (const [a, b] of PINS) d = Math.min(d, Math.hypot(Math.abs(x) - a, z - b, (s - 0.1) * 1.4) - 0.52); return d; };
const cuffs = join(lathe([-9.6, -20.2, 8.95], [0.2, -1, 0.14], (a, o) => slab(a, o, 0, 0, 1.5, 2.65, 0.3) + 0.14 * bump(a, 0.25)), lathe([9.3, -20.6, 8.6], [-0.2, -1, 0.14], (a, o) => slab(a, o, 0, 0, 1.5, 2.5, 0.3)), lathe([-5.6, 0.9, -11], [-0.95, 0.25, -0.35], (a, o) => slab(a, o, 0, 0, 0.9, 2.3, 0.25)));
const plateF = (x, y, z) => { const s = ellipsoid([0, -29, -2], [14.5, 11.5, 11.2])(x, y, z) + dents(x, y, z); return smax(smax(s, -(s + 1), 0.2), Math.max(Math.abs(x) - 9, y + 18.6 + 0.02 * x * x), 0.5) + 0.2 * bump(Math.abs(x) - 3.4, 0.25); };
const collar = lathe([0, -14.6, -3.2], [0, 1, 0.2], (a, o) => slab(a, o, 0, 7.4, 3.2, 1.0, 0.8) - 0.22 * Math.abs(Math.sin(a * 1.7)));
const torso = (x, y, z) => smax(smin(ellipsoid([0, -30, -3], [15, 12.5, 8.5])(x, y, z), Math.min(limb([-14, -23, -3.5], [14, -23, -3.5], 4.6)(x, y, z), limb([2, -16.5, -5.5], [13, -20, -5], 4.0)(Math.abs(x), y, z)), 3), -(y + 29), 0.5);

const B = only('body'), H = only('head'), loose = (x) => { const k = smooth(-5.5, -14, x); return { head: 1 - k, body: k }; };
export default {
  bones: HUMAN_BONES,
  parts: [
    ...headOf(face, 0.74),
    brows(face, (x, y) => hue(0.1 + 0.4 * noise(x * 2, y, 3)), { high: 0.11, tall: 0.74, error: 0.0045, lift: -0.15 }),
    { name: 'beard', kind: 'hair', f: beard, lo: [-9, -17, -2], hi: [9, -1.5, 13.5], v: 0.13, error: 0.0195, worn: 0, paint: beardPaint, bones: hang(face) },
    { name: 'temples', kind: 'hair', f: temples, lo: [-9, -10, -11], hi: [9, 5, 5], v: 0.16, error: 0.032, worn: 0, paint: (x, y, z) => ({ ...beardPaint(x, y, z), c: hue(0.35 + 0.4 * noise(x, y * 0.3, z * 1.7)) }), bones: H },
    { name: 'shell', kind: 'metal', f: shell, lo: [-11, -6, -14], hi: [11, 14, 12], v: 0.19, error: 0.02, paint: steel, bones: H },
    { name: 'frame', kind: 'metal', f: frame, lo: [-12, 3, -3], hi: [12, 11.5, 13], v: 0.16, error: 0.018, paint: brass, bones: H },
    { name: 'window', kind: 'gloss', f: window, lo: [-11, 4, -2], hi: [11, 10, 13], v: 0.18, error: 0.018, worn: 0.3, paint: glass, bones: H },
    { name: 'rim', kind: 'metal', f: rim, lo: [-12, -5, -14], hi: [12, 6, 13], v: 0.17, error: 0.02, paint: bronze, bones: H },
    { name: 'inside', kind: 'cloth', f: inside, lo: [-10, -5, -12], hi: [10, 8, 11], v: 0.24, error: 0.05, paint: black, bones: H },
    { name: 'hinge', kind: 'metal', f: side(hinge), lo: [-11, 1, -3], hi: [11, 7.5, 2], v: 0.15, error: 0.02, paint: dark, bones: H },
    { name: 'knob', kind: 'metal', f: side(knob), lo: [-11, 1, -6.5], hi: [11, 14, 3.5], v: 0.13, error: 0.02, paint: brass, bones: H },
    { name: 'mask', kind: 'metal', f: join(big(mask), big(side(can))), lo: [-11.5, -22, 5], hi: [11.5, -10.5, 17], v: 0.15, error: 0.016, paint: dark, bones: B },
    { name: 'grille', kind: 'leather', f: big(grille), lo: [-4, -21, 8], hi: [4, -11.5, 16], v: 0.12, error: 0.02, paint: black, bones: B },
    { name: 'brass', kind: 'metal', f: join(big(snout), big(side(ends)), stays, latch, pins), lo: [-23, -22, -4], hi: [19.5, -10, 17], v: 0.15, error: 0.02, paint: brass, bones: B },
    { name: 'hoses', kind: 'leather', f: join(front, far), lo: [-17, -27, -13], hi: [16, -5, 13], v: 0.2, error: 0.04, paint: rubber, bones: B },
    { name: 'up', kind: 'leather', f: up, lo: [-19, -11, -15.5], hi: [-3, 5, -7], v: 0.19, error: 0.028, paint: rubber, bones: loose },
    { name: 'cuffs', kind: 'metal', f: cuffs, lo: [-13, -23, -14], hi: [13, 4, 13], v: 0.18, error: 0.025, paint: dark, bones: (x, y) => (y > -6 ? { head: 1 } : { body: 1 }) },
    { name: 'drum', kind: 'metal', f: join(drum, valve), lo: [-25, -17, -15], hi: [-10, -2, 0], v: 0.2, error: 0.025, paint: dark, bones: B },
    { name: 'lid', kind: 'metal', f: lid, lo: [-25, -15, -10], hi: [-12, -3, 0], v: 0.2, error: 0.02, paint: steel, bones: B },
    { name: 'pad', kind: 'metal', f: pad, lo: [-29, -30, -13], hi: [28, -10.5, 11.5], v: 0.28, error: 0.04, paint: steel, bones: B },
    { name: 'belt', kind: 'metal', f: belt, lo: [-21, -28, -13], hi: [21, -10.5, 12], v: 0.22, error: 0.03, paint: dark, bones: B },
    { name: 'beltEdge', kind: 'metal', f: beltEdge, lo: [-21, -28, -13], hi: [21, -10.5, 12], v: 0.18, error: 0.028, paint: brass, bones: B },
    { name: 'plate', kind: 'metal', f: plateF, lo: [-12, -29, 0], hi: [12, -17.5, 11], v: 0.24, error: 0.03, paint: dark, bones: B },
    { name: 'collar', kind: 'cloth', whole: true, f: collar, lo: [-10, -20, -13], hi: [10, -10, 7], v: 0.3, error: 0.09, paint: cloth, bones: (x, y) => { const k = smooth(-18, -12, y); return { body: 1 - 0.6 * k, neck: 0.6 * k }; } },
    { name: 'torso', kind: 'cloth', f: torso, lo: [-20, -30, -13], hi: [20, -11, 9], v: 0.4, error: 0.08, paint: cloth, bones: B },
  ],
};
