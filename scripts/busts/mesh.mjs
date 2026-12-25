/** From clay to triangles: surface nets, what the camera never sees taken away, edges collapsed, corners shaded. */
import { clamp } from './sdf.mjs';

/** Gradient of a distance function, not of unit length. */
export function gradient(f, x, y, z, e) {
  return [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
}
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** @returns {{ p: number[], t: number[] }} positions and triangles, front faces counter-clockwise */
export function surface(f, lo, hi, v) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / v) + 2), B = 8;
  const [nx, ny, nz] = n, d = new Float32Array(nx * ny * nz).fill(1e3), id = (i, j, k) => i + nx * (j + ny * k);
  // Blocks that are far from the surface are not looked at closely. The functions are not quite distances, hence the margin.
  const reach = v * B * 0.87 * 1.7;
  const wanted = new Uint8Array(Math.ceil(nx / B) * Math.ceil(ny / B) * Math.ceil(nz / B)), bx = Math.ceil(nx / B), by = Math.ceil(ny / B);
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2) * v, lo[1] + (j + B / 2) * v, lo[2] + (k + B / 2) * v), near = Math.abs(c) < reach;
    if (near) wanted[i / B + bx * (j / B + by * (k / B))] = 1;
    for (let c2 = k; c2 < Math.min(k + B, nz); c2++) for (let b = j; b < Math.min(j + B, ny); b++) for (let a = i; a < Math.min(i + B, nx); a++)
      d[id(a, b, c2)] = near ? f(lo[0] + a * v, lo[1] + b * v, lo[2] + c2 * v) : c;
  }
  const p = [], t = [], cell = new Int32Array(d.length).fill(-1);
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const c = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { c[q] = d[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of EDGES) {
      if ((c[a] < 0) === (c[b] < 0)) continue;
      const h = c[a] / (c[a] - c[b]);
      x += (a & 1) + ((b & 1) - (a & 1)) * h; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * h; z += (a >> 2) + ((b >> 2) - (a >> 2)) * h; m++;
    }
    cell[id(i, j, k)] = p.length / 3;
    p.push(lo[0] + (i + x / m) * v, lo[1] + (j + y / m) * v, lo[2] + (k + z / m) * v);
  }
  const quad = (a, b, c2, e, flip) => { if (a < 0 || b < 0 || c2 < 0 || e < 0) return; if (flip) t.push(a, c2, b, a, e, c2); else t.push(a, b, c2, a, c2, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = d[id(i, j, k)] < 0;
    if (s !== d[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !s);
    if (s !== d[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !s);
    if (s !== d[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !s);
  }
  settle(f, p, v, 2);
  return { p, t };
}

/** Moves the corners onto the surface itself. */
export function settle(f, p, v, rounds = 1) {
  for (let i = 0; i < p.length; i += 3) for (let r = 0; r < rounds; r++) {
    const d = f(p[i], p[i + 1], p[i + 2]), e = v * 0.25, g = gradient(f, p[i], p[i + 1], p[i + 2], e), l = Math.hypot(...g) / (2 * e);
    if (l < 0.2) break;
    const step = clamp(d / l, -v * 0.6, v * 0.6) / (l * 2 * e);
    p[i] -= g[0] * step; p[i + 1] -= g[1] * step; p[i + 2] -= g[2] * step;
  }
}

// ---- the whole figure as a coarse block, for light and sight ----------------------------------

export function volume(f, lo, hi, v) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / v) + 1), d = new Float32Array(n[0] * n[1] * n[2]);
  let q = 0;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) d[q++] = f(lo[0] + i * v, lo[1] + j * v, lo[2] + k * v);
  const at = (x, y, z) => {
    x = (x - lo[0]) / v; y = (y - lo[1]) / v; z = (z - lo[2]) / v;
    if (x < 0 || y < 0 || z < 0 || x >= n[0] - 1 || y >= n[1] - 1 || z >= n[2] - 1) return 1e3;
    const i = x | 0, j = y | 0, k = z | 0, a = x - i, b = y - j, c = z - k, o = i + n[0] * (j + n[1] * k), Y = n[0], Z = n[0] * n[1];
    const l = (s) => d[s] + (d[s + 1] - d[s]) * a, m = (s) => { const u = l(s); return u + (l(s + Y) - u) * b; }, w = m(o);
    return w + (m(o + Z) - w) * c;
  };
  /** Way to the next surface in that direction, at most `far`. */
  const ray = (x, y, z, dx, dy, dz, far, start) => {
    let s = start;
    for (let i = 0; i < 40 && s < far; i++) { const h = at(x + dx * s, y + dy * s, z + dz * s); if (h > 500) return far; if (h < v * 0.12) return s; s += Math.max(h * 0.9, v * 0.35); }
    return Math.min(s, far);
  };
  return { ray, v };
}

