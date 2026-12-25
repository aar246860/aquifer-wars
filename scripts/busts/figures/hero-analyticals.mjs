/**
 * The well warden of the analyticals for the stage: heavy diving armour in teal enamel and brass, the face behind the port of
 * the helmet, a shield turned to the shape of a drawdown cone, a standpipe for a staff, and an armillary with a column of water behind.
 * Units of 2.5 cm, as for the other heroes.
 */
import { box, bump, clamp, disc, ellipsoid, hose, join, lathe, limb, ring, slab, smax, smin, smooth, turned } from '../sdf.mjs';
import { coat, only } from './common.mjs';
import { both, cut, dents, put, sized } from './rig.mjs';

const teal = coat([0.06, 0.19, 0.225], { rough: 0.38, vary: 0.3, wear: 0.2 }), deep = coat([0.036, 0.085, 0.105], { rough: 0.44, vary: 0.28, wear: 0.2 });
const brass = coat([0.78, 0.55, 0.27], { rough: 0.3, metal: 1, vary: 0.2 }), iron = coat([0.24, 0.24, 0.25], { rough: 0.44, metal: 0.95, vary: 0.22 });
const hide = coat([0.15, 0.095, 0.06], { rough: 0.55, vary: 0.24 }), rubber = coat([0.05, 0.052, 0.058], { rough: 0.6 }), canvas = coat([0.07, 0.08, 0.09], { rough: 0.86, vary: 0.2 });
const water = (glow) => (x, y, z, n, e) => ({ c: [0.02, 0.12, 0.15], rough: 0.08, metal: 0, glow: typeof glow === 'function' ? glow(x, y, z, n, e) : glow });
/** Glass over a lamp: rings about c, r wide. */
const lens = (c, r) => (x, y, z) => ({ c: [0.02, 0.08, 0.1], rough: 0.08, metal: 0, glow: 0, mask: clamp(Math.hypot(x - c[0], y - c[1], z - c[2]) / r) });
/** Studs evenly around an axis. */
const studs = (c, axis, R, n, r) => lathe(c, axis, (a, o, w) => { const s = (Math.PI * 2) / n, v = ((w % s) + s) % s - s / 2; return Math.hypot(a, o * Math.cos(v) - R, o * Math.sin(v)) - r; });

// ---- helmet: a copper diving helmet, wide port in front, one at each side ----------------------------
const HEAD = [0, 0.7, -0.6], ball = ellipsoid(HEAD, [6.4, 6.6, 6.7]);
const PORT = [0, -0.2, 4.4], AHEAD = [0, 0.02, 1], SIDE = [5.4, 0.2, -0.4];
const inPort = lathe(PORT, AHEAD, (a, o) => Math.max(o - 4.0, -a - 1)), inSide = lathe(SIDE, [1, 0, 0.12], (a, o) => Math.max(o - 2.3, -a - 1));
/** Straps of brass over the ball: one over the crown, two beside it, one about the brow. */
const straps = (x, y, z) => { const ax = Math.abs(x); return Math.min(ax - 0.75, Math.max(Math.abs(ax - 3.9 - 0.02 * z) - 0.38, 2.2 - y), Math.max(Math.abs(y - 4.1 + 0.06 * z) - 0.42, -z - 8)); };
const helmet = (x, y, z) => {
  const s = ball(x, y, z), ax = Math.abs(x);
  let d = smax(s + dents(x, y, z), -(s + 0.8), 0.2);
  d += 0.1 * bump(straps(x, y, z), 0.3);
  return smax(smax(d, -Math.min(inPort(x, y, z), inSide(ax, y, z)), 0.25), -(y + 5.0), 0.3);
};
const strap = (x, y, z) => { const s = ball(x, y, z); return smax(smax(smax(Math.abs(s - 0.1) - 0.2, straps(x, y, z), 0.12), -Math.min(inPort(x, y, z), inSide(Math.abs(x), y, z)), 0.12), -(y + 5), 0.2); };
const portRim = lathe(PORT, AHEAD, (a, o) => Math.min(slab(a, o, 0.5, 4.15, 1.5, 0.62, 0.25), Math.hypot(a - 1.9, o - 4.2) - 0.62, Math.hypot(a - 0.1, o - 4.85) - 0.42));
const sideRim = lathe(SIDE, [1, 0, 0.12], (a, o) => Math.min(slab(a, o, 0.5, 2.5, 1.1, 0.5, 0.2), Math.hypot(a - 1.5, o - 2.5) - 0.46));
/** The hood over the port, drawn down in the middle like a brow. */
const hood = lathe(PORT, AHEAD, (a, o) => Math.max(Math.abs(o - 4.6 - 0.12 * a) - 0.5, Math.abs(a - 3.1) - 2.2)), brow = (x, y, z) => smax(hood(x, y, z), 1.0 + 0.42 * Math.abs(x) - (y + 0.2), 0.2);
/** A grille in front of the side ports. */
const sideBars = put((x, y, z) => { const p = Math.min(Math.hypot(x - 1.6, z) - 0.24, Math.hypot(x - 1.6, y) - 0.24); return Math.max(p, Math.hypot(y, z) - 2.5); }, SIDE, [0, -0.12, 0]);
const pane = join(lathe(PORT, AHEAD, (a, o) => slab(a + 0.05 * o * o, o, 0.75, 0, 0.3, 3.8, 0.1)), (x, y, z) => lathe(SIDE, [1, 0, 0.12], (a, o) => slab(a + 0.05 * o * o, o, 0.7, 0, 0.25, 2.3, 0.1))(Math.abs(x), y, z));
/** Behind the glass: the monocle with a lamp in it, and a lesser one for the other eye. */
const EYE_R = [-1.45, 0.35, 5.9], EYE_L = [1.75, 0.35, 5.7], GAZE = [-0.06, 0, 1];
const barrels = join(lathe(EYE_R, GAZE, (a, o, w) => Math.min(slab(a, o, 0, 1.75, 0.95, 0.34, 0.12), Math.hypot(a - 0.85, o - 1.8) - 0.36) - 0.05 * bump(Math.sin(w * 12), 0.6)), lathe(EYE_L, [0.08, 0, 1], (a, o) => Math.min(slab(a, o, -0.2, 1.0, 0.6, 0.25, 0.1), Math.hypot(a - 0.4, o - 1.05) - 0.24)), limb([-0.2, 0.35, 6.1], [0.9, 0.35, 6.0], 0.4));
const eyeR = lathe(EYE_R, GAZE, (a, o) => slab(a + 0.08 * o * o, o, 0.5, 0, 0.25, 1.6, 0.1)), eyeL = lathe(EYE_L, [0.08, 0, 1], (a, o) => slab(a + 0.1 * o * o, o, 0.2, 0, 0.2, 0.9, 0.08));
/** The breath: a regulator below the glasses, with slots. */
const breath = (x, y, z) => { const d = put(cut([1.5, 0.95, 0.9], 0.5), [0, -2.5, 5.6], [0.15, 0, 0])(x, y, z); return d + 0.18 * bump(((y + 20) % 0.6) - 0.3, 0.14) * smooth(1.3, 1.0, Math.abs(x)); };
const valve = join(disc([0, 7.8, -1.2], [0, 1, -0.1], 1.5, 0.7, 0.25), disc([0, 8.9, -1.3], [0, 1, -0.1], 0.7, 0.8, 0.2), limb([-1.5, 9.3, -1.35], [1.5, 9.3, -1.35], 0.34));
const rivets = join(studs([0, -0.2, 6.1], AHEAD, 4.85, 12, 0.34), both(studs([6.9, 0.2, -0.25], [1, 0, 0.12], 3.0, 8, 0.26)));

