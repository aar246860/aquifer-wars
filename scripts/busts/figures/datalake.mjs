/** Neural architect: a woman of porcelain, calm and cold, her skull under plates of pale ceramic. */
import { EYE, EYE_R, human } from '../face.mjs';
import { bump, clamp, ellipsoid, curve, fbm, join, lathe, limb, mix, noise, pipe, slab, smax, smin, smooth } from '../sdf.mjs';
import { HUMAN_BONES, coat, facial, only } from './common.mjs';

// ---- face ---------------------------------------------------------------------------------------
// The rig and the teeth are those of every human here, so eyes and mouth stand where theirs do; the clay is her own.
const rig = human({});
const mouthY = (ax) => -7.0 - 0.1 * ax + 0.09 * bump(ax - 0.9, 0.9) + 0.16 * smooth(1.5, 2.4, ax);
const cranium = ellipsoid([0, 3.5, -1.3], [6.7, 8.1, 9.0]), forehead = ellipsoid([0, 3.4, 2.8], [5.7, 5.6, 5.65]), middle = ellipsoid([0, -3.0, 2.5], [5.85, 7.3, 5.5]), apple = ellipsoid([3.1, -4.7, 5.0], [2.45, 2.9, 2.6]);
const jaw = limb([4.1, -6.0, 0.2], [1.2, -10.0, 6.1], 1.4, 1.25), chin = ellipsoid([0, -10.05, 6.9], [1.55, 1.25, 1.55]);
const cheek = ellipsoid([3.7, -2.5, 5.5], [2.2, 1.9, 2.0]), socket = ellipsoid([3.2, 0.4, 9.35], [2.15, 1.15, 1.3]);
const brow = limb([1.3, 1.75, 8.25], [5.2, 1.7, 4.9], 0.62, 0.4), glabella = ellipsoid([0, 1.8, 7.9], [1.3, 1.4, 0.95]);
const bridge = limb([0, 1.0, 8.35], [0, -2.85, 9.95], 0.4, 0.42), tip = ellipsoid([0, -3.15, 10.15], [0.58, 0.52, 0.6]), wing = ellipsoid([0.72, -3.6, 9.1], [0.36, 0.42, 0.85]), septum = limb([0, -3.65, 10.0], [0, -4.25, 8.9], 0.28, 0.3);
const nostril = ellipsoid([0.4, -4.24, 9.35], [0.19, 0.28, 0.42]);
const muzzle = ellipsoid([0, -6.5, 5.9], [3.0, 2.8, 2.75]);
const upperLip = [limb([0.42, -6.52, 8.74], [2.2, -6.96, 7.8], 0.5, 0.17), limb([0, -6.6, 8.76], [0.5, -6.5, 8.76], 0.44, 0.48)], lowerLip = limb([0, -7.66, 8.6], [2.05, -7.2, 7.8], 0.7, 0.2);
const cavity = ellipsoid([0, -7.0, 5.9], [2.3, 1.4, 2.6]);
/** Upper and lower edge of the opening of an eye, as angles, at `az` from its middle. */
const lidsAt = (az) => { const k = Math.max(0, 1 - Math.pow(Math.abs(az) / 1.2, 2.3)); return [0.42 * k + 0.02 + 0.07 * az, -0.33 * k - 0.02 + 0.07 * az]; };
/** Seams of her skin, as a distance: across the cheekbone with a short branch, up the forehead. */
const seams = (ax, y, z) => {
  const line = y + 1.35 + 0.42 * (z - 4.2), across = Math.max(Math.abs(line), z - 6.3, 3.4 - z, 3 - ax), branch = Math.max(Math.abs(z - 5.2 - 0.5 * line), -line, line - 0.7, 3 - ax), up = Math.max(ax, 2.7 - y, 3 - z);
  return Math.min(across, branch, up);
};
const face = (px, y, z) => {
  const x = px + 0.05 * noise(y * 0.13 + 4, z * 0.1, 3.3), ax = Math.abs(x);
  let d = smin(cranium(ax, y, z), forehead(ax, y, z), 2);
  d = smin(d, middle(ax, y, z), 2.6);
  d = smin(d, jaw(ax, y, z), 2.2);
  d = smin(d, chin(ax, y, z), 1.6);
  d = smin(d, muzzle(ax, y, z), 2.0);
  d = smin(d, cheek(ax, y, z), 2.4);
  d = smin(d, apple(ax, y, z), 2.6);
  if (z > 2) {
    d = smax(d, -socket(ax, y, z), 1.5);
    d = smin(d, brow(ax, y, z), 1.5);
    d = smin(d, glabella(ax, y, z), 1.2);
    d = smin(d, bridge(ax, y, z), 0.9);
    let n = smin(tip(ax, y, z), wing(ax, y, z), 1.1);
    n = smin(n, septum(ax, y, z), 0.3);
    d = smin(d, n, 0.6);
    d = smax(d, -nostril(ax, y, z), 0.2);
    // Lips, the groove above and the dimple below.
    d += 0.11 * bump(ax, 0.42) * bump(y + 5.45, 0.9) * (z > 7 ? 1 : 0);
    d = smin(d, Math.min(upperLip[0](ax, y, z), upperLip[1](ax, y, z)), 0.34);
    d = smin(d, lowerLip(ax, y, z), 0.36);
    d += 0.16 * bump(ax, 1.5) * bump(y + 8.7, 0.6) * smooth(6.5, 7.5, z) + 0.05 * bump(Math.hypot(ax - 2.5, y + 7.0), 0.6) * smooth(6, 7, z);
    const slit = Math.max(Math.abs(y - mouthY(ax)) - 0.22 * smooth(2.35, 1.5, ax) - 0.03, ax - 2.3, 5 - z);
    d = smax(d, -Math.min(slit, cavity(ax, y, z)), 0.1);
    // Lids: a skin over the ball with an almond cut out of it.
    const ex = ax - EYE[0], ey = y - EYE[1], ez = z - EYE[2], r = Math.hypot(ex, ey, ez);
    if (r < 3 && ez > -0.4) {
      const az = ex / EYE_R, el = Math.atan2(ey, Math.max(0.2, Math.hypot(ez, ex * 0.6))), [top, bottom] = lidsAt(az), hole = EYE_R * Math.max(el - top, bottom - el);
      let lid = r - (EYE_R + 0.24);
      lid = smax(lid, -hole - 0.02, 0.1);
      lid += 0.1 * bump(el - top - 0.36, 0.17) * smooth(1.5, 0.8, Math.abs(az)) - 0.05 * bump(el - top - 0.06, 0.12);
      d = smin(d, lid, el > 0 ? 0.6 : 1.0);
      d = smax(d, -Math.max(hole, r - 1.72), 0.1);
      // The room for the ball is smaller than the ball, so that lids are thick, and only as high as the lids reach.
      d = Math.max(d, -Math.max(r - EYE_R + 0.16, Math.abs(el) - 0.66));
    }
  }
  return d + 0.09 * bump(seams(ax, y, z), 0.2);
};
const skin = (x, y, z) => {
  const ax = Math.abs(x), m = fbm(x * 0.4 + 9, y * 0.4, z * 0.4, 3), front = smooth(3, 6, z), near = (cx, cy, r) => bump(Math.hypot(ax - cx, y - cy), r) * front;
  const lip = (y > mouthY(ax) ? smooth(-5.9 - 0.34 * ax, -6.12 - 0.34 * ax, y) : smooth(-8.42 + 0.46 * ax, -8.16 + 0.46 * ax, y)) * smooth(2.35, 2.1, ax) * smooth(6.9, 7.6, z), inside = smooth(7.7, 6.9, z) * bump(ax, 2.4) * bump(y + 7, 1.4);
  let c = [0.52 + 0.05 * m, 0.5 + 0.05 * m, 0.475 + 0.05 * m];
  const tint = (to, k) => { c = c.map((v, i) => mix(v, to[i], clamp(k))); };
  tint([0.44, 0.38, 0.36], 0.3 * near(4.3, -3.2, 2.6) + 0.25 * near(0, -3.6, 1.2));
  // Shadow around the eyes, dark lashes along the lids.
  tint([0.3, 0.27, 0.26], 0.6 * near(3.3, 0.75, 1.7) * smooth(-0.6, 0.6, y));
  const ex = ax - EYE[0], ey = y - EYE[1], ez = z - EYE[2], r = Math.hypot(ex, ey, ez);
  if (r < 1.9 && ez > 0) { const az = ex / EYE_R, el = Math.atan2(ey, Math.max(0.2, Math.hypot(ez, ex * 0.6))), [top, bottom] = lidsAt(az); tint([0.035, 0.03, 0.03], Math.max(smooth(0.2, 0.05, el - top) * (el > 0.05 * az ? 1 : 0), 0.7 * smooth(0.12, 0.02, bottom - el) * (el > 0.05 * az ? 0 : 1)) * smooth(1.35, 1.15, Math.abs(az))); }
  tint([0.36, 0.25, 0.235], 0.8 * lip);
  tint([0.1, 0.035, 0.035], inside);
  tint([0.2, 0.185, 0.17], 0.75 * smooth(0.19, 0.04, seams(ax, y, z)));
  // The hollow of the cheek lies in shade; a lighter glaze keeps it soft.
  tint([0.66, 0.63, 0.6], 0.55 * bump(Math.hypot((y + 5) * 0.75, z - 4.6), 4.2) * smooth(2.4, 3.8, ax));
  const bow = 1.6 + 0.62 * bump(ax - 3.9, 2.8), hair = smooth(0.42, 0.12, Math.abs(y - bow) / mix(1, 0.6, smooth(2.6, 5.2, ax))) * smooth(0.95, 1.7, ax) * smooth(5.7, 4.9, ax) * smooth(2, 4, z);
  tint([0.11, 0.1, 0.092], 0.88 * hair);
  return { c, rough: 0.42 - 0.12 * lip, metal: 0, wear: 0, glow: 0 };
};

