/** GLSL of the busts. Kinds of matter as in KIND of scripts/busts/bake.mjs. */

export const SCREEN = /* glsl */ `
out vec2 at;
void main() { at = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0); }`;

/** Four heights that repeat, made once on the card: pores, scratches, ridges of shell, dirt. */
export const GRAIN = /* glsl */ `
in vec2 at; out vec4 o;
vec2 h2(vec2 p, float n) { p = mod(p, n); vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + n * .017); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p, float n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i, n).x, h2(i + vec2(1, 0), n).x, f.x), mix(h2(i + vec2(0, 1), n).x, h2(i + 1., n).x, f.x), f.y); }
float fbm(vec2 p, float n) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(p * n, n); a *= .5; n *= 2.; } return s; }
vec2 cells(vec2 p, float n) { p *= n; vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), d = g + h2(i + g, n) - f; float l = dot(d, d); if (l < a) { b = a; a = l; } else b = min(b, l); } return sqrt(vec2(a, b)); }
float scratch(vec2 p, float n, float s) { p *= n; vec2 i = floor(p); float m = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), r = h2(i + g + s, n); float a = (r.x - .5) * 2.4 + .6; vec2 d = p - i - g - r, e = vec2(cos(a), sin(a)); float l = clamp(dot(d, e), -.7, .7); m = max(m, smoothstep(.045, .0, length(d - e * l)) * (.3 + .7 * r.y) * smoothstep(.75, .2, abs(l))); } return m; }
void main() {
  vec2 c = cells(at, 46.), e = cells(at + .37, 19.);
  float pores = smoothstep(.0, .55, c.x) * .55 + smoothstep(.0, .3, c.y - c.x) * .25 + vn(at * 90., 90.) * .2;
  float marks = .62 - .5 * max(scratch(at, 9., 1.), scratch(at.yx, 17., 5.) * .7) - .34 * smoothstep(.2, .04, e.x) * step(.55, h2(floor(at * 19.), 19.).y) + .24 * (fbm(at, 12.) - .5);
  float r = 1. - abs(fbm(at * vec2(1, 1), 6.) * 2. - 1.), ridges = r * r * .6 + (1. - abs(fbm(at + .5, 14.) * 2. - 1.)) * .4;
  o = vec4(pores, marks, ridges, fbm(at + .21, 7.));
}`;

