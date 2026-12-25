/** Technician: a lean man in a red bandana, goggles on his forehead, a brass headset, a worn harness over bare shoulders. */
import { box, bump, ellipsoid, fbm, join, lathe, limb, mix, noise, pipe, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { HUMAN_BONES, coat, only } from './common.mjs';
import { brows, crewman, fur, headOf } from './crew.mjs';

const RED = [0.38, 0.1, 0.09];
const brass = coat([0.52, 0.385, 0.2], { rough: 0.42, metal: 0.95, vary: 0.28 }), steel = coat([0.4, 0.39, 0.375], { rough: 0.42, metal: 0.9, vary: 0.25 }), dark = coat([0.15, 0.147, 0.145], { rough: 0.45, metal: 0.7, vary: 0.2 }), rubber = coat([0.06, 0.057, 0.055], { rough: 0.55 });
const canvas = coat([0.205, 0.17, 0.12], { rough: 0.85, vary: 0.25 }), hide = coat([0.17, 0.118, 0.075], { rough: 0.58, vary: 0.25 }), glass = coat([0.06, 0.055, 0.045], { rough: 0.1, vary: 0.1 });
const cloth = (x, y, z, n, edge) => { const s = coat(RED, { rough: 0.85, vary: 0.2 })(x, y, z, n, edge), k = 1 - 0.35 * smooth(0.05, 0.5, fbm(x * 0.3 + 7, y * 0.3, z * 0.3, 3)) + 0.25 * Math.max(0, edge); return { ...s, c: s.c.map((v) => v * k) }; };

const sideburn = (x, y, z) => smooth(4.6, 5.6, Math.abs(x)) * smooth(3.9, 2.4, z + 0.5 * noise(y * 2, 1, 1)) * smooth(-4.6, -2.8, y);
const man = crewman({ jaw: 1.05, brow: 1.14, nose: 1.0, age: 1.45, cheek: 1.2, lips: 0.95, bags: 1.0, beard: 0.95, skin: [0.5, 0.345, 0.268], seed: 21.3, fat: 0.35, hood: 1.0, broad: 0.4, stubble: sideburn });
/** Oil and soot: on the cheekbone, over the brow, on the neck and the arms. */
const oil = (x, y, z) => {
  const at = (cx, cy, r) => bump(Math.hypot(x - cx, y - cy), r) * smooth(1, 4, z), place = y < -11 ? 0.42 : at(-5.1, -2.9, 2.9) + 0.85 * at(-4.4, -8.4, 2.4) + 0.7 * at(3.9, -4.6, 2.2) + 0.7 * at(1.6, 3.4, 1.8);
  return smooth(0.28, 0.72, place * 0.85 + 0.95 * fbm(x * 0.7 + 2, y * 0.55, z * 0.7, 4));
};
const grimed = (x, y, z) => {
  const s = man.paint(x, y, z), k = oil(x, y, z), raw = y > -11 ? 0.55 * bump(Math.hypot(x + 5.0, (y + 2.4) * 1.3), 1.7) : 0, low = y < -4.3;
  // Two days without a razor.
  const stubble = low ? 0.46 * Math.min(1, s.mask / 0.6) * (0.75 + 0.35 * noise(x * 2.1, y * 2.1, z * 2.1)) : 0;
  return { ...s, mask: low ? Math.min(s.mask, 0.6) : s.mask, c: s.c.map((v, i) => mix(mix(mix(v, [0.2, 0.155, 0.135][i], stubble), [0.34, 0.14, 0.09][i], raw), [0.1, 0.075, 0.06][i], 0.72 * k)), rough: s.rough - 0.2 * k };
};
const face = { ...man, paint: grimed };
const whiskers = fur(face.f, (x, y, z) => 0.26 * Math.min(sideburn(x, y, z), smooth(-3.2, -1.8, z + 1)) + 0.7 * smooth(-3.6, -4.8, z) * smooth(-9.5, -6.5, y) - 0.05, { rough: 0.7 });

// ---- bandana -----------------------------------------------------------------------------------
const skull = ellipsoid([0, 3.4, -1.2], [7.95, 8.95, 9.8]);
const hem = (x, y, z) => { const k = smooth(-1, -9, z); return y - (4.1 - 1.7 * smooth(7.5, 0.5, z) - 5.6 * k - 0.35 * bump(x, 3)); };
/** Folds run from the brow to the knot at the back of the head. */
const folds = (x, y, z) => { const a = Math.atan2(y - 0.6 - 0.32 * z, Math.abs(x) + 3.5) * 9 + 0.8 * noise(x * 0.25, y * 0.25, z * 0.2), f = noise(a * 0.75, 2, z * 0.1 + x / (Math.abs(x) + 1)); return 0.3 * f + 0.14 * noise(a * 2.1, 6, z * 0.14) - 0.2 * bump(f, 0.14); };
const cap = (x, y, z) => { const s = skull(x, y, z); return s > 2 ? s : smin(s, face.f(x, y, z) - 0.32, 0.8); };
const over = (x, y, z) => cap(x, y, z) - 0.16 - folds(x, y, z) * smooth(12.5, 9, y);
const wrap = (x, y, z) => { const s = over(x, y, z), h = hem(x, y, z); return smin(smax(smax(s, -(s + 0.7), 0.2), -h, 0.2), Math.hypot(h - 0.2, (s - 0.05) * 0.9) - 0.42 - 0.08 * noise(x * 1.4, y, z * 1.4), 0.25); };
/** A loose end of cloth: from `o` along `d`, across `a`, wider the farther it hangs. */
const tail = (o, d, a, long, seed) => {
  const l = Math.hypot(...d), u = d.map((v) => v / l), q = a.map((v, i) => v - u[i] * (a[0] * u[0] + a[1] * u[1] + a[2] * u[2])), m = Math.hypot(...q), b = q.map((v) => v / m), n = [u[1] * b[2] - u[2] * b[1], u[2] * b[0] - u[0] * b[2], u[0] * b[1] - u[1] * b[0]];
  return (x, y, z) => {
    const p = [x - o[0], y - o[1], z - o[2]], s = p[0] * u[0] + p[1] * u[1] + p[2] * u[2], t = p[0] * b[0] + p[1] * b[1] + p[2] * b[2] + 0.35 * Math.sin(s * 0.6 + seed), w = p[0] * n[0] + p[1] * n[1] + p[2] * n[2], wide = 0.75 + 0.27 * s;
    const bend = 0.55 * Math.sin(s * 0.75 + seed) + 0.42 * Math.sin(t * 1.7 + s * 0.3 + seed) * smooth(0, 3, s);
    return smax(smax(Math.abs(w - bend) - 0.3, Math.abs(t) - wide, 0.15), Math.max(-s, s - long + 0.55 * t + 0.35 * Math.abs(Math.sin(t * 1.7))), 0.15) * 0.8;
  };
};
const KNOT = [-2.6, -3.0, -10.9], tails = join(tail(KNOT, [-0.86, -0.3, -0.24], [-0.2, 1, 0.1], 10.5, 0.4), tail([-2.8, -3.6, -10.8], [-0.5, -0.86, -0.12], [-1, 0.5, 0.1], 12.5, 2.1));
const knot = (x, y, z) => Math.min(ellipsoid([-1.6, -2.8, -10.8], [1.9, 1.4, 1.2])(x, y, z), ellipsoid([-3.1, -3.1, -10.9], [1.1, 1.5, 1.2])(x, y, z)) - 0.14 * Math.sin(x * 2.4 + y * 1.6);

// ---- goggles -------------------------------------------------------------------------------------
const LENS = [3.55, 7.75, 7.0], WAY = [0.3, 0.5, 0.82], onLens = (profile) => { const f = lathe(LENS, WAY, profile); return (x, y, z) => f(Math.abs(x), y, z); };
const rims = onLens((a, o, w) => Math.min(slab(a, o, 0.75, 2.6, 0.95, 0.42, 0.14), Math.hypot(a - 1.6, o - 2.62) - 0.5, slab(a, o, 0.0, 2.85, 0.22, 0.5, 0.1)) - 0.06 * bump(Math.sin(w * 12), 0.6) * bump(a - 0.8, 0.5));
const cups = onLens((a, o) => Math.min(slab(a, o, -0.75, 2.5, 0.95, 0.75, 0.35), slab(a, o, 0.3, 0, 0.5, 2.4, 0.1))), panes = onLens((a, o) => slab(a + 0.07 * o * o, o, 1.25, 0, 0.3, 2.35, 0.1));
const bridge = turned(box([0, 8.3, 8.5], [1.0, 0.55, 0.45], 0.2), [0, 8.3, 8.5], [-0.5, 0, 0]);
const level = (y, z) => y - 6.9 - 0.36 * (z - 4) * smooth(8, 0, z);
const strap = (x, y, z) => { const s = cap(x, y, z), l = level(y, z); return smax(smax(s - 0.72, -(s + 0.1), 0.12), Math.max(Math.abs(l) - 1.0, z - 6.6), 0.15) + 0.1 * bump(Math.abs(l) - 0.72, 0.12); };
const buckle = (x, y, z) => { const s = skull(x, y, z), l = level(y, z), ax = Math.abs(x); return ax < 4 ? 9 : smax(smax(s - 1.05, -s, 0.12), Math.max(slab(l, z, 0, 3.0, 1.35, 0.85, 0.2), -slab(l, z, 0, 3.0, 0.85, 0.4, 0.1)), 0.12); };

// ---- headset ---------------------------------------------------------------------------------------
const EAR = [8.3, -1.7, -0.9], OUT = [1, 0.05, 0.12], onEar = (profile) => { const f = lathe(EAR, OUT, profile); return (x, y, z) => f(Math.abs(x), y, z); };
const pad = onEar((a, o) => Math.hypot(a * 0.85, o - 2.75) - 1.0), cup = onEar((a, o, w) => Math.min(slab(a, o, 0.95, 0, 0.7, 3.75, 0.4), slab(a, o, 1.35, 3.35, 0.5, 0.32, 0.1) + 0.25 * smooth(0.3, 0.1, Math.abs(Math.sin(w * 2)))));
const plateB = onEar((a, o) => Math.min(slab(a + 0.02 * o * o, o, 1.65, 0, 0.45, 2.9, 0.25) + 0.1 * bump(o - 1.55, 0.16), Math.hypot(a - 1.75, o - 2.85) - 0.26)), boss = onEar((a, o) => slab(a, o, 1.95, 0, 0.42, 1.0, 0.25));
const arch = (x, y, r) => { const py = y - 0.5, a = 9.1 + r, b = 12.5 + r, k0 = Math.hypot(x / a, py / b), k1 = Math.hypot(x / (a * a), py / (b * b)); return (k0 * (k0 - 1)) / Math.max(k1, 1e-6); };
const band = (x, y, z) => { const zz = z + 1.5; return Math.min(smax(smax(Math.abs(arch(x, y, 0)) - 0.24, Math.abs(Math.abs(zz) - 0.62) - 0.34, 0.1), 1 - y, 0.2), box([9.3, 2.4, -1.4], [0.42, 1.3, 1.3], 0.2)(Math.abs(x), y, z)); };
const boom = pipe([[9.6, -3.4, 0.2], [9.7, -5.8, 3.6], [8.9, -7.7, 7.6], [6.4, -8.3, 10.6]], () => 0.24), mic = (x, y, z) => ellipsoid([5.4, -8.35, 11.1], [1.15, 0.8, 0.8])(x, y, z);

// ---- body --------------------------------------------------------------------------------------------
const chest = ellipsoid([0, -29.5, -2.5], [14.2, 11.6, 8.8]), trap = limb([3.0, -13.0, -4.8], [12.0, -19.4, -3.6], 3.0, 3.5), upper = limb([2.5, -23.2, 1.6], [10.5, -21.4, 0.2], 3.9, 3.2), delt = ellipsoid([14.9, -22.4, -2.4], [5.7, 6.6, 6.1]), arm = limb([17, -24, -2.4], [18.4, -33, -1], 4.7, 4.2), throat = limb([0, -8, -2.2], [0, -24, -4.2], 5.35, 6.3), clav = limb([1.5, -20.6, 4.7], [11.0, -18.9, 1.4], 0.55, 0.5);
const flesh = (x, y, z) => { const ax = Math.abs(x); let d = smin(smin(chest(ax, y, z), upper(ax, y, z), 2.4), trap(ax, y, z), 2.6); d = smin(d, throat(ax, y, z), 2.0); d = smin(d, Math.min(delt(ax, y, z), arm(ax, y, z)), 1.5); return smin(d, clav(ax, y, z), 1.2) + 0.05 * noise(x * 0.8, y * 0.8, z * 0.8); };
const creases = (x, y, z) => 0.2 * noise(x * 0.5, y * 0.35 + x * 0.2, z * 0.4) + 0.12 * noise(x * 1.1 + y * 0.4, y * 0.6, z);
const opening = (x, y, z) => Math.max(1.6 + 0.7 * (y + 25) - Math.abs(x), -z - 1), vest = (x, y, z) => { const ax = Math.abs(x), s = flesh(x, y, z); if (s > 3) return s; return smax(smax(s - 0.5 + creases(x, y, z), -s, 0.1), Math.max(ax - 11.3 - 0.06 * (y + 20) ** 2 * 0.3, opening(x, y, z)), 0.25); };
/** A collar that stands open. */
const cone = (x, y, z) => { const k = (y + 20) / 7; return Math.hypot(x * 0.94, z + 3.3) - (7.7 + 1.3 * k + 0.5 * k * k + 0.25 * noise(x * 0.4, y * 0.5, z * 0.4)); };
const gap = (x, y, z) => 3.2 + (y + 20) * 0.52 - Math.abs(x) + Math.max(0, 3 - z) * 0.9, collar = (x, y, z) => smax(smax(Math.abs(cone(x, y, z)) - 0.3, smax(gap(x, y, z), y + 13.4 + 0.22 * Math.max(0, z) - 0.05 * Math.abs(x), 0.8), 0.2), -(y + 23), 0.3);
const way = (x, y, z) => Math.abs(x) - 8.7 - 0.05 * (y + 17) * smooth(-4, 2, z), harness = (x, y, z) => { const s = flesh(x, y, z), w = way(x, y, z); return s > 4 ? s : smax(smax(s - 1.15, -s, 0.12), Math.abs(w) - 1.75, 0.25) + 0.16 * bump(Math.abs(w) - 1.25, 0.16); };
/** A second, rolled strap along the edge of the vest. */
const roll = (x, y, z) => { const s = flesh(x, y, z), w = Math.abs(x) - 11.7 - 0.02 * (y + 19) ** 2; return s > 4 ? s : Math.hypot((s - 0.55) * 0.9, w * 0.8) - 0.78 + 0.1 * noise(x, y * 0.8, z * 0.8); };
const angle = (y, z) => Math.atan2(z + 3, y + 25), loop = (at, wide) => (x, y, z) => { const s = flesh(x, y, z), w = way(x, y, z); return s > 4 ? s : smax(smax(s - 1.65, -(s - 0.2), 0.15), Math.max(Math.abs(w) - 2.15, Math.abs(angle(y, z) - at) * 9 - wide), 0.2); };
const loops = join(loop(0.62, 0.95), loop(0.98, 0.95), loop(1.34, 0.95)), clasp = (x, y, z) => { const s = flesh(x, y, z), w = way(x, y, z), t = (angle(y, z) - 0.8) * 9; return s > 4 ? s : smax(smax(s - 1.75, -(s - 0.3), 0.12), Math.max(slab(w, t, 0, 0, 2.3, 0.65, 0.2), -slab(w, t, 0, 0, 1.6, 0.25, 0.1)), 0.12); };
const rivets = (x, y, z) => { const s = flesh(x, y, z), w = way(x, y, z); if (s > 4) return s; let d = 9; for (const a of [0.62, 0.98, 1.34]) d = Math.min(d, Math.hypot(Math.abs(w) - 1.5, (angle(y, z) - a) * 9, (s - 1.6) * 1.4) - 0.42); return d; };

const B = only('body'), H = only('head');
export default {
  bones: HUMAN_BONES,
  parts: [
    ...headOf(face, 0.8),
    brows(face, () => [0.12, 0.08, 0.056], { high: 0.065, tall: 0.5, lift: -0.12 }),
    { name: 'whiskers', kind: 'hair', f: whiskers, lo: [-9, -10, -11], hi: [9, 5, 5.5], v: 0.16, error: 0.03, worn: 0, paint: coat([0.12, 0.088, 0.066], { rough: 0.8 }), bones: H },
    { name: 'wrap', kind: 'cloth', f: wrap, lo: [-9.5, -5, -12.5], hi: [9.5, 13.8, 10.5], v: 0.17, error: 0.018, worn: 0.4, paint: cloth, bones: H },
    { name: 'tails', kind: 'cloth', f: join(tails, knot), lo: [-18, -18, -17], hi: [1, 3, -8], v: 0.17, error: 0.02, worn: 0.4, paint: (...a) => { const s = cloth(...a); return { ...s, c: s.c.map((v) => v * 1.3) }; }, bones: H },
    { name: 'rims', kind: 'metal', f: rims, lo: [-8.5, 3.5, 4], hi: [8.5, 12.5, 12], v: 0.13, error: 0.014, paint: brass, bones: H },
    { name: 'cups', kind: 'leather', f: join(cups, bridge), lo: [-8.5, 3.5, 3], hi: [8.5, 12.5, 11.5], v: 0.15, error: 0.025, paint: rubber, bones: H },
    { name: 'panes', kind: 'gloss', f: panes, lo: [-8.5, 3.5, 4], hi: [8.5, 12.5, 12], v: 0.15, error: 0.012, worn: 0, paint: glass, bones: H },
    { name: 'strap', kind: 'leather', f: strap, lo: [-10, 1, -12.5], hi: [10, 9.5, 7.5], v: 0.16, error: 0.025, paint: hide, bones: H },
    { name: 'buckle', kind: 'metal', f: join(buckle, band), lo: [-11, 0, -5], hi: [11, 14, 5.5], v: 0.15, error: 0.02, paint: dark, bones: H },
    { name: 'pad', kind: 'leather', f: pad, lo: [-10.5, -7, -6], hi: [10.5, 3.5, 4.5], v: 0.18, error: 0.025, paint: rubber, bones: H },
    { name: 'cup', kind: 'gloss', f: (x, y, z) => Math.min(cup(x, y, z), x > 0 ? boom(x, y, z) : 9), lo: [-11.5, -10, -6], hi: [11.5, 3.5, 12], v: 0.14, error: 0.018, worn: 0.35, paint: rubber, bones: H },
    { name: 'mic', kind: 'leather', f: mic, lo: [3.5, -10, 9.5], hi: [7.5, -7, 12.5], v: 0.14, error: 0.015, paint: rubber, bones: H },
    { name: 'plate', kind: 'metal', f: plateB, lo: [-12, -6, -5], hi: [12, 2.5, 3.5], v: 0.13, error: 0.013, paint: brass, bones: H },
    { name: 'boss', kind: 'paint', f: boss, lo: [-12.5, -3.5, -3], hi: [12.5, 0, 1.5], v: 0.13, error: 0.015, paint: coat([0.2, 0.28, 0.24], { rough: 0.4, metal: 0.4 }), bones: H },
    { name: 'flesh', kind: 'skin', f: flesh, lo: [-24, -30, -12], hi: [24, -11, 8.5], v: 0.28, error: 0.03, worn: 0, paint: grimed, bones: (x, y) => { const k = smooth(-18, -12, y) * smooth(10, 5, Math.abs(x)); return { body: 1 - 0.8 * k, neck: 0.8 * k }; } },
    { name: 'vest', kind: 'cloth', f: vest, lo: [-13.5, -30, -13], hi: [13.5, -12, 9], v: 0.22, error: 0.03, paint: canvas, bones: B },
    { name: 'collar', kind: 'cloth', f: collar, lo: [-12, -24, -14], hi: [12, -11, 8], v: 0.2, error: 0.025, paint: canvas, bones: B },
    { name: 'harness', kind: 'leather', f: harness, lo: [-12.5, -30, -13], hi: [12.5, -11, 9.5], v: 0.19, error: 0.025, paint: hide, bones: B },
    { name: 'roll', kind: 'leather', f: roll, lo: [-18, -30, -12], hi: [18, -14, 9], v: 0.2, error: 0.03, paint: hide, bones: B },
    { name: 'loops', kind: 'leather', f: loops, lo: [-12.5, -25, -3], hi: [12.5, -11, 10], v: 0.19, error: 0.025, paint: coat([0.12, 0.09, 0.062], { rough: 0.55 }), bones: B },
    { name: 'clasp', kind: 'metal', f: join(clasp, rivets), lo: [-12.5, -25, -3], hi: [12.5, -11, 10], v: 0.15, error: 0.02, paint: steel, bones: B },
  ],
};
