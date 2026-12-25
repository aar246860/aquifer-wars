/**
 * The rig walker of the numerics for the stage: a foreman in a loader suit, the face behind a welding visor, a drill for
 * the right hand, a claw for the left, two hydraulic booms and a radiator that is refined like a mesh on the back.
 * A hero is made in units of 2.5 cm, so that worn edges, scratches and pores of the busts have the right size on it.
 */
import { box, bump, clamp, disc, ellipsoid, hose, join, lathe, limb, noise, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { coat, only } from './common.mjs';

const orange = coat([0.55, 0.245, 0.055], { rough: 0.52, vary: 0.28, wear: 0.13 }), deep = coat([0.17, 0.165, 0.16], { rough: 0.55, vary: 0.24, wear: 0.24 });
const steel = coat([0.5, 0.49, 0.475], { rough: 0.42, metal: 0.92, vary: 0.24 }), dark = coat([0.2, 0.198, 0.195], { rough: 0.48, metal: 0.86, vary: 0.25 }), chrome = coat([0.72, 0.71, 0.69], { rough: 0.2, metal: 1, vary: 0.08 });
const rubber = coat([0.06, 0.057, 0.055], { rough: 0.62 }), yellow = coat([0.78, 0.5, 0.12], { rough: 0.52, vary: 0.16, wear: 0.16 });
const ember = (glow) => (x, y, z, n, e) => ({ c: [0.4, 0.16, 0.04], rough: 0.2, metal: 0, glow: typeof glow === 'function' ? glow(x, y, z, n, e) : glow });

// ---- how things are put together -----------------------------------------------------------------
/** Something modelled about its own middle, set down at c and turned. */
const put = (f, c, r = [0, 0, 0]) => turned((x, y, z) => f(x - c[0], y - c[1], z - c[2]), c, r);
/** A plate cut from thick steel: corners taken off at 45 degrees. */
const cut = (h, ch, r = 0.14) => (x, y, z) => {
  const a = Math.abs(x) - h[0], b = Math.abs(y) - h[1], c = Math.abs(z) - h[2], k = 0.7071;
  return smax(smax(smax(a, b, r), c, r), Math.max((a + b + ch) * k, (b + c + ch) * k, (a + c + ch) * k), r);
};
/** The same, smaller or larger, about c. */
const sized = (f, c, k) => (x, y, z) => f(c[0] + (x - c[0]) / k, c[1] + (y - c[1]) / k, c[2] + (z - c[2]) / k) * k;
const both = (f) => (x, y, z) => f(Math.abs(x), y, z);
const dents = (x, y, z) => 0.09 * noise(x * 0.22, y * 0.22, z * 0.22);
const cell = (i, j, s) => { const q = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); };
/** Distance to the edge of the square that a place belongs to, when squares split in four `deep` times wherever `fine` asks for it. */
const quad = (u, v, s, deep, fine) => {
  for (let i = 0; i < deep; i++) { const a = (Math.floor(u / s) + 0.5) * s, b = (Math.floor(v / s) + 0.5) * s; if (!fine(a, b, s)) break; s /= 2; }
  const a = u / s - Math.floor(u / s) - 0.5, b = v / s - Math.floor(v / s) - 0.5;
  return { edge: (0.5 - Math.max(Math.abs(a), Math.abs(b))) * s, size: s, id: cell(Math.floor(u / s), Math.floor(v / s), s), far: Math.max(Math.abs(a), Math.abs(b)) * 2 };
};
const some = (share) => (a, b, s) => cell(a, b, s) < share;
const groove = (u, v, s, share = 0.45, w = 0.24, d = 0.24) => d * bump(quad(u + 50, v + 50, s, 2, some(share)).edge, w);
/** A cut plate with the seams of panels on its faces, in its own coordinates, so that they run along its edges. */
const panelled = (h, ch, s, share = 0.4) => { const f = cut(h, ch); return (x, y, z) => f(x, y, z) + (Math.abs(x) / h[0] > Math.abs(z) / h[2] ? groove(z, y, s, share) : groove(x, y, s, share)); };
const bolt = (c, axis, r = 0.42) => disc(c, axis, r, 0.22, 0.08);
/** Hydraulic ram: a thick sleeve, a bright rod, an eye at either end. */
const ram = (a, b, r, share = 0.56) => { const m = a.map((v, i) => v + (b[i] - v) * share); return { sleeve: join(limb(a, m, r), limb(m.map((v, i) => v - (b[i] - a[i]) * 0.04), m, r * 1.22), limb(a, a.map((v, i) => v + (b[i] - v) * 0.05), r * 1.25)), rod: limb(m, b, r * 0.52) }; };