export const VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
in vec4 tint, stuff, matter;
uniform mat4 lampMatrix;
out vec3 vPos, vN, vRest, vRestN, vTint, vStuff; out vec4 vLamp; out vec3 vMore; flat out int vKind;
void main() {
  vec3 objectNormal = normal, transformed = position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vPos = w.xyz; vN = mat3(modelMatrix) * objectNormal; vRest = position; vRestN = normal;
  vTint = pow(tint.rgb, vec3(2.2)); vStuff = stuff.xyz; vMore = vec3(tint.a, stuff.w, matter.y); vKind = int(matter.x * 255.0 + 0.5);
  vLamp = lampMatrix * w;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const DEPTH = /* glsl */ `out vec4 o; void main() { o = vec4(0); }`;

export const FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vPos, vN, vRest, vRestN, vTint, vStuff; in vec4 vLamp; in vec3 vMore; flat in int vKind;
out vec4 o;
uniform sampler2D grain, lampDepth;
uniform vec3 eye, keyDir, keyColor, rimDirA, rimColorA, rimDirB, rimColorB, fillDir, fillColor, sky, ground, glowColor, iris, hairColor, alarm;
uniform float time, glow, flash, wound, gemHue, bars[16];
uniform int pattern;
const float PI = 3.14159265;
float sat(float x) { return clamp(x, 0., 1.); }

vec3 blendK, tanA, tanB; float foot;
vec4 three(float k) {
  vec3 b = blendK, p = vRest * k;
  return texture(grain, p.zy) * b.x + texture(grain, p.xz + .37) * b.y + texture(grain, p.xy + .71) * b.z;
}
float height(vec3 p, vec4 which) { return dot(texture(grain, p.zy) * blendK.x + texture(grain, p.xz + .37) * blendK.y + texture(grain, p.xy + .71) * blendK.z, which); }
/** Tilts the normal as if the surface had this height, in cm: "which" picks the channels, k is the size of the pattern. */
vec3 tilt(vec3 n, float k, vec4 which, float h) {
  vec3 p = vRest * k; float e = max(foot, .045), a = height(p, which), da = height(p + tanA * e * k, which) - a, db = height(p + tanB * e * k, which) - a;
  // The pattern lies on the figure at rest; its slopes are carried over to the figure as it stands.
  vec3 u = normalize(cross(abs(n.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0), n)), w = cross(n, u);
  return normalize(n - (u * da + w * db) * h / e);
}
/** Streaks of hair, stretched along the strands. */
float strand(vec3 p) { return texture(grain, p.zy).b * blendK.x + texture(grain, p.xz + .37).b * blendK.y + texture(grain, p.xy + .71).b * blendK.z; }
float shade(vec3 n) {
  vec3 p = vLamp.xyz / vLamp.w * .5 + .5;
  if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) return 1.;
  float a = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) * 6.283, s = 0., bias = .0022 + .004 * (1. - sat(dot(n, keyDir)));
  mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
  for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + .5) / 12.), w = float(i) * 2.4; s += step(p.z - bias, textureLod(lampDepth, p.xy + m * vec2(cos(w), sin(w)) * r * .0085, 0.).r); }
  return s / 12.;
}
/** What a mirror would see: a dark hall with a large lamp, two strips behind and a little light from above. */
vec3 room(vec3 d, float r) {
  vec3 c = mix(ground, sky, smoothstep(-.7 - r * .4, .8 + r * .4, d.y));
  float w = mix(.035, .5, r), e = 1. / (1. + r * 5.);
  c += keyColor * .75 * e * smoothstep(.93 - w, .93 + w * .55, dot(d, keyDir));
  c += rimColorA * .7 * e * smoothstep(.9 - w, .9 + w * .6, dot(d, normalize(rimDirA * vec3(1, .35, 1))));
  c += rimColorB * .7 * e * smoothstep(.9 - w, .9 + w * .6, dot(d, normalize(rimDirB * vec3(1, .35, 1))));
  c += sky * 3.2 * e * smoothstep(w, 0., abs(d.x + .28)) * smoothstep(-.2 - w, .35 + w, d.y);
  return c;
}
struct Skin { vec3 base, f0; float rough, soft, ao; };
vec3 lamp(Skin s, vec3 n, vec3 v, vec3 l, vec3 c, float sh) {
  float nl = dot(n, l), nv = max(dot(n, v), .03);
  // Light creeps around flesh, red the farthest.
  vec3 w = vec3(.32, .17, .12) * s.soft, dif = clamp((nl + w) / (1. + w), 0., 1.), shadow = mix(vec3(sh), pow(vec3(sh), vec3(.78, 1., 1.08)), s.soft);
  vec3 h = normalize(l + v); float nh = sat(dot(n, h)), lh = sat(dot(l, h)), a = s.rough * s.rough, a2 = a * a, q = nh * nh * (a2 - 1.) + 1.;
  float k = (s.rough + 1.) * (s.rough + 1.) / 8., g = 1. / ((nv * (1. - k) + k) * (max(nl, 0.) * (1. - k) + k) * 4.);
  vec3 f = s.f0 + (1. - s.f0) * pow(1. - lh, 5.);
  return c * shadow * (s.base * dif + f * min(a2 / (PI * q * q), 60.) * g * max(nl, 0.) * PI * .5);
}
vec3 spectrum(float a) { a = min(a, 1.); return a < .5 ? mix(vec3(.02, .08, 1.), vec3(.25, .4, 1.), a * 2.) : mix(vec3(.25, .4, 1.), vec3(.6, .12, 1.), a * 2. - 1.); }

