import { DRESS } from '../stage2/metal';
import { HEAD, NOISE, SUN } from '../stage2/shaders';

/**
 * Parts of building sites on the card, see `kit.ts` for what the numbers mean. Everything is written into the same layers as the sprites,
 * so the sun, the sky and every lamp of the battle fall on a scaffold as they fall on a tank.
 */
export const SITE_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 o; layout(location=2) in vec4 u; layout(location=3) in vec4 v; layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; layout(location=7) in vec4 i3; layout(location=8) in vec4 ic; layout(location=9) in vec4 ig; layout(location=10) in vec4 im; layout(location=11) in vec4 ix;
uniform vec4 view; uniform float lift, fall; out vec4 t; out vec3 w; flat out vec4 how, p0, p1, p2, p3, c, g, m, x; flat out vec3 N, T, B;
void main() {
  // Kind, opacity, seed, and how high it hangs.
  how = vec4(o.w, u.w, v.w, o.z); p0 = i0; p1 = i1; p2 = i2; p3 = i3; c = ic; g = ig; m = im; x = ix;
  w = o.xyz + u.xyz * q.x + v.xyz * q.y; t = vec4(q, i0.xy + i0.zw * q.x + i1.xy * q.y);
  T = normalize(u.xyz + vec3(1e-5, 0., 0.)); B = normalize(v.xyz + vec3(0., 1e-5, 0.)); N = normalize(cross(T, B) + vec3(0., 0., 1e-4)); if (dot(N, vec3(0., .5736, .8192)) < 0.) N = -N;
  // A piece of a picture turns its lighting with it: cosine and sine of its turn.
  if (o.w < 1.5) { vec2 a = normalize(i0.zw + vec2(1e-5, 0.)), b = normalize(u.xy + vec2(1e-5, 0.)); T = vec3(dot(a, b), a.x * b.y - a.y * b.x, 0.); }
  vec2 p = fall > .5 ? w.xy + w.z * ${(-SUN[0] / SUN[2]).toFixed(4)} : vec2(w.x, w.y - w.z * lift);
  p = (p - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.); }`;

const COMMON = `precision highp sampler2DArray; in vec4 t; in vec3 w; flat in vec4 how, p0, p1, p2, p3, c, g, m, x; flat in vec3 N, T, B; uniform sampler2DArray A;
const float TAU = 6.2831853;
vec3 cut(vec2 h) { return vec3(mix(p3.xy, p3.zw, (h - p2.xy) / p2.zw), p1.z); }
float cover(vec2 h) { vec2 k = (h - p2.xy) / p2.zw; return any(lessThan(k, vec2(0.))) || any(greaterThan(k, vec2(1.))) ? 0. : texture(A, cut(h)).a; }
/** Px from the outline of a piece, below zero outside. */
float inside(vec2 h) {
  if (p1.w < .5) { vec2 a = m.xy + t.xy * vec2(p0.z, p1.y); return min(min(a.x, m.z - a.x), min(a.y, m.w - a.y)); }
  if (p1.w < 1.5) return t.x + t.y > 1. ? -9. : min(min(t.x * m.x, t.y * m.y), (1. - t.x - t.y) * m.z);
  vec2 d = h - x.yz; float r = length(d), a = abs(mod(atan(d.y, d.x) - m.z + TAU * 1.5, TAU) - TAU * .5); return min(min(m.x > .5 ? r - m.x : 1e3, m.y - r), m.w > 3. ? 1e3 : (m.w - a) * r);
}
/** Outline of made things: how much of this place they fill. */
float form(out vec3 at) {
  at = vec3(0.); int k = int(how.x + .5); vec2 q = t.xy;
  if (k == 2) {
    vec2 p = q * 2. - 1.; float r = length(p), px = fwidth(r) + 1e-5, a = fract((atan(p.y, p.x) - p0.y) / TAU), e = min(1. - r, r - 1. + p0.x), all = smoothstep(-.6, .6, e / px);
    if (p1.x > .5) { float n = abs(fract(a * p1.x + .5) - .5) / p1.x * TAU * r, side = smoothstep(px, -px, n - p1.z * .5 / max(p2.x, p2.y)); all = max(all, side * smoothstep(-.6, .6, min(1. - p0.x * .5 - r, r - 1. + p0.x + p1.y) / px)); }
    if (a > p0.z && p0.z < .9999) all = 0.;
    vec3 out_ = T * p.x * p2.x + B * p.y * p2.y; if (p0.w != 0. && out_.y * p0.w < 0.) all = 0.;
    at = vec3((r - 1. + p0.x * .5) / (p0.x * .5), a, r); return all; }
  if (k == 3) {
    float l = q.x * p0.x, y = q.y * p0.y; at = vec3(l, y, 0.); if (p0.z < .5 || p0.z > 1.5) return 1.;
    // Lattice: two flanges, and between them struts that cross.
    float s = p0.y, f = abs(fract(l / s * .5) * 2. - 1.) * s, d = abs(y - f), rail = min(y, s - y); at.z = 1.; return max(step(rail, s * .22), step(d, s * .17)); }
  if (k == 5) {
    float y = 1. - 0.; y = q.y; float mid = .5 + p0.z * .5 * y, wide = .5 * (y < .14 ? mix(.72, 1., y / .14) : y < .66 ? mix(1., .74, (y - .14) / .52) : mix(.74, 0., (y - .66) / .34)), d = q.x - mid; at = vec3(d / max(wide, .001), y, wide); return step(abs(d), wide); }
  return 1.;
}
`;
export const SITE_SHADE_FS = `${HEAD}${COMMON}out vec4 o;
void main() { int k = int(how.x + .5); float a = 0.; vec3 at; if (k == 0) { a = how.w < 1. ? 0. : step(0., inside(t.zw)) * cover(t.zw) * smoothstep(52., 12., how.w); } else if (k == 2 || k == 3 || k == 5) a = form(at) * smoothstep(0., 3., w.z + 1.5) * (k == 2 ? .35 : .85); else if (k == 6) a = .55; else if (k == 4 && how.w > .5) a = 1.; o = vec4(a * how.y); }`;

export const SITE_FS = `${HEAD}${COMMON}uniform sampler2DArray Bn, E, S; uniform sampler2D D; uniform float time;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM; ${NOISE}${DRESS}
/** Finish of a piece of a picture, or below zero: then it is guessed. */
vec3 finish = vec3(-1.);
void put(vec3 a, vec3 n, vec3 e, float metal, float sun, float z, float all) { if (all < .02) discard; oA = vec4(a, all); oN = vec4(normalize(n) * .5 + .5, all); oE = vec4(e, all); oM = vec4(metal, sun, z / 85., all);
  // Made things only: torn ground and rings of light keep the light of the ground.
  if (metalOn > .5 && all > .995 && how.x < 6.5) dress(finish.x < 0. ? guessed(metal, a) : finish, oA.rgb, oM.r, oN.b); }
