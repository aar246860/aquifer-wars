/** What the men of the rig share: flesh on the bones of human(), hair, beards, ears. */
import { human } from '../face.mjs';
import { bump, clamp, ellipsoid, limb, mix, noise, smax, smin, smooth } from '../sdf.mjs';
import { facial, fur } from './common.mjs';

/** A head with cheeks, a chewing muscle, lids that hang a little, and ears if they are seen. `eyes` darkens the white of the eyes. */
export function crewman(o = {}) {
  const { fat = 1, hood = 1, broad = 0.35, ears = false } = o, base = human(o);
  const cheek = ellipsoid([4.35, -4.7, 4.1], [2.5, 3.7, 2.75]), chew = limb([5.5, -2.6, 1.3], [5.15, -7.4, 1.5], 1.5, 1.55), temple = ellipsoid([4.9, 3.0, 3.7], [2.0, 3.0, 2.6]), nape = limb([5.6, -4, -3], [5.0, -9, -3.4], 1.9, 1.9);
  const wing = ellipsoid([1.12, -3.95, 9.05], [0.62, 0.62, 0.95]), fold = limb([2.1, 1.35, 8.2], [4.75, 0.95, 6.75], 0.36, 0.42), wet = limb([0, -7.72, 8.62], [1.5, -7.6, 8.1], 0.42, 0.3);
  const f = (x, y, z) => {
    const ax = Math.abs(x), nx = Math.sign(x) * (ax - broad * smooth(3.6, 7, ax) * smooth(4, -2, y));
    let d = base.f(nx, y, z);
    d = smin(d, cheek(ax, y, z) + 0.45 * (1 - fat), 1.9);
    d = smin(d, chew(ax, y, z), 1.8);
    d = smin(d, temple(ax, y, z), 1.8);
    d = smin(d, nape(ax, y, z), 2.2);
    if (z > 5) {
      d = smin(d, wing(ax, y, z), 0.4);
      d = smin(d, fold(ax, y, z) + 0.25 * (1 - hood), 0.55);
      if (y > -8.6 && y < -7.2) d = smin(d, wet(ax, y, z), 0.3);
    }
    return ears ? smin(d, ear(ax, y, z), 0.35) : d;
  };
  // Around hair that stands off, the skin is grown over thinly.
  const paint = (x, y, z) => { const s = base.paint(x, y, z), m = o.stubble?.(x, y, z) ?? 0; return { ...s, mask: Math.max(s.mask, 0.9 * m) }; };
  return { ...base, f, paint };
}

/** The shell of an ear: a rim, a hollow, a lobe. */
const [CA, SA] = [Math.cos(0.42), Math.sin(0.42)];
function ear(ax, y, z) {
  if (ax < 5 || Math.abs(y + 1.9) > 5 || Math.abs(z + 1.4) > 4) return 9;
  // u runs to the back along the shell, w away from the head.
  const px = ax - 7.0, pz = -(z + 0.4), u0 = pz * CA + px * SA, w = px * CA - pz * SA, v = y + 1.7, u = u0 - 0.18 * v - 1.35;
  const wide = 1.75 + 0.3 * smooth(-3, 1.5, v), r = Math.hypot(u / wide, v / 3.25), e = (r - 1) * 1.9;
  // A dish with a rolled rim, a second ridge inside it, the deep bowl before the canal, then lobe and stand.
  const dish = 0.55 * smooth(0.95, 0.75, r), bowl = 0.55 * bump(Math.hypot(u + 0.45, (v + 0.5) * 0.8), 1.25), ridge = 0.42 * bump(r - 0.55, 0.17) * smooth(-0.9, 0.1, u) * smooth(-2.6, -1.4, v);
  const sheet = smax(smax((w + dish + bowl - ridge - 0.55) * 0.8, -w - 0.95, 0.2), e, 0.3), rim = Math.hypot(e + 0.24, w - 0.55) - 0.4 + 0.5 * smooth(-1.4, -2.6, v), lobe = ellipsoid([0, 0, 0], [0.95, 1.05, 0.5])(u + 0.45, v + 2.75, w - 0.1), stand = ellipsoid([0, 0, 0], [0.42, 0.65, 0.55])(u + 1.35, v + 0.6, w - 0.25);
  return smin(smin(sheet, rim, 0.32), Math.min(lobe, stand), 0.35);
}

/** The parts of the face, with whites that are not brighter than the skin around them. */
export const headOf = (face, white = 0.8, options = {}) => facial(face, options).map((p) => p.name === 'skin' ? { ...p, weight: (x, y, z) => (Math.abs(x) > 6.7 && y > -5.5 && z < 1.4 ? 1.3 : p.weight(x, y, z)) } : p.kind !== 'eye' ? p : { ...p, paint: (...a) => { const s = p.paint(...a); return { ...s, c: s.c.map((v) => v * white) }; } });

/**
 * Brows: a thin piece of skin on the ridge with the hairs painted on it, so that its edge is lost in the skin around it.
 * The hairs are short strokes; they stand up near the nose and lie down towards the temple. They go where the brow goes.
 */
