// Shapes for the figures. Two kinds: hard parts from a few planes and turned profiles, and sculpted ones, given as the distance to
// their surface. A sculpted part gets a light mesh for the game, and the bake asks its distance again for every texel: folds, strands
// of a beard and chisel marks end up in the normal map, not in the mesh.
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { THREE, TAU, V, mat, surface, loft, plate as thickPlate, shard } from '/scripts/stage2/kit.js';

export { THREE, TAU, V, mat, surface, loft, shard };

const made = new Map();
/** Colours of cloth, skin and paint that the kit does not have. */
export const dye = (color, more = {}) => { const key = color + JSON.stringify(more); if (!made.has(key)) made.set(key, surface({ color, metal: 0.05, ...more })); return made.get(key); };
export const lit = (emit, glow = 1.2, more = {}) => dye('#101416', { emit, glow, ...more });
const stuff = (m) => (typeof m === 'string' ? (m[0] === '#' ? dye(m) : mat(m)) : m);
export const add = (g, geometry, material, at = [0, 0, 0], turn) => { const m = new THREE.Mesh(geometry, stuff(material)); m.position.set(...at); if (turn) m.rotation.set(...turn); g.add(m); return m; };

// ---- hard parts, light meshes --------------------------------------------------------------------
const few = (r, least = 6, most = 22) => Math.max(least, Math.min(most, Math.round(5 + r * 2)));
export function box(g, material, [x, y, z], [l, w, h], r = 0.7, turn, top = 1) {
  const q = new RoundedBoxGeometry(l, w, h, 1, Math.min(r, l / 2.01, w / 2.01, h / 2.01));
  if (top !== 1) { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (top - 1) * (p.getZ(i) / h + 0.5); p.setXY(i, p.getX(i) * k, p.getY(i) * k); } }
  return add(g, q, material, [x, y, z + h / 2], turn);
}
/** Turned about z from [radius, height] pairs, each corner broken once. */
export function turned(g, material, at, profile, n = few(Math.max(...profile.map((p) => p[0])))) {
  const pts = [];
  profile.forEach(([r, z], i) => {
    const p = profile[i - 1], q = profile[i + 1]; if (!p || !q) { pts.push(new THREE.Vector2(r, z)); return; }
    const cut = (o) => { const d = Math.hypot(o[0] - r, o[1] - z) || 1, k = Math.min(0.45, 0.4 / d); return new THREE.Vector2(r + (o[0] - r) * k, z + (o[1] - z) * k); }; pts.push(cut(p), cut(q));
  });
  const q = new THREE.LatheGeometry(pts, n); q.rotateX(Math.PI / 2); return add(g, q, material, at);
}
export const disc = (g, material, at, r, h, n) => turned(g, material, at, [[0, 0], [r, 0], [r, h], [0, h]], n);
export const dome = (g, material, at, r, h = r) => { const s = new THREE.SphereGeometry(r, few(r, 8), 6, 0, TAU, 0, Math.PI / 2); s.rotateX(Math.PI / 2); s.scale(1, 1, h / r); return add(g, s, material, at); };
export const ball = (g, material, at, r) => add(g, r < 1.6 ? new THREE.IcosahedronGeometry(r, 1) : new THREE.SphereGeometry(r, few(r), Math.round(few(r) * 0.65)), material, at);
export function bar(g, material, a, b, r, r2 = r, n = few(Math.max(r, r2), 6, 14)) {
  const from = V(...a), to = V(...b), d = to.clone().sub(from), m = add(g, new THREE.CylinderGeometry(r2, r, d.length(), n), material);
  m.position.copy(from.add(to).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m;
}
/** Trim of these materials is made thinner than it is written: from far away the large forms count, not their edges. */
export const thin = new Map(), slim = (material, r) => (r < 1 ? r * (thin.get(material) ?? 1) : r);
export const pipe = (g, material, points, r0, n = Math.min(40, points.length * 4), closed = false, r = slim(material, r0)) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p)), closed, 'centripetal'), n, r, r < 0.8 ? 5 : 8, closed), material);
export const torus = (g, material, at, r, t0, turn, arc = TAU, t = slim(material, t0)) => add(g, new THREE.TorusGeometry(r, t, t < 0.8 ? 5 : 8, Math.max(8, Math.round((few(r, 12, 30) * arc) / TAU)), arc), material, at, turn);
export const bolts = (g, spots, r = 0.6, h = 0.6, material = 'chrome') => { for (const p of spots) turned(g, material, p, [[0, 0], [r, 0], [r * 0.7, h], [0, h]], 6); };
/** Side view [x, z] with a thickness along y. */
export function slab(g, material, outline, width, bevel = 0.5, y = 0) {
  const s = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z))), q = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, width - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 });
  q.translate(0, 0, -(width - bevel * 2) / 2); q.rotateX(Math.PI / 2); return add(g, q, material, [0, y, 0]);
}
export const plate = (g, material, pts, z, h, bevel = 0.5) => thickPlate(g, stuff(material), pts, z, h, bevel);
/** Points round an oval in a plane of z. */
export const oval = (n, rx, ry, z, x = 0, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * TAU; return [x + Math.cos(a) * rx, Math.sin(a) * ry, z]; });

