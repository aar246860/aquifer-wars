import { HEAD } from '../../src/render/stage2/shaders';
import { BLOW } from '../../src/modes/corridor/sim/world';
import { POSE, type Unit } from '../../src/modes/corridor/sim/units';
import { HERO_IDS, ROSTER } from '../../src/modes/corridor/sim/roster';
import { Actor } from '../../src/modes/corridor/gl/actor';
import { SHADE, SKIN_VS, SUN, bodyOf, mapsOf, program, settle, sunMap, sunRows, type Body } from '../../src/modes/corridor/gl/figures';
import { loadSuit } from '../../src/modes/corridor/gl/pack';
import { HUE, HUES } from '../../src/modes/corridor/gl/sparks';

const SIZE = 1024;
/** One figure under a lamp: the same bones and paint as in the match, near enough to look it in the face. */
const STUDIO_FS = `${HEAD}precision highp sampler2DArray; in vec2 uv; in vec3 w, r0, r1, r2, g; flat in float both; uniform sampler2DArray A, N, M, E; uniform vec3 eye, edge, side; ${SHADE} out vec4 o;
const vec3 L = vec3(${SUN.join(',')});
void main() {
  vec3 t = vec3(uv, 0.), c = texture(A, t, -.6).rgb, m = texture(M, t).rgb, e = texture(E, t).rgb, k = (texture(N, t, -.5).xyz * 255. - 128.) / 127., f = normalize(g), n = normalize(vec3(dot(r0, k), dot(r1, k), dot(r2, k))), v = normalize(eye - w);
  if (both > .5 && dot(f, v) < 0.) { n = -n; f = -f; c *= .6; }
  float s = sunny(w, f), d = max(dot(n, L), 0.), nv = max(dot(n, v), .02), rough = mix(.85, .24, m.b), a = rough * rough; vec3 h = normalize(L + v), f0 = mix(vec3(.04), c * 1.6 + .03, m.g); float nh = max(dot(n, h), 0.), q = nh * nh * (a * a - 1.) + 1.;
  vec3 spec = f0 * min(6., a * a / (3.14 * q * q) * .25 / mix(max(d * nv, .06), 1., a)), sky = mix(vec3(.105, .095, .10), vec3(.30, .37, .50), n.z * .5 + .5) * m.r, bent = reflect(-v, n);
  float away = pow(1. - nv, 2.6), left = smoothstep(.0, .8, dot(n, side)), right = smoothstep(.0, .8, -dot(n, side)) * .7, step_ = smoothstep(.0, .22, d) * .55 + d * .45;
  vec3 x = c * sky * (1. - .5 * m.g) + (c * (1. - .55 * m.g) * step_ + spec * d) * vec3(2.5, 2.2, 1.8) * s + c * 1.5 * m.g * mix(vec3(.08, .07, .07), vec3(.42, .52, .66), smoothstep(-.3, .8, bent.z)) * m.r;
  x += (edge * left + vec3(.45, .62, .9) * right) * away * (.25 + .75 * m.r) * (.35 + c * 1.6) * 1.5 + e * 2.2; x = x * (1. + x * .12) / (1. + x * .55); o = vec4(pow(x, vec3(1. / 2.2)), 1.); }`;
const FLOOR_VS = `${HEAD}layout(location=0) in vec2 q; uniform vec4 X, Y, Z, W; out vec3 w; void main() { w = vec3((q * 2. - 1.) * 95., 0.); vec4 v = vec4(w, 1.); gl_Position = vec4(dot(X, v), dot(Y, v), dot(Z, v), dot(W, v)); }`;
const FLOOR_FS = `${HEAD}in vec3 w; uniform vec3 edge; uniform float time; ${SHADE} out vec4 o;
void main() { float l = length(w.xy), s = 1. - sunny(w, vec3(0., 0., .4)), soft = exp(-l * l / 420.), at = atan(w.y, w.x) / 6.28318, ring = smoothstep(1.4, .3, abs(l - 40.)) + .55 * smoothstep(.9, .2, abs(l - 45.)) * step(.3, fract(at * 60. + time * .2)) + .10 * smoothstep(46., 20., l); vec3 c = edge * ring * .8 * (1. - .6 * s); float a = max(s * .62, soft * .55) * smoothstep(95., 60., l); o = vec4(pow(c, vec3(1. / 2.2)) * min(1., ring * 1.2), max(a, ring * .5)); }`;

