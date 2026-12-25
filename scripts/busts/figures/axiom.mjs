/** Chief theorist: an old man with a white beard, a golden crown with stones, a glowing monocle and an embroidered robe. */
import { EYE } from '../face.mjs';
import { bump, clamp, ellipsoid, fbm, join, lathe, limb, mix, noise, pipe, slab, smax, smin, smooth, sphere } from '../sdf.mjs';
import { HUMAN_BONES, coat, only } from './common.mjs';
import { chance, collar, locks, onto, person, roll, scroll, sized, wire } from './people.mjs';

const gold = coat([0.78, 0.57, 0.27], { rough: 0.3, metal: 1, vary: 0.2 }), old = coat([0.56, 0.4, 0.2], { rough: 0.4, metal: 1, vary: 0.24 }), iron = coat([0.13, 0.13, 0.135], { rough: 0.4, metal: 0.9 }), robe = coat([0.085, 0.26, 0.29], { rough: 0.72, vary: 0.22 }), enamel = coat([0.1, 0.29, 0.32], { rough: 0.38, vary: 0.2 }), grey = coat([0.23, 0.21, 0.2], { rough: 0.85 });
const face = person({ man: 0.9, old: 0.9, fat: 0.45, nose: 1.14, lips: 0.72, lipstick: [0.45, 0.27, 0.235], eyes: 0.84, seed: 9.4, skin: [0.58, 0.425, 0.355], browHair: false, lash: 0.35, tilt: -0.04, ear: { size: 1.08 } });

// ---- hair of the head, brows -------------------------------------------------------------------
const WHITE = [0.49, 0.475, 0.445], scalp = ellipsoid([0, 3.4, -1.6], [7.7, 8.6, 9.4]);
const sides = [];
for (let i = 0; i < 34; i++) {
  const n = i * 5, back = chance(n) , s = i & 1 ? 1 : -1, w = mix(0.95, 2.9, (i + 0.5) / 34), y = 4.6 - 1.2 * back, X = s * Math.sin(w), Z = Math.cos(w);
  const front = w < 1.35, ear = !front && w < 2.05, long = front ? 3.0 : ear ? 2.6 : 7.5 + 2 * chance(n + 1), r = front ? 7.15 : ear ? 7.4 : 7.7;
  sides.push({ p: [0, 0.35, 0.7, 1].map((k) => { const out = r + (front ? 0.25 : 0.4 + 0.5 * k) - (front || ear ? 0 : 1.3 * k * k), t = w + 0.12 * k * (1 + chance(n + 2)); return [s * Math.sin(t) * out, y - long * k, -1.4 + Math.cos(t) * out * 1.2 * (1 - 0.1 * k)]; }), r: front ? 0.55 : 0.85 + 0.35 * chance(n + 3), flat: 1.6, grooves: 1.8, depth: 0.32, tip: 0.07, seed: n });
}
const hair = locks(sides);
const under = (x, y, z) => smax(smax(scalp(x, y, z) - 0.05 + 0.12 * noise(x * 1.4, y * 0.25, z * 1.4), y > 6 ? z - 8 : z + 0.2 + (y < 2.2 ? 2.6 : 0), 0.4), -(y + 5.5), 0.8);
const brows = locks([1, -1].flatMap((s) => Array.from({ length: 13 }, (_, i) => {
  const t = i / 12, x = mix(1.1, 5.5, t), y = 1.75 + 0.75 * bump(x - 3.6, 3.2) - 0.15 * t + 0.25 * (chance(i + 5) - 0.5), z = mix(8.75, 6.6, t * t) + 0.12, l = 1.5 + 0.8 * chance(i + 9);
  return { p: [[s * x, y, z], [s * (x + 0.5 * l * 0.7), y + 0.45 - 0.35 * t, z + 0.25 - 0.18 * t], [s * (x + l * 0.8), y + 0.35 - 0.75 * t, z + 0.15 - 0.5 * t]], r: 0.32, flat: 1.2, grooves: 1.3, depth: 0.32, tip: 0.06, steps: 4, seed: i };
})), [0, 0, 0]);

