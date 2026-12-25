
// Ends of a match for the agents, in the hall where the model runs. won 1: every rack beats in time, and light runs through the network
// on the floor. won 0: the panels show noise, racks have come down, and what has leaked from the cooling has frozen.
const vec3 LIME = vec3(.60, 1., .12), ICE = vec3(.62, .84, .95);
const float PITCH = 3.7, ROW = 7.;
float number(float side, float k) { return side * 37. + k; }
/** A rack with its face towards the aisle, which is -x here. */
vec2 rack(vec3 p, float k) {
  float H = 9.2;
  if (won < .5) { float a = h31(vec3(k, 2., 7.)); if (a < .30) { p.xy = rot((.10 + a) * .9) * p.xy; p.y += .25; } }
  vec3 q = p - vec3(1.4, H * .5, 0.); float hull = box(q, vec3(1.5, H * .5 + .2, 1.62), .0); if (hull > .8) return vec2(hull, 0.);
  float slots = .05 * smoothstep(.10, .04, abs(fract(p.y / .92) - .5) * .92);
  float d = max(box(q, vec3(1.4, H * .5, 1.6), .06) + slots, -box(q - vec3(-1.4, .15, 0.), vec3(.10, H * .5 - .55, 1.32), .02));
  vec2 r = near(vec2(d, 6.), vec2(box(q - vec3(-1.29, .15, 0.), vec3(.05, H * .5 - .6, 1.28), .01), 12.));
  r = near(r, vec2(box(vec3(q.x + .15, abs(fract(p.y / .92) - .5) * .92, abs(q.z) - 1.62), vec3(1.1, .05, .02), .01), 13.));
  return near(r, vec2(box(q - vec3(-1.46, .15, 0.), vec3(.05, H * .5 - .4, .045), .01), 9.));
}
float spike(vec3 p, float l, float r) { float k = clamp(-p.y / l, 0., 1.); return (length(p.xz) - r * (1. - k) * (1. - .3 * k)) * .8 + max(p.y, 0.) + max(-p.y - l, 0.); }
const float STEP_ = 6.4;
vec2 knot(float row, float i) { return vec2((i - 1.5) * 3.1 + 1.1 * (h31(vec3(row, i, 4.)) - .5), row * STEP_ + 1.6 * (h31(vec3(row, i, 9.)) - .5)); }