export class Turntable {
  readonly canvas = document.createElement('canvas'); private readonly gl: WebGL2RenderingContext; private readonly sun; private readonly solid; private readonly floor; private readonly map; private readonly corners: WebGLVertexArrayObject;
  private body: Body | null = null; private maps: WebGLTexture[] = []; private actor = new Actor(); private readonly unit: Unit; private run = 0; private last = 0; private asked = 0; private time = 0; private hue = 0;
  /** Which way the figure looks, away from the viewer's; how near and how high the viewer is. */
  yaw = -0.55; near = 1; tall = 0.2; aim = 36; spin = true; private held = false; private act = 0; private readonly eye = new Float32Array(3);
  constructor() {
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); if (!gl) throw new Error('webgl2'); this.gl = gl;
    this.sun = program(gl, SKIN_VS, `${HEAD}void main() {}`); this.solid = program(gl, SKIN_VS, STUDIO_FS); this.floor = program(gl, FLOOR_VS, FLOOR_FS); for (const q of [this.sun, this.solid, this.floor]) settle(gl, q); this.map = sunMap(gl, SIZE, SIZE); gl.useProgram(this.sun.p); sunRows(gl, this.sun.at);
    gl.useProgram(this.solid.p); (['A', 'N', 'M', 'E', 'D'] as const).forEach((n, i) => gl.uniform1i(this.solid.at[n], i)); gl.useProgram(this.floor.p); gl.uniform1i(this.floor.at.D, 4);
    for (const q of [this.solid, this.floor]) { gl.useProgram(q.p); gl.uniform4f(q.at.sunAt, 0, 0, 1, 1); gl.uniform1f(q.at.sunPx, 1 / SIZE); gl.uniform1f(q.at.self, 1); }
    this.corners = gl.createVertexArray(); gl.bindVertexArray(this.corners); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.unit = { id: 0, who: 0, live: true, pose: POSE.idle, poseT: 0, swing: 0, slot: -1, wind: 0, act: 0, after: 0, hold: 0, gx: 0, gy: 0, vx: 0, vy: 0, push: 0, dash: false, air: 0, stun: 0, face: 0, stride: 0, shot: 0 } as unknown as Unit;
    let from = 0; this.canvas.addEventListener('pointerdown', (e) => { this.held = true; this.spin = false; from = e.clientX; this.canvas.setPointerCapture(e.pointerId); }); this.canvas.addEventListener('pointermove', (e) => { if (this.held) { this.yaw += (e.clientX - from) * 0.011; from = e.clientX; } }); for (const n of ['pointerup', 'pointercancel']) this.canvas.addEventListener(n, () => { this.held = false; });
  }
  async show(who: number): Promise<void> {
    const n = ++this.asked, suit = await loadSuit(HERO_IDS[who], 1024); if (n !== this.asked) return; const { gl } = this; if (this.body) { gl.deleteVertexArray(this.body.vao); for (const b of this.body.buffers) gl.deleteBuffer(b); for (const t of this.maps) gl.deleteTexture(t); }
    this.body = bodyOf(gl, suit); this.maps = mapsOf(gl, [suit], suit.size); this.unit.who = who; this.unit.shot = ROSTER[who].shot; this.actor.wear(who); this.hue = HUE[ROSTER[who].faction]; this.act = 0; this.unit.pose = POSE.idle; this.unit.slot = -1; this.unit.swing = 0;
  }
  /** Shows a blow, or a skill by its number. */
  strike(slot = -1): void { const u = this.unit; if (this.act > 0) return; this.act = 1; u.poseT = 0; if (slot < 0) { u.pose = POSE.strike; u.swing = u.shot > 0 ? BLOW.far : BLOW.near; } else { u.pose = POSE.cast; u.slot = slot; u.wind = Math.max(0.12, ROSTER[u.who].skills[slot].wind); } }
  /** Walks on the spot at `v` px in a second. */
  walk(v: number): void { this.unit.gx = Math.cos(this.unit.face) * v; this.unit.gy = Math.sin(this.unit.face) * v; }
  /** Moves the figure on without drawing. */
  step(dt: number): void {
    const u = this.unit; this.time += dt; u.poseT += dt; const v = Math.hypot(u.gx, u.gy); if (v > 0) this.walk(v); u.stride += v * dt; if (u.swing > 0 && (u.swing -= dt) <= 0) { u.swing = 0; u.poseT = 0; } if (u.slot >= 0 && (u.wind -= dt) <= 0) { u.slot = -1; u.poseT = 0; } if (this.act > 0 && u.swing <= 0 && u.slot < 0 && u.poseT > 0.5) { this.act = 0; u.pose = POSE.idle; }
    if (this.spin) this.yaw += dt * 0.32; this.actor.step(u, dt);
  }
  start(): void { if (this.run) return; this.last = performance.now(); const go = (now: number): void => { this.run = requestAnimationFrame(go); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.step(dt); this.draw(); }; this.run = requestAnimationFrame(go); }
  stop(): void { cancelAnimationFrame(this.run); this.run = 0; }
  draw(): void {
    const { gl, canvas, actor, body, eye } = this, r = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.max(2, Math.round((r.width || canvas.width) * k)), h = Math.max(2, Math.round((r.height || canvas.height) * k)); if (r.width > 0 && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; } if (!body) return;
    // The viewer stands so that the sun comes over the left shoulder; the figure turns, the light stays.
    const az = -2.356 + 0.95, up = this.tall, far = 250 / this.near, cx = Math.cos(az), cy = Math.sin(az), ce = Math.cos(up), se = Math.sin(up), F = 2.9, aspect = canvas.width / canvas.height, wide = F / aspect, { aim } = this; this.unit.face = az - this.yaw; eye[0] = cx * ce * far; eye[1] = cy * ce * far; eye[2] = aim + se * far;
    actor.bend(0, 0, 1, 1, 0); const X = [cy * wide, -cx * wide, 0, 0], Y = [-cx * se * F, -cy * se * F, ce * F, -aim * ce * F], W = [-cx * ce, -cy * ce, -se, far + aim * se], near = far * 0.4, end = far * 1.8, a = (end + near) / (end - near), b = (-2 * end * near) / (end - near), Z = [W[0] * a, W[1] * a, W[2] * a, W[3] * a + b];
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER, this.map.fb); gl.viewport(0, 0, SIZE, SIZE); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(this.sun.p); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); const blow = [actor.drift[0], actor.drift[1], actor.drift[2], this.time];
    gl.uniform4fv(this.sun.at.B, actor.skin); gl.uniform4fv(this.sun.at.blow, blow); gl.bindVertexArray(body.vao); gl.drawElements(gl.TRIANGLES, body.n, gl.UNSIGNED_SHORT, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.maps.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); }); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.map.tex);
    const c = this.hue * 3, edge = [HUES[c], HUES[c + 1], HUES[c + 2]];
    for (const q of [this.floor, this.solid]) { gl.useProgram(q.p); gl.uniform4fv(q.at.X, X); gl.uniform4fv(q.at.Y, Y); gl.uniform4fv(q.at.Z, Z); gl.uniform4fv(q.at.W, W); gl.uniform3fv(q.at.edge, edge); }
    gl.useProgram(this.floor.p); gl.uniform1f(this.floor.at.time, this.time); gl.depthMask(false); gl.bindVertexArray(this.corners); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    gl.useProgram(this.solid.p); gl.uniform4fv(this.solid.at.B, actor.skin); gl.uniform4fv(this.solid.at.blow, blow); gl.uniform3fv(this.solid.at.eye, eye); gl.uniform3f(this.solid.at.side, -cy * 0.8 - cx * 0.45, cx * 0.8 - cy * 0.45, 0.35); gl.bindVertexArray(body.vao); gl.drawElements(gl.TRIANGLES, body.n, gl.UNSIGNED_SHORT, 0); gl.disable(gl.DEPTH_TEST);
  }
  close(): void { this.stop(); this.asked++; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.canvas.remove(); }
}