// ---- beard -------------------------------------------------------------------------------------
const chin = ellipsoid([0, -9.9, 3.9], [6.1, 5.2, 5.4]), tuft = ellipsoid([0, -12.3, 4.9], [4.4, 3.5, 3.8]);
/** The upper edge of the beard, from the ear to the corner of the mouth. */
const edge = (ax) => mix(-6.6, -1.6, Math.pow(clamp((ax - 2.4) / 4.4), 1.1));
const chops = (x, y, z) => {
  const ax = Math.abs(x), body = smin(smin(chin(x, y, z), tuft(x, y, z), 2.2), face.f(x, y, z) - 0.05 - 0.6 * smooth(0, 2.6, edge(ax) - y) + 3 * smooth(-9.5, -12.5, y), 1.4), lip = 1 - Math.hypot(ax / 2.5, (y + 7.35) / 1.0);
  const w = Math.atan2(x, z - 1) * 8, clump = 0.3 * Math.abs(Math.sin(w * 1.1 + 0.8 * Math.sin(y * 0.6 + ax))) + 0.12 * noise(w * 2.2, y * 0.3, 1);
  return smax(smax(smax(body + clump, y - edge(ax), 0.7), lip * 1.4, 0.5), -z - 1.0 - 0.2 * (y + 6), 0.6);
};
const strands = [];
for (let row = 0; row < 4; row++) for (let i = 0; i < 15; i++) {
  const n = row * 31 + i * 3, a = ((i + 0.5 + 0.5 * (row & 1)) / 15 - 0.5) * 2, w = a * 1.42, ax = Math.abs(a), y0 = [mix(-8.7, -3.4, ax ** 1.7), mix(-9.4, -5.4, ax ** 1.6), mix(-10.8, -7.4, ax ** 1.5), mix(-12.0, -9.4, ax ** 1.5)][row] - 0.6 * chance(n);
  const long = 4.6 + 1.2 * chance(n + 1) - 0.6 * ax - 0.5 * row, sway = 0.16 * (chance(n + 7) - 0.5), q = [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => {
    const y = y0 - long * k, t = w * (1 - 0.14 * k) + 0.075 * Math.sin(k * 6.5 + n) + sway * k, low = Math.max(0, -10.2 - y) ** 2, up = y > -8 ? y + 8 : 0;
    const wide = 6.25 - 0.045 * low + 0.36 * Math.min(4, up) * ax, deep = 5.55 - 0.03 * low;
    return [Math.sin(t) * wide, y, 3.9 + Math.cos(t) * deep * 1.03 - 0.5 * up * ax + 0.3 * Math.sin(k * 5 + n * 2) * k];
  });
  strands.push({ p: q, r: 0.8 + 0.34 * chance(n + 2), flat: 1.5, grooves: 1.7, depth: 0.34, tip: 0.06, root: 0.25, steps: 3, seed: n });
}
const beard = locks(strands, [0, -9.5, 1]);
const whiskers = locks([1, -1].flatMap((s) => Array.from({ length: 11 }, (_, i) => {
  const t = i / 10, x = mix(0.15, 2.0, t), y = -5.65 + 0.2 * bump(x - 0.6, 1.2) - 0.3 * t, z = mix(9.25, 8.35, t), l = 1 + 0.25 * chance(i + 3);
  return { p: [[s * x, y, z], [s * (x + 0.6 * l), y - 0.85, z + 0.3 - 0.2 * t], [s * (x + 1.35 * l), y - 1.75 - 0.3 * t, z - 0.25 - 0.45 * t], [s * (x + 2.15 * l), y - 3.1 - 0.5 * t, z - 0.8 - 0.4 * t]], r: 0.54 + 0.12 * chance(i), flat: 1.25, grooves: 1.6, depth: 0.32, tip: 0.07, root: 0.6, steps: 4, seed: i + 0.5 };
})), [0, -6.5, 4]);

