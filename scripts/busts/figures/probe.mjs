/** Surveyor: an old man out in the wind, a chunky visor of glowing glass across both eyes, brass headphones, a worn leather collar. */
import { box, bump, clamp, disc, ellipsoid, fbm, join, lathe, limb, mirrored, noise, pipe, ring, slab, smax, smin, smooth, sphere, turned } from '../sdf.mjs';
import { HUMAN_BONES, coat, only } from './common.mjs';
import { chance, collar, locks, onto, over, person, sized } from './people.mjs';

const brass = coat([0.7, 0.51, 0.27], { rough: 0.34, metal: 1, vary: 0.24 }), steel = coat([0.2, 0.235, 0.25], { rough: 0.42, metal: 0.55, vary: 0.2, wear: 0.15 }), silver = coat([0.62, 0.64, 0.64], { rough: 0.28, metal: 1, vary: 0.12 }), black = coat([0.04, 0.042, 0.048], { rough: 0.6 });
const hide = coat([0.17, 0.105, 0.065], { rough: 0.5, vary: 0.3, wear: 0.3 }), tan = coat([0.36, 0.24, 0.12], { rough: 0.52, vary: 0.22, wear: 0.2 }), wool = coat([0.085, 0.235, 0.27], { rough: 0.8, vary: 0.2 }), shirt = coat([0.055, 0.075, 0.085], { rough: 0.85 });
const face = person({ man: 0.9, old: 1, fat: 0.55, nose: 1.2, lips: 0.8, eyes: 0.7, ears: false, seed: 21.3, skin: [0.6, 0.43, 0.355], browHair: false, flush: 1.15 });