const parts = facial({ ...rig, f: face, paint: skin }).map((p) => {
  if (p.name === 'skin') return { ...p, kind: 'gloss', hi: [9.5, 11, 13], error: 0.01, weight: (x, y, z) => (z < 1 || y > 7.5 ? 0.35 : Math.hypot((Math.abs(x) - 3.4) * 0.8, y - 0.9) < 2 && z > 4.8 ? 2.2 : Math.hypot(x * 0.6, y + 7) < 1.7 && z > 6 ? 1.7 : seams(Math.abs(x), y, z) < 0.4 ? 4 : 1) };
  if (p.kind === 'eye') return { ...p, paint: (x, y, z) => ({ ...p.paint(x, y, z), c: [0.7, 0.72, 0.69], glow: 0.1 }) };
  return p;
});

// ---- crown ----------------------------------------------------------------------------------------
const pale = coat([0.42, 0.4, 0.36], { rough: 0.34, metal: 0.15, vary: 0.3 }), plated = coat([0.45, 0.42, 0.375], { rough: 0.3, metal: 0.4, vary: 0.4 }), cable = coat([0.075, 0.08, 0.078], { rough: 0.38 }), iron = coat([0.17, 0.175, 0.17], { rough: 0.36, metal: 0.9, vary: 0.25 });
const bald = (ax, y, z) => smin(cranium(ax, y, z), forehead(ax, y, z), 2);
/** Machinery that shows only in the gaps between the plates. */
const cap = (x, y, z) => { const ax = Math.abs(x), o = bald(ax, y, z); return smax(smax(o - 0.1 - 0.22 * Math.abs(Math.sin(y * 1.9 + z * 0.9)), -(o + 0.8), 0.2), mix(8.4, -4.6, smooth(6, -0.4, z)) - y, 0.3); };

