import { FLOOD } from '../../data';
import { MAP_H, MAP_W, TILE } from '../../engine/constants';
import { BENDS, HALF_WIDTH } from '../../map/layouts/river';
import { BANK, DRESS, SHEEN } from './metal';

/** Everything that runs on the graphics card. Lengths are px of the world, colours are linear light. */
export const HEAD = `#version 300 es
precision highp float;
`;
export const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .5; } return s; }
`;
/** Towards the sun: upper left, as in the drawn sprites and in the bake. */
export const SUN = [-0.477, -0.477, 0.738] as const;
export const MAX_LIGHTS = 40;

export const FULL_VS = `${HEAD}layout(location=0) in vec2 q; out vec2 t; void main() { t = q; gl_Position = vec4(q * 2. - 1., 0., 1.); }`;

/** Ways to draw a sprite. A hologram has the colour `amount` of HOLO, a torn one is broken by `amount`, 0-1. */
export const STYLE = { solid: 0, hologram: 1, torn: 3, sunk: 4 } as const;
/** Colours of holograms: the four factions, then a place that will not do. */
const HOLO = 'vec3[5](vec3(.1,1.,.88), vec3(1.,.5,.12), vec3(.5,1.,.08), vec3(.62,.34,1.), vec3(1.,.16,.1))';
export const SPRITE_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; layout(location=2) in vec4 uv; layout(location=3) in vec4 fx; layout(location=4) in vec4 how;
uniform vec4 view; uniform float lift, onGround; out vec3 t; out vec2 w; flat out vec4 f, k, r;
void main() {
  // A torn sprite needs room beside it.
  vec2 e = how.z > 2.5 && how.z < 3.5 ? 9. / at.zw : vec2(0.), c = mix(-e, 1. + e, q); t = vec3(mix(uv.xy, uv.zw, c), how.x); f = fx; k = how; r = uv; vec2 p = at.xy + c * at.zw; w = p;
  p.y -= fx.z * lift * (1. - onGround); p = (p - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.); }`;