// ---- hair --------------------------------------------------------------------------------------
const C = [0, 3.8, -1.9], R = [7.85, 8.8, 9.5], cap = ellipsoid(C, R), nape = ellipsoid([0, -3.2, -6.6], [6.6, 6.2, 4.6]);
const mass = (x, y, z) => {
  const ax = Math.abs(x), line = Math.max(Math.min(y - 6.7 + 0.03 * ax * ax, 6.6 - z + 0.1 * ax), 0.6 + 0.42 * Math.min(y, 6) - z) + 0.35 * noise(x * 0.8, y * 0.8, z * 0.8);
  const w = Math.atan2(ax, y - 1) * 7 + 0.8 * noise(x * 0.25, y * 0.25, z * 0.3) + 0.9 * Math.sin(z * 0.45), s = smin(cap(x, y, z), nape(x, y, z), 2.2);
  return smax(smax(s + 0.3 - 0.75 * smooth(0, 2.4, line) + 0.28 * Math.abs(Math.sin(w * 1.5)), -line, 0.8), -(y + 9), 1);
};
/** A direction by way around from the nose and height, in degrees. */
const aim = (s, around, high) => { const a = (around * Math.PI) / 180, h = (high * Math.PI) / 180; return [s * Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)]; };
const swept = [];
for (const s of [1, -1]) for (let j = 0; j < 9; j++) for (let k = 0; k < 3; k++) {
  const n = j * 13 + k * 5 + (s > 0 ? 300 : 0), high = [78, 62, 47, 33, 20, 8, -4, -16, -28][j], from = [34, 28, 36, 50, 64, 74, 96, 108, 116][j] + k * 42 + 10 * (chance(n) - 0.5), fall = 10 + 16 * chance(n + 1), long = 66 + 30 * chance(n + 2);
  if (from > 178) continue;
  const flick = 0.5 + 2.1 * chance(n + 3) * (k > 0 ? 1 : 0.6);
  swept.push({ p: over(C, R, [aim(s, from, high), aim(s, from + long * 0.35, high + 3 - fall * 0.2), aim(s, from + long * 0.7, high - fall * 0.6), aim(s, from + long, high - fall * (0.8 + 0.8 * chance(n + 6)))], { lift: 0.1 + 0.25 * k, end: flick, wave: 0.5 + 0.55 * chance(n + 4), waves: 0.9 + 0.7 * chance(n + 5), phase: 6.3 * chance(n + 7), n: 8 }), r: 0.85 + 0.45 * chance(n + 8), flat: 1.5, grooves: 1.8, depth: 0.32, root: 0.3, tip: 0.06, steps: 4, seed: n });
}
// Down the neck, with tips that the wind lifts.
for (const s of [1, -1]) for (let i = 0; i < 12; i++) {
  const n = 500 + i * 9 + (s > 0 ? 60 : 0), a = ((112 + 66 * ((i % 6) + 0.5) / 6) * Math.PI) / 180, y0 = i < 6 ? 0.6 : -2.6, long = 6.2 + 2.6 * chance(n), out = 0.6 + 2.2 * chance(n + 1);
  swept.push({ p: [0, 0.25, 0.5, 0.75, 1].map((k) => { const o = 1 + 0.02 * Math.sin(k * 6 + n), e = [0.2, 0.5, -0.2, 0.2, 1][Math.round(k * 4)] * (k > 0.6 ? out : 0.8), t = a + 0.1 * Math.sin(k * 5 + n) + 0.12 * k; return [s * Math.sin(t) * (7.4 * o + e - 1.0 * k), y0 - long * k * (1 - 0.18 * k), -2.6 + Math.cos(t) * (8.2 * o + e - 0.6 * k)]; }), r: 0.95 + 0.4 * chance(n + 2), flat: 1.5, grooves: 1.8, depth: 0.32, root: 0.4, tip: 0.06, steps: 4, seed: n });
}
// The forelock, blown up from the brow.
for (let i = 0; i < 21; i++) {
  const n = 900 + i * 7, x = -5 + i * 0.5 + 0.5 * (chance(n + 5) - 0.5), h = 1.2 * chance(n), y = 6.6 + 2.2 * chance(n + 6) - 0.045 * x * x, side = -0.6 - 1.4 * chance(n + 4);
  swept.push({ p: [[x + 0.3, y, 6.6 - 0.35 * (y - 6.7) - 0.06 * x * x], [x * 1.05, y + 2.7 + 0.2 * h - 0.02 * x * x, 5.9 - 0.06 * x * x], [x * 1.1 + 0.4 * side, 12.0 + 0.4 * h - 0.08 * x * x, 3.2], [x * 1.15 + side, 12.9 + 0.7 * h - 0.09 * x * x, -0.4], [x * 1.2 + 1.9 * side, 12.6 + 1.4 * h - 0.1 * x * x, -3.6 - 1.5 * h]], r: 0.5 + 0.35 * chance(n + 2), flat: 1.3, grooves: 1.5, depth: 0.34, root: 0.2, tip: 0.06, steps: 5, seed: n });
}
const locksOf = locks(swept);
const flying = [];
for (let i = 0; i < 26; i++) {
  const n = 700 + i * 11, s = i % 3 === 0 ? 1 : -1, high = 74 - 112 * chance(n), from = 84 + 60 * chance(n + 1), long = 40 + 25 * chance(n + 2);
  flying.push({ p: over(C, R, [aim(s, from, high), aim(s, from + long * 0.4, high - 3), aim(s, from + long * 0.75, high - 12 + 14 * chance(n + 5)), aim(s, from + long, high - 18 + 30 * chance(n + 3))], { lift: 0.5, end: 2.6 + 1.5 * chance(n + 4), wave: 0.5, waves: 1.1, phase: 6.3 * chance(n + 6), n: 8 }), r: 0.24 + 0.16 * chance(n + 7), flat: 1.2, grooves: 1.2, depth: 0.25, root: 0.8, tip: 0.05, steps: 4, seed: n });
}
const wind = locks(flying);