// ---- crown -------------------------------------------------------------------------------------
const N = 9, WAY = (Math.PI * 2) / N, RX = 8.45, RZ = 9.7, MID = -1.2, AROUND = 9.05;
/** Unrolls the crown: way along the band from the middle of the nearest point, height, distance outwards, number of the point. */
const unroll = (g) => (x, y, z) => {
  const h = y - 4.0 - 0.24 * (z - MID), q = z - MID, w = Math.atan2(x / RX, q / RZ), i = Math.round(w / WAY), e = (Math.hypot(x / RX, q / RZ) - 1) * AROUND - 0.15 * h - 0.012 * h * Math.abs(h);
  return g((w - i * WAY) * (AROUND + 0.15 * h), h, e, i, w * AROUND);
};
const crest = (u, i) => 2.55 + (i === 0 ? 2.9 : 1.75) * bump(u, i === 0 ? 3.1 : 2.8);
const sheet = unroll((u, h, e, i) => smax(smax(Math.abs(e) - 0.2, h - crest(u, i), 0.12), -h, 0.1));
const spear = pipe([[0, 3.6, 0.1], [0, 4.5, 0.35], [0, 5.4, 0.8], [0, 6.1, 1.3]], (s, k) => 0.56 * (1 - k) ** 0.8 + 0.07 + 0.22 * bump(k - 0.42, 0.2), 6), hook = pipe([[0.5, 4.0, 0.1], [1.2, 3.75, 0.25], [1.85, 4.1, 0.5], [2.0, 4.8, 0.8], [1.6, 5.15, 0.95], [1.3, 4.85, 0.9]], (s, k) => 0.4 - 0.2 * k, 6), leaf = pipe([[3.16, 2.4, 0.1], [3.16, 3.1, 0.25], [3.16, 3.8, 0.6]], (s, k) => 0.4 * (1 - k) + 0.1, 5);
const frontHook = pipe([[0.8, 5.2, 0.2], [1.6, 4.9, 0.3], [2.3, 5.4, 0.55], [2.35, 6.2, 0.85], [1.85, 6.5, 1.0], [1.55, 6.1, 0.95]], (s, k) => 0.42 - 0.27 * k, 6), frontSpear = pipe([[0, 5.0, 0.2], [0, 6.2, 0.55], [0, 7.3, 1.1]], (s, k) => 0.62 * (1 - k) ** 0.8 + 0.07, 5);
const goldwork = unroll((u, h, e, i, way) => {
  const a = Math.abs(u), rim = Math.hypot((h - crest(u, i)) * 0.62, e) - 0.27, foot = Math.min(Math.hypot(h - 0.05, e * 0.8) - 0.42, Math.hypot(h - 0.72, e - 0.12) - 0.17, Math.hypot(h - 2.35, e - 0.1) - (i === 0 && a < 2.4 ? 0 : 0.24));
  const points = i === 0 ? Math.min(frontSpear(a, h, e), frontHook(a, h, e)) : Math.min(spear(a, h, e), hook(a, h, e));
  const seat = i === 0 ? Math.min(Math.hypot(Math.hypot(u, (h - 2.75) * 0.95) - 2.0, e - 0.35) - 0.42, Math.hypot(Math.hypot(u, (h - 2.75) * 0.95) - 2.7, e - 0.15) - 0.2) : Math.min(Math.hypot(Math.hypot(u, h - 1.55) - 0.78, e - 0.25) - 0.2, Math.hypot(Math.hypot(u, (h - 3.15) * 0.8) - 0.62, e - 0.2) - 0.16);
  const between = Math.max(Math.hypot(Math.min(Math.abs(h - 1.55 - 0.42 * Math.sin(way * 3.1)), Math.abs(h - 1.55 + 0.42 * Math.sin(way * 3.1))) * 0.7, e - 0.16) - 0.13, i === 0 ? 2.8 - a : 1.0 - a, 0.6 - Math.abs(a - 3.16));
  const collet = Math.hypot(Math.hypot(a - 3.16, h - 1.5) - 0.4, e - 0.2) - 0.15;
  return smin(smin(rim, foot, 0.15), Math.min(points, seat, between, collet, leaf(a, h, e)), 0.14);
});
const drop = (o, e, r, high) => Math.hypot(o, Math.max(0, e - 0.1) * (r / high)) - r + Math.max(0, -0.1 - e) * 2;
const stones = unroll((u, h, e, i) => Math.min(i === 0 ? drop(Math.hypot(u, (h - 2.75) * 0.95), e, 1.72, 1.0) : Math.min(drop(Math.hypot(u, h - 1.55), e, 0.66, 0.6), drop(Math.hypot(u, (h - 3.15) * 0.8), e, 0.5, 0.45)), drop(Math.hypot(Math.abs(u) - 3.16, h - 1.5), e, 0.3, 0.4)));
const radiant = unroll((u, h, e, i) => { const big = i === 0 && Math.abs(u) < 2.4; return { c: [0.02, 0.1, 0.12], rough: 0.06, metal: 0, glow: 0.4, mask: big ? Math.hypot(u, h - 2.75) / 1.8 : 0.3 + 0.55 * Math.min(Math.hypot(u, h - 1.55) / 0.7, Math.hypot(u, h - 3.15) / 0.6, Math.hypot(Math.abs(u) - 3.16, h - 1.5) / 0.35) }; });