const heading = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];

/** Drops triangles that no camera and no lamp ever sees. Angles in degrees. */
export function visible({ p, t }, room, views) {
  const eyes = views.map(([a, b]) => heading((a * Math.PI) / 180, (b * Math.PI) / 180)), keep = [];
  const corner = new Int8Array(p.length / 3).fill(-1);
  const free = (i, n) => {
    if (corner[i] >= 0) return corner[i] === 1;
    const x = p[3 * i] + n[0] * room.v * 0.9, y = p[3 * i + 1] + n[1] * room.v * 0.9, z = p[3 * i + 2] + n[2] * room.v * 0.9;
    const ok = eyes.some((e) => e[0] * n[0] + e[1] * n[1] + e[2] * n[2] > -0.25 && room.ray(x, y, z, e[0], e[1], e[2], 60, room.v * 0.3) >= 60);
    corner[i] = ok ? 1 : 0;
    return ok;
  };
  for (let i = 0; i < t.length; i += 3) { const n = face(p, t[i], t[i + 1], t[i + 2]); for (let q = 0; q < 3; q++) free(t[i + q], n); }
  // Two rows more than what is seen: the bottom of a crease must not become a hole.
  for (let k = 0; k < 2; k++) { const had = corner.slice(); for (let i = 0; i < t.length; i += 3) if (had[t[i]] === 1 || had[t[i + 1]] === 1 || had[t[i + 2]] === 1) corner[t[i]] = corner[t[i + 1]] = corner[t[i + 2]] = 1; }
  for (let i = 0; i < t.length; i += 3) if (corner[t[i]] === 1 && corner[t[i + 1]] === 1 && corner[t[i + 2]] === 1) keep.push(t[i], t[i + 1], t[i + 2]);
  return compact({ p, t: keep });
}

function face(p, a, b, c) {
  a *= 3; b *= 3; c *= 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  return unit([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]);
}

/** Corners in the order in which the triangles need them; unused ones go. */
export function compact({ p, t }) {
  const to = new Int32Array(p.length / 3).fill(-1), q = [], s = [];
  for (const i of t) { if (to[i] < 0) { to[i] = q.length / 3; q.push(p[3 * i], p[3 * i + 1], p[3 * i + 2]); } s.push(to[i]); }
  return { p: q, t: s };
}

/** Share of the sky that a corner sees, 0 to 1; what is near counts more. */
export function openness(room, x, y, z, n, far = 9, rays = 44) {
  const a = unit(Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [0, n[2], -n[1]]), b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
  let s = 0;
  for (let i = 0; i < rays; i++) {
    const r = Math.sqrt((i + 0.5) / rays) * 0.98, w = i * 2.39996, c = Math.cos(w) * r, q = Math.sin(w) * r, h = Math.sqrt(1 - r * r);
    const o = room.v * 0.8, l = room.ray(x + n[0] * o, y + n[1] * o, z + n[2] * o, a[0] * c + b[0] * q + n[0] * h, a[1] * c + b[1] * q + n[1] * h, a[2] * c + b[2] * q + n[2] * h, far, room.v * 0.35);
    s += Math.pow(l / far, 0.7);
  }
  return s / rays;
}

// ---- fewer triangles --------------------------------------------------------------------------

