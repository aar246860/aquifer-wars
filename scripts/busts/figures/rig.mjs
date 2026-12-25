/** How plates, rams and bolts of the large figures are put together. */
import { bump, disc, join, limb, noise, slab, smax, turned } from '../sdf.mjs';

/** Something modelled about its own middle, set down at c and turned. */
export const put = (f, c, r = [0, 0, 0]) => turned((x, y, z) => f(x - c[0], y - c[1], z - c[2]), c, r);
/** A plate cut from thick steel: corners taken off at 45 degrees. */
export const cut = (h, ch, r = 0.14) => (x, y, z) => {
  const a = Math.abs(x) - h[0], b = Math.abs(y) - h[1], c = Math.abs(z) - h[2], k = 0.7071;
  return smax(smax(smax(a, b, r), c, r), Math.max((a + b + ch) * k, (b + c + ch) * k, (a + c + ch) * k), r);
};
/** The same, smaller or larger, about c. */
export const sized = (f, c, k) => (x, y, z) => f(c[0] + (x - c[0]) / k, c[1] + (y - c[1]) / k, c[2] + (z - c[2]) / k) * k;
export const both = (f) => (x, y, z) => f(Math.abs(x), y, z);
export const dents = (x, y, z) => 0.09 * noise(x * 0.22, y * 0.22, z * 0.22);
export const cell = (i, j, s) => { const q = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); };
/** Distance to the edge of the square that a place belongs to, when squares split in four `deep` times wherever `fine` asks for it. */
export const quad = (u, v, s, deep, fine) => {
  for (let i = 0; i < deep; i++) { const a = (Math.floor(u / s) + 0.5) * s, b = (Math.floor(v / s) + 0.5) * s; if (!fine(a, b, s)) break; s /= 2; }
  const a = u / s - Math.floor(u / s) - 0.5, b = v / s - Math.floor(v / s) - 0.5;
  return { edge: (0.5 - Math.max(Math.abs(a), Math.abs(b))) * s, size: s, id: cell(Math.floor(u / s), Math.floor(v / s), s), far: Math.max(Math.abs(a), Math.abs(b)) * 2 };
};
export const some = (share) => (a, b, s) => cell(a, b, s) < share;
export const groove = (u, v, s, share = 0.45, w = 0.24, d = 0.24) => d * bump(quad(u + 50, v + 50, s, 2, some(share)).edge, w);
/** A cut plate with the seams of panels on its faces, in its own coordinates, so that they run along its edges. */
export const panelled = (h, ch, s, share = 0.4) => { const f = cut(h, ch); return (x, y, z) => f(x, y, z) + (Math.abs(x) / h[0] > Math.abs(z) / h[2] ? groove(z, y, s, share) : groove(x, y, s, share)); };
export const bolt = (c, axis, r = 0.42) => disc(c, axis, r, 0.22, 0.08);
/** Hydraulic ram: a thick sleeve, a bright rod, an eye at either end. */
export const ram = (a, b, r, share = 0.56) => { const m = a.map((v, i) => v + (b[i] - v) * share); return { sleeve: join(limb(a, m, r), limb(m.map((v, i) => v - (b[i] - a[i]) * 0.04), m, r * 1.22), limb(a, a.map((v, i) => v + (b[i] - v) * 0.05), r * 1.25)), rod: limb(m, b, r * 0.52) }; };
/** A convex solid between planes [normal, distance] about c, as if ground from a stone; `r` rounds its edges. */
export const facets = (c, planes, r = 0.16) => { const q = planes.map(([n, d]) => { const l = Math.hypot(...n); return [n[0] / l, n[1] / l, n[2] / l, d]; }); return (x, y, z) => { let d = -99; for (const [a, b, e, f] of q) d = smax(d, (x - c[0]) * a + (y - c[1]) * b + (z - c[2]) * e - f, r); return d; }; };
/** Something modelled along a limb from a towards b: f(across, along, out). `side` is about where `across` points; for a limb that hangs down `out` is to the front. */
export const on = (a, b, f, side = [1, 0, 0]) => {
  const l = Math.hypot(...b.map((v, i) => v - a[i])), t = b.map((v, i) => (v - a[i]) / l), h = side[0] * t[0] + side[1] * t[1] + side[2] * t[2], u = side.map((v, i) => v - h * t[i]), m = Math.hypot(...u), e = u.map((v) => v / m), o = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]];
  return (x, y, z) => { const p = x - a[0], q = y - a[1], w = z - a[2]; return f(p * e[0] + q * e[1] + w * e[2], p * t[0] + q * t[1] + w * t[2], p * o[0] + q * o[1] + w * o[2]); };
};