vec2 map(vec3 p) {
  vec2 r = vec2(p.y, 10.);
  if (won < .5) { float ice = .20 * smoothstep(.46, .62, fbm(vec3(p.xz * .32, 3.))); r.x = (p.y - ice * (1. + .25 * noise(p * 3.))) * .8; if (ice > .015) r.y = 16.; }
  float side = p.x > 0. ? 1. : -1.; vec3 q = vec3(abs(p.x) - ROW, p.y, p.z); float back = q.x > 5.2 ? 1. : 0.; q.x -= back * 7.;
  float k = floor(q.z / PITCH);
  if (p.z > -2. && p.z < 66.) for (int i = 0; i < 2; i++) { float j = k + float(i) * sign(fract(q.z / PITCH) - .5 + 1e-4); r = near(r, rack(q - vec3(0., 0., (j + .5) * PITCH), number(side + back * 3., j))); }
  // One has fallen across the aisle.
  if (won < .5) { vec3 e = p - vec3(6.6, 1.5, 21.); e.xz = rot(.22) * e.xz; e = vec3(-e.y, -e.x, e.z); e.xy = rot(.05) * e.xy; r = near(r, rack(e, 1.)); }
  // Beams, tubes and bundles of cable overhead.
  vec3 c = vec3(abs(p.x), p.y - 11.4, mod(p.z, PITCH * 2.) - PITCH);
  r = near(r, vec2(min(box(c, vec3(9., .34, .3), .04), box(vec3(c.x - 6.6, p.y - 10.4, c.z), vec3(.2, 1.1, .2), .03)), 6.));
  float hang = won > .5 ? 0. : .9 * smoothstep(.55, .8, noise(vec3(floor(p.z / PITCH), 3., side)));
  r = near(r, vec2(length(vec2(c.x - 3.1, p.y - 10.6 + hang)) - .07, 13.));
  for (int i = 0; i < 3; i++) { float f = float(i); r = near(r, vec2(length(vec2(abs(p.x) - 6.0 - .55 * f, p.y - 10.0 - .22 * sin(p.z * .85 + f * 2.) + .2 * f)) - .20, 7.)); }
  // The network on the floor: a low knob on every node.
  float row = floor(p.z / STEP_ + .5);
  if (p.z > 4. && p.z < 62.) for (int i = 0; i < 4; i++) { vec2 g = knot(row, float(i)); r = near(r, vec2(disc(p - vec3(g.x, .06, g.y), .52, .10), 6.)); r = near(r, vec2(length((p - vec3(g.x, .10, g.y)) * vec3(1., 1.5, 1.)) - .36, 5.)); }
  // At the end of the hall stands the whole of it as a ring of light.
  vec3 e = p - vec3(-1.6, 6.2, 62.); float l = length(e.xy), a = atan(e.y, e.x), w = PI / 8.; vec2 f = l * vec2(cos(mod(a, w * 2.) - w), sin(mod(a, w * 2.) - w));
  r = near(r, vec2(min(length(vec2(l - 5.2, e.z)) - .16, length(vec2(l - 3.6, e.z)) - .10), 5.));
  r = near(r, vec2(min(length(vec3(f - vec2(5.2, 0.), e.z)) - .5, length(vec3(f - vec2(3.6, 0.), e.z)) - .36), 5.));
  if (won < .5) {
    float z = p.z * 1.7, j = floor(z), n = h31(vec3(j, side, 3.)); r = near(r, vec2(spike(vec3(abs(p.x) - 6.75 + .25 * n, p.y - 9.3, (fract(z) - .5) / 1.7), .4 + 3.4 * n * n, .10 + .16 * n), 16.));
    r = near(r, vec2(spike(vec3(mod(p.x, .8) - .4, p.y - 11.1, c.z), .3 + 1.9 * pow(h31(vec3(floor(p.x / .8), floor(p.z / PITCH / 2.), 5.)), 2.), .14), 16.));
  }
  return r;
}
Place place() {
  if (won > .5) return Place(vec3(-1.2, 2.9, -3.), vec3(.5, 4.0, 14.), 1.2, normalize(vec3(-.3, .8, .4)), vec3(.10, .14, .10), vec3[3](vec3(-1., 8., 14.), vec3(-3., 6., -3.), vec3(-1.6, 6., 54.)), vec3[3](vec3(.75, 1., .85) * 26., vec3(.70, .9, 1.) * 34., LIME * 90.), vec3(.05, .075, .075), vec3(.03, .055, .03), 95.);
  return Place(vec3(-1.4, 3.6, -3.), vec3(.9, 3.0, 14.), 1.2, normalize(vec3(-.3, .8, .4)), vec3(.08, .11, .14), vec3[3](vec3(2.6, 7., 13.), vec3(-5., 7., -2.), vec3(3., 4., 32.)), vec3[3](ICE * 30., ICE * 24., vec3(1., .25, .12) * 26.), vec3(.075, .105, .13), vec3(.03, .045, .055), 95.);
}
vec3 skyward(vec3 d) { float up = abs(d.y); return won > .5 ? LIME * .055 * exp(-up * 3.) + vec3(.006, .012, .010) : vec3(.05, .075, .09) * exp(-up * 3.) + vec3(.007, .010, .013); }