// ---- corselet: the ring the helmet is bolted to -------------------------------------------------------
const NECK = [0, -5.6, -0.8], UPW = [0, 1, 0.1];
const corselet = lathe(NECK, UPW, (a, o) => Math.min(slab(a, o, 0, 6.3, 1.0, 1.2, 0.35), Math.hypot(a - 0.7, o - 7.4) - 0.55, slab(a, o, -1.5, 7.4, 0.7, 1.3, 0.4)));
const lugs = studs([0, -4.7, -0.7], UPW, 7.4, 10, 0.62);

// ---- trunk ------------------------------------------------------------------------------------------------
const barrel = (x, y, z) => { const ax = Math.abs(x); let d = ellipsoid([0, -14.2, -0.2], [11.0, 9.6, 7.6])(x, y, z); d = smin(d, ellipsoid([4.3, -12.4, 3.4], [5.6, 5.4, 4.6])(ax, y, z), 1.6); return d; };
/** Where the breastplate ends: the neck, the arms, the waist. */
const bounds = (x, y, z) => { const ax = Math.abs(x); return smax(smax(ax - 9.4 + 0.10 * (y + 12) ** 2 * 0.25, y + 7.4 - 0.05 * ax * ax * 0.6, 0.9), -(y + 20.2 - 0.02 * ax * ax * 1.4) - 0.0 * z, 0.9); };
/** The flow net about the medal, cut into the enamel: rings in even ratios, sixteen flow lines. */
const net = (u, v) => { const o = Math.hypot(u, v), k = Math.PI / 8, w = Math.atan2(v, u) / k, line = Math.abs(w - Math.round(w)) * k * o, q = Math.log(o / 4.3) / 0.36, ringAt = Math.abs(q - Math.round(q)) * 0.36 * o; return Math.max(bump(line, 0.26), q > -0.4 ? bump(ringAt, 0.22) : 0); };
const cuirass = (x, y, z) => { const s = barrel(x, y, z); return smax(smax(s + dents(x, y, z) + 0.34 * net(x, y + 12.9) * smooth(1, 3.5, z) , -(s + 0.9), 0.2), bounds(x, y, z), 0.3); };
const cuirassTrim = (x, y, z) => { const s = barrel(x, y, z), b = bounds(x, y, z); return smax(smax(Math.abs(s - 0.1) - 0.36, Math.abs(b + 0.3) - 0.55, 0.2), -z - 6, 0.2); };
/** The medal on the chest: three rings of equal drawdown and a lamp in the well. */
const MEDAL = [0, -12.9, 8.2], OUT = [0, -0.02, 1], medal = lathe(MEDAL, OUT, (a, o) => Math.min(slab(a, o, -0.3, 0, 0.6, 3.1, 0.25) + 0.0, Math.hypot(a - 0.35, o - 3.0) - 0.42, Math.hypot(a - 0.3, o - 2.1) - 0.3)), medalLamp = lathe(MEDAL, OUT, (a, o) => slab(a + 0.05 * o * o, o, 0.42, 0, 0.25, 1.55, 0.1));
const inner = (x, y, z) => ellipsoid([0, -15, -1], [10.2, 9.4, 6.2])(x, y, z);
/** Lames over the belly: four hoops, each over the next. */
const LAMES = [[-21.6, 9.2], [-24.0, 8.8], [-26.4, 8.8], [-28.8, 9.4]];
const hoop = (y0, r, grow = 0) => (x, y, z) => { const o = Math.hypot(x, (z + 0.6) * 1.36) - r - 0.18 * (y0 - y), v = y - y0; return smax(Math.abs(o) - 0.5 - grow, Math.abs(v) - 1.45 - grow, 0.3); };
const lames = (x, y, z) => { let d = 9; for (const [y0, r] of LAMES) d = Math.min(d, hoop(y0, r)(x, y, z)); return d + dents(x, y, z) + 0.12 * bump(Math.abs(x) - 3.4, 0.16); };
const lameTrim = (x, y, z) => { let d = 9; for (const [y0, r] of LAMES) { const o = Math.hypot(x, (z + 0.6) * 1.36) - r - 0.18 * (y0 - y); d = Math.min(d, Math.hypot(o - 0.45, y - y0 + 1.25) - 0.3); } return d; };
const lameStuds = (x, y, z) => { let d = 9; for (const [y0, r] of LAMES.slice(1, 3)) { const o = Math.hypot(x, (z + 0.6) * 1.36) - r; d = Math.min(d, Math.hypot(o - 0.55, y - y0 - 0.2, (Math.abs(x) - 6.2) * 1.0) - 0.36); } return z > 0 ? d : 9; };
const waist = (x, y, z) => ellipsoid([0, -25, -0.8], [8.6, 9, 5.8])(x, y, z);
const belt = (x, y, z) => { const o = Math.hypot(x, (z + 0.4) * 1.3) - 10.4; return smax(Math.abs(o) - 0.55, Math.abs(y + 31.3) - 1.3, 0.25); };
const beltTrim = (x, y, z) => { const o = Math.hypot(x, (z + 0.4) * 1.3) - 10.4; return Math.min(Math.hypot(o - 0.5, Math.abs(y + 31.3) - 1.25) - 0.34, put((a, b, c) => Math.min(slab(Math.hypot(a, b), c, 0, 0, 2.2, 0.6, 0.2), Math.hypot(Math.hypot(a, b) - 1.9, c - 0.5) - 0.4), [0, -31.3, 8.1])(x, y, z)); };
const buckle = lathe([0, -31.3, 8.4], OUT, (a, o) => slab(a + 0.06 * o * o, o, 0.3, 0, 0.3, 1.45, 0.1));
const POUCH = [[6.0, -32.6, 6.9, 0.55], [9.6, -32.8, 3.6, 1.05]];
const pouches = both((x, y, z) => { let d = 9; for (const [a, b, c, r] of POUCH) d = Math.min(d, put((p, q, s) => Math.min(box([0, 0, 0], [1.5, 2.0, 0.9], 0.45)(p, q, s), box([0, 0.9, 0.35], [1.62, 1.1, 0.75], 0.35)(p, q, s)), [a, b, c], [0, r, 0])(x, y, z)); return d; });
/** Skirt of plates over the thighs. */
const TASSET = [[4.4, -38.8, 6.6, 0.3, 0.06], [10.6, -39.2, 3.0, 1.0, 0.12]];
const tasset = (grow, only_) => both((x, y, z) => { let d = 9; for (const [a, b, c, r, t] of TASSET) d = Math.min(d, put((p, q, s) => { const bent = s + 0.07 * p * p, w = 3.2 + 0.07 * (-q); const rim = Math.max(Math.abs(p) - w, q - 6.0, -q - 6.6 + 0.12 * p * p); return only_ ? smax(smax(Math.abs(bent - 0.1) - 0.72, Math.abs(rim + 0.35) - 0.45, 0.15), -99, 0.1) : smax(Math.abs(bent) - 0.6 - grow, rim, 0.3) + 0.12 * bump(Math.abs(p) - 0.0, 0.2) * smooth(-4, -2, q); }, [a, b, c], [0.12, r, t])(x, y, z)); return d; });
const thigh = both((x, y, z) => limb([5.4, -33, -0.4], [6.6, -48, 0], 4.9, 4.4)(x, y, z) + 0.22 * Math.abs(Math.sin(y * 1.5 + 0.3 * x)));
const greave = both((x, y, z) => { const o = Math.hypot(x - 6.6, z - 0.2) - 5.6; return smax(smax(Math.abs(o) - 0.5, Math.abs(y + 47.6) - 3.2, 0.3), -z - 1, 0.3) + dents(x, y, z); });

