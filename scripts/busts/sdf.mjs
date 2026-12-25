/**
 * Clay for the busts: every shape is a function (x, y, z) => distance to its surface, negative inside.
 * Unit is the centimetre. The head sits at the origin: x to the left hand of the figure, y up, z out of its face.
 */
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** A bump of height 1 at 0 that is gone at w. */
export const bump = (x, w) => { const k = Math.max(0, 1 - (x * x) / (w * w)); return k * k; };

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

// ---- noise -----------------------------------------------------------------------------------

const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** -1 to 1 */
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v);
  const b = mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v);
  return mix(a, b, w) * 2 - 1;
}
export function fbm(x, y, z, octaves = 4) {
  let s = 0, a = 0.5;
  for (let i = 0; i < octaves; i++) { s += a * noise(x, y, z); a *= 0.5; x = x * 2.03 + 11.3; y = y * 2.03 + 5.1; z = z * 2.03 + 7.7; }
  return s;
}
/** Sharp ridges between soft valleys, 0 to 1. */
export function ridged(x, y, z, octaves = 3) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < octaves; i++) { const r = 1 - Math.abs(noise(x, y, z)); s += a * r * r; n += a; a *= 0.5; x = x * 2.1 + 3.3; y = y * 2.1 + 9.1; z = z * 2.1 + 1.7; }
  return s / n;
}

// ---- shapes ----------------------------------------------------------------------------------

export const sphere = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;

/** Close to the true distance near the surface, which is all that is needed. */
export const ellipsoid = (c, r) => (x, y, z) => {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]), k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
};

/** From a to b, with a radius at either end. */
export const limb = (a, b, ra, rb = ra) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * bx + py * by + pz * bz) / l);
    return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - mix(ra, rb, h);
  };
};

export const box = (c, h, r = 0.2) => (x, y, z) => {
  const qx = Math.abs(x - c[0]) - h[0] + r, qy = Math.abs(y - c[1]) - h[1] + r, qz = Math.abs(z - c[2]) - h[2] + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};

const unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Coordinates of something that stands at c and points along `axis`: [along, out, angle] are what a turned part needs. */
export function lathe(c, axis, profile) {
  const w = unit(axis), u = unit(cross(Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], w)), v = cross(w, u);
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const a = px * w[0] + py * w[1] + pz * w[2], p = px * u[0] + py * u[1] + pz * u[2], q = px * v[0] + py * v[1] + pz * v[2];
    return profile(a, Math.hypot(p, q), Math.atan2(q, p));
  };
}
/** Rounded box in two dimensions, for profiles. */
export const slab = (x, y, cx, cy, hx, hy, r) => {
  const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
export const disc = (c, axis, r, h, e = 0.15) => lathe(c, axis, (a, o) => slab(a, o, 0, 0, h, r, e));
export const ring = (c, axis, R, r) => lathe(c, axis, (a, o) => Math.hypot(a, o - R) - r);

/** The same shape, turned about c: angles in radians about x, then y, then z. */
export function turned(f, c, [ax, ay, az]) {
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(ax), Math.cos(ax), Math.sin(ay), Math.cos(ay), Math.sin(az), Math.cos(az)];
  const m = [cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz, cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz, -sy, sx * cy, cx * cy];
  return (x, y, z) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    return f(m[0] * px + m[3] * py + m[6] * pz + c[0], m[1] * px + m[4] * py + m[7] * pz + c[1], m[2] * px + m[5] * py + m[8] * pz + c[2]);
  };
}
export const mirrored = (f) => (x, y, z) => f(Math.abs(x), y, z);
export const join = (...fs) => (x, y, z) => { let d = Infinity; for (const f of fs) { const e = f(x, y, z); if (e < d) d = e; } return d; };
export const blend = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d; };

/** A smooth curve through the points, cut into short straight pieces. */
export function curve(points, steps = 10) {
  const out = [], at = (i) => points[clamp(i, 0, points.length - 1)];
  for (let i = 0; i < points.length - 1; i++) for (let s = 0; s < steps; s++) {
    const t = s / steps, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  out.push([...points.at(-1)]);
  return out;
}
/** Along a curve: `radius(s, k)` gets the way travelled in cm and as a share of the whole. */
export function pipe(points, radius, steps = 10) {
  const p = curve(points, steps), at = [0];
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]));
  const whole = at.at(-1);
  const f = (x, y, z) => {
    let best = Infinity, way = 0;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
      const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)), dx = px - bx * h, dy = py - by * h, dz = pz - bz * h, d = dx * dx + dy * dy + dz * dz;
      if (d < best) { best = d; way = mix(at[i], at[i + 1], h); }
    }
    f.way = way;
    return Math.sqrt(best) - radius(way, way / whole);
  };
  return f;
}
/** Ribbed hose. */
export const hose = (points, r, pitch = 1.1, depth = 0.22) => pipe(points, (s) => r + depth * (Math.pow(Math.abs(Math.cos((s / pitch) * Math.PI)), 0.6) - 0.6));
/** A horn: thick at the root, sharp at the tip, with rings of growth. */
export const horn = (points, r, rings = 0.05) => pipe(points, (s, k) => r * Math.pow(1 - k, 0.8) + 0.05 + rings * r * Math.sin(s * 5) * (1 - k));

/** Raises a plate of height h on a surface wherever `region` is negative. */
export const plate = (surface, region, h, e = 0.16) => (x, y, z) => { const s = surface(x, y, z); return s > h + 3 ? s - h : Math.min(s, smax(s - h, region(x, y, z), e)); };
export const seam = (d, at, width, depth) => d + depth * bump(at, width);
