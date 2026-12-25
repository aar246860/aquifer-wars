/**
 * What the three uncovered heads of the analytical school share: a head with softer flesh than `human()`, ears, and locks of hair.
 * The head keeps the eyes, the line of the mouth and the bones of face.mjs, so that the performer moves it like all others.
 */
import { EYE as MID_EYE, human } from '../face.mjs';
import { bump, clamp, ellipsoid, fbm, join, lathe, limb, mix, noise, pipe, slab, smax, smin, smooth, sphere, curve } from '../sdf.mjs';
import { HUMAN_BONES, coat, only } from './common.mjs';

const mouthY = (ax) => -7.0 - 0.1 * ax + 0.09 * bump(ax - 0.9, 0.9);

// ---- ear ---------------------------------------------------------------------------------------
/** The left ear, in place. Its back edge stands away from the head. */
export function ear({ at = [6.75, -0.9, -1.7], size = 1, out = 0.5 } = {}) {
  const helix = pipe([[-0.9, -0.5, 0.15], [-1.35, 0.9, 0.3], [-0.75, 2.5, 0.45], [0.55, 3.0, 0.5], [1.65, 2.1, 0.5], [1.75, 0.5, 0.45], [1.2, -1.1, 0.35], [0.45, -2.1, 0.3]], (s, k) => 0.34 + 0.06 * Math.sin(k * 3), 6);
  const anti = pipe([[0.35, 2.0, 0.2], [0.85, 0.9, 0.35], [0.7, -0.5, 0.35], [0.1, -1.3, 0.3], [-0.5, -1.35, 0.35]], () => 0.3, 5);
  const leaf = ellipsoid([0.3, 0.3, 0.0], [1.7, 2.9, 0.42]), lobe = ellipsoid([-0.05, -2.45, 0.2], [0.85, 0.95, 0.4]), shell = ellipsoid([-0.25, -0.15, 0.45], [0.8, 1.15, 0.75]), tragus = ellipsoid([-1.0, -0.55, 0.45], [0.45, 0.55, 0.35]), root = ellipsoid([-0.6, 0, -0.6], [1.0, 2.4, 0.9]);
  const c = Math.cos(out), s = Math.sin(out), lean = 0.2;
  return (x, y, z) => {
    const px = (x - at[0]) / size, py = (y - at[1]) / size, pz = (z - at[2]) / size;
    // u runs to the back, v up, w away from the leaf.
    const q = -pz, u0 = q * c + px * s, w = px * c - q * s, u = u0 * Math.cos(lean) - py * Math.sin(lean), v = u0 * Math.sin(lean) + py * Math.cos(lean);
    if (Math.abs(u) > 4 || Math.abs(v) > 5 || Math.abs(w) > 3) return Math.max(Math.abs(u) - 2.6, Math.abs(v) - 3.8, Math.abs(w) - 1.6) * size;
    let d = smin(leaf(u, v, w), lobe(u, v, w), 0.6);
    d = smin(d, root(u, v, w), 0.6);
    d = smax(d, -shell(u, v, w), 0.3);
    d = smin(d, helix(u, v, w), 0.28);
    d = smin(d, anti(u, v, w), 0.3);
    d = smin(d, tragus(u, v, w), 0.3);
    return d * size;
  };
}

// ---- head --------------------------------------------------------------------------------------
/**
 * `man` 0 to 1 makes bones heavier, `old` 0 to 1 folds the skin and lets it sag, `fat` fills the cheeks.
 * For soft young faces: `high` lifts the cheekbones and the outer rim of the eyes, `short` and `oval` draw the lower face together, `lift` shortens the nose, `even` 1 takes the blotches away,
 * `at` is the middle of the left eye (give the figure bones from `bonesAt` then), `matter` another kind for the skin.
 * `slim` scales the lower face, `nose` the nose, `lips` the lips, `eyes` how far the lids stand open.
 */
