// The bake itself, run inside headless Chromium. Camera and light are the same for every sprite of the game.
import * as THREE from 'three';
import { SPRITES, STUDIES } from './models.js';
import { surface, unturn } from './surface.js';

/** Orthographic camera, 55 degrees above the ground, from the south. The picture is stretched by 1 / sin 55 afterwards: the ground stays square and one px of height moves up by cot 55 = 0.70 px. */
let TILT = (55 * Math.PI) / 180;
const LIFT = 1 / Math.tan(TILT);
/** Towards the sun: upper left. In px of the world with y to the north. */
const SUN = new THREE.Vector3(-0.55, 0.55, 0.85).normalize();
/** Headings in a full turn, samples per atlas px and side, rays for the open sky and for the sun. */
const TURNS = 32, SS = 4, SKY = 56, RAYS = 36, DEPTH = 1024;

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setClearColor(0, 0); renderer.autoClear = true;
const float = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false };
const depthTarget = new THREE.WebGLRenderTarget(DEPTH, DEPTH, { ...float });
const depthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { dir: { value: new THREE.Vector3() } },
  vertexShader: 'uniform vec3 dir; varying float d; void main() { vec4 w = modelMatrix * vec4(position, 1.); d = dot(w.xyz, dir); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'varying float d; void main() { gl_FragColor = vec4(d + 1000., 0., 0., 1.); }' });
