/**
 * The nest lord of the stochastics for the stage: a deep violet carapace that opens over a brood of light, nine eyes of which no two look
 * alike, one arm grown into a scythe, and a fan of crystals on its back with their splinters circling behind.
 * Units of 2.5 cm, as for the other heroes.
 */
import { clamp, ellipsoid, horn, join, limb, mix, noise, pipe, smax, smin, smooth } from '../sdf.mjs';
import { only } from './common.mjs';
import { IVORY, boneOf, crag, fleshOf, gem, leaf, limbOf, lump, shellOf, sleeve, touch } from './brood.mjs';
import { both, on } from './rig.mjs';

const hide = shellOf([0.095, 0.045, 0.15], [0.23, 0.085, 0.39], [0.3, 0.17, 0.3], { rough: 0.36 }), under = fleshOf([0.17, 0.085, 0.17], 0.12, 0.3), wet = fleshOf([0.36, 0.14, 0.36], 0.14, 0.22);
/** Plates are violet, with pale horn along the rims, where they are thin. */
const rimmed = (x, y, z, n, e) => { const s = hide(x, y, z, n, e), m = 0.7 * smooth(0.25, 0.8, e); return { ...s, c: [mix(s.c[0], 0.55, m), mix(s.c[1], 0.4, m), mix(s.c[2], 0.5, m)] }; };
const plate = (w, t, root = 0.55) => (k) => [w * mix(root, 1, smooth(0, 0.3, k)) * Math.pow(1 - k, 0.75) + 0.2, t * (1 - 0.6 * k) + 0.14];
const nearest = (fs) => (x, y, z) => { let d = 99; for (const f of fs) d = Math.min(d, f(x, y, z)); return d; };
/** Plates of both sides, rough as old shell. */
const plates = (fs, k = 1) => (px, y, z) => { const d = nearest(fs)(Math.abs(px), y, z); return d < 2 ? d + 0.4 * k * lump(px, y, z) + crag(px, y, z, 0.34 * k) : d; };

