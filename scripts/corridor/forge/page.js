// Turns a figure into what the game loads: one skinned mesh, laid out flat, and its painted maps. Runs inside headless Chromium.
import { THREE, slope } from '/forge/sculpt.js';
import { FIGURES } from '/forge/figures.js';
import { BONES, REST, solve } from '/forge/rig.js';

const renderer = new THREE.WebGLRenderer({ antialias: false }); renderer.setClearColor(0, 0);
const F4 = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), gamma = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055), byte = (v) => Math.max(0, Math.min(255, Math.round(v)));
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z); let v = 0; for (let k = 0; k < 8; k++) v += hash(X + (k & 1), Y + ((k >> 1) & 1), Z + (k >> 2)) * (k & 1 ? a : 1 - a) * ((k >> 1) & 1 ? b : 1 - b) * (k >> 2 ? c : 1 - c); return v; }

// ---- mesh ----------------------------------------------------------------------------------------
/** All parts as plain triangles in the space of their bones, points of one place shared. */
function gather(id) {
  const meshes = [];
  for (const { bone, group, dense = 1 } of FIGURES[id].build()) {
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.isMesh) return; const g = o.geometry; if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      const m = o.matrixWorld, P = g.attributes.position, N = g.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(m), pos = [], nor = [], idx = [], seen = new Map(), map = [], a = new THREE.Vector3(), b = new THREE.Vector3(), flip = m.determinant() < 0;
      for (let i = 0; i < P.count; i++) {
        a.fromBufferAttribute(P, i).applyMatrix4(m); b.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        const key = `${a.x.toFixed(3)},${a.y.toFixed(3)},${a.z.toFixed(3)},${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)}`; let q = seen.get(key);
        if (q === undefined) { q = pos.length / 3; seen.set(key, q); pos.push(a.x, a.y, a.z); nor.push(b.x, b.y, b.z); } map.push(q);
      }
      const I = g.index.array;
      for (let i = 0; i < I.length; i += 3) {
        const x = map[I[i]], y = map[I[i + 1]], z = map[I[i + 2]]; if (x === y || y === z || x === z) continue;
        const u = [0, 1, 2].map((k) => pos[y * 3 + k] - pos[x * 3 + k]), v = [0, 1, 2].map((k) => pos[z * 3 + k] - pos[x * 3 + k]);
        if (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) > 1e-5) idx.push(x, flip ? z : y, flip ? y : z);
      }
      if (idx.length) meshes.push({ bone, dense: dense * (o.userData.dense ?? 1), pos, nor, idx, material: o.material, sculpt: o.userData.sculpt, skin: o.userData.skin, both: !!o.userData.both || o.material.side === THREE.DoubleSide });
    });
  }
  return meshes;
}

