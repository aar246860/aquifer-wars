import { LIFT } from '../../../render/stage2/atlas';
import { HEAD, NOISE } from '../../../render/stage2/shaders';
import { HEROES } from '../sim/field';
import type { Suit } from './pack';
import { BONES } from './rig';

type GL = WebGL2RenderingContext;
/** How much a figure may cost: samples of an edge, texels of the sun's view, whether it shades itself, texels of a map, most px of the screen for a px of the window. */
export interface Tier { samples: number; sun: number; self: boolean; skin: number; sharp: number }
export const TIERS: Record<'high' | 'mid' | 'low', Tier> = { high: { samples: 4, sun: 320, self: true, skin: 1024, sharp: 2 }, mid: { samples: 4, sun: 224, self: true, skin: 512, sharp: 1.5 }, low: { samples: 2, sun: 128, self: false, skin: 512, sharp: 1 } };

/** The same light as the rest of the picture has: from the north-west and above. `U` and `W` span what the sun sees. South counts downwards. */
export const SUN = [-0.477, -0.477, 0.738] as const, SUN_U = [0.7071, -0.7071, 0] as const, SUN_W = [0.522, 0.522, 0.6746] as const;
/** Half of the square that the sun sees of a figure, px, and how far its middle lies up along `W`. */
const SPAN = 79, RISE = 20;
/** Room around a figure in the picture, px of the world: west, east, north (with the height), south. */
export const ROOM = { w: 80, e: 80, n: 104, s: 54 } as const;
const COLS = 3, ROWS = 2;

/** Bends the mesh. Everything after it differs only in where it looks from: three rows that lead from the world to the picture. */
export const SKIN_VS = `${HEAD}layout(location=0) in vec3 p; layout(location=1) in vec2 soft; layout(location=2) in uvec3 bone; layout(location=3) in vec3 nor; layout(location=4) in vec2 cut;
uniform vec4 B[${BONES * 3}]; uniform vec4 X, Y, Z, W; uniform vec4 blow; out vec2 uv; out vec3 w, r0, r1, r2, g; flat out float both;
void main() {
  int a = int(bone.x) * 3, b = int(bone.y) * 3; vec4 q = vec4(p / 128., 1.), a0 = mix(B[a], B[b], soft.y), a1 = mix(B[a + 1], B[b + 1], soft.y), a2 = mix(B[a + 2], B[b + 2], soft.y);
  w = vec3(dot(a0, q), dot(a1, q), dot(a2, q)); r0 = a0.xyz; r1 = a1.xyz; r2 = a2.xyz; g = vec3(dot(r0, nor), dot(r1, nor), dot(r2, nor)); both = float(bone.z); uv = cut;
  // Cloth hangs behind the way and is never quite still.
  float s = soft.x; w += blow.xyz * s + g * s * sin(blow.w * 5.2 + q.z * .22 + q.y * .31) * (.5 + .11 * length(blow.xy)); w.z = max(w.z, .6 * step(.01, s) + w.z * step(s, .01));
  vec4 v = vec4(w, 1.); gl_Position = vec4(dot(X, v), dot(Y, v), dot(Z, v), dot(W, v)); }`;
const SUN_FS = `${HEAD}void main() {}`;
/** Share of the sun that arrives at a place of the figure. */
export const SHADE = `uniform highp sampler2DShadow D; uniform vec4 sunAt; uniform float sunPx, self;
float sunny(vec3 w, vec3 g) {
  if (self < .5) return 1.; vec3 q = w + g * 1.1; vec3 t = vec3(dot(q, vec3(${SUN_U.join(',')})), dot(q, vec3(${SUN_W.join(',')})) - ${RISE}.0, -dot(q, vec3(${SUN.join(',')}))) / ${SPAN * 2}.0 + .5; t.z -= .004; float s = 0.;
  for (int i = 0; i < 5; i++) { vec2 o = i == 0 ? vec2(0.) : vec2(i < 3 ? -1. : 1., (i & 1) == 0 ? -1. : 1.) * sunPx * .8; s += texture(D, vec3(sunAt.xy + clamp(t.xy + o, .004, .996) * sunAt.zw, t.z)); } return s * .2; }`;