// ---- shoulders ----------------------------------------------------------------------------------------------
const PAD = [15.4, -8.6, -0.8], dome = ellipsoid(PAD, [8.8, 8.2, 8.6]), skirt = (x, y) => -(y + 11.6 + 0.24 * (x - PAD[0]));
const padBands = (x, y, z) => Math.min(Math.abs(z + 0.8 - 0.05 * (x - 15)) - 0.62, Math.abs(Math.abs(z + 0.8) - 5.2) - 0.36, Math.abs(skirt(x, y) + 0.7) - 0.62);
const pads = both((x, y, z) => { const s = dome(x, y, z), e = skirt(x, y); return smax(smax(s + dents(x, y, z) + 0.2 * bump(Math.abs(z + 0.8) - 2.7, 0.22) + 0.2 * bump(e + 4.6, 0.22), -(s + 0.95), 0.2), e, 0.3); });
const padTrim = both((x, y, z) => { const s = dome(x, y, z); return smax(smax(Math.abs(s - 0.08) - 0.24, padBands(x, y, z), 0.14), skirt(x, y) - 0.15, 0.2); });
/** Two more plates below, down the upper arm. */
const under = (i) => ellipsoid([16.4 + 0.5 * i, -12.4 - 2.6 * i, -0.6], [7.0 - 0.6 * i, 5.6, 7.0 - 0.5 * i]), low = [under(0), under(1)];
const lower = both((x, y, z) => { let d = 9; low.forEach((f, i) => { const s = f(x, y, z), e = -(y + 14.7 + 2.5 * i + 0.24 * (x - 16)); d = Math.min(d, smax(smax(s, -(s + 0.7), 0.2), Math.max(e, -e - 4.6), 0.25)); }); return d + dents(x, y, z); });
const lowerTrim = both((x, y, z) => { let d = 9; low.forEach((f, i) => { const s = f(x, y, z), e = -(y + 14.7 + 2.5 * i + 0.24 * (x - 16)); d = Math.min(d, Math.hypot(e + 0.1, s) - 0.36); }); return d; });
const padStuds = both(join(...[[13.0, -1.0, 2.6], [22.4, -5.0, 2.4], [15.6, -2.6, 7.2]].map((c) => (x, y, z) => Math.max(Math.hypot(x - c[0], y - c[1], z - c[2]) - 1.3, Math.hypot(dome(x, y, z), 0) - 0.42, Math.hypot(x - c[0], y - c[1]) - 0.5))));

