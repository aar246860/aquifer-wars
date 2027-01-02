import { quality } from '../quality';
import { TILE, WORLD_W } from '../../engine/constants';
import { INKS, PROP, RES, type Land, type Prop } from './land';
import { HEAD, NOISE, FULL_VS } from './shaders';

/**
 * Paints the ground of a map once, on the graphics card. First the lie of the land as a height for every place, then what people have
 * built on it, then the picture: every px looks down a slanted ray and finds the first thing in its way, so that rock has faces and not
 * only an outline. Colour goes down in dabs; how far the sun gets, the slope and the way to the water go with it for the light of the match.
 */

/** Px of the painting per px of the world, where the card allows it. */
const FINE = 1.5;
/** Rows that are painted in one go: a slow card must never be busy for long. */
const BAND = 192;
/** Towards the low sun, for the ground only: a little further west than for the units, so that it grazes the southern faces. */
export const LOW = [-0.76, -0.4, 0.51] as const;
/** Highest thing on the map, px. The height in the painting is a share of `TALL`. */
const PEAK = 56;
export const TALL = 85;

/** `own`: every map has noise of its own, and a kind of plain: damp silt, dust that the wind has combed, or scree (0-1 each). */
const COMMON = `${HEAD}uniform vec2 world; uniform vec4 own; ${NOISE}
float noiseOwn(vec2 p) { return noise(p + own.x); }
float fbmOwn(vec2 p) { return fbm(p + own.x); }
float hashOwn(vec2 p) { return hash(p + own.x); }
#define noise noiseOwn
#define fbm fbmOwn
#define hash hashOwn
/** Noise with straight flanks: what it bends gets corners, as broken stone has. */
float kink(vec2 p) { vec2 i = floor(p), f = p - i; return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
/** Way to the next split in a net of dry mud. */
float net(vec2 p) { vec2 i = floor(p), f = p - i; float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), o = g + .15 + .7 * vec2(hash(i + g + 3.), hash(i + g + 41.)) - f; float d = length(o); if (d < a) { b = a; a = d; } else b = min(b, d); } return b - a; }
vec2 bump(vec2 p) { return vec2(noise(p), noise(p + 57.3)) - .5; }
vec2 roll(vec2 p) { return vec2(fbm(p), fbm(p + 31.7)) - .47; }
`;