/** What a figure is made of, for the light that falls on everything alike; a clear edge of light and the glint of metal are its own. */
const SOLID_FS = `${HEAD}precision highp sampler2DArray; in vec2 uv; in vec3 w, r0, r1, r2, g; flat in float both; uniform sampler2DArray A, N, M, E; uniform float layer, ground; uniform vec3 edge; ${SHADE}
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM;
const vec3 EYE = vec3(0., .5736, .8192), L = vec3(${SUN.join(',')});
void main() {
  vec3 t = vec3(uv, layer), c = texture(A, t, -.15).rgb, m = texture(M, t).rgb, e = texture(E, t).rgb, k = (texture(N, t, -.1).xyz * 255. - 128.) / 127., f = normalize(g), n = normalize(vec3(dot(r0, k), dot(r1, k), dot(r2, k)));
  if (both > .5 && dot(f, EYE) < 0.) { n = -n; f = -f; c *= .62; }
  float s = sunny(w, f), away = 1. - max(dot(n, EYE), 0.), back = smoothstep(-.1, .75, dot(n, normalize(vec3(.62, -.70, .30)))), rim = pow(away, 2.4) * back, sky = pow(away, 3.2) * smoothstep(-.2, .8, -n.x) * .45; vec3 h = normalize(L + EYE);
  float glint = pow(max(dot(n, h), 0.), mix(24., 130., m.b)) * m.b * m.b * (.35 + m.g) * s;
  e = e * 1.4 + (mix(vec3(dot(edge, vec3(.3, .59, .11))), edge, .55) * rim * mix(.3, .62, smoothstep(30., 52., w.z)) + vec3(.42, .60, .85) * sky) * (.3 + .7 * m.r) * (.28 + c * 1.5) + mix(vec3(1., .93, .8), c * 2.6, m.g) * glint * .95;
  // A little more of the sun than the ground gets: they are what the player looks at.
  float lit = max(dot(n, L), 0.) * s; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.14) * mix(vec3(.66, .69, .80), vec3(1.06), smoothstep(-.35, .45, dot(n, L)) * (.35 + .65 * s)); e += c * vec3(1., .88, .68) * (lit * .42 + pow(lit, 6.) * .25) * (1. - .4 * m.g);
  oA = vec4(clamp(c, 0., 1.), 1.); oN = vec4(n * .5 + .5, 1.); oE = vec4(e, 1.); oM = vec4(m.g, s * (.35 + .65 * m.r), clamp((w.z) / 85., 0., 1.), 1.); }`;
