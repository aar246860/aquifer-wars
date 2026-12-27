import { FLOOD } from '../../data';
import { MAP_H, MAP_W, TILE } from '../../engine/constants';
import { BENDS, HALF_WIDTH } from '../../map/layouts/river';

/** Everything that runs on the graphics card. Lengths are px of the world, colours are linear light. */
const HEAD = `#version 300 es
precision highp float;
`;
const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
`;
/** Towards the sun: upper left, as in the drawn sprites and in the bake. */
export const SUN = [-0.477, -0.477, 0.738] as const;
export const MAX_LIGHTS = 40;
/** Steps at the lower end of the height in the map of the ground that tell water (0) from land. */
export const SHORE = 16;

export const FULL_VS = `${HEAD}layout(location=0) in vec2 q; out vec2 t; void main() { t = q; gl_Position = vec4(q * 2. - 1., 0., 1.); }`;

/** Ways to draw a sprite. A hologram has the colour `amount` of HOLO, a rising one is cut off above `amount` px of the world, a torn one is broken by `amount`, 0-1. */
export const STYLE = { solid: 0, hologram: 1, rising: 2, torn: 3, sunk: 4 } as const;
/** Colours of holograms: the four factions, then a place that will not do. */
const HOLO = 'vec3[5](vec3(.1,1.,.88), vec3(1.,.5,.12), vec3(.5,1.,.08), vec3(.62,.34,1.), vec3(1.,.16,.1))';
export const SPRITE_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; layout(location=2) in vec4 uv; layout(location=3) in vec4 fx; layout(location=4) in vec4 how;
uniform vec4 view; uniform float lift, onGround; out vec3 t; out vec2 w; flat out vec4 f, k, r; flat out float up;
void main() {
  // A torn sprite needs room beside it.
  vec2 e = how.z > 2.5 && how.z < 3.5 ? 9. / at.zw : vec2(0.), c = mix(-e, 1. + e, q); t = vec3(mix(uv.xy, uv.zw, c), how.x); f = fx; k = how; r = uv; vec2 p = at.xy + c * at.zw; w = p; up = clamp((at.y + at.w - how.w) / at.w, 0., 1.);
  p.y -= fx.z * lift * (1. - onGround); p = (p - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.); }`;
export const SHADOW_FS = `${HEAD}precision highp sampler2DArray; in vec3 t; in vec2 w; flat in vec4 f, k, r; flat in float up; uniform sampler2DArray S; out vec4 o; void main() { bool out_ = any(lessThan(t.xy, r.xy)) || any(greaterThan(t.xy, r.zw)); o = vec4(out_ ? 0. : texture(S, t).r * f.w * (k.z > .5 && k.z < 1.5 ? 0. : k.z > 1.5 && k.z < 2.5 ? up : k.z > 3.5 ? 0. : 1.)); }`;