/** The base of the skull, where the cables go in. */
const base = ellipsoid([0, -4.6, -2.7], [6.0, 3.6, 4.4]), nape = (x, y, z) => base(x, y, z) - 0.14 * Math.abs(Math.sin(y * 2.6));
const MID = [0, 2.5, -1], EMPTY = [9, 0, 0];
const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** Seen from the middle of the skull, where a point lies on this surface. */
const onto = (under, p) => { const d = unit(less(p, MID)); let a = 1; for (let i = 0; i < 60; i++) a -= under(MID[0] + d[0] * a, MID[1] + d[1] * a, MID[2] + d[2] * a) * 0.8; return MID.map((c, i) => c + d[i] * a); };
/** A strip that runs over a surface: how far a place is outside of its edge, the share of the way along it, and how high it lies across, -1 to 1. */
const strip = (under, points, radius) => {
  const p = curve(points.map((q) => onto(under, q)), 6), at = [0], seen = new Float64Array(p.length * 3);
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(...less(p[i], p[i - 1])));
  return (x, y, z) => {
    const n = unit([x - MID[0], y - MID[1], z - MID[2]]);
    let near = 1e9;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = less(p[i + 1], a), q = [x - a[0], y - a[1], z - a[2]], h = clamp(dot(q, b) / dot(b, b)), v = [q[0] - b[0] * h, q[1] - b[1] * h, q[2] - b[2] * h], off = dot(v, n), d = Math.sqrt(Math.max(0, dot(v, v) - off * off));
      near = Math.min(near, d);
      seen[3 * i] = d; seen[3 * i + 1] = mix(at[i], at[i + 1], h) / at.at(-1);
      seen[3 * i + 2] = (v[0] * (n[1] * b[2] - n[2] * b[1]) + v[1] * (n[2] * b[0] - n[0] * b[2]) + v[2] * (n[0] * b[1] - n[1] * b[0])) / Math.hypot(...b);
    }
    // Averaged over the pieces that are about as near, so that no step shows where two of them meet.
    let sum = 0, k = 0, side = 0;
    for (let i = 0; i < p.length - 1; i++) { const w = Math.exp((near - seen[3 * i]) * 2.2); sum += w; k += w * seen[3 * i + 1]; side += w * seen[3 * i + 2]; }
    k /= sum;
    const wide = radius(k);
    return [near - wide, k, clamp(side / sum / Math.max(0.3, wide), -1.3, 1.3)];
  };
};
/** A plate over a surface: `height(k, side)` above it, with a rim that stands up and a crease down its middle. */
const shield = (under, points, radius, height, { thick = 0.2, rim = 0.3, crease = 0.2 } = {}) => {
  const where = strip(under, points, radius);
  return (x, y, z) => {
    const o = under(x, y, z);
    if (o > 5 || o < -3) return Math.abs(o) - 2;
    const [g, k, side] = where(x, y, z);
    if (g > 3) return g * 0.8;
    const sheet = Math.abs(o - height(k, side) + crease * bump(side - 0.15, 0.3) * smooth(0.5, 1.2, radius(k))) - thick - rim * bump(g + 0.3, 0.42);
    return smax(sheet, g, 0.16) * 0.85;
  };
};
/** Thin at the front, broad in the middle, round at the back. */
const blade = (r, tail = 0.6) => (k) => r * Math.pow(smooth(-0.02, 0.42, k), 0.8) * mix(1, tail, smooth(0.55, 1, k)) + 0.19;
const lift = (low, high, tilt = 0.25) => (k, side) => mix(low, high, smooth(0.35, 1, k)) - tilt * side * smooth(0, 0.3, k) + 0.22 * (1 - side * side);
const PLATES = [
  // Over the crown, beside it, from the forehead, from the temple.
  shield(bald, [[0, 10.2, 5.4], [0, 11.6, 2], [0, 11.4, -4], [0, 8, -9.5]], (k) => 1.15 + 0.7 * smooth(0, 0.4, k), () => 0.6),
  shield(bald, [[2.3, 8.0, 6.4], [3.3, 9.6, 3.4], [3.9, 10.3, -1.5], [3.8, 9.4, -6.0], [3.6, 9.4, -8.0]], blade(1.55, 0.75), (k, side) => lift(0.5, 1.0, 0.15)(k, side) + 1.6 * smooth(0.7, 1, k)),
  shield(bald, [[3.0, 4.4, 7.7], [4.9, 5.9, 5.4], [6.0, 7.1, 1.8], [6.1, 7.9, -2.4], [5.4, 7.3, -6.2], [4.9, 7.0, -8.2]], blade(1.6, 0.6), (k, side) => lift(0.55, 1.9, 0.4)(k, side) + 2.4 * smooth(0.72, 1, k) ** 1.5),
  shield(bald, [[5.5, 0.7, 4.8], [6.0, 2.1, 3.2], [6.6, 3.0, 0.2], [6.6, 3.3, -3.2], [6.0, 2.4, -6.2], [5.6, 0.4, -7.4]], blade(1.4, 0.8), (k, side) => lift(0.6, 2.3, 0.45)(k, side) + 1.3 * smooth(0.55, 0.9, k)),
];
/** Stands off the head and arches over the ear, then curls behind it. */
const hood = shield(bald, [[5.9, -2.2, 3.2], [6.4, -0.3, 2.1], [6.8, 0.9, -0.4], [6.7, 0.6, -3.4], [6.1, -1.4, -5.4], [5.7, -3.2, -5.0]], (k) => 0.35 + 0.8 * Math.sin(Math.PI * clamp(0.14 + 0.72 * k)), (k, side) => 0.35 + 2.0 * Math.sin(Math.PI * clamp(k * 0.8)) - 0.45 * side * smooth(0.1, 0.4, k), { rim: 0.3, crease: 0.12 });
/** The forehead piece holds the gem: its lower edge falls from the temples to a point between the brows. */
const GEM_Y = 7.1, gemAt = (ax, y) => (ax / 1.55 + (y < GEM_Y ? (GEM_Y - y) / 3.0 : (y - GEM_Y) / 2.0) - 1) * 0.95;
const visor = (ax, y, z) => { const o = bald(ax, y, z), low = (3.55 + 1.05 * ax - 0.085 * ax * ax - y) * 0.72, g = Math.max(low, y - 9.6, ax - 5.2, -gemAt(ax, y) + 0.05, -z); return smax(Math.abs(o - 0.25) - 0.2 - 0.2 * bump(low + 0.25, 0.4) - 0.24 * bump(gemAt(ax, y) - 0.25, 0.4), g, 0.14); };
const crown = (x, y, z) => { const ax = Math.abs(x); let d = Math.min(visor(ax, y, z), hood(ax, y, z)); for (const p of PLATES) d = Math.min(d, p(ax, y, z)); return d; };
/** From the ear down along the jaw to the chin; it lies on the skin and moves with it. */
const cheekLine = strip(face, [[6.2, -1.4, 1.2], [6.0, -3.4, 1.8], [5.4, -5.6, 2.0], [4.4, -7.9, 3.0], [3.0, -9.9, 5.0], [1.9, -11.0, 6.3]], (k) => mix(1.6, 0.12, Math.pow(k, 1.5)) + 0.7 * bump(k - 0.36, 0.3));
const jawPlate = (x, y, z) => { const ax = Math.abs(x), o = face(ax, y, z); if (Math.abs(o) > 3) return Math.abs(o) - 1; const [g] = cheekLine(ax, y, z); return g > 3 ? g * 0.8 : smax(Math.abs(o - 0.12) - 0.16 - 0.12 * bump(g + 0.22, 0.32), g, 0.12) * 0.85; };
const helix = pipe([[6.4, -2.2, 0.5], [6.8, -1.2, 0.6], [7.2, -0.6, -0.7], [7.3, -1.3, -2.0], [7.0, -2.8, -1.6], [6.5, -3.9, -0.4]], (s, k) => 0.34 + 0.16 * bump(k - 1, 0.4), 7);
const ear = (x, y, z) => { const ax = Math.abs(x); return Math.min(helix(ax, y, z), smax(ellipsoid([6.3, -2.2, -0.7], [0.75, 1.6, 1.3])(ax, y, z), -ellipsoid([7.2, -2.0, -0.4], [0.8, 0.9, 0.7])(ax, y, z), 0.3)); };
/** What turns in the hollow over the temple. */
const HOLLOW = [6.3, 5.0, 2.4], works = (x, y, z) => { const ax = Math.abs(x); return Math.min(gear(ax, y, z), pins(ax, y, z)); };
const gear = lathe(HOLLOW, [0.9, 0.3, 0.3], (a, o, w) => Math.min(slab(a, o, 0, 1.0, 0.45, 0.28, 0.1) - 0.08 * Math.cos(w * 8), slab(a, o, 0, 0, 0.35, 0.4, 0.1)));
const pins = join(...[[[6.6, 5.6, 0.6], [6.9, 6.4, -3.6]], [[6.9, 4.9, 0.4], [7.2, 5.6, -4.2]], [[6.2, 6.0, 2.6], [5.0, 6.6, 4.4]]].map(([a, b]) => limb(a, b, 0.24)));