/** The shadow on the ground is what the sun does not see of it: sharp at the feet, softer with the height that throws it. */
const FALL_VS = `${HEAD}layout(location=0) in vec2 q; uniform vec4 view; uniform vec4 G[${HEROES}], F[${HEROES}], H[${HEROES}]; out vec2 d; flat out int i; void main() { i = gl_InstanceID; d = mix(vec2(-46.), vec2(104.), q); vec2 p = (G[i].xy + d - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.); }`;
const FALL_FS = `${HEAD}in vec2 d; flat in int i; uniform highp sampler2DShadow D; uniform vec4 G[${HEROES}], F[${HEROES}], H[${HEROES}]; out vec4 o; ${NOISE}
void main() {
  vec4 g = G[i], f = F[i], h = H[i]; if (g.w < .01) discard; vec3 q = vec3(d, 0.); vec2 t = vec2(dot(q, vec3(${SUN_U.join(',')})), dot(q, vec3(${SUN_W.join(',')})) - ${RISE}.0) / ${SPAN * 2}.0 + .5; float z = -dot(q, vec3(${SUN.join(',')})) / ${SPAN * 2}.0 + .5 - .004, far = clamp(dot(d, vec2(.7071)) / 62., 0., 1.), r = mix(.5, 3.4, far) / ${SPAN * 2}.0, s = 0., turn = hash(gl_FragCoord.xy) * 6.2832;
  if (t.x > 0. && t.y > 0. && t.x < 1. && t.y < 1.) for (int j = 0; j < 12; j++) { float a = turn + float(j) * 2.39996, l = sqrt((float(j) + .5) / 12.) * r; s += 1. - texture(D, vec3((clamp(t + vec2(cos(a), sin(a)) * l, .004, .996) + vec2(float(i % ${COLS}), float(i / ${COLS}))) / vec2(${COLS}., ${ROWS}.), z)); }
  s = s / 12. * mix(1., .72, far); vec2 a = (d - f.xy) * vec2(1., 1.35), b = (d - f.zw) * vec2(1., 1.35); float press = max(exp(-dot(a, a) / 48.) * exp(-h.x * .5), exp(-dot(b, b) / 48.) * exp(-h.y * .5)); o = vec4(max(max(s, press), exp(-dot(d * vec2(1., 1.3), d * vec2(1., 1.3)) / 300.) * .42) * g.w); }`;

const HOLO = 'const vec3 HOLO_[5] = vec3[5](vec3(.1,1.,.88), vec3(1.,.5,.12), vec3(.5,1.,.08), vec3(.62,.34,1.), vec3(1.,.16,.1));';
/** Sprites and figures in one row: those with a page below zero come out of the pictures drawn a moment ago, px for px. */
export const figured = (sprite: string): string => `${sprite.replace('void main()', 'uniform sampler2D FA, FN, FE, FM; uniform vec2 cell; void flatOne()')}
${HOLO}
float on(vec2 p, vec2 lo, vec2 hi) { return texture(FA, clamp(p, lo, hi) / vec2(textureSize(FA, 0))).a; }
void figure() {
  int i = -int(k.x) - 1; ivec2 c0 = ivec2(cell), lo = ivec2(i % ${COLS}, i / ${COLS}) * c0, hi = lo + c0, p = ivec2(gl_FragCoord.xy) + ivec2(r.xy); if (any(lessThan(p, lo)) || any(greaterThanEqual(p, hi))) discard;
  vec4 a = texelFetch(FA, p, 0); float c = a.a, rim = 0., near = 0., size = max(1., r.z), some = -k.y - 2., glow = some < 0. ? 1. : fract(some); vec3 line = some < 0. ? vec3(.12, 1., .55) : some > 3.9 ? vec3(1., .10, .07) : fract(some) > .8 ? vec3(.42, 1., .42) : vec3(.10, .40, 1.);
  if (c < .98 && k.y != 0.) { vec2 q = vec2(p) + .5, l0 = vec2(lo) + .5, h0 = vec2(hi) - .5; for (int j = 0; j < 12; j++) { float t = float(j) * .5236; vec2 d = vec2(cos(t), sin(t)) * size; rim = max(rim, on(q + d * 2.2, l0, h0)); near = max(near, on(q + d * .8, l0, h0)); } } rim *= min(1., abs(k.y));
  if (k.z > .5 && k.z < 1.5) {
    float all = max(c, rim) * f.w; if (all < .02) discard; vec3 tint = HOLO_[int(k.w)]; float scan = .55 + .45 * step(.5, fract(w.y * .25 - time * 1.5)), l = dot(a.rgb, vec3(.3, .6, .1)) / max(c, .01);
    oA = vec4(tint * .03, all); oN = vec4(.5, .5, 1., all); oE = vec4(tint * (rim * (1. - c) * .9 + c * (.08 + l * 1.5) * scan), all); oM = vec4(0., 1., 0., all); return; }
  float burn = 0.; if (k.z > 4.5) { vec2 q = vec2(p - lo) / size; float v = noise(q * .23) * .65 + noise(q * .7 + 9.) * .35 + float(p.y - lo.y) / float(c0.y) * .35 - .18; c *= step(k.w, v); rim = 0.; burn = smoothstep(.10, .0, v - k.w) * c; }
  // A dark line holds the shape on any ground; only outside of it a thin one in the colour of the side.
  float edge_ = max(near * .9, rim * .85) * min(1., abs(k.y)), all = max(c, edge_) * f.w; if (all < .02) discard; float body = c / max(max(c, edge_), .001), one = 1. / max(texelFetch(FA, p, 0).a, .01); vec4 n = texelFetch(FN, p, 0) * one, e = texelFetch(FE, p, 0) * one, m = texelFetch(FM, p, 0) * one;
  oA = vec4(mix(vec3(.006, .008, .01), min(a.rgb * one, 1.), body * (1. - burn)), all); oN = vec4(mix(vec3(.5, .5, 1.), n.xyz, body), all); oE = vec4((e.rgb * f.y * (1. - f.x) + vec3(1., .97, .92) * f.x * (.02 + .32 * dot(a.rgb * one, vec3(.3, .59, .11)) + .13 * max(n.z * 2. - 1., 0.)) + HOLO_[int(r.w + .5)] * burn * 2.4) * body + line * rim * (1. - near) * .42 * (1. - body), all);
  if (k.z > 1.5 && k.z < 4.5) { float skin = pow(1. - clamp(dot(n.xyz * 2. - 1., vec3(0., .5736, .8192)), 0., 1.), 3.2), band = smoothstep(.10, .0, abs(fract(float(p.y - lo.y) / float(c0.y) * 1.6 + time * .5) - .5)); oE.rgb += (k.z > 2.5 ? vec3(1., .72, .25) : vec3(.35, .68, 1.)) * (skin * .36 + band * .06 + .004) * body * f.w; } oM = vec4(m.r * body, m.g, m.b, all);
  // Below one half the light would take it for a roughness, see metal.ts. Heroes keep their own finish.
  if (metalOn > .5) oN.b = max(oN.b, .506);
}
void main() { if (k.x < -.5) figure(); else flatOne(); }`;