/** Neighbouring triangles that look about the same way become one piece of the layout. */
function charts(m, number) {
  const n = m.idx.length / 3, P = m.pos, fn = [], area = [], name = new Map(), who = [], sides = new Map();
  for (let i = 0; i < P.length / 3; i++) { const k = `${P[i * 3].toFixed(2)},${P[i * 3 + 1].toFixed(2)},${P[i * 3 + 2].toFixed(2)}`; if (!name.has(k)) name.set(k, name.size); who.push(name.get(k)); }
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => m.idx[t * 3 + k]), u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x) || 1e-9;
    fn.push(x.map((q) => q / l)); area.push(l / 2);
    for (const [i, j] of [[a, b], [b, c], [c, a]]) { const e = who[i] < who[j] ? `${who[i]}_${who[j]}` : `${who[j]}_${who[i]}`; if (!sides.has(e)) sides.set(e, []); sides.get(e).push([t, i, j]); }
  }
  const near = Array.from({ length: n }, () => []); m.edges = [];
  for (const list of sides.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const [s, a, b] = list[i], [t] = list[j]; near[s].push(t); near[t].push(s); if (m.sculpt || m.both || list.length > 2) continue;
    // Sharp edges that stand out are where paint wears off first.
    const dot = fn[s][0] * fn[t][0] + fn[s][1] * fn[t][1] + fn[s][2] * fn[t][2], angle = Math.acos(clamp(dot, -1, 1)); if (angle < 0.3) continue;
    const mid = (q) => [0, 1, 2].map((k) => (P[m.idx[q * 3] * 3 + k] + P[m.idx[q * 3 + 1] * 3 + k] + P[m.idx[q * 3 + 2] * 3 + k]) / 3), A = mid(s), B = mid(t), out = (B[0] - A[0]) * fn[s][0] + (B[1] - A[1]) * fn[s][1] + (B[2] - A[2]) * fn[s][2], pa = P.slice(a * 3, a * 3 + 3), pb = P.slice(b * 3, b * 3 + 3);
    const l = Math.hypot(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]) || 1, bend = angle / Math.max(0.2, (area[s] + area[t]) / l), split = m.nor[a * 3] * fn[t][0] + m.nor[a * 3 + 1] * fn[t][1] + m.nor[a * 3 + 2] * fn[t][2] < 0.93 && dot < 0.93, k = split ? 1 : clamp((bend - 0.35) / 0.5);
    if (k > 0.05) m.edges.push([...pa, ...pb, out < 0 ? k : -k]);
  }
  const own = new Int32Array(n).fill(-1), list = [], order = [...area.keys()].sort((a, b) => area[b] - area[a]);
  for (const seed of order) {
    if (own[seed] >= 0) continue; const c = { m: number, tris: [], dir: fn[seed].map((v) => v * area[seed]) }, q = [seed]; own[seed] = list.length;
    for (let h = 0; h < q.length; h++) {
      const t = q[h]; c.tris.push(t);
      for (const o of near[t]) {
        if (own[o] >= 0) continue; const l = Math.hypot(...c.dir) || 1, d = (fn[o][0] * c.dir[0] + fn[o][1] * c.dir[1] + fn[o][2] * c.dir[2]) / l, e = fn[o][0] * fn[seed][0] + fn[o][1] * fn[seed][1] + fn[o][2] * fn[seed][2]; if (d < 0.62 || e < 0.5) continue;
        own[o] = list.length; q.push(o); for (let k = 0; k < 3; k++) c.dir[k] += fn[o][k] * area[o];
      }
    }
    list.push(c);
  }
  for (const c of list) {
    const l = Math.hypot(...c.dir) || 1, z = c.dir.map((v) => v / l), x0 = Math.abs(z[2]) < 0.8 ? [-z[1], z[0], 0] : [1 - z[0] * z[0], -z[0] * z[1], -z[0] * z[2]], xl = Math.hypot(...x0) || 1, x = x0.map((v) => v / xl), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], uv = new Map(), flat = [];
    for (const t of c.tris) for (let k = 0; k < 3; k++) { const i = m.idx[t * 3 + k]; if (!uv.has(i)) { const p = P.slice(i * 3, i * 3 + 3), q = [p[0] * x[0] + p[1] * x[1] + p[2] * x[2], p[0] * y[0] + p[1] * y[1] + p[2] * y[2]]; uv.set(i, q); flat.push(q); } }
    // Turned so that its box is as small as it can be.
    let best = null;
    for (let a = 0; a < 90; a += 7.5) { const s = Math.sin((a * Math.PI) / 180), o = Math.cos((a * Math.PI) / 180); let u0 = 1e9, v0 = 1e9, u1 = -1e9, v1 = -1e9; for (const [u, v] of flat) { const U = u * o - v * s, W = u * s + v * o; u0 = Math.min(u0, U); u1 = Math.max(u1, U); v0 = Math.min(v0, W); v1 = Math.max(v1, W); } const size = (u1 - u0 + 0.5) * (v1 - v0 + 0.5); if (!best || size < best.size) best = { size, s, o, u0, v0, w: u1 - u0, h: v1 - v0 }; }
    for (const [i, [u, v]] of uv) uv.set(i, [(u * best.o - v * best.s - best.u0) * m.dense, (u * best.s + v * best.o - best.v0) * m.dense]);
    c.uv = uv; c.w = best.w * m.dense; c.h = best.h * m.dense; if (c.h > c.w) { for (const [i, [u, v]] of uv) uv.set(i, [v, c.w - u]); [c.w, c.h] = [c.h, c.w]; }
  }
  return list;
}
const PAD = 2;
/** Lays the pieces on a square of `size` texels, as large as they can be. */
function pack(list, size) {
  list.sort((a, b) => b.h - a.h || b.w - a.w);
  const fits = (k) => {
    let sky = [[0, 0, size]];
    for (const c of list) {
      const w = Math.ceil(c.w * k) + PAD * 2, h = Math.ceil(c.h * k) + PAD * 2; let best = null;
      for (let i = 0; i < sky.length; i++) {
        const x = sky[i][0]; if (x + w > size) break; let y = 0, left = w; for (let j = i; j < sky.length && left > 0; j++) { y = Math.max(y, sky[j][1]); left -= sky[j][2]; }
        if (y + h <= size && (!best || y < best.y)) best = { x, y };
      }
      if (!best) return false; c.x = best.x + PAD; c.y = best.y + PAD; const next = [], X = best.x + w;
      for (const [x, y, l] of sky) { const e = x + l; if (e <= best.x || x >= X) next.push([x, y, l]); else { if (x < best.x) next.push([x, y, best.x - x]); if (e > X) next.push([X, y, e - X]); } }
      next.push([best.x, best.y + h, w]); next.sort((a, b) => a[0] - b[0]); sky = []; for (const s of next) { const q = sky.at(-1); if (q && q[1] === s[1] && q[0] + q[2] === s[0]) q[2] += s[2]; else sky.push(s); }
    }
    return true;
  };
  let lo = 0.5, hi = 40; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; } fits(lo); return lo;
}

