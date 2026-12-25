
// Ends of a match for the analyticals. won 1: the water level is a mirror, and the great ring of the well function is lit.
// won 0: the ring has broken, a fault has cut the mirror, and the water runs into it.
const vec3 RING = vec3(-3.4, 8.8, 34.);
const vec3 SUN = vec3(1., .74, .42);
float fault(float z) { return 1.5 + 1.1 * sin(z * .21 + .5) + .35 * sin(z * .83) + .12 * sin(z * 2.9); }
/** Distance to the edge of the open fault, negative inside; on the plan. */
float rift(vec2 g) { return (abs(g.x - fault(g.y)) - .55 - .9 * noise(vec3(g.y * .5, 1., 3.)) - .25 * noise(vec3(g * 2.6, 5.))) * .7; }

/** Bands of brass about the z axis: r the radius, w half the breadth, h half the depth, with graduations on the front. */
float hoop(vec3 p, float r, float w, float h, float marks) { float a = atan(p.y, p.x) * marks / PI, l = length(p.xy); return box2(vec2(l - r, p.z), vec2(w, h)) - .03 + .05 * smoothstep(.12, .05, abs(fract(a) - .5)) * step(r - w * .1, l); }
vec2 instrument(vec3 p) {
  float reach = max(length(p.xy) - 11., abs(p.z) - 6.); if (reach > 2.) return vec2(reach, 0.);
  // Lost, a third of the great ring is missing.
  float a = atan(p.y, p.x), gone = won > .5 ? -9. : min(a + .12 - .10 * noise(vec3(p.xy * 2., 1.)), 1.35 - .14 * noise(vec3(p.xy * 2.3, 8.)) - a) * 8.;
  vec2 r = vec2(max(hoop(p, 9.3, .62, .55, 60.), gone), 4.);
  r = near(r, vec2(max(box2(vec2(length(p.xy) - 8.45, p.z), vec2(.07, .16)), gone), 5.));
  r = near(r, vec2(max(box2(vec2(length(p.xy) - 9.3, abs(p.z) - .6), vec2(.10, .04)), gone), 5.));
  for (int i = 0; i < 8; i++) { float k = (float(i) + .5) * PI / 4.; r = near(r, vec2(max(length(p - vec3(cos(k), sin(k), 0.) * 10.1) - .42, gone), 4.)); }
  vec3 q = p; q.xz = rot(won > .5 ? .72 : 1.2) * q.xz; if (won < .5) { q.y += 2.2; q.xy = rot(.5) * q.xy; }
  r = near(r, vec2(hoop(q, 7.0, .30, .42, 36.), 4.));
  q = p; q.yz = rot(won > .5 ? .85 : 1.35) * q.yz; if (won < .5) { q.y += 4.4; q.x -= 1.6; q.xy = rot(-.4) * q.xy; }
  return near(r, vec2(hoop(q, 5.4, .24, .34, 24.), 4.));
}
/** A fluted column with a lamp; k is its number. */
vec2 pillar(vec3 p, float k) {
  float H = 8.2; if (won < .5) { p.xy = rot((h31(vec3(k, 3., 1.)) - .5) * .32) * p.xy; H = mix(2.2, 9., h31(vec3(k, 1., 5.))); }
  float hull = max(length(p.xz) - 1.5, p.y - H - 1.8); if (hull > 1.2) return vec2(hull, 0.);
  float a = atan(p.z, p.x), broken = won < .5 ? .7 * noise(vec3(p.xz * 1.6, k)) : 0.;
  vec2 r = vec2(max(length(p.xz) - .72 + .045 * abs(sin(a * 8.)) + .012 * p.y, p.y - H + broken), 3.);
  r = near(r, vec2(octo(p - vec3(0, .1, 0), 1.25, .42), 3.)); r = near(r, vec2(octo(p - vec3(0, .72, 0), 1.0, .2), 4.));
  if (won > .5) { r = near(r, vec2(octo(p - vec3(0, H, 0), 1.05, .26), 4.)); r = near(r, vec2(octo(p - vec3(0, H + .42, 0), 1.25, .16), 3.)); r = near(r, vec2(length(p - vec3(0, H + 1.1, 0)) - .46, 13.)); r = near(r, vec2(box2(vec2(length((p - vec3(0, H + 1.1, 0)).xy) - .72, p.z), vec2(.05, .09)), 4.)); }
  return r;
}
vec2 map(vec3 p) {
  vec2 r = vec2(p.y, 10.);
  if (won < .5) {
    float q = rift(p.xz), sag = .9 * exp(-max(q, 0.) * 1.7), d = max(p.y + sag, -q); r = vec2(d * .6, p.y < -sag - .05 && q < .35 ? 14. : 10.);
    r = near(r, vec2((p.y + 10. + 2. * noise(p * .5)) * .7, 2.));
  }
  // Colonnades on either side.
  float side = p.x > 0. ? 1. : -1., c = 9., k = floor((p.z - 4.) / c); vec3 q = p - vec3(side * 10.2 - 1., 0., 0.);
  if (p.z > 1.) for (int i = 0; i < 2; i++) { float j = max(k + float(i) * sign(fract((p.z - 4.) / c) - .5 + 1e-4), 0.); if (j > 7.) continue; r = near(r, pillar(q - vec3(0., 0., 4. + (j + .5) * c), j * 2. + side)); }
  vec3 m = p - RING;
  if (won < .5) { m.y += 1.9; m.xy = rot(-.16) * m.xy; m.yz = rot(.10) * m.yz; }
  vec2 g = instrument(m); if (won < .5) g.x *= .8; r = near(r, g);
  if (won < .5) {
    // The piece that has fallen out of the ring.
    vec3 s = p - vec3(9.6, -6.6, 22.); s.yz = rot(.22) * s.yz; s.xy = rot(.62) * s.xy; float a = atan(s.y, s.x), l = length(s) - 11.;
    if (l > 2.) r = near(r, vec2(l, 0.)); else r = near(r, vec2(max(hoop(s, 9.3, .62, .55, 60.), max(a - 1.72, .72 - a) * 8.) * .8, 4.));
  }
  vec3 b = p - vec3(RING.x, 0., RING.z);
  r = near(r, vec2(octo(b - vec3(0, .1, 0), 5.6, .34), 3.)); r = near(r, vec2(octo(b - vec3(0, .7, 0), 4.2, .32), 3.)); r = near(r, vec2(octo(b - vec3(0, 1.24, 0), 2.6, .26), 3.)); r = near(r, vec2(octo(b - vec3(0, 1.0, 0), 4.3, .05), 4.));
  if (won > .5) r = near(r, vec2(disc(b - vec3(0, 9., 0), .75 + .06 * sin(p.y * 2.4), 7.8), 15.));
  r = near(r, vec2(disc(b - vec3(0, 1.8, 0), 1.25, .55), 4.));
  if (won > .5) r = near(r, vec2(disc(b - vec3(0, 16.6, 0), 1.1, .5), 4.));
  vec3 e = p - vec3(-21., 0., 47.); if (won < .5) e.xy = rot(.09) * e.xy; r = near(r, observatory(e));
  e = p - vec3(15.5, won > .5 ? 0. : -1.6, 44.); if (won < .5) e.xy = rot(-.2) * e.xy; return near(r, observatory(e));
}
Place place() {
  vec3 c = RING;
  if (won > .5) return Place(vec3(-1.2, 2.7, -3.), vec3(.9, 4.6, 14.), 1.25, normalize(vec3(-.34, .30, .80)), vec3(3.3, 2.2, 1.25), vec3[3](c + vec3(0., 0., -3.), vec3(-4., 7., -3.), vec3(6., 3., 8.)), vec3[3](TEAL * 90., vec3(.6, .8, .95) * 26., TEAL * 6.), vec3(.22, .30, .33), vec3(.06, .08, .08), 95.);
  return Place(vec3(-1.6, 4.2, -3.), vec3(1.0, 2.7, 14.), 1.25, normalize(vec3(-.45, .70, .30)), vec3(.95, 1.12, 1.25), vec3[3](vec3(fault(12.), -4., 12.), vec3(-6., 8., -2.), vec3(fault(26.), -4., 26.)), vec3[3](TEAL * 26., vec3(.5, .65, .75) * 60., TEAL * 40.), vec3(.14, .18, .20), vec3(.02, .035, .04), 95.);
}
vec3 skyward(vec3 d) {
  float up = max(d.y, 0.), cloud = fbm(vec3(d.xz / (up + .16) * 1.1, 4.)); vec3 s = normalize(vec3(-.10, .13, 1.));
  if (won > .5) {
    float k = max(dot(d, s), 0.); vec3 c = mix(vec3(.018, .085, .115), vec3(.44, .32, .19), exp(-pow(up * 3.4, 1.2))) * (.35 + 1.05 * cloud);
    return c + SUN * (.75 * pow(k, 60.) + .20 * pow(k, 6.));
  }
  return mix(vec3(.012, .019, .024), vec3(.105, .125, .135), exp(-pow(up * 4.6, 1.2)) * .8) * (.3 + 1.15 * cloud);
}
void matter(float id, vec3 p, inout vec3 n, float t, inout Stuff s) {
  float grain = fbm(p * 3.1);
  if (id == 3.) { float g = abs(fract(p.y * .8) - .5); s.base = vec3(.50, .49, .45) * (.55 + .6 * grain) * (won > .5 ? 1. : .55) * (.75 + .25 * smoothstep(.0, .03, g)); s.rough = .62; }
  else if (id == 4.) { s.base = won > .5 ? vec3(.86, .57, .22) * (.75 + .4 * noise(p * 5.)) : mix(vec3(.46, .33, .18), vec3(.10, .23, .20), smoothstep(.42, .62, fbm(p * .9))) * (.6 + .5 * grain); s.metal = 1.; s.rough = won > .5 ? .24 + .2 * grain : .42; }
  else if (id == 5.) { s.glow = won > .5 ? TEAL * 4.2 + vec3(.5) : vec3(.01, .03, .03); s.base = vec3(.02, .05, .05); }
  else if (id == 13.) s.glow = SUN * 3.4;
  else if (id == 15.) { float run = .5 + .5 * sin(p.y * 1.7 + 3. * noise(p * 1.4)); s.glow = WATER * (1.1 + 1.6 * run) + TEAL * .7; }
  else if (id == 14.) { float fall = noise(vec3(p.x * 5., p.y * .55, p.z * 5.)), deep_ = smoothstep(.2, -5., p.y); s.base = mix(vec3(.05, .12, .14), vec3(.72, .82, .84), smoothstep(.45, .8, fall) * (1. - .5 * deep_)); s.rough = .35; s.glow = TEAL * .10 * deep_ + vec3(.10, .15, .16) * smoothstep(.55, .85, fall) * (1. - deep_); }
  else if (id == 2.) { s.base = vec3(.03, .05, .05); s.glow = TEAL * .5 * smoothstep(.35, .8, noise(p * .8)); }
  else if (id == 10.) {
    // The flow net lies on the water: rings of equal head, and stream lines towards the ring.
    vec2 g = p.xz - RING.xz; float l = length(g), px = .0012 * t, e = abs(fract(log(l) / .22 + .5) - .5) * .22 * l, w = abs(fract(atan(g.y, g.x) * 14. / PI + .5) - .5) * PI / 14. * l, fade = smoothstep(46., 16., l) * smoothstep(5., 8., l);
    float hold = won > .5 ? 1. : smoothstep(1., 5., rift(p.xz)) * smoothstep(.45, .6, noise(vec3(p.xz * .35, 2.))) * .35;
    s.base = vec3(.008, .02, .024); s.rough = .06; s.glow = hold * fade * (TEAL * (smoothstep(.05 + px, .012 + px * .4, e) * 1.6 + .10 * exp(-e * 4.)) + PALE * smoothstep(.035 + px, .008 + px * .4, w) * .75);
    if (won < .5) { float q = rift(p.xz); s.base = mix(s.base, vec3(.5, .6, .62), smoothstep(.9, .1, q) * smoothstep(.35, .75, noise(vec3(p.x * 6., p.z * 1.2, 1.)))); }
  }
}
vec3 air(vec3 c, vec3 o, vec3 d, float t) {
  float fog = 1. - exp(-pow(max(t - 10., 0.) * (won > .5 ? .0095 : .021), 1.3)); c = mix(c, skyward(normalize(vec3(d.x, max(d.y, .02), d.z))) * .92, t > 94. ? 0. : fog);
  float far = min(t, 60.);
  if (won > .5) return c + TEAL * .040 * halo(o, d, RING, far) + SUN * .022 * halo(o, d, RING + vec3(-1., -4., 14.), min(t, 80.));
  // Spray stands over the fault.
  float sum = 0.; for (int i = 0; i < 30; i++) { float s = 5. + float(i) * 1.1; if (s > t) break; vec3 q = o + d * s; sum += smoothstep(2.4, -.6, rift(q.xz)) * exp(-max(q.y + .6, 0.) * .55) * smoothstep(.36, .75, fbm(vec3(q.x * .5, q.y * .4, q.z * .5))); }
  return mix(c, vec3(.17, .23, .24), 1. - exp(-sum * .16)) + TEAL * .010 * halo(o, d, vec3(fault(16.), -3., 16.), far);
}