/** Collapses the edges that matter least until the next one would move the surface by more than `error` cm. */
export function simplify(mesh, error, weight = () => 1) {
  const p = mesh.p.slice(), t = mesh.t.slice();
  const n = p.length / 3, m = t.length / 3, Q = new Float64Array(n * 10), alive = new Uint8Array(n).fill(1), dead = new Uint8Array(m), stamp = new Int32Array(n);
  const around = Array.from({ length: n }, () => []);
  const add = (i, a, b, c, d, w) => { const o = i * 10; Q[o] += a * a * w; Q[o + 1] += a * b * w; Q[o + 2] += a * c * w; Q[o + 3] += a * d * w; Q[o + 4] += b * b * w; Q[o + 5] += b * c * w; Q[o + 6] += b * d * w; Q[o + 7] += c * c * w; Q[o + 8] += c * d * w; Q[o + 9] += d * d * w; };
  const edges = new Map();
  for (let f = 0; f < m; f++) {
    const v = [t[3 * f], t[3 * f + 1], t[3 * f + 2]], N = face(p, ...v), d = -(N[0] * p[3 * v[0]] + N[1] * p[3 * v[0] + 1] + N[2] * p[3 * v[0] + 2]);
    for (const i of v) { around[i].push(f); add(i, ...N, d, 1); }
    for (let q = 0; q < 3; q++) { const a = v[q], b = v[(q + 1) % 3], key = a < b ? a * n + b : b * n + a, e = edges.get(key); if (e) e.n++; else edges.set(key, { a, b, n: 1, N }); }
  }
  // An open edge stays where it is.
  for (const { a, b, n: k, N } of edges.values()) if (k === 1) {
    const e = unit([p[3 * b] - p[3 * a], p[3 * b + 1] - p[3 * a + 1], p[3 * b + 2] - p[3 * a + 2]]), s = [e[1] * N[2] - e[2] * N[1], e[2] * N[0] - e[0] * N[2], e[0] * N[1] - e[1] * N[0]];
    const d = -(s[0] * p[3 * a] + s[1] * p[3 * a + 1] + s[2] * p[3 * a + 2]);
    add(a, ...s, d, 4); add(b, ...s, d, 4);
  }
  const heap = [];
  const push = (e) => { let i = heap.length; heap.push(e); while (i > 0) { const u = (i - 1) >> 1; if (heap[u].c <= e.c) break; heap[i] = heap[u]; i = u; } heap[i] = e; };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].c < heap[c].c) c++; if (heap[c].c >= e.c) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
  const cost = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const q = new Float64Array(10);
  const plan = (a, b) => {
    for (let i = 0; i < 10; i++) q[i] = Q[a * 10 + i] + Q[b * 10 + i];
    const [xx, xy, xz, xw, yy, yz, yw, zz, zw] = q, c0 = yy * zz - yz * yz, c1 = xz * yz - xy * zz, c2 = xy * yz - xz * yy, det = xx * c0 + xy * c1 + xz * c2;
    const mid = [0, 1, 2].map((i) => (p[3 * a + i] + p[3 * b + i]) / 2), len = Math.hypot(p[3 * a] - p[3 * b], p[3 * a + 1] - p[3 * b + 1], p[3 * a + 2] - p[3 * b + 2]);
    let at = mid;
    if (Math.abs(det) > 1e-7) {
      const s = [-(xw * c0 + yw * c1 + zw * c2) / det, -(xw * c1 + yw * (xx * zz - xz * xz) + zw * (xz * xy - xx * yz)) / det, -(xw * c2 + yw * (xy * xz - xx * yz) + zw * (xx * yy - xy * xy)) / det];
      if (Math.hypot(s[0] - mid[0], s[1] - mid[1], s[2] - mid[2]) < len) at = s;
    }
    // Long thin triangles shade badly, so length has its price.
    const w = weight(at[0], at[1], at[2]);
    push({ c: (Math.max(0, cost(q, ...at)) + len * len * error * 0.02) * w * w, a, b, at, s: stamp[a] + stamp[b] });
  };
  for (const { a, b } of edges.values()) plan(a, b);
  const flips = (i, other, at) => around[i].some((f) => {
    if (dead[f]) return false;
    const v = [t[3 * f], t[3 * f + 1], t[3 * f + 2]];
    if (v.includes(other)) return false;
    const before = face(p, ...v), k = v.indexOf(i), s = [0, 1, 2].map((q) => p[3 * i + q]);
    for (let q = 0; q < 3; q++) p[3 * i + q] = at[q];
    const after = face(p, v[0], v[1], v[2]);
    for (let q = 0; q < 3; q++) p[3 * i + q] = s[q];
    return k < 0 || before[0] * after[0] + before[1] * after[1] + before[2] * after[2] < 0.35;
  });
  const limit = error * error;
  while (heap.length) {
    const { c, a, b, at, s } = pop();
    if (c > limit) break;
    if (!alive[a] || !alive[b] || s !== stamp[a] + stamp[b]) continue;
    const ring = (i) => new Set(around[i].filter((f) => !dead[f]).flatMap((f) => [t[3 * f], t[3 * f + 1], t[3 * f + 2]])), ra = ring(a), rb = ring(b);
    let shared = 0;
    for (const i of ra) if (rb.has(i)) shared++;
    if (shared > 4 || flips(a, b, at) || flips(b, a, at)) continue;
    for (let i = 0; i < 3; i++) p[3 * a + i] = at[i];
    for (let i = 0; i < 10; i++) Q[a * 10 + i] += Q[b * 10 + i];
    for (const f of around[b]) {
      if (dead[f]) continue;
      for (let i = 0; i < 3; i++) if (t[3 * f + i] === b) t[3 * f + i] = a;
      if (new Set([t[3 * f], t[3 * f + 1], t[3 * f + 2]]).size < 3) dead[f] = 1; else around[a].push(f);
    }
    around[a] = around[a].filter((f) => !dead[f]);
    alive[b] = 0;
    stamp[a]++;
    for (const i of ring(a)) if (i !== a) { stamp[a] += 0; plan(a, i); }
  }
  const left = [];
  for (let f = 0; f < m; f++) if (!dead[f]) left.push(t[3 * f], t[3 * f + 1], t[3 * f + 2]);
  return compact({ p, t: left });
}