// ---- bake ----------------------------------------------------------------------------------------
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const placeMaterial = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false,
  vertexShader: 'in vec3 position, normal; in vec2 uv; in float part; out vec3 p, n; flat out float k; void main() { p = position; n = normal; k = part; gl_Position = vec4(uv * 2. - 1., 0., 1.); }',
  fragmentShader: 'precision highp float; in vec3 p, n; flat in float k; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main() { a = vec4(p, k + 1.); b = vec4(normalize(n), 1.); }' });
const depthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { dir: { value: new THREE.Vector3() } },
  vertexShader: 'uniform vec3 dir; varying float d; void main() { d = dot(position, dir); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float d; void main() { gl_FragColor = vec4(d + 1000., 0., 0., 1.); }' });
const rayMaterial = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, premultipliedAlpha: true,
  uniforms: { P: { value: null }, N: { value: null }, D: { value: null }, view: { value: new THREE.Matrix4() }, dir: { value: new THREE.Vector3() } },
  vertexShader: 'out vec2 t; void main() { t = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `precision highp float; in vec2 t; out vec4 o; uniform sampler2D P, N, D; uniform mat4 view; uniform vec3 dir;
    void main() { vec4 p = texture(P, t); vec3 n = texture(N, t).xyz; o = vec4(0.); if (p.w < .5) return; float c = dot(n, dir); if (c <= 0.) return;
      float w = c * (dir.z > 0. ? 1. : .4); vec3 q = p.xyz + n * .45; vec4 s = view * vec4(q, 1.); o = vec4(step(texture(D, s.xy * .5 + .5).r - 1000., dot(q, dir) + .3) * w, w, 0., 0.); }` });
const quad = new THREE.Scene(); quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), rayMaterial)); quad.children[0].frustumCulled = false;
const DIRS = Array.from({ length: 220 }, (_, i) => { const z = 1 - (2 * (i + 0.5)) / 220, a = i * 2.39996323, r = Math.sqrt(1 - z * z); return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z); });

/** Direction, edges and hollows of a sculpted surface at one point, with all the work that the mesh does not have. */
function carve({ f, fine, chisel }, x, y, z) {
  let n = slope(fine ? (a, b, c) => f(a, b, c) - fine(a, b, c) : f, x, y, z, 0.09), tone = 1;
  const e = 0.55, round = (f(x + e, y, z) + f(x - e, y, z) + f(x, y + e, z) + f(x, y - e, z) + f(x, y, z + e) + f(x, y, z - e)) / 6 - f(x, y, z); let edge = clamp((round - 0.035) * 9), groove = clamp((-round - 0.03) * 9);
  if (fine) { const q = 0.3, v = fine(x, y, z), about = (fine(x + q, y, z) + fine(x - q, y, z) + fine(x, y + q, z) + fine(x, y - q, z) + fine(x, y, z + q) + fine(x, y, z - q)) / 6; edge = Math.max(edge, clamp((v - about) * 8)); groove = Math.max(groove, clamp((about - v) * 8)); }
  if (chisel) {
    // Flat marks: every point takes the direction of the middle of its mark.
    const X = x / chisel, Y = y / chisel, Z = z / chisel, ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z); let d1 = 9, d2 = 9, c = null;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let g = -1; g < 2; g++) {
      const A = ix + a, B = iy + b, D = iz + g, px = A + 0.15 + 0.7 * hash(A, B, D), py = B + 0.15 + 0.7 * hash(B, D, A + 7), pz = D + 0.15 + 0.7 * hash(D, A, B + 13), d = Math.hypot(X - px, Y - py, Z - pz);
      if (d < d1) { d2 = d1; d1 = d; c = [px * chisel, py * chisel, pz * chisel, hash(A + 3, B, D)]; } else if (d < d2) d2 = d;
    }
    const s = f(c[0], c[1], c[2]), t = slope(f, c[0], c[1], c[2], 0.2), v = slope(f, c[0] - t[0] * s, c[1] - t[1] * s, c[2] - t[2] * s, 0.3);
    if (v[0] * n[0] + v[1] * n[1] + v[2] * n[2] > 0.55) { n = n.map((q, k) => q * 0.3 + v[k] * 0.7); const l = Math.hypot(...n) || 1; n = n.map((q) => q / l); }
    tone = 0.965 + 0.07 * c[3]; edge = Math.max(edge, clamp(1 - (d2 - d1) * chisel * 3.4) * 0.1);
  }
  return [n, edge, groove, tone];
}

window.forge = (id, size = 1024) => {
  const started = performance.now(), meshes = gather(id), list = meshes.flatMap((m, i) => charts(m, i)), scale = pack(list, size), rest = new Float32Array(BONES * 12); solve(id, REST(id), 0, rest, true);
  // One list of points for everything: a point on a seam is there once for every piece it belongs to.
  const V = { pos: [], nor: [], lp: [], ln: [], uv: [], part: [], skin: [] }, I = [], turn = (o, x, y, z, w) => [0, 4, 8].map((r) => rest[o + r] * x + rest[o + r + 1] * y + rest[o + r + 2] * z + w * rest[o + r + 3]), groups = [], byMesh = meshes.map(() => []);
  for (const c of list) { c.into = new Map(); byMesh[c.m].push(c); }
  meshes.forEach((m, number) => {
    const from = I.length;
    for (const c of byMesh[number]) for (const t of c.tris) for (let k = 0; k < 3; k++) {
      const i = m.idx[t * 3 + k]; let v = c.into.get(i);
      if (v === undefined) {
        v = V.part.length; c.into.set(i, v); const p = m.pos.slice(i * 3, i * 3 + 3), n = m.nor.slice(i * 3, i * 3 + 3), [u, w] = c.uv.get(i), o = m.bone * 12; V.lp.push(...p); V.ln.push(...n); V.pos.push(...turn(o, ...p, 1)); V.nor.push(...turn(o, ...n, 0)); V.uv.push((c.x + u * scale) / size, (c.y + w * scale) / size); V.part.push(number);
        const [other = m.bone, share = 0, sway = 0] = m.skin?.(...p) ?? []; V.skin.push(m.bone, other, clamp(share), clamp(sway), m.both ? 1 : 0);
      }
      I.push(v);
    }
    groups.push([from, I.length - from]);
  });
  const attr = (a, n) => new THREE.Float32BufferAttribute(a, n), whole = (p, n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', attr(p, 3)); g.setAttribute('normal', attr(n, 3)); g.setAttribute('uv', attr(V.uv, 2)); g.setAttribute('part', attr(V.part, 1)); g.setIndex(I); return g; };
  const world = whole(V.pos, V.nor), here = whole(V.lp, V.ln), read = (t, i) => { const a = new Float32Array(size * size * 4); renderer.readRenderTargetPixels(t, 0, 0, size, size, a, undefined, i); return a; }, draw = (target, scene, camera) => { renderer.setRenderTarget(target); renderer.render(scene, camera); };
  // What it is made of, and where: local to the bone, so that patterns stay with the part.
  const surfaces = new THREE.WebGLRenderTarget(size, size, { ...F4, count: 4 }), scene = new THREE.Scene();
  meshes.forEach((m, i) => { const g = here.clone(); g.setDrawRange(...groups[i]); m.material.side = THREE.DoubleSide; m.material.depthTest = false; const o = new THREE.Mesh(g, m.material); o.frustumCulled = false; scene.add(o); }); draw(surfaces, scene, flat); const [C, N, E, W] = [0, 1, 2, 3].map((i) => read(surfaces, i));
  const places = new THREE.WebGLRenderTarget(size, size, { ...F4, count: 2 }), one = new THREE.Scene(), body = new THREE.Mesh(here, placeMaterial); body.frustumCulled = false; one.add(body); draw(places, one, flat); const Q = read(places, 0), G = read(places, 1);
  body.geometry = world; draw(places, one, flat); const R = read(places, 0);
  const depth = new THREE.WebGLRenderTarget(2048, 2048, F4), light = new THREE.WebGLRenderTarget(size, size, F4), u = rayMaterial.uniforms; renderer.setRenderTarget(light); renderer.clear(); u.P.value = places.textures[0]; u.N.value = places.textures[1]; u.D.value = depth.texture;
  for (const d of DIRS) {
    const cam = new THREE.OrthographicCamera(-108, 108, 108, -108, 1, 2000); cam.up.set(0.001, 1, 0); cam.position.copy(d).multiplyScalar(900).add(new THREE.Vector3(0, 0, 30)); cam.lookAt(0, 0, 30); cam.updateMatrixWorld();
    depthMaterial.uniforms.dir.value.copy(d); body.material = depthMaterial; draw(depth, one, cam); u.dir.value.copy(d); u.view.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); renderer.autoClear = false; draw(light, quad, flat); renderer.autoClear = true;
  }
  const O = read(light, 0);

  // Paint. Every texel knows its part, its place on it and how much of the sky it sees.
  const maps = Object.fromEntries(['albedo', 'normal', 'mix', 'glow'].map((k) => [k, new Uint8ClampedArray(size * size * 4)])); let done = new Uint8Array(size * size), used = 0;
  for (let i = 0; i < size * size; i++) {
    const o = i * 4; if (R[o + 3] < 0.5) continue; used++;
    const m = meshes[Math.round(R[o + 3]) - 1], x = Q[o], y = Q[o + 1], z = Q[o + 2], up = R[o + 2], nl = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; let n = [N[o] / nl, N[o + 1] / nl, N[o + 2] / nl], edge = 0, groove = 0, tone = 1;
    if (m.sculpt) [n, edge, groove, tone] = carve(m.sculpt, x, y, z);
    else for (const [a, b, c, d, e, g, k] of m.edges) { const p = d - a, q = e - b, r = g - c, t = clamp(((x - a) * p + (y - b) * q + (z - c) * r) / (p * p + q * q + r * r || 1)), l = Math.hypot(x - a - p * t, y - b - q * t, z - c - r * t); if (k > 0) edge = Math.max(edge, k * clamp(1.15 - l * 1.7)); else groove = Math.max(groove, -k * clamp(1 - l * 1.3)); }
    if (n[0] * G[o] + n[1] * G[o + 1] + n[2] * G[o + 2] < 0) n = n.map((v) => -v);
    const w = turn(m.bone * 12, ...n, 0), ao = clamp((O[o] / Math.max(0.001, O[o + 1])) * 1.12 + 0.02), lamp = E[o] + E[o + 1] + E[o + 2] > 0.02, metal0 = N[o + 3], wear = W[o + 3], grime = E[o + 3];
    // Strokes of a brush: long across the part, short along it.
    const broad = noise(x * 0.17 + 40, y * 0.17 + 40, z * 0.13 + m.bone * 9), stroke = noise(x * 0.55 + z * 0.35 + 90, y * 0.55 + 70, z * 1.5 - x * 0.4 + m.bone * 5), grain = noise(x * 2.3 + 9, y * 2.3 + 7, z * 2.3);
    const worn = wear * edge * clamp(0.55 + stroke * 0.7 + metal0 * 0.15), dirt = clamp(groove * 0.8 + (1 - ao) * 0.25 + clamp((9 - up) / 9) * 0.35 * (0.4 + broad) + grime * clamp(broad - 0.45) * 0.8), c = [C[o], C[o + 1], C[o + 2]], out = [0, 0, 0]; let gloss = metal0 > 0.3 ? 0.42 + 0.3 * metal0 : 0.16 + metal0 * 0.6, metal = metal0;
    if (lamp) { for (let k = 0; k < 3; k++) out[k] = c[k]; gloss = 0.8; } else {
      const v = tone * (0.8 + 0.26 * clamp((up - 4) / 52)) * (0.86 + broad * 0.28) * (0.92 + stroke * 0.16) * (0.96 + grain * 0.08) * (0.92 + 0.1 * w[2]) * (0.45 + 0.55 * ao ** 0.8) * (1 - 0.42 * dirt), cool = (0.5 - stroke) * 0.1 + (1 - ao) * 0.16, l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      // Shadows are painted cooler and a little richer, light warmer; worn edges take a light of the same colour, not white.
      const tint = [1 - cool * 0.7, 1 - cool * 0.25, 1 + cool * 0.9], rich = 1 + (1 - ao) * 0.35;
      for (let k = 0; k < 3; k++) { const s = Math.max(0, l + (c[k] - l) * rich) * tint[k] * v; out[k] = s + (Math.min(0.82, c[k] * 2.1 + 0.05 + 0.07 * metal0) - s) * worn * 0.72; }
      metal = clamp(metal0 * (1 - dirt * 0.6)); gloss = clamp(gloss + worn * 0.25 - dirt * 0.3 + (grain - 0.5) * 0.12);
    }
    // Rows of a picture begin at the top.
    const at = (size - 1 - Math.floor(i / size)) * size + (i % size), p = at * 4; done[at] = 1;
    for (let k = 0; k < 3; k++) { maps.albedo[p + k] = byte(gamma(out[k])); maps.normal[p + k] = byte(w[k] * 127 + 128); maps.glow[p + k] = byte(gamma(Math.min(1, E[o + k] * 0.6))); }
    maps.mix[p] = byte(ao * 255); maps.mix[p + 1] = byte(metal * 255); maps.mix[p + 2] = byte(gloss * 255);
  }
  const names = Object.keys(maps); for (const k of names) for (let i = 3; i < maps[k].length; i += 4) maps[k][i] = 255;
  // Colour runs on past the edge of every piece, so that smaller mip levels do not mix in black.
  for (let s = 0; s < 10; s++) {
    const next = done.slice(), from = [0, 0, 0, 0];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x; if (done[i]) continue; let c = 0; if (x > 0 && done[i - 1]) from[c++] = i - 1; if (x < size - 1 && done[i + 1]) from[c++] = i + 1; if (y > 0 && done[i - size]) from[c++] = i - size; if (y < size - 1 && done[i + size]) from[c++] = i + size; if (!c) continue;
      next[i] = 1; for (const k of names) for (let q = 0; q < 3; q++) { let v = 0; for (let j = 0; j < c; j++) v += maps[k][from[j] * 4 + q]; maps[k][i * 4 + q] = v / c; }
    }
    done = next;
  }

  // One column after the other, each number as the difference from the one before it, high and low bytes apart: that is what packs well.
  const count = V.part.length, out = [], wide = (n, at) => { let was = 0; const lo = new Uint8Array(n), hi = new Uint8Array(n); for (let i = 0; i < n; i++) { const v = at(i) & 65535, d = ((v - was) << 16) >> 16, z = ((d << 1) ^ (d >> 31)) & 65535; was = v; lo[i] = z; hi[i] = z >> 8; } out.push(lo, hi); }, slim = (at) => { let was = 0; const b = new Uint8Array(count); for (let i = 0; i < count; i++) { const v = at(i) & 255; b[i] = v - was; was = v; } out.push(b); };
  if (count > 65535) throw new Error('too many points'); out.push(new Uint8Array(new Uint32Array([count, I.length]).buffer));
  for (let k = 0; k < 3; k++) wide(count, (i) => Math.round(clamp(V.pos[i * 3 + k], -250, 250) * 128)); for (let k = 0; k < 2; k++) wide(count, (i) => Math.round((k ? 1 - V.uv[i * 2 + 1] : V.uv[i * 2]) * 65535));
  for (const [k, scale] of [[3, 255], [2, 255], [0, 1], [1, 1], [4, 1]]) slim((i) => Math.round(V.skin[i * 5 + k] * scale)); for (let k = 0; k < 3; k++) slim((i) => Math.round(V.nor[i * 3 + k] * 127)); wide(I.length, (i) => I[i]);
  const raw = new Uint8Array(out.reduce((n, b) => n + b.length, 0)); let to = 0; for (const b of out) { raw.set(b, to); to += b.length; }
  window.out = { ...maps, mesh: raw };
  return { id, points: count, triangles: I.length / 3, pieces: list.length, texels: +scale.toFixed(2), used: +(used / size / size).toFixed(2), bytes: raw.length, seconds: +((performance.now() - started) / 1000).toFixed(1) };
};
window.piece = (k, from, size) => { const b = window.out[k].subarray(from, from + size); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
window.long = (k) => window.out[k].length; window.ready = true;