/** Marks that stay in the ground: red is soot, green the depth of the hole, blue the earth thrown up around it. */
export const DECAL_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; uniform vec2 world; out vec2 t; flat out vec4 f; void main() { t = q * 2. - 1.; f = at; vec2 p = (at.xy + t * at.z * 1.9) / world * 2. - 1.; gl_Position = vec4(p, 0., 1.); }`;
export const DECAL_FS = `${HEAD}in vec2 t; flat in vec4 f; out vec4 o; ${NOISE}
void main() { float seed = fract(f.w) * 91., deep = floor(f.w) / 100.; vec2 p = t * 1.9; float a = atan(p.y, p.x), r = length(p) * (1. + (noise(vec2(cos(a), sin(a)) * 2.6 + seed) - .5) * .55);
  float rays = noise(vec2(cos(a), sin(a)) * 7. + seed * 3.), soot = smoothstep(1.75, .25, r * (1.15 - rays * .42)) * (.55 + .45 * fbm(p * 5. + seed));
  float hole = smoothstep(.62, .1, r), rim = smoothstep(.32, .58, r) * smoothstep(1.02, .62, r) * (.5 + .8 * noise(p * 9. + seed));
  o = vec4(soot * .85, hole * deep, rim * deep, 1.); }`;

const WAVE = `uniform vec4 wave; // place, radius, strength
/** Front of the Darcy wave: height of the water on the ground at this place. */
float ripple(vec2 p) { vec2 d = p - wave.xy; float a = atan(d.y, d.x), r = length(d) + (noise(vec2(cos(a), sin(a)) * 3. + wave.z * .012) - .5) * 26. - wave.z; return exp(-r * r / 90.) * 9. + (r < 0. ? sin(r * .34) * exp(r / 46.) * 3.2 : 0.); }
`;

const real = (v: number): string => v.toFixed(4);
/** The river. `river`: on, crest in tiles from where it comes in, way, how near the next one is. */
const WATER = `uniform vec4 river;
const float T = ${real(TILE)}, HALF = ${real(HALF_WIDTH)}, HIGH = ${real(HALF_WIDTH + FLOOD.spill)}, LONG = ${real(FLOOD.length)};
/** Running water at a place q beside the middle line and along it, px: how high it stands. */
float swell(vec2 q, float run) { return noise(vec2(q.x * .075 + noise(q * .02) * 2., (q.y - run) * .028)) * .62 + noise(vec2(q.x * .19, (q.y - run * 1.25) * .062)) * .38; }
void water(vec2 p, float wet, inout vec3 c, inout vec3 n, inout vec3 glow, inout float metal, inout float sun) {
  float row = p.y / T - ${real(MAP_H / 2)}, v = p.x / T - ${real(MAP_W / 2)} - ${real(BENDS.swing)} * sin(row * ${real(BENDS.turn)}), side = abs(v);
  if (side > HIGH + 1.2) return;
  vec2 q = vec2(v * T, p.y);
  if (wet > .01) {
    float run = time * 34., a = swell(q, run), ax = swell(q + vec2(2., 0.), run) - a, ay = swell(q + vec2(0., 3.), run) - a, deep = smoothstep(HALF + .1, .5, side);
    vec3 w = mix(vec3(.015, .082, .094), vec3(.005, .034, .060), deep) * (.7 + .6 * a);
    // Long threads of foam in the current, and a torn lace along the banks.
    float thread = smoothstep(.60, .74, noise(vec2(q.x * .13 + noise(vec2(q.x * .03, (q.y - run) * .008)) * 3., (q.y - run * 1.5) * .0145))) * smoothstep(.35, .62, noise(vec2(q.x * .05 + 9., (q.y - run * 1.5) * .02)));
    float lace = smoothstep(.98, .62, wet) * smoothstep(.36, .58, noise(vec2(q.x * .16, (q.y - run * .5) * .07)) + .22 * sin(time * 1.7 + p.y * .03));
    w = mix(w, vec3(.20, .37, .40), clamp(thread * .26 + lace * .7, 0., 1.));
    w = mix(w, vec3(.02, .30, .36), river.w * (.45 + .25 * sin(time * 9. + q.y * .02)));
    c = mix(c, w, wet); n = normalize(mix(n, vec3(-ax * 1.5, -ay * 1.3, 1.), wet)); metal = mix(metal, .55, wet); sun = mix(sun, max(sun, .5), wet);
    glow += vec3(.55, .85, .9) * smoothstep(.80, .93, noise(vec2(q.x * .33, (q.y - run * 1.2) * .17))) * smoothstep(.55, .75, a) * .32 * wet;
  }
  if (river.y < -1.) return;
  // High water: a steep dark face, a torn white crest, then a rush of water full of foam that runs off again.
  float way = river.z > 0. ? p.y / T : ${real(MAP_H)} - p.y / T, u = v / HIGH, torn = fbm(vec2(q.x * .035, time * 2.6)) - .5, fine = fbm(vec2(q.x * .12, way * 1.6 - time * 9.)) - .5;
  float s = river.y + (1. - u * u) * 1.15 + torn * 1.1 + fine * .35 - way;
  if (s < -1.3 || s > LONG + 5.) return;
  float fall = clamp((LONG + 4. - s) / 7., 0., 1.), wide = mix(HALF - .3, HIGH, pow(clamp(s / 1.2, 0., 1.), .5) * fall), run = time * T * 10.5 * river.z;
  float ragged = (fbm(vec2(q.y * .03 - run * .012, v * 2. + time)) - .5) * .5, in_ = smoothstep(.06, -.06, side - wide - ragged) * smoothstep(-.02, .1, s), gone = smoothstep(0., .25, fall);
  c *= 1. - .62 * smoothstep(-1.3, 0., s) * step(s, .05) * step(side, HIGH);
  float a = swell(q, run), ax = swell(q + vec2(2., 0.), run) - a, ay = swell(q + vec2(0., 3.), run) - a, near = exp(-max(0., s - .7) * .42), deep = smoothstep(wide, wide * .2, side);
  vec3 w = mix(vec3(.05, .26, .29), vec3(.010, .105, .170), deep) * (.6 + .8 * a); w = mix(w, vec3(.03, .30, .38), near * .55);
  float face = smoothstep(0., .12, s) * smoothstep(.85, .3, s + fine * .8), lip = smoothstep(.45, .75, s + fine * .5) * smoothstep(1.9, 1., s + fine * 1.2);
  w = mix(w, vec3(.006, .075, .115), face);
  float web = fbm(vec2(q.x * .075 + fine, (q.y - run) * .021)), foam = smoothstep(.60 - .22 * near, .72 - .14 * near, web) * (.45 + .55 * near), rim = smoothstep(.34, .08, abs(side - wide - ragged + .12)) * (.55 + .7 * noise(vec2(q.x * .2, (q.y - run) * .06)));
  foam = clamp(max(max(foam * .85, lip), rim * .9) * (1. - face), 0., 1.);
  w = mix(w, vec3(.66, .84, .86), foam); in_ *= mix(1., .0, 1. - gone);
  vec3 up = normalize(vec3(-ax * 3. , -ay * 2.6 - river.z * (lip * .5 - face * 1.1), 1.));
  c = mix(c, w, in_); n = normalize(mix(n, up, in_)); metal = mix(metal, mix(.7, .12, foam), in_); sun = mix(sun, max(sun, .75), in_); glow = mix(glow, vec3(.45, .75, .8) * lip * .22 + vec3(.5, .8, .85) * smoothstep(.82, .93, noise(vec2(q.x * .3, (q.y - run) * .12))) * .4, in_);
}
`;
/** Most holes that are drawn at a time. */
export const MAX_PITS = 8;
/** Holes in the ground: middle, radius (below zero with a well in the middle), and how deep, 0-1. Ground that is about to go: middle, radius, and how much of the time is over, 0-1. Clay at the gates: middle and half axes, and how dry it is, 0-1. */
const PITS = `uniform vec4 pits[${MAX_PITS}], cracks[${MAX_PITS}], lens[${MAX_PITS}], dry[${MAX_PITS}]; uniform float busy;
vec2 spot(vec2 i) { return vec2(hash(i + 3.1), hash(i * 1.7 + 11.3)) * .8 + .1; }
/** Broken ground: how far it is to the next split, in sizes of a plate, and which plate this is. */
float plates(vec2 q, out vec2 id) {
  // The nearest seed owns the place, and where two are equally near runs a split.
  vec2 i = floor(q), f = q - i, own = vec2(0.), to = vec2(0.); float best = 9., edge = 9.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), v = g + spot(i + g) - f; float l = dot(v, v); if (l < best) { best = l; own = g; to = v; } }
  for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) { vec2 g = own + vec2(x, y), v = g + spot(i + g) - f; if (dot(v - to, v - to) > .0001) edge = min(edge, dot(.5 * (to + v), normalize(v - to))); }
  id = i + own; return edge;
}
vec2 bent(vec2 p) { return p / 25. + (noise(p * .06) - .5) * .5; }
/** Clay that has lost its water: a net of fine splits, finest at its border. */
void parch(vec4 o, float k, vec2 p, float edge, vec2 id, inout vec3 c, inout float sun) {
  vec2 d = (p - o.xy) / max(o.zw, vec2(1.)); float r = length(d) + (noise(p * .03) - .5) * .25; if (r > 1.) return;
  float wide = .055 * k * smoothstep(1., .55, r), gap = smoothstep(wide, wide * .35, edge) * step(.004, wide);
  c *= 1. + (hash(id) - .35) * .3 * k * smoothstep(1., .7, r); c = mix(c, c * 1.8 + vec3(.02, .014, .008), smoothstep(wide + .1, wide, edge) * (1. - gap) * .55 * k * step(.004, wide)); c = mix(c, vec3(.006, .004, .003), gap * .9); sun *= 1. - .7 * gap;
}
void breakUp(vec4 o, vec2 p, float edge, vec2 id, inout vec3 c, inout vec3 n, inout float sun) {
  vec2 d = p - o.xy; float r = length(d) / max(o.z, 1.), k = o.w; if (r > 1.12) return;
  float reach = smoothstep(0., .35, clamp(k * 2.1 + .3, 0., 1.05) - r), wide = (.05 + .17 * k * (1.15 - r)) * reach, gap = smoothstep(wide, wide - .07, edge) * step(.01, reach), drop = hash(id + 5.) * k * reach;
  vec2 lean = (vec2(hash(id), hash(id + 9.)) - .5) * 1.5 * k * reach;
  c *= 1. - (.12 + .45 * drop) * reach; float lip = smoothstep(wide + .13, wide + .02, edge) * (1. - gap) * reach; c = mix(c, c * 1.9 + vec3(.05, .034, .02), lip * .7);
  n = normalize(n + vec3(lean, 0.)); c = mix(c, vec3(.0025, .0015, .001), gap); sun *= 1. - .9 * gap;
}
void pit(vec4 o, vec2 p, inout vec3 c, inout vec3 n, inout float metal, inout float sun, inout float lamps) {
  float R = abs(o.z), deep = o.w; vec2 d = p - o.xy; if (R < 1. || deep <= 0. || dot(d, d) > R * R * 2.6) return;
  float a = atan(d.y, d.x), seed = fract(o.x * .013 + o.y * .017) * 50.; vec2 e = vec2(cos(a), sin(a));
  float rag = (noise(e * 2.6 + seed) - .5) * .20 + (noise(e * 9. + seed) - .5) * .09, r = length(d) / R - rag;
  // Around it the plates are split and hang towards the hole.
  float ray = abs(fract(a * 1.7507 + noise(vec2(r * 3., seed) + e * 1.5) * .8) - .5), split = smoothstep(.055 * (1.45 - r), 0., (.5 - ray) * r) * smoothstep(1.42, 1.02, r), sag = smoothstep(1.42, 1., r) * deep;
  if (r > 1.) { c *= 1. - .35 * sag; c = mix(c, vec3(.004, .003, .002), split * deep); n = normalize(n - vec3(d / R, 0.) * .55 * sag * -1.); float lip = smoothstep(1.07, 1.01, r); c = mix(c, c * 1.7 + vec3(.03, .02, .012), lip * deep * .8); return; }
  if (o.z < 0. && length(d * vec2(1., 1.6) - vec2(0., 6.)) < 46. + rag * 40.) return;
  // How far down the eye gets here: the floor lies lower in the picture, so the far wall is seen and the near one is not.
  float fall = 0., past = 1.; for (int i = 0; i < 13; i++) { float k = i < 6 ? float(i + 1) / 6. : (fall + past) * .5; if (i < 6 && past < 1.) continue; vec2 q = d - vec2(0., 34. * deep * k); if (length(q) / R - rag * (1. - .5 * k) < 1. - .24 * k) fall = max(fall, k); else past = min(past, k); if (fall > .999) break; }
  float under = o.z < 0. ? smoothstep(30., 0., abs(length(d * vec2(1., 1.6) - vec2(0., 30.)) - 40.)) : 0.;
  if (fall < .99) {
    // Soil in layers, one under the other.
    float y = fall + (noise(vec2(a * 5., seed)) - .5) * .13, band = fract(y * 3.4), which = floor(y * 3.4);
    vec3 soil = which < 1. ? vec3(.150, .092, .050) : which < 2. ? vec3(.080, .040, .021) : which < 3. ? vec3(.115, .070, .040) : vec3(.045, .027, .017);
    c = soil * (.55 + .7 * noise(vec2(a * 22., fall * 16.) + seed)) * (1. - .45 * smoothstep(.82, 1., band)) * (1. - .55 * fall) * (1. - .5 * under);
    n = normalize(vec3(-e * .8 + (noise(vec2(a * 14., fall * 9.)) - .5) * .5, .55)); sun = mix(.75, .12, smoothstep(.1, .8, fall)) * smoothstep(-.9, .5, dot(e, vec2(.5, .15)) + .4);
  } else {
    // At the bottom lie the plates that broke in, at all angles.
    vec2 q = d - vec2(0., 34. * deep), id; float gap = smoothstep(.09, .01, plates(p / 12.5 + seed + (vec2(noise(p * .05), noise(p * .05 + 40.)) - .5) * .5, id)), far = length(q) / R, tone = hash(id + 2.);
    c = vec3(.062, .040, .026) * (.6 + .6 * tone) * (.45 + noise(p * .35)) * mix(1., .3, smoothstep(.3, .78, far)) * (1. - .6 * under) * (1. - .85 * gap);
    n = normalize(vec3((vec2(hash(id), hash(id + 9.)) - .5) * 1.2 + (vec2(noise(p * .4), noise(p * .4 + 9.)) - .5) * .7, 1.)); sun = .42 * (1. - gap) * smoothstep(-.3, .5, dot(q / R, vec2(.7, .7)) + .2);
  }
  // Shots flash above the hole, not in it: hardly any of their light comes down here, or the walls would glow with every volley.
  metal = .04; lamps = mix(.30, .10, smoothstep(0., .5, fall)); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), .28);
}
/** Every place belongs to one thing of a kind at most. They are chosen first and drawn once: a loop around the drawing would take the card seconds to compile. */
void land(vec2 p, inout vec3 c, inout vec3 n, inout float metal, inout float sun, inout float lamps) {
  vec4 clay = vec4(0.), split = vec4(0.), hole = vec4(0.); float k = 0., a = 1.3, b = 1.3, h = 2.6;
  for (int i = 0; i < ${MAX_PITS}; i++) {
    vec2 u = (p - lens[i].xy) / max(lens[i].zw, vec2(1.)), v = (p - cracks[i].xy) / max(cracks[i].z, 1.), w = (p - pits[i].xy) / max(abs(pits[i].z), 1.);
    if (dry[i].x > 0. && dot(u, u) < a) { a = dot(u, u); clay = lens[i]; k = dry[i].x; }
    if (cracks[i].z > 1. && dot(v, v) < b) { b = dot(v, v); split = cracks[i]; }
    if (abs(pits[i].z) > 1. && dot(w, w) < h) { h = dot(w, w); hole = pits[i]; }
  }
  if (k > 0. || split.z > 0.) {
    vec2 id; float edge = plates(bent(p), id);
    if (k > 0.) parch(clay, k, p, edge, id, c, sun);
    if (split.z > 0.) breakUp(split, p, edge, id, c, n, sun);
  }
  if (hole.z != 0.) pit(hole, p, c, n, metal, sun, lamps);
}
`;
export const GROUND_FS = `${HEAD}in vec2 t; uniform sampler2D A, B, S, D, F; uniform vec4 view; uniform vec2 world; uniform float time;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM; ${NOISE}${WAVE}${WATER}${PITS}
void main() {
  vec2 s = vec2(t.x, 1. - t.y), p = view.xy + s * view.zw, u = p / world;
  if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) { oA = vec4(0., 0., 0., 1.); oN = vec4(.5, .5, 1., 1.); oE = oM = vec4(0., 0., 0., 1.); return; }
  vec4 a = texture(A, u), b = texture(B, u); vec3 n = b.xyz * 2. - 1.;
  // Grain finer than the map has px for.
  float g0 = noise(p * 1.3), gx = noise(p * 1.3 + vec2(.45, 0.)) - g0, gy = noise(p * 1.3 + vec2(0., .45)) - g0, h0 = noise(p * .38), hx = noise(p * .38 + vec2(.4, 0.)) - h0, hy = noise(p * .38 + vec2(0., .4)) - h0;
  n.xy -= vec2(gx, gy) * .3 + vec2(hx, hy) * .22; vec3 c = a.rgb * (.86 + .18 * g0 + .12 * h0);
  vec2 e = 1. / world; vec4 d = texture(D, u); float dx = texture(D, u + vec2(e.x, 0.)).g - texture(D, u - vec2(e.x, 0.)).g, dy = texture(D, u + vec2(0., e.y)).g - texture(D, u - vec2(0., e.y)).g, rx = texture(D, u + vec2(e.x, 0.)).b - texture(D, u - vec2(e.x, 0.)).b, ry = texture(D, u + vec2(0., e.y)).b - texture(D, u - vec2(0., e.y)).b;
  n.xy += vec2(dx, dy) * 5.5 - vec2(rx, ry) * 4.; c = mix(c, c * 1.35 + .012, d.b * .5); c *= 1. - .8 * d.r; c *= 1. - .35 * d.g;
  float metal = .06 + .12 * d.r, sun = a.a, lamps = 1.; vec3 glow = vec3(0.); if (river.x > .5) water(p, 1. - clamp(b.a * 255. / ${real(SHORE)}, 0., 1.), c, n, glow, metal, sun);
  if (busy > .5) land(p, c, n, metal, sun, lamps);
  // Light colours of the sheet shine, dark ones cover: a split in the ground has to be black.
  vec4 f = texture(F, s); c *= 1. - f.a * mix(.45, .9, smoothstep(.22, .06, max(f.r, max(f.g, f.b)) / max(f.a, .01))); glow = glow * (1. - f.a) + f.rgb * f.rgb * .34;
  if (wave.w > 0.) { float w = ripple(p), wx = ripple(p + vec2(1.5, 0.)) - w, wy = ripple(p + vec2(0., 1.5)) - w; n.xy -= vec2(wx, wy) * .5; float r = length(p - wave.xy), in_ = smoothstep(wave.z + 8., wave.z - 26., r) * smoothstep(wave.z * .35, wave.z, r); metal = mix(metal, .8, in_ * wave.w); c = mix(c, c * vec3(.45, .85, .95), in_ * wave.w * .8);
    glow += (vec3(.05, .95, .86) * smoothstep(3.4, 8.8, w) + vec3(.75, 1., .98) * smoothstep(7.6, 9.4, w)) * wave.w + vec3(1., .66, .12) * smoothstep(2.1, 3.1, w) * step(w, 3.4) * step(r, wave.z - 8.) * .55 * wave.w; }
  oA = vec4(c, 1.); oN = vec4(normalize(n) * .5 + .5, 1.); oE = vec4(glow, 1.); oM = vec4(metal, sun * (1. - texture(S, t).r * .94), max(0., b.a - ${real(SHORE / 255)}) * .3, lamps);
}`;

export const SPRITE_FS = `${HEAD}precision highp sampler2DArray; in vec3 t; in vec2 w; flat in vec4 f, k, r; flat in float up; uniform sampler2DArray A, B, E, S; uniform float time;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM; ${NOISE}
float cover(vec3 p) { return any(lessThan(p.xy, r.xy)) || any(greaterThan(p.xy, r.zw)) ? 0. : texture(A, p).a; }
void main() {
  vec3 u = t, ghost = vec3(0.); vec2 px = 1.25 / vec2(textureSize(A, 0).xy); float haze = 0.;
  if (k.z > 1.5 && k.z < 2.5 && w.y < k.w) discard;
  // In a hole: the edge of the ground hides the lower part.
  if (k.z > 3.5 && w.y > k.w) discard;
  if (k.z > 2.5 && k.z < 3.5) {
    // Bands slip sideways, and red, green and blue stand beside the thing.
    float beat = floor(time * 12.), band = floor(w.y / 7.), q = hash(vec2(band * .37 + 3., beat * .61)), off = (2. + k.w * 4.) * px.x * 1.6; if (q > 1. - .45 * k.w) u.x += (hash(vec2(beat, band)) - .5) * 19. * k.w * px.x;
    float jump = (hash(vec2(beat, 7.)) - .5) * 5. * k.w * px.x; ghost = vec3(cover(u + vec3(off + jump, 0., 0.)), cover(u + vec3(0., off * 1.4, 0.)), cover(u - vec3(off - jump, 0., 0.))); haze = max(ghost.r, max(ghost.g, ghost.b)) * (.5 + .25 * k.w); }
  vec4 a = texture(A, u); a.a = cover(u); float c = a.a, rim = 0., wide = k.y < 0. || k.y > 2.5 ? 2.6 : k.y > 1.5 ? 1.8 : 1.;
  // At -2 and below: the faction in the whole part, the strength of the light behind the point.
  float some = -k.y - 2., glow = some < 0. ? 1. : fract(some); vec3 line = some < 0. ? vec3(.12, 1., .55) : mix(${HOLO}[int(some)], vec3(1.), glow * glow) * glow * 1.6;
  // One dark px around everything: what keeps a unit legible on any ground. Below zero it is a line of light instead, and above one a red one: the other side.
  if (c < .95 && k.y != 0.) { vec2 d = px * wide; rim = max(max(cover(u + vec3(d.x, 0., 0.)), cover(u - vec3(d.x, 0., 0.))), max(cover(u + vec3(0., d.y, 0.)), cover(u - vec3(0., d.y, 0.)))) * min(1., abs(k.y)); }
  if (k.z > .5 && k.z < 1.5) {
    float all = max(c, rim) * f.w; if (all < .02) discard; vec3 tint = ${HOLO}[int(k.w)]; float scan = .55 + .45 * step(.5, fract(w.y * .25 - time * 1.5)), l = dot(a.rgb, vec3(.3, .6, .1));
    oA = vec4(tint * .03, all); oN = vec4(.5, .5, 1., all); oE = vec4(tint * (rim * (1. - c) * .9 + c * (.1 + l * 1.3) * scan), all); oM = vec4(0., 1., f.z / 85., all); return; }
  float edge = max(rim * .82, haze), all = max(c, edge) * f.w; if (all < .02) discard;
  float body = c / max(max(c, edge), .001); vec4 b = texture(B, u), s = texture(S, u); vec3 e = texture(E, u).rgb; e *= e * (e * .305 + .682) + .0125;
  vec2 n = (b.xy * 255. - 128.) / 127.; vec3 side = ghost * vec3(.9, .5, 1.) * haze + (k.y < 0. ? line * rim : k.y > 1.5 ? vec3(.95, .075, .045) * rim * (k.y - 1.2) : vec3(0.));
  if (k.z > 1.5 && k.z < 2.5) e += vec3(1., .85, .5) * smoothstep(3.5, 0., w.y - k.w);
  oA = vec4(mix(vec3(.006, .008, .01), min(a.rgb * 1.06, 1.), body), all); oN = vec4(vec3(n, sqrt(max(0., 1. - dot(n, n)))) * .5 + .5, all); oE = vec4((e * f.y + vec3(1., .97, .9) * f.x * .9) * body + side * (1. - body), all); oM = vec4(b.b * body, s.b, (s.g * 127.5 + f.z) / 85., all);
}`;

/** Whoever is in the air, once more above water and smoke: the sun, the sky, their own lamps and a bright line around them. */
export const FLY_FS = `${HEAD}precision highp sampler2DArray; in vec3 t; in vec2 w; flat in vec4 f, k, r; flat in float up; uniform sampler2DArray A, B, E; layout(location=0) out vec4 o; layout(location=1) out vec4 glow;
float cover(vec3 p) { return any(lessThan(p.xy, r.xy)) || any(greaterThan(p.xy, r.zw)) ? 0. : texture(A, p).a; }
void main() {
  vec4 a = texture(A, t); float c = cover(t), rim = 0.; vec2 d = 3.6 / vec2(textureSize(A, 0).xy);
  if (c < .95) rim = max(max(cover(t + vec3(d.x, 0., 0.)), cover(t - vec3(d.x, 0., 0.))), max(cover(t + vec3(0., d.y, 0.)), cover(t - vec3(0., d.y, 0.))));
  float all = max(c, rim); if (all < .05) discard;
  vec4 b = texture(B, t); vec2 n = (b.xy * 255. - 128.) / 127.; vec3 m = vec3(n, sqrt(max(0., 1. - dot(n, n)))), e = texture(E, t).rgb; e *= e * (e * .305 + .682) + .0125;
  vec3 s = a.rgb * (vec3(.42, .48, .6) + vec3(1.9, 1.62, 1.26) * max(dot(m, vec3(${SUN.join(',')})), 0.) + vec3(.1, .5, .95) * max(-m.y * -1., 0.) * .6) + e * f.y * 1.2 + vec3(1., .97, .9) * f.x * .5, line = k.y > 1.5 ? vec3(1.9, .16, .09) : vec3(.5, 1.6, 1.15);
  o = vec4(mix(line, s, c), 1.) * all; glow = vec4(mix(line * .5, e, c), 1.) * all; }`;

export const LIGHT_FS = `${HEAD}in vec2 t; uniform sampler2D A, N, E, M; uniform vec4 view; uniform float lift; uniform int count; uniform vec4 P[${MAX_LIGHTS}]; uniform vec3 K[${MAX_LIGHTS}]; uniform vec4 wave;
layout(location=0) out vec4 o; layout(location=1) out vec4 glow;
const vec3 SUN = vec3(${SUN.join(',')}), EYE = vec3(0., .5736, .8192);
vec3 shine(vec3 c, vec3 n, float m, vec3 l, vec3 k) { vec3 h = normalize(l + EYE); float d = max(dot(n, l), 0.), s = pow(max(dot(n, h), 0.), mix(14., 58., m)) * mix(.05, 1.25, m); return k * (c * d * mix(1., .62, m) + mix(vec3(.5), c * 2.3 + .015, m) * s * step(.001, d)); }
void main() {
  vec3 c = texture(A, t).rgb, e = texture(E, t).rgb, n = normalize(texture(N, t).xyz * 2. - 1.); vec4 q = texture(M, t); float m = q.r, z = q.b * 85.; vec3 p = vec3(view.xy + vec2(t.x, 1. - t.y) * view.zw, z); p.y += z * lift;
  vec3 r = reflect(-EYE, n), sky = mix(vec3(.10, .085, .07), vec3(.32, .42, .55), smoothstep(-.35, .85, r.z));
  vec3 s = c * mix(vec3(.13, .12, .13), vec3(.25, .31, .41), n.z * .5 + .5) * (1. - .5 * m) + (c * 1.5 + .008) * sky * m;
  s += shine(c, n, m, SUN, vec3(1.72, 1.46, 1.12)) * q.g;
  for (int i = 0; i < count; i++) { vec3 d = P[i].xyz - p; float l = length(d), f = max(0., 1. - l / P[i].w); if (f > 0.) s += shine(c, n, m, d / l, K[i]) * f * f * q.a; }
  if (wave.w > 0.) { vec2 d = p.xy - wave.xy; float l0 = max(length(d), 1.); vec3 l = vec3(d / l0 * (wave.z - l0), 12. - z * .5); float l1 = length(l), f = max(0., 1. - l1 / 95.); s += shine(c, n, m, l / l1, vec3(.3, 3.6, 3.3)) * f * f * wave.w; }
  vec3 g = e * 1.25; o = vec4(s * (1. - .8 * max(e.r, max(e.g, e.b))) + g, 1.); glow = vec4(g, 1.);
}`;

/** Kinds of puffs. A shard points along its axis, a ring fills its square. */
export const PUFF = { streak: 0, smoke: 1, flash: 2, beam: 3, shard: 4, point: 5, ring: 6, surge: 7, ebb: 8 } as const;
export const PUFF_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; layout(location=2) in vec4 how; layout(location=3) in vec4 color; uniform vec4 view; out vec2 t; flat out vec4 f, k;
void main() { t = q * 2. - 1.; f = how; k = color; vec2 a = at.zw, d = normalize(a + vec2(1e-5, 0.)), p = at.xy + a * t.x + vec2(-d.y, d.x) * how.x * t.y; p = (p - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.); }`;
export const PUFF_FS = `${HEAD}in vec2 t; flat in vec4 f, k; layout(location=0) out vec4 o; layout(location=1) out vec4 glow; ${NOISE}
void main() {
  if (f.y < .5) { float slim = f.z > .5 ? max(.05, (.15 + .85 * smoothstep(-1., .55, t.x)) * smoothstep(1., .5, t.x)) : 1., a = smoothstep(1., .1, abs(t.y) / slim) * smoothstep(-1., .7, t.x) * smoothstep(1., .8, t.x) * k.a; vec3 c = k.rgb * a; o = vec4(c, a * .5); glow = vec4(c, a * .5); }
  else if (f.y < 1.5) { float r = length(t), w = fbm(t * 1.7 + f.w * 40. + vec2(0., f.z)), a = smoothstep(1., .25, r + (w - .5) * 1.1) * smoothstep(f.z * .62, f.z * .62 + .4, w + .32) * k.a; vec3 n = normalize(vec3(t + (w - .5) * .8, .7)); vec3 c = k.rgb * (.5 + .9 * max(0., dot(n, vec3(${SUN.join(',')})))); o = vec4(c * a, a); glow = vec4(0., 0., 0., a); }
  else if (f.y < 2.5) { float r = length(t), a = pow(max(0., 1. - r), 2.2) * k.a; o = vec4(k.rgb * a, 0.); glow = vec4(k.rgb * a * .6, 0.); }
  else if (f.y < 3.5) { float d = abs(t.y), a = (pow(1. - d, 2.) * .3 + smoothstep(.34, .12, d) * .9) * k.a; vec3 c = mix(k.rgb, vec3(1.), smoothstep(.16, .02, d) * .75) * a; o = vec4(c, 0.); glow = vec4(c, 0.); }
  else if (f.y < 4.5) { float l = min((1. - t.x) * .7, .55 + .45 * (t.x + 1.)), d = abs(t.y); if (d > l) discard; float in_ = step(d, l - .22); vec3 c = k.rgb * (t.y < 0. ? 1. : .38) * mix(.06, 1., in_) * (.55 + .45 * (t.x * .5 + .5)); o = vec4(c, 1.) * k.a; glow = vec4(c * .3, 1.) * k.a; }
  else if (f.y < 5.5) { float in_ = step(max(abs(t.x), abs(t.y)), .7); vec3 c = k.rgb * in_; o = vec4(c, .85) * k.a; glow = vec4(c * .6, .85) * k.a; }
  else if (f.y < 6.5) { float r = length(t), a = smoothstep(f.z, 0., abs(r - 1. + f.z)) * k.a; o = vec4(k.rgb * a, 0.); glow = vec4(k.rgb * a * .5, 0.); }
  else {
    // A wave seen from above: steep in front, a torn white crest, dark water and streaks of foam behind. A surge runs outwards, an ebb inwards.
    float r = length(t), way = f.y < 7.5 ? 1. : -1., at = way > 0. ? .8 : .58; vec2 d = t / max(r, .001);
    float torn = fbm(d * 4. + f.w * 31.) - .5, fine = fbm(d * 15. + r * 5. + f.w * 17.) - .5, s = (r - at - torn * .16 - fine * .05) * way / max(f.z, .06);
    float body = smoothstep(.1, -.08, s) * smoothstep(-1.5, -.35, s), crest = smoothstep(.12, -.02, s) * smoothstep(-.42, -.1, s + fine * .5);
    float lace = smoothstep(.52, .66, fbm(vec2(d.x * 13. + d.y * 7., d.y * 13. - d.x * 7.) + vec2(r * 3. * way, f.w * 9.))) * smoothstep(-1.3, -.5, s) * body;
    float light = .65 + .5 * max(0., dot(d * way, normalize(vec2(${SUN[0]}, ${SUN[1]})))), foam = clamp(crest + lace * .6, 0., 1.);
    vec3 c = mix(k.rgb * (.55 + .8 * smoothstep(-1.2, 0., s)), mix(vec3(.74, .92, .96), vec3(1., .36, .22), step(k.b, k.r) * smoothstep(1.1, .35, foam) * .9 + step(k.b, k.r) * .1), foam) * light; float a = max(body * .82, foam * .95) * smoothstep(1., .86, r) * k.a;
    o = vec4(c * a, a); glow = vec4(c * foam * a * .12, a);
  }
}`;

