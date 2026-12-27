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

export const FULL_VS = `${HEAD}layout(location=0) in vec2 q; out vec2 t; void main() { t = q; gl_Position = vec4(q * 2. - 1., 0., 1.); }`;

/** Ways to draw a sprite. A hologram has the colour `amount` of HOLO, a rising one is cut off above `amount` px of the world, a torn one is broken by `amount`, 0-1. */
export const STYLE = { solid: 0, hologram: 1, rising: 2, torn: 3 } as const;
/** Colours of holograms: the four factions, then a place that will not do. */
const HOLO = 'vec3[5](vec3(.1,1.,.88), vec3(1.,.5,.12), vec3(.5,1.,.08), vec3(.62,.34,1.), vec3(1.,.16,.1))';
export const SPRITE_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; layout(location=2) in vec4 uv; layout(location=3) in vec4 fx; layout(location=4) in vec4 how;
uniform vec4 view; uniform float lift, onGround; out vec3 t; out vec2 w; flat out vec4 f, k, r; flat out float up;
void main() {
  // A torn sprite needs room beside it.
  vec2 e = how.z > 2.5 ? 9. / at.zw : vec2(0.), c = mix(-e, 1. + e, q); t = vec3(mix(uv.xy, uv.zw, c), how.x); f = fx; k = how; r = uv; vec2 p = at.xy + c * at.zw; w = p; up = clamp((at.y + at.w - how.w) / at.w, 0., 1.);
  p.y -= fx.z * lift * (1. - onGround); p = (p - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.); }`;
export const SHADOW_FS = `${HEAD}precision highp sampler2DArray; in vec3 t; in vec2 w; flat in vec4 f, k, r; flat in float up; uniform sampler2DArray S; out vec4 o; void main() { bool out_ = any(lessThan(t.xy, r.xy)) || any(greaterThan(t.xy, r.zw)); o = vec4(out_ ? 0. : texture(S, t).r * f.w * (k.z > .5 && k.z < 1.5 ? 0. : k.z > 1.5 && k.z < 2.5 ? up : 1.)); }`;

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

export const GROUND_FS = `${HEAD}in vec2 t; uniform sampler2D A, B, S, D, F; uniform vec4 view; uniform vec2 world; uniform float time;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM; ${NOISE}${WAVE}
void main() {
  vec2 s = vec2(t.x, 1. - t.y), p = view.xy + s * view.zw, u = p / world;
  if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) { oA = vec4(0., 0., 0., 1.); oN = vec4(.5, .5, 1., 1.); oE = oM = vec4(0., 0., 0., 1.); return; }
  vec4 a = texture(A, u), b = texture(B, u); vec3 n = b.xyz * 2. - 1.;
  // Grain finer than the map has px for.
  float g0 = noise(p * 1.3), gx = noise(p * 1.3 + vec2(.45, 0.)) - g0, gy = noise(p * 1.3 + vec2(0., .45)) - g0, h0 = noise(p * .38), hx = noise(p * .38 + vec2(.4, 0.)) - h0, hy = noise(p * .38 + vec2(0., .4)) - h0;
  n.xy -= vec2(gx, gy) * .3 + vec2(hx, hy) * .22; vec3 c = a.rgb * (.86 + .18 * g0 + .12 * h0);
  vec2 e = 1. / world; vec4 d = texture(D, u); float dx = texture(D, u + vec2(e.x, 0.)).g - texture(D, u - vec2(e.x, 0.)).g, dy = texture(D, u + vec2(0., e.y)).g - texture(D, u - vec2(0., e.y)).g, rx = texture(D, u + vec2(e.x, 0.)).b - texture(D, u - vec2(e.x, 0.)).b, ry = texture(D, u + vec2(0., e.y)).b - texture(D, u - vec2(0., e.y)).b;
  n.xy += vec2(dx, dy) * 5.5 - vec2(rx, ry) * 4.; c = mix(c, c * 1.35 + .012, d.b * .5); c *= 1. - .8 * d.r; c *= 1. - .35 * d.g;
  vec4 f = texture(F, s); c *= 1. - f.a * .45; vec3 glow = f.rgb * f.rgb * .34; float metal = .06 + .12 * d.r;
  if (wave.w > 0.) { float w = ripple(p), wx = ripple(p + vec2(1.5, 0.)) - w, wy = ripple(p + vec2(0., 1.5)) - w; n.xy -= vec2(wx, wy) * .5; float r = length(p - wave.xy), in_ = smoothstep(wave.z + 8., wave.z - 26., r) * smoothstep(wave.z * .35, wave.z, r); metal = mix(metal, .8, in_ * wave.w); c = mix(c, c * vec3(.45, .85, .95), in_ * wave.w * .8);
    glow += (vec3(.05, .95, .86) * smoothstep(3.4, 8.8, w) + vec3(.75, 1., .98) * smoothstep(7.6, 9.4, w)) * wave.w + vec3(1., .66, .12) * smoothstep(2.1, 3.1, w) * step(w, 3.4) * step(r, wave.z - 8.) * .55 * wave.w; }
  oA = vec4(c, 1.); oN = vec4(normalize(n) * .5 + .5, 1.); oE = vec4(glow, 1.); oM = vec4(metal, a.a * (1. - texture(S, t).r * .94), b.a * .3, 1.);
}`;

export const SPRITE_FS = `${HEAD}precision highp sampler2DArray; in vec3 t; in vec2 w; flat in vec4 f, k, r; flat in float up; uniform sampler2DArray A, B, E, S; uniform float time;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oN; layout(location=2) out vec4 oE; layout(location=3) out vec4 oM; ${NOISE}
float cover(vec3 p) { return any(lessThan(p.xy, r.xy)) || any(greaterThan(p.xy, r.zw)) ? 0. : texture(A, p).a; }
void main() {
  vec3 u = t, ghost = vec3(0.); vec2 px = 1.25 / vec2(textureSize(A, 0).xy); float haze = 0.;
  if (k.z > 1.5 && k.z < 2.5 && w.y < k.w) discard;
  if (k.z > 2.5) {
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
  for (int i = 0; i < count; i++) { vec3 d = P[i].xyz - p; float l = length(d), f = max(0., 1. - l / P[i].w); if (f > 0.) s += shine(c, n, m, d / l, K[i]) * f * f; }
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