// ---- arms --------------------------------------------------------------------------------------------------
const L = { shoulder: [15.6, -10.5, 0], elbow: [18.6, -21, 0.2], wrist: [18.4, -29.6, 5.8] };
const upper = both((x, y, z) => limb(L.shoulder, L.elbow, 3.3, 2.8)(x, y, z) + 0.2 * Math.abs(Math.sin(y * 1.9 + 0.4 * z)));
const ELBOW = both(join(disc([18.8, -21, 0.2], [1, 0, 0], 2.7, 3.0, 0.4), (x, y, z) => Math.hypot(Math.abs(x - 18.8) - 3.0, Math.hypot(y + 21, z - 0.2) - 2.2) - 0.4, ellipsoid([18.8, -21.4, -1.6], [2.6, 2.9, 2.6])));
const DOWN = [-0.02, -0.84, 0.54], fore = lathe(L.elbow, DOWN, (a, o) => o - 3.5 + 0.16 * a - 0.5 * smooth(3.0, 1.0, a) - 0.45 * smooth(6.6, 8.6, a));
const vambrace = both((x, y, z) => { const s = fore(x, y, z), a = (x - 18.6) * DOWN[0] + (y + 21) * DOWN[1] + (z - 0.2) * DOWN[2]; return smax(s + dents(x, y, z) + 0.14 * bump(a - 4.6, 0.2), Math.max(1.6 - a, a - 9.0), 0.3); });
const cuffs = both(join(...[[1.8, 3.9], [9.0, 2.95]].map(([a, r]) => ring(L.elbow.map((v, i) => v + DOWN[i] * a), DOWN, r, 0.5))));
/** A gloved fist round something: palm, four fingers side by side along `up`, a thumb across. */
const fist = ([cx, cy, cz], s) => (x, y, z) => {
  const px = (x - cx) * s, py = y - cy, pz = z - cz; let d = box([0.9, 0, -0.6], [1.5, 2.3, 1.9], 0.9)(px, py, pz);
  for (let i = 0; i < 4; i++) { const v = 1.75 - 1.15 * i; d = smin(d, join(limb([0.9, v, 1.2], [-0.9, v, 2.1], 0.68, 0.64), limb([-0.9, v, 2.1], [-1.9, v, 0.6], 0.62, 0.55))(px, py, pz), 0.18); }
  return smin(d, join(limb([0.6, 2.2, 0.2], [-0.8, 2.9, 1.4], 0.72, 0.66), limb([-0.8, 2.9, 1.4], [-1.7, 2.3, 1.6], 0.66, 0.55))(px, py, pz), 0.25);
};
const FIST = [-17.6, -31.2, 7.4], gloveR = fist([FIST[0] - 0.9, FIST[1], FIST[2]], -1), gloveL = ellipsoid([18.2, -31.0, 6.8], [2.2, 2.4, 2.4]);
const knuckles = (x, y, z) => { let d = 9; for (let i = 0; i < 4; i++) d = Math.min(d, box([FIST[0] - 1.6, FIST[1] + 1.75 - 1.15 * i, FIST[2] + 1.9], [0.75, 0.42, 0.42], 0.2)(x, y, z)); return Math.min(d, turned(box([FIST[0] - 2.7, FIST[1], FIST[2] - 0.5], [0.4, 2.1, 1.7], 0.3), [FIST[0] - 2.7, FIST[1], FIST[2]], [0, 0, 0])(x, y, z)); };

