/**
 * A human head, sculpted with the mouth a little open: the jaw closes it. Whoever wears it brings `o`, the ways in which
 * this one differs. The rig belongs to it: which corner follows which bone is decided here, by place.
 */
import { bump, clamp, ellipsoid, fbm, limb, mix, noise, slab, smax, smin, smooth, sphere } from './sdf.mjs';

export const EYE = [3.2, 0.15, 7.15], EYE_R = 1.24;
/** Hinge of the jaw. */
const HINGE = [0, -2.0, 0.6];

/** Bones of a face, on top of `body`, `neck` and `head`. */
export const FACE_BONES = [
  ['jaw', 'head', HINGE], ['lidUL', 'head', EYE], ['lidUR', 'head', [-EYE[0], EYE[1], EYE[2]]], ['lidLL', 'head', EYE], ['lidLR', 'head', [-EYE[0], EYE[1], EYE[2]]],
  ['browL', 'head', [2.6, 2, 8]], ['browR', 'head', [-2.6, 2, 8]], ['lipU', 'head', [0, -6.2, 9]], ['lipD', 'jaw', [0, -7.8, 9]],
  ['cornerL', 'head', [2.6, -7, 8]], ['cornerR', 'head', [-2.6, -7, 8]], ['eyeL', 'head', EYE], ['eyeR', 'head', [-EYE[0], EYE[1], EYE[2]]],
];

/** Height of the line between the lips. */
const mouthY = (ax) => -7.0 - 0.1 * ax + 0.09 * bump(ax - 0.9, 0.9);