export const brows = (face, colour, { high = 0.09, lift = 0, tall = 0.6, error = 0.0017 } = {}) => {
  /** 1 in the middle of the brow, 0 at its edge, less outside. */
  const inner = (ax, y) => {
    const bow = 1.62 + lift + 0.42 * bump(ax - 3.7, 2.6) + 0.07 * (ax - 2), half = tall * mix(0.2, 1, smooth(5.8, 2.7, ax)) * mix(0.72, 1, smooth(0.9, 1.9, ax));
    return Math.min(1 - Math.abs((y - bow) / half) ** 1.7, (ax - 0.85) / 0.75, (5.85 - ax) / 1.1);
  };
  /** -1 between the hairs, 1 on them. */
  const stroke = (ax, y) => { const lean = mix(0.35, 2.6, smooth(1.2, 4.2, ax)), a = (ax - lean * (y - 1.7)) / Math.hypot(1, lean); return clamp(1.5 * noise(a * 4.6, (y + ax * 0.4) * 0.9, 3) + 0.5 * noise(a * 9.5, y * 1.4, 8), -1, 1); };
  // Beyond its edge it sinks under the skin.
  const f = (x, y, z) => { const ax = Math.abs(x), s = face.f(x, y, z), k = inner(ax, y); return k < -1.7 ? s + 0.7 : s - 0.02 - high * smooth(-0.3, 0.8, k) * (0.72 + 0.28 * stroke(ax, y)) + 0.16 * smooth(-0.35, -1.5, k); };
  const paint = (x, y, z, n, edge) => {
    const s = face.paint(x, y, z), ax = Math.abs(x), k = inner(ax, y), h = smooth(-0.55, 0.75, k + 0.5 * stroke(ax, y)) * (0.8 + 0.2 * stroke(ax, y)), c = colour(x, y, z);
    return { ...s, c: s.c.map((v, i) => mix(v, c[i] * (0.85 + 0.25 * stroke(ax, y)), h)), rough: mix(s.rough, 0.72, h), mask: 0.5 * h };
  };
  return { name: 'brows', kind: 'skin', f, lo: [-6.6, 0, 4], hi: [6.6, 4, 11], v: 0.085, error, worn: 0, soft: 0.05, paint, bones: face.bones };
};

/** How deep a full beard is at a place: `full` on the cheeks, more on the chin; the lips stay free. `line` lifts its edge on the cheek. */
export const bearded = ({ full = 1, chin = 1.4, line = 0, lip = 0.8 } = {}) => (x, y, z) => {
  const ax = Math.abs(x), wave = 0.35 * noise(x * 1.7, 4, z * 1.7) + 0.38 * noise(x * 4.1, 9, z * 4.1), edge = mix(-5.0 - 0.1 * ax, -3.0 + line, smooth(2.6, 6.4, ax)) + wave * smooth(1.5, 3.5, ax);
  const under = z < 4.5 ? y + 11.3 + 0.6 * (4.5 - z) : 9, side = z + 0.8 + 0.25 * Math.min(0, y + 4), free = Math.hypot(ax / 2.5, (y + 7.45 - 0.1 * ax) / 0.88) - 1;
  // Short where it begins on the cheek, long on the jaw; the moustache is a bow that sinks to both sides.
  const top = mix(smooth(-0.1, 0.8, edge - y), 0.14 * smooth(-0.1, 0.3, edge - y) + 0.86 * smooth(0.1, 4.4, edge - y), smooth(2.8, 4.6, ax)), body = full + chin * smooth(-8.4, -10.6, y) * smooth(4.8, 1.2, ax) * smooth(1, 5, z);
  const bow = -5.72 - 0.05 * ax - 0.1 * ax * ax, tash = lip * Math.max(0, 1 - ((y - bow) / 0.95) ** 2) * smooth(4.2, 2.6, ax) * (1 - 0.3 * bump(ax, 0.35)) * smooth(5, 7, z);
  return Math.max(Math.min(top, smooth(-0.1, 0.42, free), smooth(0, 1.4, under), smooth(0, 1.6, side)) * body * mix(0.62, 1, smooth(1.8, 3.4, ax) + smooth(-8, -9, y)) * mix(1, 0.6, smooth(4.6, 7, ax)), Math.min(tash, lip * smooth(-0.35, 0.25, free))) - 0.04;
};
/** Where the skin beside such a beard is grown over. */
export const shadow = ({ line = 0 } = {}) => (x, y, z) => { const ax = Math.abs(x), edge = mix(-5.0 - 0.1 * ax, -3.0 + line, smooth(2.6, 6.4, ax)); return smooth(-2.1, -0.4, edge - y + 0.35 * noise(x * 1.7, 4, z * 1.7)) * smooth(2.4, 3.4, ax) * smooth(-13, -11.5, y) * smooth(-2, 0, z); };
/** Bones of a beard: all of it hangs on the jaw, also what reaches down before the neck. */
export const hang = (face) => (x, y, z) => face.bones(x * 0.97, Math.max(y, -10.6), Math.max(z - 0.3, 1.2));
export { fur };