// ---- shield: its face is the drawdown about a well, with a ring wherever the water has fallen by the same amount again -----------------
const SH = [19.6, -25.6, 9.8], FACE = [0.3, 0.1, 1], R = 9.2, sink = (o) => 1.05 * Math.log((o + 0.75) / (R + 0.75));
const CONTOURS = [8.3, 6.3, 4.75, 3.55, 2.65];
const bowl = lathe(SH, FACE, (a, o, w) => { const s = a - sink(o) * 1.0 - 0.6; let d = smax(Math.max(s, -(s + 1.1)), o - R, 0.3); d += 0.12 * bump(Math.sin(w * 4) * o, 0.2) * smooth(3.4, 4.2, o); return d * 0.8; });
const contours = lathe(SH, FACE, (a, o) => { let d = 9; for (const r of CONTOURS) d = Math.min(d, Math.hypot(a - sink(r) - 0.72, o - r) - 0.24); return Math.min(d, Math.hypot(a - 0.55, o - R) - 0.72); });
const shieldStuds = studs(SH.map((v, i) => v + FACE[i] * 1.0), FACE, R, 8, 0.62);
const wellRim = lathe(SH, FACE, (a, o) => Math.min(slab(a, o, -1.6, 2.1, 1.0, 0.4, 0.15), Math.hypot(a + 0.75, o - 2.1) - 0.42)), wellLamp = lathe(SH, FACE, (a, o) => slab(a + 0.05 * o * o, o, -1.3, 0, 0.3, 1.9, 0.1));
const strapped = limb([18.6, -29.5, 5.2], [19.3, -26, 5.6], 1.5);

// ---- staff: a standpipe; the water in its glass stands at the level that is wanted ---------------------------------------------
const ST = [FIST[0] - 0.1, 0, FIST[2] + 0.7], along = (profile) => lathe([ST[0], 0, ST[2]], [0, 1, 0], profile);
const shaft = along((a, o) => Math.min(slab(a, o, -22, 0, 29, 0.72, 0.1), slab(a, o, -31, 0, 3.2, 0.95, 0.2) + 0.08 * Math.abs(Math.sin(a * 3)), Math.max(Math.hypot(((a + 60) % 9) - 4.5, o - 0.8) - 0.32, a - 1)));
const cage = along((a, o, w) => { const s = (Math.PI * 2) / 4, v = ((w % s) + s) % s - s / 2, bar = Math.max(Math.hypot(o * Math.cos(v) - 1.9, o * Math.sin(v)) - 0.28, Math.abs(a - 9.5) - 5.2); return Math.min(bar, slab(a, o, 4.4, 0, 0.8, 2.1, 0.25), slab(a, o, 14.7, 0, 0.7, 2.1, 0.25), Math.hypot(a - 9.5, o - 2.0) - 0.34, Math.hypot(a - 3.5, o - 1.6) - 0.45); });
const finial = along((a, o) => Math.min(Math.max(o - 1.2 * clamp((20.5 - a) / 5.2) - 0.05, Math.abs(a - 17.9) - 2.8), Math.hypot(a - 15.8, o - 1.2) - 0.42));
const glassTube = along((a, o) => slab(a, o, 9.5, 0, 4.8, 1.25, 0.2));

// ---- behind: an armillary with the column in the middle ------------------------------------------------------------------
const ORB = [0, 8.8, -17.4], AHEAD0 = [0, 0, 1];
const hoopOf = (r, w, t) => lathe(ORB, AHEAD0, (a, o) => slab(a, o, 0, r, w, t, 0.2));
const frameRing = lathe(ORB, AHEAD0, (a, o) => { const d = slab(a, o, 0, 13.4, 0.75, 0.85, 0.2); return Math.min(d, Math.hypot(a - 0.7, o - 13.4) - 0.34); });
const knobs = studs(ORB, AHEAD0, 13.9, 4, 1.25);
const ringA = (x, y, z) => { const px = x - ORB[0], py = y - ORB[1], o = Math.hypot(px, py); return Math.min(hoopOf(11.4, 1.15, 0.42)(x, y, z), Math.hypot(Math.abs(py) - 12.1, px, z - ORB[2]) - 0.8, o > 9 ? Math.hypot(Math.abs(px) - 11.4, py, z - ORB[2]) - 1.05 : 9); };
const ringB = (x, y, z) => { const px = x - ORB[0], py = y - ORB[1]; return Math.min(hoopOf(9.4, 0.8, 0.4)(x, y, z), Math.hypot(Math.abs(px) - 10.2, py, z - ORB[2]) - 0.6); };
const column = lathe([ORB[0], 0, ORB[2]], [0, 1, 0], (a, o) => slab(a, o, ORB[1], 0, 9.6, 1.9 + 0.12 * Math.sin(a * 1.3), 0.6));
const sockets = lathe([ORB[0], 0, ORB[2]], [0, 1, 0], (a, o) => Math.min(slab(Math.abs(a - ORB[1]), o, 10.4, 0, 1.2, 2.7, 0.3), Math.hypot(Math.abs(a - ORB[1]) - 9.5, o - 2.5) - 0.5));
const struts = both(join(limb([6.4, -5, -9.6], [9.2, -0.6, -16.6], 1.0), limb([3, -8, -10], [2.4, -5.0, -17.0], 1.2)));
const pack = (x, y, z) => Math.min(put(cut([8.2, 7.4, 2.9], 1.6), [0, -11, -8.8])(x, y, z), both(limb([5.4, -18, -9.6], [5.4, -5.4, -9.6], 2.5))(x, y, z));
const hoses = join(hose([[5.6, -2.6, -4.2], [9.6, -0.4, -7.8], [9.4, -4.6, -10.6]], 1.0, 1.1, 0.18), hose([[-5.6, -2.6, -4.2], [-10.2, 0.2, -7.6], [-9.4, -5, -10.6]], 1.0, 1.1, 0.18), hose([[-3.2, -2.9, 5.6], [-7.0, -5.6, 7.4], [-10.6, -4.6, 4.6], [-11.6, -3.4, -1.4], [-10.4, -5.6, -8.4]], 0.85, 1.0, 0.16));

