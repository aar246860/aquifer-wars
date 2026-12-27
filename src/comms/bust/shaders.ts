/** GLSL of the painted portraits. The mesh only turns and catches light; what one sees is the brushwork of the reference sheet. */
export const SCREEN = /* glsl */ `
out vec2 at;
void main() { at = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(at * 2. - 1., 0., 1.); }`;

/** Three stiff parts: body, head, jaw. */
export const VERTEX = /* glsl */ `
in vec4 facing; in vec2 share; uniform mat4 bodyAt, headAt, jawAt;
out vec3 vRest, vNormal, vView;
void main() {
  vec4 p = vec4(position, 1.);
  mat4 top = headAt * (1. - share.y) + jawAt * share.y, m = bodyAt * (1. - share.x) + top * share.x;
  vec4 w = m * p; vRest = position; vNormal = mat3(m) * facing.xyz; vView = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const NOISE = /* glsl */ `
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;

/** The paint, and light in hard steps on top of it. Below one half the opacity of the paint is its outline, above what glows. */
export const FRAGMENT = /* glsl */ `
in vec3 vRest, vNormal, vView; out vec4 o;
uniform sampler2D paint; uniform vec3 view; uniform vec2 rows;
uniform vec3 key, shade, bounce, glowColor, alarm; uniform float keyLevel, time, glow, flash, joined, bars[16], launch; uniform int pattern;
${NOISE}
/** How bright a lamp burns at this place, by mood. */
float lamps(vec3 p) {
  float k = .92 + .08 * sin(time * 1.7 + p.y * .3);
  if (pattern == 1) k = .55 + 1.5 * bars[clamp(int(abs(p.x) * 1.1), 0, 15)];
  else if (pattern == 2) k = 1.15;
  else if (pattern == 3) k = .35 + 1.1 * step(.45, fract(time * 2.4));
  else if (pattern == 4) k = .35 + .9 * step(.35, h2(vec2(floor(time * 14.), 3.)));
  else if (pattern == 5) k = 1.1 + .8 * sin(length(p.xy + vec2(0., 14.)) * 1.3 - time * 14.);
  else if (pattern == 6) k = .75 + 1.2 * smoothstep(.75, 1., sin(p.y * .45 + time * 6.));
  return k;
}
void main() {
  vec4 t = texture(paint, vec2(vRest.x * view.x + vRest.z * view.y + view.z, vRest.y * rows.x + rows.y));
  vec3 v = normalize(vView), n = normalize(vNormal); float nv = dot(n, v);
  // The mesh is a little larger than the painting.
  float cover = clamp((t.a - .25) / max(fwidth(t.a), .02) + .5, 0., 1.), lit = max(t.a * 2. - 1., 0.);
  if (cover < .05) discard;
  vec3 base = pow(t.rgb, vec3(2.2)); float l = dot(base, vec3(.3, .59, .11));
  // Brush strokes break up every edge of the light.
  float grain = soft(vRest.xy * vec2(1.1, 3.2) + vRest.z * 1.7) - .5, fall = dot(n, key) + .22 * grain;
  float step1 = smoothstep(-.06, .03, fall), step2 = smoothstep(.55, .66, fall);
  vec3 col = base * mix(shade * .66, vec3(1.06), step1) * (1. + .34 * step2) * keyLevel;
  col += (base * 1.5 + .012) * bounce * 4. * smoothstep(.15, .7, -n.y + .2 * grain);
  col += alarm * smoothstep(.42, .56, dot(n, normalize(vec3(-.7, .6, .35))) + .2 * grain) * (.02 + .9 * l);
  vec3 fire = mix(base * 1.25, glowColor * (.2 + .9 * l), .35);
  fire = mix(fire, vec3(.08, .95, .5) * (.25 + l), joined * .85);
  col = mix(col, fire * glow * lamps(vRest) + vec3(1., .9, .8) * flash * l * .5, lit);
  col += glowColor * launch * (.004 + .5 * l) * smoothstep(.6, .15, nv);
  o = vec4(col, cover);
}`;