// ---- head: long, low, with a crown of plates -------------------------------------------------------------
const form = (px, y, z) => {
  const x = Math.abs(px);
  let d = smin(ellipsoid([0, 2.0, -1.6], [5.0, 4.3, 6.2])(x, y, z), limb([0, 1.2, 2.0], [0, -0.9, 7.6], 3.7, 2.3)(x, y, z), 2);
  d = smin(d, limb([3.6, 0.2, 2.0], [1.9, -2.0, 6.8], 1.4, 1.0)(x, y, z), 1);
  return smin(d, limb([2.3, 3.6, 3.6], [4.4, 3.8, -1.6], 1.1, 1.3)(x, y, z), 1);
};
/** Side, height, depth to look from, size: none like another. */
const EYES = [[1, 0.42, 0.72, 1.45], [-1, 0.42, 0.72, 1.3], [0.55, 0.86, 0.82, 0.86], [-0.62, 0.84, 0.8, 1.0], [0.02, 0.58, 1, 0.98], [1.25, 0.1, 0.34, 0.84], [-1.22, 0.18, 0.4, 0.74], [0.5, 0.14, 1.15, 0.62], [-0.48, 0.1, 1.2, 0.7]];
const eyes = EYES.map(([a, b, c, r], i) => { const at = touch(form, [0, 0.9, 2.6], [a, b, c]); return gem(`eye${i}`, at, r, [at.n[0] * 0.8, at.n[1] - 0.12, at.n[2] + 0.5], only('head'), { sink: 0.36, tall: 0.88, lip: 0.2 + 0.22 * r }); });
const skull = (px, y, z) => {
  let d = form(px, y, z);
  if (d > 2.5) return d - 0.6;
  let calm = 9; for (const e of eyes) calm = Math.min(calm, e.hole(px, y, z));
  d = smax(d, -ellipsoid([0, -3.4, 4.0], [2.7, 2.5, 5.4])(px, y, z), 0.6);
  d += (0.5 * lump(px, y, z) + crag(px, y, z, 0.36)) * (0.2 + 0.8 * smooth(0.2, 1.2, calm));
  for (const e of eyes) d = smax(smin(d, e.socket(px, y, z), 0.4), -e.hole(px, y, z), 0.1);
  return d;
};
const CROWN = [
  leaf([[0, 4.6, 3.6], [0, 8.4, -0.4], [0, 13.0, -3.4], [0, 19.0, -4.6]], [0, 0.35, 1], plate(2.7, 0.75), { camber: 0.4, torn: 0.08, salt: 2 }),
  leaf([[1.9, 4.4, 2.8], [4.4, 8.0, -1.0], [7.0, 11.6, -4.2], [9.4, 16.2, -5.6]], [0.3, 0.4, 1], plate(2.7, 0.75), { camber: 0.4, torn: 0.09, salt: 5 }),
  leaf([[3.2, 2.8, 2.2], [6.6, 5.0, -1.8], [10.0, 6.8, -4.8], [14.0, 8.8, -6.2]], [0.3, 0.6, 1], plate(2.5, 0.75), { camber: 0.4, torn: 0.09, salt: 8 }),
  leaf([[3.8, 0.6, 2.4], [6.4, 0.7, -1.2], [9.0, 0.2, -4.0], [12.0, -1.0, -5.6]], [0.6, 0.6, 0.8], plate(2.0, 0.7), { camber: 0.35, torn: 0.09, salt: 11 }),
];
const nubs = both(join(horn([[1.2, 4.6, 4.2], [1.7, 6.6, 4.6], [1.9, 8.2, 4.0]], 0.62, 0.05), horn([[3.4, 3.8, 2.6], [4.8, 5.6, 2.8], [5.4, 7.2, 2.0]], 0.66, 0.05), horn([[4.4, 0.8, 2.2], [6.0, 0.9, 3.0], [7.0, 0.2, 4.2]], 0.56, 0.05), horn([[1.0, -0.9, 9.2], [1.3, -1.9, 10.2], [1.0, -3.4, 10.4]], 0.5, 0.05)));
const jaw = both((x, y, z) => smin(limb([3.4, -2.2, 0.4], [1.5, -5.2, 5.8], 1.3, 0.8)(x, y, z), limb([1.5, -5.2, 5.8], [0, -5.0, 6.8], 0.8, 0.7)(x, y, z), 0.7) + 0.4 * lump(x, y, z));
const throat = ellipsoid([0, -3.5, 1.6], [1.8, 1.3, 4.0]);
const teeth = both((x, y, z) => { let d = 99; for (let i = 0; i < 5; i++) { const a = 0.35 + 0.5 * i, px = 0.4 + 0.46 * i + 0.1 * Math.sin(i * 5), pz = 7.6 - 0.95 * i; d = Math.min(d, limb([px, -1.9 - 0.1 * i, pz], [px * 0.94, -3.5 - 0.5 * Math.sin(i * 2.7 + a), pz + 0.2], 0.44, 0.05)(x, y, z), limb([px, -4.9 + 0.35 * i, pz - 1.2], [px * 0.94, -3.5 + 0.2 * i, pz - 1.0], 0.38, 0.05)(x, y, z)); } return d; });
const hook = both(limbOf([[3.5, -1.8, 3.0], [6.4, -3.4, 5.4], [6.2, -6.6, 8.2], [3.0, -9.2, 9.8]], [1, 0.2, 0.4], (s, k, a) => (1.25 * Math.pow(1 - k, 0.62) + 0.05) * (1 + 0.1 * Math.sin(a * 4 + s * 0.6)), 7));
const neck = (x, y, z) => limb([0, -0.4, -2.6], [0, -9.5, -2.6], 3.6, 5.2)(x, y, z) + 0.34 * Math.sin(y * 2.0 + 0.8 * noise(x * 0.4, y * 0.2, z * 0.4));