// ---- helmet ----------------------------------------------------------------------------------------
const skull = ellipsoid([0, 0.6, -0.5], [5.2, 5.4, 5.9]), brow = put(cut([4.7, 1.0, 1.7], 0.8), [0, 3.3, 3.6], [0.25, 0, 0]);
const helmet = (x, y, z) => {
  const ax = Math.abs(x);
  let d = smin(skull(x, y, z) + dents(x, y, z), box([5.0, -1.2, -0.6], [1.0, 2.7, 2.9], 0.7)(ax, y, z), 0.8);
  d = smin(d, smax(ellipsoid([0, 2.2, -0.6], [1.5, 5.0, 6.6])(x, y, z), 1.5 - y, 0.3), 0.3);
  d = Math.min(d, brow(x, y, z));
  d += 0.16 * bump(ax - 2.7, 0.16) * smooth(2, 3, y) + 0.14 * bump(y - 2.0, 0.14);
  return smax(d, -Math.max(slab(x, y, 0, -1.6, 4.1, 3.6, 0.8), 1.2 - z), 0.22);
};
/** The visor is a shield, bent round the face, with a slit to look through and a mesh that is finer about it. */
const shield = (x, y, z) => Math.hypot(x * 0.8, (z + 1.6) * 0.86) - 5.55 + 0.05 * (y + 1.2) ** 2;
const SLIT = 0.35, inSlit = (x, y) => slab(Math.abs(x), y + 0.06 * Math.abs(x), 1.9, SLIT, 1.45, 0.42, 0.2);
const visor = (x, y, z) => {
  const s = shield(x, y, z), mesh = quad(x + 40, y + 41.2, 1.8, 2, (a, b, q) => Math.hypot(a - 40, (b - 41.6) * 1.4) < q * 1.6);
  const d = smax(smax(Math.abs(s) - 0.42 + 0.1 * bump(mesh.edge, 0.09), slab(x, y, 0, -1.7, 3.9, 3.7, 1.3), 0.2), 0.5 - z, 0.2);
  return smax(d, -Math.max(inSlit(x, y), -1.5 - z), 0.12);
};
const slit = (x, y, z) => Math.max(shield(x, y, z) + 0.28, -(shield(x, y, z) + 1.3), inSlit(x, y) - 0.25, 1 - z);
const cans = (x, y, z) => { const ax = Math.abs(x); return Math.min(disc([5.9, -1.4, -0.6], [1, 0, 0.1], 1.9, 0.75, 0.25)(ax, y, z) + 0.12 * bump(Math.hypot(y + 1.4, z + 0.6) - 1.2, 0.16), disc([6.7, -1.4, -0.7], [1, 0, 0.1], 0.8, 0.4, 0.15)(ax, y, z), disc([2.4, -5.0, 4.3], [0.35, -0.2, 1], 1.15, 1.0, 0.25)(ax, y, z)); };
const snout = (x, y, z) => Math.min(put(cut([1.5, 1.1, 1.1], 0.5), [0, -4.9, 4.4], [0.2, 0, 0])(x, y, z) + 0.12 * Math.abs(Math.sin(y * 3.6)), limb([2.4, -5.4, 3.6], [4.6, -8.2, 1.5], 0.62)(Math.abs(x), y, z));