const jewel = (x, y, z) => { const ax = Math.abs(x), o = bald(ax, y, z), q = gemAt(ax, y); return smax(o - 0.5 + 0.4 * Math.max(-0.7, q), Math.max(q, -(o + 0.2)), 0.08); };
/** Ceramic, lighter where an edge is worn, darker in its folds. */
const ceramic = (x, y, z, n, edge) => { const q = plated(x, y, z, n, edge), k = 1 + 0.7 * Math.max(0, edge) + 0.5 * Math.min(0, edge); return { ...q, c: q.c.map((v) => clamp(v * k)) }; };

// ---- neck and collar --------------------------------------------------------------------------------
const throat = lathe([0, -13.6, -1.6], [0, 1, 0.1], (a, o, w) => slab(a, o, 0, 0, 7.6, 3.7 + 0.02 * a * a, 0.6) - 0.16 * Math.abs(Math.sin(a * 2.2)) - 0.1 * Math.cos(w * 6));
const strands = join(...[[5.6, -5.2, -1.2, 5.0, -12, -0.4, 7.4, -19, 0.8, 0.72], [4.6, -7.4, 1.4, 3.9, -12.4, 1.4, 5.4, -19, 3.4, 0.62], [3.0, -9.0, 2.8, 2.6, -13, 1.9, 3.2, -19, 4.2, 0.5], [5.4, -5.0, -3.6, 5.4, -11.6, -3.4, 8.2, -18.6, -2.8, 0.8], [1.3, -9.6, 3.2, 1.1, -13.4, 2.0, 1.2, -19.4, 3.8, 0.46], [4.2, -6, -5.4, 4.6, -12, -5.8, 7.0, -18, -6.4, 0.8]].map(([a, b, c, d, e, g, h, i, j, r]) => pipe([[a, b, c], [d, e, g], [h, i, j], [h + 0.8, i - 4.5, j - 0.6]], () => r, 7)));
const sparks = join(...[[5.1, -10.2, 0.4], [4.3, -14.4, 2.4], [6.0, -14.6, 0.6], [3.0, -11.6, 2.7], [5.9, -9.4, -3.0], [6.7, -16.4, 0.9]].map(([a, b, c]) => limb([a, b + 0.55, c], [a, b - 0.55, c], 0.19)));
const flare = (x, y, z, r, k) => { const h = (y + 21) / 7; return Math.hypot(x, z + 2.6) - (r + k * h + 1.0 * h * h); };
/** Petals that open around the neck: two layers, the front one parts over the throat. */
const petal = (r, k, top, open) => (x, y, z) => {
  const s = flare(x, y, z, r, k), ax = Math.abs(x), high = y - (top - 0.34 * Math.max(0, z + 2) + 0.1 * Math.min(0, z)), part = open + (y + 21) * 0.5 - ax + 1.4 * Math.max(0, 2 - z), cut = smax(high, part, 1.6);
  return smax(smax(Math.abs(s) - 0.28 - 0.24 * bump(cut + 0.35, 0.5), cut, 0.22), -(y + 24), 0.3) * 0.9;
};
const petals = join(petal(7.4, 1.0, -13.4, 2.2), petal(9.8, 1.6, -15.6, 4.4));
/** Shoulders in plates that lie one under the other like those of an insect, each with a raised rim. */
const SHELL = ellipsoid([14.6, -23.2, -1.6], [10.4, 8.0, 9.8]);
const shoulders = (x, y, z) => {
  const ax = Math.abs(x), s = SHELL(ax, y, z), way = ax + 0.14 * z + 0.02 * (z + 2) ** 2;
  let d = Infinity;
  for (const [i, from] of [8.4, 12.4, 16.6].entries()) { const c = from - way; d = Math.min(d, smax(Math.abs(s + 0.62 * i) - 0.26 - 0.3 * bump(c + 0.5, 0.65), Math.max(c, i < 2 ? way - from - 5.4 : -9), 0.22)); }
  // A line engraved along the plates.
  d += 0.2 * bump(z - 3.4, 0.17) + 0.2 * bump(z + 5.4, 0.17);
  // Nothing of them shows between neck and collar.
  return smax(smax(d, 11.5 - ax - Math.max(0, z + 6), 0.3), -(y + 28), 0.4);
};
const torso = (x, y, z) => smax(smin(ellipsoid([0, -30, -3], [15, 12.6, 9])(x, y, z), limb([-13, -22.6, -3], [13, -22.6, -3], 4.2)(x, y, z), 3), -(y + 29), 0.5) - 0.14 * Math.abs(Math.sin(x * 1.3));