/** Scratches, dirt and wear on metal. */
float worn(vec2 p) { return .72 + .34 * noise(p * .33 + how.z) + .20 * (noise(p * vec2(1.7, .35)) - .5); }
/** Broken ground: how far it is to the next split, and which plate this is. */
vec2 spot(vec2 i) { return vec2(hash(i + 3.1), hash(i * 1.7 + 11.3)) * .8 + .1; }
float plates(vec2 q, out vec2 id) {
  vec2 i = floor(q), f = q - i, own = vec2(0.), to = vec2(0.); float best = 9., edge = 9.;
  for (int y = -1; y < 2; y++) for (int x_ = -1; x_ < 2; x_++) { vec2 b = vec2(x_, y), v = b + spot(i + b) - f; float l = dot(v, v); if (l < best) { best = l; own = b; to = v; } }
  for (int y = -1; y < 2; y++) for (int x_ = -1; x_ < 2; x_++) { vec2 b = own + vec2(x_, y), v = b + spot(i + b) - f; if (dot(v - to, v - to) > .0001) edge = min(edge, dot(.5 * (to + v), normalize(v - to))); }
  id = i + own; return edge; }
void picture() {
  vec2 h = t.zw; float e = inside(h), code = floor(how.z), fly = mod(code, 2.), band = floor(code * .5), face = fract(how.z), a0 = fly > .5 ? clamp(e / max(fwidth(e), .001) + .5, 0., 1.) : step(-.8, e); if (a0 < .02) discard;
  // Which way its nearest edge looks: 1 towards the sun.
  vec2 off = normalize(vec2(dFdx(e), -dFdy(e)) + 1e-5); float lit = dot(off, vec2(.707));
  vec3 u = cut(h); vec4 a = texture(A, u); float body = cover(h), rim = 0.;
  if (body < .95) { float d = .62; rim = max(max(cover(h + vec2(d, 0.)), cover(h - vec2(d, 0.))), max(cover(h + vec2(0., d)), cover(h - vec2(0., d)))); }
  float edge = rim * .82, all = max(body, edge) * a0 * how.y; if (all < .02) discard; float k = body / max(max(body, edge), .001);
  vec4 b = texture(Bn, u), s = texture(S, u); vec3 glow = texture(E, u).rgb; glow *= glow * (glow * .305 + .682) + .0125;
  vec2 n2 = (b.xy * 255. - 128.) / 127.; vec3 n = vec3(n2, sqrt(max(0., 1. - dot(n2, n2)))); n.xy = vec2(T.x * n.x - T.y * n.y, T.y * n.x + T.x * n.y); n = normalize(n + vec3(-.5, -.5, 0.) * c.w);
  float raw = x.x; if (face > .001) { float q = face * 41.; n = normalize(mix(n, normalize(vec3(cos(q) * .62, sin(q) * .62, .78)), .95 * raw)); }
  float lum = dot(a.rgb, vec3(.3, .59, .11)), line = 0.;
  // Where the ring has passed, the skin is closed.
  if (p1.w > .5 && p1.w < 1.5 && x.y > -9e3) { float at = h.y - x.y - sqrt(max(0., 1. - h.x * h.x / (x.z * x.z))) * x.z * .30; raw *= smoothstep(-.5, .5, at); line = smoothstep(2.6, 1.6, abs(at)) + .22 * smoothstep(16., 0., -at) * step(at, 0.); }
  else if (p1.w < .5 && x.y > -9e3) glow *= mix(min(1., .1 / max(g.w, .01)), 1., smoothstep(-4., 4., h.y - x.y));
  // Raw matter: in three clearly different tones where it breaks along flat faces, with light on the edge that looks to the sun and a dark one below.
  float tone = face > .001 ? (face < .33 ? .5 : face < .66 ? 1. : 1.65) * (.95 + .14 * lum) : .35 + 2.2 * lum;
  vec3 stuff = c.rgb * tone * (.8 + .4 * noise(h * .5)); float hi = smoothstep(1.4, .7, e) * smoothstep(.1, .8, lit), lo = smoothstep(3.4, .8, e) * smoothstep(.1, .8, -lit);
  stuff = mix(stuff, stuff * 2.2 + vec3(.09, .105, .12), hi * .8) * (1. - .75 * lo);
  vec3 col = mix(min(a.rgb * 1.06, 1.), stuff, raw); float metal = mix(b.b, .93, raw);
  if (band > .5) { float r = smoothstep(band + .5, band - .5, e); vec3 brass = vec3(.50, .27, .07) * (.7 + .5 * noise(h * .7)); brass = mix(brass, vec3(.95, .66, .28), smoothstep(1.4, .5, e) * smoothstep(0., .7, lit)) * (1. - .7 * lo); col = mix(col, brass, r); metal = mix(metal, .85, r); glow *= 1. - r; n = normalize(n + vec3(-off * (e < band * .5 ? 1. : -.6), 0.) * .5 * r); }
  float seam = smoothstep(1.7, .5, e) + .05 * smoothstep(4., .0, e); vec3 light = glow * g.w * (1. - raw) + g.rgb * seam + g.rgb * line * 2.4;
  if (x.w < 9e3) { float d = dot(h, vec2(.78, .62)) - x.w, band = smoothstep(9., 0., abs(d)); light += (col * 1.1 + .05) * band * band; }
  if (fly > .5) col *= 1. - .5 * smoothstep(1.6, .3, e);
  if (metalOn > 1.5) finish = mix(texture(R, u).rgb, vec3(.46, 1., smoothstep(1.6, .4, e)), raw);
  put(mix(vec3(.006, .008, .01), col, k), n, light * k, metal * k, s.b, s.g * 127.5 + how.w, all);
}
void main() {
  int k = int(how.x + .5); vec2 q = t.xy; vec3 at; float shade = 1. - texelFetch(D, ivec2(gl_FragCoord.xy), 0).r * .9;
  if (k == 0) { picture(); return; }
  if (k == 1) {
    // One of many possible buildings: hardly there, frayed, brighter along its outline.
    vec2 h = t.zw; float a = cover(h), d = 1.1, near = min(min(cover(h + vec2(d, 0.)), cover(h - vec2(d, 0.))), min(cover(h + vec2(0., d)), cover(h - vec2(0., d)))), line = a * (1. - near); if (a < .05) discard;
    float l = dot(texture(A, cut(h)).rgb, vec3(.3, .59, .11)), grain = noise(h * .22 + how.z * 7. + vec2(0., time * .9)), all = a * how.y * mix(x.x * (.6 + .8 * grain), .8, line);
    put(c.rgb * (.5 + 1.6 * l), vec3(0., .2, 1.), g.rgb * line * .42, .1, .7, 12., all); return; }
  if (k == 2) {
    float all = form(at) * how.y; if (all < .02) discard; vec2 p = q * 2. - 1.; vec3 far = normalize(T * p.x * p2.x + B * p.y * p2.y + 1e-4); float in_ = clamp(at.x, -1.6, 1.2), wear = worn(vec2(at.y * 260., at.z * 40.));
    vec3 n = normalize(N + far * in_ * .85); float groove = p1.w * smoothstep(.42, .22, abs(at.x)), on = step(at.y, p2.z);
    float flat_ = step(w.z, 2.); float low = mix(1., .74 + .26 * dot(far.xy, vec2(-.707)), step(.2, p0.w * p0.w)); put(c.rgb * wear * low * mix(1., .35, groove), n, g.rgb * (groove * on * 1.6 + (1. - p1.w) * .04), c.w, mix(1., shade, flat_), w.z, all); return; }
  if (k == 3) {
    float a = form(at); if (a < .5) discard; float y = q.y * 2. - 1., wear = worn(at.xy + how.z * 9.), l = at.x; vec3 n = normalize(N - B * y * .6), col = c.rgb * wear, e = vec3(0.);
    if (p0.z < .5) { col *= mix(1., .55, smoothstep(.25, .0, abs(y))); col = mix(col, col * 1.9, step(p0.y, 9.) * smoothstep(1.4, .4, length(vec2(mod(l, 14.) - 7., (q.y - .5) * p0.y)))); }
    else if (p0.z > 1.5 && p0.z < 2.5) col = mix(col, vec3(.40, .20, .028) * wear, step(.5, fract((l + at.y) / 11.)));
    else if (p0.z > 2.5) e = g.rgb * smoothstep(.5, .2, abs(y)) * step(2., l) * step(2., p0.x - l);
    // An end that has just been welded still glows.
    e += p0.w * vec3(2.4, .85, .18) * exp(-min(l, p0.x - l) / 5.); put(col, n, e, c.w, mix(shade, 1., step(3., w.z)), max(w.z, 0.), how.y); return; }
  if (k == 4) {
    vec2 p = q * p0.xy; float wear = worn(p), z = max(w.z, 0.); vec2 e2 = min(p, p0.xy - p); float e = min(e2.x, e2.y); vec3 n = N, col = c.rgb * wear, glow = vec3(0.); float metal = c.w;
    vec3 lean = e2.x < e2.y ? T * (p.x < e2.x + .1 ? -1. : 1.) : B * (p.y < e2.y + .1 ? -1. : 1.);
    if (p0.w < .5) {
      // Deck: sheets with joints, bolts in their corners, reinforcing bars laid across it, stripes along its edge.
      vec2 s = mod(p, p0.z), d = min(s, p0.z - s); float joint = min(d.x, d.y), bolt = length(d - 4.5), bar = min(mod(p.x + 5.3, p0.z * .5), mod(p.y + 5.3, p0.z * .5));
      col *= mix(.35, 1., smoothstep(.5, 1.4, joint)); col = mix(col, col * 2.1, smoothstep(1.7, 1., bolt)); col = mix(col, vec3(.30, .16, .085) * wear, smoothstep(1.4, .9, bar) * .8 * p1.x); n = normalize(n + vec3(hash(floor(p / p0.z)) - .5, hash(floor(p / p0.z) + 7.) - .5, 0.) * .12);
      float rim = smoothstep(5.5, 5., e); col = mix(col, mix(vec3(.018), vec3(.34, .165, .022), step(.5, fract((p.x + p.y) / 14.)) * smoothstep(.22, .42, noise(p * .55 + 3.))) * wear, rim); n = normalize(n + lean * smoothstep(1.4, .2, e) * .9);
    } else if (p0.w < 1.5) { col *= mix(1.5, .6, q.y) * mix(.4, 1., smoothstep(.4, 1.2, min(mod(p.x, p0.z), p0.z - mod(p.x, p0.z)))); }
    else if (p0.w < 2.5) {
      // Carbon: a dark weave, cut corners, a fine line of light, and marks along the near edge that count the epochs.
      float cornr = e2.x + e2.y; if (cornr < 13.) discard; e = min(e, (cornr - 13.) * .707); float weave = step(.5, fract((floor(p.x / 2.5) + floor(p.y / 2.5)) * .5)); col *= .75 + .5 * weave; metal *= .7 + .6 * weave; n = normalize(n + lean * smoothstep(2., .3, e) * .8);
      glow = g.rgb * smoothstep(.9, .3, abs(e - 5.)) * .26; float i = floor((p.x - 16.) / (p0.x - 32.) * 10.), f = fract((p.x - 16.) / (p0.x - 32.) * 10.); if (i >= 0. && i < 10. && f > .16 && f < .84 && p0.y - p.y > 8. && p0.y - p.y < 11.5) { float on = step(i + .5, p1.x * 10.); col = vec3(.02); glow = g.rgb * mix(.05, .8, on); }
    } else { col *= mix(.4, 1., smoothstep(.3, 1.6, e)); n = normalize(n + lean * smoothstep(2.4, .4, e)); col = mix(col, col * 1.9, smoothstep(1.6, 1., length(e2 - 5.))); }
    put(col, n, glow, metal, mix(shade, 1., step(9., z)), z, how.y); return; }
  if (k == 5) {
    if (form(at) < .5) discard; float y = at.y, split = .18 + p0.z * .7 + .16 * sin(y * 3. + how.z), split2 = -.46 + .12 * p0.z; bool left = at.x < split2, right = at.x > split; float grain = noise(vec2(q.x * p0.x * .45, y * p0.y * .10) + how.z * 13.);
    vec3 n = left ? normalize(vec3(-.80, .25, .42)) : right ? normalize(vec3(.86, .38, .18)) : normalize(vec3(.04, .72, .58)); if (y > .66) n = normalize(n + vec3(0., -.25, .5));
    float ripe = smoothstep(.52, 1.08, y + (grain - .5) * .5) * p0.w, ridge = min(abs(at.x - split2), abs(at.x - split)) * at.z * p0.x, line = smoothstep(1.0, .2, ridge), out_ = smoothstep(1.3, .3, (1. - abs(at.x)) * at.z * p0.x);
    vec3 col = mix(c.rgb * (.55 + .9 * grain), g.rgb * (.35 + .4 * grain), ripe * .8); col = mix(col, col * 1.9 + .012, line * .7) * mix(1., .25, out_); col *= mix(.35, 1., smoothstep(0., .16, y));
    put(col, n, g.rgb * g.w * (ripe * (.10 + .35 * grain) + line * ripe * .8) * (1. - out_), c.w, 1., w.z, how.y); return; }
  if (k == 6) { float top = step(q.y, .32), e = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y)) * p0.x, core = smoothstep(.02, .16, min(min(q.x, 1. - q.x), 1. - q.y)) * p0.y; put(c.rgb * mix(.55, 1.5, top), top > .5 ? vec3(-.2, -.2, 1.) : vec3(0., 1., .2), g.rgb * core * mix(1., 1.6, top), c.w, 1., w.z, how.y); return; }
  if (k == 7) {
    vec2 p = (q * 2. - 1.) * p0.xy, wob = vec2(noise(w.xy * .045 + how.z), noise(w.xy * .045 + 40. + how.z)) - .5; float r = length(p / (p0.xy * .5) * vec2(.96)) + (noise(w.xy * .055 + how.z * 3.) - .5) * .45, reach = p0.z * 1.22; if (r > reach) discard;
    vec2 id; float edge = plates(w.xy / 21. + wob * .9 + how.z, id), inner = smoothstep(reach, reach - .5, r), wide = .23 * inner * p0.z, gap = smoothstep(wide, wide * .45, edge) * step(.012, wide), lip = smoothstep(wide + .07, wide, edge) * (1. - gap);
    vec2 lean = vec2(hash(id), hash(id + 9.)) - .5; float up = hash(id + 4.), beat = .8 + .2 * sin(p1.x * 1.7 + up * 6.); vec3 col = c.rgb * (.45 + 1.0 * up) * (.7 + .6 * noise(w.xy * .3)); col = mix(col, col * 1.8 + .004, lip * .6); float wet = smoothstep(.62, .75, noise(w.xy * vec2(.10, .22) + how.z)) * smoothstep(wide + .02, wide + .12, edge);
    vec3 glow = g.rgb * gap * smoothstep(wide * .30, 0., edge) * p0.w * beat * inner; col = mix(col, vec3(.004, .003, .006), gap);
    put(col, normalize(vec3(lean * .55 * inner + (vec2(noise(w.xy * .4), noise(w.xy * .4 + 9.)) - .5) * .28, 1.)), glow, wet, shade * (1. - .8 * gap), 0., how.y * smoothstep(reach, reach - .16, r) * 1.); return; }
  if (k == 8) {
    vec2 p = q * 2. - 1.; float a = atan(p.y, p.x), r = length(p) + (noise(vec2(cos(a), sin(a)) * 5. + 3.) - .5) * .07, s = (.93 - r) / p0.x, front = smoothstep(-.12, .02, s), tail = smoothstep(1., .55, s); float all = front * tail * how.y;
    put(c.rgb, normalize(vec3(p / max(r, .01) * (s < .25 ? .8 : -.4), 1.)), g.rgb * smoothstep(1.6, .7, abs(s * p0.x * p0.y - 1.5)), .1, shade, 0., all); return; }
  if (k == 9) {
    // Polished ground, and light on it as at the bottom of clear water.
    vec2 p = q * 2. - 1.; float r = length(p), px = fwidth(r); if (r > p0.y) discard; vec2 s = w.xy * .062; float tm = p0.w * .22; s += .7 * vec2(noise(s * .8 + tm), noise(s * .8 - tm + 9.)); float web = pow(1. - abs(noise(s + tm) * 2. - 1.), 7.) + pow(1. - abs(noise(s * 1.35 - tm + 5.) * 2. - 1.), 7.);
    float etched = smoothstep(px * 1.2, 0., abs(fract(log(max(r, .02)) * 3.4) - .5) * r / 3.4) * .5, spoke = smoothstep(1.1, .3, abs(fract(atan(p.y, p.x) / TAU * 24. + .5) - .5) / 24. * TAU * r * p0.x) * step(.35, r) * .5;
    put(c.rgb * (.7 + .5 * noise(w.xy * .3)) * (1. - .55 * max(etched, spoke)), vec3(0., 0., 1.), g.rgb * web * .22 * p0.z * smoothstep(1., .35, r), c.w, shade, 0., how.y * smoothstep(p0.y, p0.y - .10, r)); return; }
  discard;
}`;