// ---- trunk -----------------------------------------------------------------------------------------
const chest = (x, y, z) => {
  const ax = Math.abs(x), a = put(panelled([5.2, 5.2, 2.4], 1.7, 3.6), [5.4, -13.2, 4.8], [-0.16, 0.34, 0])(ax, y, z);
  return a + dents(x, y, z);
};
const keel = put(cut([1.9, 4.6, 2.2], 0.9), [0, -14.4, 6.6], [-0.1, 0, 0]);
const core = join(cut([10.6, 6.6, 5.6], 2.6), put(cut([8.2, 3, 4.6], 1.4), [0, 7.2, -1.6]));
const frame = (x, y, z) => core(x, y + 13.6, z) + 0.25 * bump(((y + 60) % 2.1) - 1.05, 0.22);
const GAUGE = [0, -12.6, 8.9], toGauge = lathe(GAUGE, [0, 0.12, 1], (a, o) => Math.hypot(a, o)), gaugeRim = lathe(GAUGE, [0, 0.12, 1], (a, o) => Math.min(Math.hypot(a, o - 1.75) - 0.36, slab(a, o, -0.6, 0, 0.7, 1.9, 0.2)));
const gauge = lathe(GAUGE, [0, 0.12, 1], (a, o) => slab(a + 0.05 * o * o, o, 0.12, 0, 0.3, 1.5, 0.12));
const collar = (x, y, z) => {
  const r = Math.hypot(x * 0.86, z + 0.9), h = -5.6 + 3.4 * smooth(2.5, -4.5, z) + 0.7 * smooth(3, 7, Math.abs(x)), s = r - 7.4 - 0.12 * (y + 7);
  return smax(smax(Math.abs(s) - 0.75 + 0.14 * bump(y - h + 1.5, 0.16), y - h, 0.35), -(y + 10.5), 0.3);
};
const belly = (x, y, z) => ellipsoid([0, -24, -0.4], [9.0, 9.0, 6.0])(x, y, z) - 0.28 * Math.pow(Math.abs(Math.sin(y * 1.7)), 0.6);
const abs = (x, y, z) => { let d = 9; for (const [k, y0] of [[0, -20.9], [1, -24.0], [2, -27.1]]) d = Math.min(d, put(cut([5.6 - 0.35 * k, 1.42, 1.3], 0.6), [0, y0, 5.9 - 0.15 * k], [0.1 * (k - 1), 0, 0])(x, y, z)); for (const [y0, w] of [[-21.6, 9.4], [-25.4, 9.0]]) d = Math.min(d, put(cut([1.5, 1.8, 3.6], 0.7), [w, y0, 0.6], [0, -0.25, 0.06])(Math.abs(x), y, z)); return d + dents(x, y, z); };
const hips = (x, y, z) => { const ax = Math.abs(x); return Math.min(put(cut([9.4, 3.0, 5.8], 1.8), [0, -31.4, 0])(x, y, z), put(cut([3.0, 4.6, 1.2], 1.1), [0, -34.6, 5.9], [0.14, 0, 0])(x, y, z), put(cut([2.6, 5.0, 4.6], 1.3), [11.4, -34.0, 0.2], [0, 0, 0.2])(ax, y, z)) + dents(x, y, z) + 0.14 * bump(y + 30.4, 0.14); };
const buckle = (x, y, z) => put(cut([2.4, 1.2, 0.6], 0.4), [0, -31.4, 7.0])(x, y, z);
const thigh = (x, y, z) => { const ax = Math.abs(x); return limb([6.0, -33, 0], [7.8, -47, 0.8], 5.0, 4.6)(ax, y, z) + 0.18 * Math.abs(Math.sin(y * 2)); };
const cuisse = (x, y, z) => { const ax = Math.abs(x); return Math.min(put(panelled([4.4, 5.8, 1.9], 1.5, 4.2, 0.35), [7.4, -41.6, 5.0], [-0.05, 0.12, 0.12])(ax, y, z), put(panelled([1.5, 5.4, 4.2], 1.1, 4.2, 0.35), [12.6, -43, 0.2], [0, 0, 0.14])(ax, y, z)) + dents(x, y, z); };
const pipes = both(join(hose([[6.6, -19.4, 6.4], [8.6, -23, 6.6], [8.4, -27, 5.6], [6.8, -30, 4.2]], 0.72, 0.8, 0.12), hose([[10.4, -18.6, -1.6], [12.4, -23.5, -1.6], [11.2, -29, -1.6]], 1.0, 1.1, 0.16)));
const vents = both((x, y, z) => Math.max(put(cut([1.7, 2.4, 0.6], 0.3), [7.6, -15.2, 7.2], [-0.16, 0.34, 0])(x, y, z), 0.1 - Math.abs(((y + 60) % 1.0) - 0.5) + 0.12));
const embers = both((x, y, z) => put(cut([1.5, 2.2, 0.35], 0.2), [7.55, -15.2, 7.1], [-0.16, 0.34, 0])(x, y, z));

// ---- shoulders -------------------------------------------------------------------------------------
const PAD = [16.2, -7.6, -0.4], TILT = [0, 0, 0.2];
/** Left and right are not the same: the right one carries the warning stripes. */
const body = (x, y, z) => smax(ellipsoid([0, -2.0, 0], [10.6, 10.4, 10.2])(x, y, z), cut([8.4, 6.9, 8.2], 3.9)(x, y, z), 0.4);
const hollow = (x, y, z) => smax(smax(body(x, y, z) + dents(x, y, z), -(body(x, y, z) + 1.1), 0.2), -(y + 4.7 - 0.12 * x), 0.3);
const onPad = (f) => both(put(f, PAD, TILT));
const pads = onPad((x, y, z) => hollow(x, y, z) + groove(z, x + 0.4 * y, 6.4, 0.25, 0.26, 0.26) * smooth(-3.5, -2, y));
const padRim = onPad((x, y, z) => { const b = body(x, y, z), e = y + 4.4 - 0.12 * x; return smax(smax(b - 0.5, -(b + 1.0), 0.2), Math.abs(e) - 0.75, 0.2); });
const padFin = onPad((x, y, z) => Math.min(smax(body(x, y, z) - 0.7, Math.max(Math.abs(z) - 1.3, -y - 1), 0.25), put(cut([0.8, 2.8, 2.6], 0.7), [8.4, 0.2, 0])(x, y, z)));
const stripes = put((x, y, z) => { const b = body(x, y, z) + dents(x, y, z); return smax(smax(b - 0.3, -(b + 0.2), 0.1), Math.max(slab(x, y, 0.2, -1.6, 5.2, 1.6, 0.4), 2.5 - z), 0.14); }, [-PAD[0], PAD[1], PAD[2]], [0, 0, -0.2]);
const padBolts = onPad(join(bolt([5.2, 3.6, 5.4], [0.5, 0.5, 0.7], 0.6), bolt([-3.8, 3.8, 5.6], [-0.3, 0.5, 0.8], 0.6), bolt([5.6, 3.4, -4.6], [0.5, 0.5, -0.7], 0.6)));
const joint = both((x, y, z) => Math.min(ellipsoid([14.2, -10.2, 0], [4.6, 4.2, 4.2])(x, y, z), limb([9, -9.6, 0], [15, -9.8, 0], 3.0)(x, y, z)));