/** Takes what is brighter than white, for the glow around lamps. */
export const BRIGHT = /* glsl */ `
in vec2 at; out vec4 o; uniform sampler2D src;
void main() { vec3 c = vec3(0); vec2 p = 1. / vec2(textureSize(src, 0)); for (int y = -1; y < 2; y += 2) for (int x = -1; x < 2; x += 2) c += min(texture(src, at + vec2(x, y) * p).rgb, 12.); c *= .25; float m = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(.95, 1.9, m), 1.); }`;
export const BLUR = /* glsl */ `
in vec2 at; out vec4 o; uniform sampler2D src; uniform vec2 way;
void main() { vec3 c = texture(src, at).rgb * .1964; vec2 s = way / vec2(textureSize(src, 0)); c += (texture(src, at + s * 1.411).rgb + texture(src, at - s * 1.411).rgb) * .2969 + (texture(src, at + s * 3.294).rgb + texture(src, at - s * 3.294).rgb) * .0945 + (texture(src, at + s * 5.176).rgb + texture(src, at - s * 5.176).rgb) * .0104; o = vec4(c, 1.); }`;

/** The hall behind the figure in broad, hard strokes; painted once for each faction. */
export const HALL = /* glsl */ `
in vec2 at; out vec4 o; uniform vec3 deep, haze, light; uniform float seed; uniform int faction;
${NOISE}
float edge(float d) { return smoothstep(.004, -.004, d); }
void main() {
  vec2 rough = vec2(soft(at * 34. + seed), soft(at * 34. + seed + 9.)) - .5, p = at + rough * .012, q = p - vec2(.5, .56);
  float stroke = soft(vec2(p.x * 5. + p.y * 9., p.y * 46. - p.x * 20.) + seed);
  // Light falls in from the left, behind the shoulder.
  float beam = floor(4. * smoothstep(.95, .05, length((p - vec2(.24, .8)) * vec2(1., .8))) + .5 * stroke) / 4.;
  vec3 c = mix(deep, haze, beam);
  if (faction == 0) {
    // Arches and the arcs of an instrument.
    float r = length(q); c = mix(c, deep * .7, .7 * edge(abs(r - .47) - .035)); c += light * .16 * edge(abs(r - .405) - .003) + light * .1 * edge(abs(r - .55) - .0025);
    c += light * .22 * edge(abs(r - .43) - .012) * step(.72, fract(atan(q.y, q.x) * 11.5)) * step(0., q.x + .1);
  } else if (faction == 1) {
    // Girders before the glow of a furnace.
    c += light * .34 * pow(clamp(1. - p.y * 1.25, 0., 1.), 2.) * (.7 + .5 * stroke);
    for (int i = 0; i < 4; i++) { float f = float(i); c = mix(c, deep * .55, .85 * edge(abs(p.x - .06 - .31 * f + .1 * (p.y - .5) * (f - 1.5)) - .028)); }
    c = mix(c, deep * .5, .9 * edge(abs(p.y - .8 - .16 * (p.x - .5)) - .03));
    c += light * .22 * edge(max(abs(fract(p.x * 7.) - .5) - .16, abs(p.y - .47) - .012)) * step(.4, h2(vec2(floor(p.x * 7.), seed)));
  } else if (faction == 2) {
    // Facets of a dark wall with light in some of the joints.
    vec2 g = vec2(p.x + p.y * .5, p.y - p.x * .3) * 4.2, i = floor(g), f = fract(g); float k = h2(i + seed);
    c *= .6 + .7 * k * (f.x + f.y > 1. ? 1. : .72); c += light * (k > .7 ? .3 : .05) * step(min(f.x, f.y), .035);
  } else {
    // Shards.
    for (int i = 0; i < 9; i++) { float f = float(i), x = h2(vec2(f, seed)), w = .04 + .07 * h2(vec2(f, seed + 2.)), top = .45 + .6 * h2(vec2(f, seed + 4.)), lean = (h2(vec2(f, seed + 6.)) - .5) * .7, d = p.x - x - lean * p.y, wide = w * clamp((top - p.y) * 4., 0., 1.);
      if (abs(d) < wide) c = mix(c, d < wide * -.2 ? haze * 1.1 + light * .16 : deep * 1.3, .75); }
  }
  c *= .82 + .36 * stroke;
  o = vec4(c, 1.);
}`;