/** Panels of dots, seen from the aisle. */
vec3 screen(vec3 p, float t) {
  vec2 g = vec2(p.z, p.y) / vec2(.155, .165), c = floor(g), f = fract(g) - .5; float spot = mix(smoothstep(.42, .22, length(f)), .35, smoothstep(26., 60., t)), side = p.x > 0. ? 1. : 2.;
  float block = h31(vec3(floor(p.z / PITCH), floor(p.y / .92), side));
  if (won > .5) { float beat = .5 + .5 * sin(p.z * .55 - p.y * .85 + .8 * sin(p.y * .7)); return mix(LIME, vec3(.12, .95, .62), .75 * (1. - beat)) * spot * (.10 + 1.7 * pow(beat, 4.) * (.55 + .45 * h31(vec3(c, 1.))) + .25 * step(.86, h31(vec3(c, 4.)))); }
  float dead = step(.52, block), tear = noise(vec3(p.y * 2.2, floor(p.z / PITCH) * 3., 1.)), n = h31(vec3(c + floor(tear * 9.), 2.)); vec3 k = mix(vec3(.75, .85, .85), vec3(1., .16, .08), step(.70, block + .25 * tear)); if (block < .16) k = LIME;
  return k * spot * (1. - dead) * (step(.52, n) * (.25 + 1.3 * n)) * (.3 + 1.1 * tear);
}
void matter(float id, vec3 p, inout vec3 n, float t, inout Stuff s) {
  float grain = fbm(p * 3.1), frost = won > .5 ? 0. : smoothstep(.40, .66, fbm(p * vec3(.8, .45, .8) + 3.)) * (.5 + .5 * smoothstep(.3, .7, noise(p * 7.)));
  if (id == 6.) { s.base = vec3(.045, .052, .055) * (.7 + .6 * grain); s.metal = .55; s.rough = .34; }
  else if (id == 7.) { s.base = vec3(.03, .034, .036) * (.7 + .6 * grain); s.rough = .5; }
  else if (id == 9.) { s.base = vec3(.4, .43, .43); s.metal = 1.; s.rough = .3; }
  else if (id == 12.) { s.base = vec3(.006, .009, .008); s.rough = .16; s.glow = screen(p, t); }
  else if (id == 13.) { float on = step(.80, h31(vec3(floor(p.z / PITCH), 1., p.x > 0. ? 3. : 5.))); s.glow = won > .5 ? (p.y > 9.6 ? vec3(.62, 1., .55) * 1.5 : LIME * .55) : ICE * 2.4 * on * step(9., p.y); s.base = vec3(.2); }
  else if (id == 5.) { s.glow = won > .5 ? LIME * (.35 + 1.5 * pow(max(dot(n, normalize(vec3(0., .6, -.8))), 0.), 2.)) * (p.z > 60. ? 2.4 : 1.) : vec3(.9, .16, .06) * step(.86, h31(floor(p / 5.))) * 2.; s.base = vec3(.03); s.rough = .2; }
  else if (id == 16.) { float edge = pow(1. - abs(n.z), 2.); s.base = mix(vec3(.34, .48, .55), vec3(.80, .90, .94), smoothstep(.3, .75, noise(p * 4.))); s.rough = .22; s.glow = ICE * (.03 + .07 * edge); n = normalize(n + .35 * (vec3(noise(p * 5.), noise(p * 5. + 9.), noise(p * 5. + 21.)) - .5)); }
  else if (id == 10.) {
    // Channels between the nodes of one row and those of the next, with pulses on their way.
    s.base = vec3(.010, .013, .013); s.rough = .10; float px = .0012 * t; vec3 sum = vec3(0);
    // A node may stand a little beyond the line of its row, so the neighbours are asked as well.
    if (p.z > 5. && p.z < 60.) for (int m = -1; m < 2; m++) for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) {
      float row = floor(p.z / STEP_) + float(m), k = h31(vec3(row, float(i), float(j) + 11.)); if (k < .42) continue;
      vec2 a = knot(row, float(i)), b = knot(row + 1., float(j)) - a, q = p.xz - a; float h = clamp(dot(q, b) / dot(b, b), 0., 1.), e = length(q - b * h), run = pow(.5 + .5 * sin((h + row) * 7. - k * 40.), 6.);
      sum += (won > .5 ? mix(LIME, vec3(.10, .75, .95), step(.72, k)) : vec3(.5, .10, .05) * step(.86, k)) * (smoothstep(.10 + px, .03 + px * .4, e) * (.55 + 2.2 * run) + .10 * exp(-e * 3.5) * (.4 + run));
    }
    s.glow = sum; vec2 tile = abs(fract(p.xz / 1.6) - .5); s.base *= .5 + .5 * smoothstep(.0, .02, .5 - max(tile.x, tile.y));
  }
  if (frost > 0. && id != 12. && id != 16. && id != 13. && id != 10.) { s.base = mix(s.base, vec3(.62, .74, .80), frost * .8); s.metal *= 1. - frost; s.rough = mix(s.rough, .5, frost); }
}
vec3 air(vec3 c, vec3 o, vec3 d, float t) {
  float fog = 1. - exp(-pow(max(t - 10., 0.) * (won > .5 ? .013 : .024), 1.25)); vec3 far = won > .5 ? LIME * .022 + vec3(.004, .020, .020) : vec3(.060, .085, .100); c = mix(c, far * (.7 + .6 * exp(-abs(d.y) * 5.)), fog);
  float end = min(t, 62.);
  if (won > .5) return c + LIME * .030 * halo(o, d, vec3(-1.6, 6.2, 60.), end) + LIME * .003 * (halo(o, d, vec3(-3., 10., 12.), end) + halo(o, d, vec3(3., 10., 20.), end));
  // Cold air lies on the floor.
  float sum = 0.; for (int i = 0; i < 30; i++) { float s = 3. + float(i) * 1.2; if (s > t) break; vec3 q = o + d * s; sum += exp(-max(q.y, 0.) * 1.1) * smoothstep(.34, .72, fbm(vec3(q.x * .35, q.y * .5, q.z * .35 + 2.))); }
  return mix(c, vec3(.19, .25, .28), 1. - exp(-sum * .14)) + vec3(1., .2, .08) * .008 * halo(o, d, vec3(3., 4., 32.), end);
}
