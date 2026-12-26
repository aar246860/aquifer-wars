/**
 * The cover in motion: a painted plate that drifts by its nearness map, the light in the shaft, the lamp of the great ring, the
 * furnace of the rig and dust in the air. Two draw calls. Wherever it cannot run, the plain picture behind it stays.
 */
import { SOFTWARE } from '../../comms/bust/shelf';

const SCENE = `#version 300 es
precision highp float;
uniform sampler2D plate, far; uniform vec2 size, sway; uniform float time, push;
out vec4 color;
void main() {
  vec2 uv = gl_FragCoord.xy / size; float a = size.x / size.y, b = 16. / 9.;
  // Fills the window like background-size: cover, held a little lower than the middle, where the ground is.
  vec2 k = a > b ? vec2(1., b / a) : vec2(a / b, 1.); vec2 p = vec2(.5, .47) + (uv - vec2(.5, .47)) * k * .965;
  // Two looks into the map: whatever comes to lie here is as near as what is seen in the end.
  vec2 mid = vec2(.5, .5); float n = texture(far, p).r;
  for (int i = 0; i < 2; i++) n = texture(far, p - (sway + (p - mid) * push) * n).r;
  vec2 q = p - (sway + (p - mid) * push) * n; vec3 c = texture(plate, q).rgb;
  float shaft = exp(-pow((q.x - .5) * 26., 2.)) * smoothstep(.27, .4, q.y), breath = .5 + .3 * sin(time * .9) + .2 * sin(time * 2.3 + 1.);
  c += vec3(.35, .75, .85) * shaft * .16 * breath;
  vec2 orb = (q - vec2(.234, .69)) * vec2(b, 1.), fire = (q - vec2(.8, .575)) * vec2(b, 1.);
  c *= 1. + .22 * exp(-dot(orb, orb) * 14.) * sin(time * 1.3) * vec3(.4, 1., .95);
  c *= 1. + .26 * exp(-dot(fire, fire) * 20.) * (sin(time * 7.) * .3 + sin(time * 11.3 + 2.) * .2 + sin(time * 2.1) * .5) * vec3(1., .75, .4);
  color = vec4(c, 1.);
}`;
const FULL = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0, 1); }`;
/** A mote knows its place from its number alone. */
const MOTE = `#version 300 es
in float n; uniform vec2 size, sway; uniform float time; out float glow;
float h(float k) { return fract(sin(n * 12.9898 + k * 78.233) * 43758.5453); }
void main() {
  float near = h(1.), t = time * (.006 + .012 * h(2.)); vec2 p = fract(vec2(h(3.) + .02 * sin(time * .3 + n), h(4.) + t));
  gl_Position = vec4(p * 2. - 1. + sway * (1. + near * 3.) * 2., 0, 1);
  gl_PointSize = (1. + 3.2 * near * near) * size.y / 800.;
  glow = (.15 + .5 * near) * (.6 + .4 * sin(time * (1. + h(5.)) + n)) * smoothstep(0., .12, p.y) * smoothstep(1., .7, p.y);
}`;
const SPECK = `#version 300 es
precision mediump float; in float glow; out vec4 color;
void main() { vec2 q = gl_PointCoord - .5; color = vec4(vec3(.75, .9, .95) * glow * smoothstep(.5, .1, length(q)), 0.); }`;
const MOTES = 90;

const picture = (url: string): Promise<HTMLImageElement> => new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error('cover')); i.src = url; });

/** Starts it on that canvas; the answer ends it and gives the card everything back. Null where it cannot run. */
export async function openCover(canvas: HTMLCanvasElement, plate: string, far: string): Promise<(() => void) | null> {
  const [a, b] = await Promise.all([picture(plate), picture(far)]).catch(() => [null, null]);
  const gl = a && b ? canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, failIfMajorPerformanceCaveat: true }) : null;
  if (!gl || !a || !b) return null;
  // Some browsers offer a context although the processor has to draw it. It would take the whole machine for a picture that is there already.
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  if (info && SOFTWARE.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return null; }
  const program = (vs: string, fs: string): { use: WebGLProgram; at: (name: string) => WebGLUniformLocation | null } => {
    const p = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, vs === FULL ? 'p' : 'n');
    gl.linkProgram(p);
    return { use: p, at: (name) => gl.getUniformLocation(p, name) };
  };
  const scene = program(FULL, SCENE), dust = program(MOTE, SPECK), shapes = [new Float32Array([-1, -1, 3, -1, -1, 3]), Float32Array.from({ length: MOTES }, (_, i) => i + 1)].map((data) => { const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return buffer; });
  if (!gl.getProgramParameter(scene.use, gl.LINK_STATUS) || !gl.getProgramParameter(dust.use, gl.LINK_STATUS)) return null;
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  [a, b].forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  });
  gl.useProgram(scene.use); gl.uniform1i(scene.at('plate'), 0); gl.uniform1i(scene.at('far'), 1);
  gl.enableVertexAttribArray(0); gl.blendFunc(gl.ONE, gl.ONE);
  const at = { size: scene.at('size'), sway: scene.at('sway'), time: scene.at('time'), push: scene.at('push') }, mote = { size: dust.at('size'), sway: dust.at('sway'), time: dust.at('time') };
  const goal = [0, 0], sway = [0, 0], born = performance.now();
  let raf = 0, last = born;
  const point = (e: PointerEvent): void => { goal[0] = (e.clientX / innerWidth) * 2 - 1; goal[1] = 1 - (e.clientY / innerHeight) * 2; };
  const draw = (now: number): void => {
    raf = requestAnimationFrame(draw);
    const ratio = Math.min(1.5, devicePixelRatio), w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio), t = (now - born) / 1000, k = 1 - Math.exp(-Math.min(0.1, (now - last) / 1000) * 2.5);
    last = now;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    // Without a pointer the view still wanders a little.
    sway[0] += (goal[0] * 0.012 + 0.004 * Math.sin(t * 0.21) - sway[0]) * k; sway[1] += (goal[1] * 0.008 + 0.003 * Math.sin(t * 0.17 + 1) - sway[1]) * k;
    gl.viewport(0, 0, w, h);
    gl.useProgram(scene.use); gl.uniform2f(at.size, w, h); gl.uniform2f(at.sway, sway[0], sway[1]); gl.uniform1f(at.time, t); gl.uniform1f(at.push, 0.05 * (1 - Math.exp(-t / 14)));
    gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, shapes[0]); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(dust.use); gl.uniform2f(mote.size, w, h); gl.uniform2f(mote.sway, sway[0], sway[1]); gl.uniform1f(mote.time, t);
    gl.enable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, shapes[1]); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.POINTS, 0, MOTES);
  };
  window.addEventListener('pointermove', point);
  draw(born);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', point); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
}