/** Puts it together and sends it through the channel. */
export const COMPOSE = /* glsl */ `
in vec2 at; out vec4 o;
uniform sampler2D src, bloom, hall; uniform vec2 size, sway; uniform vec3 tone, ink, rim; uniform float time, tear, fringe, snow, red, vignette, contrast, heat, crack, ring, weak, bars[16], voice, launch, pace, halo, dusk, lines; uniform int faction, focus;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/** Leaves the painting as it is and only bends what is brighter than its lights. */
vec3 film(vec3 x) { return mix(x, .6 + .4 * (1. - exp(-(x - .6) / .4)), step(.6, x)); }
vec3 shot(vec2 p) {
  vec4 f = texture(src, p);
  // Hard light from behind along the outline: broad on the side it comes from, a hair on the other.
  float wide = .85 + .3 * sin(p.y * 31. + p.x * 13.), a = f.a - min(f.a, texture(src, p + vec2(-.017, .011) * wide).a), z = f.a - min(f.a, texture(src, p + vec2(.006, .004)).a);
  f.rgb += rim * max(a, z * .6) * (.1 + 1.1 * sqrt(dot(f.rgb, vec3(.3, .59, .11))));
  vec3 b = texture(hall, (p - .5) * .86 + .5 + sway).rgb;
  // Everything here stays behind the figure.
  b *= 1. - .62 * dusk;
  float off = length((p - vec2(.5, .56)) * vec2(size.x / size.y, 1.));
  b += tone * (halo * .17 * exp(-off * off * 11.) + dusk * .13 * smoothstep(.55, 0., p.y));
  if (pace > 0.) { float y = p.y * 30. + p.x * 5., i = floor(y), k = h(vec2(i, 7.)); b += tone * pace * .2 * step(.62, k) * smoothstep(.5, .38, abs(fract(y) - .5)) * smoothstep(.45, 1., fract(p.x * .8 + time * (1. + k) + k * 9.)); }
  if (ring != 0.) for (int i = 0; i < 2; i++) { float k = ring < 0. ? .3 + .3 * float(i) : fract(time * .55 + .5 * float(i)); b += tone * .5 * (1. - k) * smoothstep(.011, .003, abs(off - .18 - k * .55)); }
  if (launch > 0.) {
    vec2 q = p - vec2(.5, .56); float r = length(q * vec2(size.x / size.y, 1.)), a = atan(q.y, q.x);
    float w = faction == 0 ? .5 + .5 * sin(r * 46. - time * 13.) : faction == 1 ? step(.5, fract(p.x * 9.)) * step(.5, fract(p.y * 9. - time * 2.)) : faction == 2 ? smoothstep(.75, 1., sin(a * 12. + time * 3.)) + smoothstep(.02, 0., abs(fract(r * 5. - time * 1.2) - .5)) : smoothstep(.6, 1., sin(a * 9. + r * 24. - time * 9.));
    b += tone * launch * (.2 * w + .42 * exp(-r * r * 9.));
  }
  return b * (1. - f.a) + f.rgb + texture(bloom, p).rgb * .4;
}
void main() {
  vec2 p = at; float row = floor(at.y * size.y / 6.), t = floor(time * 18.);
  // The picture slips sideways in bands when the signal tears.
  if (tear > 0.) { float g = h(vec2(row * .37, t)), b = h(vec2(floor(at.y * 7.), t)); p.x += tear * ((g > .72 ? (g - .86) * .5 : 0.) + (b > .8 ? (b - .9) * 1.1 : 0.)); p.y += tear * (h(vec2(t, 3.)) > .85 ? .05 : 0.); }
  if (heat > 0.) p.x += heat * .006 * sin(at.y * 40. + time * 9.);
  float e = fringe * (.004 + .01 * abs(at.x - .5));
  vec3 c = e > 0. ? vec3(shot(p + vec2(e, 0)).r, shot(p).g, shot(p - vec2(e, 0)).b) : shot(p);
  c = film(c);
  c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), contrast);
  float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, .95);
  c = mix(c, vec3(l) * vec3(1.25, .3, .22), red * .32) + vec3(.16, .0, .0) * red * (1. - l);
  if (heat > 0.) c += heat * vec3(.34, .14, .03) * smoothstep(.45, .9, h(floor(vec2(at.x * 18., at.y * 14. - time * 9.)) * .7) * smoothstep(.0, .8, at.y + .2)) * .45;
  if (crack > 0.) { float a = 1.; for (int i = 0; i < 5; i++) { float f = float(i), x = .5 + (h(vec2(f, 2.)) - .5) * 1.3 + (at.y - .5) * (h(vec2(f, 5.)) - .5) * 1.8 + .05 * abs(fract(at.y * 5. + f * .3) - .5); a = min(a, abs(at.x - x)); } c += ink * crack * smoothstep(.007, .001, a) * .8; }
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