interface Prog { p: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }
/** Compiles, and gives the places of all that a program wants to be told. */
export function program(gl: GL, vs: string, fs: string): Prog {
  const p = gl.createProgram(); for (const [kind, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s); } gl.linkProgram(p); return { p, at: {} };
}
export function settle(gl: GL, q: Prog): void {
  if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(q.p) || (gl.getAttachedShaders(q.p) ?? []).map((s) => gl.getShaderInfoLog(s)).join('\n') || 'program');
  const n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS) as number; for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(q.p, i)!.name.replace('[0]', ''); q.at[name] = gl.getUniformLocation(q.p, name); }
}
export interface Body { vao: WebGLVertexArrayObject; buffers: WebGLBuffer[]; n: number }
export function bodyOf(gl: GL, { points, order }: Suit): Body {
  const vao = gl.createVertexArray(), a = gl.createBuffer(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
  for (const [i, n, kind, norm, at] of [[0, 3, gl.SHORT, false, 0], [1, 2, gl.UNSIGNED_BYTE, true, 6], [3, 3, gl.BYTE, true, 12], [4, 2, gl.UNSIGNED_SHORT, true, 16]] as const) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, kind, norm, 20, at); }
  gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 3, gl.UNSIGNED_BYTE, 20, 8); gl.bindVertexArray(null); return { vao, buffers: [a, b], n: order.length };
}
export const MAPS = ['albedo', 'normal', 'mix', 'glow'] as const;
/** The maps of several figures, one layer each. */
export function mapsOf(gl: GL, suits: readonly Suit[], size: number): WebGLTexture[] {
  return MAPS.map((name) => {
    const t = gl.createTexture(), s = name === 'glow' ? size / 2 : size, kind = gl.TEXTURE_2D_ARRAY, soft = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(kind, t); gl.texStorage3D(kind, Math.log2(s) - 2, name === 'albedo' || name === 'glow' ? gl.SRGB8_ALPHA8 : gl.RGBA8, s, s, suits.length);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(kind, k, v); if (soft) gl.texParameterf(kind, soft.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    suits.forEach((q, i) => { gl.texSubImage3D(kind, 0, 0, 0, i, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, q.images[name]); q.images[name].close(); }); gl.generateMipmap(kind); return t;
  });
}
/** Rows for what the sun sees, the same for every figure. */
export function sunRows(gl: GL, at: Prog['at']): void { const k = 1 / SPAN; gl.uniform4f(at.X, SUN_U[0] * k, SUN_U[1] * k, SUN_U[2] * k, 0); gl.uniform4f(at.Y, SUN_W[0] * k, SUN_W[1] * k, SUN_W[2] * k, -RISE * k); gl.uniform4f(at.Z, -SUN[0] * k, -SUN[1] * k, -SUN[2] * k, 0); gl.uniform4f(at.W, 0, 0, 0, 1); }
/** A square of depth for the sun, asked by comparison. */
export function sunMap(gl: GL, w: number, h: number): { fb: WebGLFramebuffer; tex: WebGLTexture } {
  const tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { fb, tex };
}

/**
 * The six heroes of a match, drawn anew for every picture: each into a cell of its own, with its own depth and smooth edges, from where the
 * stage takes them like any other sprite. The match has no more than six, so the cost is known before it begins.
 */
export class Figures {
  private readonly sun: Prog; private readonly solid: Prog; private readonly fall: Prog; private bodies: Body[] = []; private maps: WebGLTexture[] = []; private who: number[] = [];
  private map: { fb: WebGLFramebuffer; tex: WebGLTexture } | null = null; private many: { fb: WebGLFramebuffer; parts: WebGLRenderbuffer[] } | null = null; private flat: { fb: WebGLFramebuffer; tex: WebGLTexture[]; depth: WebGLRenderbuffer | null } | null = null; private ones: WebGLFramebuffer[] = [];
  tier: Tier = TIERS.high; private samples = 0; private sunSize = 0;
  /** Px of a cell, and px of the picture for each px of the world. */
  cw = 0; ch = 0; s = 1; private ax = 0; private ay = 0;
  /** What is to be drawn: skin, place within the cell, colour of its edge, cloth. */
  private readonly skins: (Float32Array | null)[] = Array.from({ length: HEROES }, () => null); private readonly at = new Float32Array(HEROES * 2); private readonly tint = new Float32Array(HEROES * 3); private readonly blow = new Float32Array(HEROES * 4);
  readonly ground = new Float32Array(HEROES * 4); readonly feet = new Float32Array(HEROES * 4); readonly lifted = new Float32Array(HEROES * 4); draws = 0; triangles = 0;
  private readonly units: number[]; private readonly picks: number[][]; private readonly clear = new Float32Array(4); private readonly far = new Float32Array([1]);

  constructor(private readonly gl: GL) {
    this.sun = program(gl, SKIN_VS, SUN_FS); this.solid = program(gl, SKIN_VS, SOLID_FS); this.fall = program(gl, FALL_VS, FALL_FS);
    this.units = [0, 1, 2, 3].map((i) => gl.COLOR_ATTACHMENT0 + i); this.picks = this.units.map((u, i) => this.units.slice(0, i + 1).map((v) => (v === u ? v : gl.NONE)));
  }
  get programs(): WebGLProgram[] { return [this.sun.p, this.solid.p, this.fall.p]; }
  settle(): void {
    const { gl } = this; for (const q of [this.sun, this.solid, this.fall]) settle(gl, q); gl.useProgram(this.sun.p); sunRows(gl, this.sun.at);
    gl.useProgram(this.solid.p); (['A', 'N', 'M', 'E', 'D'] as const).forEach((n, i) => gl.uniform1i(this.solid.at[n], i)); gl.uniform4f(this.solid.at.W, 0, 0, 0, 1); gl.useProgram(this.fall.p); gl.uniform1i(this.fall.at.D, 0);
  }
  /** `who`: for each of the six the number of its suit. */
  dress(suits: readonly Suit[], who: readonly number[]): void {
    const { gl } = this; for (const b of this.bodies) { gl.deleteVertexArray(b.vao); for (const q of b.buffers) gl.deleteBuffer(q); } for (const t of this.maps) gl.deleteTexture(t);
    this.bodies = suits.map((q) => bodyOf(gl, q)); this.maps = suits.length > 0 ? mapsOf(gl, suits, suits[0].size) : []; this.who = [...who]; this.skins.fill(null);
  }
  /** Room for the cells. Only when the window, the sharpness or the quality changes. */
  fit(s: number): void {
    const { gl, tier } = this, cw = Math.ceil((ROOM.w + ROOM.e) * s / 2) * 2, ch = Math.ceil((ROOM.n + ROOM.s) * s / 2) * 2, samples = Math.min(tier.samples, gl.getParameter(gl.MAX_SAMPLES) as number); this.s = s; this.ax = Math.round(ROOM.w * s); this.ay = Math.round(ROOM.n * s);
    if (this.sunSize !== tier.sun) { if (this.map) { gl.deleteFramebuffer(this.map.fb); gl.deleteTexture(this.map.tex); } this.sunSize = tier.sun; this.map = sunMap(gl, tier.sun * COLS, tier.sun * ROWS); }
    if (cw === this.cw && ch === this.ch && samples === this.samples) return; this.cw = cw; this.ch = ch; this.samples = samples; const w = cw * COLS, h = ch * ROWS, forms = [gl.SRGB8_ALPHA8, gl.RGBA8, gl.SRGB8_ALPHA8, gl.RGBA8];
    if (this.many) { gl.deleteFramebuffer(this.many.fb); for (const r of this.many.parts) gl.deleteRenderbuffer(r); } if (this.flat) { gl.deleteFramebuffer(this.flat.fb); for (const t of this.flat.tex) gl.deleteTexture(t); if (this.flat.depth) gl.deleteRenderbuffer(this.flat.depth); } for (const f of this.ones) gl.deleteFramebuffer(f);
    const room = (form: number, at: number, n: number): WebGLRenderbuffer => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, form, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); return r; };
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); const tex = forms.map((f, i) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, i === 0 ? gl.LINEAR : gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, this.units[i], gl.TEXTURE_2D, t, 0); return t; }); gl.drawBuffers(this.units);
    this.flat = { fb, tex, depth: samples > 1 ? null : room(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, 0) }; this.many = null;
    if (samples > 1) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); this.many = { fb: f, parts: [...forms.map((q, i) => room(q, this.units[i], samples)), room(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, samples)] }; gl.drawBuffers(this.units); }
    this.ones = [];
  }
  begin(): void { this.skins.fill(null); this.ground.fill(0); }
  /** One of the six: `x`, `y` px of the picture (down) where it stands. Gives the corner of its cell in `corner`. */
  readonly corner = new Int32Array(2);
  put(i: number, skin: Float32Array, x: number, y: number, high: number, r: number, g: number, b: number, drift: Float32Array, time: number): void {
    const x0 = Math.floor(x) - this.ax, y0 = Math.floor(y - high * LIFT * this.s) - this.ay; this.corner[0] = x0; this.corner[1] = y0; this.skins[i] = skin; this.at[i * 2] = x - x0; this.at[i * 2 + 1] = y - y0; this.tint[i * 3] = r; this.tint[i * 3 + 1] = g; this.tint[i * 3 + 2] = b; this.blow[i * 4] = drift[0]; this.blow[i * 4 + 1] = drift[1]; this.blow[i * 4 + 2] = drift[2]; this.blow[i * 4 + 3] = time + i * 1.3;
  }
  /** Draws all that have been put. */
  draw(): void {
    const { gl, sun, solid, map, cw, ch, s, sunSize: z } = this; this.draws = this.triangles = 0; let any = false; for (let i = 0; i < HEROES; i++) if (this.skins[i]) any = true; if (!any || !map || !this.flat) return;
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER, map.fb); gl.viewport(0, 0, z * COLS, z * ROWS); gl.clearBufferfv(gl.DEPTH, 0, this.far); gl.useProgram(sun.p); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    for (let i = 0; i < HEROES; i++) { const skin = this.skins[i], b = this.bodies[this.who[i]]; if (!skin || !b) continue; gl.viewport((i % COLS) * z, Math.floor(i / COLS) * z, z, z); gl.uniform4fv(sun.at.B, skin); gl.uniform4fv(sun.at.blow, this.blow, i * 4, 4); gl.bindVertexArray(b.vao); gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0); this.draws++; this.triangles += b.n / 3; }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, this.many?.fb ?? this.flat.fb); gl.viewport(0, 0, cw * COLS, ch * ROWS); for (let i = 0; i < 4; i++) gl.clearBufferfv(gl.COLOR, i, this.clear); gl.clearBufferfv(gl.DEPTH, 0, this.far);
    gl.useProgram(solid.p); for (let i = 0; i < 4; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.maps[i]); } gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, map.tex); gl.uniform1f(solid.at.self, this.tier.self ? 1 : 0); gl.uniform1f(solid.at.sunPx, 1 / z);
    for (let i = 0; i < HEROES; i++) {
      const skin = this.skins[i], b = this.bodies[this.who[i]]; if (!skin || !b) continue; const kx = 2 * s / cw, ky = 2 * s / ch; gl.viewport((i % COLS) * cw, Math.floor(i / COLS) * ch, cw, ch);
      gl.uniform4f(solid.at.X, kx, 0, 0, 2 * this.at[i * 2] / cw - 1); gl.uniform4f(solid.at.Y, 0, -ky, LIFT * ky, 1 - 2 * this.at[i * 2 + 1] / ch); gl.uniform4f(solid.at.Z, 0, -0.5736 / 220, -0.8192 / 220, 0.1); gl.uniform1f(solid.at.layer, this.who[i]); gl.uniform3fv(solid.at.edge, this.tint, i * 3, 3); gl.uniform4f(solid.at.sunAt, (i % COLS) / COLS, Math.floor(i / COLS) / ROWS, 1 / COLS, 1 / ROWS);
      gl.uniform4fv(solid.at.B, skin); gl.uniform4fv(solid.at.blow, this.blow, i * 4, 4); gl.bindVertexArray(b.vao); gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0); this.draws++; this.triangles += b.n / 3;
    }
    gl.disable(gl.DEPTH_TEST);
    if (this.many) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.many.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.fb); const w = cw * COLS, h = ch * ROWS; for (let i = 0; i < 4; i++) { gl.readBuffer(this.units[i]); gl.drawBuffers(this.picks[i]); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); } gl.drawBuffers(this.units); }
  }
  /** Their shadows, into the picture of all shadows that is bound. */
  shadows(view: Float32Array, corners: WebGLVertexArrayObject): void {
    const { gl, fall, map } = this; if (!map) return; gl.useProgram(fall.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, map.tex); gl.uniform4fv(fall.at.view, view); gl.uniform4fv(fall.at.G, this.ground); gl.uniform4fv(fall.at.F, this.feet); gl.uniform4fv(fall.at.H, this.lifted); gl.bindVertexArray(corners); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, HEROES); this.draws++;
  }
  bind(unit: number): void { const { gl } = this; if (!this.flat) return; for (let i = 0; i < 4; i++) { gl.activeTexture(gl.TEXTURE0 + unit + i); gl.bindTexture(gl.TEXTURE_2D, this.flat.tex[i]); } }
}
