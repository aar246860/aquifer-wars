import { FRAGMENT } from '../../../comms/bust/shaders';

/** The matter of the busts, and hot metal, on somebody who stands in the beam of a projector: below `cutY` the figure dissolves into light. */
export const HERO = FRAGMENT
  .replace('void main() {', /* glsl */ `uniform float cutY, reach; uniform vec3 beam;
void main() {
  float low = (vPos.y - cutY) / reach, torn = texture(grain, vec2(atan(vRest.z, vRest.x) * .6, vRest.y * .09 - time * .05)).a + .22 * step(.5, fract(vPos.y * .55 - time * .5));
  if (low < torn * 1.15) discard;`)
  // Kind 15 is hot metal: from a dull red to nearly white, as hot as the figure says.
  .replace('vec3 f0 = mix(', 'if (k == 15) { float q = more * (.82 + .3 * wide.a); emit = (vec3(1.5, .10, .012) * smoothstep(.0, .5, q) + vec3(1.1, .62, .10) * smoothstep(.35, .95, q) * 1.6 + vec3(.5, .5, .42) * smoothstep(.8, 1.1, q)) * glow * (.9 + .1 * sin(time * 2.3 + vRest.x)); base *= .12; rough = .5; }\n  vec3 f0 = mix(')
  .replace('o = vec4(c + emit, 1.);', /* glsl */ `float seam = smoothstep(.22, 0., low - torn * 1.15) * (1. - smoothstep(1., 1.5, low));
  c += beam * (seam * 1.6 + (.05 + .32 * sat(-n.y + .25)) * exp(-max(vPos.y - cutY, 0.) * .085) * (.4 + .6 * ao));
  o = vec4(c + emit, 1.);`);

/**
 * The hall and the floor. Everything is worked out from where a ray of the camera meets the floor: rings of light under
 * everybody, a lamp from above on whoever is chosen, a wall far behind. `front` 1 draws what stands before the figures instead.
 */
export const HALL = /* glsl */ `
in vec2 at; out vec4 o;
uniform mat4 unproject; uniform vec3 eye, spot[4], tint[4]; uniform float level[4], time, front, fade;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
float line(float d, float w) { float e = fwidth(d) * .8 + 1e-4; return smoothstep(w + e, w - e, abs(d)); }
void main() {
  vec4 far = unproject * vec4(at * 2. - 1., 1., 1.); vec3 d = normalize(far.xyz / far.w - eye), c = vec3(0);
  float t = -eye.y / min(d.y, -1e-4); vec3 p = eye + d * t; bool floor_ = d.y < -.002 && p.z > -150.;
  if (front < .5) {
    // The wall: frames of steel that catch a little of the light.
    float w = (-150. - eye.z) / d.z; vec2 q = (eye + d * w).xy;
    float frame = max(line(abs(fract(q.x / 58.) - .5) - .44, .012), line(fract(q.y / 46.) - .5, .012)), rib = smoothstep(.35, .5, abs(fract(q.x / 7.25) - .5));
    c = vec3(.0045, .0058, .0068) * (1. + .7 * rib) * (.35 + .9 * exp(-pow((q.y - 34.) / 44., 2.))) + vec3(.012, .015, .017) * frame * exp(-pow((q.y - 40.) / 40., 2.));
    c *= .6 + .8 * vn(q * .06);
    if (floor_) {
      vec2 g = p.xz; float seam = max(line(fract(g.x / 29.) - .5, .006), line(fract(g.y / 29.) - .5, .006)), dirt = vn(g * .12) * .6 + vn(g * .7) * .4;
      c = vec3(.0062, .0072, .008) * (.4 + dirt) * (1. - .6 * seam) * exp(-max(-p.z - 40., 0.) * .012);
    }
  }
  for (int i = 0; i < 4; i++) {
    vec2 g = p.xz - spot[i].xz; float r = length(g), a = atan(g.y, g.x), L = level[i], near = step(0., g.y);
    vec3 k = tint[i];
    if (floor_ && front < .5) {
      float puls = .85 + .15 * sin(time * 1.7 + float(i) * 2.1);
      // Three rings: a broad one that burns, a graduated one that turns, a broken one that turns the other way.
      float broad = exp(-pow((r - 25.) / 1.15, 2.)) * (.65 + .35 * vn(vec2(a * 9. + time * .8, r * .4))) + .32 * exp(-abs(r - 25.) * .3);
      float ticks = line(r - 20.4, .8) * step(.62, fract(a * 11.459 + time * .22)) + line(r - 18.2, .12);
      float arcs = line(r - 29.2, .3) * step(.34, fract(a * .955 - time * .06)) * (.4 + .6 * L);
      float disc = smoothstep(25., 0., r) * .10 + .5 * exp(-r * r / 260.) * .3;
      c += k * (broad * 1.35 + ticks * .55 + arcs * .7 + disc) * puls * (.17 + .83 * L) * fade;
      c += k * .055 * exp(-max(r - 25., 0.) * .055) * (.1 + L) * fade;
    }
    // Light that stands in the air over the ring: how long the ray runs through a cone that opens downwards, or through the beam that opens upwards.
    float b = dot(spot[i].xz - eye.xz, d.xz) / dot(d.xz, d.xz); vec3 m = eye + d * b; float off = length(m.xz - spot[i].xz);
    if (front < .5) { float R = 15. + max(112. - m.y, 0.) * .19; c += mix(k, vec3(.75, .8, .85), .55) * .05 * L * smoothstep(R, R * .35, off) * smoothstep(-8., 26., m.y) * (.62 + .5 * vn(vec2(off * .05 + float(i), m.y * .035 - time * .05))) * fade; }
    else {
      // The beam: a curtain that stands on the ring; only its near side is drawn here.
      float R = 25. - max(m.y, 0.) * .16, sheet = sqrt(max(R * R - off * off, 0.)), y = m.y - d.y / length(d.xz) * sheet;
      c += k * (.02 + .045 * smoothstep(16., 2., sheet)) * smoothstep(0., 7., sheet) * smoothstep(-.4, 1.6, y) * exp(-max(y, 0.) * .11) * (.2 + .8 * L) * (.7 + .5 * vn(vec2(m.x * .4, y * .3 - time * 2.))) * fade;
    }
  }
  // Dust in the lamps.
  if (front > .5) for (int i = 0; i < 14; i++) { float f = float(i); vec2 q = vec2(fract(h1(vec2(f, 1.)) + time * (.003 + .004 * h1(vec2(f, 2.)))), fract(h1(vec2(f, 3.)) + time * .006 * (h1(vec2(f, 4.)) + .3))), e = (at - q) * vec2(2.3, 1.); c += vec3(.32, .3, .27) * .16 * exp(-dot(e, e) * 90000. * (.3 + h1(vec2(f, 5.)))) * (.3 + .7 * sin(time * .7 + f)); }
  o = vec4(max(c, 0.), 1.);
}`;

export const COMPOSE = /* glsl */ `
in vec2 at; out vec4 o; uniform sampler2D src, bloom; uniform float time, cut;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec4 s = texture(src, at); vec3 c = s.rgb + texture(bloom, at).rgb * .42; c *= .66;
  c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);
  c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .25);
  c += (h(gl_FragCoord.xy + fract(time) * 917.) - .5) * .022;
  o = vec4(c, cut > .5 ? s.a : 1.); if (cut > .5) o.rgb *= s.a;
}`;
