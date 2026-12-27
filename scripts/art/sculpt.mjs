/**
 * First half of the portrait pipeline: node scripts/art/sculpt.mjs <figure>[-wide] [width] [folder]
 *
 * -stage and -wide are wider frames round the same figure.
 * figures/<figure>.glsl holds a figure as distance functions, figures/<figure>.json its camera and lamps. The graphics card walks every
 * ray to the surface and writes down what a painter has to know about each point, not a finished picture: which way it faces, how
 * deep it lies, what it is made of, what light reaches it. paint.py makes the picture from that. Writes <folder>/<figure>.f32 (planes of
 * 32 bit floats, row by row from the top) and <figure>.meta.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [name, wide = '800', out = 'artifacts/art/g'] = process.argv.slice(2), here = new URL('.', import.meta.url), text = (f) => readFileSync(new URL(f, here), 'utf8');
const [figure, frame] = name.split('-'), settings = JSON.parse(text(`figures/${figure}.json`)), set = frame ? { ...settings, ...settings[frame] } : settings, W = Number(wide), H = Math.round(W * (set.aspect ?? 1.25));
// A wider frame shows the figure at the same height; only more of the place comes into view.
set.upright = settings.zoom;
if (frame) set.zoom = settings.zoom * set.aspect / 1.25 * (settings[frame].near ?? 1);

const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec2 size; uniform vec3 eye, right, up, ahead; uniform float zoom; uniform vec2 shift;
uniform vec3 lampA, lampB, lampC; uniform float far; uniform vec4 keyAt, nearAt;
layout(location=0) out vec4 g0; layout(location=1) out vec4 g1; layout(location=2) out vec4 g2; layout(location=3) out vec4 g3; layout(location=4) out vec4 g4;
`;
const MAIN = `
float D(vec3 p) { return map(p).x; }
/** What stands in the way of the first lamp. A figure that holds this lamp in its hand says so with CASTS. */
#ifndef CASTS
#define CASTS D
#endif
float reachKey(vec3 p, vec3 n, float w) {
  vec3 l = keyAt.w > 0. ? keyAt.xyz - p : normalize(lampA) * 14.; float s = 1., t = .03, end = length(l); l /= end;
  for (int i = 0; i < 90; i++) { float h = CASTS(p + n * .014 + l * t); s = min(s, w * h / t); if (s < .002 || t > end) break; t += clamp(h, .010, .5); }
  return clamp(s, 0., 1.);
}
vec3 facing(vec3 p, float e) { vec2 k = vec2(1, -1); return normalize(k.xyy * D(p + k.xyy * e) + k.yyx * D(p + k.yyx * e) + k.yxy * D(p + k.yxy * e) + k.xxx * D(p + k.xxx * e)); }
/** The lamp in the scene, which the thing that holds it does not shade either. */
float reachNear(vec3 p, vec3 n, vec3 l, float w) {
  float s = 1., t = .03, end = 4.; if (nearAt.w > 0.) { l = nearAt.xyz - p; end = length(l); l /= end; }
  for (int i = 0; i < 60; i++) { float h = CASTS(p + n * .014 + l * t); s = min(s, w * h / t); if (s < .002 || t > end) break; t += clamp(h, .012, .4); }
  return clamp(s, 0., 1.);
}
/** Light that arrives from a lamp; w: how sharp its shadows are. */
float reach(vec3 p, vec3 n, vec3 l, float w) {
  float s = 1., t = .03;
  for (int i = 0; i < 70; i++) { float h = D(p + n * .012 + l * t); s = min(s, w * h / t); if (s < .002 || t > 14.) break; t += clamp(h, .014, .5); }
  return clamp(s, 0., 1.);
}
float open(vec3 p, vec3 n) { float s = 0., a = 1.; for (int i = 1; i <= 6; i++) { float h = .035 * float(i * i); s += a * max(0., h - D(p + n * h)) / h; a *= .82; } return clamp(1. - s * .42, 0., 1.); }
void main() {
  vec2 uv = (vec2(gl_FragCoord.x, gl_FragCoord.y) - .5 * size) / size.x * 2. - shift;
  vec3 ro = eye, rd = normalize(ahead * zoom + right * uv.x + up * uv.y);
  float t = START; vec2 m = vec2(0); bool hit = false; float close = 1e9;
  for (int i = 0; i < 260; i++) { m = map(ro + rd * t); close = min(close, m.x / t); if (m.x < .0004 * t) { hit = true; break; } t += m.x * STEP; if (t > far) break; }
  if (!hit) { g0 = vec4(0); g1 = vec4(0); g2 = vec4(0, 0, 0, close); g3 = vec4(0); g4 = vec4(0); return; }
  vec3 p = ro + rd * t, n = facing(p, m.y == 3. ? .012 : .0016), soft = facing(p, .03);
  float bend = 0.; { vec3 a = normalize(abs(n.y) < .9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0))), b = cross(n, a); float e = .045; bend = (D(p + a * e) + D(p - a * e) + D(p + b * e) + D(p - b * e) - 4. * D(p)) / (4. * e); }
  vec3 colour = vec3(.5), glow = vec3(0); float gloss = .3, metal = 0.;
  stuff(m.y, p, n, colour, gloss, metal, glow);
  g0 = vec4(n, t);
  g1 = vec4(colour, m.y);
  g2 = vec4(reachKey(p, n, 18.), reach(p, n, normalize(lampB), 9.), reachNear(p, n, normalize(lampC), 7.), bend);
  g3 = vec4(glow, gloss);
  g4 = vec4(soft, open(p, n) + (metal > .5 ? 2. : 0.));
}`;

const browser = await chromium.launch({ args: ['--use-angle=' + (process.env.AW_ANGLE ?? 'gl'), '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage();
page.on('console', (m) => console.log(m.text()));
const t0 = Date.now(), code = HEAD + text('kit.glsl') + (set.with ?? []).map((f) => text(`figures/${f}.glsl`)).join('\n') + text(`figures/${figure}.glsl`) + `\n#define START ${(set.start ?? 1).toFixed(2)}\n#define STEP ${(set.step ?? 0.85).toFixed(2)}\n` + MAIN;
await page.setContent('<canvas></canvas>');
const card = await page.evaluate(async ({ code, W, H, set }) => {
  const c = document.querySelector('canvas'), g = c.getContext('webgl2', { powerPreference: 'high-performance' });
  if (!g.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
  const make = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) { const log = g.getShaderInfoLog(s), at = [...log.matchAll(/0:(\d+)/g)].slice(0, 6).map((m) => `${m[1]}: ${src.split('\n')[m[1] - 1]}`); throw new Error(log + '\n' + at.join('\n')); } return s; };
  const p = g.createProgram();
  g.attachShader(p, make(g.VERTEX_SHADER, '#version 300 es\nvoid main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(q, 0, 1); }'));
  g.attachShader(p, make(g.FRAGMENT_SHADER, code));
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
  g.useProgram(p);
  const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  const ahead = unit(sub(set.at, set.eye)), roll = set.roll ?? 0, r0 = unit(cross(ahead, [0, 1, 0])), u0 = cross(r0, ahead), right = r0.map((v, i) => v * Math.cos(roll) + u0[i] * Math.sin(roll)), up = u0.map((v, i) => v * Math.cos(roll) - r0[i] * Math.sin(roll));
  const at = (n) => g.getUniformLocation(p, n), v3 = (n, v) => g.uniform3f(at(n), ...v);
  g.uniform2f(at('size'), W, H); v3('eye', set.eye); v3('right', right); v3('up', up); v3('ahead', ahead); g.uniform1f(at('zoom'), set.zoom); g.uniform2f(at('shift'), ...(set.shift ?? [0, 0]));
  v3('lampA', set.lamps[0]); v3('lampB', set.lamps[1]); v3('lampC', set.lamps[2]); g.uniform1f(at('far'), set.far ?? 30); g.uniform4f(at('keyAt'), ...(set.keyAt ?? [0, 0, 0]), set.keyAt ? 1 : 0); g.uniform4f(at('nearAt'), ...(set.paint.spots?.[0]?.at ?? [0, 0, 0]), set.paint.spots?.length ? 1 : 0);
  const planes = 5, targets = Array.from({ length: planes }, () => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, W, H); return t; }), f = g.createFramebuffer();
  g.bindFramebuffer(g.FRAMEBUFFER, f);
  targets.forEach((t, i) => g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0 + i, g.TEXTURE_2D, t, 0));
  g.drawBuffers(targets.map((_, i) => g.COLOR_ATTACHMENT0 + i));
  g.viewport(0, 0, W, H); g.enable(g.SCISSOR_TEST);
  // Small tiles: the driver ends a job that keeps the card busy for too long.
  const S = 100, one = new Float32Array(4);
  for (let y = 0; y < H; y += S) { for (let x = 0; x < W; x += S) { g.scissor(x, y, S, S); g.drawArrays(g.TRIANGLES, 0, 3); g.flush(); } g.readPixels(0, y, 1, 1, g.RGBA, g.FLOAT, one); await new Promise((r) => setTimeout(r)); }
  window.read = (i, y, h) => { g.readBuffer(g.COLOR_ATTACHMENT0 + i); const d = new Float32Array(W * h * 4); g.readPixels(0, y, W, h, g.RGBA, g.FLOAT, d); const b = new Uint8Array(d.buffer); let s = ''; for (let k = 0; k < b.length; k += 32768) s += String.fromCharCode(...b.subarray(k, k + 32768)); return btoa(s); };
  const project = (q) => { const d = sub(q, set.eye), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = dot(d, ahead), s = set.shift ?? [0, 0]; return [((dot(d, right) / z) * set.zoom + s[0]) * 0.5 * W + W / 2, H / 2 - ((dot(d, up) / z) * set.zoom + s[1]) * 0.5 * W]; };
  const e = g.getExtension('WEBGL_debug_renderer_info');
  return { card: e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?', right, up, ahead, marks: Object.fromEntries(Object.entries(set.marks ?? {}).map(([k, q]) => [k, project(q)])) };
}, { code, W, H, set }).catch(async (e) => { console.error(e.message); await browser.close(); process.exit(1); });
mkdirSync(out, { recursive: true });
const all = Buffer.alloc(W * H * 16 * 5), rows = 200;
for (let i = 0; i < 5; i++) for (let y = 0; y < H; y += rows) {
  const h = Math.min(rows, H - y), b = Buffer.from(await page.evaluate(([i, y, h]) => window.read(i, y, h), [i, y, h]), 'base64');
  // The card counts rows from the bottom.
  for (let k = 0; k < h; k++) b.copy(all, (i * H + (H - 1 - (y + k))) * W * 16, k * W * 16, (k + 1) * W * 16);
}
writeFileSync(`${out}/${name}.f32`, all);
writeFileSync(`${out}/${name}.meta.json`, JSON.stringify({ w: W, h: H, ...card, set }));
console.log(`${name}: ${W} x ${H}, ${((Date.now() - t0) / 1000).toFixed(1)} s on ${card.card}`);
await browser.close();