/** A sheet of cloth from a function of (across, down), both 0-1; seen from both sides. */
export function sheet(g, material, at, nu = 20, nv = 8, skin = null) {
  const p = [], id = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; id.push(a, a + 1, b, b, a + 1, b + 1); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(id); q.computeVertexNormals();
  const m = add(g, q, material); m.userData.both = true; m.userData.skin = skin; return m;
}

// ---- distances -----------------------------------------------------------------------------------
const len = Math.hypot, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const S = {
  ball: ([a, b, c], r) => (x, y, z) => len(x - a, y - b, z - c) - r,
  egg: ([a, b, c], [p, q, r]) => (x, y, z) => { const X = (x - a) / p, Y = (y - b) / q, Z = (z - c) / r, l = len(X, Y, Z), k = len(X / p, Y / q, Z / r) || 1e-6; return (l * (l - 1)) / k; },
  /** Round bar that changes its thickness. */
  rod: ([a, b, c], [d, e, f], r, r2 = r) => { const u = d - a, v = e - b, w = f - c, q = u * u + v * v + w * w || 1e-6; return (x, y, z) => { const t = clamp(((x - a) * u + (y - b) * v + (z - c) * w) / q); return len(x - a - u * t, y - b - v * t, z - c - w * t) - r - (r2 - r) * t; }; },
  box: ([a, b, c], [p, q, s], r = 0.6) => (x, y, z) => { const X = Math.abs(x - a) - p + r, Y = Math.abs(y - b) - q + r, Z = Math.abs(z - c) - s + r; return len(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(0, Math.max(X, Y, Z)) - r; },
  /** Block whose half sizes run from (hx, hy) at z0 to (kx, ky) at z1, with cut corners; its middle runs from x0 to x1. */
  block: (z0, z1, [hx, hy], [kx, ky], { r = 1, x0 = 0, x1 = 0, cut = 0.72 } = {}) => {
    const m = (z0 + z1) / 2, s = (z1 - z0) / 2;
    return (x, y, z) => { const t = clamp((z - z0) / (z1 - z0)), a = hx + (kx - hx) * t, b = hy + (ky - hy) * t, X = Math.abs(x - x0 - (x1 - x0) * t) - a, Y = Math.abs(y) - b, D = (X + Y + (a + b) * (1 - cut)) * 0.7071, Z = Math.abs(z - m) - s, d = Math.max(X, Y, D); return (len(Math.max(d + r, 0), Math.max(Z + r, 0)) + Math.min(0, Math.max(d, Z) + r) - r) * 0.92; };
  },
  /** Everything below the plane through a point. */
  under: ([a, b, c], [u, v, w]) => { const l = len(u, v, w); return (x, y, z) => ((x - a) * u + (y - b) * v + (z - c) * w) / l; },
  ring: ([a, b, c], R, r, flat = 1) => (x, y, z) => len(len(x - a, y - b) - R, (z - c) * flat) - r,
  join: (...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = Math.min(d, f[i](x, y, z)); return d; },
  melt: (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) { const e = f[i](x, y, z), h = clamp(0.5 + (0.5 * (e - d)) / k); d = e + (d - e) * h - k * h * (1 - h); } return d; },
  cut: (f, ...h) => (x, y, z) => { let d = f(x, y, z); for (const q of h) d = Math.max(d, -q(x, y, z)); return d; },
  meet: (...f) => (x, y, z) => { let d = -1e9; for (const q of f) d = Math.max(d, q(x, y, z)); return d; },
  /** Both sides alike: the shape is described for y > 0. */
  twin: (f) => (x, y, z) => f(x, Math.abs(y), z),
  /** Turned about x, y and z around a point. */
  turn: (f, [rx, ry, rz], [a, b, c] = [0, 0, 0]) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).invert().elements; return (x, y, z) => { x -= a; y -= b; z -= c; return f(m[0] * x + m[4] * y + m[8] * z + a, m[1] * x + m[5] * y + m[9] * z + b, m[2] * x + m[6] * y + m[10] * z + c); }; },
  hollow: (f, t) => (x, y, z) => Math.abs(f(x, y, z)) - t,
};

