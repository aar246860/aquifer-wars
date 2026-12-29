// Clothes, limbs and other pieces that several figures wear.
import { TAU, V, add, ball, bar, box, dye, loft, pipe, sheet, sculpt, S, THREE, turned } from '/forge/sculpt.js';
import { BONE } from '/forge/rig.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const cloth = (color, more = {}) => dye(color, { metal: 0.02, wear: '#FFFFFF', ...more });
export const armour = (color, metal = 0.55, more = {}) => dye(color, { metal, wear: '#FFFFFF', ...more });

/** Flat-sided body between two outlines, never inside out. */
export function hull(g, material, lo, hi) {
  const o = loft(g, typeof material === 'string' && material[0] === '#' ? dye(material) : material, lo, hi), p = o.geometry.attributes.position, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0); let volume = 0;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); volume += a.dot(b.cross(c)); }
  if (volume < 0) { for (let i = 0; i < p.count; i += 3) { b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); p.setXYZ(i + 1, c.x, c.y, c.z); p.setXYZ(i + 2, b.x, b.y, b.z); } o.geometry.computeVertexNormals(); }
  return o;
}
/** A place of its own within a part. */
export const spot = (g, at, turn = [0, 0, 0]) => { const o = new THREE.Group(); o.position.set(...at); o.rotation.set(...turn); g.add(o); return o; };
/** Crystal with flat sides that points along `to`. */
export function crystal(g, material, at, to, r, h, n = 5) {
  const o = new THREE.Group(), d = V(...to).normalize(); o.position.set(...at); o.quaternion.setFromUnitVectors(V(0, 0, 1), d); g.add(o); const ring = (k, z, x = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + 0.3; return [Math.cos(a) * k + x, Math.sin(a) * k * 0.86, z]; });
  hull(o, material, ring(r * 0.62, 0), ring(r, h * 0.42, r * 0.06)); hull(o, material, ring(r, h * 0.42, r * 0.06), ring(r * 0.06, h, r * 0.3)); return o;
}
/** Both sides alike. */
export const pair = (f) => { for (const y of [1, -1]) f(y); };