const bones = [
  ['hips', null, [0, -31, 0]], ['chest', 'hips', [0, -23, 0]], ['head', 'chest', [0, -5, -1]],
  ['armL', 'chest', [15, -10, 0]], ['foreL', 'armL', L.elbow], ['armR', 'chest', [-15, -10, 0]], ['foreR', 'armR', [-18.6, -21, 0.2]], ['staff', 'foreR', FIST],
  ['orb', 'chest', [0, -5, -14]], ['ringA', 'orb', ORB], ['ringB', 'ringA', ORB],
];
const sided = (name) => (x) => ({ [name + (x > 0 ? 'L' : 'R')]: 1 });
const H = only('head'), C = only('chest'), P = only('hips'), arm = sided('arm'), foreB = sided('fore');
const bend = (x, y) => { const k = smooth(-30, -20, y); return { hips: 1 - k, chest: k }; };
const elbowBend = (x, y) => { const s = x > 0 ? 'L' : 'R', k = smooth(-18, -22, y); return { [`arm${s}`]: 1 - k, [`fore${s}`]: k }; };
const airway = (x, y) => { const k = smooth(-5, -1.5, y) * smooth(12, 7, Math.abs(x)); return { head: k, chest: 1 - k }; };

/** The head as it was modelled is made smaller, about the neck: the figure looks the larger for it. */
const SMALL = 0.86, NAPE = [0, -4.6, -1], into = (v, i) => NAPE[i] + (v - NAPE[i]) / SMALL, from = (v, i) => NAPE[i] + (v - NAPE[i]) * SMALL;
const smaller = (p) => (p.bones !== H ? p : { ...p, f: sized(p.f, NAPE, SMALL), lo: p.lo.map(from), hi: p.hi.map(from), v: p.v * 0.92, paint: (x, y, z, n, e) => p.paint(into(x, 0), into(y, 1), into(z, 2), n, e) });