// ---- trunk: flesh, a brood of light behind ribs of shell -----------------------------------------------------
const trunkForm = (x, y, z) => smin(smin(ellipsoid([0, -14, -1.4], [9.8, 8.6, 7])(x, y, z), ellipsoid([0, -25, -0.6], [6.6, 8.4, 5.2])(x, y, z), 3), ellipsoid([0, -35, -0.4], [8.4, 6.4, 6])(x, y, z), 3);
const BROOD = [[0, -14.4, 5.6, 2.9], [3.7, -18.4, 4.7, 1.9], [-3.6, -18.0, 4.8, 2.1], [0.3, -20.6, 4.7, 2.1], [2.7, -24.4, 4.4, 1.9], [-2.9, -23.8, 4.2, 1.6], [-0.7, -27.4, 4.4, 1.9], [2.6, -29.4, 4.2, 1.25]];
const brood = nearest(BROOD.map(([x, y, z, r]) => ellipsoid([x, y, z], [r, r * 1.12, r * 0.9])));
const trunk = (x, y, z) => { let d = trunkForm(x, y, z); if (d > 2.5) return d - 0.6; d += 0.3 * Math.sin(y * 1.9 + 1.4 * noise(x * 0.3, y * 0.2, z * 0.3)) + 0.4 * lump(x, y, z); const b = brood(x, y, z); return smax(smin(d, smax(Math.abs(b - 0.15) - 0.4, z - 5.2 + 0.05 * Math.abs(x), 0.3), 0.8), -(b - 0.12), 0.25); };
/** Cords of sinew drawn over the brood. */
const cords = join(...[[[-4.6, -13.4, 6.0], [0.4, -17.2, 7.7], [4.8, -21.0, 6.0]], [[4.9, -13.8, 6.0], [0.8, -18.0, 7.4], [-4.2, -21.6, 5.8]], [[-4.0, -21.0, 5.6], [0.2, -24.2, 7.0], [3.9, -27.8, 5.4]], [[4.2, -20.6, 5.8], [1.2, -26.0, 6.6], [-2.6, -30.4, 5.2]]].map((p, i) => pipe(p, (s, k) => 0.3 + 0.35 * Math.abs(2 * k - 1) ** 2 + 0.03 * Math.sin(s * 3 + i), 7)));
const RIBS = [0, 1, 2, 3].map((i) => leaf([[3.3 - 0.1 * i, -8.6 - 3.7 * i, 6.8 - 0.4 * i], [6.6 - 0.5 * i, -8.2 - 3.8 * i, 6.0 - 0.4 * i], [10.0 - 0.9 * i, -9.4 - 4.0 * i, 1.8], [9.2 - 1.0 * i, -11.6 - 4.2 * i, -4.6]], [0.35, 0.25, 1], (k) => [2.35 * Math.pow(Math.sin(Math.PI * (0.13 + 0.8 * k)), 0.6), 0.72 - 0.3 * k], { camber: 0.3, torn: 0.1, salt: 20 + 3 * i }));
const HIPS = [
  leaf([[2.6, -30.4, 5.6], [5.4, -33.6, 6.4], [7.0, -38.6, 6.6], [6.6, -45.6, 6.0]], [0.4, 0.2, 1], plate(3.3, 0.85), { camber: 0.35, torn: 0.1, salt: 40 }),
  leaf([[6.4, -30.2, 2.2], [9.8, -33.6, 2.4], [12.0, -38.6, 2.4], [12.2, -45.0, 2.0]], [1, 0.3, 0.6], plate(3.4, 0.85), { camber: 0.35, torn: 0.1, salt: 43 }),
];
const LEGS = [[[2.8, -34, 2.6], [4.2, -41, 4.6], [3.4, -49, 5.4]], [[6.0, -34, 0.6], [9.2, -41, 1.8], [10.6, -49, 2.6]], [[4, -34, -3], [6.4, -42, -4.4], [8, -49, -5]]].map((p, i) => limbOf(p, [0, 0.2, 1], (s, k, a) => (3.0 - 0.5 * i * 0.5) * (1 - 0.25 * k) + 0.2 * Math.sin(s * 1.9 + noise(a, s * 0.3, i)), 7));

