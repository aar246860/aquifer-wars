import { WORLD_H, WORLD_W } from '../../engine/constants';
import { FIELD, INKS, PROP, type Land, type Prop } from './land';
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

const COMMON = `${HEAD}uniform vec2 world; ${NOISE}
vec2 bump(vec2 p) { return vec2(noise(p), noise(p + 57.3)) - .5; }
vec2 roll(vec2 p) { return vec2(fbm(p), fbm(p + 31.7)) - .47; }
`;

const HEIGHT_FS = `${COMMON}in vec2 t; layout(location=0) out vec4 oH; layout(location=1) out vec4 oK; uniform sampler2D F; uniform vec2 strike;
/** Long, nearly straight splits across the beds, each with an end. */
float joints(vec2 w) { float x = w.x / 47. + (noise(w * .03) - .5) * .5, i = floor(x), own = hash(vec2(i, 17.)), at = abs(fract(x) - .5 - (own - .5) * .5) * 47.; return smoothstep(1.7, .3, at) * smoothstep(.50, .66, noise(vec2(w.y * .021 + own * 40., i * 3.1))) * step(.35, own); }
vec4 field(vec2 p) { return texture(F, p / world); }
void main() {
  vec2 p = t * world, far = roll(p * .017), near = bump(p * .075), tiny = bump(p * .21);
  float h = (fbm(p * .012) - .47) * 7. + (noise(p * .11) - .5) * .9, crack = 0., pool = -64.;
  // Clay has sunk a little, in steps like the shores of a pond that went dry.
  vec4 soft = field(p + far * 46. + near * 9.); float dc = soft.y, kc = smoothstep(-9., 9., dc + (noise(p * .045) - .5) * 18. + (noise(p * .16) - .5) * 5.);
  float ring = dc / 17. + (noise(p * .02) - .5) * 1.2, rung = floor(ring) + smoothstep(.0, .22, fract(ring));
  h = mix(h, h * .5 - 1. - min(rung, 5.) * .42, kc);
  // The fault: long blocks that have slipped against each other and lean the same way.
  float df = soft.z, kf = smoothstep(-5., 7., df + (noise(p * .038) - .5) * 30. + (noise(p * .13) - .5) * 5.);
  if (kf > .001) {
    vec2 c = vec2(-strike.y, strike.x), q = p + roll(p * .009 + 5.) * 90. + near * 6.; float v = dot(q, strike), u = dot(q, c), part = floor(v / 210. + .5 * hash(vec2(floor(u / 92.), 3.))); u += hash(vec2(part, 7.)) * 60.;
    float s = fract(u / 92.), deep = smoothstep(.075, .0, s) + smoothstep(.985, 1., s), side = abs(fract(v / 210. + .5 * hash(vec2(floor(dot(q, c) / 92.), 3.))) - .5) * 210., split = smoothstep(101.5, 104.5, side);
    float fine = smoothstep(.035, .0, abs(noise(q * vec2(.045, .05) + 9.) - .5)) * smoothstep(.45, .7, noise(p * .021 + 3.));
    crack = max(max(deep * smoothstep(.2, .5, noise(vec2(v * .02, floor(u / 92.)))), split * .8), fine * .5) * kf;
    float block = mix(-6., 6.5, s) + (hash(vec2(floor(u / 92.), part)) - .5) * 3.; h = mix(h, block + h * .4, kf) - crack * 4.5;
    // Water stands where the blocks are lowest.
    pool = min(min((.30 + (noise(q * .035) - .5) * .22 - s) * 92., (fbm(vec2(v * .0105, floor(u / 92.) * 3.7) + 2.) - .545) * 260.), (df - 14.) * .8); h = mix(h, min(h, -5.), smoothstep(-7., 0., pool)); crack *= 1. - .8 * smoothstep(-4., 2., pool);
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
const PROP_FS = `${HEAD}in vec2 l, p; flat in vec4 s, k; layout(location=0) out vec4 o; uniform float paint; ${NOISE}
float box(vec2 q, vec2 b) { vec2 d = abs(q) - b; return max(d.x, d.y); }
void main() {
  vec2 b = s.zw; float kind = k.y, seed = k.z, high = k.w, h = 0., grit = noise(p * .9), blot = noise(p * .11 + seed); vec3 c = vec3(.1);
  if (kind < .5) {
    // Bridge: planks across the way, iron beams with rivets, stone at both ends.
    float e = b.y - abs(l.y), end = b.x - abs(l.x); if (min(e, end) < 0.) discard;
    float n = floor(l.x / 10.5), f = fract(l.x / 10.5) * 10.5, own = hash(vec2(n, seed));
    if (e < 8.) { h = high + 5. * sqrt(max(0., 1. - pow(e / 4. - 1., 2.))) + 1.; float rivet = smoothstep(2.2, 1.2, length(vec2(mod(l.x, 22.) - 11., e - 4.))); h += rivet * 1.5; c = mix(vec3(.080, .078, .080), vec3(.135, .070, .042), smoothstep(.40, .9, blot + grit * .3)); }
    else if (end < 11.) { float m = floor((l.y + sign(l.x) * 5.) / 13.), y = abs(fract((l.y + sign(l.x) * 5.) / 13.) - .5) * 13.; h = high + 1. - smoothstep(5.2, 6.4, y) * 1.2; c = vec3(.14, .125, .115) * (.7 + .5 * hash(vec2(m, seed + 3.))) * (.8 + .4 * grit); }
    else { float gap = smoothstep(.9, .3, min(f, 10.5 - f)); h = high - gap * 6. + own * 1.4; float grain = noise(vec2(l.x * .9, l.y * .06 + own * 40.)); c = mix(vec3(.105, .078, .062), vec3(.17, .128, .1), own) * (.72 + .5 * grain) * (1. - .85 * gap); c = mix(c, vec3(.075, .085, .06), smoothstep(.6, .85, blot) * .5); }
  } else if (kind < 1.5) {
    // Dyke of dressed stone: courses of blocks, the outer ones gone.
    vec2 g = vec2(17., 9.); float row = floor((l.y + b.y) / g.y); vec2 q = vec2(l.x + b.x + row * 8.5, l.y + b.y), i = floor(q / g), f = abs(fract(q / g) - .5) * g; float own = hash(i + seed), out_ = (l.x * sign(k.x + .0001) + b.x) / (2. * b.x);
    if (box(l, b) > (noise(p * .3) - .5) * 3. || own < .12 + .3 * smoothstep(.55, 1., abs(l.x) / b.x)) discard;
    float seam = smoothstep(1.6, .4, min(g.x * .5 - f.x, g.y * .5 - f.y)); h = high * (.55 + .6 * own) - seam * 4.; c = mix(vec3(.15, .145, .15), vec3(.24, .19, .14), own) * (.6 + .6 * grit) * (1. - .7 * seam); c = mix(c, vec3(.05, .07, .045), smoothstep(.45, .7, blot) * .65);
  } else if (kind < 2.5) {
    // Wall of old concrete, cast in panels, its crown broken away.
    if (box(l, b) > 0.) discard;
    float n = floor((l.x + b.x) / 26.), f = mod(l.x + b.x, 26.), bite = noise(vec2(l.x * .045, seed)) * .75 + noise(vec2(l.x * .16, seed + 5.)) * .25; h = high * mix(1., .62, smoothstep(.55, .72, bite)) - smoothstep(1.1, .3, min(f, 26. - f)) * 3.;
    c = vec3(.23, .215, .205) * (.72 + .3 * hash(vec2(n, seed)) + .2 * grit); c = mix(c, vec3(.2, .085, .04), smoothstep(.62, .8, noise(vec2(l.x * .22, seed + 11.))) * .7);
  } else if (kind < 3.5) {
    // Housing of a gauge that nobody reads any more: a pad, a rusted casing, a cap with a hinge.
    float r = length(l); if (box(l, b * .95) > 0.) discard; h = 2.5; c = vec3(.2, .19, .18) * (.7 + .4 * grit);
    if (r < 5.6) { h = high; c = mix(vec3(.24, .09, .035), vec3(.11, .12, .13), smoothstep(.4, .7, blot + grit * .25)); if (r > 4.3) c *= .55; if (r < 1.6) { h += 2.; c = vec3(.4, .27, .08); } }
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
float tone(vec2 p) { return fbm(p * .0085 + 3.) * .62 + fbm(p * .031 + 40.) * .38; }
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
  float id, ac, id2, ac2; vec2 m = dab(e, vec2(61., 19.), -.32, 1., id, ac), m2 = dab(e, vec2(21., 7.5), -.18, 5., id2, ac2);
  float v = mix(tone(e), mix(tone(m), tone(m2), .5), .62) + (id2 - .5) * .03, fine = noise(e * .8), grain = hash(floor(e * size));
  vec3 c = mix(walkDark, walk, smoothstep(.34, .50, v)); c = mix(c, walkWarm, smoothstep(.50, .68, v) * .75);
  c = mix(c, moss, smoothstep(.56, .72, fbm(m2 * .014 + 80.)) * .35); c *= 1. + (id - .5) * .05 + ac * .02 + (fine - .5) * .09;
  // A few pebbles, never as large as anything that moves.
  vec2 pc = floor(e / 13.), po = pc + .2 + .6 * vec2(hash(pc + 4.), hash(pc + 9.)); float pr = hash(pc + 21.), pd = length((e / 13. - po) * vec2(1., 1.35)) * 13.; if (pr > mix(1.02, .74, smoothstep(.52, .74, fbm(e * .011 + 90.))) && k.r < .2) { float r = 1. + 1.5 * fract(pr * 17.) * fract(pr * 17.); c = mix(c, c * .55, smoothstep(r + 1.4, r - .3, length((e / 13. - po) * 13. - vec2(.9, 1.)))); c = mix(c, mix(walk, rock, fract(pr * 31.) * .6), smoothstep(r + .4, r - .4, pd)); }

  // --- clay: damp and dark towards the middle, old shores around it
  if (k.g > .002) {
    float dc = texture(F, p / world).g + (noise(p * .02) - .5) * 26., q = fbm(m2 * .022 + 7.); vec3 y = mix(clay, clayDark, clamp(smoothstep(4., 74., dc) * .75 + (q - .5) * .9, 0., 1.)) * (1. + (id2 - .5) * .10 + ac2 * .04 + (fine - .5) * .06);
    float ring = dc / 17. + (noise(p * .02) - .5) * 1.2, r = fract(ring), salt = smoothstep(.0, .1, r) * smoothstep(.34, .1, r) * smoothstep(.3, .7, noise(p * .05 + 3.)); y = mix(y, mix(y, walkWarm, .5) * 1.10, salt * .34 * smoothstep(6., .0, ring)); y *= 1. - .22 * smoothstep(.12, .0, r) * smoothstep(7., 1., ring);
    c = mix(c, y, k.g * smoothstep(-.15, .25, k.g - .55 + (q - .3) * 1.1 + (id2 - .5) * .25 + smoothstep(0., 34., dc) * .7));
  }
  // --- fault: grey blocks, dark joints with rust along them
  if (k.b > .002) {
    vec3 y = mix(faultDark, fault, smoothstep(.3, .62, fbm(m2 * .017 + 13.) + (h + 2.) * .018)) * (1. + (id2 - .5) * .13 + ac2 * .05 + (fine - .5) * .1); y = mix(y, rust, smoothstep(.58, .8, fbm(p * .019 + 60.)) * .16); y = mix(y, faultDark * .35, k.a * .9); c = mix(c, y, k.b);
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
    float wob = water + (noise(p * .045) - .5) * 9., damp = smoothstep(-34., -2., wob), l = fract(wob / 9.); vec3 y = mix(c, silt * .62, smoothstep(-24., -12., wob) * .30 * (.4 + .7 * noise(p * .06 + 4.))); y *= mix(1., .36, smoothstep(-19., -3., wob)); y *= 1. - .16 * smoothstep(.18, .0, l) * damp * step(wob, -2.);
    vec3 under = mix(mix(silt, bed, .45) * .66, bed * .9, smoothstep(2., 26., wob + (id2 - .5) * 9.)) * (.8 + .35 * noise(p * .13) + .2 * (id2 - .5)); c = mix(y, under, smoothstep(-2., 2.5, water));
  }
  c *= 1. / (1. + shut * mix(1.15, .9, face)); if (man.a > .5) c = man.rgb * (.85 + .3 * fine) * mix(1., (.62 + .5 * noise(vec2(p.x * .33, h * .06))) * mix(.62, 1.05, smoothstep(2., 20., h)), face) / (1. + shut * .55);

  // How much of the sun gets here: along its ray, with an edge that grows softer the further away the thing is that stands in it.
  vec2 way = normalize(vec2(${LOW[0]}, ${LOW[1]})); float rise = ${(LOW[2] / Math.hypot(LOW[0], LOW[1])).toFixed(4)}, sun = 1.; for (int i = 1; i <= 44; i++) { float s = float(i) * 2., over = high(p + way * s) - h - s * rise - .8; if (over > 0.) sun = min(sun, 1. - over / (1. + s * .085)); if (sun <= 0.) break; }
  sun = clamp(sun, 0., 1.); sun = sun * sun * (3. - 2. * sun);
  // Strokes and grain in the relief itself.
  n.xy += vec2(ac2 * sin(.1), ac2) * .05 * (1. - face) + bump(e * .7) * mix(.10, .34, face); n = normalize(n);
  // A few steps of tone, broken by a fixed pattern: the grain of a print, not of a screen.
  float mesh = fract(52.9829189 * fract(dot(floor(e * size), vec2(.06711056, .00583715)))) - .5; c = max(c, vec3(0.)); float y0 = max(.001, dot(c, vec3(.3, .59, .11))), y1 = sqrt(y0), y2 = (floor(y1 * 34. + .5 + mesh * .9)) / 34.; c *= mix(1., (y2 * y2) / y0, .55); c *= 1. + (grain - .5) * .05;
  oA = vec4(c, sun); oB = vec4(n.xy * .5 + .5, clamp((water * 2. + 128.) / 255., 0., 1.), clamp(h / ${TALL.toFixed(1)}, 0., 1.));
}
void main() {
  // Turned a little against the rows, so that no edge falls on two of them.
  vec4 a, b; oA = oB = vec4(0.); vec2 e = t * world; for (int i = 0; i < 4; i++) { float k = float(i); look(e + (vec2(mod(k, 2.), floor(k * .5)) - .5 + vec2(floor(k * .5) - .5, .5 - mod(k, 2.)) * .5) * .55 / size, a, b); oA += a * .25; oB += b * .25; }
}`;

/** The map as it looks from far above, for the small map: painted light, still water. */
const PLATE_FS = `${HEAD}in vec2 t; out vec4 o; uniform sampler2D A, B; uniform vec4 sun, sky, deep, shallow;
void main() { vec3 s = vec3(0.); for (int i = 0; i < 16; i++) { vec2 u = t + (vec2(i & 3, i >> 2) - 1.5) / vec2(2048., 1536.); vec4 a = textureLod(A, u, 0.), b = textureLod(B, u, 0.); vec2 n = b.xy * 2. - 1.; float d = max(0., dot(vec3(n, sqrt(max(0., 1. - dot(n, n)))), vec3(${LOW.join(',')}))), w = (b.z * 255. - 128.) * .5; vec3 c = a.rgb * (sky.rgb * 1.3 + sun.rgb * d * a.a); s += mix(c, mix(shallow.rgb * .5, deep.rgb * .9, smoothstep(2., 34., w)), smoothstep(-1., 1., w)); }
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

  const fine = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= WORLD_W * FINE ? FINE : 1, w = WORLD_W * fine, h = WORLD_H * fine, spare: (WebGLTexture | WebGLFramebuffer)[] = [];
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
  const bind = (p: WebGLProgram, all: Record<string, WebGLTexture>): void => { gl.useProgram(p); Object.entries(all).forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(gl.getUniformLocation(p, n), i); }); gl.uniform2f(gl.getUniformLocation(p, 'world'), WORLD_W, WORLD_H); };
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

  const F = texture(gl.RGBA16F, FIELD.w, FIELD.h);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, FIELD.w, FIELD.h, gl.RGBA, gl.FLOAT, land.fields);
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
    bind(prop, {}); gl.viewport(0, 0, w, h);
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

  const pw = WORLD_W / 4, ph = WORLD_H / 4, S = texture(gl.RGBA8, pw, ph), px = new Uint8ClampedArray(pw * ph * 4), { sun, sky, deep, shallow } = land.mood;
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