// ---- arms ------------------------------------------------------------------------------------------
const L = { shoulder: [16.0, -10.5, 0], elbow: [19.6, -20.4, 0.4] }, WRIST = [18.6, -29.6, 5.6];
const upper = both((x, y, z) => limb(L.shoulder, L.elbow, 2.6, 2.3)(x, y, z) + 0.18 * Math.abs(Math.sin(y * 2.2)));
const sleeve = both((x, y, z) => put(panelled([3.1, 3.7, 3.2], 1.2, 3.4), [18.3, -15.8, 0.3], [0, 0, 0.3])(x, y, z) + dents(x, y, z));
const elbow = both(join(disc([19.8, -20.4, 0.4], [1, 0, 0], 2.5, 2.9, 0.4), disc([19.8, -20.4, 0.4], [1, 0, 0], 1.2, 3.4, 0.25)));
const rams = [ram([14.6, -13.4, 4.0], [18.2, -25.2, 5.6], 0.85), ram([21.6, -13.0, -2.6], [21.4, -24.6, -0.4], 0.8)];
/** Left: a gauntlet with a claw of three. */
const gauntlet = (x, y, z) => put(panelled([3.5, 4.9, 3.5], 1.4, 3.6), [19.1, -26.0, 3.3], [-0.52, 0, 0.08])(x, y, z) + dents(x, y, z);
const cuff = join(disc([18.8, -30.0, 5.7], [-0.1, -0.86, 0.5], 3.0, 0.9, 0.3), disc([19.4, -22.2, 1.2], [-0.1, -0.86, 0.5], 3.1, 0.6, 0.3));
const PALM = [18.4, -32.2, 7.0], palm = join(ellipsoid(PALM, [2.4, 2.2, 2.4]), disc([18.6, -31.2, 6.4], [-0.1, -0.86, 0.5], 1.9, 1.2, 0.3));
const finger = (s) => { const [x, y, z] = PALM, a = [x + 2.4 * s, y - 0.4, z + 0.4], b = [x + 4.0 * s, y - 3.2, z + 2.0], c = [x + 1.2 * s, y - 7.0, z + 4.2]; const f = join(limb(a, b, 1.15, 1.0), limb(b, c, 1.0, 0.36)); return (px, py, pz) => smax(f(px, py, pz), Math.abs(pz - z - 0.4 - (y - py) * 0.52) - 0.95, 0.2); };
/** Right: the drill. It stands straight down, so that it can turn about its own axis. */
const D = [-19.8, 0, 2.4], round = (profile) => lathe([D[0], 0, D[2]], [0, 1, 0], profile);
const housing = (x, y, z) => { const px = x - D[0], pz = z - D[2]; return Math.min(panelled([3.9, 3.6, 3.9], 1.7, 3.4)(px, y + 25.6, pz) + dents(x, y, z), cut([1.2, 2.6, 1.3], 0.5)(px + 4.4, y + 25.2, pz)); };
const chuck = round((a, o, w) => Math.min(slab(a, o, -30.0, 0, 1.0, 3.5, 0.3) + 0.22 * bump(((w + 7) % 0.785) - 0.39, 0.16), slab(a, o, -22.0, 0, 0.7, 3.2, 0.3), slab(a, o, -31.4, 0, 0.8, 2.6, 0.2)));
const bit = round((a, o, w) => {
  const k = clamp((-32 - a) / 9.4), r = 2.7 * Math.pow(1 - k, 0.72) + 0.12, turn = ((w + a * 1.5) / (Math.PI * 2)) * 3, f = turn - Math.floor(turn), tooth = 0.62 * smooth(0, 0.62, f) * smooth(1, 0.86, f) * (1 - 0.6 * k);
  return smax((o - r - tooth) * 0.62, Math.max(a + 31.8, -41.4 - a), 0.2);
});