// ---- visor -------------------------------------------------------------------------------------
/** The visor is bent around the face: the way forward is counted from its curve. */
const bent = (g) => (x, y, z) => g(x, y - 0.75, z + 0.036 * x * x);
const notch = ellipsoid([0, -3.35, 10], [1.75, 1.75, 6]);
const cutout = (x, y) => Math.max(slab(x, y, 0, 0, 6.85, 1.78, 0.4), -(Math.hypot(x / 1.9, (y + 2.75) / 1.6) - 1) * 1.5);
const housing = bent((x, y, z) => {
  let d = box([0, 0, 10.0], [7.7, 2.4, 2.35], 0.55)(x, y, z);
  d = Math.min(d, box([0, 0, 8.4], [8.0, 1.6, 1.6], 0.4)(x, y, z), slab(Math.abs(x) - 4.6, z, 0, 10.2, 0.9, 1.3, 0.2) < 0 ? d - 0.18 : 9);
  d += 0.14 * bump(z - 11.05, 0.18) + 0.1 * bump(z - 9.2, 0.14);
  d = smax(d, -notch(x, y, z), 0.3);
  return smax(d, -Math.max(cutout(x, y), 11.7 - z), 0.12);
});
const frame = bent((x, y, z) => Math.max(Math.hypot(cutout(x, y) - 0.12, (z - 12.32) * 0.9) - 0.3, notch(x, y, z) < -0.1 ? 0.3 : -9));
const glass = bent((x, y, z) => smax(cutout(x, y) - 0.05, Math.abs(z - 11.95 + 0.02 * y * y) - 0.22, 0.12));
const bars = Array.from({ length: 34 }, (_, i) => ({ x: -6.1 + i * 0.2 + (i > 17 ? 3.0 : 0), h: 0.12 + 0.75 * chance(i + 40) * bump(((i % 17) - 7) / 9, 1) }));
/** Points of light, thick on one side. */
const sparks = Array.from({ length: 58 }, (_, i) => { const k = 60 + i * 5, x = -6.2 + 12.4 * chance(k) ** 1.9, y = 1.25 - 2.5 * chance(k + 1); return { x, y, w: 0.05 + 0.13 * chance(k + 2) ** 2, h: 0.05 + 0.16 * chance(k + 3) ** 2 }; }).filter((q) => q.y > -0.9 || Math.abs(q.x) > 2.4);
const signs = bent((x, y, z) => {
  const q = Math.abs(z - 12.2 + 0.02 * y * y) - 0.05;
  if (q > 0.8) return q;
  let d = 9;
  for (const b of bars) d = Math.min(d, slab(x, y, b.x, -0.35, 0.05, b.h, 0.04));
  for (const b of sparks) d = Math.min(d, slab(x, y, b.x, b.y, b.w, b.h, 0.04));
  d = Math.min(d, slab(x, y, -4.3, 1.15, 1.7, 0.045, 0.04), slab(x, y, -5.1, 0.88, 0.9, 0.04, 0.03), slab(x, y, 4.6, 1.15, 1.2, 0.045, 0.04), Math.abs(Math.hypot(x - 1.5, y - 0.35) - 0.85) - 0.05, Math.abs(Math.hypot(x - 1.5, y - 0.35) - 0.4) - 0.045, Math.max(slab(x, y, 1.5, 0.35, 1.2, 0.035, 0.03), 0.5 - Math.abs(x - 1.5)), slab(x, y, 0.0, 1.45, 6.2, 0.03, 0.02));
  return Math.max(d, q);
});

