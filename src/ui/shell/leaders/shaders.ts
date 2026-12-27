/** One leader in one panel: a painted plate that has depth, so that head, hands and what is behind them shift against each other. */
export const VERTEX = `#version 300 es
uniform vec4 box; uniform vec2 view; uniform float slant; out vec2 at;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  // The panel leans: its upper edge lies further to the right than its lower one.
  vec2 p = vec2(box.x + q.x * box.z + (.5 - q.y) * slant, box.y + q.y * box.w);
  at = vec2(q.x * box.z + (.5 - q.y) * slant, q.y * box.w);
  gl_Position = vec4(p.x / view.x * 2. - 1., 1. - p.y / view.y * 2., 0., 1.);
}`;

export const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D plate, back, maps; uniform vec4 fit, own, box; uniform vec2 gaze; uniform vec3 tone;
uniform float time, on, hover, flash, seed, shown, drift; uniform vec2 rise;
in vec2 at; out vec4 colour;
float map(vec2 uv, float row) { return texture(maps, vec2(uv.x, (clamp(uv.y, .002, .998) + row) / 3.)).r; }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  // The ground fills the panel; the figure may stand smaller before it.
  vec2 uv = (at - fit.xy) / fit.zw, fv = (at - own.xy) / own.zw;
  // Breath: what is near comes and goes a little; the head follows the pointer.
  vec2 way = (gaze * vec2(.017, .010) + drift * vec2(.0045 * sin(time * .43 + seed), .0030 * sin(time * .9 + seed * 2.))) * (.35 + .65 * on);
  float near = map(fv, 0.); vec2 q = fv; for (int i = 0; i < 3; i++) { q = fv - way * (near - .42); near = mix(near, map(q, 0.), .6); }
  vec3 behind = texture(back, uv + way * .75).rgb, front = texture(plate, q).rgb; float edge = own.z < fit.z ? smoothstep(0., .05, q.x) * smoothstep(1., .95, q.x) : 1., inside = map(q, 1.) * edge, shine = map(q, 2.) * edge;
  vec3 c = mix(behind, front, inside);
  float pulse = .5 + .5 * sin(time * 1.7 + seed * 3.) * drift + .22 * sin(time * 5.3 + uv.y * 9. + seed) * drift;
  c += front * shine * (.10 + .30 * pulse) * (.3 + .7 * on);
  // Who has just been chosen is swept once by a narrow light.
  float line = uv.x * .8 + uv.y * .45, sweep = exp(-pow((line - mix(-.3, 1.5, flash)) / .07, 2.)) * step(.001, flash) * step(flash, .999);
  c += (c * 1.6 + .02) * sweep * inside * mix(vec3(1.), tone, .4);
  // What hangs in the air: embers, dust, splinters.
  for (int k = 0; k < 3; k++) {
    float f = float(k), size = 46. + 38. * f; vec2 g = (at - fit.xy) * (420. / fit.z) + vec2(f * 31., 0.) - rise * time * drift * (9. + 7. * f); vec2 cell = floor(g / size), r = fract(g / size) - .5;
    float h = hash(cell + seed * 7. + f * 13.); vec2 o = (vec2(hash(cell + 3.1), hash(cell + 9.7)) - .5) * .7; float d = length((r - o) * size), twinkle = .5 + .5 * sin(time * (1. + 2. * h) + h * 40.);
    c += tone * step(.72, h) * smoothstep(1.7 + f * .5, .2, d) * (.25 + .75 * twinkle) * (.16 + .84 * on) * .8;
  }
  float grey = dot(c, vec3(.3, .55, .15)), light = mix(mix(.84, 1., hover), 1., on);
  c = mix(vec3(grey) * mix(vec3(1.), tone, .25), c, mix(mix(.78, 1., hover), 1., on)) * light + front * shine * .35 * (1. - on);
  // Ground for the lettering.
  float y = at.y / box.w; c *= 1. - .82 * smoothstep(.70, .96, y) * (1. - on);
  colour = vec4(c * shown, 1.);
}`;