// ---- back ------------------------------------------------------------------------------------------
const pack = (x, y, z) => Math.min(put(cut([8.4, 8.2, 3.2], 1.8), [0, -9.4, -8.2])(x, y, z) + groove(x, y, 4, 0.4), both(limb([5.2, -17, -9], [5.2, -4, -9], 2.3))(x, y, z));
/** The radiator: squares that grow finer towards the hottest place. */
const RAD = [0, 7.2, -9.0], RT = [-0.12, 0, 0], HOT = [2.2, 1.4], hot = (a, b, s) => Math.max(Math.abs(a - HOT[0]), Math.abs(b - HOT[1])) < s * 1.45;
const field = (x, y) => quad(x, y, 5.6, 2, hot);
const outline = (x, y) => Math.max(slab(x, y, 0, 0, 11.2, 8.4, 0.2), (Math.abs(x) + Math.abs(y) - 16.2) * 0.7071);
const radiator = put((x, y, z) => { const q = field(x, y), hole = Math.max(0.24 - q.edge, outline(x, y) + 0.7), f = smax(Math.abs(z) - 0.85, outline(x, y), 0.2); return smax(f, -Math.max(hole, 0.1 - z), 0.08); }, RAD, RT);
const cells = put((x, y, z) => Math.max(Math.abs(z + 0.05) - 0.3, outline(x, y) + 0.4), RAD, RT);
const heat = (x, y) => { const u = x - RAD[0], v = y - RAD[1], q = field(u, v), d = Math.hypot(u - HOT[0], v - HOT[1]); return clamp(1.05 * Math.exp(-((d / 5.6) ** 2)) + 0.16 + 0.2 * (q.id - 0.5), 0.05); };
const struts = both(join(limb([5.0, -2, -8.6], [6.8, 3, -9.6], 0.9), limb([2.4, -2, -9.4], [2.4, 2, -9.8], 0.7)));

/** Booms: from the pack up over the shoulders, then forward. */
const boom = (s, a, b, c) => {
  const m = (p) => [p[0] * s, p[1], p[2]], A = m(a), B = m(b), C = m(c), low = ram([A[0] + 1.6 * s, A[1] + 1, A[2] - 1.4], [B[0] - 0.6 * s, B[1] - 3.4, B[2] - 1.2], 0.72), high = ram([B[0] - 0.4 * s, B[1] - 3.6, B[2] + 0.6], [(B[0] + C[0] * 2) / 3, (B[1] + C[1] * 2) / 3 - 0.8, (B[2] + C[2] * 2) / 3], 0.55);
  const girder = (p, q, r0, r1) => { const f = limb(p, q, r0, r1), l = Math.hypot(...p.map((v, i) => q[i] - v)); return (x, y, z) => { const t = p.reduce((n, v, i) => n + ([x, y, z][i] - v) * (q[i] - v), 0) / l; return smax(f(x, y, z), Math.abs(x - (p[0] + ((q[0] - p[0]) * t) / l)) - r0 * 0.62, 0.2) + 0.22 * bump(((t + 20) % 2.6) - 1.3, 0.5); }; };
  return { A, B, C, lower: girder(A, B, 1.7, 1.3), upper: girder(B, C, 1.35, 1.0), pins: join(...[A, B].map((p, i) => disc(p, [1, 0, 0], 1.9 - 0.2 * i, 1.7, 0.3)), disc(C, [1, 0, 0], 1.3, 1.4, 0.25)), low, high };
};
const left = boom(1, [8.6, -3.6, -9.4], [16.6, 8.6, -10.6], [19.4, 13.6, -1.2]), right = boom(-1, [8.6, -3.6, -9.4], [17.4, 9.6, -10.8], [21.6, 11.0, -0.6]);
const [lx, ly, lz] = left.C, [rx, ry, rz] = right.C;
/** Three work lamps on the left, a clamp for casing on the right. */
const LAMPS = [[lx - 2.5, ly - 0.4, lz + 2.2], [lx + 0.6, ly + 0.9, lz + 2.4], [lx + 3.5, ly - 0.7, lz + 1.8]], AIM = [-0.12, -0.2, 1];
const bank = join(...LAMPS.map((c) => lathe(c, AIM, (a, o) => smax(slab(a, o, -0.3, 0, 1.5, 1.62, 0.35), -slab(a, o, 1.6, 0, 1.0, 1.25, 0.1), 0.1))), limb([lx - 2.6, ly - 0.4, lz + 0.8], [lx + 3.4, ly - 0.6, lz + 0.8], 0.6));
const glass = join(...LAMPS.map((c) => lathe(c, AIM, (a, o) => slab(a, o, 0.55, 0, 0.25, 1.34, 0.1))));
const nearest = (x, y, z) => Math.min(...LAMPS.map((c) => Math.hypot(x - c[0], y - c[1], z - c[2] - 0.5)));
const jaw = (x, y, z) => { const px = x - rx, py = y - ry + 0.6, pz = z - rz - 3.9, r = Math.hypot(py, pz), a = Math.atan2(py, pz); return Math.min(smax(smax(Math.abs(r - 2.7) - 0.75 + 0.18 * Math.abs(Math.sin(a * 9)) * (r < 2.7 ? 1 : 0), Math.abs(px) - 1.1, 0.25), 0.75 - Math.abs(a - 0.1), 0.3), cut([1.4, 1.2, 1.4], 0.5)(px, py - 0.4, pz + 3.2)); };
const cables = join(hose([[7.4, -4, -10.8], [13, 3, -13.4], [17.6, 8, -13.0], [18.4, 11.2, -9], [19.6, 13.4, -2.4]], 0.42, 0.9, 0.08), hose([[-7.4, -4, -10.8], [-13.6, 3.4, -13.4], [-18.4, 9, -13.0], [-20, 12, -8.4], [-21.4, 11.6, -2]], 0.42, 0.9, 0.08), hose([[4.5, -7.4, -5.4], [9.4, -4.2, -5.6], [12.6, -6.4, -6.4], [15, -11, -4.6]], 0.8, 1.0, 0.14), hose([[-4.5, -7.4, -5.4], [-9.4, -4.2, -5.6], [-12.6, -6.4, -6.4], [-15, -11, -4.6]], 0.8, 1.0, 0.14));