export const SHADOW_FS = `${HEAD}precision highp sampler2DArray; in vec3 t; in vec2 w; flat in vec4 f, k, r; uniform sampler2DArray S; out vec4 o; void main() { bool out_ = any(lessThan(t.xy, r.xy)) || any(greaterThan(t.xy, r.zw)); o = vec4(out_ ? 0. : texture(S, t).r * f.w * (k.z > .5 && k.z < 1.5 ? 0. : k.z > 3.5 ? 0. : 1.)); }`;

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
/** Water on the ground. `river`: whether it runs, crest in tiles from where it comes in, way, how near the next one is. */
const WATER = `uniform vec4 river, deepC, shallowC, mirrorC, glintC; uniform sampler2D Q;
const float T = ${real(TILE)}, HALF = ${real(HALF_WIDTH)}, HIGH = ${real(HALF_WIDTH + FLOOD.spill)}, LONG = ${real(FLOOD.length)};
/** Strokes that lie across the picture, whichever way the water runs: a broad and a narrow set that pass through each other, so that nothing ever jumps. */
vec3 strokes(vec2 p) {
  // Long and flat: many times as wide as high. Each is the mean of two that slide past each other, so a stroke grows and fades where it lies.
  float run = time * mix(1.2, 9., river.x); vec2 q = p - vec2(0., run); q.y += (texture(Q, p * .0019 + .17).r - .5) * 11.;
  float a = texture(Q, q * vec2(.0011, .0092) + vec2(time * .0021, 0.)).r * .5 + texture(Q, q * vec2(.0016, .0118) - vec2(time * .0026, .43)).g * .5;
  float b = texture(Q, q * vec2(.0031, .0290) - vec2(time * .0038, .37)).g * .5 + texture(Q, q * vec2(.0040, .0350) + vec2(time * .0044, .11)).r * .5;
  float c = texture(Q, q * vec2(.0019, .0180) + vec2(time * .0026, .61)).b * .5 + texture(Q, q * vec2(.0023, .0212) - vec2(time * .0024, .29)).b * .5;
  return clamp((vec3(a, b, c) - .5) * 1.45 + .5, 0., 1.);
}
/** Running water at a place q beside the middle line and along it, px: how high it stands. */
float swell(vec2 q, float run) { return noise(vec2(q.x * .075 + noise(q * .02) * 2., (q.y - run) * .028)) * .62 + noise(vec2(q.x * .19, (q.y - run * 1.25) * .062)) * .38; }
// w: px from the shore, above zero in the water.
void water(vec2 p, float w, float z, inout vec3 c, inout vec3 n, inout vec3 glow, inout float metal, inout float sun, inout float wet) {
  if (w > -5.) {
    vec3 k = strokes(p); float lap = (k.x - .5) * 3.4 * mix(.4, 1., river.x), d = w + lap, far = mix(17., 40., river.x), e = d + (k.y - .5) * min(max(d, 0.) * .9, 15.), deep = smoothstep(0., far, e); wet = smoothstep(-1., 1., d);
    // The bed shows through where it is shallow; then teal; then hardly any light comes back.
    vec3 body = mix(c * mix(vec3(1.15, 1.02, .85), shallowC.rgb * 3.1, smoothstep(0., far * .45, e)), shallowC.rgb * .52, smoothstep(far * .10, far * .62, e) * .72); body = mix(body, deepC.rgb, smoothstep(far * .28, far, e) * .90);
    // The evening sky lies on it in broken strokes, wider in the open water.
    float s = k.x * .42 + k.y * .58, open = smoothstep(.04, .5, deep), light = smoothstep(.52, .60, s) * open, dark = smoothstep(.47, .41, s) * deep;
    body *= 1. - .36 * dark; body = mix(body, mix(shallowC.rgb, mirrorC.rgb, .20 + .55 * k.z) * (.34 + .34 * k.x), light * .55);
    // The sky in it: lilac here, warm there, never one flat grey.
    body = mix(body, mix(mirrorC.rgb * vec3(.80, .88, 1.05), glintC.rgb * .42, smoothstep(.45, .66, k.z) * .55) * mix(.26, .62, smoothstep(.36, .66, k.z * .5 + k.x * .5)), smoothstep(.57, .70, s) * open * mix(.30, .55, k.z));
    // Where the water touches the land: a thin line that breaks and closes again.
    float lace = texture(Q, p * .0085 + vec2(time * .004, -time * .007)).r * .7 + texture(Q, p * .021 - vec2(time * .006, 0.)).g * .3, even = smoothstep(2.6, 1.3, fwidth(w) / max(length(fwidth(p)), .001) * 1.4);
    body = mix(body, mirrorC.rgb * .95, smoothstep(.3 + 1.7 * lace, .1, abs(d - 1.6)) * smoothstep(.36, .56, lace) * mix(.10, .55, river.x) * even); body = mix(body, mirrorC.rgb * .6, smoothstep(1.3, .2, abs(d - 6. - 6. * k.x)) * smoothstep(.56, .70, lace) * .26 * river.x * even);
    // The last sun, in patches and never everywhere.
    float patch_ = smoothstep(.52, .74, texture(Q, p * vec2(.0019, .0027) + vec2(.21, time * .0012)).g), g = smoothstep(.67 - .10 * patch_, .80 - .10 * patch_, k.z * .6 + k.y * .4) * patch_ * smoothstep(.12, .55, deep);
    glow += glintC.rgb * g * .30 * wet; body = mix(body, glintC.rgb * .26, g * .55);
    body = mix(body, shallowC.rgb * (.55 + .9 * k.x), river.w * (.34 + .10 * sin(time * 3.)));
    c = mix(c, body, wet); n = normalize(mix(n, vec3((k.x - .5) * .3, (k.y - .5) * .5, 1.), wet)); metal = mix(metal, .0, wet);
  }
  float row = p.y / T - ${real(MAP_H / 2)}, v = p.x / T - ${real(MAP_W / 2)} - ${real(BENDS.swing)} * sin(row * ${real(BENDS.turn)}), side = abs(v); vec2 q = vec2(v * T, p.y);
  if (river.x < .5 || side > HIGH + 1.2) return;
  if (river.y < -1.) return;
  // High water: a steep dark face, a torn white crest, then a rush of water full of foam that runs off again.
  float way = river.z > 0. ? p.y / T : ${real(MAP_H)} - p.y / T, u = v / HIGH, torn = fbm(vec2(q.x * .035, time * 2.6)) - .5, fine = fbm(vec2(q.x * .12, way * 1.6 - time * 9.)) - .5;
  float s = river.y + (1. - u * u) * 1.15 + torn * 1.1 + fine * .35 - way;
  if (s < -1.3 || s > LONG + 5.) return;
  float fall = clamp((LONG + 4. - s) / 7., 0., 1.), wide = mix(HALF - .3, HIGH, pow(clamp(s / 1.2, 0., 1.), .5) * fall), run = time * T * 10.5 * river.z;
  float ragged = (fbm(vec2(q.y * .03 - run * .012, v * 2. + time)) - .5) * .5, in_ = smoothstep(.06, -.06, side - wide - ragged) * smoothstep(-.02, .1, s), gone = smoothstep(0., .25, fall);
  c *= 1. - .62 * smoothstep(-1.3, 0., s) * step(s, .05) * step(side, HIGH);
  float a = swell(q, run), ax = swell(q + vec2(2., 0.), run) - a, ay = swell(q + vec2(0., 3.), run) - a, near = exp(-max(0., s - .7) * .42), deep = smoothstep(wide, wide * .2, side);
  vec3 w_ = mix(shallowC.rgb * .95, deepC.rgb * 1.5, deep) * (.6 + .8 * a); w_ = mix(w_, shallowC.rgb * 1.1, near * .5);
  float face = smoothstep(0., .12, s) * smoothstep(.85, .3, s + fine * .8), lip = smoothstep(.45, .75, s + fine * .5) * smoothstep(1.9, 1., s + fine * 1.2);
  w_ = mix(w_, deepC.rgb * .9, face);
  // The same strokes as on quiet water, only more of them, white and in a hurry.
  vec3 k2 = strokes(p - vec2(0., run * .8)); float web = k2.x * .4 + k2.y * .6, foam = smoothstep(.60 - .14 * near, .65 - .14 * near, web) * (.30 + .70 * near), rim = smoothstep(.55, .0, abs(side - wide - ragged + .22)) * smoothstep(.34, .60, k2.z * .5 + k2.x * .5) * .8;
  w_ *= 1. - .3 * smoothstep(.46, .40, web); foam = clamp(max(max(foam * .85, lip), max(rim, .8 * smoothstep(13.5, 16., z))) * (1. - face), 0., 1.);
  w_ = mix(w_, mix(mirrorC.rgb * 1.3, vec3(.66, .62, .57), .6), foam); in_ *= gone * smoothstep(19., 15., z);
  vec3 up = normalize(vec3(-ax * 3. , -ay * 2.6 - river.z * (lip * .5 - face * 1.1), 1.));
  c = mix(c, w_, in_); wet = max(wet, in_); n = normalize(mix(n, up, in_)); metal = mix(metal, .0, in_); sun = mix(sun, max(sun, .75), in_); glow = mix(glow, vec3(.45, .62, .62) * lip * .16 + glintC.rgb * smoothstep(.64, .70, k2.z) * .10, in_); wet = mix(wet, .55, in_);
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
vec2 bent(vec2 p) { return p / (25. + 9. * noise(p * .008)) + (vec2(noise(p * .06), noise(p * .06 + 31.)) - .5) * .7; }
// A split as wide as w sizes of a plate. Thinner than a px it grows faint, it does not fall apart into dots. 
float cut(float edge, float w) { float shown = max(w, .055); return smoothstep(shown, shown * .3, edge) * min(1., w / .055); }
/** Clay that has lost its water: a net of fine splits, finest at its border. */
void parch(vec4 o, float k, vec2 p, float edge, vec2 id, inout vec3 c, inout float sun) {
  vec2 d = (p - o.xy) / max(o.zw, vec2(1.)); float r = length(d) + (noise(p * .03) - .5) * .25; if (r > 1.) return;
  float wide = .055 * k * smoothstep(1., .55, r), gap = cut(edge, wide * (.5 + noise(p * .045)));
  c *= 1. + (hash(id) - .35) * .3 * k * smoothstep(1., .7, r); c = mix(c, c * 1.8 + vec3(.02, .014, .008), smoothstep(wide + .1, wide, edge) * (1. - gap) * .55 * k * step(.004, wide)); c = mix(c, vec3(.006, .004, .003), gap * .9); sun *= 1. - .7 * gap;
}
void breakUp(vec4 o, vec2 p, float edge, vec2 id, inout vec3 c, inout vec3 n, inout float sun) {
  vec2 d = p - o.xy; float r = length(d) / max(o.z, 1.), k = o.w; if (r > 1.12) return;
  float reach = smoothstep(0., .35, clamp(k * 2.1 + .3, 0., 1.05) - r), wide = (.05 + .17 * k * (1.15 - r)) * reach, gap = cut(edge, wide * (.45 + 1.1 * noise(p * .045))), drop = hash(id + 5.) * k * reach;
  vec2 lean = (vec2(hash(id), hash(id + 9.)) - .5) * 1.5 * k * reach;
  c *= 1. - (.12 + .45 * drop) * reach; float lip = smoothstep(wide + .13, wide + .02, edge) * (1. - gap) * reach; c = mix(c, c * 1.9 + vec3(.05, .034, .02), lip * .45);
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
    vec2 q = d - vec2(0., 34. * deep), id; float gap = smoothstep(.09, .01, plates(p / 12.5 + seed + (vec2(noise(p * .05), noise(p * .05 + 40.)) - .5) * .5, id)), far = length(q) / R, tone = hash(id + 2.) * .6 + .5 * noise(q * .055 + seed); vec2 big; float slab = smoothstep(.16, .05, plates(q / 31. + seed * 1.7 + (noise(p * .07) - .5) * .8, big)); tone += (hash(big) - .5) * .7; gap = max(gap * step(.35, hash(big + 4.)), slab);
    c = vec3(.062, .040, .026) * (.6 + .6 * tone) * (.45 + noise(p * .35)) * mix(1., .3, smoothstep(.3, .78, far)) * (1. - .6 * under) * (1. - .85 * gap);
    n = normalize(vec3((vec2(hash(id), hash(id + 9.)) - .5) * 1.2 + (vec2(noise(p * .4), noise(p * .4 + 9.)) - .5) * .7, 1.)); sun = .42 * (1. - gap) * smoothstep(-.3, .5, dot(q / R, vec2(.7, .7)) + .2);
  }
  // Shots flash above the hole, not in it: hardly any of their light comes down here, or the walls would glow with every volley.
  metal = .04; lamps = mix(.30, .10, smoothstep(0., .5, fall)); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))), .28);
}
/** Every place belongs to one thing of a kind at most. They are chosen first and drawn once: a loop around the drawing would take the card seconds to compile. */
void land(vec2 p, float z, inout vec3 c, inout vec3 n, inout float metal, inout float sun, inout float lamps) {
  vec4 clay = vec4(0.), split = vec4(0.), hole = vec4(0.); float k = 0., a = 1.3, b = 1.3, h = 2.6;
  for (int i = 0; i < ${MAX_PITS}; i++) {
    vec2 u = (p - lens[i].xy) / max(lens[i].zw, vec2(1.)), v = (p - cracks[i].xy) / max(cracks[i].z, 1.), w = (p - pits[i].xy) / max(abs(pits[i].z), 1.);
    if (dry[i].x > 0. && dot(u, u) < a) { a = dot(u, u); clay = lens[i]; k = dry[i].x; }
    if (cracks[i].z > 1. && dot(v, v) < b) { b = dot(v, v); split = cracks[i]; }
    if (abs(pits[i].z) > 1. && dot(w, w) < h) { h = dot(w, w); hole = pits[i]; }
  }
  // Rock does not split with the clay below it.
  float soft = smoothstep(9., 3., z); k *= soft; split.w *= soft;
  if (soft > .01 && (k > 0. || split.z > 0.)) {
    vec2 id; float edge = plates(bent(p), id);
    if (k > 0.) parch(clay, k, p, edge, id, c, sun);
    if (split.z > 0.) breakUp(split, p, edge, id, c, n, sun);
  }
  if (hole.z != 0.) pit(hole, p, c, n, metal, sun, lamps);
}
`;
/** Smooth between the few places of a coarse map: four looks that weigh sixteen. */
const SMOOTH = `
vec4 smoothly(sampler2D m, vec2 u, vec2 size) { vec2 p = u * size - .5, i = floor(p), f = p - i, a = f * (-.5 + f * (1. - .5 * f)); vec2 w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w2 = (1. + 3. * f + 3. * f * f - 3. * f * f * f) / 6., w3 = f * f * f / 6., g0 = w0 + w1, g1 = w2 + w3, h0 = (i - .5 + w1 / g0) / size, h1 = (i + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * texture(m, h0) + g1.x * texture(m, vec2(h1.x, h0.y))) + g1.y * (g0.x * texture(m, vec2(h0.x, h1.y)) + g1.x * texture(m, h1)); }
`;
/** The alpha of the colour tells the ground (0) from what stands on it, the alpha of the glow tells water (1) from land. */
export const GROUND_FS = `${HEAD}in vec2 t; uniform sampler2D A, B, S, D, F, G; uniform vec4 view; uniform vec2 world; uniform float time;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM; ${NOISE}${SMOOTH}${WAVE}${WATER}${PITS}${BANK}
void main() {
  vec2 s = vec2(t.x, 1. - t.y), p = view.xy + s * view.zw, u = p / world;
  if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) { oA = vec4(0.); oN = vec4(.5, .5, 1., 1.); oE = vec4(0.); oM = vec4(0., 0., 0., 1.); return; }
  vec4 a = texture(A, u), b = texture(B, u); vec2 lean = b.xy * 2. - 1.; vec3 n = vec3(lean, sqrt(max(.02, 1. - dot(lean, lean)))), c = a.rgb; float z = b.a * 85., rock = smoothstep(9., 20., z);
  // Grain finer than the painting has px for, taken from a picture with smaller copies of itself, so that it never crawls.
  vec4 g = texture(Q, p / 61.), g2 = texture(Q, p / 149. + .3); c *= 1. + (g.b - .5) * mix(.13, .24, rock) + (g.a - .5) * .10; n.xy += (g.ba - .5) * mix(.10, .22, rock);
  // Shadows of high clouds: large, soft, slow.
  float cloud = smoothstep(.42, .66, texture(Q, p / 3300. + vec2(time * .0011, time * .0004)).r);
  vec2 e = 1. / world; vec4 d = texture(D, u); float dx = texture(D, u + vec2(e.x, 0.)).g - texture(D, u - vec2(e.x, 0.)).g, dy = texture(D, u + vec2(0., e.y)).g - texture(D, u - vec2(0., e.y)).g, rx = texture(D, u + vec2(e.x, 0.)).b - texture(D, u - vec2(e.x, 0.)).b, ry = texture(D, u + vec2(0., e.y)).b - texture(D, u - vec2(0., e.y)).b;
  n.xy += vec2(dx, dy) * 3.2 - vec2(rx, ry) * 1.8; c = mix(c, c * 1.18 + .004, d.b * .5); c *= 1. - .8 * d.r; c *= 1. - .35 * d.g;
  float metal = .0, sun = a.a * (1. - .34 * cloud), lamps = 1., wet = 0.; vec3 glow = vec3(0.);
  // Ground water: where it has been drawn down the ground is stained in bands, and every metre has left a groove like an old shore.
  vec4 low = smoothly(G, u, world / ${real(TILE)}); float fall = low.r + (g2.r - .5) * .22 * smoothstep(.2, 2., low.r);
  if (low.r > .04) {
    float slope = fwidth(low.r) + 1e-5, k = smoothstep(.0, 7., low.r), line = low.r + (g2.r - .5) * min(.10, slope * 9.), way = (fract(line + .5) - .5) / slope, five = abs(fract(line / 5. + .5) - .5) * 5. / slope, firm = smoothstep(.0006, .004, slope) * low.b * smoothstep(11., 4., z);
    c = mix(c, mix(vec3(dot(c, vec3(.3, .59, .11))), c, .35) * vec3(.42, .86, 1.22), k * .92 * low.b); c *= 1. - .10 * smoothstep(.55, .0, fract(fall)) * low.b * smoothstep(.0, 1., low.r);
    float wear = mix(.45, 1., smoothstep(.3, .55, g2.g)), cut = smoothstep(1.7, .3, abs(way)) * wear, lip = smoothstep(1.4, .2, abs(way + 2.1)) * wear, main_ = smoothstep(2.4, .8, five);
    c *= 1. - firm * (.42 * cut + .30 * main_); c = mix(c, c * 1.5 + vec3(.010, .016, .020), firm * lip * .55); glow += vec3(.030, .085, .105) * firm * (main_ * .62 + cut * .34);
  }
  // Ground that has given way for good: broken small, and lower.
  if (low.g > .02) { vec2 id; float edge = plates(p / 15. + (g2.rg - .5) * .8, id), k = smoothstep(.12, .7, low.g + (g2.b - .5) * .35), wide = .11 * k, gap = smoothstep(wide, wide * .3, edge); c *= 1. - (.30 + .22 * hash(id)) * k; n.xy += (vec2(hash(id), hash(id + 9.)) - .5) * .5 * k; c = mix(c, c * 1.8, smoothstep(wide + .13, wide, edge) * (1. - gap) * .5 * k); c = mix(c, vec3(.004, .004, .005), gap * k * .9); }
  // The bank drinks: dark, and smooth enough to hold a little of the sky.
  if (metalOn > 1.5) { float damp = soakedBank((b.b * 255. - 128.) * .5, g, z); c *= 1. - .40 * damp; metal = .5 * damp; n.xy *= 1. - .45 * damp; }
  water(p, (b.b * 255. - 128.) * .5, z, c, n, glow, metal, sun, wet);
  if (busy > .5) land(p, z, c, n, metal, sun, lamps);
  // Light colours of the sheet shine, dark ones cover: a split in the ground has to be black.
  vec4 f = texture(F, s); c *= 1. - f.a * mix(.45, .9, smoothstep(.22, .06, max(f.r, max(f.g, f.b)) / max(f.a, .01))); glow = glow * (1. - f.a) + f.rgb * f.rgb * .34;
  if (wave.w > 0.) { float w = ripple(p), wx = ripple(p + vec2(1.5, 0.)) - w, wy = ripple(p + vec2(0., 1.5)) - w; n.xy -= vec2(wx, wy) * .5; float r = length(p - wave.xy), in_ = smoothstep(wave.z + 8., wave.z - 26., r) * smoothstep(wave.z * .35, wave.z, r); metal = mix(metal, .8, in_ * wave.w); c = mix(c, c * vec3(.45, .85, .95), in_ * wave.w * .8);
    glow += (vec3(.05, .95, .86) * smoothstep(3.4, 8.8, w) + vec3(.75, 1., .98) * smoothstep(7.6, 9.4, w)) * wave.w + vec3(1., .66, .12) * smoothstep(2.1, 3.1, w) * step(w, 3.4) * step(r, wave.z - 8.) * .55 * wave.w; }
  oA = vec4(c, 0.); oN = vec4(normalize(n) * .5 + .5, 1.); oE = vec4(glow, wet); oM = vec4(metal, sun * (1. - texture(S, t).r * .94), z / 85., lamps);
}`;

