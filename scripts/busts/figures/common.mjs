/** What several figures share. */
import { EYE, EYE_R, FACE_BONES } from '../face.mjs';
import { clamp, fbm, mix, noise } from '../sdf.mjs';

export const BASE_BONES = [['body', null, [0, -24, -4]], ['neck', 'body', [0, -15, -3.5]], ['head', 'neck', [0, -6, -2]]];
export const HUMAN_BONES = [...BASE_BONES, ...FACE_BONES];
export const only = (bone) => () => ({ [bone]: 1 });

/** Paint, enamel, steel: one colour that is never quite even. `dirt` darkens what lies deep. */
export const coat = (c, { rough = 0.5, metal = 0, vary = 0.12, wear = 0, mask, glow } = {}) => (x, y, z, n, edge) => {
  const m = fbm(x * 0.35 + 3, y * 0.35, z * 0.35, 3), q = noise(x * 1.9, y * 1.9, z * 1.9), dark = edge < 0 ? edge * 0.35 : 0;
  return {
    c: c.map((v) => clamp(v * (1 + vary * m * 2 + vary * 0.4 * q + dark))), rough: clamp(rough + 0.12 * m - 0.05 * edge, 0.05, 1), metal,
    wear: clamp(wear + 0.2 * m), glow: glow ?? 0, mask: typeof mask === 'function' ? mask(x, y, z) : mask ?? 0,
  };
};

/** The parts of a face. Hidden eyes are left out. */
export function facial(face, { left = true, right = true } = {}) {
  const parts = [{ name: 'skin', kind: 'skin', f: face.f, lo: [-9.5, -22, -8], hi: [9.5, 9, 13], v: 0.13, error: 0.012, weight: (x, y, z) => (y < -12 || z < 1 ? 0.4 : z > 5.5 ? 1.25 : 0.8), paint: face.paint, bones: face.bones, soft: 0.05, worn: 0 }];
  for (const [on, side, s] of [[left, 'L', 1], [right, 'R', -1]]) if (on) {
    const c = [EYE[0] * s, EYE[1], EYE[2]];
    // `mask` is the angle from the middle of the pupil; the shader draws the iris from it.
    parts.push({ name: `eye${side}`, kind: 'eye', whole: true, f: (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - EYE_R, lo: c.map((v) => v - 1.6), hi: c.map((v) => v + 1.6), v: 0.16, error: 0.008, worn: 0, bones: only(`eye${side}`), paint: (x, y, z) => ({ c: [0.74, 0.68, 0.64], rough: 0.12, metal: 0, mask: Math.acos(clamp((z - c[2]) / EYE_R, -1, 1)) / 1.6 }) });
  }
  const ivory = coat([0.74, 0.68, 0.56], { rough: 0.3, vary: 0.08 });
  for (const up of [true, false]) parts.push({ name: up ? 'teethU' : 'teethD', kind: 'bone', whole: true, f: face.teeth(up), lo: [-3.8, up ? -7.4 : -9, 5], hi: [3.8, up ? -5.4 : -7.2, 9], v: 0.12, error: 0.02, worn: 0, bones: only(up ? 'head' : 'jaw'), paint: ivory });
  return parts;
}
/**
 * A coat of hair over a surface, as deep as `depth(x, y, z)` says (nothing where that is 0 or less), in clumps that hang down
 * or are combed `back`. Give the part the kind `hair`, with mask 0 for hanging and 1 for combed back, so that the shader draws the strands the same way.
 */
export const fur = (under, depth, { back = false, clump = 1, rough = 1 } = {}) => (x, y, z) => {
  const s = under(x, y, z), h = depth(x, y, z);
  if (h <= 0) return s + 0.35 - h;
  const k = clump, a = back ? noise(x * 1.5 * k, y * 1.5 * k, z * 0.2) : noise(x * 1.5 * k, y * 0.2, z * 1.5 * k), b = back ? noise(x * 4.2 * k, y * 4.2 * k, z * 0.5) : noise(x * 4.2 * k, y * 0.5, z * 4.2 * k);
  return s - h * (0.8 + 0.4 * a * rough) - 0.09 * b * rough;
};
export { mix };