/** Skirt or coat round the hips, open in front by `gap` radians on each side. It goes with the thighs and trails behind the way. */
export function skirt(g, material, { top = 3, bottom = -21, r = [7, 8.5], R = [11, 13], gap = 0.5, folds = 7, trim = null, rag = 0, back = 1.5, phase = 0.6 } = {}) {
  const at = (u, v) => {
    const a = gap + (1 - u) * (TAU - 2 * gap), c = Math.cos(a), n = Math.sin(a), e = v * v * 0.4 + v * 0.6, fold = 1 + 0.1 * v * Math.sin(a * folds + phase), k = 0.5 - 0.5 * c;
    return [c * (r[0] + (R[0] - r[0]) * e) * fold - back * v * v * k * 2, n * (r[1] + (R[1] - r[1]) * e) * fold, top + (bottom - top + rag * (Math.abs(Math.sin(a * 5.5 + 1)) - 0.2)) * v];
  };
  const skin = (x, y, z) => { const v = clamp((top - z) / (top - bottom)); return [BONE.thigh + (y > 0 ? 0 : 1), 0.72 * v ** 0.7 * clamp(Math.abs(y) / 5), v * v]; };
  sheet(g, material, at, 40, 8, skin);
  if (trim) { const line = (p, n) => { pipe(g, trim, p, 0.62, n).userData.skin = skin; }; line(Array.from({ length: 27 }, (_, i) => at(i / 26, 1)), 52); for (const u of [0, 1]) line(Array.from({ length: 6 }, (_, i) => at(u, i / 5)), 12); }
}
/** Cape on the back of the shoulders, in the space of the back. */
export function cape(g, material, { z = 17, long = 32, w = [9, 14], x = -6, trim = null, rag = 0, folds = 3.2, out = 4 } = {}) {
  const at = (u, v) => { const k = u * 2 - 1, wide = w[0] + (w[1] - w[0]) * v; return [x - (1 - k * k) * 2.2 - out * v * v - Math.cos(k * folds * 3 + 0.6) * 1.2 * v, k * wide, z - (long - rag * Math.abs(Math.sin(u * 13))) * v]; };
  const skin = (a, b, c) => { const v = clamp((z - c) / long); return [BONE.torso, 0, v ** 1.4]; }; sheet(g, material, at, 24, 9, skin);
  if (trim) { const line = (p, n) => { pipe(g, trim, p, 0.6, n).userData.skin = skin; }; line(Array.from({ length: 15 }, (_, i) => at(i / 14, 1)), 28); for (const u of [0, 1]) line(Array.from({ length: 7 }, (_, i) => at(u, i / 6)), 14); }
}
/** Collar or mantle: a ring of cloth from (r0, z0) to (r1, z1), open in front by `gap`; y is wider than x by `wide`. */
export function collar(g, material, { r = [6, 8], z = [17, 23], gap = 0.8, wide = 1.08, x = 0, trim = null, peak = 0, n = 26, bow = 0 } = {}) {
  const up = z[1] > z[0], at = (u, v) => { const a = gap + (up ? u : 1 - u) * (TAU - 2 * gap), k = r[0] + (r[1] - r[0]) * v + bow * Math.sin(v * Math.PI), f = Math.max(0, Math.cos(a)); return [Math.cos(a) * k + x, Math.sin(a) * k * wide, z[0] + (z[1] - z[0]) * v + peak * f * v]; };
  sheet(g, material, at, n, 4); if (trim) { pipe(g, trim, Array.from({ length: 19 }, (_, i) => at(i / 18, 1)), 0.55, 38, false); if (gap > 0.05) for (const u of [0, 1]) pipe(g, trim, Array.from({ length: 5 }, (_, i) => at(u, i / 4)), 0.55, 8); }
}
/** Sleeve or trouser leg with folds that gather at its end. */
export function sleeve(g, material, r, r2, l, { fine = null, chisel = 2.2, cell = 1.3 } = {}) { const m = Math.max(r, r2) + 1.4; return sculpt(g, material, S.rod([0, 0, 0], [0, 0, l], r, r2), { lo: [-m, -m, -m], hi: [m, m, l + m], cell, chisel, fine: fine ?? ((x, y, z) => 0.32 * Math.sin(z * 1.9 + x * 0.6 + Math.sin(y * 0.8) * 1.2)) }); }
export const boot = (material, sole, { l = 10, w = 6.4, h = 5, cuff = null } = {}) => (g) => {
  box(g, sole, [1.8, 0, -4], [l, w, 1.6], 0.6); hull(g, material, [[-l * 0.32, w * 0.42, -2.6], [l * 0.5, w * 0.4, -2.6], [l * 0.62, 0, -2.6], [l * 0.5, -w * 0.4, -2.6], [-l * 0.32, -w * 0.42, -2.6]], [[-l * 0.28, w * 0.34, h - 1.2], [l * 0.1, w * 0.32, h - 1.2], [l * 0.24, 0, h - 1.8], [l * 0.1, -w * 0.32, h - 1.2], [-l * 0.28, -w * 0.34, h - 1.2]]);
  hull(g, sole, [[l * 0.3, w * 0.42, -2.6], [l * 0.68, w * 0.2, -2.6], [l * 0.68, -w * 0.2, -2.6], [l * 0.3, -w * 0.42, -2.6]], [[l * 0.3, w * 0.36, 0], [l * 0.52, w * 0.16, -0.6], [l * 0.52, -w * 0.16, -0.6], [l * 0.3, -w * 0.36, 0]]); if (cuff) box(g, cuff, [-0.4, 0, h - 2.4], [w * 0.95, w * 0.9, 1.6], 0.5);
};
/** Fist round something that runs through it along its own x (the weapon comes from the weapon's bone). */
export function fist(g, material, l, r = 2.3) {
  const f = S.melt(0.6, S.box([0.2, 0, l], [r * 0.95, r * 0.85, r * 0.95], 0.8), S.rod([r * 0.9, -r * 0.7, l + r * 0.3], [r * 0.9, r * 0.7, l + r * 0.3], r * 0.42), S.rod([r * 0.3, r * 0.9, l - r * 0.6], [r * 1.1, r * 0.5, l + r * 0.2], r * 0.34));
  sculpt(g, material, f, { lo: [-r * 1.6, -r * 1.7, l - r * 1.8], hi: [r * 2.1, r * 1.8, l + r * 1.9], cell: r * 0.4, chisel: 1.4, fine: (x, y) => -0.22 * Math.exp(-((Math.abs(y) - r * 0.36) ** 2) * 14) * (x > r * 0.5 ? 1 : 0) });
}
/** Riveted plate in front of a limb: bent round it, with an edge of its own. */
export function guard(g, material, { r = 4, z = [0, 8], w = 1.15, r2 = r, trim = null, rise = 0.8, x = 0 } = {}) {
  const at = (a, k, t) => { const q = k + (t ? -1.1 : 0); return [Math.cos(a) * q + x, Math.sin(a) * q]; }, n = 5, ring = (k, zz) => [...Array.from({ length: n }, (_, i) => { const a = -w + (2 * w * i) / (n - 1), c = Math.cos(a); return [...at(a, k * (1 + 0.1 * Math.max(0, c - 0.6)), 0), zz(c)]; }), ...Array.from({ length: n }, (_, i) => { const a = w - (2 * w * i) / (n - 1); return [...at(a, k, 1), zz(Math.cos(a))]; })];
  hull(g, material, ring(r, (c) => z[0] - rise * c), ring(r2, (c) => z[1] + rise * c));
  if (trim) for (const [k, q, s] of [[r, z[0], -1], [r2, z[1], 1]]) pipe(g, trim, Array.from({ length: 7 }, (_, i) => { const a = -w + (2 * w * i) / 6; return [...at(a, k * (1 + 0.1 * Math.max(0, Math.cos(a) - 0.6)), 0), q + s * rise * Math.cos(a)]; }), 0.5, 12);
}
/** Small round window: rim and light. */
export function eye(g, rim, light, [x, y, z], r, turn = [0, Math.PI / 2, 0]) { const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.set(...turn); g.add(o); turned(o, rim, [0, 0, -0.8], [[0, 0], [r + 0.8, 0], [r + 0.8, 1.4], [r, 1.9], [r - 0.1, 1.1], [0, 1.1]], 14); const b = ball(o, light, [0, 0, 0.3], r - 0.15); b.scale.z = 0.5; return o; }
export { TAU, V, add, bar, clamp };