// ---- rings of light behind her ------------------------------------------------------------------------
/** They face whoever looks at the picture, whichever way she stands. */
const YAW = 0.52, FACE = [-Math.sin(YAW), 0, Math.cos(YAW)], HUB = [5.4, 0.6, -9.6], RIGHT = [Math.cos(YAW), 0, Math.sin(YAW)];
const flat = (x, y, z) => { const p = x - HUB[0], q = y - HUB[1], r = z - HUB[2]; return [p * RIGHT[0] + r * RIGHT[2], q, p * FACE[0] + r * FACE[2]]; };
const circle = (u, v, w, cu, cv, R, t) => Math.hypot(Math.hypot(u - cu, v - cv) - R, w) - t;
const EYELETS = [[-14.4, -3.4, 2.5], [14.2, -1.0, 2.1]], KNOTS = Array.from({ length: 15 }, (_, i) => { const a = i * 2.39996 + 0.4, R = i % 3 ? 14.4 : 11.4; return [Math.cos(a) * R, Math.sin(a) * R]; });
const holo = (x, y, z) => {
  const [u, v, w] = flat(x, y, z), R = Math.hypot(u, v), a = Math.atan2(v, u);
  let d = Math.min(circle(u, v, w, 0, 0, 11.4, 0.15), circle(u, v, w, 0, 0, 12.1, 0.1), Math.max(circle(u, v, w, 0, 0, 14.4, 0.11), 0.5 * (Math.abs(((a * 3.2) % 1 + 1) % 1 - 0.5) - 0.42)));
  for (const [cu, cv, r] of EYELETS) d = Math.min(d, circle(u, v, w, cu, cv, r, 0.11), circle(u, v, w, cu, cv, r * 0.5, 0.1), Math.max(Math.hypot(v - cv, w) - 0.09, Math.abs(u - cu) - r * 1.5), Math.max(Math.hypot(u - cu, w) - 0.09, Math.abs(v - cv) - r * 1.35), Math.hypot(u - cu, v - cv, w) - r * 0.2);
  for (const [p, q] of KNOTS) d = Math.min(d, Math.hypot(u - p, v - q, w) - 0.26);
  // Short strokes across the rings.
  const k = Math.round(a / 0.5236) * 0.5236;
  d = Math.min(d, Math.max(Math.hypot(Math.sin(a - k) * R, w) - 0.09, Math.abs(R - 12.9) - 1.9));
  // Nothing glimmers through between the cables of the neck.
  return Math.max(d, -9.6 - v);
};
const LIGHT = { c: [0.04, 0.2, 0.08], rough: 0.4, metal: 0, glow: 0.2 };