const HEIGHT_FS = `${COMMON}in vec2 t; layout(location=0) out vec4 oH; layout(location=1) out vec4 oK; uniform sampler2D F; uniform vec2 strike;
/** Long, nearly straight splits across the beds, each with an end. */
float joints(vec2 w) { float x = w.x / 47. + (kink(w * .045) - .5) * .55, i = floor(x), own = hash(vec2(i, 17.)), at = abs(fract(x) - .5 - (own - .5) * .5) * 47.; return smoothstep(.7 + 1.5 * kink(w * .09), .2, at) * smoothstep(.50, .66, noise(vec2(w.y * .021 + own * 40., i * 3.1))) * step(.35, own); }
vec4 field(vec2 p) { return texture(F, p / world); }
void main() {
  vec2 p = t * world, far = roll(p * .017), near = bump(p * .075), tiny = bump(p * .21);
  float h = (fbm(p * .012) - .47) * 7. + (noise(p * .11) - .5) * .9, crack = 0., pool = -64.;
  // Clay has sunk a little.
  vec4 soft = field(p + far * 46. + near * 9.); float dc = soft.y, kc = smoothstep(-9., 9., dc + (noise(p * .045) - .5) * 18. + (noise(p * .16) - .5) * 5.);
  h = mix(h, h * .55 - 2.4 * smoothstep(0., 26., dc), kc);
  // Dust lies in long low waves where the wind has combed it.
  h += (noise(vec2(p.x * .010 + p.y * .003, p.y * .105 - p.x * .034) + far * 1.5) - .5) * 1.5 * own.z * (1. - kc);
  // The fault: long blocks that have slipped against each other and lean the same way.
  float df = soft.z, kf = smoothstep(-5., 7., df + (noise(p * .038) - .5) * 30. + (noise(p * .13) - .5) * 5.);
  if (kf > .001) {
    vec2 c = vec2(-strike.y, strike.x), q = p + (vec2(kink(p * .017 + 5.), kink(p * .017 + 45.)) - .5) * 66. + (vec2(kink(p * .06), kink(p * .06 + 9.)) - .5) * 11. + (vec2(kink(p * .115 + 3.), kink(p * .115 + 19.)) - .5) * 5.; float v = dot(q, strike), u = dot(q, c), part = floor(v / 210. + .5 * hash(vec2(floor(u / 92.), 3.))); u += hash(vec2(part, 7.)) * 60.;
    float s = fract(u / 92.), line = floor(u / 92.), here = .16 + .95 * smoothstep(.42, .62, noise(vec2(v * .0058 + line * 7.3, line * 3.1))), next = .16 + .95 * smoothstep(.42, .62, noise(vec2(v * .0058 + (line + 1.) * 7.3, (line + 1.) * 3.1))), chip = .35 + .8 * kink(q * .10), deep = smoothstep(.052 * chip, .0, s) * here + smoothstep(1. - .034 * chip, 1., s) * next, side = abs(fract(v / 210. + .5 * hash(vec2(floor(dot(q, c) / 92.), 3.))) - .5) * 210., split = smoothstep(101.5, 104.5, side);
    float fine = max(joints(vec2(v * 1.25 + hash(vec2(part, 5.)) * 80., u)), joints(vec2(u * 1.6 + 30., v)) * .8);
    crack = max(max(deep, split * .42 * smoothstep(.3, .6, noise(q * .03))), fine * .30) * kf;
    float block = mix(mix(-6., 6.5, s) * here, -6. * next, smoothstep(1. - .10 * chip, 1., s)); h = mix(h, block + h * .4, kf) - crack * (.8 + 3.4 * smoothstep(.35, .7, kink(q * .055 + 20.)));
    // Water stands where the blocks are lowest.
    pool = min(min((.27 + (noise(p * .035) - .5) * .30 - s) * 92., (fbm(vec2(v * .0105, floor(u / 92.) * 3.7) + 2.) - .545) * 260.), min((df - 14.) * .8, s * 92. - 3.)); h = mix(h, min(h, -5.), smoothstep(-7., 0., pool)); crack *= 1. - .8 * smoothstep(-4., 2., pool);
  }
  // The river has cut its bed into the plain.
  vec2 w = p + far * 20. + near * 5. + tiny * 2.; float dw = field(w).w; float cut_ = dw + (noise(p * .06 + 12.) - .5) * 9.; h -= 4.2 * smoothstep(-13., mix(-9.5, 1., smoothstep(.35, .65, noise(p * .021 + 6.))), cut_) * (1. - kf) * step(-60., dw) + 2.6 * smoothstep(-24., 4., dw) + 13. * smoothstep(0., 46., dw);
  float water = max(dw, pool);
  // Rock: steep to the south, a slope to the north that the eye does not lose sight of anything behind.
  vec2 r = p + far * 19. + near * 9. + tiny * 3.5; float d = field(r).x, cap = mix(33., 47., noise(p * .013 + 5.)), kr = smoothstep(-1.5, 1.5, d);
  h += 2. * smoothstep(-13., 0., d) * smoothstep(.35, .75, noise(p * .16)) * (1. - kr);
  if (d > -2.) {
    float back = 64., was = d; for (int i = 1; i <= 16; i++) { float s = float(i) * 4., a = field(r - vec2(0., s)).x; if (a < 0.) { back = s - 4. + 4. * was / max(was - a, .01); break; } was = a; }
    float up = clamp(min((d + 1.) / 11., back / (cap * 1.02)), 0., 1.), k = up * 3. + (noise(p * .045 + 8.) - .5) * .7, ledge = clamp((floor(k) + smoothstep(.0, .62, fract(k))) / 3., 0., 1.);
    vec2 a_ = strike, b_ = vec2(-strike.y, strike.x), w_ = vec2(dot(p + far * 40., a_), dot(p + far * 40., b_)); float worn = noise(w_ * vec2(.013, .062)) * .6 + noise(w_ * vec2(.031, .15) + 7.) * .28 + noise(w_ * vec2(.09, .33)) * .12, joint = joints(w_);
    float top = cap * mix(up, ledge, .8) + ((fbm(p * .014 + 4.) - .47) * 15. + (worn - .5) * 6.5 - joint * 2.6) * up;
    h = mix(h, max(h, top), kr); water = mix(water, -64., kr);
  }
  oH = vec4(h, water, 0., 1.); oK = vec4(kr, kc * (1. - kr), kf * (1. - kr), crack * (1. - kr));
}`;

