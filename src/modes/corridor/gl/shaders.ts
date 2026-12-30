import { figured } from './figures';
import { FINAL_FS, GROUND_FS, HEAD, NOISE, PUFF_FS, SPRITE_FS, SPRITE_VS } from '../../../render/stage2/shaders';

/** The ground of the big maps; only the front that runs over it takes the colour of the hero it comes from. */
export const TINTED_FS = GROUND_FS.replace('uniform vec4 wave;', 'uniform vec4 wave; uniform vec3 tint;').replace('vec3(.05, .95, .86) * smoothstep(3.4', 'tint * smoothstep(3.4').replace('vec3(.75, 1., .98) * smoothstep(7.6', 'mix(tint, vec3(1.), .45) * smoothstep(7.6').replace('vec3(1., .66, .12) * smoothstep(2.1', 'tint * .7 * smoothstep(2.1');

/** Bodies that lean: every row of a sprite moves aside by its height above the feet. Their shadows stay where they are. */
export const LEANING_VS = SPRITE_VS.replace('uniform vec4 view;', 'layout(location=5) in vec4 lean; uniform vec4 view;').replace('p = (p - view.xy)', 'p += lean.xy * max(0., lean.z - w.y) * (1. - onGround); p = (p - view.xy)').replace(/}\s*$/, ' if (onGround > .5 && how.x < -.5) gl_Position = vec4(2., 2., 2., 1.); }');
/** A body that has been struck is a white silhouette for a moment, not only a brighter one. */
export const STRUCK_FS = figured(SPRITE_FS.replace('e * f.y + vec3(1., .97, .9) * f.x * .9', 'e * f.y * (1. - f.x) + vec3(1., .98, .94) * f.x * 1.15')
  // The line of light around a body tells its side and nothing else: red, blue, and nearly white for the player.
  .replace(/some < 0\. \? vec3\(\.12, 1\., \.55\) : mix\(.*?\* glow \* 1\.6;/, '(some > 3.9 ? vec3(1., .045, .04) : glow > .85 ? vec3(.78, 1., .70) : vec3(.05, .27, 1.)) * glow * 1.05;').replace('k.y < 0. || k.y > 2.5 ? 2.6', 'k.y < 0. || k.y > 2.5 ? 2.2'));
/** Around the core of a great blow the ground grows dark and pale for a moment, so that the eye has one place to go. Bodies keep their colours. */
export const DUSK_FS = FINAL_FS.replace('uniform vec2 world;', 'uniform vec2 world; uniform vec4 dusk; uniform sampler2D B;').replace('vec2 v = t - .5; o =', 'if (dusk.w > 0.) { float far = smoothstep(dusk.z, dusk.z * 1.5, length(p - dusk.xy)) * (1. - .75 * smoothstep(.2, .8, texture(B, t).a)); l = dot(c, vec3(.3, .59, .11)); c = mix(c, mix(vec3(l), c, .5) * vec3(.30, .33, .44), far * dusk.w); } vec2 v = t - .5; o =');

/** Light and smoke as on the big maps, but thin where a body stands: whoever fights in the middle of a blow can still be told apart. And two blades: 9 sweeps, 10 stands. */
export const SPARED_FS = `${PUFF_FS.replace('void main()', 'uniform sampler2D M; void paint()')}
void blade() {
  // Along the way of the blow; f.z: age, f.w: half its angle over pi, below zero it goes the other way round.
  float r = length(t), px = fwidth(r) + .004, sp = abs(f.w) * 3.14159, g = atan(t.y, t.x) * (f.w < 0. ? -1. : 1.), out_ = 1. - pow(1. - min(1., f.z * 2.4 + .3), 3.), head = f.y > 9.5 ? sp : mix(-sp, sp, out_), tail = f.y > 9.5 ? -sp : mix(-sp, sp, clamp(f.z * 1.5 - .5, 0., 1.)), along = (g - tail) / max(.01, head - tail);
  if (along < 0. || along > 1. || r > 1.) { o = glow = vec4(0.); return; }
  float body = f.y > 9.5 ? sqrt(max(0., 1. - pow(abs(along * 2. - 1.), 2.))) : pow(along, .7) * smoothstep(1., .93, along), in_ = .97 - .40 * body, a = smoothstep(in_ - px, .95, r) * smoothstep(.985, .985 - px * 1.5, r) * body, edge = smoothstep(.86, .93, r) * smoothstep(.985, .985 - px * 1.5, r) * body;
  vec3 c = (k.rgb * a * a * .8 + mix(k.rgb, vec3(1.), .8) * edge * 1.1) * (f.y > 9.5 ? 1. : 1. - f.z * f.z) * k.a; o = vec4(c, a * .25 * k.a); glow = vec4(c * .7, 0.);
}
void main() { if (f.y > 8.5) blade(); else paint(); float much = (f.y > .5 && f.y < 2.5) || f.y > 5.5 ? .84 : f.y < 3.5 ? .76 : 0., s = 1. - much * smoothstep(.03, .12, texelFetch(M, ivec2(gl_FragCoord.xy), 0).b); o *= s; glow *= s; }`;

/** Marks on the ground: warnings before a blow, fields that last, the aim of the player, rings under heroes. Written into colour and glow of the ground before anything stands on it. */
export const MARK = { warn: 0, field: 1, aim: 2, ring: 3, spring: 4, wall: 5, sign: 6, wedge: 7, cut: 8, halo: 9 } as const;
export const MARK_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; layout(location=2) in vec4 how; layout(location=3) in vec4 color; layout(location=4) in vec4 more; uniform vec4 view; out vec2 p; out vec2 w; flat out vec4 a, h, k, m;
void main() {
  a = at; h = how; k = color; m = more; bool bar = how.y > 2.5; vec2 e = bar ? at.zw + 6. : vec2(at.z + 6.); p = (q * 2. - 1.) * e;
  float c = cos(how.x), s = sin(how.x); w = at.xy + vec2(c * p.x - s * p.y, s * p.x + c * p.y); vec2 v = (w - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(v.x, -v.y, 0., 1.); }`;
export const MARK_FS = `${HEAD}in vec2 p; in vec2 w; flat in vec4 a, h, k, m; uniform float time; layout(location=0) out vec4 oA; layout(location=2) out vec4 oE; ${NOISE}
/** Plates with straight edges: how far it is to the next crack, in cells, and a number for the plate. */
vec2 plate(vec2 p) { vec2 n = floor(p), f = fract(p), near = vec2(0.); float one = 9., two = 9., id = 0.; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 g = vec2(i, j), c = n + g, o = g + vec2(hash(c), hash(c + 7.3)) - f; float d = dot(o, o); if (d < one) { two = one; one = d; id = hash(c + 3.1); } else two = min(two, d); } return vec2(sqrt(two) - sqrt(one), id); }
void main() {
  // How far inside the border, px. h: turn, form, progress 0-1, kind.
  float r = a.z, l = length(p), px = max(fwidth(l), .35), d, go; int form = int(h.y + .5), kind = int(h.w + .5);
  if (form == 3) { d = min(a.z - abs(p.x), a.w - abs(p.y)); go = (p.x + a.z) / (2. * a.z); }
  else if (form == 2) { d = min(r - l, (a.w - abs(atan(p.y, p.x))) * l); go = l / r; }
  else if (form == 1) { d = a.w > 0. ? min(r - l, l - a.w) : r - l; go = a.w > 0. ? (l - a.w) / (r - a.w) : l / r; }
  else { d = r - l; go = l / r; }
  float in_ = smoothstep(-px, px, d); if (in_ <= .002) discard;
  float rim = smoothstep(2.6 + px, 2.6 - px, d), dark, light;
  if (kind == 0) {
    // It fills from where it begins; full means now. Stripes run through the side that is not yours.
    float full = smoothstep(px * 1.5 / max(r, 1.), -px * 1.5 / max(r, 1.), go - h.z), front = smoothstep(.06, 0., abs(go - h.z)) * step(.02, h.z), hatch = m.x * smoothstep(.36, .5, abs(fract((w.x + w.y) / 17. - time * .7) - .5)), soft = smoothstep(26., 0., d);
    float mine = m.x < -.5 ? .45 : 1.; if (form == 1 && m.x < .5) rim = smoothstep(2.6 + px, 2.6 - px, r - l); light = rim * mine + front * .55 * mine + full * mix(.13, .17, max(m.x, 0.)) + max(hatch, 0.) * .15 + soft * .16 + .05; dark = .34 + .3 * rim;
  } else if (kind == 1) {
    float wave = .5 + .5 * sin(l * .16 - time * 4. + noise(w * .04) * 3.), cloud = noise(w * .035 + time * .25);
    light = (m.x > 1.5 ? 0. : rim) * (.5 + .3 * sin(time * 5.)) + smoothstep(20., 0., d) * .16 + .07 * wave + .06 * cloud; dark = .2;
  } else if (kind == 2) { light = rim * .85 + .10 + smoothstep(14., 0., d) * .10; dark = .12; }
  else if (kind == 3) {
    // Under a hero: a broken ring, the gap shows where it looks.
    float at = atan(p.y, p.x), band = smoothstep(2.1 + px, 2.1 - px, abs(d - 3.)); if (m.x > .5) band *= step(.28, abs(at)); light = band * m.y; dark = band * .5; if (light < .01) discard;
  } else if (kind == 4) {
    // An altar: the ring closes while the water rises, then it stands full.
    float at = fract(atan(p.x, -p.y) / 6.28318 + 1.), done = step(at, h.z), band = smoothstep(1.8 + px, 1.8 - px, abs(d - 5.)), pool = smoothstep(r * .94 - 8., r * .94 - 12., l), rise = .5 + .5 * sin(l * .42 + time * (h.z >= 1. ? 5. : 1.6));
    light = band * mix(.08, h.z >= 1. ? .55 : .30, done) + (h.z >= 1. ? pool * (.24 + .20 * rise) : pool * (.03 + .07 * rise * h.z)); dark = .25 * pool + band * .5;
  } else if (kind == 6) {
    // The ground answers in the manner of a faction (m.y). It lies under all bodies, so it may be clear and sharp. h.z: age.
    float q = h.z, front = .8 + .2 * smoothstep(0., .13, q), gone = pow(1. - q, 1.4) * mix(1.6, .75, smoothstep(.05, .16, q)), s = l / (r * front), at = atan(p.y, p.x) / 6.28318, seed = hash(floor(a.xy)); int way = int(m.y + .5); if (s > 1.02) discard; light = 0.; dark = .2 * gone;
    if (way == 0) { float u = -log(max(s, .02)) / .42, line = smoothstep(.10 + px / r * 3., .03, abs(fract(u + .5) - .5)) * exp(-u * .42), tick = step(.55, fract(at * 48.)) * smoothstep(.10, .02, abs(s - .86)); light = line * 1.3 + tick * .7; dark = .42 * gone; }
    else if (way == 1) { vec2 c = plate(w / 23. + seed); float out_ = .70 + .30 * c.y; if (s > out_) discard; float crack = smoothstep(.13, .02, c.x), late = smoothstep(.25, .95, s); light = crack * mix(.4, 1.25, late) * (.4 + .6 * c.y) + smoothstep(.12, 0., out_ - s) * .55 * late; dark = mix(.88, .72, crack) * gone; }
    else if (way == 2) { float c = cos(m.z), z = sin(m.z); vec2 v = vec2(c * p.x + z * p.y, -z * p.x + c * p.y); float tall = max(9., r * .15), row = floor(v.y / tall), run = v.x / r - mix(-1.3, 1.3, min(1., q * 1.9 + hash(vec2(row, seed)) * .35)), line = smoothstep(1.4 + px, .6, abs(fract(v.y / tall) * tall)) , lead = smoothstep(.10, 0., abs(run)); light = (line * .75 + .10 * step(.5, fract(v.x / 9.))) * step(run, 0.) + lead * 1.3; dark = .5 * gone * step(run, 0.); }
    else { float n = 7., cell = floor(at * n + seed * n), bend = (noise(vec2(l * .07, cell * 9.)) - .5) * .5, off = abs(fract(at * n + seed * n) - .5 - bend) * 6.28318 / n * l, thick = 5.5 * (1. - s) + 1.2, rift = smoothstep(thick + px, thick - px, off), lip = smoothstep(2.6 + px, .6, abs(off - thick)); light = lip * .8 + rift * .22 + smoothstep(.16, 0., s) * .4; dark = max(rift * .92, .25) * gone; if (light + rift < .02) discard; }
    // The middle, where the heroes stand, goes dark first; the border tells how far it reached.
    light *= gone * mix(max(0., 1. - q * 3.2), 1., smoothstep(.45, .85, s));
  } else if (kind == 7) {
    // A wedge of pressure: a hard front that runs outwards, streaks behind it, nothing before it.
    float q = h.z, front = 1. - pow(1. - min(1., q * 1.6 + .2), 3.), gone = pow(1. - q, 1.3), at = atan(p.y, p.x) / a.w; if (go > front) discard;
    float edge = smoothstep(.09, 0., front - go), body = smoothstep(.55, 0., front - go), streak = smoothstep(.62, .95, noise(vec2(at * 9., 4.) + a.xy)) * smoothstep(.2, .5, go); light = (edge * 1.25 + body * .07 + streak * body * .5 + rim * .3) * gone; dark = .55 * body * gone;
  } else if (kind == 8) {
    // A straight cut: it opens along its length and closes from its sides.
    float q = h.z, open_ = min(1., q * 2.6 + .25), half_ = a.w * pow(1. - q, .7), y = abs(p.y); if (go > open_ || y > half_) discard;
    float point = smoothstep(open_, open_ - .25, go), y1 = y / max(half_ * point, .5); if (y1 > 1.) discard; light = (smoothstep(.55, 1., y1) * 1.1 + smoothstep(.25, 0., y1) * .9 + .18) * pow(1. - q, 1.2); dark = .6 * (1. - q);
  } else if (kind == 9) {
    // Whose school a hero belongs to: graduations, teeth of a gear, steps of a grid, or a line that never runs the same way twice. It turns slowly under the feet; a short bow inside of it shows where the hero looks.
    float at = atan(p.y, p.x) / 6.28318, turn = at + time * .035, s = l / r; int way = int(m.y + .5); float line, wide = 1.55 + px;
    if (way == 0) line = smoothstep(wide, .4, abs(l - r * .84)) + step(.5, fract(turn * 36.)) * smoothstep(wide * 1.6, .8, abs(l - r * .93)) * (step(.75, fract(turn * 9.)) * .6 + .4);
    else if (way == 1) { float tooth = step(.42, fract(turn * 12.)), at_ = r * (.80 + .13 * tooth); line = smoothstep(wide * 1.3, .5, abs(l - at_)) + tooth * step(r * .80, l) * step(l, r * .93) * .35; }
    else if (way == 2) { float q = floor(turn * 20.), on = step(.22, fract(turn * 20.)), far = r * (.80 + .13 * step(.5, hash(vec2(q, floor(time * 1.5))))); line = on * smoothstep(wide * 1.4, .5, abs(l - far)); }
    else line = smoothstep(wide * 1.2, .4, abs(l - r * (.86 + .09 * (noise(vec2(cos(turn * 6.28318), sin(turn * 6.28318)) * 2.6 + time * .35) - .5) * 2.))) + .6 * smoothstep(wide, .4, abs(l - r * (.83 + .12 * (noise(vec2(cos(turn * 6.28318), sin(turn * 6.28318)) * 3.4 - time * .28 + 7.) - .5) * 2.)));
    float pool = smoothstep(.45, .95, s) * smoothstep(1., .9, s), foot = l / 15., look = abs(atan(p.x * sin(h.x) * -1. + p.y * cos(h.x), p.x * cos(h.x) + p.y * sin(h.x))), bow = smoothstep(.54, .50, look) * smoothstep(1.5 + px, .6, abs(l - r * .70)); light = max(line, bow * .55) * m.x * .66 + pool * .10 * m.x; dark = max(max(pool * .30, line * .45), exp(-foot * foot) * .5); if (light + dark < .01) discard;
  } else { float grain = noise(w * .3), cell = smoothstep(.42, .5, abs(fract(p.x / 14.) - .5)); light = rim * .95 + .30 + cell * .3; dark = .6 + .2 * grain; }
  // What a friend prepares has the colour of its faction and a border in the colour of the side.
  vec3 tone = kind == 0 && m.x < .5 ? mix(k.rgb, vec3(.16, .44, 1.), rim * .85) : k.rgb;
  oA = vec4(tone * .05, in_ * min(dark, 1.) * k.a); oE = vec4(tone * light, in_ * clamp(light * 1.35, 0., 1.) * k.a);
}`;

/** Above everything, in px of the canvas: bars, numbers, warning lines. */
export const TAG = { plain: 0, glyph: 1, bar: 2, dash: 3 } as const;
export const TAG_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; layout(location=2) in vec4 uv; layout(location=3) in vec4 color; layout(location=4) in vec4 more; uniform vec2 size; out vec2 t; out vec2 p; flat out vec4 a, c, k, m;
void main() { a = at; c = uv; k = color; m = more; vec2 e = q * 2. - 1.; p = e * at.zw; t = mix(uv.xy, uv.zw, q); float s = sin(more.x), o = cos(more.x); vec2 v = at.xy + vec2(o * p.x - s * p.y, s * p.x + o * p.y); v = v / size * 2. - 1.; gl_Position = vec4(v.x, -v.y, 0., 1.); }`;
export const TAG_FS = `${HEAD}in vec2 t; in vec2 p; flat in vec4 a, c, k, m; uniform sampler2D T; uniform float time; out vec4 o;
void main() {
  int kind = int(m.y + .5);
  if (kind == 1) { vec2 g = texture(T, t).rg; o = vec4(k.rgb * g.r, max(g.r, g.g * .85)) * k.a; return; }
  if (kind == 2) {
    // cut: health, health a moment ago, shield, parts. All of the whole.
    float x = (p.x + a.z) / (2. * a.z), one = 1. / a.z * .5; vec2 b = a.zw - abs(p); if (min(b.x, b.y) < 1.) { o = vec4(0., 0., 0., .82) * k.a; return; }
    vec3 v = vec3(.05, .055, .07); float top = smoothstep(-a.w, a.w, -p.y);
    if (x < c.x) v = k.rgb * (.72 + .45 * top); else if (x < c.x + c.z) v = vec3(.86, .93, 1.) * (.75 + .25 * top); else if (x < c.y) v = mix(vec3(1., .98, .94), vec3(.86, .10, .05), m.z);
    if (c.w > 1. && x < c.x + c.z) { float f = abs(fract(x * c.w + .5) - .5) / c.w; if (f < one * .9 && x > one * 2.) v *= .38; }
    o = vec4(v, 1.) * k.a; return;
  }
  if (kind == 3) { float run = step(.45, fract((p.x + a.z) / m.z - time * 3.)), edge = smoothstep(a.w, a.w * .4, abs(p.y)); o = vec4(k.rgb, 1.) * edge * mix(.35, 1., run) * k.a; return; }
  o = vec4(k.rgb, 1.) * k.a;
}`;

/** Ribbons behind shots and leaps, one strip each: a white-hot thread, the colour of the faction around it, and an edge in its manner. */
export const BAND_VS = `${HEAD}layout(location=0) in vec4 at; layout(location=1) in vec4 color; layout(location=2) in vec2 more; uniform vec4 view; out vec2 t; out vec4 k; flat out vec2 m; void main() { t = at.zw; k = color; m = more; vec2 p = (at.xy - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(p.x, -p.y, 0., 1.); }`;
export const BAND_FS = `${HEAD}in vec2 t; in vec4 k; flat in vec2 m; uniform sampler2D M; uniform float time; layout(location=0) out vec4 o; layout(location=1) out vec4 glow; ${NOISE}
void main() {
  float d = abs(t.x), a = k.a; int way = int(m.x + .5);
  if (way == 1) a *= smoothstep(.12, .5, noise(vec2(t.y * 13. - time * 9., t.x * 2.6 + m.y * 7.)) + .55 - t.y * .7);
  else if (way == 2) { a *= mix(1., step(.34, fract(t.y * 11. - time * 6.)), smoothstep(.05, .3, t.y)); d = floor(d * 4. + .5) / 4.; }
  else if (way == 3) d += (abs(fract(t.y * 9. + m.y * .37) - .5) - .25) * .7 * (t.x > 0. ? 1. : -1.);
  float core = smoothstep(.42, .10, d) * (1. - t.y), halo = pow(max(0., 1. - d), 1.8); if (halo + core <= .01) discard;
  vec3 c = (mix(k.rgb, vec3(1.), .8) * core * 1.1 + k.rgb * halo * .62) * a * (1. - .72 * smoothstep(.03, .12, texelFetch(M, ivec2(gl_FragCoord.xy), 0).b)); o = vec4(c, 0.); glow = vec4(c * .55, 0.);
}`;