export const bonesAt = (at) => HUMAN_BONES.map(([name, up, p]) => (/^(lid|eye)/.test(name) ? [name, up, [name.endsWith('R') ? -at[0] : at[0], at[1], at[2]]] : [name, up, p]));
export function person(o = {}) {
  const { man = 0, old = 0, fat = 0.5, slim = 1, nose = 1, lips = 1, eyes = 1, ears = true, seed = 0, neck = 1, skin = [0.6, 0.45, 0.38], ball = 1.36, tilt = 0.1, smile = 0, high = 0, short = 1, even = 0, at: EYE = MID_EYE, matter = 'skin', oval = 0, lift = 0 } = o;
  /** Height before the lower face was drawn together. */
  const long = (y) => (short === 1 || y > -1 ? y : y > -11 ? -1 + (y + 1) * short : y + 10 * (1 - short));
  const drawn = (y) => (short === 1 ? y : -1 + (y + 1) / short);
  const slender = (x, y) => (oval === 0 ? x : x * (1 + oval * smooth(0.5, -8.5, y)));
  const rig = human({}), bones = (x, y, z) => rig.bones(slender(x, y), long(y), z), NZ = 0.85 * (nose - 1);
  const cranium = ellipsoid([0, 3.3, -1.3], [7.15, 8.3, 9.0]), forehead = ellipsoid([0, 3.7, 2.7], [6.0, 5.3, 5.75]), middle = ellipsoid([0, -2.9, 2.3], [6.2, 7.2, 5.75]);
  const J = slim, bone = limb([(4.95 + 0.35 * man) * J, -6.4, -0.3], [1.75 * J, -9.9 - 0.35 * man, 5.95], 1.35 + 0.1 * man, 1.3), chin = ellipsoid([0, -9.95 - 0.4 * man, 6.9], [(1.75 + 0.5 * man) * J, 1.45, 1.6]);
  const zygoma = ellipsoid([4.15 + 0.15 * high, -2.05 + 0.15 * high, 5.35 + 0.5 * high], [2.15, 1.7, 1.9]), arch = limb([5.0, -1.6, 4.4], [6.5, -0.8, -0.2], 0.7, 0.5), cheek = ellipsoid([3.7 * (0.5 + 0.5 * J), -4.9, 4.75], [2.45, 2.7, 2.35]);
  const ridge = limb([1.2, 1.75, 8.0], [4.7, 1.8, 5.95], 0.7, 0.6), glabella = ellipsoid([0, 2.0, 7.7], [1.7, 1.3, 1.0]);
  const bridge = limb([0, 1.1, 8.05], [0, -2.7 + lift, 9.85 + NZ], 0.62, 0.74), slope = limb([0.25, -0.6, 7.7], [0.95, -3.2, 7.95], 0.5, 0.8), hump = sphere([0, -0.9, 9.0], 0.62);
  const tip = ellipsoid([0, -3.3 + lift, 10.15 + NZ], [0.88 * nose, 0.76, 0.86]), wing = ellipsoid([1.02 * nose, -3.85 + lift, 9.05 + NZ * 0.5], [0.56, 0.6, 0.95]), septum = limb([0, -4.0 + lift, 10.1 + NZ], [0, -4.55 + lift, 9.0], 0.42, 0.4), nostril = ellipsoid([0.52 * nose + 0.28 * lift, -4.78 + lift, 9.4 + NZ * 0.6], [0.23, 0.34, 0.46]);
  const muzzle = ellipsoid([0, -6.3, 5.95], [3.3, 3.1, 2.75]);
  const upper = [limb([0.5, -6.5, 8.62], [2.35, -7.02, 7.55], 0.42 * lips, 0.16), limb([0, -6.62, 8.62], [0.6, -6.48, 8.62], 0.37 * lips, 0.41 * lips)], lower = [limb([0.55, -7.66, 8.5], [2.25, -7.24, 7.55], 0.56 * lips, 0.17), limb([0, -7.68, 8.5], [0.7, -7.68, 8.45], 0.56 * lips, 0.56 * lips)];
  const cavity = ellipsoid([0, -7.0, 5.9], [2.5, 1.5, 2.6]);
  const throat = limb([0, -8, -2.0], [0, -24, -4.2], 5.35 * neck, 6.3 * neck), strap = limb([5.9, -4.5, -2.6], [1.2, -20.5, 1.9], 1.0, 0.95), apple = ellipsoid([0, -15.2, 2.7], [1.1, 1.6, 1.1]);
  const pouch = ellipsoid([3.4, -1.7, 6.15], [1.9, 1.3, 1.8]);
  const rim = ellipsoid([4.75 + 0.35 * high, 0.35, 6.3 - 0.1 * high], [0.95 + 0.2 * high, 1.5 + 0.4 * high, 1.15]);
  const jowl = ellipsoid([3.75 * J, -8.6, 4.0], [1.6, 1.9, 2.2]), wattle = ellipsoid([0, -11.6, 2.4], [2.6, 2.4, 3.2]);
  const socket = ellipsoid([3.0, 0.35, 9.1], [2.2, 1.25, 1.25]), temple = ellipsoid([7.9, 2.6, 4.2], [1.5, 2.8, 2.6]);
  const lobe = ears ? ear(o.ear) : null;

  /** Height as the mouth sees it: with a smile its corners are carried up. */
  const calm = (ax, y) => y - smile * smooth(0.6, 2.6, ax) * smooth(4.2, 2.8, ax);
  /** The edge of the lids, as angles seen from the middle of the ball. */
  const almond = (ex, ey, ez) => {
    const az = ex / ball, el = Math.atan2(ey, Math.max(0.2, Math.hypot(ez, ex * 0.6))) - tilt * az, k = Math.max(0, 1 - Math.pow(Math.abs(az) / 0.99, 2.4));
    return { az, el, top: 0.5 * eyes * Math.pow(k, 0.85) + 0.02 - 0.06 * az * k, bottom: -0.31 * eyes * k - 0.01 };
  };
  const foldX = (y) => mix(1.75, 3.6, clamp((-3.7 - y) / 4.0));
  const f = (px0, high0, z) => {
    const px = slender(px0, high0), y = long(high0), x = px + 0.08 * noise(y * 0.13 + seed, z * 0.1, 3.3), ax = Math.abs(x);
    let d = smin(cranium(ax, y, z), forehead(ax, y, z), 1.8);
    d = smin(d, middle(ax, y, z), 2.4);
    d = smin(d, bone(ax, y, z), 2.0);
    d = smin(d, chin(ax, y, z), 1.8);
    d = smin(d, muzzle(ax, y, z), 1.9);
    d = smin(d, zygoma(ax, y, z) + 0.12, 2.1);
    d = smin(d, arch(ax, y, z) + 0.1, 1.2);
    d = smin(d, cheek(ax, y, z) + 0.75 * (1 - fat), 2.2);
    d = smin(d, throat(ax, y, z), 1.7);
    d = smin(d, strap(ax, y, z) + 0.25 * (1 - man), 1.4);
    d = smin(d, apple(ax, y, z) + 2 * (1 - man), 0.9);
    d = smax(d, -temple(ax, y, z) - 0.55 * (1 - old), 1.6);
    if (old > 0) { d = smin(d, jowl(ax, y, z) + 0.75 * (1 - old), 1.3); d = smin(d, wattle(ax, y, z) + 1.2 * (1 - old), 1.6); d += 0.34 * old * bump(Math.hypot(ax - 5.3, (y + 4.9) * 0.62), 2.3) * smooth(1.5, 4.5, z); }
    if (lobe && ax > 4.5) d = smin(d, lobe(ax, y, z), 0.45);
    if (z > 2) {
      d = smax(d, -socket(ax, y, z), 1.25);
      d = smin(d, ridge(ax, y, z) + 0.75 * (1 - man), 1.0);
      d = smin(d, glabella(ax, y, z) + 0.55 * (1 - man), 1.1);
      d = smin(d, slope(ax, y, z), 1.5);
      d = smin(d, smin(bridge(ax, y, z), hump(ax, y, z) + 0.25 * (1 - man), 0.7), 0.85);
      let n = smin(tip(ax, y, z), wing(ax, y, z), 0.7);
      n = smin(n, septum(ax, y, z), 0.4);
      d = smin(d, n, 0.55);
      d += (0.05 + 0.06 * old) * bump(Math.hypot((y + 3.75 - lift) * 0.7, z - 8.4) - 1.0, 0.28) * smooth(0.9, 1.3, ax) * smooth(2.3, 1.7, ax) * (y > -4.4 ? 1 : 0);
      d = smax(d, -nostril(ax, y, z), 0.24);
      d += 0.12 * bump(ax, 0.42) * bump(y + 5.55, 0.8) * (z > 7 ? 1 : 0);
      const q = calm(ax, y);
      d = smin(d, Math.min(upper[0](ax, q, z), upper[1](ax, q, z)), 0.34);
      d = smin(d, Math.min(lower[0](ax, q, z), lower[1](ax, q, z)), 0.36);
      d += 0.2 * bump(ax, 1.9) * bump(y + 8.85, 0.7) * smooth(6.5, 7.5, z);
      const my = mouthY(ax), slit = Math.max(Math.abs(q - my) - 0.22 * smooth(2.6, 1.7, ax) - 0.03, ax - 2.38, 5 - z);
      d = smax(d, -Math.min(slit, cavity(ax, q, z)), 0.1);
      const front = smooth(3.5, 6, z);
      // A soft dent beside the mouth, for everybody; then what the years have drawn.
      d += front * 0.1 * bump(Math.hypot(ax - 3.0, (y + 7.35) * 0.8), 0.7);
      if (old > 0) {
        const wave = 0.18 * noise(y * 0.9, seed, 1.5), fold = ax - foldX(y) - wave, reach = bump(y + 5.8, 2.9);
        d += old * front * (0.24 * bump(fold, 0.42) - 0.22 * bump(fold - 0.75, 0.95)) * reach;
        d += old * front * 0.16 * bump(ax - 3.15 - 0.12 * (y + 8.5), 0.3) * bump(y + 8.9, 1.5);
        for (let i = 0; i < 4; i++) { const at = 3.4 + i * 1.05 + 0.28 * noise(x * 0.45, i * 7.1, seed) + 0.1 * Math.cos(x * 0.9 + i); d += old * front * (0.12 * bump(y - at, 0.24) - 0.06 * bump(y - at - 0.45, 0.4)) * smooth(5.2, 3, ax) * (0.75 + 0.5 * noise(x * 0.6, i * 3.3, 4)); }
        d += old * front * 0.2 * bump(ax - 0.6 - 0.1 * (y - 2.4), 0.2) * bump(y - 2.4, 1.2);
        d += old * front * (0.15 * bump(Math.hypot((ax - 3.1) * 0.55, y + 1.75 + 0.1 * ax), 0.3) - 0.17 * bump(Math.hypot((ax - 3.1) * 0.5, y + 1.25), 0.55));
        for (let i = -1; i < 3; i++) d += old * 0.09 * bump(y + 0.3 - i * 0.6 - (ax - 5) * i * 0.3, 0.17) * bump(ax - 5.7, 1.1);
      }
      d = smin(d, rim(ax, y, z), 0.9);
      d = smin(d, pouch(ax, y, z) + 0.5 * old, 1.3);
      const ex = ax - EYE[0], ey = y - EYE[1], ez = z - EYE[2], r = Math.hypot(ex, ey, ez);
      if (r < 3 && ez > -1.3) {
        const { az, el, top, bottom } = almond(ex, ey, ez), hole = ball * Math.max(el - top, bottom - el, Math.abs(az) - 0.99);
        let lid = r - (ball + 0.2) + 1.6 * smooth(-0.25, -1.2, ez);
        lid = smax(lid, -hole - 0.02, 0.1);
        // The crease of the upper lid, and the skin that hangs over it with age.
        lid += (0.12 - 0.05 * old) * bump(el - top - 0.27, 0.16) * smooth(1.3, 0.8, Math.abs(az));
        d = smin(d, lid, el < 0 ? 0.95 : 0.7);
        d = smax(d, -Math.max(hole, r - 1.85), 0.08);
        d = Math.max(d, -Math.max(r - ball + 0.12, Math.abs(el) - 0.66));
      }
    }
    return d + (0.025 + 0.045 * old) * fbm(x * 0.55 + seed, y * 0.55, z * 0.55, 3) + 0.012 * old * noise(x * 2.3, y * 2.3, z * 2.3);
  };

  const eye = [EYE, [-EYE[0], EYE[1], EYE[2]]];
  const [R, G, B] = skin, { flush: red = 1, brow = [1.62, 0.5, 0.42], lipstick = [0.4, 0.19, 0.175], beard = 0, lash = 0.6, ink = null } = o;
  const paint = (x0, high0, z) => {
    const x = slender(x0, high0), y = long(high0), ax = Math.abs(x), m = fbm(x * 0.7 + 9 + seed, y * 0.7, z * 0.7, 3) * (1 - even), front = smooth(3, 6, z), near = (cx, cy, r) => bump(Math.hypot(ax - cx, y - cy), r) * front;
    const auricle = smooth(6.6, 7.6, ax) * smooth(-4.5, -3.5, y) * smooth(3, 2, y) * smooth(1, 0, z);
    const flush = clamp(red * (0.45 * near(0, -3.4, 2.0) + 0.34 * near(4.5, -2.7, 3.0) + 0.2 * near(0, -9.9, 2.2) + 0.4 * auricle + 0.18 * m));
    const q = calm(ax, y), upperEdge = -6.02 - 0.24 * ax - 0.12 * bump(ax, 0.5), lip = (q > mouthY(ax) ? smooth(upperEdge + 0.08, upperEdge - 0.16, q) : smooth(-8.32 + 0.38 * ax, -8.06 + 0.38 * ax, q)) * smooth(2.6, 2.25, ax) * smooth(6.9, 7.5, z);
    // Another kind of skin has no light of its own in the mouth: all of the hollow is dark then.
    const plain = matter === 'skin', inside = plain ? smooth(7.6, 6.7, z) * bump(ax, 2.7) * bump(y + 7, 1.5) : smooth(8.0, 7.4, z) * smooth(0.3, 0.1, Math.abs(cavity(ax, q, z)));
    const shadeE = near(3.2, -1.2, 1.7) * (0.02 + 0.13 * old) + near(3.1, 1.1, 1.3) * 0.1, spots = smooth(0.3, 0.5, noise(x * 1.5, y * 1.5, z * 1.5 + 5 + seed)) * (0.02 + 0.13 * old), mole = smooth(0.62, 0.72, noise(x * 3.1 + 4, y * 3.1, z * 3.1)) * 0.2 * (1 - old) * (1 - even) * near(3, -3, 4);
    const deep = shadeE + spots + mole;
    let c = [R * (1 + 0.09 * m - deep) + 0.05 * flush, G * (1 + 0.11 * m - 0.22 * flush - deep * 1.2), B * (1 + 0.11 * m - 0.2 * flush - deep * 1.2)];
    c = c.map((v, i) => mix(v, lipstick[i], (0.85 - 0.45 * old) * lip));
    c = c.map((v, i) => mix(v, (plain ? [0.16, 0.045, 0.045] : [0.035, 0.01, 0.01])[i], inside));
    // Lashes: a dark rim along the edge of the upper lid.
    const ex = ax - EYE[0], ey = y - EYE[1], ez = z - EYE[2], r = Math.hypot(ex, ey, ez);
    if (r < 2.2 && ez > 0) { const { az, el, top, bottom } = almond(ex, ey, ez), rim = bump(el - top - 0.03, 0.13) * smooth(1.25, 1.0, Math.abs(az)) + 0.4 * bump(el - bottom + 0.03, 0.09) * smooth(1.2, 0.9, Math.abs(az)); c = c.map((v) => v * (1 - lash * clamp(rim))); }
    const [by, bow, thick] = brow, line = by + bow * bump(ax - 3.7, 3.0) - 0.2 * smooth(4.4, 5.6, ax), w = thick * mix(1, 0.45, smooth(2.6, 5.4, ax)), hair = smooth(w + 0.22, w - 0.12, Math.abs(y - line)) * smooth(0.95, 1.5, ax) * smooth(5.45, 5.0, ax) * front;
    if (ink) c = c.map((v, i) => mix(v, ink[i], 0.8 * hair));
    const edge = mix(-5.0, -2.8, smooth(4.2, 6.5, ax)), stub = beard * smooth(edge + 0.5, edge - 1.3, y) * smooth(-13, -11, y) * (1 - lip) * (1 - bump(Math.hypot(ax - 3.8, y + 5.2), 1.4) * 0.7) * smooth(-4, 1, z);
    const oil = near(0, -2.5, 2.4) * 0.07 + near(0, 4.5, 3.5) * 0.05 + lip * 0.2;
    return { c, rough: 0.57 - oil + 0.05 * m, metal: 0, wear: 0, glow: flush, mask: Math.max(o.browHair === false ? 0 : hair, stub) };
  };
  const keen = o.keen ?? null;
  const kept = (x, y, z) => { const ax = Math.abs(x); return ax > 6.3 && z < 0.2 && y > -5 ? { head: 1 } : bones(x, y, z); };
  const white = [0.78, 0.74, 0.71];
  const parts = ({ left = true, right = true, error = 0.008, hi = 9.5, bottom = -22 } = {}) => {
    const list = [{ name: 'skin', kind: matter, f, lo: [-9.6, bottom, -8], hi: [9.6, hi, 13], v: 0.125, error, weight: (x, y, z) => (keen ? keen(x, y, z) : y < -12.5 ? 0.35 : z < 1 ? (Math.abs(x) > 6.2 ? 0.75 : 0.35) : z > 5.5 ? (ink && y > 1.2 && y < 3 && Math.abs(x) < 6 ? 2.4 : y < -5.8 && y > -8.6 && Math.abs(x) < 3 ? 1.6 : 1.3) : 0.8), paint, bones: kept, soft: 0.05, worn: 0 }];
    for (const [on, side, c] of [[left, 'L', eye[0]], [right, 'R', eye[1]]]) if (on) {
      list.push({ name: `eye${side}`, kind: 'eye', whole: true, f: sphere(c, ball), lo: [c[0] - ball - 0.3, c[1] - ball - 0.3, c[2] - 0.2], hi: c.map((v) => v + ball + 0.3), v: 0.105, error: 0.0016, weight: (x, y, z) => (z - c[2] > ball * 0.8 ? 1 : 0.3), worn: 0, bones: only(`eye${side}`), paint: (x, y, z) => ({ c: white, rough: 0.12, metal: 0, mask: Math.acos(clamp((z - c[2]) / ball, -1, 1)) / 1.78 }) });
    }
    const ivory = coat(matter === 'skin' ? [0.74, 0.69, 0.6] : [0.42, 0.38, 0.33], { rough: 0.3, vary: 0.08 }), teeth = (up) => { const g = rig.teeth(up); return (x, y, z) => g(slender(x, y), long(y), z); };
    for (const up of [true, false]) list.push({ name: up ? 'teethU' : 'teethD', kind: 'bone', f: teeth(up), whole: true, lo: [-3.8, drawn(up ? -7.4 : -9), 5], hi: [3.8, drawn(up ? -5.4 : -7.2), 9], v: 0.13, error: 0.03, worn: 0, bones: only(up ? 'head' : 'jaw'), paint: ivory });
    return list;
  };
  /** Lashes and brows of their own, for a face whose paint would be too coarse for them. */
  const lashes = () => {
    const line = (s, low) => Array.from({ length: 9 }, (_, i) => {
      const az = mix(low ? -0.6 : -0.74, low ? 0.9 : 1.02, i / 8), k = Math.max(0, 1 - Math.pow(Math.abs(az) / 0.99, 2.4)), up = low ? -0.31 * eyes * k - 0.03 : 0.5 * eyes * Math.pow(k, 0.85) + 0.04 - 0.06 * az * k;
      const T = Math.tan(up + tilt * az), ex = az * ball, rho = ball + (low ? 0.17 : 0.24), ez = Math.sqrt(Math.max(0.02, (rho * rho - ex * ex * (1 + 0.36 * T * T)) / (1 + T * T)));
      return [s * (EYE[0] + ex), EYE[1] + T * Math.hypot(ez, 0.6 * ex), EYE[2] + ez];
    });
    const one = (low) => join(...[1, -1].map((s) => pipe(line(s, low), (_, k) => (low ? 0.045 : 0.075 + 0.05 * smooth(0, 0.75, k)) * (k > 0.93 ? 0.6 : 1), 3)));
    const box = { lo: [-EYE[0] - 2, EYE[1] - 1.5, EYE[2] - 0.6], hi: [EYE[0] + 2, EYE[1] + 1.5, EYE[2] + 2.2] }, dark = coat([0.03, 0.02, 0.018], { rough: 0.7 });
    return [['U', one(false)], ['D', one(true)]].map(([n, g]) => ({ name: `lash${n}`, kind: 'cloth', whole: true, f: g, ...box, v: 0.075, error: 0.006, worn: 0, paint: dark, bones: (x) => ({ [`lid${n === 'U' ? 'U' : 'L'}${x > 0 ? 'L' : 'R'}`]: 1 }) }));
  };
  const brows = ({ line, wide, from = 1.3, to = 5.4, high: up = 0.09, tone = [0.05, 0.032, 0.026] }) => ({
    name: 'brows', kind: 'hair', whole: true, v: 0.1, error: 0.006, worn: 0, lo: [-to - 0.3, line(from) - 1, 5], hi: [to + 0.3, line(4) + 0.8, 10], paint: coat(tone, { rough: 0.75, vary: 0.15, mask: 0 }), bones: kept,
    f: (x, y, z) => { const ax = Math.abs(x), e = Math.max(Math.abs(y - line(ax)) - wide(ax), from - ax + 0.25 * (y - line(from)), ax - to); return e > 0.6 ? e : smax(f(x, y, z) - up * smooth(0.05, -0.12, e) - 0.012, e, 0.05); },
  });
  return { f, paint, bones: kept, parts, lashes, brows };
}

