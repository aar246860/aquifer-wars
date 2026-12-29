import { GROUND_FS, HEAD, NOISE, PUFF_FS } from '../../../render/stage2/shaders';

/** The ground of the big maps; only the front that runs over it takes the colour of the hero it comes from. */
export const TINTED_FS = GROUND_FS.replace('uniform vec4 wave;', 'uniform vec4 wave; uniform vec3 tint;').replace('vec3(.05, .95, .86) * smoothstep(3.4', 'tint * smoothstep(3.4').replace('vec3(.75, 1., .98) * smoothstep(7.6', 'mix(tint, vec3(1.), .45) * smoothstep(7.6').replace('vec3(1., .66, .12) * smoothstep(2.1', 'tint * .7 * smoothstep(2.1');

/** Light and smoke as on the big maps, but thin where a body stands: whoever fights in the middle of a blow can still be told apart. */
export const SPARED_FS = `${PUFF_FS.replace('void main()', 'uniform sampler2D M; void paint()')}
void main() { paint(); float much = (f.y > .5 && f.y < 2.5) || f.y > 5.5 ? .74 : f.y < 3.5 ? .5 : 0., s = 1. - much * smoothstep(.03, .12, texelFetch(M, ivec2(gl_FragCoord.xy), 0).b); o *= s; glow *= s; }`;

/** Marks on the ground: warnings before a blow, fields that last, the aim of the player, rings under heroes. Written into colour and glow of the ground before anything stands on it. */
export const MARK = { warn: 0, field: 1, aim: 2, ring: 3, spring: 4, wall: 5 } as const;
export const MARK_VS = `${HEAD}layout(location=0) in vec2 q; layout(location=1) in vec4 at; layout(location=2) in vec4 how; layout(location=3) in vec4 color; layout(location=4) in vec4 more; uniform vec4 view; out vec2 p; out vec2 w; flat out vec4 a, h, k, m;
void main() {
  a = at; h = how; k = color; m = more; bool bar = how.y > 2.5; vec2 e = bar ? at.zw + 6. : vec2(at.z + 6.); p = (q * 2. - 1.) * e;
  float c = cos(how.x), s = sin(how.x); w = at.xy + vec2(c * p.x - s * p.y, s * p.x + c * p.y); vec2 v = (w - view.xy) / view.zw * 2. - 1.; gl_Position = vec4(v.x, -v.y, 0., 1.); }`;
export const MARK_FS = `${HEAD}in vec2 p; in vec2 w; flat in vec4 a, h, k, m; uniform float time; layout(location=0) out vec4 oA; layout(location=2) out vec4 oE; ${NOISE}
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
    light = rim * 1. + front * .55 + full * mix(.13, .30, m.x) + hatch * .13 + soft * .16 + .05; dark = .34 + .3 * rim;
  } else if (kind == 1) {
    float wave = .5 + .5 * sin(l * .16 - time * 4. + noise(w * .04) * 3.), cloud = noise(w * .035 + time * .25);
    light = rim * (.5 + .3 * sin(time * 5.)) + smoothstep(20., 0., d) * .16 + .07 * wave + .06 * cloud; dark = .2;
  } else if (kind == 2) { light = rim * .85 + .10 + smoothstep(14., 0., d) * .10; dark = .12; }
  else if (kind == 3) {
    // Under a hero: a broken ring, the gap shows where it looks.
    float at = atan(p.y, p.x), band = smoothstep(2.1 + px, 2.1 - px, abs(d - 3.)); if (m.x > .5) band *= step(.28, abs(at)); light = band * m.y; dark = band * .5; if (light < .01) discard;
  } else if (kind == 4) {
    // An altar: the ring closes while the water rises, then it stands full.
    float at = fract(atan(p.x, -p.y) / 6.28318 + 1.), done = step(at, h.z), band = smoothstep(3.4 + px, 3.4 - px, abs(d - 5.)), pool = smoothstep(r * .94 - 8., r * .94 - 12., l), rise = .5 + .5 * sin(l * .42 + time * (h.z >= 1. ? 5. : 1.6));
    light = band * mix(.12, .95, done) + (h.z >= 1. ? pool * (.24 + .20 * rise) : pool * (.03 + .07 * rise * h.z)); dark = .25 * pool + band * .5;
  } else { float grain = noise(w * .3), cell = smoothstep(.42, .5, abs(fract(p.x / 14.) - .5)); light = rim * .95 + .30 + cell * .3; dark = .6 + .2 * grain; }
  oA = vec4(k.rgb * .05, in_ * dark * k.a); oE = vec4(k.rgb * light, in_ * clamp(light * 1.35, 0., 1.) * k.a);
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
    if (x < c.x) v = k.rgb * (.72 + .45 * top); else if (x < c.x + c.z) v = vec3(.86, .93, 1.) * (.75 + .25 * top); else if (x < c.y) v = vec3(1., .92, .8);
    if (c.w > 1. && x < c.x + c.z) { float f = abs(fract(x * c.w + .5) - .5) / c.w; if (f < one * .9 && x > one * 2.) v *= .38; }
    o = vec4(v, 1.) * k.a; return;
  }
  if (kind == 3) { float run = step(.45, fract((p.x + a.z) / m.z - time * 3.)), edge = smoothstep(a.w, a.w * .4, abs(p.y)); o = vec4(k.rgb, 1.) * edge * mix(.35, 1., run) * k.a; return; }
  o = vec4(k.rgb, 1.) * k.a;
}`;
