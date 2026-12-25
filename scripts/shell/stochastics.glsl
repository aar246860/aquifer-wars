
// Ends of a match for the stochastics. won 1: crystals have grown over the aquifer, contours of the variance glow on the hills, and the
// nest stands open. won 0: the crystals are grey and broken, and the nest has gone down with the ground.
const vec3 VIOLET = vec3(.55, .20, 1.), MINT = vec3(.10, 1., .56), NEST = vec3(3.6, 0., 25.);
const float CELL = 5.2;
float bank(float z) { return .4 + 1.5 * sin(z * .16) + .4 * sin(z * .47 + 1.); }
float pit(vec2 g) { vec2 q = g - NEST.xz + vec2(0., 3.); q.x *= .72; float a = atan(q.y, q.x); return length(q) - 7.2 - .9 * sin(a * 3. + 2.) - .5 * sin(a * 7.); }
/** Smooth like an estimate between boreholes: hills beside a valley with a brook. */
float hills(vec2 g) { float v = abs(g.x - bank(g.y)); return 3.4 * noise(vec3(g * .13, 2.)) * smoothstep(1.5, 9., v) + 1.1 * noise(vec3(g * .31, 6.)) * smoothstep(1., 5., v) + .5 * smoothstep(.8, 3., v) - .45 + .012 * max(g.y - 10., 0.) * smoothstep(3., 14., v); }
float ground(vec2 g) {
  float h = hills(g); if (won > .5) return h;
  float d = pit(g), s = d - .5 * noise(vec3(g * 1.7, 5.));
  return h - 8. * smoothstep(.4, -2.6, s) - .9 * smoothstep(4.2, .3, s) - .30 * smoothstep(.12, .0, abs(fract(d * .42 + .25 * noise(vec3(g * .6, 2.))) - .5) * 2.) * smoothstep(9., 1., d);
}
vec3 turned(vec3 p, vec2 way, float a) { vec3 axis = vec3(way.y, 0., -way.x); float c = cos(a), s = sin(a); return p * c + cross(axis, p) * s + axis * dot(axis, p) * (1. - c); }
/** Six columns from one root, leaning apart. k makes every cluster another one. */
vec2 cluster(vec3 p, float k, float size) {
  float hull = length(p - vec3(0., 2.2 * size, 0.)) - 3.6 * size; if (hull > 1.5) return vec2(hull, 17.);
  float d = 99.; p.y += .3;
  for (int i = 0; i < 6; i++) {
    float f = float(i), a = k * 40. + f * 2.4, u = h31(vec3(k * 9., f, 1.)), H = size * (i == 0 ? 4.6 + 1.6 * u : 1.4 + 2.6 * u), R = size * (i == 0 ? .44 : .20 + .15 * u); vec3 q = turned(p, vec2(cos(a), sin(a)), -(i == 0 ? .10 : .34 + .3 * u));
    if (won < .5 && u > .35) { float stump = H * (.25 + .4 * h31(vec3(k, f, 8.))); d = min(d, max(hexagon(q, R, H, R * 2.), (q.y - stump - .5 * R * noise(q * 4.) + .4 * q.x) * .8)); } else d = min(d, hexagon(q, R, H, R * 2.2));
  }
  return vec2(d * .85, 17.);
}
/** Ribs that close over the brood like fingers. */
vec2 nest(vec3 p) {
  float reach = length(p - vec3(0, 2.5, 0)) - 8.; if (reach > 2.) return vec2(reach, 0.);
  p.xz = rot(.36) * p.xz; vec2 r = vec2(99., 0.); float a = atan(p.z, p.x), w = PI / 4.5;
  for (int i = -1; i < 2; i++) {
    float j = floor(a / w) + float(i), b = (j + .5) * w, u = h31(vec3(mod(j, 9.), 4., 4.)); vec3 q = p; q.xz = rot(-b) * q.xz;
    if (won < .5) { q.x -= .8 * u; q.xy = rot(-.35 * u) * q.xy; }
    float R = 4.7 + .7 * u; vec2 c = q.xy - vec2(1.1, 1.0); float e = atan(c.y, c.x), thick = mix(.50, .05, clamp((e + .5) / 2.6, 0., 1.)), end = won > .5 ? 2.15 : .7 + 1.1 * u;
    float d = length(vec2(length(c) - R, q.z)) - thick * (1. + .05 * sin(e * 34.)); r = near(r, vec2(max(d, max(e - end, -.6 - e) * 3.) * .7, 18.));
  }
  if (won > .5) for (int i = 0; i < 7; i++) { float f = float(i), k = f * 2.4; r = near(r, vec2(length((p - vec3(cos(k) * (.5 + .42 * f), .9 + 1.0 * h31(vec3(f, 2., 2.)), sin(k) * (.5 + .42 * f))) * vec3(1., .82, 1.)) - .95 + .05 * f, 5.)); }
  return r;
}
vec2 map(vec3 p) {
  vec2 r = vec2((p.y - ground(p.xz) - .05 * fbm(vec3(p.xz * 2.2, 1.))) * (won > .5 ? .7 : pit(p.xz) < 2. ? .24 : .42), 1.);
  r = near(r, vec2(p.y + (won > .5 ? .16 : 6.9), 10.));
  if (p.y < 14. && p.z > 2.) {
    vec2 i = floor(p.xz / CELL);
    for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) {
      vec2 j = i + vec2(a, b) * sign(fract(p.xz / CELL) - .5 + 1e-4); float k = h31(vec3(j, 3.)), u = h31(vec3(j, 7.)); vec2 mid = (j + .5 + (vec2(k, u) - .5) * .5) * CELL;
      if (h31(vec3(j, 21.)) < .22 || mid.y < 7. || abs(mid.x - bank(mid.y)) < 2.5 || length(mid - NEST.xz) < 7.4 || (won < .5 && pit(mid) < -.8)) continue;
      float size = (.62 + .6 * u) * (1. + .022 * mid.y); vec3 q = p - vec3(mid.x, ground(mid) - .1, mid.y);
      if (won < .5) { float d = pit(mid); vec2 way = normalize(NEST.xz - vec2(0., 3.) - mid + .01); q = turned(q, way, -smoothstep(8., -1., d) * (.4 + .7 * k)); }
      r = near(r, cluster(q, k, size));
    }
  }
  return near(r, nest(p - NEST - vec3(0., won > .5 ? hills(NEST.xz) - .2 : -5.4, won > .5 ? 0. : -2.4)));
}
Place place() {
  if (won > .5) return Place(vec3(-1.4, 3.0, -3.), vec3(.9, 4.0, 14.), 1.25, normalize(vec3(-.40, .42, .62)), vec3(1.5, 1.15, 2.3), vec3[3](NEST + vec3(0., 3., -1.), vec3(-4., 6., -3.), vec3(-6., 5., 16.)), vec3[3](MINT * 42., vec3(.8, .75, 1.) * 34., vec3(.75, .5, 1.) * 60.), vec3(.20, .15, .30), vec3(.05, .08, .08), 95.);
  return Place(vec3(-2.0, 8.2, -3.), vec3(1.2, 3.6, 14.), 1.25, normalize(vec3(-.42, .70, .30)), vec3(2.0, 2.0, 2.2), vec3[3](NEST + vec3(-1., 1.4, -6.), vec3(-6., 8., -2.), vec3(-4., 5., 20.)), vec3[3](vec3(.75, .80, .88) * 70., vec3(.6, .62, .75) * 90., vec3(.4, .38, .5) * 30.), vec3(.24, .24, .28), vec3(.035, .035, .04), 95.);
}
vec3 skyward(vec3 d) {
  float up = max(d.y, 0.), cloud = fbm(vec3(d.xz / (up + .16) * 1.1, 7.));
  if (won < .5) return mix(vec3(.016, .016, .022), vec3(.125, .120, .135), exp(-pow(up * 5., 1.2)) * .75) * (.35 + 1.1 * cloud);
  vec3 c = mix(vec3(.022, .012, .060), vec3(.24, .085, .34), exp(-pow(up * 4.6, 1.2))) * (.35 + 1.0 * cloud); float curtain = d.x * 3.2 + .9 * sin(d.x * 5. + 2.) + 1.6 * fbm(vec3(d.x * 2., up * 1.2, 3.));
  return c + MINT * .22 * pow(.5 + .5 * sin(curtain * 3.2), 4.) * smoothstep(.05, .22, up) * smoothstep(.75, .28, up) + VIOLET * .22 * exp(-pow((d.x - .10) * 3., 2.)) * exp(-up * 6.);
}
void matter(float id, vec3 p, inout vec3 n, float t, inout Stuff s) {
  float grain = fbm(p * 3.1);
  if (id == 1.) {
    float cutaway = won > .5 ? 0. : smoothstep(-.6, -2.4, p.y); s.base = (won > .5 ? mix(vec3(.055, .040, .080), vec3(.12, .085, .15), grain) : mix(vec3(.085, .080, .080), vec3(.17, .155, .15), grain)) * (.65 + .7 * noise(p * 13.));
    s.base = mix(s.base, mix(vec3(.10, .072, .055), vec3(.30, .215, .155), smoothstep(.3, .7, noise(vec3(p.y * 2.4, p.xz * .12)))) * (.6 + .7 * grain), cutaway); s.rough = .7;
    // Contours of equal variance, every fifth one brighter.
    float e = .05, h = hills(p.xz); vec2 g = vec2(hills(p.xz + vec2(e, 0.)) - h, hills(p.xz + vec2(0., e)) - h) / e; float q = h / .32, slope = max(length(g) / .32, .05), w = abs(fract(q + .5) - .5) / slope, px = .0013 * t, big = mod(floor(q + .5), 5.) < .5 ? 1. : 0.;
    float hold = won > .5 ? 1. : .06 * smoothstep(.45, .62, noise(vec3(p.xz * .5, 4.))) * smoothstep(0., 2., pit(p.xz));
    s.glow = hold * smoothstep(75., 18., t) * smoothstep(-.12, .15, h) * mix(VIOLET * 1.1, MINT * 1.4, big) * (smoothstep(.045 + px, .012 + px * .4, w) * (1. + big) + .06 * exp(-w * 7.));
  }
  else if (id == 17.) {
    float rise = clamp((p.y - ground(p.xz)) / 5., 0., 1.), vein = smoothstep(.50, .8, noise(p * vec3(3.4, .8, 3.4))), edge = smoothstep(.04, .5, length(normal(p, .035 + .0012 * t) - n));
    if (won > .5) { s.base = mix(vec3(.05, .015, .10), vec3(.22, .08, .42), rise); s.rough = .16; s.glow = VIOLET * (.015 + .20 * rise * rise + .28 * vein * rise) + mix(MINT, vec3(.72, .45, 1.), smoothstep(0., .6, rise)) * .55 * edge + MINT * .10 * pow(1. - rise, 3.); }
    else { s.base = mix(vec3(.10, .10, .115), vec3(.34, .33, .36), .5 * rise + .5 * vein) * (.6 + .6 * grain) + .16 * edge; s.rough = .42; }
  }
  else if (id == 18.) { s.base = (won > .5 ? mix(vec3(.07, .025, .11), vec3(.60, .50, .42), smoothstep(2.4, 6.4, p.y)) : mix(vec3(.13, .11, .12), vec3(.36, .33, .30), grain)) * (.6 + .6 * grain); s.rough = .4; }
  else if (id == 5.) { float f = .5 + .5 * noise(p * 1.8); s.base = vec3(.02, .10, .06); float rim = pow(1. - abs(n.z), 1.5); s.glow = MINT * (.18 + .55 * f * f + .75 * rim); s.rough = .15; }
  else if (id == 10.) { s.base = won > .5 ? vec3(.012, .02, .03) : vec3(.03, .03, .032); s.rough = .07; s.glow = won > .5 ? MINT * .015 : vec3(0); }
}
vec3 air(vec3 c, vec3 o, vec3 d, float t) {
  float fog = 1. - exp(-pow(max(t - 10., 0.) * (won > .5 ? .0115 : .019), 1.3)); c = mix(c, skyward(normalize(vec3(d.x, max(d.y, .02), d.z))) * .9, t > 94. ? 0. : fog); float far = min(t, 60.);
  if (won > .5) return c + MINT * .028 * halo(o, d, NEST + vec3(0., 2.4, 0.), far) + VIOLET * .010 * halo(o, d, vec3(-7., 4., 24.), far);
  float sum = 0.; for (int i = 0; i < 26; i++) { float s = 7. + float(i); if (s > t) break; vec3 q = o + d * s; sum += smoothstep(3., -3., pit(q.xz)) * smoothstep(.46, .8, fbm(vec3(q.x * .42, q.y * .26, q.z * .42))) * exp(-max(q.y, 0.) * .22) * .6; }
  return mix(c, vec3(.15, .148, .16), 1. - exp(-sum * .10)) + MINT * .004 * halo(o, d, NEST + vec3(0., -4., -3.), far);
}