// ---- monocle -----------------------------------------------------------------------------------
const LENS = [-EYE[0] - 0.15, EYE[1] + 0.1, EYE[2] + 1.75], LOOK = [-0.26, 0.0, 1];
const casing = lathe(LENS, LOOK, (a, o, w) => Math.min(slab(a, o, -0.5, 2.12, 1.3, 0.46, 0.22), Math.hypot(a + 1.6, o - 2.3) - 0.5, slab(a, o, 0.5, 1.72, 0.35, 0.18, 0.06)) - 0.05 * bump(Math.sin(w * 11), 0.5) * bump(a + 0.4, 0.5));
const ringlet = lathe(LENS, LOOK, (a, o) => Math.min(Math.hypot(a - 0.82, o - 2.02) - 0.22, Math.hypot(a + 0.5, o - 2.46) - 0.17)), lens = lathe(LENS, LOOK, (a, o) => slab(a + 0.09 * o * o, o, 0.5, 0, 0.35, 1.8, 0.1));
const arm = join(pipe([[-5.4, 0.35, 8.0], [-6.9, 0.7, 6.0], [-7.8, 0.7, 3.2], [-7.9, 0.9, 0.2]], (s, k) => 0.3 - 0.06 * k), sphere([-5.75, 0.45, 7.6], 0.6), sphere([-7.75, 0.75, 3.6], 0.45), sphere([-7.9, 0.9, 0.4], 0.5));

// ---- robe --------------------------------------------------------------------------------------
const trunk = (x, y, z) => smin(ellipsoid([0, -29, -2.8], [18.5, 14.5, 11.6])(x, y, z), limb([-13, -21.5, -3.5], [13, -21.5, -3.5], 5.2)(x, y, z), 3.4);
const folds = (x, y, z) => 0.22 * Math.sin(x * 1.1 + 0.5 * y + 0.8 * Math.sin(y * 0.5)) * smooth(-14, -18, y) + 0.12 * fbm(x * 0.35, y * 0.2, z * 0.35);
/** Where the band of the stole runs: below 0 on the inside. */
const lane = (x, y) => { const ax = Math.abs(x); return (ax - 8.1 - (y + 16) * 0.74) * 0.8; };
const cloth = (x, y, z) => trunk(x, y, z) + folds(x, y, z) + 0.35 * smooth(-1.6, -2.6, lane(x, y));
const stole = (x, y, z) => smax(trunk(x, y, z) - 0.55, Math.abs(lane(x, y)) - 2.2, 0.25);
const top = (x, y, z) => trunk(x, y, z) - 0.55;
const hem = (x, y, z) => Math.hypot((Math.abs(lane(x, y)) - 2.2), top(x, y, z)) - 0.32;
const vines = wire(top, (x, y) => { const l = lane(x, y); return Math.min(Math.abs(Math.abs(l) - 1.65), Math.abs(l) < 1.5 ? scroll((y + 30) * 1.25, l, 2.5, 1.4) : 9); }, { width: 0.2, high: 0.18 });
const { at: PIN, out: FACE } = onto(top, -9.3, -17.9);
const pin = lathe(PIN, FACE, (a, o, w) => Math.min(slab(a, o, 0.15, 0, 0.5, 2.5, 0.2), Math.hypot(a - 0.6, o - 2.35) - 0.36, Math.hypot(a - 0.75, o - 1.75) - 0.24) - 0.06 * bump(Math.sin(w * 8), 0.6) * bump(o - 2.35, 0.5)), pearl = lathe(PIN, FACE, (a, o) => drop(o, a - 0.55, 1.62, 0.85));
const shirt = collar({ radius: 7.4, grow: 0.6, top: -13.2, drop: 0.35, open: 1.2, back: -3.2, thick: 0.4, cord: 0.2, round: 2 }), gown = collar({ radius: 9.6, grow: 1.6, top: -12.6, drop: 0.32, open: 4.2, back: -3.4, thick: 0.45, cord: 0.42, round: 2.4 });
const pad = ellipsoid([17.4, -23.0, -2.6], [9.8, 8.7, 9.8]), dome = (x, y, z) => pad(Math.abs(x), y, z), brim = (x, y, z) => Math.hypot((Math.abs(x) - 18) * 0.95, z + 1.6) - 7.7;
const pads = (x, y, z) => { const s = dome(x, y, z); return smin(smax(s, brim(x, y, z), 0.3), s + 0.6, 0.1); };
const padRim = (x, y, z) => { const s = dome(x, y, z), b = brim(x, y, z); return Math.min(Math.hypot(b, s) - 0.46, Math.hypot(b + 1.1, s) - 0.2); };
const padVines = wire(dome, (x, y, z) => { const ax = Math.abs(x) - 18, q = z + 1.6, e = brim(x, y, z), o = Math.hypot(ax, q); return e > -1.4 ? 9 : Math.min(Math.abs(o - 2.7), o < 2.7 ? scroll(ax + 1.4, q, 2.8, 1.4) : scroll(Math.atan2(q, ax) * 4.6, o - 4.6, 2.89, 1.4)); }, { width: 0.18, high: 0.15 });