export default {
  hero: true,
  bones,
  parts: [
    { name: 'helmet', kind: 'paint', f: helmet, lo: [-7.5, -5.5, -8.2], hi: [7.5, 8, 6.8], v: 0.17, error: 0.016, paint: teal, bones: H },
    { name: 'strap', kind: 'metal', f: strap, lo: [-7.5, -5.5, -8.2], hi: [7.5, 8, 6.8], v: 0.14, error: 0.018, paint: brass, bones: H },
    { name: 'portRim', kind: 'metal', f: join(portRim, brow), lo: [-6, -6.2, 2.4], hi: [6, 6, 9.6], v: 0.15, error: 0.014, exact: true, paint: brass, bones: H },
    { name: 'sideRim', kind: 'metal', f: both(join(sideRim, sideBars)), lo: [-8.6, -3.6, -4.2], hi: [8.6, 4, 3.4], v: 0.15, error: 0.018, paint: brass, bones: H },
    { name: 'pane', kind: 'gloss', f: pane, lo: [-7.4, -5, -4], hi: [7.4, 5, 6.2], v: 0.2, error: 0.012, worn: 0, paint: (x, y) => ({ c: [0.012, 0.03, 0.036].map((v) => v * (1 + 0.1 * y)), rough: 0.09, metal: 0 }), bones: H },
    { name: 'barrels', kind: 'metal', f: barrels, lo: [-4, -2, 4], hi: [3.6, 3, 8], v: 0.12, error: 0.014, exact: true, paint: brass, bones: H },
    { name: 'eyeR', kind: 'lens', f: eyeR, lo: [-3.4, -1.6, 5.6], hi: [0.5, 2.3, 7.2], v: 0.12, error: 0.008, exact: true, worn: 0, paint: lens([EYE_R[0], EYE_R[1], EYE_R[2] + 0.6], 1.75), bones: H },
    { name: 'eyeL', kind: 'lens', f: eyeL, lo: [0.5, -1, 5.2], hi: [3, 1.6, 6.8], v: 0.12, error: 0.01, exact: true, worn: 0, paint: (x, y, z) => ({ ...lens([EYE_L[0], EYE_L[1], EYE_L[2] + 0.3], 1.05)(x, y, z) }), bones: H },
    { name: 'breath', kind: 'metal', f: breath, lo: [-2.4, -4.4, 4], hi: [2.4, -1, 7.2], v: 0.13, error: 0.018, paint: iron, bones: H },
    { name: 'valve', kind: 'metal', f: join(valve, rivets), lo: [-8.4, -5.8, -4.6], hi: [8.4, 11, 7.2], v: 0.15, error: 0.02, paint: brass, bones: H },
    { name: 'corselet', kind: 'metal', f: join(corselet, lugs), lo: [-9.6, -9, -10.4], hi: [9.6, -3, 8.8], v: 0.2, error: 0.022, paint: brass, bones: C },
    { name: 'cuirass', kind: 'paint', f: cuirass, lo: [-12, -22, -8], hi: [12, -5, 9.6], v: 0.19, error: 0.015, paint: coat([0.06, 0.19, 0.225], { rough: 0.38, vary: 0.3, wear: 0.06 }), bones: C },
    { name: 'cuirassTrim', kind: 'metal', f: cuirassTrim, lo: [-12, -22, -6], hi: [12, -5, 9.8], v: 0.18, error: 0.024, paint: brass, bones: C },
    { name: 'inner', kind: 'leather', f: inner, lo: [-10.6, -25, -7.5], hi: [10.6, -5, 6], v: 0.4, error: 0.06, paint: canvas, bones: C },
    { name: 'medal', kind: 'metal', f: medal, lo: [-4, -17, 6.6], hi: [4, -9, 9.8], v: 0.14, error: 0.014, exact: true, paint: brass, bones: C },
    { name: 'medalLamp', kind: 'lens', f: medalLamp, lo: [-2, -15, 7.6], hi: [2, -11, 9.6], v: 0.12, error: 0.01, exact: true, worn: 0, paint: lens([MEDAL[0], MEDAL[1], MEDAL[2] + 0.5], 1.7), bones: C },
    { name: 'lames', kind: 'paint', f: lames, lo: [-11, -31, -8], hi: [11, -19.8, 8], v: 0.22, error: 0.026, paint: deep, bones: bend },
    { name: 'lameTrim', kind: 'metal', f: (x, y, z) => Math.min(lameTrim(x, y, z), lameStuds(x, y, z)), lo: [-11, -31, -3], hi: [11, -20, 8.4], v: 0.17, error: 0.026, paint: brass, bones: bend },
    { name: 'waist', kind: 'leather', f: waist, lo: [-9, -34, -7], hi: [9, -17, 5.4], v: 0.4, error: 0.06, paint: canvas, bones: bend },
    { name: 'belt', kind: 'leather', f: belt, lo: [-11.5, -33, -9], hi: [11.5, -29.6, 9], v: 0.24, error: 0.03, paint: hide, bones: P },
    { name: 'beltTrim', kind: 'metal', f: beltTrim, lo: [-11.5, -34, -4], hi: [11.5, -28.6, 10], v: 0.17, error: 0.022, paint: brass, bones: P },
    { name: 'buckle', kind: 'lens', f: buckle, lo: [-2, -33.2, 7.8], hi: [2, -29.4, 9.4], v: 0.13, error: 0.012, exact: true, worn: 0, paint: lens([0, -31.3, 8.8], 1.6), bones: P },
    { name: 'pouches', kind: 'leather', f: pouches, lo: [-12.4, -35.4, 0.4], hi: [12.4, -30, 9], v: 0.2, error: 0.026, paint: hide, bones: P },
    { name: 'tassets', kind: 'paint', f: tasset(0, false), lo: [-15, -46.6, -3], hi: [15, -32, 9.4], v: 0.23, error: 0.026, paint: teal, bones: P },
    { name: 'tassetTrim', kind: 'metal', f: tasset(0, true), lo: [-15, -46.8, -3], hi: [15, -32, 9.8], v: 0.18, error: 0.026, paint: brass, bones: P },
    { name: 'thigh', kind: 'cloth', f: thigh, lo: [-12, -48, -5.4], hi: [12, -30, 5], v: 0.32, error: 0.045, paint: canvas, bones: P },
    { name: 'greave', kind: 'paint', f: greave, lo: [-13, -48, -2], hi: [13, -43.6, 7], v: 0.25, error: 0.03, paint: deep, bones: P },
    { name: 'pads', kind: 'paint', f: pads, lo: [-25, -15.4, -10], hi: [25, 0.4, 8.6], v: 0.23, error: 0.02, paint: teal, bones: arm },
    { name: 'padTrim', kind: 'metal', f: (x, y, z) => Math.min(padTrim(x, y, z), padStuds(x, y, z)), lo: [-25, -15.4, -10], hi: [25, 0.6, 8.8], v: 0.18, error: 0.022, paint: brass, bones: arm },
    { name: 'lower', kind: 'paint', f: lower, lo: [-24.4, -21, -8.4], hi: [24.4, -9.6, 7.4], v: 0.23, error: 0.026, paint: deep, bones: arm },
    { name: 'lowerTrim', kind: 'metal', f: lowerTrim, lo: [-24.4, -21, -8.4], hi: [24.4, -11, 7.6], v: 0.18, error: 0.026, paint: brass, bones: arm },
    { name: 'upper', kind: 'cloth', f: upper, lo: [-22.4, -24, -4], hi: [22.4, -10, 4], v: 0.3, error: 0.045, paint: canvas, bones: elbowBend },
    { name: 'elbow', kind: 'metal', f: ELBOW, lo: [-22.6, -25, -5], hi: [22.6, -17.6, 3.6], v: 0.2, error: 0.024, paint: brass, bones: foreB },
    { name: 'vambrace', kind: 'paint', f: vambrace, lo: [-23.4, -31.4, -4], hi: [23.4, -18.6, 9.4], v: 0.21, error: 0.022, paint: teal, bones: foreB },
    { name: 'cuffs', kind: 'metal', f: cuffs, lo: [-23.4, -32, -3.4], hi: [23.4, -18, 9], v: 0.18, error: 0.022, paint: brass, bones: foreB },
    { name: 'gloves', kind: 'leather', f: (x, y, z) => Math.min(gloveR(x, y, z), gloveL(x, y, z)), lo: [-23, -35.4, 3], hi: [21, -27, 11], v: 0.18, error: 0.022, paint: hide, bones: foreB },
    { name: 'knuckles', kind: 'metal', f: knuckles, lo: [-22.6, -34, 4], hi: [-18.6, -28.6, 10.4], v: 0.14, error: 0.02, paint: brass, bones: only('foreR') },
    { name: 'bowl', kind: 'paint', f: bowl, lo: [9.6, -36, 2], hi: [30, -15.4, 14.4], v: 0.21, error: 0.02, paint: teal, bones: only('foreL') },
    { name: 'contours', kind: 'metal', f: join(contours, shieldStuds, wellRim), lo: [9, -36.4, 2], hi: [30.4, -15, 14.8], v: 0.18, error: 0.02, paint: brass, bones: only('foreL') },
    { name: 'wellLamp', kind: 'lens', f: wellLamp, lo: [17, -28, 6.4], hi: [21.6, -23.4, 10.4], v: 0.13, error: 0.01, exact: true, worn: 0, paint: lens(SH.map((v, i) => v - FACE[i] * 1.0), 2.05), bones: only('foreL') },
    { name: 'strapped', kind: 'leather', f: strapped, lo: [16.6, -31.4, 3.4], hi: [21.4, -23.8, 10.2], v: 0.3, error: 0.05, paint: hide, bones: only('foreL') },
    { name: 'shaft', kind: 'metal', f: shaft, lo: [ST[0] - 1.6, -50, ST[2] - 1.6], hi: [ST[0] + 1.6, 7.2, ST[2] + 1.6], v: 0.2, error: 0.022, paint: iron, bones: only('staff') },
    { name: 'cage', kind: 'metal', f: join(cage, finial), lo: [ST[0] - 2.8, 1.9, ST[2] - 2.8], hi: [ST[0] + 2.8, 21.1, ST[2] + 2.8], v: 0.17, error: 0.018, paint: brass, bones: only('staff') },
    { name: 'glassTube', kind: 'tube', whole: true, f: glassTube, lo: [ST[0] - 1.6, 4.3, ST[2] - 1.6], hi: [ST[0] + 1.6, 14.7, ST[2] + 1.6], v: 0.22, error: 0.014, worn: 0, paint: water((x, y) => 0.35 + 0.65 * smooth(12.3, 11.1, y)), bones: only('staff') },
    { name: 'frameRing', kind: 'metal', f: join(frameRing, knobs), lo: [-15.6, -7, -19.4], hi: [15.6, 24.6, -15], v: 0.2, error: 0.022, paint: brass, bones: only('orb') },
    { name: 'ringA', kind: 'metal', whole: true, f: ringA, lo: [-13, -5, -19.4], hi: [13, 22.4, -15.4], v: 0.21, error: 0.02, paint: brass, bones: only('ringA') },
    { name: 'ringB', kind: 'paint', whole: true, f: ringB, lo: [-11.4, -1.4, -19], hi: [11.4, 19, -15.8], v: 0.21, error: 0.02, paint: teal, bones: only('ringB') },
    { name: 'column', kind: 'tube', whole: true, f: column, lo: [-2.4, -1.4, -20], hi: [2.4, 19, -14.8], v: 0.3, error: 0.02, worn: 0, paint: water(1), bones: only('orb') },
    { name: 'sockets', kind: 'metal', f: sockets, lo: [-3.4, -4.4, -21], hi: [3.4, 22, -14], v: 0.2, error: 0.024, paint: brass, bones: only('orb') },
    { name: 'struts', kind: 'metal', f: struts, lo: [-10.6, -10, -18.6], hi: [10.6, 1, -8.4], v: 0.26, error: 0.04, paint: iron, bones: C },
    { name: 'pack', kind: 'metal', f: pack, lo: [-10, -22, -13], hi: [10, -2, -5], v: 0.32, error: 0.05, paint: iron, bones: C },
    { name: 'hoses', kind: 'leather', f: hoses, lo: [-13, -7, -12.6], hi: [12, 2, 9], v: 0.19, error: 0.03, paint: rubber, bones: airway },
  ].map(smaller),
};