// ---- how it moves ----------------------------------------------------------------------------------
const bones = [
  ['hips', null, [0, -31, 0]], ['chest', 'hips', [0, -23, 0]], ['head', 'chest', [0, -5, -1]],
  ['armL', 'chest', [15, -10, 0]], ['foreL', 'armL', [19.8, -20.4, 0.4]], ['clawA', 'foreL', [20.6, -32.4, 7.2]], ['clawB', 'foreL', [16.2, -32.4, 7.2]],
  ['armR', 'chest', [-15, -10, 0]], ['foreR', 'armR', [-19.8, -20.4, 0.4]], ['drill', 'foreR', [D[0], -30, D[2]]],
  ['boomL', 'chest', left.A], ['jibL', 'boomL', left.B], ['bank', 'jibL', left.C], ['boomR', 'chest', right.A], ['jibR', 'boomR', right.B], ['jaw', 'jibR', right.C],
];
const sided = (name) => (x) => ({ [name + (x > 0 ? 'L' : 'R')]: 1 });
const H = only('head'), C = only('chest'), P = only('hips'), arm = sided('arm'), fore = sided('fore');
/** The trunk bends between hips and chest. */
const bend = (x, y) => { const k = smooth(-29, -20, y); return { hips: 1 - k, chest: k }; };
/** A ram hangs on both halves of an arm; it stretches in between. */
const armRam = (x, y, z) => { const s = x > 0 ? 'L' : 'R', k = smooth(-16, -23, y); return { [`arm${s}`]: 1 - k, [`fore${s}`]: k }; };
const cable = (x, y) => { const s = x > 0 ? 'L' : 'R', a = smooth(-3, 3, y), b = smooth(8.5, 10.5, y); return Math.abs(x) < 7 ? { chest: 1 } : y < -4 ? { chest: 1 } : { chest: 1 - a, [`boom${s}`]: a * (1 - b), [`jib${s}`]: a * b }; };
const span = (fs, lo, hi, more) => ({ f: join(...fs), lo, hi, ...more });
const boomParts = (s, b, lo, hi) => [
  { name: `boom${s}`, kind: 'paint', f: b.lower, lo, hi, v: 0.24, error: 0.03, paint: orange, bones: only(`boom${s}`) },
  { name: `jib${s}`, kind: 'paint', f: b.upper, lo, hi, v: 0.22, error: 0.028, paint: orange, bones: only(`jib${s}`) },
  { name: `pins${s}`, kind: 'metal', f: b.pins, lo, hi, v: 0.22, error: 0.028, paint: dark, bones: (x, y, z) => ({ [Math.hypot(x - b.A[0], y - b.A[1], z - b.A[2]) < 4 ? `boom${s}` : `jib${s}`]: 1 }) },
  { name: `lowSleeve${s}`, kind: 'metal', f: b.low.sleeve, lo, hi, v: 0.2, error: 0.03, paint: dark, bones: only(`boom${s}`) },
  { name: `lowRod${s}`, kind: 'metal', f: b.low.rod, lo, hi, v: 0.18, error: 0.03, paint: chrome, worn: 0, bones: only(`boom${s}`) },
  { name: `highSleeve${s}`, kind: 'metal', f: b.high.sleeve, lo, hi, v: 0.18, error: 0.03, paint: dark, bones: only(`jib${s}`) },
  { name: `highRod${s}`, kind: 'metal', f: b.high.rod, lo, hi, v: 0.16, error: 0.03, paint: chrome, worn: 0, bones: only(`jib${s}`) },
];