/** Dots on a dark visor, 11 by 13. Returns how bright this one is. */
float leds(vec2 p) {
  vec2 g = p / vec2(.66, .74), c = floor(g), f = fract(g) - .5;
  float x = c.x, y = c.y, l;
  int b = clamp(int(abs(x) * 1.6), 0, 15);
  if (pattern == 1) l = step(abs(y + 5.), bars[b] * 7.5 + .3) * (.75 + .5 * bars[b]);                                // speaks: a wave about the middle
  else if (pattern == 2) l = step(abs(mod(y + abs(x) - time * 16., 6.) - 3.), 1.1);                                   // attack: chevrons
  else if (pattern == 3) l = step(.5, fract(time * 2.6)) * max(step(abs(x), .5) * step(-6., y), step(abs(x), .5) * step(abs(y + 9.), .6)) + .12; // warning: !
  else if (pattern == 4) l = 1.5 * step(abs(abs(x) - 3.), 1.4) * step(abs(y + 3.5), .6) + .05;                                // annoyed: two flat lines
  else if (pattern == 5) l = .55 + .45 * sin(length(vec2(x, y + 5.)) * 1.4 - time * 14.);                             // launch: rings
  else if (pattern == 6) l = step(abs(mod(x - time * 12., 9.) - 4.), 1.);                                             // moves: a bar runs along
  else l = .30 + .5 * smoothstep(.2, .9, sin(x * .55 + time * 1.1) * sin(y * .5 - time * .8) * .5 + .5);
  return l * smoothstep(.3, .16, length(f));
}