// ---- shoulders ----------------------------------------------------------------------------------------------------
const HULL = [
  leaf([[4.0, -4.6, -1.0], [11.0, -0.4, -0.6], [18.4, -3.0, 0.4], [23.2, -11.4, 1.4]], [0.1, 1, 0.5], (k) => [7.2 * Math.pow(Math.sin(Math.PI * (0.16 + 0.8 * k)), 0.65), 1.25 - 0.6 * k], { camber: 0.5, torn: 0.07, salt: 50 }),
  leaf([[6.4, -6.8, 2.6], [12.4, -4.8, 5.0], [18.6, -8.4, 5.6], [21.6, -16.0, 4.6]], [0.1, 0.8, 0.9], (k) => [4.6 * Math.pow(Math.sin(Math.PI * (0.15 + 0.8 * k)), 0.65), 1.05 - 0.5 * k], { camber: 0.4, torn: 0.09, salt: 54 }),
  leaf([[8.0, -9.4, 3.6], [13.4, -8.8, 6.4], [18.0, -12.8, 6.6], [19.6, -19.6, 5.0]], [0.1, 0.6, 1], plate(2.9, 0.9, 0.7), { camber: 0.35, torn: 0.09, salt: 58 }),
];
/** Six-sided columns that end in a slanted point: [root, tip, radius]. */
const crystal = ([a, b, r]) => { const l = Math.hypot(...b.map((v, i) => v - a[i])); const f = on(a, b, (u, w, o) => { f.way = w / l; const q = Math.max(Math.abs(u), Math.abs(0.5 * u + 0.866 * o), Math.abs(0.5 * u - 0.866 * o)), top = l - w; return Math.max(q - r * (0.72 + 0.28 * clamp(w / l * 1.6)), (q - (top - 0.35 * u) * 0.5) * 0.9, -w); }, [0.3, 0.1, 1]); return f; };
const grown = (list) => { const fs = list.map(crystal), f = nearest(fs); return { f, paint: (x, y, z) => { let best = 99, k = 0; for (const c of fs) { const d = c(x, y, z); if (d < best) { best = d; k = c.way; } } return { c: [0.06, 0.03, 0.14], rough: 0.08, metal: 0, glow: 0.4, mask: clamp(1.02 - 0.56 * smooth(0.0, 1.05, k) + 0.12 * noise(x * 0.8, y * 0.8, z * 0.8), 0.36, 1) }; } }; };
const PADS = [[[14.6, -2.6, -1.6], [17.6, 6.6, -4.0], 1.15], [[17.2, -3.6, 0.6], [22.0, 4.4, 0.2], 0.95], [[11.6, -1.6, -2.6], [12.6, 5.2, -5.2], 0.85], [[19.4, -6.0, 0.4], [25.6, -0.4, 1.0], 0.75], [[15.2, -3.2, 2.0], [16.8, 1.8, 3.6], 0.6]];
const pads = grown(PADS.flatMap(([a, b, r], i) => [[a, b, r], [[-a[0], a[1], a[2]], [-b[0] * (1 - 0.03 * i), b[1] + 1.4 * Math.sin(i * 2.1), b[2]], r * (1.12 - 0.08 * i)]]));
const FAN = [[-62, 18, 1.5], [-42, 23, 1.9], [-20, 21, 1.5], [3, 25, 2.1], [24, 20, 1.6], [43, 24, 1.9], [61, 17, 1.4]];
const fan = grown(FAN.map(([deg, l, r], i) => { const a = (deg * Math.PI) / 180; return [[7 * Math.sin(a), -7 + 5 * Math.cos(a), -9.5], [l * Math.sin(a) * 1.05, -7 + l * Math.cos(a) + 4, -13.2 - (i % 2) * 1.6], r]; }));
const RING = [0, 5.4, -13.6];
const splinters = grown(Array.from({ length: 9 }, (_, i) => { const a = (i * 2 * Math.PI) / 9 + 0.2 * Math.sin(i * 3), r = 18.6 + 0.9 * Math.sin(i * 5), l = 1.7 + 0.9 * ((i * 4) % 9) / 9; return [[RING[0] + (r - l) * Math.cos(a), RING[1] + (r - l) * Math.sin(a), RING[2]], [RING[0] + (r + l) * Math.cos(a), RING[1] + (r + l) * Math.sin(a), RING[2]], 0.62]; }));
const back = (x, y, z) => ellipsoid([0, -9, -7.4], [9.6, 7.6, 4.2])(x, y, z) + 0.5 * lump(x, y, z);