/** Hides what lies behind without being in the picture. */
const holdMaterial = surface({ color: '#000000', hold: true, double: true });
/** Adds one direction of light to surface (sky, sun) and to the ground below the picture (sky, sun). */
const rayMaterial = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, premultipliedAlpha: true,
  uniforms: { place: { value: null }, normal: { value: null }, depth: { value: null }, view: { value: new THREE.Matrix4() }, dir: { value: new THREE.Vector3() }, size: { value: 1 }, sun: { value: 0 }, ground: { value: 1 } },
  vertexShader: 'out vec2 t; void main() { t = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `precision highp float; in vec2 t; out vec4 o; uniform sampler2D place, normal, depth; uniform mat4 view; uniform vec3 dir; uniform float size, sun, ground;
    float open(vec3 p, float bias) { vec4 q = view * vec4(p, 1.); return step(texture(depth, q.xy * .5 + .5).r - 1000., dot(p, dir) + bias); }
    void main() { vec4 w = texture(place, t); vec3 n = texture(normal, t).xyz; vec4 m = vec4(0.);
      if (dot(n, n) > .5) { float c = dot(n, dir); if (c > 0.) { float v = open(w.xyz + n * .35, .3); m.r = sun > .5 ? 0. : v * c; m.g = sun > .5 ? v : 0.; } }
      float g = ground > .5 ? open(vec3((t.x * 2. - 1.) * size, (t.y * 2. - 1.) * size, .02), .15) : 1.;
      m.b = sun > .5 ? 0. : g * dir.z; m.a = sun > .5 ? g : 0.; o = m; }` });
const quad = new THREE.Scene(); quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), rayMaterial)); quad.children[0].frustumCulled = false;
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const skyDirs = Array.from({ length: SKY }, (_, i) => { const u = (i + 0.5) / SKY, a = i * 2.39996323, r = Math.sqrt(u) * 0.985; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - r * r)); });
const sunDirs = Array.from({ length: RAYS }, (_, i) => { const a = i * 2.39996323, r = Math.sqrt((i + 0.5) / RAYS) * 0.075, u = new THREE.Vector3(0, 0, 1).cross(SUN).normalize(), v = SUN.clone().cross(u); return SUN.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).normalize(); });

const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, z) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z); let v = 0; for (let k = 0; k < 8; k++) v += hash(X + (k & 1), Y + ((k >> 1) & 1), Z + (k >> 2)) * (k & 1 ? a : 1 - a) * ((k >> 1) & 1 ? b : 1 - b) * (k >> 2 ? c : 1 - c); return v; }
const gamma = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
const byte = (v) => Math.max(0, Math.min(255, Math.round(v)));

let targets = null;
function sized(n) {
  if (targets?.n === n) return targets;
  targets?.g.dispose(); targets?.light.dispose();
  const g = new THREE.WebGLRenderTarget(n, n, { ...float, count: 4 }), light = new THREE.WebGLRenderTarget(n, n, { ...float });
  return (targets = { n, g, light, read: Array.from({ length: 4 }, () => new Float32Array(n * n * 4)), lit: new Float32Array(n * n * 4) });
}
/** Glass lets the light through. */
const clear = (o) => o.isMesh && o.material.uniforms?.glass?.value < 1;

function render(def, model, shade, hold, turn, R) {
  const n = def.half * 2 * R, N = n * SS, { g, light, read, lit } = sized(N), angle = -(turn / TURNS) * Math.PI * 2;
  const scene = new THREE.Scene(), pivot = new THREE.Group(); pivot.rotation.z = angle; pivot.add(model); if (hold) pivot.add(hold); scene.add(pivot); scene.updateMatrixWorld(true);
  unturn.value.makeRotationZ(-angle);
  const s = Math.sin(TILT), eye = new THREE.OrthographicCamera(-def.half, def.half, def.half * s, -def.half * s, 1, 2000); eye.up.set(0, 0, 1); eye.position.set(0, -Math.cos(TILT) * 800, s * 800); eye.lookAt(0, 0, 0); eye.updateMatrixWorld();
  renderer.setRenderTarget(g); renderer.render(scene, eye);
  // A stand-in for the part above shades this one, but is not in the picture.
  if (shade) { pivot.add(shade); scene.updateMatrixWorld(true); }
  const panes = []; scene.traverse((o) => { if (clear(o) && o.visible) { panes.push(o); o.visible = false; } });
  scene.overrideMaterial = depthMaterial;
  renderer.setRenderTarget(light); renderer.clear();
  const u = rayMaterial.uniforms, reach = def.half * 1.55; u.place.value = g.textures[3]; u.normal.value = g.textures[1]; u.depth.value = depthTarget.texture; u.size.value = def.half; u.ground.value = def.still ? 0 : 1;
  const cast = (dirs, sun) => { for (const d of dirs) {
    const cam = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 1, 2000); cam.up.set(0, 1, 0.001); cam.position.copy(d).multiplyScalar(900); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    depthMaterial.uniforms.dir.value.copy(d); renderer.setRenderTarget(depthTarget); renderer.render(scene, cam);
    u.dir.value.copy(d); u.sun.value = sun; u.view.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    renderer.autoClear = false; renderer.setRenderTarget(light); renderer.render(quad, flat); renderer.autoClear = true;
  } };
  cast(skyDirs, 0); cast(sunDirs, 1);
  for (let i = 0; i < 4; i++) renderer.readRenderTargetPixels(g, 0, 0, N, N, read[i], undefined, i);
  renderer.readRenderTargetPixels(light, 0, 0, N, N, lit);
  for (const o of panes) o.visible = true; if (shade) pivot.remove(shade);

  const [C, Nn, E, P] = read, diffuse = new Uint8ClampedArray(n * n * 4), normal = new Uint8ClampedArray(n * n * 4), emissive = new Uint8ClampedArray(n * n * 4), shadow = new Uint8ClampedArray(n * n * 4), mask = new Uint8ClampedArray(n * n * 4);
  const skySum = skyDirs.reduce((a, d) => a + d.z, 0), cos = Math.cos(-angle), sin = Math.sin(-angle), near = Math.round(0.55 * R * SS);
  let x0 = n, y0 = n, x1 = 0, y1 = 0, cut = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = [0, 0, 0], v = [0, 0, 0], e = [0, 0, 0]; let hit = 0, metal = 0, high = 0, sun = 0, under = 0, open = 0, dull = 0, free = 0, edge = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) {
      // Row 0 of a picture read back from the card is the lowest one.
      const X = x * SS + i, Y = N - 1 - (y * SS + j), q = (Y * N + X) * 4;
      under += lit[q + 2] / skySum; open += lit[q + 3] / RAYS;
      if (C[q + 3] < 0.5) continue;
      hit++;
      const nx = Nn[q], ny = Nn[q + 1], nz = Nn[q + 2], px = P[q], py = P[q + 1], pz = P[q + 2];
      // How far the surface bends away (edges, worn) or in (corners, dirty).
      let bend = 0;
      for (const [dx, dy] of [[near, 0], [-near, 0], [0, near], [0, -near]]) {
        const X2 = X + dx, Y2 = Y + dy; if (X2 < 0 || Y2 < 0 || X2 >= N || Y2 >= N) continue; const k = (Y2 * N + X2) * 4; if (C[k + 3] < 0.5) { bend += 0.1; continue; }
        const ax = P[k] - px, ay = P[k + 1] - py, az = P[k + 2] - pz, l = Math.hypot(ax, ay, az) || 1; if (l > 5) { bend += (nx * ax + ny * ay + nz * az) < 0 ? 0.12 : 0; continue; }
        bend += Math.max(-0.5, Math.min(0.5, ((Nn[k] - nx) * ax + (Nn[k + 1] - ny) * ay + (Nn[k + 2] - nz) * az) / l));
      }
      const mx = px * cos - py * sin, my = px * sin + py * cos, broad = noise(mx * 0.16 + 40, my * 0.16 + 40, pz * 0.16), fine = noise(mx * 1.7 + 90, my * 1.7 + 90, pz * 1.7), streak = noise(mx * 1.3 + 9, my * 1.3 + 7, pz * 0.12);
      const sky = Math.min(1, (lit[q] / SKY) * 2.0 + 0.05), glow = E[q] + E[q + 1] + E[q + 2] > 0.02;
      let m = Nn[q + 3], f = 1, rough = C[q + 3] - 1, air = Math.min(1, (lit[q] / SKY) * 1.7 + 0.03);
      const c = [C[q], C[q + 1], C[q + 2]];
      if (!glow) {
        // Contact shade goes into the colour; the light of sun and lamps does not.
        f = (0.34 + 0.66 * sky ** 0.8) * (0.82 + broad * 0.26) * (0.9 + fine * 0.2) * (0.72 + 0.28 * Math.min(1, pz / 7));
        const worn = P[q + 3] * Math.max(0, Math.min(1, (bend - 0.16) * 2.4 * (0.35 + fine * 1.1))), dirt = Math.max(0, Math.min(0.7, -bend * 1.5)) + Math.max(0, (streak - 0.62) * 1.5) * (0.4 + E[q + 3]);
        for (let k = 0; k < 3; k++) c[k] = c[k] * f * (1 - dirt * 0.6) + (Math.min(0.8, c[k] * 2.1 + 0.1 * m + 0.03) - c[k] * f) * worn * 0.75;
        m = Math.min(1, m * (0.78 + fine * 0.3) * (1 - dirt * 0.7) + worn * 0.25);
        // Hands and weather: smudges, fine scratches along the thing, dirt in the corners, and edges rubbed bright.
        const bare = Nn[q + 3], smudge = noise(mx * 0.42 + 11, my * 0.42 + 17, pz * 0.42), scratch = Math.max(0, noise(mx * 0.16 + 5, my * 1.15 + 31, pz * 1.15) - 0.66) * 2.9;
        rough += (smudge - 0.5) * 0.24 - scratch * 0.42 * (0.25 + 0.75 * bare) + dirt * 0.4 - worn * 0.16;
        // Stone drinks from the ground: wet patches at its foot, dry above.
        if (bare < 0.2 && C[q + 3] > 1.7) { const wet = Math.max(0, Math.min(1, (noise(mx * 0.085 + 71, my * 0.085 + 23, 0) - 0.47 + (fine - 0.5) * 0.12) * 7)) * Math.max(0, Math.min(1, (17 - pz) / 8)); rough += (0.2 - rough) * wet; }
        air *= 1 - Math.max(0, Math.min(0.75, -bend * 1.3)); edge += Math.max(0, Math.min(1, (bend - 0.13) * 2.3 * (0.5 + fine * 0.8))) * (P[q + 3] > 0.5 ? 1 : 0.4);
      }
      for (let k = 0; k < 3; k++) { a[k] += c[k]; e[k] += E[q + k]; }
      dull += Math.max(0.05, Math.min(1, rough)); free += air;
      v[0] += nx; v[1] -= ny; v[2] += nz; metal += m; high += pz; sun += lit[q + 1] / RAYS;
    }
    const o = (y * n + x) * 4, full = SS * SS, dark = def.still ? 0 : 1 - (1 - 0.8 * (1 - open / full)) * (1 - 0.62 * Math.max(0, 1 - (under / full) * 1.04));
    if (hit) {
      // Two parts of the direction are enough, the third follows; metal takes its place.
      const l = Math.hypot(...v) || 1;
      for (let k = 0; k < 3; k++) { diffuse[o + k] = byte(gamma(a[k] / hit)); emissive[o + k] = byte(gamma(e[k] / hit)); }
      normal[o] = byte((v[0] / l) * 127 + 128); normal[o + 1] = byte((v[1] / l) * 127 + 128); normal[o + 2] = byte((metal / hit) * 255);
      diffuse[o + 3] = byte((hit / full) * 255); shadow[o + 1] = byte((high / hit) * 2); shadow[o + 2] = byte((sun / hit) * 255);
      mask[o] = byte((dull / hit) * 255); mask[o + 1] = byte((free / hit) * 255); mask[o + 2] = byte((edge / hit) * 255);
    } else { normal[o] = normal[o + 1] = 128; mask[o] = 180; mask[o + 1] = 255; }
    normal[o + 3] = emissive[o + 3] = shadow[o + 3] = mask[o + 3] = 255;
    shadow[o] = dark < 0.03 ? 0 : byte(dark * 255);
    if (hit && (x < 1 || y < 1 || x > n - 2 || y > n - 2)) cut++;
    if (hit || dark >= 0.03) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
  }
  // Even places, so that the shadows can be stored at half the size.
  if (cut) console.error(`The frame of ${def.half} px cuts ${cut} px off heading ${turn}`);
  return { n, half: def.half, box: [x0 & ~1, y0 & ~1, (x1 + 1) & ~1, (y1 + 1) & ~1], maps: { diffuse, normal, emissive, shadow, mask } };
}

/** Spreads colour a few px past the edge, so that smaller mip levels do not mix in black. */
function bleed({ n, maps: { diffuse, normal, shadow, mask } }, steps = 6) {
  let done = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) done[i] = diffuse[i * 4 + 3] ? 1 : 0;
  for (let s = 0; s < steps; s++) {
    const next = done.slice();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x; if (done[i]) continue; let c = 0; const sum = new Float32Array(11);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, k = Y * n + X; if (X < 0 || Y < 0 || X >= n || Y >= n || !done[k]) continue; c++; for (let q = 0; q < 3; q++) { sum[q] += diffuse[k * 4 + q]; sum[q + 3] += normal[k * 4 + q]; } sum[6] += shadow[k * 4 + 1]; sum[7] += shadow[k * 4 + 2]; for (let q = 0; q < 3; q++) sum[8 + q] += mask[k * 4 + q]; }
      if (!c) continue; next[i] = 1; for (let q = 0; q < 3; q++) { diffuse[i * 4 + q] = sum[q] / c; normal[i * 4 + q] = sum[q + 3] / c; } shadow[i * 4 + 1] = sum[6] / c; shadow[i * 4 + 2] = sum[7] / c; for (let q = 0; q < 3; q++) mask[i * 4 + q] = sum[8 + q] / c;
    }
    done = next;
  }
}

/** Pages of an atlas become layers of one texture; `PAD` keeps three mip levels apart. */
const PAD = 8, WIDTH = 2048, PAGE = 1024;
/** `R`: atlas px per px of the world. */
window.bake = (set, only, R = 2) => {
  const list = [], turns = {}, start = performance.now();
  for (const [name, def] of Object.entries(SPRITES[set])) {
    if (only && !name.startsWith(only)) continue;
    const model = def.build(), shade = def.shade?.(), hold = def.hold?.(), n = def.turns ?? 1; if (n > 1) turns[name] = n;
    hold?.traverse((o) => { if (clear(o)) o.visible = false; else if (o.isMesh) o.material = holdMaterial; });
    for (let t = 0; t < n; t++) { const s = render(def, model, shade, hold, t, R); bleed(s); if (s.box[2] > s.box[0]) list.push({ key: n > 1 ? `${name}/${t}` : name, ...s }); else throw new Error(`${name}: empty`); }
    model.traverse((o) => o.geometry?.dispose());
  }
  // Tallest first on shelves; the sizes are multiples of 8, so that the mip levels stay apart. A shelf never crosses two pages.
  const up = (v) => Math.ceil((v + PAD) / 8) * 8;
  list.sort((a, b) => (b.box[3] - b.box[1]) - (a.box[3] - a.box[1]) || (a.key < b.key ? -1 : 1));
  const shelves = [];
  for (const s of list) {
    const w = up(s.box[2] - s.box[0]), h = up(s.box[3] - s.box[1]); let shelf = shelves.find((q) => q.x + w <= WIDTH && q.h >= h);
    if (!shelf) { shelf = { x: 0, h }; shelves.push(shelf); }
    s.at = [shelf.x, 0]; s.shelf = shelf; shelf.x += w;
  }
  const pages = []; for (const q of shelves) { let p = pages.find((o) => o.y + q.h <= PAGE); if (!p) { p = { y: 0, n: pages.length }; pages.push(p); } q.y = p.n * PAGE + p.y; p.y += q.h; }
  // The last page is as tall as it has to be; the reader fills it up.
  const height = (pages.length - 1) * PAGE + pages.at(-1).y, table = {}, maps = {};
  for (const s of list) { s.at[1] = s.shelf.y; table[s.key] = [s.at[0], s.at[1], s.box[2] - s.box[0], s.box[3] - s.box[1], s.box[0] / R - s.half, s.box[1] / R - s.half]; }
  for (const k of ['diffuse', 'normal', 'emissive', 'shadow', 'mask']) {
    const out = new Uint8Array(WIDTH * height * 4); for (let i = 0; i < WIDTH * height; i++) out.set(k === 'normal' ? [128, 128, 0, 255] : k === 'diffuse' ? [0, 0, 0, 0] : k === 'mask' ? [180, 255, 0, 255] : [0, 0, 0, 255], i * 4);
    for (const s of list) { const w = s.box[2] - s.box[0], h = s.box[3] - s.box[1]; for (let j = 0; j < h; j++) { const from = ((s.box[1] + j) * s.n + s.box[0]) * 4; out.set(s.maps[k].subarray(from, from + w * 4), ((s.at[1] + j) * WIDTH + s.at[0]) * 4); } }
    maps[k] = out;
  }
  window.maps = maps;
  return { width: WIDTH, height, scale: R, turns, sprites: table, seconds: (performance.now() - start) / 1000, gpu: renderer.getContext().getParameter(renderer.getContext().RENDERER) };
};
/** One thing, whole, from any height and side and at any size: for the sheets and the badges. Writes the pictures as a bake would. */
window.study = (name, heading, tilt, R) => {
  const { half, build, still } = STUDIES[name], old = TILT; TILT = (tilt * Math.PI) / 180;
  const s = render({ half }, build(), null, null, still ? 0 : heading, R); TILT = old; bleed(s); window.maps = s.maps;
  return { n: s.n, half };
};
window.studies = Object.keys(STUDIES);
/** Raw bytes in pieces, as text: the only way out of a page that is not megabytes of JSON numbers. */
window.piece = (k, from, size) => { const b = window.maps[k].subarray(from, from + size); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
window.lift = LIFT; window.ready = true;