export const DOWN_FS = `${HEAD}in vec2 t; uniform sampler2D T; uniform vec2 px; out vec4 o; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += texture(T, t + (vec2(i & 1, i >> 1) * 2. - 1.) * px).rgb; o = vec4(c * .25, 1.); }`;
export const UP_FS = `${HEAD}in vec2 t; uniform sampler2D T; uniform vec2 px; out vec4 o; void main() { vec3 c = vec3(0.); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) c += texture(T, t + vec2(i, j) * px).rgb * float((2 - abs(i)) * (2 - abs(j))); o = vec4(c / 16., 1.); }`;
/** Bends the picture along the wave, adds the bloom, and brings it all into the range of a display (ACES fit after Narkowicz). */
export const FINAL_FS = `${HEAD}in vec2 t; uniform sampler2D T, G; uniform vec4 view, wave; uniform float bend; out vec4 o;
void main() {
  vec2 u = t; if (wave.w * bend > 0.) { vec2 d = view.xy + vec2(t.x, 1. - t.y) * view.zw - wave.xy; float r = length(d), w = exp(-pow((r - wave.z) / 13., 2.)) * wave.w * bend; vec2 k = d / max(r, 1.) * w * 7.; u -= vec2(k.x, -k.y) / view.zw; }
  vec3 c = texture(T, u).rgb + texture(G, u).rgb * .22; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); vec2 v = t - .5; o = vec4(c * (1. - dot(v, v) * .28), 1.);
}`;