// ---- arms: a scythe on the left, talons on the right, a small pair before the breast -----------------------------------------
const SHOULDER = [14.6, -8.6, 0], ELBOW = [20.8, -19.6, -2.6], WRIST = [21.0, -27.6, 5.6], R = (p) => [-p[0], p[1], p[2]];
const swollen = (r, folds) => (s, k, a) => r * (0.82 + 0.3 * Math.sin(Math.PI * clamp(k * 1.15)) - 0.12 * k) * (1 + 0.06 * Math.sin(a * 4 + s * 0.4) + 0.16 * sleeve(k, 0.04, 0.5) + 0.16 * sleeve(k, 0.5, 0.97)) + folds * Math.sin(s * 1.8);
const upperArm = both(limbOf([SHOULDER, [18.6, -13.8, -1.8], ELBOW], [1, 0.3, 0.2], swollen(3.1, 0.08), 7)), forearm = both(limbOf([ELBOW, [21.8, -23.8, 1.2], WRIST], [0, 0.4, 1], swollen(3.2, 0.08), 7));
const elbowSpur = both(join(horn([[21.0, -19.4, -4.2], [22.8, -18.2, -7.4], [23.0, -14.6, -9.8]], 1.15, 0.05), horn([[22.8, -22.6, 0.4], [24.6, -22.4, 0.2], [26.0, -20.8, -1.0]], 0.7, 0.05)));
const knob = both((x, y, z) => ellipsoid(ELBOW, [3.1, 3.0, 3.1])(x, y, z) + 0.5 * lump(x, y, z));
const SCYTHE = [[20.8, -26.4, 6.2], [22.8, -32.4, 11.4], [21.2, -40.0, 14.6], [14.6, -46.6, 14.8]];
const scythe = leaf(SCYTHE, [1, 0.2, -0.2], (k) => [2.5 * Math.pow(1 - k, 0.55) + 0.05, 0.95 * Math.pow(1 - k, 0.8) + 0.06], { camber: 0.1, torn: 0.03, salt: 70, steps: 8 });
const wristBulb = both((x, y, z) => ellipsoid(WRIST, [2.7, 2.7, 2.9])(x, y, z) + 0.45 * lump(x, y, z));
const PALM = [-21, -29.6, 8.4], TALONS = [[-1.5, 0.2, 0.2], [-0.5, -0.4, 1.1], [0.8, -0.3, 1.0], [1.7, 0.5, -0.2]];
const talons = TALONS.map(([a, b, c], i) => horn([[PALM[0] + 1.3 * a, PALM[1] + b, PALM[2] + 1.2 * c], [PALM[0] + 2.5 * a, PALM[1] - 3.2, PALM[2] + 2.6 + 1.6 * c], [PALM[0] + 2.4 * a, PALM[1] - 7.4 - (i % 2), PALM[2] + 3.0 + 1.4 * c], [PALM[0] + 1.3 * a, PALM[1] - 10.6 - (i % 2), PALM[2] + 0.8 + 1.0 * c]], 0.98, 0.05));
const palm = (x, y, z) => ellipsoid(PALM, [2.5, 2.1, 2.3])(x, y, z) + 0.4 * lump(x, y, z);
const small = both(join(limbOf([[7.0, -15.4, 5.0], [10.6, -20.4, 7.6], [10.4, -23.6, 10.0]], [1, 0, 0], (s, k) => 1.15 - 0.3 * k + 0.05 * Math.sin(s * 3), 6), limbOf([[10.4, -23.6, 10.0], [7.6, -22.8, 13.4], [4.6, -20.4, 14.4]], [0, 1, 0], (s, k) => 0.95 - 0.35 * k + 0.05 * Math.sin(s * 3), 6)));
const pincers = both(join(horn([[4.8, -20.2, 14.4], [3.0, -18.2, 15.2], [2.4, -16.0, 14.6]], 0.52, 0.04), horn([[4.6, -20.8, 14.4], [2.6, -20.6, 15.8], [1.4, -19.0, 16.2]], 0.48, 0.04)));