export function human(o = {}) {
  const { jaw = 1, brow = 1, nose = 1, lips = 1, age = 1, cheek = 1, bags = 1, open = 0.44, seed = 0 } = o;
  const cranium = ellipsoid([0, 3.4, -1.2], [7.4, 8.4, 9.3]), forehead = ellipsoid([0, 3.9, 3.0], [6.0, 5.2, 5.5]), middle = ellipsoid([0, -3.4, 2.6], [6.15, 7.5, 5.4]);
  const bone = limb([5.0 * jaw, -6.6, 0.0], [1.9 * jaw, -10.4, 6.2], 1.4, 1.35), chin = ellipsoid([0, -10.35, 7.0], [2.25 * jaw, 1.55, 1.75]);
  const zygoma = ellipsoid([3.95, -1.95, 5.6], [2.0, 1.55, 1.75]), arch = limb([4.9, -1.7, 4.9], [6.5, -0.9, 0.2], 0.62, 0.5);
  const ridge = limb([0.95, 1.5, 8.45], [4.6, 1.75, 6.35], 0.78 * brow, 0.68 * brow), glabella = ellipsoid([0, 1.9, 8.0], [1.5, 1.2, 0.95]);
  const bridge = limb([0, 1.0, 8.4], [0, -2.9, 10.3 + 0.8 * (nose - 1)], 0.55, 0.7), hump = sphere([0, -0.8, 9.15], 0.62), tip = ellipsoid([0, -3.4, 10.6 + 0.8 * (nose - 1)], [0.82, 0.72, 0.8]), wing = ellipsoid([1.0, -3.8, 9.2], [0.52, 0.6, 1.0]), septum = limb([0, -4.1, 10.4], [0, -4.6, 9.3], 0.42, 0.4);
  const nostril = ellipsoid([0.5, -4.98, 9.55], [0.2, 0.36, 0.42]);
  const muzzle = ellipsoid([0, -6.4, 6.0], [3.4, 3.0, 2.75]);
  const upper = [limb([0.45, -6.56, 8.72], [2.5, -7.0, 7.5], 0.4 * lips, 0.18), limb([0, -6.64, 8.7], [0.6, -6.54, 8.7], 0.36 * lips, 0.39 * lips)], lower = limb([0, -7.58, 8.55], [2.35, -7.22, 7.5], 0.55 * lips, 0.2);
  const cavity = ellipsoid([0, -7.0, 5.9], [2.5, 1.5, 2.6]);
  const throat = limb([0, -8, -2.2], [0, -24, -4.2], 5.7, 6.6), strap = limb([6.0, -4.5, -2.6], [1.2, -20.5, 2.2], 1.15, 0.95), apple = ellipsoid([0, -15.2, 2.9], [1.1, 1.6, 1.1]);
  const eye = sphere(EYE, EYE_R), hollow = ellipsoid([5.4, -5.1, 6.1], [1.7, 2.3, 1.2]), socket = ellipsoid([3.15, 0.1, 9.3], [2.25, 1.4, 1.35]);

  const f = (px, y, z) => {
    // Nobody is the same on both sides.
    const x = px + 0.1 * noise(y * 0.13 + seed, z * 0.1, 3.3), ax = Math.abs(x);
    let d = smin(cranium(ax, y, z), forehead(ax, y, z), 1.6);
    d = smin(d, middle(ax, y, z), 2.2);
    d = smin(d, bone(ax, y, z), 1.7);
    d = smin(d, chin(ax, y, z), 1.5);
    d = smin(d, muzzle(ax, y, z), 1.5);
    d = smin(d, zygoma(ax, y, z) + 0.1 + 0.25 * (1 - cheek), 1.7);
    d = smin(d, arch(ax, y, z), 1.0);
    d = smin(d, throat(ax, y, z), 1.6);
    d = smin(d, strap(ax, y, z), 1.3);
    d = smin(d, apple(ax, y, z), 0.9);
    if (z > 2) {
      // The hollow under the cheekbone, then the socket of the eye, then what stands around it.
      d = smax(d, -hollow(ax, y, z) - 0.95, 1.9);
      d = smax(d, -socket(ax, y, z), 1.1);
      d = smin(d, ridge(ax, y, z), 0.75);
      d = smin(d, glabella(ax, y, z), 0.9);
      d = smin(d, smin(bridge(ax, y, z), hump(ax, y, z), 0.7), 0.75);
      let n = smin(tip(ax, y, z), wing(ax, y, z), 0.8);
      n = smin(n, septum(ax, y, z), 0.35);
      d = smin(d, n, 0.5);
      d = smax(d, -nostril(ax, y, z), 0.22);
      // Lips and the groove above them.
      d += 0.13 * bump(ax, 0.42) * bump(y + 5.55, 0.8) * (z > 7 ? 1 : 0);
      d = smin(d, Math.min(upper[0](ax, y, z), upper[1](ax, y, z)), 0.4);
      d = smin(d, lower(ax, y, z), 0.42);
      d += 0.22 * bump(ax, 1.7) * bump(y + 8.75, 0.6) * smooth(6.5, 7.5, z);
      const my = mouthY(ax), slit = Math.max(Math.abs(y - my) - (open / 2) * smooth(2.65, 1.7, ax) - 0.03, ax - 2.6, 5 - z);
      d = smax(d, -Math.min(slit, cavity(ax, y, z)), 0.1);
      // Creases.
      const front = smooth(3.5, 6, z);
      const fold = Math.hypot((ax - mix(1.95, 3.55, clamp((-3.9 - y) / 3.7))) * 1.0, Math.max(0, y + 3.8, -7.9 - y));
      d += age * front * (0.15 * bump(fold, 0.62) - 0.1 * bump(ax - mix(1.95, 3.55, clamp((-3.9 - y) / 3.7)) - 0.75, 0.8) * bump(y + 5.5, 2.4));
      d += age * front * 0.13 * bump(ax - 0.62, 0.22) * bump(y - 2.5, 1.0);
      for (let i = 0; i < 3; i++) d += age * front * 0.075 * bump(y - (4.3 + i * 1.15 + 0.2 * noise(x * 0.5, i * 7.1, seed)), 0.26) * smooth(4.8, 3, ax);
      d += bags * front * (0.12 * bump(Math.hypot((ax - 3.0) * 0.6, y + 1.55 + 0.1 * ax), 0.3) - 0.09 * bump(Math.hypot((ax - 3.1) * 0.55, y + 1.15), 0.5));
      for (let i = -1; i < 2; i++) d += age * 0.06 * bump(y - 0.1 - i * 0.55 - (ax - 5) * i * 0.35, 0.16) * bump(ax - 5.6, 0.9);
      d += age * front * 0.1 * bump(Math.hypot(ax - 2.95, (y + 7.7) * 0.6), 0.45);
      // Lids: a skin over the ball with an almond cut out of it.
      const ex = ax - EYE[0], ey = y - EYE[1], ez = z - EYE[2], r = Math.hypot(ex, ey, ez);
      if (r < 3 && ez > -0.4) {
        const az = ex / EYE_R, el = Math.atan2(ey, Math.max(0.2, Math.hypot(ez, ex * 0.6))), k = Math.max(0, 1 - Math.pow(Math.abs(az) / 1.18, 2.2));
        const top = 0.3 * k + 0.04 - 0.07 * az, bottom = -0.3 * k - 0.01;
        const hole = EYE_R * Math.max(el - top, bottom - el);
        let lid = r - (EYE_R + 0.27);
        lid = smax(lid, -hole - 0.02, 0.12);
        lid += 0.09 * bump(el - top - 0.4, 0.2) * smooth(1.5, 0.8, Math.abs(az));
        d = smin(d, lid, 0.55);
        d = smax(d, -Math.max(hole, r - 1.75), 0.1);
        // The room for the ball is smaller than the ball, so that lids are thick, and only as high as the lids reach.
        d = Math.max(d, -Math.max(r - EYE_R + 0.16, Math.abs(el) - 0.62));
      }
    }
    // Skin is never quite even.
    return d + 0.06 * fbm(x * 0.55 + seed, y * 0.55, z * 0.55, 3) + 0.018 * noise(x * 2.3, y * 2.3, z * 2.3);
  };

  /** Shares of the bones, by name. */
  const bones = (x, y, z) => {
    const ax = Math.abs(x), side = x > 0 ? 'L' : 'R', w = {};
    const deep = smooth(-12, -20, y), sag = smooth(-7.5, -13, y - Math.min(0, z) * 0.35);
    let head = 1;
    if (z > -3 && y > -14.5) {
      const line = ax < 2.62 && z > 6 ? mouthY(ax) : -2.4 - Math.max(0, z - 0.6) * 0.62, width = mix(0.06, 3.4, smooth(2.2, 5.2, ax)) + (z < 6 ? 1.5 : 0);
      const j = smooth(width / 2, -width / 2, y - line) * smooth(-3, 1.5, z) * smooth(-14.5, -11.5, y - Math.max(0, 3 - z) * 0.4);
      const near = (cx, cy, cz, rx, ry) => Math.exp(-(((ax - cx) / rx) ** 2) - ((y - cy) / ry) ** 2 - ((z - cz) / 2.2) ** 2);
      if (z > 5) {
        const above = y > mouthY(ax);
        const up = above ? 0.85 * near(0, -6.4, 9, 1.8, 1.1) : 0, down = above ? 0 : 0.85 * near(0, -7.7, 8.8, 1.8, 1.1), corner = 0.7 * near(2.8, -7, 7.8, 1.4, 1.5), b = 0.9 * near(2.5, 2.2, 7.8, 2.5, 1.35);
        const ex = ax - EYE[0], ey = y - EYE[1], ez = z - EYE[2], r = Math.hypot(ex, ey, ez), el = Math.atan2(ey, Math.max(0.05, ez)), lid = smooth(2.1, 1.62, r) * (ez > 0 ? 1 : 0);
        w[`lidU${side}`] = lid * (el > 0.02 ? smooth(1.25, 0.75, el) : 0);
        w[`lidL${side}`] = lid * (el <= 0.02 ? smooth(-1.2, -0.6, el) : 0);
        const free = 1 - lid;
        w.lipU = up; w.lipD = down; w[`corner${side}`] = corner; w[`brow${side}`] = b * free;
      }
      const taken = Math.min(1, Object.values(w).reduce((a, b) => a + b, 0));
      w.jaw = j * (1 - taken);
      head = Math.max(0, 1 - taken) * (1 - j);
    }
    w.head = head * (1 - sag);
    w.neck = head * sag * (1 - deep);
    w.body = head * sag * deep;
    return w;
  };

  const [R, G, B] = o.skin ?? [0.57, 0.415, 0.345];
  const paint = (x, y, z) => {
    const ax = Math.abs(x), m = fbm(x * 0.8 + 9, y * 0.8, z * 0.8, 3), front = smooth(3, 6, z);
    const near = (cx, cy, r) => bump(Math.hypot(ax - cx, y - cy), r) * front;
    const flush = clamp(0.75 * near(0, -3.4, 2.1) + 0.5 * near(4.6, -2.6, 2.6) + 0.3 * near(0, -10.2, 2.2) + 0.15 * near(3.2, -1.2, 1.4) + 0.25 * m);
    const lip = (y > mouthY(ax) ? smooth(-6.12 - 0.2 * ax, -6.42 - 0.2 * ax, y) : smooth(-8.3 + 0.35 * ax, -7.9 + 0.35 * ax, y)) * smooth(2.75, 2.35, ax) * smooth(6.9, 7.6, z);
    const inside = smooth(7.7, 6.8, z) * bump(ax, 2.7) * bump(y + 7, 1.5);
    const shade = near(3.2, -0.9, 1.7) * 0.13 + near(3.2, 0.9, 1.4) * 0.12, spots = smooth(0.32, 0.5, noise(x * 1.7, y * 1.7, z * 1.7 + 5)) * 0.1;
    let c = [R * (1 + 0.1 * m - shade - spots) + 0.06 * flush, G * (1 + 0.13 * m - 0.24 * flush - shade * 1.15 - spots * 1.3), B * (1 + 0.13 * m - 0.22 * flush - shade - spots * 1.4)];
    c = c.map((v, i) => mix(v, [0.46, 0.25, 0.225][i], 0.6 * lip));
    c = c.map((v, i) => mix(v, [0.16, 0.045, 0.045][i], inside));
    // Brows are a bow of hairs; the beard is a shadow that stops at the cheek.
    const bow = 1.62 + 0.42 * bump(ax - 3.4, 2.6) + (o.browLift ?? 0), hair = smooth(0.62, 0.2, Math.abs(y - bow) / mix(1, 0.55, smooth(3, 5.2, ax))) * smooth(0.75, 1.3, ax) * smooth(5.4, 4.4, ax) * front;
    const edge = mix(-5.0, -2.8, smooth(4.2, 6.5, ax)), beard = Math.max(smooth(edge + 0.5, edge - 1.3, y) * smooth(-13, -11, y) * (1 - near(0, -5.0, 1.1) * 0.6), 0) * (1 - lip) * (1 - bump(Math.hypot(ax - 3.8, y + 5.2), 1.4) * 0.7) * smooth(-4, 1, z);
    const oil = near(0, -2.5, 2.6) * 0.1 + near(0, 4.5, 3.5) * 0.07 + lip * 0.14;
    return { c, rough: 0.56 - oil + 0.05 * m, metal: 0, wear: 0, glow: flush, mask: Math.max(hair, beard * (o.beard ?? 0.4)) };
  };

  /** Teeth, seen only while somebody talks. */
  const teeth = (up) => (x, y, z) => {
    const a = Math.atan2(x, z - 4.2), r = Math.hypot(x / 0.82, z - 4.2), w = Math.round(a / 0.21) * 0.21;
    return slab(r - 0.1 * bump(a - w, 0.105), y, 3.05, up ? -6.35 : -8.05, 0.3, up ? 0.62 : 0.55, 0.15) + 0.07 * bump(Math.abs(a - w) - 0.105, 0.03);
  };
  return { f, eye, bones, paint, teeth };
}