const B = only('body'), H = only('head');
const bend = (x, y) => { const k = smooth(-17, -10.5, y), h = smooth(-11, -6, y); return { body: 1 - k, neck: k * (1 - h), head: k * h }; };
export default {
  bones: HUMAN_BONES,
  parts: [
    ...parts,
    { name: 'cap', kind: 'metal', f: join(cap, nape), lo: [-8, -9, -12], hi: [8, 13, 9], v: 0.24, error: 0.05, paint: iron, bones: H },
    { name: 'crown', kind: 'gloss', f: crown, lo: [-11, -6, -13], hi: [11, 14.5, 10], v: 0.15, error: 0.016, worn: 0, paint: ceramic, bones: H },
    { name: 'jawPlate', kind: 'gloss', f: jawPlate, lo: [-8, -12.5, -2], hi: [8, 1, 9], v: 0.13, error: 0.014, worn: 0, paint: ceramic, bones: rig.bones },
    { name: 'ear', kind: 'gloss', f: ear, lo: [-8.5, -5, -3.5], hi: [8.5, 1, 1.8], v: 0.13, error: 0.018, worn: 0, paint: (x, y, z, n, e) => ({ c: [0.5, 0.475, 0.45].map((v) => v * (1 + 0.6 * Math.min(0, e))), rough: 0.42, metal: 0 }), bones: H },
    { name: 'works', kind: 'metal', f: works, lo: [-8.5, 3, -5], hi: [8.5, 7.5, 5.5], v: 0.13, error: 0.025, paint: iron, bones: H },
    { name: 'jewel', kind: 'lens', f: jewel, lo: [-2, 3.6, 4], hi: [2, 9.6, 9.8], v: 0.1, error: 0.01, worn: 0, paint: (x, y) => ({ ...LIGHT, c: [0.05, 0.36, 0.16], rough: 0.08, mask: 0.36 + (x > 0 ? 0.1 : 0) + (y < GEM_Y ? 0.13 : 0) }), bones: H },
    { name: 'throat', kind: 'metal', f: throat, lo: [-6, -22, -8], hi: [6, -5.5, 4], v: 0.2, error: 0.035, paint: iron, bones: bend },
    { name: 'strands', kind: 'leather', f: (x, y, z) => strands(Math.abs(x), y, z), lo: [-10.5, -24.5, -9], hi: [10.5, -3.5, 6], v: 0.18, error: 0.05, paint: cable, bones: bend },
    { name: 'sparks', kind: 'lens', f: (x, y, z) => sparks(Math.abs(x), y, z), lo: [-7.5, -18, -4], hi: [7.5, -8, 4], v: 0.12, error: 0.03, worn: 0, paint: () => ({ ...LIGHT, mask: 0.32 }), bones: bend },
    { name: 'petals', kind: 'gloss', f: petals, lo: [-15, -24.5, -17], hi: [15, -11, 12], v: 0.2, error: 0.025, worn: 0.3, paint: pale, bones: B },
    { name: 'shoulders', kind: 'gloss', f: shoulders, lo: [-26, -28.5, -12], hi: [26, -14, 11.5], v: 0.24, error: 0.04, worn: 0.3, paint: pale, bones: B },
    { name: 'torso', kind: 'leather', f: torso, lo: [-19, -30, -13], hi: [19, -16, 9], v: 0.35, error: 0.05, paint: cable, bones: B },
    { name: 'holo', kind: 'lens', whole: true, f: holo, lo: [-12, -15.5, -20], hi: [23, 16, 0], v: 0.1, error: 0.045, worn: 0, paint: () => ({ ...LIGHT, mask: 0.4 }), bones: B },
  ],
};
