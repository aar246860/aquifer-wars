/** What the creatures of the stochastics share: matter and small organs. */
import { bump, clamp, curve, fbm, mix, noise, pipe, ridged, smax, smooth } from '../sdf.mjs';

/** Shell: a base colour, a hue on what looks up, tan where an edge is worn. */
export const shellOf = (base, up, tan = [0.22, 0.16, 0.1], { rough = 0.36 } = {}) => (x, y, z, n, edge) => {
  const m = fbm(x * 0.28, y * 0.28, z * 0.28, 4), q = noise(x * 0.9 + 4, y * 0.9, z * 0.9), h = clamp(n[1] * 0.5 + 0.5) * clamp(0.6 + 0.9 * m), t = clamp(edge * 0.9);
  const c = base.map((v, i) => (mix(v, up[i], h) + 0.1 * m + tan[i] * t) * (1 + 0.16 * q + Math.min(0, edge) * 0.6));
  return { c: c.map((v) => clamp(v)), rough: rough + 0.14 * m, metal: 0, wear: 0.1 * q };
};
/** Wet flesh of one colour, dark in its folds. */
export const fleshOf = (c, vary = 0.1, rough = 0.28) => (x, y, z, n, edge) => { const m = fbm(x * 0.6, y * 0.6, z * 0.6, 3); return { c: c.map((v) => clamp((v + vary * m) * (1 + 0.55 * Math.min(0, edge)))), rough, metal: 0 }; };
export const IVORY = [0.68, 0.6, 0.47], ROOT = [0.3, 0.215, 0.185];
/** Horn and teeth: from the colour of the root to that of the tip. */
export const boneOf = (base, tip, axis) => (x, y, z, n, edge) => { const k = clamp(axis(x, y, z)), m = fbm(x * 0.7, y * 0.7, z * 0.7, 3); return { c: [0, 1, 2].map((i) => clamp(mix(base[i], tip[i], k) * (1 + 0.25 * m + 0.4 * Math.min(0, edge)))), rough: 0.34, metal: 0, mask: 0.75 * (1 - k) }; };

export const lump = (x, y, z, k = 1) => k * (0.34 * fbm(x * 0.42 + 2, y * 0.42, z * 0.42, 4) + 0.32 * (ridged(x * 0.23, y * 0.3, z * 0.16, 2) - 0.5));
export const unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };

/** Where a line from outside, against `dir`, first meets the surface: the point and the normal there. */
export function touch(f, from, dir) {
  const d = unit(dir);
  let s = 30;
  for (let i = 0; i < 200; i++) { const h = f(from[0] + d[0] * s, from[1] + d[1] * s, from[2] + d[2] * s); if (h < 0.005) break; s -= h * 0.5; }
  const p = from.map((v, i) => v + d[i] * s), e = 0.4, g = [0, 1, 2].map((i) => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return f(...a) - f(...b); });
  return { p, n: unit(g) };
}
/** A gem set into a head: the ball, and the socket around it as one function for the clay. `look` is where the pupil points. */
export function gem(name, { p, n }, r, look, bones, { sink = 0.4, tall = 1, lip = 0.4, glow = 1, wide = 1.25 } = {}) {
  const c = p.map((v, i) => v - n[i] * r * sink), w = unit(look);
  return {
    c, r, n,
    socket: (x, y, z) => { const a = (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], o = Math.hypot(x - p[0] - a * n[0], y - p[1] - a * n[1], z - p[2] - a * n[2]); return Math.hypot(a - 0.05 - 0.3 * lip * noise(x * 0.9, y * 0.9, z * 0.9), o - r * 1.04) - lip * (1 + 0.55 * noise(x * 0.8 + 3, y * 0.8, z * 0.8) + 0.16 * noise(x * 3.1, y * 3.1, z * 3.1)); },
    hole: (x, y, z) => Math.hypot(x - c[0], (y - c[1]) / tall, z - c[2]) - r - 0.04,
    part: {
      name, kind: 'gem', whole: true, f: (x, y, z) => Math.hypot(x - c[0], (y - c[1]) / tall, z - c[2]) - r, lo: c.map((v) => v - r * tall - 0.4), hi: c.map((v) => v + r * tall + 0.4), v: Math.max(0.09, r * 0.11), error: 0.01, worn: 0, bones,
      paint: (x, y, z) => ({ c: [0.05, 0.06, 0.2], rough: 0.06, metal: 0, glow, mask: Math.acos(clamp(((x - c[0]) * w[0] + ((y - c[1]) / tall) * w[1] + (z - c[2]) * w[2]) / r, -1, 1)) / wide }),
    },
  };
}
/**
 * Like `pipe`, but the radius also gets the angle about the curve: 0 on the side of `up`, a quarter turn to either flank.
 * Afterwards `way`, `share` and `turn` tell where on the limb the point was.
 */