// ---- hair --------------------------------------------------------------------------------------
/**
 * Many locks at once. Each is { p: points, r: radius, flat, tip, grooves, seed }: a flat ribbon of strands that lies across the way out from
 * `middle` and ends in a point. Locks that are far away cost next to nothing.
 */
export function locks(list, middle = [0, 2.5, -1.5]) {
  const all = list.map((l, n) => {
    const p = curve(l.p, l.steps ?? 6), at = [0], { r, flat = 1.7, tip = 0.12, root = 0.75, grooves = 3, depth = 0.16 } = l;
    for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]));
    const lo = [0, 1, 2].map((k) => Math.min(...p.map((q) => q[k])) - r), hi = [0, 1, 2].map((k) => Math.max(...p.map((q) => q[k])) + r);
    return { p, at, whole: at.at(-1), lo, hi, r, flat, tip, root, grooves, depth, n: n * 1.7 + (l.seed ?? 0) };
  });
  const f = (x, y, z) => {
    let best = 1e3;
    for (const l of all) {
      const bx = Math.max(l.lo[0] - x, 0, x - l.hi[0]), by = Math.max(l.lo[1] - y, 0, y - l.hi[1]), bz = Math.max(l.lo[2] - z, 0, z - l.hi[2]), far = Math.hypot(bx, by, bz);
      if (far > best || (far > 1.5 && far >= best)) continue;
      if (far > 2.5) { best = Math.min(best, far); continue; }
      let near = Infinity, k = 0, dx = 0, dy = 0, dz = 0, tx = 0, ty = 0, tz = 0, way = 0;
      const { p } = l;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz)), ex = px - ux * h, ey = py - uy * h, ez = pz - uz * h, q = ex * ex + ey * ey + ez * ez;
        if (q < near) { near = q; dx = ex; dy = ey; dz = ez; tx = ux; ty = uy; tz = uz; way = mix(l.at[i], l.at[i + 1], h); }
      }
      k = way / l.whole;
      // Across: along the lock x outwards.
      let ox = x - dx - middle[0], oy = y - dy - middle[1], oz = z - dz - middle[2];
      const t = Math.hypot(tx, ty, tz) || 1; tx /= t; ty /= t; tz /= t;
      const s = ox * tx + oy * ty + oz * tz; ox -= s * tx; oy -= s * ty; oz -= s * tz;
      const w = Math.hypot(ox, oy, oz) || 1; ox /= w; oy /= w; oz /= w;
      const up = dx * ox + dy * oy + dz * oz, side = dx * (ty * oz - tz * oy) + dy * (tz * ox - tx * oz) + dz * (tx * oy - ty * ox);
      const width = l.r * Math.min(mix(l.root, 1, smooth(0, 0.3, k)), 1) * Math.pow(Math.max(0, 1 - Math.pow(k, 2.6)), 0.75) + l.tip * (k > 0.98 ? 0.6 : 1);
      const twist = side + 0.18 * l.r * Math.sin(way * 1.1 + l.n), e = Math.hypot(up * l.flat, side, dx * tx + dy * ty + dz * tz), groove = l.depth * l.r * Math.abs(Math.sin((twist / l.r) * l.grooves + l.n));
      const v = (e - width) / (e > 1e-3 ? mix(1, l.flat, Math.abs(up * l.flat) / (e + 1e-6)) : 1) + groove * smooth(1.05, 0.5, k) * 0.8;
      if (v < best) best = v;
    }
    return best;
  };
  return f;
}