/** Dry scrub on the rocks and reeds in the shallows: a few bent blades each, moved by gusts that cross the map. */
export const TUFT_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; uniform vec4 view; uniform vec2 world; uniform float time, still; uniform vec4 river; uniform sampler2D A, B, Q; out vec2 t; flat out vec3 f;
void main() {
  float reed = step(1., at.w), own = fract(at.w), size = at.z; vec4 b = textureLod(B, at.xy / world, 0.); vec2 n = b.xy * 2. - 1.;
  // Scrub only where the drawn picture shows the top of a rock here.
  bool gone = reed < .5 && (b.a * 85. < 20. || dot(n, n) > .16);
  // High water goes over the reeds.
  float crest = river.y - (river.z > 0. ? at.y / ${real(TILE)} : ${real(MAP_H)} - at.y / ${real(TILE)}); gone = gone || (reed > .5 && river.x > .5 && river.y > -1. && crest > -.6 && crest < ${real(FLOOD.length + 3)});
  float gust = textureLod(Q, at.xy * vec2(.0011, .0016) - vec2(time * .031, time * .008), 0.).r - .42, bend = (gust * 1.5 + sin(time * (1.1 + own) + own * 40.) * .10) * (1. - still);
  t = vec2(q.x * 2. - 1., q.y); f = vec3(own, reed, textureLod(A, at.xy / world, 0.).a); vec2 p = at.xy + vec2(t.x * size * mix(1.1, .62, reed) + bend * q.y * q.y * size * .62, -q.y * size * mix(.95, 1.5, reed));
  p = (p - view.xy) / view.zw * 2. - 1.; gl_Position = gone ? vec4(9., 9., 9., 1.) : vec4(p.x, -p.y, 0., 1.); }`;
export const TUFT_FS = `${HEAD}in vec2 t; flat in vec3 f; uniform vec4 scrubC; layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM; ${NOISE}
void main() {
  // A few broad soft strokes with a shadow at the foot, no single stalks: they would sparkle.
  float a = 0., shade = 0., w = max(fwidth(t.x) * 1.2, .05); for (int i = 0; i < 6; i++) { float k = float(i), r = hash(vec2(k, f.x * 91.)), foot = (r - .5) * .6, lean = (k / 5. - .5) * mix(1.3, .6, f.y) + (r - .5) * .3, tall = mix(.5, 1., hash(vec2(k + 5., f.x * 37.))), y = t.y / tall, x = foot + lean * y * y, wide = mix(.17, .13, f.y) * (1. - y * y) + .02, in_ = smoothstep(wide + w, wide - w, abs(t.x - x)) * smoothstep(1.05, .7, y); if (in_ > a) { a = in_; shade = r; } }
  // Dry grass on the rocks: a fan of thin faint stalks out of one root.
  if (f.y < .5) { a = 0.; shade = 0.; for (int i = 0; i < 11; i++) { float k = float(i), r = hash(vec2(k, f.x * 91.)), q = hash(vec2(k + 9., f.x * 53.)), y = t.y / mix(.35, 1., q), x = (r - .5) * .7 + ((k / 10. - .5) * 1.5 + (q - .5) * .4) * y * y, wide = .055 * (1. - y) + .012, in_ = smoothstep(wide + w, wide * .3, abs(t.x - x)) * smoothstep(1., .6, y) * min(1., wide * 2. / w); a = 1. - (1. - a) * (1. - in_ * .8); shade = mix(shade, r, in_); } a *= .85; }
  float under = smoothstep(1., .2, length(vec2(t.x * 1.05, (t.y - .04) * 5.))) * .5 * (1. - f.y); vec3 c = mix(mix(scrubC.rgb, vec3(dot(scrubC.rgb, vec3(.3, .59, .11))), .35) * .85, scrubC.rgb * vec3(.55, .75, .55), f.y * .8) * (.26 + .34 * t.y) * (.75 + .45 * shade); c = mix(vec3(.012, .012, .018), c, a); a = max(a * .92, under);
  if (a < .02) discard; oA = vec4(c, a); oN = vec4(normalize(vec3(t.x * .4 - .2, -.1, 1.)) * .5 + .5, a); oE = vec4(0., 0., 0., a); oM = vec4(0., f.z, mix(.45, .02, f.y), a); }`;

/** The line around whoever belongs to another side, as linear light and in the order of `SIDE_COLOR`: the first enemy, an ally, two more enemies. */
const SIDES = 'const vec3 SIDE[4] = vec3[4](vec3(.95, .075, .045), vec3(.055, .24, .95), vec3(.95, .50, .035), vec3(.62, .13, .95));';

export const SPRITE_FS = `${HEAD}precision highp sampler2DArray; in vec3 t; in vec2 w; flat in vec4 f, k, r; uniform sampler2DArray A, B, E, S; uniform float time; ${SIDES}
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM; ${NOISE}${DRESS}
float cover(vec3 p) { return any(lessThan(p.xy, r.xy)) || any(greaterThan(p.xy, r.zw)) ? 0. : texture(A, p).a; }
void main() {
  vec3 u = t, ghost = vec3(0.); vec2 px = 1.25 / vec2(textureSize(A, 0).xy); float haze = 0.;
  // In a hole: the edge of the ground hides the lower part.
  if (k.z > 3.5 && w.y > k.w) discard;
  if (k.z > 2.5 && k.z < 3.5) {
    // Bands slip sideways, and red, green and blue stand beside the thing.
    float beat = floor(time * 12.), band = floor(w.y / 7.), q = hash(vec2(band * .37 + 3., beat * .61)), off = (2. + k.w * 4.) * px.x * 1.6; if (q > 1. - .45 * k.w) u.x += (hash(vec2(beat, band)) - .5) * 19. * k.w * px.x;
    float jump = (hash(vec2(beat, 7.)) - .5) * 5. * k.w * px.x; ghost = vec3(cover(u + vec3(off + jump, 0., 0.)), cover(u + vec3(0., off * 1.4, 0.)), cover(u - vec3(off - jump, 0., 0.))); haze = max(ghost.r, max(ghost.g, ghost.b)) * (.5 + .25 * k.w); }
  // Two numbers for every other side: seen, and seen for sure.
  float other = floor(k.y * .5 + .01), ky = k.y > 3.5 ? k.y - other * 2. + 2. : k.y;
  vec4 a = texture(A, u); a.a = cover(u); float c = a.a, rim = 0., wide = k.y < 0. || ky > 2.5 ? 2.6 : ky > 1.5 ? 1.8 : 1.;
  // At -2 and below: the faction in the whole part, the strength of the light behind the point.
  float some = -k.y - 2., glow = some < 0. ? 1. : fract(some); vec3 line = some < 0. ? vec3(.12, 1., .55) : mix(${HOLO}[int(some)], vec3(1.), glow * glow) * glow * 1.6;
  // One dark px around everything: what keeps a unit legible on any ground. Below zero it is a line of light instead, and above one a red one: the other side.
  if (c < .95 && k.y != 0.) { vec2 d = px * wide; rim = max(max(cover(u + vec3(d.x, 0., 0.)), cover(u - vec3(d.x, 0., 0.))), max(cover(u + vec3(0., d.y, 0.)), cover(u - vec3(0., d.y, 0.)))) * min(1., abs(k.y)); }
  if (k.z > .5 && k.z < 1.5) {
    float all = max(c, rim) * f.w; if (all < .02) discard; vec3 tint = ${HOLO}[int(k.w)]; float scan = .55 + .45 * step(.5, fract(w.y * .25 - time * 1.5)), l = dot(a.rgb, vec3(.3, .6, .1));
    oA = vec4(tint * .03, all); oN = vec4(.5, .5, 1., all); oE = vec4(tint * (rim * (1. - c) * .9 + c * (.1 + l * 1.3) * scan), all); oM = vec4(0., 1., f.z / 85., all); return; }
  float edge = max(rim * .82, haze), all = max(c, edge) * f.w; if (all < .02) discard;
  float body = c / max(max(c, edge), .001); vec4 b = texture(B, u), s = texture(S, u); vec3 e = texture(E, u).rgb; e *= e * (e * .305 + .682) + .0125;
  vec2 n = (b.xy * 255. - 128.) / 127.; vec3 side = ghost * vec3(.9, .5, 1.) * haze + (k.y < 0. ? line * rim : ky > 1.5 ? SIDE[int(clamp(other, 1., 4.)) - 1] * rim * (ky - 1.2) : vec3(0.));
  oA = vec4(mix(vec3(.006, .008, .01), min(a.rgb * 1.06, 1.), body), all); oN = vec4(vec3(n, sqrt(max(0., 1. - dot(n, n)))) * .5 + .5, all); oE = vec4((e * f.y + vec3(1., .97, .9) * f.x * .9) * body + side * (1. - body), all); oM = vec4(b.b * body, s.b, (s.g * 127.5 + f.z) / 85., all);
  // Read for every px where it is read at all: how small a copy is wanted follows from the neighbors.
  if (metalOn > .5) { vec3 worn = metalOn > 1.5 ? texture(R, u).rgb : guessed(b.b, oA.rgb); if (all > .995 && body > .9) dress(worn, oA.rgb, oM.r, oN.b); }
}`;

/** Whoever is in the air, once more above water and smoke: the sun, the sky, their own lamps and a bright line around them. */
export const FLY_FS = `${HEAD}precision highp sampler2DArray; in vec3 t; in vec2 w; flat in vec4 f, k, r; uniform sampler2DArray A, B, E; ${SIDES} layout(location=0) out vec4 o; layout(location=1) out vec4 glow; ${DRESS}${SHEEN.replace('uniform float metalOn;', '')}
float cover(vec3 p) { return any(lessThan(p.xy, r.xy)) || any(greaterThan(p.xy, r.zw)) ? 0. : texture(A, p).a; }
void main() {
  vec4 a = texture(A, t); float c = cover(t), rim = 0.; vec2 d = 3.6 / vec2(textureSize(A, 0).xy);
  if (c < .95) rim = max(max(cover(t + vec3(d.x, 0., 0.)), cover(t - vec3(d.x, 0., 0.))), max(cover(t + vec3(0., d.y, 0.)), cover(t - vec3(0., d.y, 0.))));
  float all = max(c, rim); if (all < .05) discard;
  vec4 b = texture(B, t); vec2 n = (b.xy * 255. - 128.) / 127.; vec3 m = vec3(n, sqrt(max(0., 1. - dot(n, n)))), e = texture(E, t).rgb; e *= e * (e * .305 + .682) + .0125;
  vec3 s = a.rgb * (vec3(.42, .48, .6) + vec3(1.9, 1.62, 1.26) * max(dot(m, vec3(${SUN.join(',')})), 0.) + vec3(.1, .5, .95) * max(-m.y * -1., 0.) * .6) + e * f.y * 1.2 + vec3(1., .97, .9) * f.x * .5, line = k.y > 1.5 ? SIDE[int(clamp(floor(k.y * .5 + .01), 1., 4.)) - 1] * 2. : vec3(.5, 1.6, 1.15);
  if (metalOn > .5) { vec3 c2 = a.rgb; float metal = b.b, third; dress(metalOn > 1.5 ? texture(R, t).rgb : guessed(b.b, c2), c2, metal, third); Finish q = finishOf(c2, metal, third); vec3 eye = vec3(0., .5736, .8192); s += sunlit(q, m, vec3(${SUN.join(',')}), vec3(1.4, 1.2, .95), eye) * .55 * metal + mirrored(q, m, eye, vec3(.3, .4, .55), .5) * .6 * metal; }
  o = vec4(mix(line, s, c), 1.) * all; glow = vec4(mix(line * .5, e, c), 1.) * all; }`;

export const LIGHT_FS = `${HEAD}in vec2 t; uniform sampler2D A, N, E, M, Q; uniform vec4 view; uniform float lift, time; uniform int count; uniform vec4 P[${MAX_LIGHTS}]; uniform vec3 K[${MAX_LIGHTS}]; uniform vec4 wave, low, sunC, skyC, bounceC; ${SHEEN}
layout(location=0) out vec4 o; layout(location=1) out vec4 glow;
const vec3 SUN = vec3(${SUN.join(',')}), EYE = vec3(0., .5736, .8192);
vec3 shine(vec3 c, vec3 n, float m, vec3 l, vec3 k) { vec3 h = normalize(l + EYE); float d = max(dot(n, l), 0.), s = pow(max(dot(n, h), 0.), mix(14., 58., m)) * mix(.05, 1.25, m); return k * (c * d * mix(1., .62, m) + mix(vec3(.5), c * 2.3 + .015, m) * s * step(.001, d)); }
void main() {
  vec4 a = texture(A, t), e4 = texture(E, t), q = texture(M, t); vec3 c = a.rgb, e = e4.rgb, n = normalize(texture(N, t).xyz * 2. - 1.); float solid = a.a, wet = e4.a * (1. - solid), m = q.r, z = q.b * 85.; vec3 p = vec3(view.xy + vec2(t.x, 1. - t.y) * view.zw, z); vec2 at = p.xy; p.y += z * lift;
  vec3 s = vec3(0.); Finish f_ = Finish(vec3(0.), vec3(0.), 1., 3., 0., 0.); bool own = false;
  if (metalOn > .5) { vec3 raw = texture(N, t).xyz; own = solid > .9 && raw.z < .497; if (own) { n.xy = raw.xy * 2. - 1.; n = normalize(vec3(n.xy, sqrt(max(.002, 1. - dot(n.xy, n.xy))))); f_ = finishOf(c, m, raw.z); } }
  if (own) {
    // Clouds go by in the metal, slowly, in broad slanting strokes; on smaller devices the sky is empty.
    float cloud = metalOn > 1.5 ? smoothstep(.28, .72, textureLod(Q, vec2(dot(at, vec2(.0062, .0040)), dot(at, vec2(-.0009, .0014))) + n.xy * .07 + vec2(time * .0022, time * .0009), 1.).r) : .5;
    s = f_.body * mix(.58, 1.12, n.z) * mix(vec3(.13, .12, .13), mix(vec3(.25, .31, .41), skyC.rgb, .35), n.z * .5 + .5) + mirrored(f_, n, EYE, skyC.rgb, cloud) + sunlit(f_, n, SUN, mix(vec3(1.72, 1.46, 1.12), sunC.rgb * .74, .45), EYE) * q.g;
  } else if (solid > .004) {
    vec3 r = reflect(-EYE, n), sky = mix(vec3(.10, .085, .07), vec3(.32, .42, .55), smoothstep(-.35, .85, r.z));
    s = c * mix(vec3(.13, .12, .13), mix(vec3(.25, .31, .41), skyC.rgb, .35), n.z * .5 + .5) * (1. - .5 * m) + (c * 1.5 + .008) * sky * m + shine(c, n, m, SUN, mix(vec3(1.72, 1.46, 1.12), sunC.rgb * .74, .45)) * q.g;
  }
  if (solid < .996) {
    // The ground: warm light only where something stands up into it, a calm one on the plain, and the colour of the sky in every shadow.
    float level = smoothstep(.93, .992, n.z) * mix(1., .55, smoothstep(9., 24., z)), direct = max(dot(n, low.xyz), 0.) * q.g;
    vec3 g = c * (skyC.rgb * (.62 + .42 * n.z) + bounceC.rgb * max(n.y, 0.) * smoothstep(44., 0., z)) + c * mix(sunC.rgb, mix(vec3(dot(sunC.rgb, vec3(.3, .59, .11))), sunC.rgb, .55) * .60, level) * direct;
    // A soaked bank holds the sky in broken patches, never as one sheet.
    if (metalOn > 1.5 && m > .02 && wave.w <= 0.) { float patch_ = smoothstep(.30, .72, textureLod(Q, at * vec2(.0022, .0050), 1.).b); g += m * (1. - wet) * (.4 + .6 * patch_) * skyC.rgb * .13; }
    s = mix(mix(g, c * (.66 + .34 * q.g), wet), s, solid);
  }
  float bands = 0.; if (wet > .01) bands = smoothstep(.42, .66, texture(Q, (at - vec2(0., time * 9.)) * vec2(.0031, .0290) - vec2(time * .0038, .37)).g);
  for (int i = 0; i < count; i++) { vec3 d = P[i].xyz - p; float l = length(d), f = max(0., 1. - l / P[i].w); if (f > 0.) { s += (own ? glint(f_, n, d / l, K[i], EYE) : shine(c, n, m, d / l, K[i])) * f * f * q.a * (1. - .7 * wet); if (wet > .01) s += K[i] * wet * bands * f * exp(-d.x * d.x / (90. + 5. * max(0., -d.y))) * smoothstep(12., -10., d.y) * .16; } }
  if (wave.w > 0.) { vec2 d = p.xy - wave.xy; float l0 = max(length(d), 1.); vec3 l = vec3(d / l0 * (wave.z - l0), 12. - z * .5); float l1 = length(l), f = max(0., 1. - l1 / 95.); s += shine(c, n, m, l / l1, vec3(.3, 3.6, 3.3)) * f * f * wave.w; }
  vec3 g = e * 1.25; o = vec4(s * (1. - .8 * min(1., max(e.r, max(e.g, e.b)))) + g, 1.); glow = vec4(g, 1.);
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
/** Lays what stands on the shore into the water, bends the picture along the wave, adds the bloom, draws the veil over what is not in sight, and brings it all into the range of a display (ACES fit after Narkowicz). */
export const FINAL_FS = `${HEAD}in vec2 t; uniform sampler2D T, G, A, E, V, Q; uniform vec4 view, wave, darkC, brightC, river; uniform vec2 world; uniform float bend, time, veil; out vec4 o; ${SMOOTH}
float wetAt(vec2 u) { return texture(E, u).a * (1. - texture(A, u).a); }
void main() {
  vec2 u = t; if (wave.w * bend > 0.) { vec2 d = view.xy + vec2(t.x, 1. - t.y) * view.zw - wave.xy; float r = length(d), w = exp(-pow((r - wave.z) / 13., 2.)) * wave.w * bend; vec2 k = d / max(r, 1.) * w * 7.; u -= vec2(k.x, -k.y) / view.zw; }
  vec2 p = view.xy + vec2(t.x, 1. - t.y) * view.zw; vec3 c = texture(T, u).rgb; float wet = wetAt(u);
  if (wet > .02) {
    // Up the picture, until there is land: its light comes back in strokes that lie across.
    float row = texture(Q, (p - vec2(0., time * 9.)) * vec2(.0031, .0290) - vec2(time * .0038, .37)).g, sway = (texture(Q, p * vec2(.0036, .024) + vec2(time * .0055, -time * .009)).r - .5) * mix(5., 15., river.x); vec3 sum = vec3(0.); float all = 0.;
    for (int i = 1; i <= 8; i++) { float k = float(i) * 8.5; vec2 v = u + vec2(sway * (.25 + k * .012), k) / view.zw; if (v.y > 1.) break; float land = 1. - wetAt(v), w = land * exp(-k * .024); vec3 seen = texture(T, v).rgb; sum += seen * min(1., mix(.42, 1.1, river.x) / max(max(seen.r, max(seen.g, seen.b)), .001)) * w; all += w; }
    float near = 1. - exp(-all * .75); c = mix(c, sum / max(all, .001) * vec3(.62, .74, .80), wet * near * mix(.30, .82, smoothstep(.34, .60, row)) * mix(.55, 1., river.x));
  }
  c += texture(G, u).rgb * .22; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  float l = dot(c, vec3(.3, .59, .11)); c *= mix(darkC.rgb, brightC.rgb, smoothstep(.10, .62, l));
  if (veil > .5) {
    // What is remembered is a cool, faded picture; what was never seen is night. Between them the colour runs like ink on wet paper.
    vec4 q = texture(Q, p / 420.), q2 = texture(Q, p / 133. + .4); float rag = (q.r - .5) * .16 + (q2.g - .5) * .10, v = min(smoothly(V, p / world, world / ${real(TILE)}).r, smoothly(V, (p + (textureLod(Q, p / 420., 3.5).gb - .5) * 210. + (textureLod(Q, p / 133., 2.5).rb - .5) * 34.) / world, world / ${real(TILE)}).r), gone = smoothstep(.10, .40, v + rag * .5 * smoothstep(0., .1, v)), night = (1. - texture(A, u).a) * smoothstep(.58, .96, v + rag * .5 * smoothstep(.5, .6, v) * smoothstep(1., .92, v));
    l = dot(c, vec3(.3, .59, .11)); c = mix(c, mix(vec3(l), c, .42) * vec3(.42, .47, .60) + vec3(.006, .008, .016), gone);
    c = mix(c, vec3(.027, .032, .050) + vec3(.022, .027, .040) * (texture(Q, p / 1900. + vec2(time * .0009, 0.)).r - .4), night);
  }
  vec2 v = t - .5; o = vec4(c * (1. - dot(v, v) * .28) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.);
}`;