/** A small head deep in the collar makes the machine around it large. */
const small = (f) => sized(f, [0, -5.2, 0.6], 0.8);
export default {
  hero: true,
  bones,
  parts: [
    { name: 'helmet', kind: 'paint', f: small(helmet), lo: [-7, -6, -8], hi: [7, 7.5, 7], v: 0.17, error: 0.018, paint: orange, bones: H },
    { name: 'visor', kind: 'metal', f: small(visor), lo: [-5, -6.5, 0], hi: [5, 3, 6.5], v: 0.12, error: 0.016, exact: true, paint: dark, bones: H },
    { name: 'slit', kind: 'tube', f: small(slit), lo: [-4.5, -1.2, 1], hi: [4.5, 1.8, 6], v: 0.13, error: 0.02, worn: 0, paint: ember(1), bones: H },
    { name: 'cans', kind: 'metal', f: small(cans), lo: [-8, -7, -4], hi: [8, 1.5, 6.5], v: 0.17, error: 0.02, paint: steel, bones: H },
    { name: 'snout', kind: 'leather', f: small(snout), lo: [-6, -9.5, 0], hi: [6, -3, 7], v: 0.17, error: 0.022, paint: rubber, bones: (x, y) => { const k = smooth(-8, -5.5, y); return { head: k, chest: 1 - k }; } },
    { name: 'collar', kind: 'metal', f: collar, lo: [-11, -11, -11], hi: [11, -1, 9], v: 0.22, error: 0.028, paint: steel, bones: C },
    { name: 'frame', kind: 'metal', f: frame, lo: [-11.5, -21, -7.5], hi: [11.5, -2.5, 6.5], v: 0.26, error: 0.035, paint: dark, bones: C },
    { name: 'chest', kind: 'paint', f: chest, lo: [-13, -20, 0], hi: [13, -6.5, 10], v: 0.2, error: 0.024, paint: orange, bones: C },
    { name: 'keel', kind: 'metal', f: (x, y, z) => Math.min(keel(x, y, z), vents(x, y, z)), lo: [-11, -20, 3], hi: [11, -9, 10], v: 0.18, error: 0.022, paint: steel, bones: C },
    { name: 'embers', kind: 'heat', f: embers, lo: [-11, -18.5, 4], hi: [11, -12, 9.5], v: 0.2, error: 0.03, worn: 0, paint: ember(0.55), bones: C },
    { name: 'gaugeRim', kind: 'metal', f: gaugeRim, lo: [-2.6, -15, 7], hi: [2.6, -10, 10.5], v: 0.14, error: 0.016, exact: true, paint: steel, bones: C },
    { name: 'gauge', kind: 'lens', f: gauge, lo: [-1.8, -14.4, 8], hi: [1.8, -10.8, 10], v: 0.12, error: 0.012, exact: true, worn: 0, paint: (x, y, z) => ({ c: [0.03, 0.02, 0.01], rough: 0.08, metal: 0, glow: 0, mask: clamp(toGauge(x, y, z) / 1.6) }), bones: C },
    { name: 'belly', kind: 'leather', f: belly, lo: [-10, -33, -7.5], hi: [10, -15, 7], v: 0.26, error: 0.035, paint: rubber, bones: bend },
    { name: 'abs', kind: 'paint', f: abs, lo: [-12, -29.5, -4], hi: [12, -18.5, 8.5], v: 0.2, error: 0.025, paint: deep, bones: bend },
    { name: 'pipes', kind: 'leather', f: pipes, lo: [-14, -31, -4], hi: [14, -17, 8.5], v: 0.2, error: 0.03, paint: rubber, bones: bend },
    { name: 'hips', kind: 'paint', f: hips, lo: [-16, -40.5, -6.5], hi: [16, -27.5, 8], v: 0.24, error: 0.03, paint: orange, bones: P },
    { name: 'buckle', kind: 'paint', f: buckle, lo: [-3.2, -33.4, 5.5], hi: [3.2, -29.6, 8.2], v: 0.16, error: 0.02, paint: (x, y, z, n, e) => ({ ...yellow(x, y, z, n, e), mask: 0.05 + 0.55 * clamp((x + 2.4 + (y + 32.6) * 0.8) / 7) }), bones: P },
    { name: 'thigh', kind: 'leather', f: thigh, lo: [-14, -47, -6], hi: [14, -30, 7], v: 0.3, error: 0.04, paint: rubber, bones: P },
    { name: 'cuisse', kind: 'paint', f: cuisse, lo: [-16, -47, -5], hi: [16, -35, 8.5], v: 0.24, error: 0.03, paint: orange, bones: P },
    { name: 'joint', kind: 'metal', f: joint, lo: [-19.5, -15, -5], hi: [19.5, -5.5, 5], v: 0.3, error: 0.04, paint: dark, bones: C },
    { name: 'pads', kind: 'paint', f: pads, lo: [-27.5, -16, -10], hi: [27.5, 1.8, 10], v: 0.23, error: 0.024, paint: orange, bones: arm },
    { name: 'padRim', kind: 'metal', f: padRim, lo: [-27.5, -16, -10], hi: [27.5, -6, 10], v: 0.22, error: 0.026, paint: steel, bones: arm },
    { name: 'padFin', kind: 'metal', f: padFin, lo: [-28, -13, -4], hi: [28, 2.4, 4], v: 0.22, error: 0.026, paint: dark, bones: arm },
    { name: 'padBolts', kind: 'metal', f: padBolts, lo: [-25, -7, -8], hi: [25, 0.5, 8], v: 0.16, error: 0.02, paint: steel, bones: arm },
    { name: 'stripes', kind: 'paint', f: stripes, lo: [-25, -13, 1], hi: [-8, -3, 10], v: 0.18, error: 0.022, paint: (x, y, z, n, e) => ({ ...yellow(x, y, z, n, e), mask: 0.05 + 0.75 * clamp((x + 23 + (y + 12) * 0.7) / 15) }), bones: arm },
    { name: 'upper', kind: 'leather', f: upper, lo: [-23, -23, -4], hi: [23, -8, 4], v: 0.3, error: 0.045, paint: rubber, bones: arm },
    { name: 'sleeve', kind: 'paint', f: sleeve, lo: [-24, -21, -4.5], hi: [24, -10, 5], v: 0.23, error: 0.028, paint: deep, bones: arm },
    { name: 'elbow', kind: 'metal', f: elbow, lo: [-24, -24, -3], hi: [24, -17, 4], v: 0.22, error: 0.026, paint: steel, bones: fore },
    { name: 'ramSleeves', kind: 'metal', f: both(join(...rams.map((r) => r.sleeve))), lo: [-24, -23, -5], hi: [24, -11, 7], v: 0.19, error: 0.026, paint: dark, bones: armRam },
    { name: 'ramRods', kind: 'metal', f: both(join(...rams.map((r) => r.rod))), lo: [-24, -27, -4], hi: [24, -17, 7], v: 0.16, error: 0.026, paint: chrome, worn: 0, bones: armRam },
    { name: 'gauntlet', kind: 'paint', f: gauntlet, lo: [13, -33, -3], hi: [24, -19, 10], v: 0.21, error: 0.026, paint: orange, bones: only('foreL') },
    { name: 'cuff', kind: 'metal', f: join(cuff, palm), lo: [13, -36, -3], hi: [24, -19, 11], v: 0.21, error: 0.028, paint: dark, bones: only('foreL') },
    { name: 'clawA', kind: 'metal', f: finger(1), lo: [18.5, -41, 4], hi: [24.5, -30, 14], v: 0.17, error: 0.022, paint: steel, bones: only('clawA') },
    { name: 'clawB', kind: 'metal', f: finger(-1), lo: [12.5, -41, 4], hi: [18.3, -30, 14], v: 0.17, error: 0.022, paint: steel, bones: only('clawB') },
    { name: 'housing', kind: 'paint', f: housing, lo: [-26, -30, -3], hi: [-15, -21, 7], v: 0.21, error: 0.026, paint: orange, bones: only('foreR') },
    { name: 'chuck', kind: 'metal', f: chuck, lo: [-24, -33, -2], hi: [-15.5, -20.5, 7], v: 0.19, error: 0.024, paint: dark, bones: (x, y) => ({ [y < -28.6 ? 'drill' : 'foreR']: 1 }) },
    { name: 'bit', kind: 'metal', f: bit, lo: [-24, -42, -2], hi: [-15.5, -31, 7], v: 0.15, error: 0.016, paint: steel, bones: only('drill') },
    { name: 'pack', kind: 'metal', f: pack, lo: [-10, -20, -13], hi: [10, 0, -4], v: 0.32, error: 0.05, paint: dark, bones: C },
    { name: 'radiator', kind: 'metal', f: radiator, lo: [-12, -2, -12], hi: [12, 17, -6], v: 0.15, error: 0.02, paint: dark, bones: C },
    { name: 'cells', kind: 'heat', f: cells, lo: [-12, -2, -12], hi: [12, 17, -6], v: 0.2, error: 0.006, worn: 0, paint: ember((x, y) => heat(x, y)), bones: C },
    span([struts], [-9, -4, -12], [9, 5, -6], { name: 'struts', kind: 'metal', v: 0.24, error: 0.04, paint: dark, bones: C }),
    ...boomParts('L', left, [5, -7, -15], [22, 16, 2]), ...boomParts('R', right, [-24, -7, -15], [-5, 14, 2]),
    { name: 'bank', kind: 'metal', f: bank, lo: [14, 9, -3], hi: [26, 17, 5], v: 0.18, error: 0.024, exact: true, paint: dark, bones: only('bank') },
    { name: 'glass', kind: 'lens', f: glass, lo: [14, 9, -2], hi: [26, 17, 5], v: 0.13, error: 0.012, exact: true, worn: 0, paint: (x, y, z) => ({ c: [0.03, 0.02, 0.01], rough: 0.08, metal: 0, glow: 0, mask: clamp(nearest(x, y, z) / 1.5) }), bones: only('bank') },
    { name: 'jaw', kind: 'metal', f: jaw, lo: [-24, 6, -2], hi: [-19, 15, 8], v: 0.18, error: 0.024, paint: steel, bones: only('jaw') },
    { name: 'cables', kind: 'leather', f: cables, lo: [-23, -12, -15], hi: [23, 15, -1], v: 0.2, error: 0.034, paint: rubber, bones: cable },
  ],
};