/** Bounds of a list of locks. */
export const reach = (list, more = 0.8) => {
  const q = list.flatMap((l) => curve(l.p, 4).flatMap((p) => [p.map((v) => v - l.r - more), p.map((v) => v + l.r + more)]));
  return { lo: [0, 1, 2].map((k) => Math.min(...q.map((p) => p[k]))), hi: [0, 1, 2].map((k) => Math.max(...q.map((p) => p[k]))) };
};
/** 0 to 1, always the same for the same number. */
export const chance = (n) => { const s = Math.sin(n * 91.17 + 3.7) * 4375.85; return s - Math.floor(s); };

/** A way over an ellipsoid (middle c, half axes r) past the given directions, `lift` cm above it, that swings from side to side. */
export function over(c, r, ways, { lift = 0, end = lift, wave = 0, waves = 2, phase = 0, n = 9 } = {}) {
  const unit = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); }, line = curve(ways.map(unit), 12).map(unit), at = (t) => line[Math.round(t * (line.length - 1))];
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), d = at(t), a = at(Math.max(0, t - 0.1)), b = at(Math.min(1, t + 0.1)), side = unit([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
    const w = t * waves * Math.PI * 2 + phase, s = wave * Math.sin(w) * smooth(0, 0.25, t), h = mix(lift, end, t) + 0.35 * wave * Math.cos(w);
    return [0, 1, 2].map((k) => c[k] + d[k] * (r[k] + h) + side[k] * s);
  });
}