export function limbOf(points, up, radius, steps = 8) {
  const p = curve(points, steps), at = [0], u = unit(up);
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(...p[i].map((v, q) => v - p[i - 1][q])));
  const whole = at.at(-1), seg = p.slice(1).map((b, i) => {
    const a = p[i], d = b.map((v, q) => v - a[q]), t = unit(p[Math.min(p.length - 1, i + 2)].map((v, q) => v - p[Math.max(0, i - 1)][q])), h = u[0] * t[0] + u[1] * t[1] + u[2] * t[2], w = unit(u.map((v, q) => v - h * t[q]));
    return [...a, ...d, d[0] * d[0] + d[1] * d[1] + d[2] * d[2], ...w, w[1] * t[2] - w[2] * t[1], w[2] * t[0] - w[0] * t[2], w[0] * t[1] - w[1] * t[0]];
  });
  const f = (x, y, z) => {
    let best = Infinity, near = 0, nh = 0;
    for (let i = 0; i < seg.length; i++) {
      const s = seg[i], px = x - s[0], py = y - s[1], pz = z - s[2], h = clamp((px * s[3] + py * s[4] + pz * s[5]) / s[6]), dx = px - s[3] * h, dy = py - s[4] * h, dz = pz - s[5] * h, d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; near = i; nh = h; }
    }
    const s = seg[near], dx = x - s[0] - s[3] * nh, dy = y - s[1] - s[4] * nh, dz = z - s[2] - s[5] * nh;
    // The frame turns smoothly from one piece to the next.
    const o = seg[nh > 0.5 ? Math.min(near + 1, seg.length - 1) : Math.max(near - 1, 0)], k = Math.abs(nh - 0.5), c = (q) => s[q] * (1 - k) + o[q] * k;
    f.turn = Math.atan2(dx * c(10) + dy * c(11) + dz * c(12), dx * c(7) + dy * c(8) + dz * c(9));
    f.way = mix(at[near], at[near + 1], nh); f.share = f.way / whole; f.out = Math.sqrt(best);
    f.off = Math.sqrt(Math.max(0, best - (dx * c(10) + dy * c(11) + dz * c(12)) ** 2 - (dx * c(7) + dy * c(8) + dz * c(9)) ** 2));
    return Math.sqrt(best) - radius(f.way, f.share, f.turn);
  };
  f.whole = whole;
  return f;
}
/**
 * A plate of shell that follows a curve and lies flat: `up` is the side it shows, `size(k)` gives half its width and half its thickness.
 * Its rims bend down by `camber`, a keel runs along it, and the edge is torn.
 */
export function leaf(points, up, size, { camber = 0.25, torn = 0.16, salt = 0, steps = 6 } = {}) {
  const line = limbOf(points, up, () => 0, steps);
  const f = (x, y, z) => {
    const o = line(x, y, z), k = line.share, [w0, t] = size(k), u = Math.cos(line.turn) * o, v = Math.sin(line.turn) * o, w = w0 * (1 + torn * noise(line.way * 0.9 + salt, v > 0 ? 3 : 8, salt) + torn * 0.6 * noise(line.way * 2.3, v > 0 ? 5 : 1, salt)), q = Math.min(1.3, Math.abs(v) / Math.max(0.15, w));
    return smax(smax(Math.abs(u + camber * v * v / Math.max(1, w0)) - t * (1.15 - 0.85 * q * q) - 0.3 * t * bump(v, 0.3 * w + 0.1), Math.abs(v) - w, Math.min(0.35, t)), line.off - 0.2, 0.2);
  };
  f.line = line;
  return f;
}
/** Sleeves of shell that overlap: each widens towards its end, where the next one comes out of it. */
export const sleeve = (k, a, b) => (k < a || k > b ? 0 : smooth(a, b, k) * 0.7 + 0.5 * bump(k - b + 0.03, 0.035) - 0.25 * bump(k - a, 0.05)) * smooth(b + 0.012, b - 0.004, k);
/** Long folds in old shell that run from front to back and now and then meet; `k` cm high. */
export const crag = (x, y, z, k = 1) => { const w = 1.6 * noise(x * 0.22, y * 0.22, z * 0.16 + 9), a = 1 - Math.abs(noise(x * 0.5 + w, y * 0.5 + w, z * 0.17)), b = 1 - Math.abs(noise(x * 1.1 + 5, y * 1.1 + w, z * 0.36)); return -k * (0.5 * smooth(0.72, 1, a) + 0.18 * smooth(0.7, 1, b) - 0.12); };
/** Box around points, for parts that follow a curve. */
export const around = (points, m) => ({ lo: [0, 1, 2].map((q) => Math.min(...points.map((p) => p[q])) - m), hi: [0, 1, 2].map((q) => Math.max(...points.map((p) => p[q])) + m) });
/** A tooth that leaves its root along `dir` and bends inwards. */
export const fang = (root, dir, l, r) => pipe([root, root.map((v, i) => v + dir[i] * l * 0.55), [root[0] + dir[0] * l * 0.85, root[1] + dir[1] * l, root[2] + dir[2] * l * 0.55]], (s, k) => r * Math.pow(1 - k, 0.8) + 0.05);
