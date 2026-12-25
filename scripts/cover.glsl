#version 300 es
// Key art for the cover: a fault canyon with a pumped observation well between the machines of two schools.
// Everything is a signed distance field, marched per pixel. z points into the picture, y up; lengths are arbitrary.
precision highp float;
uniform vec2 size, origin;
out vec4 color;

const vec3 WELL = vec3(0., 0., 3.), LEFT = vec3(-6.1, 0., 4.6), RIGHT = vec3(6.3, .45, 4.8);
const vec3 TEAL = vec3(.10, .85, .78), PALE = vec3(.55, .95, 1.), FIRE = vec3(1., .36, .07), WATER = vec3(.22, .66, 1.);
const float PI = 3.14159265;

float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec2 e = vec2(0, 1);
  return mix(mix(mix(h31(i), h31(i + e.yxx), f.x), mix(h31(i + e.xyx), h31(i + e.yyx), f.x), f.y),
             mix(mix(h31(i + e.xxy), h31(i + e.yxy), f.x), mix(h31(i + e.xyy), h31(i + 1.), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float box2(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
float cyl(vec3 p, float r, float h) { return box2(vec2(length(p.xz) - r, p.y), vec2(0., h)) ; }
float disc(vec3 p, float r, float h) { vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float octo(vec3 p, float r, float h) { vec2 q = abs(p.xz); float d = max(max(q.x, q.y), (q.x + q.y) * .7071); return max(d - r, abs(p.y) - h); }
float band(vec3 p, float r, float w, float h) { return box2(vec2(length(p.xz) - r, p.y), vec2(w, h)) - .012; }
float bar(vec3 p, vec3 a, vec3 b, float r) { vec3 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }

float faultLine(float z) { return .32 * sin(z * .55 + .4) + .14 * sin(z * 1.7) + .05 * sin(z * 5.3); }
/** The ground: a drawdown cone around the well, and a throw along the fault. */
float height(vec2 p) {
  float d = length(p - WELL.xz), side = smoothstep(-.09, .09, p.x - faultLine(p.y));
  float cone = -1.55 / (1. + d * d * .55) , crack = -.55 * exp(-pow((p.x - faultLine(p.y)) / .07, 2.)) * smoothstep(2.4, 4., d);
  return cone + side * .34 * smoothstep(2.6, 5.2, d) + crack;
}

vec2 near(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

/** The analytic observatory: stepped plinth, four ribs, graduated rings around a kernel. */
vec2 observatory(vec3 p) {
  float reach = length(p - vec3(0, 3.6, 0)) - 5.2;
  if (reach > 2.8) return vec2(reach, 0.);
  vec2 r = vec2(octo(p - vec3(0, .22, 0), 3.1, .3), 3.);
  r = near(r, vec2(octo(p - vec3(0, .75, 0), 2.55, .25), 3.));
  r = near(r, vec2(octo(p - vec3(0, 1.22, 0), 2.0, .24), 3.));
  r = near(r, vec2(octo(p - vec3(0, 1.0, 0), 2.62, .035), 4.));
  r = near(r, vec2(disc(p - vec3(0, 1.62, 0), 1.2, .2), 4.));
  vec3 q = p; float a = atan(q.z, q.x); float k = floor(a / (PI * .25)); q.xz = rot(-(k + .5) * PI * .25) * q.xz;
  // Ribs bow outwards and meet under the spire.
  vec3 c = q - vec3(-.35, 4.05, 0.);
  float rib = max(box2(vec2(length(c.xy) - 2.95, c.z), vec2(.13, .075)) - .015, -c.x + .1);
  r = near(r, vec2(rib, 4.));
  r = near(r, vec2(cyl(p - vec3(0, 7.2, 0), .0, .22) - .05, 4.));
  r = near(r, vec2(length(p - vec3(0, 7.05, 0)) - .27, 4.));
  vec3 m = p - vec3(0, 4.2, 0), u = m;
  u.xy = rot(.42) * u.xy; u.yz = rot(.35) * u.yz;
  float t = atan(u.z, u.x) * 36. / PI;
  float ring = max(band(u, 2.35, .06, .2), -box2(vec2(abs(fract(t) - .5) * .2, abs(u.y) - .2), vec2(.022, .07)));
  u = m; u.xy = rot(-.95) * u.xy; u.yz = rot(-.3) * u.yz;
  ring = min(ring, band(u, 1.85, .05, .13));
  u = m; u.yz = rot(1.25) * u.yz; u.xy = rot(.3) * u.xy;
  ring = min(ring, band(u, 1.4, .045, .1));
  r = near(r, vec2(ring, 4.));
  return near(r, vec2(length(m) - .62, 5.));
}

/** Panels that split into four again and again, as deep grooves. */
float panels(vec2 p, float s) {
  for (int i = 0; i < 3; i++) { vec2 c = floor(p / s); if (h31(vec3(c, s * 7.)) < .42) break; s *= .5; }
  vec2 f = abs(fract(p / s) - .5); return (.5 - max(f.x, f.y)) * s;
}

/** The numeric siege engine: a braced hull on four outriggers, and a gun that looks over the well. */
vec2 engine(vec3 p) {
  float reach = length(p - vec3(-.6, 3.4, 0)) - 5.9;
  if (reach > 2.8) return vec2(reach, 0.);
  p.xz = rot(.32) * p.xz;
  vec3 s = vec3(abs(p.x), p.y, abs(p.z));
  vec2 r = vec2(1e3, 0.);
  // legs
  vec3 l = s - vec3(2.35, 0, 1.75);
  r = near(r, vec2(box(l - vec3(.35, .18, .2), vec3(.72, .2, .62), .05), 6.));
  vec3 q = l - vec3(.2, 1.15, .1); q.xy = rot(-.42) * q.xy;
  r = near(r, vec2(box(q, vec3(.27, 1.15, .32), .05), 7.));
  r = near(r, vec2(bar(s, vec3(2.75, .4, 1.9), vec3(1.5, 2.5, 1.2), .1), 9.));
  // hull
  vec3 h = p - vec3(0, 2.75, 0);
  float hull = max(box(h, vec3(2.05, .95, 1.6), .06), (abs(h.x) + abs(h.y) - 2.45) * .7071);
  float g = min(panels(h.xy + 9., 1.1), min(panels(h.zy + 5., 1.1), 9.));
  r = near(r, vec2(hull + .045 * smoothstep(.045, .0, g), 6.));
  r = near(r, vec2(box(p - vec3(0, 1.72, 0), vec3(1.5, .24, 1.2), .04), 8.));
  // turret, with a gridded radiator behind and the gun in front
  vec3 t = p - vec3(.25, 4.35, 0);
  float tur = max(box(t, vec3(1.5, .72, 1.15), .05), (-t.x * .8 + t.y * .6 - 1.15));
  g = min(panels(t.xy + 3., .9), panels(t.zy + 4., .9));
  r = near(r, vec2(tur + .035 * smoothstep(.04, .0, g), 7.));
  vec3 rad = (p - vec3(.75, 5.75, .35)).zyx; rad.x = -rad.x; rad.xy = rot(-.2) * rad.xy;
  float grid = box(rad, vec3(.12, .85, 1.35), .03);
  vec2 cell = abs(fract(vec2(rad.y, rad.z) * 2.) - .5);
  r = near(r, vec2(max(grid, -max(max(cell.x, cell.y) - .40, -.14 - rad.x + .04)), 7.));
  r = near(r, vec2(box(rad - vec3(.03, 0, 0), vec3(.05, .78, 1.27), .01), 12.));
  vec3 b = p - vec3(-.9, 4.5, 0); b.xy = rot(.30) * b.xy; b.x += 2.1;
  float gun = disc(b.yxz, .27, 2.3);
  gun = min(gun, disc(b.yxz - vec3(0, 1.1, 0), .44, .75));
  gun = min(gun, box(b - vec3(-2.25, 0, 0), vec3(.42, .4, .42), .05));
  gun = max(gun, -disc(b.yxz - vec3(0, -2.4, 0), .17, .5));
  gun = max(gun, -box(b - vec3(-2.25, 0, 0), vec3(.1, .22, .6), .02));
  gun = max(gun, -(abs(abs(b.x + .55) - .12) - .03) - 10. * step(.29, length(b.yz)));
  return near(r, vec2(gun, 6.));
}

vec2 casing(vec3 p) {
  float d = length(p.xz);
  if (d > 3.) return vec2(d - 2., 0.);
  float pipe = max(disc(p - vec3(0, .1, 0), .36, 1.75), -disc(p - vec3(0, .3, 0), .29, 1.8));
  // slotted screen
  float a = atan(p.z, p.x) * 6. / PI, y = p.y * 3.2;
  pipe = max(pipe, -max(box2(vec2(abs(fract(a) - .5) * .2, abs(fract(y) - .5) * .3), vec2(.045, .1)), .2 - d) - 9. * step(1.15, p.y));
  float collar = min(band(p - vec3(0, 1.85, 0), .43, .1, .07), band(p - vec3(0, 1.32, 0), .4, .06, .05));
  vec3 q = p; q.xz = rot(PI / 6.) * q.xz; float k = floor((atan(q.z, q.x) + .5) / (2. * PI / 3.)); q.xz = rot(-(k + .5) * 2. * PI / 3. + .5) * q.xz;
  float leg = bar(q, vec3(.42, 1.35, 0), vec3(1.75, -.35, 0), .055);
  return near(vec2(min(pipe, collar), 9.), vec2(leg, 9.));
}

float strata(vec3 p) { return p.y + .5 * fbm(vec3(p.xz * .22, 3.)) + .12 * abs(p.x) + .7 * step(0., p.x) * step(3., p.z); }
/** Canyon walls in terraces; the slot between them follows the fault. */
float walls(vec3 p) {
  float open = 4.0 + 1.6 * noise(vec3(p.z * .25, 1., 8.)) - smoothstep(10., 26., p.z) * 1.6;
  float s = strata(p) * .85, step_ = (floor(s) + smoothstep(.55, 1., fract(s))) * .8;
  float side = open + step_ * 1.15 + 1.3 * fbm(vec3(p * .45)) + smoothstep(9., 5., p.z) * 7.;
  return (side - abs(p.x + .5 * sin(p.z * .2))) * .22;
}
/** The rock in front, on which the name stands. */
float ledge(vec3 p) {
  float top = 1.62 + .32 * fbm(vec3(p.xz * 1.1, 2.)) + .35 * noise(vec3(p.x * .45, 4., p.z * .5));
  return max(p.y - top, p.z + 5.6 + .7 * noise(vec3(p.x * 1.2, p.y * 2., 0.))) * .6;
}

vec2 map(vec3 p) {
  vec2 r = vec2((p.y - height(p.xz) - .07 * fbm(vec3(p.xz * 2.2, 1.))) * .62, 1.);
  if (p.z > 3.) r = near(r, vec2(walls(p), 2.));
  if (p.z < -3.) r = near(r, vec2(ledge(p), 11.));
  r = near(r, observatory(p - LEFT));
  r = near(r, engine(p - RIGHT));
  r = near(r, casing(p - WELL));
  float d = length(p.xz - WELL.xz);
  return near(r, vec2(max(d - 1.05, abs(p.y + 1.02) - .01), 10.));
}
vec3 normal(vec3 p, float e) { vec2 k = vec2(1, -1) * e; return normalize(k.xyy * map(p + k.xyy).x + k.yyx * map(p + k.yyx).x + k.yxy * map(p + k.yxy).x + k.xxx * map(p + k.xxx).x); }
float occlusion(vec3 p, vec3 n) { float o = 0., w = 1.; for (int i = 1; i < 6; i++) { float h = .09 * float(i * i) * .6; o += (h - map(p + n * h).x) * w; w *= .62; } return clamp(1. - o, 0., 1.); }
float shadow(vec3 p, vec3 l, float far) { float t = .06, s = 1.; for (int i = 0; i < 130; i++) { float d = map(p + l * t).x; s = min(s, 9. * d / t); t += clamp(d * .35, .03, .3); if (s < .01 || t > far) break; } return clamp(s, 0., 1.); }

/** Light on the ground: a flow net on one side of the fault, a refined mesh on the other. */
vec3 lattice(vec3 p, float t) {
  vec2 w = p.xz - WELL.xz, a = p.xz - LEFT.xz; float px = .0011 * t;
  float r = length(w), fade = 1.25 * smoothstep(11.5, 2.5, r);
  if (p.x < faultLine(p.z)) {
    float r2 = length(a), D = length(LEFT.xz - WELL.xz), grad = D / (r * r2);
    float phi = log(r / r2), psi = atan(w.y, w.x) - atan(a.y, a.x);
    float e = abs(fract(phi / .42 + .5) - .5) * .42 / grad, s = abs(fract(psi * 9. / PI + .5) - .5) * PI / 9. / grad;
    float line = .018 + px;
    return fade * (TEAL * (smoothstep(line * 1.6, line * .4, e) * 1.5 + .10 * exp(-e * 14.)) + PALE * (smoothstep(line * 1.1, line * .3, s) * .55 + .03 * exp(-s * 14.)));
  }
  float s = 4.; w += vec2(.0, .0);
  for (int i = 0; i < 6; i++) { vec2 c = (floor(w / s) + .5) * s; if (length(c) > s * 2.3) break; s *= .5; }
  vec2 f = abs(fract(w / s) - .5); float e = (.5 - max(f.x, f.y)) * s, line = .016 + px;
  return fade * FIRE * (smoothstep(line * 1.5, line * .4, e) * 1.9 + .13 * exp(-e * 12.));
}

/** What a mirror would see: a bright slot between dark walls. */
vec3 surroundings(vec3 d) {
  float slot = exp(-pow(d.x * 2.2, 2.)) * smoothstep(-.25, .5, d.y) * step(0., d.z);
  return vec3(.015, .02, .026) + vec3(.55, .72, .8) * slot * 1.2 + mix(TEAL, FIRE, smoothstep(-.4, .4, d.x)) * .10 * smoothstep(-.7, .3, -abs(d.y)) + vec3(.16, .2, .24) * smoothstep(.35, 1., d.y);
}

/** Glow of a point in the haze, summed along the ray. */
float halo(vec3 o, vec3 d, vec3 c, float t) { vec3 q = c - o; float b = dot(q, d), k = sqrt(max(dot(q, q) - b * b, 1e-4)); return (atan((t - b) / k) + atan(b / k)) / k; }

vec3 haze(vec3 d) {
  float up = d.y * 1.0;
  vec3 c = mix(vec3(.012, .050, .062), vec3(.062, .028, .016), smoothstep(-.35, .35, d.x));
  float slot = exp(-pow(d.x * 6.5, 2.)) * exp(-pow((up - .12) * 2.8, 2.));
  return c * (.8 + .7 * smoothstep(.45, -.05, abs(up))) + vec3(.28, .56, .68) * slot * .50;
}

/** How far the last ray went. */
float reached = 60.;
vec3 shade(vec3 o, vec3 d) {
  float t = .5; vec2 h = vec2(0);
  for (int i = 0; i < 420; i++) { h = map(o + d * t); if (h.x < .0007 * t || t > 60.) break; t += h.x * .88; }
  reached = min(t, 60.);
  vec3 sky = haze(d) , c = sky;
  if (t < 60.) {
    vec3 p = o + d * t, n = normal(p, .0011 * t + .001), v = -d; float id = h.y;
    vec3 base = vec3(.1), glow = vec3(0); float metal = 0., rough = .8;
    float grain = fbm(p * 3.1);
    if (id == 1.) { base = mix(vec3(.085, .078, .072), vec3(.17, .145, .12), grain) * (.65 + .7 * noise(p * 13.)); glow = lattice(p, t); rough = .75; }
    else if (id == 2. || id == 11.) {
      float s = strata(p) * (id == 2. ? 2.3 : 5.);
      base = mix(vec3(.06, .062, .068), vec3(.21, .17, .135), smoothstep(.2, .8, noise(vec3(s * 1.7, 2., 0.))) * .8) * (.55 + .8 * grain);
      n = normalize(n + .55 * (vec3(noise(p * 6.), noise(p * 6. + 9.), noise(p * 6. + 21.)) - .5));
      if (id == 11.) base *= .42;
    }
    else if (id == 3.) { base = vec3(.50, .50, .47) * (.62 + .5 * grain); float g = min(abs(fract(p.x * 1.6) - .5), abs(fract(p.y * 2.) - .5)); base *= .7 + .3 * smoothstep(.0, .03, g); rough = .5; }
    else if (id == 4.) { base = vec3(.86, .56, .20) * (.7 + .5 * noise(p * 9.)); metal = 1.; rough = .30 + .25 * grain; }
    else if (id == 5.) { glow = TEAL * 5. + vec3(1.6); }
    else if (id == 6.) { base = vec3(.13, .14, .155) * (.6 + .8 * grain); metal = .85; rough = .42; }
    else if (id == 7.) { base = mix(vec3(.62, .22, .045), vec3(.10, .09, .09), smoothstep(.52, .64, fbm(p * 2.4 + 4.))); metal = .25; rough = .48; }
    else if (id == 8.) { glow = FIRE * (.7 + 1.5 * noise(p * 2.2)); }
    else if (id == 12.) { glow = FIRE * (.10 + 1.5 * pow(noise(p * 1.9 + 3.), 2.) + .5 * smoothstep(6.9, 5.4, p.y)); }
    else if (id == 9.) { base = vec3(.38, .42, .45) * (.7 + .5 * grain); metal = .9; rough = .33; }
    else if (id == 10.) { glow = WATER * 3.4 + vec3(.9); }
    float ao = occlusion(p, n);
    vec3 lit = vec3(0), f0 = mix(vec3(.04), base, metal), flat_ = base * (1. - metal);
    vec3 at[5] = vec3[5](vec3(1.5, 15., 19.), LEFT + vec3(0, 4.2, 0), RIGHT + vec3(-1., 1.75, -2.6), WELL + vec3(0, .35, 0), vec3(-3., 13., -13.));
    vec3 col[5] = vec3[5](vec3(.62, .84, 1.) * 1050., TEAL * 26., FIRE * 24., WATER * 17., vec3(.80, .86, 1.) * 150.);
    for (int i = 0; i < 5; i++) {
      vec3 l = at[i] - p; float q = length(l); l /= q;
      float nl = max(dot(n, l), 0.); if (nl <= 0.) continue;
      float sh = i == 0 || i == 4 ? shadow(p + n * .02, l, 13.) : 1.;
      vec3 m = normalize(l + v); float nh = max(dot(n, m), 0.), a = rough * rough, k = nh * nh * (a * a - 1.) + 1.;
      float spec = a * a / (PI * k * k) * .25 / max(.15, mix(max(dot(n, v), 0.), 1., .4));
      lit += (flat_ / PI + (f0 + (1. - f0) * pow(1. - max(dot(m, v), 0.), 5.)) * min(spec, 12.)) * col[i] / (q * q + .6) * nl * sh * (id == 5. || id == 8. || id == 10. ? 0. : 1.);
    }
    vec3 r = reflect(d, n); float fr = pow(1. - max(dot(n, v), 0.), 5.);
    lit += surroundings(r) * mix(f0, vec3(1), fr * (1. - rough)) * (metal > .5 ? 1.3 : .35) * ao;
    lit += flat_ * mix(vec3(.05, .06, .07), vec3(.16, .2, .23), n.y * .5 + .5) * ao;
    c = lit * mix(.35, 1., ao) + glow;
    float fog = 1. - exp(-pow(max(t - 14., 0.) * .040, 1.4));
    fog = max(fog, (1. - exp(-max(t - 14., 0.) * .055)) * exp(-max(p.y, 0.) * .5) * (.4 + .6 * fbm(p * .55 + 2.)));
    if (id == 11.) fog = 0.;
    c = mix(c, sky, clamp(fog, 0., 1.));
  }
  float s = min(t, 60.);
  c += TEAL * .030 * halo(o, d, LEFT + vec3(0, 4.2, 0), s) + FIRE * .026 * halo(o, d, RIGHT + vec3(-.3, 1.7, -1.6), s) + WATER * .030 * halo(o, d, WELL + vec3(0, .2, 0), s);
  // Light standing in the shaft of the well.
  float z = (WELL.z - o.z) / d.z; vec3 b = o + d * z;
  if (z < s + .6 && b.y > -.9) c += (WATER * .8 + .25) * (.75 * exp(-pow(b.x / .16, 2.)) + .20 * exp(-pow(b.x / .55, 2.))) * exp(-max(b.y - .8, 0.) * .23) * (.7 + .5 * noise(vec3(b.x * 5., b.y * 1.1, 1.)));
  return c;
}

void main() {
  vec2 uv = (gl_FragCoord.xy + origin - .5 * size) / size.y;
  vec3 o = vec3(0., 5.3, -12.6), f = normalize(vec3(0., 2.55, 3.) - o), r = normalize(cross(vec3(0, 1, 0), f)), u = cross(f, r);
  vec3 c = shade(o, normalize(f * 1.29 + r * uv.x + u * (uv.y - .098)));
#ifdef FAR
  // Nearness instead of the picture, for the slow drift of the title screen (scripts/shell.mjs).
  color = vec4(vec3((1. / reached - 1. / 60.) / (1. / 5. - 1. / 60.)), 1.); return;
#endif
  c = c * 1.18; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  color = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}