// ---- clothes -----------------------------------------------------------------------------------
/** A stand-up collar, open in front: the sheet, the cord along its edge, and what they are made from. */
export function collar({ radius = 9, grow = 1.4, top = -11, drop = 0.2, open = 4, back = -3.4, thick = 0.42, cord = 0.42, foot = -23, rise = 0.05, squash = 0.93, round = 1.6 } = {}) {
  const flare = (x, y, z) => { const k = (y + 21) / 11; return Math.hypot(x * squash, z - back - 0.7 * k) - (radius + grow * k + 0.4 * k * k); };
  const cut = (x, y, z) => smax(open + (y + 20) * 0.36 - Math.abs(x) + Math.max(0, 4 - z) * 0.9, y - top + drop * Math.max(0, z) - rise * Math.abs(x), round);
  return {
    flare, cut,
    sheet: (x, y, z) => smax(smax(Math.abs(flare(x, y, z)) - thick, cut(x, y, z), 0.25), foot - y, 0.3),
    piping: (x, y, z) => Math.max(Math.hypot(cut(x, y, z) + 0.1, flare(x, y, z) * 0.85) - cord, foot - y),
    /** Where the collar is, as way around and height: for patterns that lie on it. */
    flat: (x, y, z) => [Math.atan2(x, z - back) * radius, y],
  };
}
/** Scrollwork in the plane, as the distance to its lines: a vine with a curl in every bend. */
export function scroll(u, v, cell = 2.8, turns = 1.4) {
  const i = Math.floor(u / cell), s = i & 1 ? -1 : 1, a = u - (i + 0.5) * cell, b = v * s, vine = Math.abs(b - cell * 0.3 * Math.cos((a / cell) * Math.PI) + cell * 0.12) * 0.75;
  const cx = a * s, cy = b + cell * 0.12, o = Math.hypot(cx, cy), w = Math.atan2(cy, cx) / (2 * Math.PI), pitch = (cell * 0.3) / turns, k = o / pitch - w;
  const curl = o < cell * 0.32 ? Math.abs(k - Math.round(k)) * pitch : 9;
  return Math.min(vine, curl, Math.max(0, o - 0.14));
}
/** Lines of a pattern laid on a surface as raised wire. */
export const wire = (surface, line, { width = 0.17, high = 0.14 } = {}) => (x, y, z) => { const d = surface(x, y, z); return Math.abs(d) > 1.2 ? Math.abs(d) - 0.3 : Math.max(Math.hypot(Math.max(0, line(x, y, z)), d) - width, -d - 0.12, d - high); };
/** Where a surface lies when one looks at it from the front at x, y, and which way it faces there. */
export function onto(f, x, y, z = 24) {
  for (let i = 0; i < 200; i++) { const d = f(x, y, z); if (d < 0.004) break; z -= d * 0.6; }
  const e = 0.2, n = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...n);
  return { at: [x, y, z], out: n.map((v) => v / l) };
}
/** A soft roll of cloth around the neck, lower in front, that hides where the skin ends. */
export const roll = ({ at = [0, -17.6, -3.2], radius = 6.0, high = 2.2, thick = 0.6 } = {}) => lathe(at, [0, 1, 0.36], (a, o, w) => slab(a + 0.12 * Math.sin(w * 3), o + 0.1 * a, 0, radius, high, thick, thick * 0.9) - 0.07 * Math.sin(a * 3.1 + Math.sin(w * 2)));
/** Parts name their errors relative to each other; this brings a whole figure to the size that a file may have. */
export const sized = (k, parts) => parts.map((p) => ({ ...p, error: (p.error ?? 0.02) * k }));