/** Fine work that only the bake sees, px outwards. */
export const F = {
  /** Strands that run down and wave a little, around the axis x = `x0`. */
  strands: (n = 9, deep = 0.32, x0 = 0, wave = 0.35) => (x, y, z) => { const a = Math.atan2(y, x - x0) * n + Math.sin(z * wave) * 1.1 + Math.sin(z * 0.9 + y) * 0.4; return deep * (Math.abs(Math.sin(a)) - 0.5) + deep * 0.4 * Math.sin(a * 2.7 + z * 0.3); },
  /** Folds of cloth: ridges across a direction. */
  folds: (u, v, w, deep = 0.35, wild = 0.5) => (x, y, z) => { const t = x * u + y * v + z * w; return deep * Math.sin(t + wild * Math.sin(x * 0.7 + z * 0.4) + wild * Math.sin(y * 0.6 - z * 0.35)); },
  /** Lines cut into it at these heights. */
  seams: (at, deep = 0.3, wide = 0.28) => (x, y, z) => { let d = 0; for (const q of at) d = Math.min(d, -deep * Math.exp(-(((z - q) / wide) ** 2))); return d; },
  both: (...f) => (x, y, z) => f.reduce((s, q) => s + q(x, y, z), 0),
};

export function slope(f, x, y, z, e = 0.08) { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = len(a, b, c) || 1; return [a / l, b / l, c / l]; }
/** Mesh around a distance, by surface nets: one point for every cell that the surface crosses. `chisel`: size of the flat marks that a chisel would leave. */
export function sculpt(g, material, f, { lo, hi, cell = 1, fine = null, chisel = 0, skin = null }) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), at = (i, j, k) => (k * n[1] + j) * n[0] + i, d = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) d[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(d.length).fill(-1), p = [], tri = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = Array.from({ length: 8 }, (_, c) => d[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]), s = [0, 0, 0]; let m = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let q = 0; q < 3; q++) { const A = (a >> q) & 1, B = (b >> q) & 1; s[q] += A + (B - A) * t; } m++; }
    if (!m) continue; let x = lo[0] + (i + s[0] / m) * cell, y = lo[1] + (j + s[1] / m) * cell, z = lo[2] + (k + s[2] / m) * cell;
    // Onto the surface itself, but never out of the neighbourhood of the cell.
    for (let q = 0; q < 2; q++) { const e = f(x, y, z), N = slope(f, x, y, z, 0.05), w = clamp(e, -cell * 0.4, cell * 0.4); x -= N[0] * w; y -= N[1] * w; z -= N[2] * w; }
    id[at(i, j, k)] = p.length / 3; p.push(x, y, z);
  }
  const quad = (w, x, y, z, turn) => { if (w < 0 || x < 0 || y < 0 || z < 0) return; if (turn) tri.push(w, y, x, w, z, y); else tri.push(w, x, y, w, y, z); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = d[at(i, j, k)] < 0;
    if (a !== d[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
    if (a !== d[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
    if (a !== d[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a);
  }
  if (!p.length) throw new Error('sculpt: nothing inside the box');
  const q = new THREE.BufferGeometry(), N = []; for (let i = 0; i < p.length; i += 3) N.push(...slope(f, p[i], p[i + 1], p[i + 2], 0.12));
  q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); q.setIndex(tri);
  const m = add(g, q, material); m.userData.sculpt = { f, fine, chisel }; m.userData.skin = skin; return m;
}