// ---- headphones, microphone --------------------------------------------------------------------
const EAR = [9.0, -0.7, -0.7], OUT = [1, 0.06, 0.2];
const cup = lathe(EAR, OUT, (a, o, w) => Math.min(slab(a, o, -0.6, 0, 1.0, 3.45, 0.35), slab(a, o, 0.35, 2.7, 0.5, 0.35, 0.15), Math.hypot(a - 0.45, o - 3.05) - 0.45, Math.hypot(a - 1.0, o - 1.95) - 0.38) - 0.05 * bump(Math.sin(w * 10), 0.5) * bump(o - 3.05, 0.5));
const dial = lathe(EAR, OUT, (a, o) => Math.hypot(o, Math.max(0, a - 0.5) * 2.4) - 1.72 + Math.max(0, 0.3 - a) * 2), pads = lathe(EAR, OUT, (a, o) => Math.hypot(a + 1.7, (o - 2.6) * 0.8) - 0.85);
const armAt = [8.45, 0.75, 4.6], arm = join(turned(box(armAt, [0.42, 1.0, 2.7], 0.22), armAt, [0.05, -0.34, 0]), turned(box([8.75, 0.75, 4.3], [0.42, 1.2, 0.75], 0.2), [8.75, 0.75, 4.3], [0.05, -0.34, 0]), disc([9.15, 0.75, 4.4], [1, 0, 0.35], 0.5, 0.16, 0.08), disc([8.2, 0.8, 6.5], [1, 0, 0.4], 0.32, 0.4, 0.1));
const LOW = [8.7, -5.0, 1.0], small = join(ring(LOW, [1, -0.1, 0.35], 1.15, 0.36), limb([8.9, -3.4, 0.2], [8.8, -4.2, 0.6], 0.5, 0.42)), plug = disc(LOW, [1, -0.1, 0.35], 1.0, 0.25, 0.1);
const boom = pipe([[-8.8, -5.9, 1.4], [-8.6, -7.6, 3.2], [-7.4, -8.6, 5.8], [-5.6, -8.5, 8.0]], (s, k) => 0.2 - 0.03 * k), foam = ellipsoid([-5.0, -8.35, 8.6], [0.75, 0.55, 0.75]);

// ---- clothes -----------------------------------------------------------------------------------
const trunk = (x, y, z) => smin(ellipsoid([0, -29.6, -2.8], [18.5, 14.5, 11.2])(x, y, z), limb([-13, -21.6, -3.5], [13, -21.6, -3.5], 5.0)(x, y, z), 3.4);
const wrinkle = (x, y, z) => 0.2 * fbm(x * 0.4 + 0.3 * y, y * 0.3, z * 0.4) + 0.12 * Math.sin(x * 0.9 + y * 0.7) * smooth(-15, -19, y);
const coatOf = (x, y, z) => trunk(x, y, z) + wrinkle(x, y, z);
const high = collar({ radius: 9.4, grow: 1.7, top: -11.2, drop: 0.4, open: 3.4, back: -3.4, thick: 0.62, cord: 0.36, round: 2.6 }), low = collar({ radius: 7.2, grow: 0.5, top: -13.6, drop: 0.3, open: 1.4, back: -3.2, thick: 0.4, cord: 0.2, round: 2 });
const seams = (x, y, z) => { const w = Math.atan2(x, z + 3.4), k = Math.min(Math.abs(Math.abs(w) - 0.98), Math.abs(Math.abs(w) - 1.62)) * 9.8, e = -high.cut(x, y, z); return 0.22 * bump(k, 0.22) - 0.12 * bump(k - 0.5, 0.35) + 0.14 * bump(e - 1.35, 0.2); };
const stand = (x, y, z) => high.sheet(x, y, z) + seams(x, y, z) + 0.1 * fbm(x * 0.6, y * 0.6, z * 0.6);
const welt = (x, y, z) => high.piping(x, y, z);
const spot = onto((x, y, z) => high.flare(x, y, z) - 0.62, -6.6, -17.0), knob = lathe(spot.at, spot.out, (a, o) => Math.min(slab(a, o, 0.1, 0, 0.32, 1.15, 0.12), Math.hypot(a - 0.38, o - 0.95) - 0.22, Math.hypot(a * 1.2, o) - 0.62));
/** Straps over the shoulder, one broad and one narrow, and a buckle. */
const way = (x, z) => Math.abs(x) - 13.0 - 0.12 * z, belt = (x, y, z) => smax(trunk(x, y, z) - 0.55, Math.abs(way(x, z)) - 1.7, 0.22);
const beltEdge = (x, y, z) => Math.hypot(Math.abs(way(x, z)) - 1.35, trunk(x, y, z) - 0.55) - 0.13;
const clip = onto((x, y, z) => trunk(x, y, z) - 0.5, -13.9, -18.4), buckle = lathe(clip.at, clip.out, (a, o, w) => { const p = Math.cos(w) * o, q = Math.sin(w) * o; return Math.min(Math.max(slab(p, q, 0, 0, 2.2, 1.25, 0.3), -slab(p, q, 0, 0, 1.6, 0.7, 0.2), Math.abs(a) - 0.35), slab(p, a, 0, 0.1, 0.2, 0.3, 0.1) + Math.max(0, Math.abs(q) - 1.1)); });
const ball = ellipsoid([18.6, -23.6, -2.8], [8.6, 8.4, 9.6]), shoulder = (x, y, z) => { const ax = Math.abs(x), s = ball(ax, y, z), k = Math.hypot((ax - 19) * 0.95, z + 2) ; return s - 0.35 * bump(k - 7.4, 0.75) - 0.35 * bump(k - 5.0, 0.7) + 0.12 * bump(k - 6.3, 0.2) + 0.1 * fbm(x * 0.5, y * 0.5, z * 0.5); };
const rivets = join(...[-0.9, -0.2, 0.5, 1.2, 1.9].map((w) => { const x = 19 - Math.cos(w) * 6.4, z = -2 + Math.sin(w) * 6.2; let y = -10; for (let i = 0; i < 90; i++) y -= ball(x, y, z) * 0.6; return sphere([x, y + 0.05, z], 0.42); }));
const valve = join(disc([-15.6, -14.6, -3.4], [0.1, 1, 0.1], 1.25, 0.9, 0.2), disc([-15.6, -13.5, -3.4], [0.1, 1, 0.1], 0.8, 0.9, 0.2), disc([-15.5, -12.7, -3.4], [0.1, 1, 0.1], 1.05, 0.3, 0.12));