const pale = coat(WHITE, { rough: 0.7, vary: 0.05 });
const B = only('body'), H = only('head'), snow = (mask) => (x, y, z, n, e) => { const s = pale(x, y, z, n, e), k = e < 0 ? 1 + 0.3 * e : 1 + 0.12 * e; return { ...s, c: s.c.map((v, i) => v * k * (i ? 1 : 1.01)), mask }; };
const chinBones = (x, y, z) => { const ax = Math.abs(x), k = smooth(edge(ax) + 0.6, edge(ax) - 2.2, y) * smooth(-2.5, 2.0, z + Math.max(0, -9 - y) * 0.6); return { jaw: k, head: 1 - k }; };
const lipBones = (x, y) => { const k = smooth(3.4, 1.2, Math.abs(x)), c = 1 - k; return { lipU: 0.75 * k, [x > 0 ? 'cornerL' : 'cornerR']: 0.6 * c, head: 0.25 * k + 0.4 * c }; };
export default {
  bones: HUMAN_BONES,
  parts: sized(13, [
    ...face.parts({ right: false }),
    { name: 'under', kind: 'hair', f: under, lo: [-9, -6, -12], hi: [9, 12.8, 9], v: 0.26, error: 0.06, paint: (x, y, z, n, e) => { const s = snow(1)(x, y, z, n, e), k = y > 5 ? 0.45 : 1; return { ...s, c: s.c.map((v) => v * k) }; }, bones: H, worn: 0 },
    { name: 'hair', kind: 'hair', f: hair, lo: [-10, -6.5, -14], hi: [10, 6.5, 5.5], v: 0.19, error: 0.035, paint: snow(0), bones: H, worn: 0 },
    { name: 'brows', kind: 'hair', f: brows, lo: [-8, 0.6, 4.5], hi: [8, 4.4, 10.5], v: 0.12, error: 0.022, paint: snow(0), bones: (x) => ({ [x > 0 ? 'browL' : 'browR']: 0.9, head: 0.1 }), worn: 0 },
    { name: 'chops', kind: 'hair', f: chops, lo: [-8.8, -18, -4], hi: [8.8, -0.8, 11], v: 0.2, error: 0.04, paint: snow(0), bones: chinBones, worn: 0 },
    { name: 'beard', kind: 'hair', f: beard, lo: [-9, -20, -3], hi: [9, -2, 11.5], v: 0.18, error: 0.032, paint: snow(0), bones: chinBones, worn: 0 },
    { name: 'whiskers', kind: 'hair', f: whiskers, lo: [-6, -10.4, 5], hi: [6, -4.4, 10.8], v: 0.14, error: 0.024, paint: snow(0), bones: lipBones, worn: 0 },
    { name: 'sheet', kind: 'paint', f: sheet, lo: [-11, 0.5, -13], hi: [11, 13, 11.5], v: 0.18, error: 0.03, paint: enamel, bones: H },
    { name: 'goldwork', kind: 'metal', f: goldwork, lo: [-12.5, 0.4, -14], hi: [12.5, 15.8, 13], v: 0.15, error: 0.034, paint: gold, bones: H },
    { name: 'stones', kind: 'lens', f: stones, lo: [-11, 1, -13], hi: [11, 11, 12], v: 0.14, error: 0.012, paint: radiant, bones: H, worn: 0 },
    { name: 'casing', kind: 'metal', f: casing, lo: [-7, -3.5, 5], hi: [0.6, 3.8, 11.5], v: 0.12, error: 0.014, paint: iron, bones: H },
    { name: 'ringlet', kind: 'metal', f: join(ringlet, arm), lo: [-9, -3.5, -0.5], hi: [0.6, 5.2, 11.5], v: 0.12, error: 0.014, paint: gold, bones: H },
    { name: 'lens', kind: 'lens', f: lens, lo: [-6, -2.6, 7], hi: [0, 3, 11.5], v: 0.13, error: 0.004, worn: 0, bones: H, paint: (x, y, z) => ({ c: [0.02, 0.09, 0.11], rough: 0.08, metal: 0, glow: 0.5, mask: Math.hypot(x - LENS[0] + 0.26 * (z - LENS[2]), y - LENS[1]) / 1.9 }) },
    { name: 'cloth', kind: 'cloth', f: cloth, lo: [-23, -23.2, -13], hi: [24, -13, 11], v: 0.28, error: 0.04, paint: (x, y, z, n, e) => (lane(x, y) < -2.2 ? grey : robe)(x, y, z, n, e), bones: B },
    { name: 'stole', kind: 'cloth', f: stole, lo: [-16, -23.2, -8], hi: [16, -12.5, 11], v: 0.24, error: 0.035, paint: coat([0.06, 0.17, 0.19], { rough: 0.6, vary: 0.2 }), bones: B },
    { name: 'hem', kind: 'metal', f: hem, lo: [-17, -23.2, -8], hi: [17, -12, 11.5], v: 0.18, error: 0.03, paint: gold, bones: B },
    { name: 'vines', kind: 'metal', f: vines, lo: [-16, -23.2, -3], hi: [16, -12.5, 11.5], v: 0.14, error: 0.045, paint: old, bones: B },
    { name: 'pin', kind: 'metal', f: pin, lo: PIN.map((v) => v - 3.4), hi: PIN.map((v) => v + 3.4), v: 0.14, error: 0.018, paint: gold, bones: B },
    { name: 'pearl', kind: 'lens', f: pearl, lo: PIN.map((v) => v - 2.6), hi: PIN.map((v) => v + 2.6), v: 0.14, error: 0.006, worn: 0, bones: B, paint: (x, y, z) => ({ c: [0.02, 0.09, 0.11], rough: 0.08, metal: 0, glow: 0.5, mask: Math.hypot(x - PIN[0] - FACE[0] * 1.1, y - PIN[1] - FACE[1] * 1.1, z - PIN[2] - FACE[2] * 1.1) / 1.85 }) },
    { name: 'shirt', kind: 'cloth', f: join(shirt.sheet, roll({ at: [0, -16.9, -3.0], radius: 6.3, high: 2.6 })), lo: [-10, -23, -12], hi: [10, -11.5, 7], v: 0.24, error: 0.035, paint: grey, bones: B },
    // The throat behind the beard, which nobody sees but as a shade between beard and shirt.
    { name: 'throat', kind: 'cloth', whole: true, f: limb([0, -8.5, 0.6], [0, -18, -1.8], 4.7, 5.0), lo: [-6, -18, -8], hi: [6, -7, 6], v: 0.6, error: 0.1, paint: coat([0.12, 0.08, 0.065], { rough: 0.8 }), bones: (x, y) => { const k = smooth(-17, -9, y); return { head: 0.7 * k, neck: 0.3 * k, body: 1 - k }; }, worn: 0 },
    { name: 'gown', kind: 'cloth', f: gown.sheet, lo: [-14, -23, -16], hi: [14, -10, 9], v: 0.22, error: 0.03, paint: robe, bones: B },
    { name: 'gownCord', kind: 'metal', f: gown.piping, lo: [-14, -23, -16], hi: [14, -10, 9.5], v: 0.18, error: 0.028, paint: gold, bones: B },
    { name: 'pads', kind: 'cloth', f: pads, lo: [-24, -23.2, -13], hi: [27, -13, 9], v: 0.28, error: 0.035, paint: robe, bones: B },
    { name: 'padRim', kind: 'metal', f: padRim, lo: [-24, -23.2, -13], hi: [27, -13, 9.5], v: 0.2, error: 0.034, paint: gold, bones: B },
    { name: 'padVines', kind: 'metal', f: padVines, lo: [-24, -23.2, -10.5], hi: [27, -13, 8], v: 0.15, error: 0.05, paint: old, bones: B },
  ]),
};