// ---- feelers from the back ----------------------------------------------------------------------------------------------------------
const FEELERS = [[[6.0, -8.0, -9.4], [14.4, -7.4, -14.6], [22.6, -1.0, -14.0], [25.4, 7.4, -11.4], [21.6, 13.0, -9.4]], [[6.4, -14.0, -8.4], [15.0, -17.4, -12.6], [23.4, -15.4, -11.4], [27.0, -8.2, -8.6], [28.4, -2.4, -6.8]]].flatMap((p) => [p, p.map(([x, y, z], i) => [-x * (1 - 0.02 * i), y + 0.9 * i * Math.sin(i + p[4][1]), z])]);
const feelers = FEELERS.map((p, i) => pipe(p, (s, k) => 1.5 * Math.pow(1 - k, 0.7) + 0.16 + 0.09 * Math.sin(s * 2.4 + i) * (1 - k), 9));
const span = (p, m) => ({ lo: [0, 1, 2].map((q) => Math.min(...p.map((v) => v[q])) - m), hi: [0, 1, 2].map((q) => Math.max(...p.map((v) => v[q])) + m) });

const bones = [
  ['hips', null, [0, -31, 0]], ['chest', 'hips', [0, -22, 0]], ['neck', 'chest', [0, -8, -2.6]], ['head', 'neck', [0, -1.4, -2]], ['maw', 'head', [0, -1.8, 0.4]],
  ['armL', 'chest', SHOULDER], ['foreL', 'armL', ELBOW], ['scythe', 'foreL', WRIST], ['armR', 'chest', R(SHOULDER)], ['foreR', 'armR', R(ELBOW)], ['handR', 'foreR', R(WRIST)],
  ['smallL', 'chest', [7, -15.4, 5]], ['smallR', 'chest', [-7, -15.4, 5]], ['fan', 'chest', [0, -8, -8]], ['orbit', 'chest', RING],
  ...FEELERS.flatMap((p, i) => [[`feeler${i}`, 'chest', p[0]], [`tip${i}`, `feeler${i}`, p[2]]]),
];
const sided = (name) => (x) => ({ [name + (x > 0 ? 'L' : 'R')]: 1 });
const H = only('head'), C = only('chest'), P = only('hips'), arm = sided('arm'), fore = sided('fore'), ivory = [0.16, 0.08, 0.17];
const bend = (x, y) => { const k = smooth(-31, -20, y); return { hips: 1 - k, chest: k }; };
const scapula = (x) => { const k = smooth(5, 13, Math.abs(x)); return { chest: 1 - k, [x > 0 ? 'armL' : 'armR']: k }; };
export default {
  hero: true,
  bones,
  parts: [
    { name: 'skull', kind: 'shell', f: skull, lo: [-6.6, -5, -8.4], hi: [6.6, 7, 10.6], v: 0.16, error: 0.018, soft: 0.07, paint: rimmed, bones: H },
    ...eyes.map((e) => ({ ...e.part, kind: 'lens', error: 0.014, paint: (x, y, z) => ({ ...e.part.paint(x, y, z), c: [0.02, 0.1, 0.07], glow: 0 }) })),
    { name: 'crown', kind: 'shell', f: plates(CROWN, 0.8), lo: [-15, -3.4, -8], hi: [15, 20, 5.4], v: 0.18, error: 0.026, soft: 0.08, paint: rimmed, bones: H },
    { name: 'nubs', kind: 'bone', f: nubs, lo: [-7.8, -4, -0.4], hi: [7.8, 9, 11.2], v: 0.14, error: 0.022, worn: 0, paint: boneOf(ivory, IVORY, (x, y, z) => Math.max((y - 4) / 4, (z - 8) / 2.4, (Math.abs(x) - 4.4) / 2.4)), bones: H },
    { name: 'jaw', kind: 'shell', f: jaw, lo: [-5.4, -7, -1.4], hi: [5.4, -0.4, 8], v: 0.17, error: 0.026, soft: 0.08, paint: rimmed, bones: only('maw') },
    { name: 'throat', kind: 'tube', f: throat, lo: [-2.6, -5.4, -1.4], hi: [2.6, -1, 7.6], v: 0.24, error: 0.04, worn: 0, paint: () => ({ c: [0.05, 0.1, 0.08], rough: 0.2, metal: 0, glow: 0.35 }), bones: H },
    { name: 'teeth', kind: 'bone', f: teeth, lo: [-3, -5.8, 1.6], hi: [3, -1.2, 8.4], v: 0.11, error: 0.02, worn: 0, paint: () => ({ c: IVORY, rough: 0.3, metal: 0 }), bones: (x, y) => (y < -3.6 ? { maw: 1 } : { head: 1 }) },
    { name: 'hooks', kind: 'bone', f: hook, lo: [-8, -10.4, 1.4], hi: [8, -0.4, 11], v: 0.16, error: 0.018, worn: 0, paint: boneOf(ivory, IVORY, (x, y) => (-2.6 - y) / 5), bones: H },
    { name: 'neck', kind: 'flesh', f: neck, lo: [-6, -13, -8.4], hi: [6, 2, 3.4], v: 0.26, error: 0.045, worn: 0, soft: 0.1, paint: under, bones: (x, y) => { const k = smooth(-10, -7, y), h = smooth(-3, 0, y); return { chest: 1 - k, neck: k * (1 - h), head: k * h }; } },
    { name: 'trunk', kind: 'flesh', f: trunk, lo: [-11, -42, -9.4], hi: [11, -5, 8.4], v: 0.25, error: 0.036, worn: 0, soft: 0.1, paint: under, bones: bend },
    { name: 'brood', kind: 'tube', f: brood, lo: [-6, -31.4, 2.4], hi: [6, -11, 8], v: 0.24, error: 0.026, worn: 0, paint: (x, y, z) => ({ c: [0.03, 0.12, 0.08], rough: 0.12, metal: 0, glow: 0.5 + 0.4 * noise(x * 0.5, y * 0.5, z * 0.5) }), bones: bend },
    { name: 'cords', kind: 'flesh', f: cords, lo: [-6, -32, 4.4], hi: [6, -12, 9], v: 0.17, error: 0.026, worn: 0, paint: wet, bones: bend },
    { name: 'ribs', kind: 'shell', f: plates(RIBS, 0.7), lo: [-12, -26, -6.4], hi: [12, -5.4, 9], v: 0.19, error: 0.026, soft: 0.08, paint: rimmed, bones: bend },
    { name: 'skirt', kind: 'shell', f: plates(HIPS, 0.8), lo: [-15.6, -48, -1.4], hi: [15.6, -28.4, 9.4], v: 0.22, error: 0.032, soft: 0.09, paint: rimmed, bones: P },
    { name: 'legs', kind: 'flesh', f: both(nearest(LEGS)), lo: [-14.4, -48, -9], hi: [14.4, -31, 9], v: 0.3, error: 0.045, worn: 0, soft: 0.1, paint: under, bones: P },
    { name: 'hull', kind: 'shell', f: plates(HULL, 0.6), lo: [-26, -21.4, -9.4], hi: [26, 2.6, 10], v: 0.22, error: 0.028, soft: 0.09, paint: rimmed, bones: scapula },
    { name: 'pads', kind: 'gem', f: pads.f, lo: [-27, -8, -6.6], hi: [27, 9, 5], v: 0.15, error: 0.014, exact: true, worn: 0, paint: pads.paint, bones: arm },
    { name: 'fan', kind: 'gem', f: fan.f, lo: [-23, -8, -17], hi: [23, 24, -7.4], v: 0.2, error: 0.018, exact: true, worn: 0, paint: fan.paint, bones: only('fan') },
    { name: 'splinters', kind: 'gem', whole: true, f: splinters.f, lo: [-23, -17.4, -14.6], hi: [23, 28, -12.6], v: 0.16, error: 0.016, exact: true, worn: 0, paint: splinters.paint, bones: only('orbit') },
    { name: 'back', kind: 'flesh', f: back, lo: [-10.6, -18, -12.6], hi: [10.6, 0, -2.6], v: 0.34, error: 0.07, worn: 0, soft: 0.1, paint: under, bones: C },
    { name: 'upperArm', kind: 'shell', f: upperArm, lo: [-25, -23.4, -6.6], hi: [25, -5, 4.4], v: 0.23, error: 0.034, soft: 0.09, paint: rimmed, bones: arm },
    { name: 'knob', kind: 'flesh', f: knob, lo: [-24.6, -23.4, -6.4], hi: [24.6, -16, 1.2], v: 0.28, error: 0.05, worn: 0, paint: under, bones: fore },
    { name: 'forearm', kind: 'shell', f: forearm, lo: [-26, -31.4, -6.4], hi: [26, -15.6, 9.4], v: 0.21, error: 0.028, soft: 0.09, paint: rimmed, bones: fore },
    { name: 'spurs', kind: 'bone', f: elbowSpur, lo: [-27, -24, -10.6], hi: [27, -13.8, 1.6], v: 0.16, error: 0.022, worn: 0, paint: boneOf(ivory, IVORY, (x, y, z) => Math.max((-4.4 - z) / 5, (Math.abs(x) - 23.4) / 2.6)), bones: fore },
    { name: 'wrist', kind: 'flesh', f: wristBulb, lo: [-24.4, -31, 2], hi: [24.4, -24.2, 9.2], v: 0.25, error: 0.04, worn: 0, paint: under, bones: (x) => ({ [x > 0 ? 'scythe' : 'handR']: 1 }) },
    { name: 'scythe', kind: 'bone', whole: true, f: scythe, lo: [12.6, -48.4, 3.4], hi: [26.4, -23.4, 18.4], v: 0.19, error: 0.014, worn: 0, paint: boneOf(ivory, [0.76, 0.68, 0.56], (x, y) => (-28 - y) / 11), bones: only('scythe') },
    { name: 'palm', kind: 'shell', f: palm, lo: [-24.4, -32.4, 5.4], hi: [-17.6, -26.8, 11.4], v: 0.2, error: 0.028, paint: rimmed, bones: only('handR') },
    { name: 'talons', kind: 'bone', whole: true, f: nearest(talons), lo: [-27, -43, 5.4], hi: [-15, -27, 15], v: 0.16, error: 0.016, worn: 0, paint: boneOf(ivory, IVORY, (x, y) => (-31.4 - y) / 7), bones: only('handR') },
    { name: 'small', kind: 'shell', f: small, lo: [-12.6, -25.6, 3], hi: [12.6, -13.6, 16], v: 0.18, error: 0.026, paint: rimmed, bones: sided('small') },
    { name: 'pincers', kind: 'bone', f: pincers, lo: [-6, -22, 13], hi: [6, -15.4, 17], v: 0.13, error: 0.018, worn: 0, paint: () => ({ c: IVORY.map((v) => v * 0.9), rough: 0.32, metal: 0 }), bones: sided('small') },
    ...feelers.map((f, i) => ({ name: `feeler${i}`, kind: 'flesh', f, ...span(FEELERS[i], 2), v: 0.2, error: 0.028, worn: 0, paint: (x, y, z) => { f(x, y, z); const k = clamp(f.way / 40); return { c: [mix(0.2, 0.5, k), mix(0.08, 0.2, k), mix(0.25, 0.62, k)], rough: 0.24, metal: 0 }; }, bones: (x) => { const p = FEELERS[i], a = smooth(Math.abs(p[0][0]), Math.abs(p[1][0]), Math.abs(x)), b = smooth(Math.abs(p[1][0]) + 2, Math.abs(p[2][0]), Math.abs(x)); return { chest: 1 - a, [`feeler${i}`]: a * (1 - b), [`tip${i}`]: a * b }; } })),
  ],
};