const PROP_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; layout(location=2) in vec4 how; uniform vec2 world; out vec2 l, p; flat out vec4 s, k;
void main() { l = (q * 2. - 1.) * (at.zw + 3.); float c = cos(how.x), n = sin(how.x); p = at.xy + vec2(c * l.x - n * l.y, n * l.x + c * l.y); s = at; k = how; gl_Position = vec4(p / world * 2. - 1., 0., 1.); }`;
const PROP_FS = `${HEAD}in vec2 l, p; flat in vec4 s, k; layout(location=0) out vec4 o; uniform float paint; uniform vec3 dirt; ${NOISE}
float box(vec2 q, vec2 b) { vec2 d = abs(q) - b; return max(d.x, d.y); }
void main() {
  vec2 b = s.zw; float kind = k.y, seed = k.z, high = k.w, h = 0., grit = noise(p * .9), blot = noise(p * .11 + seed); vec3 c = vec3(.1);
  if (kind < .5) {
    // Bridge: heads of old masonry, half buried; between them planks on iron beams, or, on the second one, slabs of concrete with plates over the worst holes.
    float e = b.y - abs(l.y), end = b.x - abs(l.x), rag = noise(l * .10 + seed * 9.), dust = smoothstep(30., 2., end + (rag - .5) * 26.); if (end < rag * 9. - 1. || e < -2.5) discard;
    float track = smoothstep(.80, .25, abs(l.y) / b.y + (noise(l * .05 + 3.) - .5) * .35);
    if (end < 17. + 3. * step(.5, rag)) {
      vec2 g = vec2(9.5, 14.); float row = floor((b.x - abs(l.x)) / g.x); vec2 q = vec2(end, l.y + row * 6. + 200.), i = floor(q / g), f = (.5 - abs(fract(q / g) - .5)) * g; float m = hash(i + seed * 5. + sign(l.x) * 3.); if (e < m * 3. - 2.) discard;
      float seam = smoothstep(1.7, .3, min(f.x, f.y)); h = high - 1. + m * 1.4 - seam * 1.6; c = mix(vec3(.105, .098, .095), vec3(.165, .145, .122), m) * (.7 + .5 * grit) * (1. - .45 * seam);
    } else if (seed > .5) {
      float n = floor((l.x + 300.) / 47.), f = mod(l.x + 300., 47.), m = hash(vec2(n, 4.)), chip = noise(l * .16 + 20.) * 5.; if (e < chip - 3.) discard;
      float seam = smoothstep(1.8, .5, min(f, 47. - f)), split = smoothstep(1.5, .3, abs(l.y - (hash(vec2(n, 21.)) - .5) * b.y * 1.3 - (noise(vec2(l.x * .13, n * 5.)) - .5) * 22. - (noise(vec2(l.x * .5, n)) - .5) * 5.)) * step(.35, hash(vec2(n, 33.))) * smoothstep(.25, .5, noise(vec2(l.x * .09, n + 60.))); h = high + (m - .5) * 1.4 - seam * 1.6 - split * .3 - smoothstep(4., 0., e - chip * .5) * 3.;
      c = vec3(.128, .122, .118) * (.78 + .3 * m + .25 * (grit - .5) + .3 * (blot - .5)) * (1. - .6 * seam) * (1. - .45 * split);
      vec2 y = vec2(f - 23.5, l.y - (m - .5) * b.y); float lie = (m - .75) * 1.1; y = vec2(y.x * cos(lie) - y.y * sin(lie), y.x * sin(lie) + y.y * cos(lie)) + (grit - .5) * 1.2; if (m > .55 && abs(y.x) < 15. && abs(y.y) < 13.) { h = high + 1.6; float rim = smoothstep(1.6, .4, min(15. - abs(y.x), 13. - abs(y.y))); c = mix(vec3(.080, .074, .072), vec3(.115, .070, .050), blot) * (.75 + .4 * grit) * (1. + .3 * rim); }
    } else {
      float x = (l.x + 300.) / 11.5, n = floor(x), lo = (hash(vec2(n, 1.)) - .5) * .4, hi = 1. + (hash(vec2(n + 1., 1.)) - .5) * .4, f = x - n; if (f < lo) { n -= 1.; f += 1.; lo = (hash(vec2(n, 1.)) - .5) * .4; hi = 1. + (hash(vec2(n + 1., 1.)) - .5) * .4; } else if (f > hi) { n += 1.; f -= 1.; lo = (hash(vec2(n, 1.)) - .5) * .4; hi = 1. + (hash(vec2(n + 1., 1.)) - .5) * .4; }
      float m = hash(vec2(n, 6.)), gap = smoothstep(.085, .02, min(f - lo, hi - f)); if (e < m * 5. - 2.5) discard;
      h = high + (m - .5) * .8 - gap * 1.0; float grain = noise(vec2(l.x * .8, l.y * .05 + m * 40.)); c = mix(vec3(.098, .082, .070), vec3(.138, .112, .091), m) * (.78 + .4 * grain) * (1. - .42 * gap); c = mix(c, vec3(.075, .080, .062), smoothstep(.55, .85, blot) * .45);
      float away_ = step(.86, m) * smoothstep(1.5, 0., abs(l.y - (hash(vec2(n, 8.)) - .5) * b.y) - 13. - 6. * grit); if (away_ > 0. && track < .75) { h -= 7. * away_; c = mix(c, vec3(.012, .016, .020), away_ * .9); }
      float rail = abs(e - 6.); if (rail < 3.) { h = high + 1. + 2.6 * sqrt(max(0., 1. - rail * rail / 9.)); c = mix(vec3(.070, .068, .070), vec3(.125, .066, .040), smoothstep(.35, .85, blot + grit * .3)); }
    }
    c = mix(c, dirt * (.85 + .3 * grit), clamp(dust * .92 + track * .22, 0., .95)); h = mix(h, 3., dust * smoothstep(16., 0., end));
  } else if (kind < 1.5) {
    // Dyke of dressed stone: courses of blocks, the outer ones gone.
    vec2 g = vec2(17., 9.); float row = floor((l.y + b.y) / g.y); vec2 q = vec2(l.x + b.x + row * 8.5, l.y + b.y), i = floor(q / g), f = abs(fract(q / g) - .5) * g; float own = hash(i + seed), out_ = (l.x * sign(k.x + .0001) + b.x) / (2. * b.x);
    if (box(l, b) > (noise(p * .3) - .5) * 3. || own < .12 + .3 * smoothstep(.55, 1., abs(l.x) / b.x)) discard;
    float seam = smoothstep(1.6, .4, min(g.x * .5 - f.x, g.y * .5 - f.y)); float sink = smoothstep(.35, 1.05, out_ + (own - .5) * .5); h = high * (.55 + .6 * own) * (1. - .85 * sink) - seam * 3.; c = mix(vec3(.13, .125, .125), vec3(.20, .165, .125), own) * (.65 + .5 * grit) * (1. - .6 * seam); c = mix(c, vec3(.040, .060, .042), smoothstep(.40, .7, blot + sink * .3) * .7); c *= mix(.42, 1., smoothstep(1., 5.5, h)); c = mix(c, vec3(.012, .045, .048), sink * .75);
  } else if (kind < 2.5) {
    // Wall of old concrete, cast in panels, its crown broken away.
    if (box(l, b) > (noise(vec2(l.x * .13, seed + 3.)) - .55) * 9. * step(0., l.y) - (noise(vec2(l.y * .3, seed)) * 7. * smoothstep(12., 2., b.x - abs(l.x)))) discard;
    float n = floor((l.x + b.x) / 26.), f = mod(l.x + b.x, 26.), bite = noise(vec2(l.x * .045, seed)) * .75 + noise(vec2(l.x * .16, seed + 5.)) * .25; h = high * mix(1., .30, smoothstep(.52, .60, bite) * (.4 + .6 * noise(vec2(l.x * .35, seed + 9.)))) * smoothstep(0., 9., b.x - abs(l.x) + 3.) - smoothstep(1.1, .3, min(f, 26. - f)) * 3.;
    c = vec3(.23, .215, .205) * (.72 + .3 * hash(vec2(n, seed)) + .2 * grit); c = mix(c, vec3(.2, .085, .04), smoothstep(.62, .8, noise(vec2(l.x * .22, seed + 11.))) * .7);
  } else if (kind < 3.5) {
    // Housing of a gauge that nobody reads any more: a pad, a rusted casing, a cap with a hinge.
    float r = length(l); if (box(l, b * .95) > 0.) discard; h = 2.5; c = vec3(.2, .19, .18) * (.7 + .4 * grit);
    if (fract(seed * 7.3) > .55) {
      // A hut of sheet iron with its lid open.
      vec2 y = abs(l) - vec2(6.5, 5.); if (max(y.x, y.y) < 0.) { h = high * .55 + l.x * .35; c = mix(vec3(.16, .085, .05), vec3(.10, .115, .12), smoothstep(.35, .7, blot + grit * .25)) * (.8 + .3 * step(.5, fract(l.x * .28))); if (l.y < -2. && abs(l.x) < 4.) { h += 5.; c *= 1.25; } }
    } else if (r < 5.6) { h = high; c = mix(vec3(.24, .09, .035), vec3(.11, .12, .13), smoothstep(.4, .7, blot + grit * .25)); if (r > 4.3) c *= .55; if (r < 1.6) { h += 2.; c = vec3(.4, .27, .08); } }
  } else {
    // A length of pipe, eaten through.
    if (box(l, b) > 0. || noise(vec2(l.x * .08, seed)) < .22) discard; float j = abs(mod(l.x, 18.) - 9.); h = (j < 1.6 ? 1.5 : 0.) + high * sqrt(max(0., 1. - pow(l.y / b.y, 2.))); c = mix(vec3(.23, .085, .035), vec3(.1, .095, .1), smoothstep(.35, .7, blot + grit * .3));
  }
  o = paint > .5 ? vec4(c, 1.) : vec4(h, -64., 0., 1.);
}`;

const PICTURE_FS = `${COMMON}in vec2 t; layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; uniform sampler2D F, H, K, P; uniform vec4 ink[${INKS.length}]; uniform float size;
${INKS.map((n, i) => `#define ${n} ink[${i}].rgb`).join('\n')}
float high(vec2 p) { return texture(H, p / world).r; }
/** One layer of dabs: the uppermost one here. Gives its middle, its number and the way across it, -1 to 1. */
vec2 dab(vec2 p, vec2 s, float a, float seed, out float id, out float across) {
  float c = cos(a), n = sin(a); mat2 m = mat2(c, -n, n, c); vec2 q = m * p / s, i = floor(q), best = q; float top = -1.; id = 0.; across = 0.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec2 g = i + vec2(x, y), o = vec2(hash(g + seed), hash(g * 1.3 + seed + 7.)), d = q - g - o; float z = hash(g + seed + 3.), lean = (z - .5) * 1.1; d.y += d.x * lean; float rag = (noise(vec2(d.y * 7. + z * 40., seed)) - .5) * .5;
    if (z > top && abs(d.x) < .95 + rag && abs(d.y) < .78 - .3 * d.x * d.x) { top = z; id = fract(z * 91.7); best = g + o; across = d.y / .78; }
  }
  return (best * s) * m;
}
float tone(vec2 p) { return fbm(p * vec2(.0085, mix(.0085, .015, own.z)) + 3.) * .62 + fbm(p * .031 + 40.) * .38; }
void look(vec2 e, out vec4 oA, out vec4 oB) {
  vec2 p = e; float h = high(e), reach = ${(PEAK * 0.7002).toFixed(2)};
  // The first thing in the way of the eye, from the front to the back.
  {
    float hit = 0., miss = reach; for (int i = 0; i < 30; i++) { float s = reach * (1. - float(i) / 30.); if (high(e + vec2(0., s)) * .7002 >= s) { hit = s; break; } miss = s; }
    if (hit > 0.) { for (int i = 0; i < 5; i++) { float s = (hit + miss) * .5; if (high(e + vec2(0., s)) * .7002 >= s) hit = s; else miss = s; } p.y += hit; h = high(p); }
  }
  vec4 hw = texture(H, p / world), k = texture(K, p / world), man = texture(P, (p - vec2(0., 1.4)) / world); float water = hw.g;
  vec2 g = vec2(high(p + vec2(1., 0.)) - high(p - vec2(1., 0.)), high(p + vec2(0., 1.)) - high(p - vec2(0., 1.))) * .5; float steep = length(g);
  vec3 n = normalize(vec3(-g, 1.)); float face = smoothstep(.55, 1.5, steep) * max(k.r, step(.5, man.a));
  // Folds and ridges: how far this place stands out from what is around it.
  float open = 0., shut = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .3; vec2 d = vec2(cos(a), sin(a)); float x = high(p + d * 5.) - h, y = high(p + d * 14.) - h; shut += max(0., x / 5. - .15) + max(0., y / 14. - .1); open += max(0., -x); }
  shut = shut / 8.; float ridge = smoothstep(4., 14., open) * smoothstep(12., 26., h);

  // --- the plain: three values, close together, in broad strokes
  float id, ac, id2, ac2; vec2 m = dab(e, mix(mix(vec2(61., 19.), vec2(96., 15.), own.z), vec2(34., 21.), own.w), mix(mix(-.32, .30, own.z), -.62, own.w), 1., id, ac), m2 = dab(e, vec2(21., 7.5), -.18, 5., id2, ac2);
  float v = mix(tone(e), mix(tone(m), tone(m2), .5), .62) + (id2 - .5) * .03, fine = noise(e * .8), grain = hash(floor(e * size));
  vec3 c = mix(mix(walkDark, walk, .38), walk, smoothstep(.32, .52, v)); c = mix(c, walkWarm, smoothstep(.50, .68, v) * .75);
  c = mix(c, moss, smoothstep(.56, .72, fbm(m2 * .014 + 80.)) * .35); c *= 1. + (id - .5) * .05 + ac * .02 + (fine - .5) * .09;
  // Silt: flats that were wet not long ago, darker and a little greener.
  if (own.y > 0.) { float f = fbm(p * .0066 + 70.) + (noise(p * .05) - .5) * .05, near_ = smoothstep(-190., -30., water); c = mix(c, c * vec3(.70, .80, .84), own.y * max(smoothstep(.51, .57, f) * .8, near_ * .55)); }
  // Scree: small broken stones, thick in some places and none in others.
  if (own.w > 0.) { float where = smoothstep(.47, .62, fbm(p * .010 + 33.)) * (1. - k.b) * (1. - k.g); for (int j = 0; j < 2; j++) { vec2 u = e / (j == 0 ? 7. : 4.6) + float(j) * 17., i = floor(u); float z = hash(i + 11.); if (z < where * .62) { vec2 o = u - i - .25 - .5 * vec2(hash(i + 5.), hash(i + 8.)); float a = z * 40., d = max(abs(cos(a) * o.x + sin(a) * o.y) * 1.2, abs(cos(a) * o.y - sin(a) * o.x) * 1.9), top = smoothstep(.34, .22, d); c = mix(c, c * .72, smoothstep(.50, .30, d)); c = mix(c, mix(walk, rock, .35) * (.8 + .5 * hash(i + 2.)), top * .75); } } }
  // A few pebbles, never as large as anything that moves.
  vec2 pc = floor(e / 13.), po = pc + .2 + .6 * vec2(hash(pc + 4.), hash(pc + 9.)); float pr = hash(pc + 21.), pd = length((e / 13. - po) * vec2(1., 1.35)) * 13.; if (pr > mix(1.02, .74 + .12 * own.z, smoothstep(.52, .74, fbm(e * .011 + 90.))) && k.r < .2) { float r = 1. + 1.5 * fract(pr * 17.) * fract(pr * 17.); c = mix(c, c * .55, smoothstep(r + 1.4, r - .3, length((e / 13. - po) * 13. - vec2(.9, 1.)))); c = mix(c, mix(walk, rock, fract(pr * 31.) * .6), smoothstep(r + .4, r - .4, pd)); }

  // --- clay: damp and dark towards the middle, old shores around it
  if (k.g > .002) {
    float dc = texture(F, p / world).g + (noise(p * .02) - .5) * 26., q = fbm(m2 * .022 + 7.); vec3 y = mix(clay, clayDark, clamp(smoothstep(4., 74., dc) * .75 + (q - .5) * .9, 0., 1.)) * (1. + (id2 - .5) * .10 + ac2 * .04 + (fine - .5) * .06);
    // Dry mud: a fine net of splits, only here and there, and a pale crust along the rim.
    float where = smoothstep(.44, .62, fbm(p * .013 + 51.)) * smoothstep(6., 30., dc), d = net((p + (vec2(kink(p * .11), kink(p * .11 + 7.)) - .5) * 6.) / 19.); y *= 1. - .30 * smoothstep(.10, .02, d) * where; y *= 1. + .10 * smoothstep(.12, .3, d) * where; y = mix(y, mix(y, walkWarm, .6) * 1.06, smoothstep(26., 2., dc) * .30 * noise(p * .06 + 3.));
    c = mix(c, y, k.g * smoothstep(-.15, .25, k.g - .55 + (q - .3) * 1.1 + (id2 - .5) * .25 + smoothstep(0., 34., dc) * .7));
  }
  // --- fault: grey blocks, dark joints with rust along them
  if (k.b > .002) {
    vec3 y = mix(faultDark, fault, smoothstep(.3, .62, fbm(m2 * .017 + 13.) + (h + 2.) * .012)) * (1. + (id2 - .5) * .08 + ac2 * .03 + (fine - .5) * .1); y = mix(y, rust, smoothstep(.58, .8, fbm(p * .019 + 60.)) * .16); y = mix(y, faultDark * .42, k.a * .85); c = mix(c, y, k.b);
  }
  // --- rock: layers one above the other, streaks of rain down the face, a worn crown
  if (k.r > .002) {
    float z = h + (fbm(vec2(p.x * .012, 3.)) - .47) * 26. + (noise(p * .07) - .5) * 4., l = z / 7.5, i = floor(l), f = fract(l), own = hash(vec2(i, 5.)), band = smoothstep(.0, .16, f) * smoothstep(1., .82, f);
    vec3 y = mix(rock, rockWarm, smoothstep(.35, .8, own + (noise(vec2(p.x * .05, z * .4)) - .5) * .5)); y = mix(y, rust, step(.78, own) * .65); y *= .62 + .42 * band + .16 * (own - .5);
    float rain = noise(vec2(p.x * .21, z * .025)) * .6 + noise(vec2(p.x * .55, z * .05)) * .4; y *= 1. - .42 * smoothstep(.52, .78, rain); y = mix(y, rockDark, smoothstep(22., 0., h) * .5); y *= .9 + .2 * noise(vec2(p.x * .7, z * .5));
    float cs = fbm(m2 * .02 + 21.); vec3 u = mix(mix(rockDark, crown, .35), crown, smoothstep(.30, .6, cs + (id2 - .5) * .22)); u = mix(u, moss, smoothstep(.52, .7, fbm(m * .013 + 5.)) * .5); u *= 1. + ac2 * .05 + (fine - .5) * .12;
    y = mix(u, y, smoothstep(.35, 1.1, steep)); y = mix(y, y * 1.28 + rockWarm * .12, ridge); c = mix(c, y, k.r);
  }
  // Rubble and blown sand at the foot of the rock.
  float foot = smoothstep(-22., -1., texture(F, p / world).r + (noise(p * .08) - .5) * 18.) * (1. - k.r); c = mix(c, mix(rockDark, rock, noise(p * .4)) * .72, foot * (.10 + .75 * smoothstep(.56, .70, noise(p * .27 + 8.))));

  // --- the shore: every place where the water has stood is darker, the lowest the most
  if (water > -62.) {
    float wob = water + (noise(p * .045) - .5) * 9., damp = smoothstep(-34., -2., wob), l = fract(wob / 9.); vec3 y = mix(c, silt * .62, (1. - .75 * k.b) * smoothstep(-24., -12., wob) * .30 * (.4 + .7 * noise(p * .06 + 4.))); y *= mix(1., .36, smoothstep(-19., -3., wob)); y *= 1. - .16 * smoothstep(.18, .0, l) * damp * step(wob, -2.);
    vec3 under = mix(mix(silt, bed, .45 + .4 * k.b) * mix(.66, .42, k.b), bed * .9, smoothstep(2., 26., wob + (id2 - .5) * 9.)) * (.8 + .35 * noise(p * .13) + .2 * (id2 - .5)); c = mix(y, under, smoothstep(-2., 2.5, water));
  }
  // Where a block broke off its edge is in chips: some of them face the sun, most do not.
  float torn = k.b * smoothstep(.10, .45, steep); c = mix(c, faultDark * mix(.55, 1.25, smoothstep(.40, .62, kink(p * .052 + 70.) * .7 + noise(p * .3) * .3)), torn * .85);
  c *= 1. / (1. + shut * mix(1.15, .9, face)); if (man.a > .5) c = man.rgb * (.85 + .3 * fine) * mix(1., (.62 + .5 * noise(vec2(p.x * .33, h * .06))) * mix(.62, 1.05, smoothstep(2., 20., h)), face) / (1. + shut * .55);

  // How much of the sun gets here: along its ray, with an edge that grows softer the further away the thing is that stands in it.
  vec2 way = normalize(vec2(${LOW[0]}, ${LOW[1]})); float rise = ${(LOW[2] / Math.hypot(LOW[0], LOW[1])).toFixed(4)}, sun = 1.; for (int i = 1; i <= 44; i++) { float s = float(i) * 2., over = high(p + way * s) - h - s * rise - .8; if (over > 0.) sun = min(sun, 1. - over / (1. + s * .085)); if (sun <= 0.) break; }
  sun = clamp(sun, 0., 1.); sun = sun * sun * (3. - 2. * sun);
  // Strokes and grain in the relief itself.
  n.xy += vec2(ac2 * .1, ac2) * .05 * (1. - face) + bump(e * .7) * mix(.10, .34, face * (1. - .7 * step(.5, man.a))); n = normalize(n);
  // A few steps of tone, broken by a fixed pattern: the grain of a print, not of a screen.
  float mesh = fract(52.9829189 * fract(dot(floor(e * size), vec2(.06711056, .00583715)))) - .5; c = max(c, vec3(0.)); float y0 = max(.001, dot(c, vec3(.3, .59, .11))), y1 = sqrt(y0), y2 = (floor(y1 * 34. + .5 + mesh * .9)) / 34.; c *= mix(1., (y2 * y2) / y0, .55); c *= 1. + (grain - .5) * .05;
  oA = vec4(c, sun); oB = vec4(n.xy * .5 + .5, clamp((water * 2. + 128.) / 255., 0., 1.), clamp(h / ${TALL.toFixed(1)}, 0., 1.));
}
void main() {
  // Turned a little against the rows, so that no edge falls on two of them.
  vec4 a, b; oA = oB = vec4(0.); vec2 e = t * world; for (int i = 0; i < 4; i++) { float k = float(i); look(e + (vec2(mod(k, 2.), floor(k * .5)) - .5 + vec2(floor(k * .5) - .5, .5 - mod(k, 2.)) * .5) * .55 / size, a, b); oA += a * .25; oB += b * .25; }
}`;

/** The map as it looks from far above, for the small map: painted light, still water. */
const PLATE_FS = `${HEAD}in vec2 t; out vec4 o; uniform vec2 world; uniform sampler2D A, B; uniform vec4 sun, sky, deep, shallow;
void main() { vec3 s = vec3(0.); for (int i = 0; i < 16; i++) { vec2 u = t + (vec2(i & 3, i >> 2) - 1.5) / world; vec4 a = textureLod(A, u, 0.), b = textureLod(B, u, 0.); vec2 n = b.xy * 2. - 1.; float d = max(0., dot(vec3(n, sqrt(max(0., 1. - dot(n, n)))), vec3(${LOW.join(',')}))), w = (b.z * 255. - 128.) * .5; vec3 c = a.rgb * (sky.rgb * 1.3 + sun.rgb * d * a.a); s += mix(c, mix(shallow.rgb * .5, deep.rgb * .9, smoothstep(2., 34., w)), smoothstep(-1., 1., w)); }
  s /= 16.; s = s * (2.51 * s + .03) / (s * (2.43 * s + .59) + .14); o = vec4(pow(clamp(s, 0., 1.), vec3(1. / 2.2)), 1.); }`;

type GL = WebGL2RenderingContext;
/** What the painter leaves on the card: colour with the reach of the sun, and slope, way to the water, height. */
export interface Painting { color: WebGLTexture; form: WebGLTexture; plate: HTMLCanvasElement; bytes: number }

/** Begins the work and gives it to `rest` in bands. Throws where the card cannot do it. */
export async function paint(gl: GL, land: Land, quad: WebGLVertexArrayObject, rest: () => Promise<void>): Promise<Painting> {
  const link = (vs: string, fs: string): WebGLProgram => {
    const p = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
    gl.linkProgram(p);
    return p;
  };
  const programs = [link(FULL_VS, HEIGHT_FS), link(PROP_VS, PROP_FS), link(FULL_VS, PICTURE_FS), link(FULL_VS, PLATE_FS)] as const, [height, prop, picture, plate] = programs;
  const ready = gl.getExtension('KHR_parallel_shader_compile');
  gl.flush();
  for (let i = 0; ready && i < 900 && !programs.every((p) => gl.getProgramParameter(p, ready.COMPLETION_STATUS_KHR)); i++) await rest();
  for (const p of programs) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || p === height ? 'height' : 'painter');

  // A larger map gets about as many pixels as the usual one: fewer for each tile, but no more to paint and to keep.
  const WW = land.w * TILE, WH = land.h * TILE, full = (WORLD_W * FINE) / WW;
  const fine = !quality.light && gl.getParameter(gl.MAX_TEXTURE_SIZE) >= WW * full ? full : 1, w = Math.round(WW * fine), h = Math.round(WH * fine), spare: (WebGLTexture | WebGLFramebuffer)[] = [];
  const texture = (format: number, tw: number, th: number, levels = 1): WebGLTexture => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, format, tw, th);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const onto = (...ts: WebGLTexture[]): WebGLFramebuffer => {
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    spare.push(fb);
    return fb;
  };
  const bind = (p: WebGLProgram, all: Record<string, WebGLTexture>): void => { gl.useProgram(p); Object.entries(all).forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(gl.getUniformLocation(p, n), i); }); gl.uniform2f(gl.getUniformLocation(p, 'world'), WW, WH); gl.uniform4f(gl.getUniformLocation(p, 'own'), ...land.mood.own); };
  /** A picture that fills its target, band by band. Another program may run in between, so each band sets everything again. */
  const fill = async (fb: WebGLFramebuffer, set: () => void): Promise<void> => {
    for (let y = 0; y < h; y += BAND) {
      set();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, w, BAND);
      gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.SCISSOR_TEST); gl.flush();
      await rest();
    }
  };

  const F = texture(gl.RGBA16F, land.w * RES, land.h * RES);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, land.w * RES, land.h * RES, gl.RGBA, gl.FLOAT, land.fields);
  const H = texture(gl.RGBA16F, w, h), K = texture(gl.RGBA8, w, h), P = texture(gl.RGBA8, w, h), { strike } = land.mood;
  await fill(onto(H, K), () => { bind(height, { F }); gl.uniform2f(gl.getUniformLocation(height, 'strike'), Math.cos(strike), Math.sin(strike)); });

  const vao = gl.createVertexArray(), corner = gl.createBuffer(), data = gl.createBuffer(), high = onto(H), hue = onto(P);
  gl.bindFramebuffer(gl.FRAMEBUFFER, hue); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, data);
  for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }
  const place = (props: Prop[], add: boolean): void => {
    if (props.length === 0) return;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(props.flat()), gl.STATIC_DRAW);
    bind(prop, {}); gl.uniform3f(gl.getUniformLocation(prop, 'dirt'), ...land.mood.ink.walk); gl.viewport(0, 0, w, h);
    for (const [fb, colour] of [[high, 0], [hue, 1]] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.uniform1f(gl.getUniformLocation(prop, 'paint'), colour);
      // Walls and piers stand at their own height; what is loose lies on the rock.
      if (!colour && add) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, props.length); gl.disable(gl.BLEND);
    }
  };
  place(land.set.filter((s) => s[5] !== PROP.bridge), false); place(land.set.filter((s) => s[5] === PROP.bridge), false); place(land.loose, true);

  const color = texture(gl.SRGB8_ALPHA8, w, h, 3), form = texture(gl.RGBA8, w, h, 3), inks = INKS.flatMap((n) => [...land.mood.ink[n], 1]);
  await fill(onto(color, form), () => { bind(picture, { F, H, K, P }); gl.uniform4fv(gl.getUniformLocation(picture, 'ink'), inks); gl.uniform1f(gl.getUniformLocation(picture, 'size'), fine); });
  for (const t of [color, form]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); }

  const pw = WW / 4, ph = WH / 4, S = texture(gl.RGBA8, pw, ph), px = new Uint8ClampedArray(pw * ph * 4), { sun, sky, deep, shallow } = land.mood;
  onto(S); bind(plate, { A: color, B: form });
  for (const [n, v] of Object.entries({ sun, sky, deep, shallow })) gl.uniform4f(gl.getUniformLocation(plate, n), v[0], v[1], v[2], 1);
  gl.viewport(0, 0, pw, ph); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.readPixels(0, 0, pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px.buffer));
  const canvas = Object.assign(document.createElement('canvas'), { width: pw, height: ph });
  canvas.getContext('2d')!.putImageData(new ImageData(px, pw, ph), 0, 0);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  for (const t of [F, H, K, P, S]) gl.deleteTexture(t);
  for (const f of spare) gl.deleteFramebuffer(f as WebGLFramebuffer);
  for (const p of programs) gl.deleteProgram(p);
  gl.deleteVertexArray(vao); gl.deleteBuffer(corner); gl.deleteBuffer(data);
  return { color, form, plate: canvas, bytes: Math.round(w * h * 8 * 1.33) };
}

/** For the check that every program compiles. */
export const SOURCES = { HEIGHT_FS, PROP_VS, PROP_FS, PICTURE_FS, PLATE_FS } as const;