void main() {
  vec3 n = normalize(vN), v = normalize(eye - vPos), base = vTint, emit = vec3(0);
  // The inside of a shell, as in an open mouth: dark, and nothing of what lies behind the figure.
  if (!gl_FrontFacing) { o = vec4(.006, .003, .003, 1); return; }
  float rough = vStuff.x, metal = sat(vStuff.y), wear = sat(vStuff.z), ao = sat(vMore.x), more = sat(vMore.y), mask = sat(vMore.z), soft = 0., coatK = 0.;
  vec3 rn = normalize(vRestN), bw = abs(rn); bw *= bw * bw; blendK = bw / (bw.x + bw.y + bw.z);
  tanA = normalize(cross(abs(rn.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0), rn)); tanB = cross(rn, tanA); foot = length(fwidth(vRest)) * .7;
  vec4 fine = three(.115), wide = three(.034);
  int k = vKind;
  if (k == 0) {
    float hair = three(.26).z, stub = three(.5).r, thick = mask > .62 ? sat(mask * 1.35 - .5 * hair) : mask * (.45 + .9 * smoothstep(.62, .3, stub));
    base *= .86 + .28 * wide.a; base = mix(base, base * vec3(1., .84, .78), sat(fine.a - .42) * 1.1); base *= .82 + .3 * smoothstep(.2, .7, fine.r);
    base = mix(base, hairColor * (.55 + .8 * hair), thick * .9);
    n = tilt(n, .16, vec4(1, 0, .5 * mask, 0), .055); n = tilt(n, .06, vec4(.3, 0, .8, .3), .11);
    rough = clamp(rough + (.5 - fine.r) * .3 + thick * .2, .28, .9); soft = 1. - thick * .7;
  } else if (k == 1) {
    // Paint chips where the edge is worn, and the steel under it shines; stripes are cut sharp by the mask.
    if (mask > .01) base = mix(base, vec3(.012, .012, .014), smoothstep(-.03, .03, abs(fract(mask * 7.) - .5) - .24 + (fine.a - .5) * .06));
    float bite = wear * 1.15 + (1. - fine.g) * .7 + (wide.a - .5) * 1.1 + (fine.a - .5) * .5, chip = smoothstep(.72, .77, bite), halo = smoothstep(.58, .72, bite) - chip;
    base = mix(base, base * .45, halo * .7); base = mix(base, vec3(.30, .285, .27) * (.6 + .6 * fine.g), chip);
    base *= (.6 + .75 * wide.a) * (1. - .6 * smoothstep(.5, .75, wide.a * .5 + fine.a * .4 + (1. - ao) * .4));
    metal = mix(metal, 1., chip); rough = clamp(rough + (.55 - fine.g) * .5 + (wide.a - .5) * .3 - chip * .12, .16, .95);
    n = tilt(n, .115, vec4(0, 1, 0, 0), .035 + .05 * chip); n = tilt(n, .034, vec4(0, .3, 0, .7), .12);
  } else if (k == 2) {
    float dirt = smoothstep(.35, .75, wide.a * .7 + (1. - ao) * .75);
    base = mix(base * (.75 + .5 * fine.g), base * vec3(.3, .25, .21), dirt * .8); base = mix(base, base * 1.5 + .1, sat(wear * 1.3 - .25) * (1. - dirt * .5));
    metal *= 1. - dirt * .75; rough = clamp(rough + dirt * .35 + (.6 - fine.g) * .55 - wear * .12, .14, .95);
    n = tilt(n, .115, vec4(0, 1, 0, 0), .04);
  } else if (k == 3 || k == 7) {
    base *= .7 + .6 * wide.a; base = mix(base, base * 2.1 + .015, sat(wear * .9 - .25 + (fine.a - .5) * .6));
    n = k == 7 ? tilt(n, .4, vec4(1, 0, 0, 0), .03) : tilt(n, .115, vec4(0, 0, 1, 0), .06); rough = clamp(rough + (fine.b - .5) * .35, .25, 1.);
  } else if (k == 4) {
    base *= .5 + .95 * fine.b; base = mix(base, base * 1.9 + vec3(.03, .015, .02), sat(wear * .85 - .12)); base *= mix(.55, 1.1, wide.a);
    n = tilt(n, .115, vec4(0, 0, 1, 0), .16); n = tilt(n, .034, vec4(0, 0, 1, 0), .4); rough = clamp(rough + (.55 - fine.b) * .4, .16, .9); soft = .22;
  } else if (k == 5) {
    base *= .6 + .8 * fine.b; n = tilt(n, .115, vec4(0, 0, 1, 0), .1); n = tilt(n, .034, vec4(0, 0, 1, 0), .2); rough = clamp(rough + (fine.a - .5) * .4, .1, .8); soft = .9;
  } else if (k == 6) {
    // A lens: rings of glass over a lamp.
    float r = mask * 1.05, a = smoothstep(.0, 1., 1. - r);
    emit = glowColor * glow * (1.9 * exp(-r * r * 7.) + .5 * a + .55 * smoothstep(.05, 0., abs(r - .58)) + .4 * smoothstep(.04, 0., abs(r - .82)) + .16 * step(.9, more) * step(.93, fract(atan(vRest.y - .3, vRest.x + 3.3) * 3.82)) * step(.62, r)) + vec3(.8, .95, 1.) * glow * exp(-r * r * 40.);
    emit *= .85 + .15 * sin(time * 3. + r * 9.);
  } else if (k == 8 || k == 12) {
    rough = clamp(rough + (.6 - fine.g) * .34 * step(.45, wide.a) + (wide.a - .5) * .1, .06, .7); base *= .7 + .6 * wide.a;
    if (k == 8) {
      float lit = mask * leds(vRest.xy);
      vec2 g = fract(vRest.xy / vec2(.66, .74)) - .5; float hole = smoothstep(.36, .3, length(g)) * mask;
      base = mix(base, vec3(.0), hole * .7); emit = glowColor * lit * glow * 3.4 + vec3(1.) * lit * lit * glow * .55 + glowColor * mask * glow * .035;
    } else { base = mix(base, vec3(.16), smoothstep(.62, .8, wear * .9 + (1. - fine.g) * .5)); n = tilt(n, .115, vec4(0, 1, 0, 0), .018); }
  } else if (k == 9) {
    float a = mask * 1.6, fibre = .75 + .5 * fract(sin(floor(atan(vRest.y - .15, abs(vRest.x) - 3.2) * 24.)) * 437.5);
    vec3 ball = base * mix(vec3(1), vec3(.92, .62, .56), smoothstep(.55, 1.2, a) * (.5 + wide.a));
    base = mix(ball, iris * fibre * (.6 + .9 * smoothstep(.2, .42, a)), smoothstep(.47, .43, a)); base *= 1. - .75 * smoothstep(.05, .0, abs(a - .45)); base = mix(base, vec3(.003), smoothstep(.2, .17, a));
    rough = .1; soft = .35; emit = glowColor * more * glow * (1.6 * smoothstep(.5, .1, a) + .25 * smoothstep(.9, .4, a));
  } else if (k == 10) {
    // The eye of the swarm: deep blue at rest, violet when it strikes; the points of the filter turn it emerald.
    float r = mask, d = exp(-r * r * 6.);
    emit = mix(spectrum(gemHue + .3 * r + flash * .75), glowColor, sat(more * wound)) * glow * (.16 + 1.7 * d) + vec3(.7, .8, 1.) * glow * exp(-r * r * 30.) * 1.1; emit *= 1. - .85 * smoothstep(.75, 1., r); rough = .06; base = vec3(.01, .012, .04);
  } else if (k == 11) {
    base *= .55 + .7 * fine.b; base = mix(base, base * vec3(.5, .41, .37), sat(mask + (wide.a - .5) * .7)); n = tilt(n, .115, vec4(0, 0, 1, 0), .07); rough = clamp(rough + (fine.b - .5) * .3, .16, .8); soft = .4;
  } else if (k == 13) {
    // Hair: streaks that hang down (mask 0) or run to the back (mask 1), and a sheen that breaks on them.
    vec3 way = mask < .5 ? vec3(.36, .03, .36) : vec3(.36, .36, .03); float e = max(foot, .045), a = strand(vRest * way), da = strand((vRest + tanA * e) * way) - a, db = strand((vRest + tanB * e) * way) - a;
    vec3 u = normalize(cross(abs(n.y) < .9 ? vec3(0, 1, 0) : vec3(1, 0, 0), n)), w = cross(n, u); n = normalize(n - (u * da + w * db) * .2 / e);
    base *= (.3 + 1.35 * a) * (.75 + .5 * wide.a); rough = clamp(rough + (.5 - a) * .3, .3, .9); soft = .3;
  } else if (k == 14) {
    // A tube of glowing water: bright in its middle, with pulses that run along.
    float core = pow(sat(dot(n, v)), 1.6), run = smoothstep(.55, 1., sin(dot(vRest, vec3(.8, 1.0, .75)) * 1.1 - time * 3.4)), fizz = smoothstep(.62, .8, fine.a + .25 * fine.r);
    emit = glowColor * glow * (.22 + 1.15 * core + .8 * run * core) * (.75 + .5 * fizz) * (.4 + .6 * more) + vec3(.8, 1., .95) * glow * core * core * (.12 + .45 * run) * more; base *= .3; rough = .1;
  }
  vec3 f0 = mix(vec3(k == 0 ? .034 : .045), base, metal), dif = base * (1. - metal);
  Skin s = Skin(dif, f0, clamp(rough, .06, 1.), soft, ao);
  float sh = shade(n), nv = max(dot(n, v), .0), hollow = mix(1., ao, .55);
  vec3 c = lamp(s, n, v, keyDir, keyColor, sh * hollow);
  c += lamp(s, n, v, fillDir, fillColor, ao);
  c += lamp(s, n, v, rimDirA, rimColorA, smoothstep(.15, .7, ao)) + lamp(s, n, v, rimDirB, rimColorB, smoothstep(.15, .7, ao));
  c += lamp(s, n, v, normalize(vec3(-.35, .75, .5)), alarm, ao);
  vec3 amb = mix(ground, sky, n.y * .5 + .5); c += dif * amb * mix(vec3(ao), pow(vec3(ao), vec3(.75, 1., 1.1)), soft);
  vec4 r4 = s.rough * vec4(-1, -.0275, -.572, .022) + vec4(1, .0425, 1.04, -.04); float a4 = min(r4.x * r4.x, exp2(-9.28 * nv)) * r4.x + r4.y; vec2 ab = vec2(-1.04, 1.04) * a4 + r4.zw;
  vec3 refl = room(reflect(-v, n), s.rough); float open = sat(pow(nv + ao, exp2(-16. * s.rough - 1.)) - 1. + ao);
  c += refl * (f0 * ab.x + ab.y) * mix(open, ao, .5);
  if (k == 6 || k == 8 || k == 12 || k == 14) c += refl * (.04 + .6 * pow(1. - nv, 5.)) * ao;
  o = vec4(c + emit, 1.);
}`;

/** Takes what is brighter than white, for the glow around lamps. */
export const BRIGHT = /* glsl */ `
in vec2 at; out vec4 o; uniform sampler2D src;
void main() { vec3 c = vec3(0); vec2 p = 1. / vec2(textureSize(src, 0)); for (int y = -1; y < 2; y += 2) for (int x = -1; x < 2; x += 2) c += min(texture(src, at + vec2(x, y) * p).rgb, 12.); c *= .25; float m = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(.95, 1.9, m), 1.); }`;
export const BLUR = /* glsl */ `
in vec2 at; out vec4 o; uniform sampler2D src; uniform vec2 way;
void main() { vec3 c = texture(src, at).rgb * .1964; vec2 s = way / vec2(textureSize(src, 0)); c += (texture(src, at + s * 1.411).rgb + texture(src, at - s * 1.411).rgb) * .2969 + (texture(src, at + s * 3.294).rgb + texture(src, at - s * 3.294).rgb) * .0945 + (texture(src, at + s * 5.176).rgb + texture(src, at - s * 5.176).rgb) * .0104; o = vec4(c, 1.); }`;

/** The hall behind the figure, out of focus; drawn once for each faction. */
export const HALL = /* glsl */ `
in vec2 at; out vec4 o; uniform vec3 deep, haze, lightA, lightB; uniform float seed;
float h(float n) { return fract(sin(n * 91.7 + seed) * 4375.5); }
void main() {
  vec3 c = mix(deep, haze, smoothstep(.0, 1., at.y) * .55 + .25 * exp(-pow((at.x - .72) * 2.4, 2.)));
  for (int i = 0; i < 9; i++) { float f = float(i), x = h(f + 1.), w = .015 + .05 * h(f + 2.); c = mix(c, deep * (.3 + h(f + 3.)), .6 * smoothstep(w + .03, w - .01, abs(at.x - x)) * smoothstep(.15 + .5 * h(f + 4.), .35 + .5 * h(f + 4.), at.y + .3)); }
  for (int i = 0; i < 4; i++) { float f = float(i) + 20.; c = mix(c, deep * .5, .5 * smoothstep(.03, .01, abs(at.y - h(f) - .06 * at.x))); }
  for (int i = 0; i < 16; i++) { float f = float(i) + 40.; vec2 p = vec2(h(f), .12 + .8 * h(f + .5)), d = (at - p) * vec2(1. + 1.2 * h(f + .3), 1.); float r = .012 + .035 * h(f + .7); c += mix(lightA, lightB, step(.6, h(f + .9))) * (.18 + .75 * h(f + .2)) * (smoothstep(r, r * .55, length(d)) + .35 * exp(-dot(d, d) / (r * r * 5.))); }
  o = vec4(c, 1.);
}`;

/** Puts it together and sends it through the channel. */
export const COMPOSE = /* glsl */ `
in vec2 at; out vec4 o;
uniform sampler2D src, bloom, hall; uniform vec2 size, sway; uniform vec3 tone, ink; uniform float time, tear, fringe, snow, red, vignette, contrast, heat, crack, ring, weak, bars[16], voice, launch, seed, lines, zoomed; uniform int faction, focus;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 film(vec3 x) { x *= .62; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 shot(vec2 p) {
  vec4 f = texture(src, p);
  vec3 b = texture(hall, (p - .5) * .86 + .5 + sway).rgb;
  if (launch > 0.) {
    vec2 q = p - vec2(.5, .56); float r = length(q * vec2(size.x / size.y, 1.)), a = atan(q.y, q.x);
    float w = faction == 0 ? .5 + .5 * sin(r * 46. - time * 13.) : faction == 1 ? step(.5, fract(p.x * 9.)) * step(.5, fract(p.y * 9. - time * 2.)) : faction == 2 ? smoothstep(.75, 1., sin(a * 12. + time * 3.)) + smoothstep(.02, 0., abs(fract(r * 5. - time * 1.2) - .5)) : smoothstep(.6, 1., sin(a * 9. + r * 24. - time * 9.));
    b += tone * launch * (.55 * w + .7 * exp(-r * r * 9.));
  }
  return b * (1. - f.a) + f.rgb + texture(bloom, p).rgb * .4;
}
void main() {
  vec2 p = at; float row = floor(at.y * size.y / 6.), t = floor(time * 18.);
  // The picture slips sideways in bands when the signal tears.
  if (tear > 0.) { float g = h(vec2(row * .37, t + seed)), b = h(vec2(floor(at.y * 7.), t)); p.x += tear * ((g > .72 ? (g - .86) * .5 : 0.) + (b > .8 ? (b - .9) * 1.1 : 0.)); p.y += tear * (h(vec2(t, 3.)) > .85 ? .05 : 0.); }
  if (heat > 0.) p.x += heat * .006 * sin(at.y * 40. + time * 9.);
  float e = fringe * (.004 + .01 * abs(at.x - .5));
  vec3 c = e > 0. ? vec3(shot(p + vec2(e, 0)).r, shot(p).g, shot(p - vec2(e, 0)).b) : shot(p);
  c = film(c);
  c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), contrast);
  float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, .86);
  c = mix(c, vec3(l) * vec3(1.25, .3, .22), red * .5) + vec3(.16, .0, .0) * red * (1. - l);
  if (heat > 0.) c += heat * vec3(.34, .14, .03) * smoothstep(.45, .9, h(floor(vec2(at.x * 18., at.y * 14. - time * 9.)) * .7) * smoothstep(.0, .8, at.y + .2)) * .45;
  if (crack > 0.) { float a = 1.; for (int i = 0; i < 5; i++) { float f = float(i), x = .5 + (h(vec2(f, 2.)) - .5) * 1.3 + (at.y - .5) * (h(vec2(f, 5.)) - .5) * 1.8 + .05 * abs(fract(at.y * 5. + f * .3) - .5); a = min(a, abs(at.x - x)); } c += ink * crack * smoothstep(.007, .001, a) * .8; }
  if (ring > 0.) { float r = length((at - .5) * vec2(1., size.y / size.x)); c += vec3(1., .68, .2) * ring * smoothstep(.012, .0, abs(r - fract(time * .8) * .75)) * .7; }
  if (focus == 1) { vec2 q = abs(at - vec2(.5, .62)); float line = smoothstep(.006, .001, min(q.x, q.y)) * smoothstep(.42, .02, max(q.x, q.y)); c = mix(c, vec3(.2, .95, .65), line * .75); }
  if (weak > 0.) c = mix(c, vec3(l) * vec3(1., .8, .75), .55 * weak);
  // Bars of the voice, along the lower edge.
  if (voice > 0. && at.y < .12) { float x = at.x * 32.; int i = int(abs(x - 16.)); float top = .012 + .085 * bars[clamp(i, 0, 15)]; if (at.y < top && at.y > .008 && fract(x) > .28) c = mix(c, ink, .85 * voice); }
  float v = length((at - .5) * vec2(1.05, 1.)); c *= 1. - vignette * smoothstep(.36, .85, v);
  c += (h(gl_FragCoord.xy + fract(time) * 917.) - .5) * (.045 + .9 * snow);
  // The tube: one line in two at the size it has in the frame.
  c *= 1. - lines * (.5 + .5 * cos(at.y * 779.)); c += .02 * smoothstep(.07, 0., abs(fract(at.y + time * .23) - .5));
  o = vec4(clamp(c, 0., 1.), 1.);
}`;