const B = only('body'), H = only('head'), pale = coat([0.56, 0.56, 0.555], { rough: 0.66, vary: 0.07 });
const greys = (x, y, z, n, e) => { const s = pale(x, y, z, n, e), k = (e < 0 ? 1 + 0.35 * e : 1 + 0.12 * e) * (0.86 + 0.3 * noise(x * 0.5, y * 0.5, z * 0.15)); return { ...s, c: s.c.map((v) => v * k), mask: (y < -1 && z > -6) || (y > 5 && z > 4.6) ? 0 : 1 }; };
const flick = (x, y, z) => { const v = 0.75 * y, cloud = fbm(x * 0.7 + 4, v, 2, 3), left = smooth(4, -6, x), hot = smooth(0.12, 0.42, noise(x * 2.1, v * 3.1, 7) * 0.6 + 0.45 * left - 0.18 + cloud * 0.6) * smooth(1.5, 0.9, Math.abs(y - 0.75)); return { c: [0.02, 0.1, 0.13], rough: 0.05, metal: 0, glow: 0, mask: clamp(0.655 - 0.02 * left - 0.03 * hot + 0.05 * cloud, 0.63, 0.71) }; };
export default {
  bones: HUMAN_BONES,
  parts: sized(11.6, [
    ...face.parts({ left: false, right: false }),
    { name: 'mass', kind: 'hair', f: mass, lo: [-9.5, -10, -13], hi: [9.5, 13.5, 8.5], v: 0.24, error: 0.06, paint: greys, bones: H, worn: 0 },
    { name: 'swept', kind: 'hair', f: locksOf, lo: [-13, -11, -17], hi: [13, 16.5, 9], v: 0.19, error: 0.034, paint: greys, bones: H, worn: 0 },
    { name: 'wind', kind: 'hair', f: wind, lo: [-14, -11, -17], hi: [14, 17, 6], v: 0.13, error: 0.03, paint: greys, bones: H, worn: 0 },
    { name: 'housing', kind: 'paint', f: housing, lo: [-8.5, -2.5, 4.4], hi: [8.5, 4, 13], v: 0.15, error: 0.02, paint: steel, bones: H },
    { name: 'frame', kind: 'metal', f: frame, lo: [-8, -2.4, 9], hi: [8, 3.6, 13.2], v: 0.13, error: 0.016, paint: silver, bones: H },
    { name: 'glass', kind: 'lens', f: glass, lo: [-7.5, -2.2, 9.4], hi: [7.5, 3.4, 12.8], v: 0.2, error: 0.0012, paint: flick, bones: H, worn: 0 },
    { name: 'signs', kind: 'lens', whole: true, f: signs, lo: [-7.2, -1.6, 10], hi: [7.2, 3, 12.7], v: 0.075, error: 0.02, paint: (x, y) => ({ c: [0.02, 0.1, 0.13], rough: 0.2, metal: 0, glow: 0, mask: 0.26 + 0.2 * noise(x * 0.9, y * 1.3, 5) }), bones: H, worn: 0 },
    { name: 'cup', kind: 'metal', f: mirrored(join(cup, arm, small)), lo: [-11.5, -7, -5], hi: [11.5, 3.4, 8], v: 0.15, error: 0.02, paint: brass, bones: H },
    { name: 'dial', kind: 'lens', f: mirrored(dial), lo: [-11.4, -3, -3], hi: [11.4, 1.6, 1.8], v: 0.14, error: 0.004, paint: (x, y, z) => ({ c: [0.02, 0.09, 0.11], rough: 0.08, metal: 0, glow: 0, mask: 0.34 + 0.6 * Math.hypot(y + 0.65, z + 0.5) / 1.75 }), bones: H, worn: 0 },
    { name: 'rubber', kind: 'leather', f: join(mirrored(join(pads, plug)), foam), lo: [-10.5, -10, -5], hi: [10.5, 3.4, 10], v: 0.17, error: 0.03, paint: black, bones: H },
    { name: 'boom', kind: 'metal', f: boom, lo: [-9.4, -9.6, 0.5], hi: [-5, -5, 9], v: 0.1, error: 0.018, paint: brass, bones: H },
    { name: 'coat', kind: 'cloth', f: coatOf, lo: [-23, -23.2, -13], hi: [24, -13, 10.5], v: 0.28, error: 0.04, paint: (x, y, z, n, e) => (Math.abs(x) < 6.2 && y > -19.5 ? shirt : wool)(x, y, z, n, e), bones: B },
    { name: 'stand', kind: 'leather', f: stand, lo: [-14, -23, -16], hi: [14, -8.5, 9], v: 0.2, error: 0.028, paint: hide, bones: B },
    { name: 'welt', kind: 'leather', f: welt, lo: [-14, -23, -16], hi: [14, -8.5, 9.5], v: 0.18, error: 0.03, paint: tan, bones: B },
    { name: 'low', kind: 'cloth', f: low.sheet, lo: [-10, -23, -12], hi: [10, -12, 7], v: 0.24, error: 0.035, paint: shirt, bones: B },
    { name: 'belt', kind: 'leather', f: join(belt, beltEdge), lo: [-17, -23.2, -9], hi: [17, -13, 10], v: 0.17, error: 0.034, paint: tan, bones: B },
    { name: 'shoulder', kind: 'leather', f: shoulder, lo: [-24, -23.2, -13], hi: [27.5, -13.5, 8], v: 0.24, error: 0.035, paint: hide, bones: B },
    { name: 'fittings', kind: 'metal', f: join(knob, buckle, valve, mirrored(rivets)), lo: [-24, -22, -9], hi: [24, -11.5, 11], v: 0.15, error: 0.024, paint: brass, bones: B },
  ]),
};
