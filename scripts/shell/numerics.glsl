
// Ends of a match for the numerics: a field of rigs on a mesh. Put behind the tools of scripts/cover.glsl by scripts/shell.mjs.
// won 1: the mesh has converged, every rig is lit, the water stands level. won 0: it has diverged, and the ground has gone down with it.
uniform float won;
const vec3 GOLD = vec3(1., .60, .20);
const vec3 PIT = vec3(1.6, 0., 15.);

/** The field: one rig to a cell, not quite in the middle, none on the road. */
const float CELL = 8.5;
vec4 plot(vec2 g) { vec2 i = floor(g / CELL); return vec4(h31(vec3(i, 3.)), h31(vec3(i, 7.)), h31(vec3(i, 11.)), h31(vec3(i, 19.))); }

float pit(vec2 g) { vec2 q = g - PIT.xz; q.x *= .62; float a = atan(q.y, q.x); return length(q) - 6.2 - .9 * sin(a * 3. + 1.) - .5 * sin(a * 7.); }
float ground(vec2 g) {
  float low = .10 * noise(vec3(g * .35, 1.));
  if (won > .5) return low;
  float d = pit(g), step_ = d - .5 * noise(vec3(g * 1.7, 5.));
  // The rim breaks off in slabs before it falls.
  return low - 8.5 * smoothstep(.4, -2.6, step_) - .9 * smoothstep(4.2, .3, step_) - .30 * smoothstep(.12, .0, abs(fract(d * .42 + .25 * noise(vec3(g * .6, 2.))) - .5) * 2.) * smoothstep(9., 1., d);
}

/** A derrick: four legs that lean together, braced crosswise, a crown with a lamp. x is the distance, y the matter. */
vec2 derrick(vec3 p, float H) {
  float hull = box(p - vec3(0, H * .5, 0), vec3(1.9, H * .5 + .8, 1.9), 0.);
  if (hull > 1.6) return vec2(hull, 0.);
  float w = mix(1.45, .30, clamp(p.y / H, 0., 1.)); vec2 q = abs(p.xz); float a = max(q.x, q.y), b = min(q.x, q.y);
  float legs = length(q - w) - .075, v = p.y / 1.25, tri = abs(fract(v * .5) * 2. - 1.);
  float brace = length(vec2(a - w, abs(b - w * tri) * .72)) - .036, belt = length(vec2(a - w, (abs(fract(v) - .5) - .5) * 1.25)) - .045;
  float d = max(min(legs, min(brace, belt)), max(p.y - H, -p.y)) * .72;
  vec2 r = vec2(d, 9.);
  r = near(r, vec2(box(p - vec3(0, H + .12, 0), vec3(.48, .16, .48), .03), 7.));
  r = near(r, vec2(box(p - vec3(0, .75, 0), vec3(1.75, .10, 1.75), .02), 6.));
  r = near(r, vec2(box(p - vec3(1.05, 1.5, .2), vec3(.62, .66, .8), .05), 7.));
  r = near(r, vec2(max(length(p.xz) - .10, abs(p.y - H * .5) - H * .5), 4.));
  r = near(r, vec2(length(p - vec3(0, H + .5, 0)) - .17, 13.));
  return near(r, vec2(box(p - vec3(-.2, H * .56, 0), vec3(.24, .34, .24), .04), 7.));
}

vec3 lean(vec3 p, vec4 k, vec2 mid) {
  if (won > .5) return p;
  // Whoever stands near the edge tips over into it.
  float d = pit(mid), tip = smoothstep(9., -1., d) * (.5 + .9 * k.x) + .10 * (k.y - .5); vec2 way = normalize(PIT.xz - mid + .01);
  vec3 axis = vec3(way.y, 0., -way.x); float c = cos(-tip), s = sin(-tip);
  return p * c + cross(axis, p) * s + axis * dot(axis, p) * (1. - c);
}

vec2 map(vec3 p) {
  vec2 r = vec2((p.y - ground(p.xz) - .05 * fbm(vec3(p.xz * 2.2, 1.))) * (won > .5 ? .8 : .42), 1.);
  vec2 i = floor(p.xz / CELL);
  if (p.z > 7. && p.y < 13.) {
    for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) {
      vec2 j = i + vec2(a, b) * sign(fract(p.xz / CELL) - .5 + 1e-4); vec4 k = plot((j + .5) * CELL); vec2 mid = (j + .5 + (k.xy - .5) * .34) * CELL;
      if (k.z < .16 || mid.y < 11. || abs(mid.x - .4) < 3.1 || (won < .5 && pit(mid) < -1.2)) continue;
      float H = 7.2 + 3.2 * k.w; vec3 q = lean(p - vec3(mid.x, ground(mid) - .1, mid.y), k, mid);
      q.xz = rot(k.w * .7) * q.xz;
      r = near(r, derrick(q, H));
    }
  }
  // The siege engine stands guard on the right, or lies in the pit.
  vec3 e = p - vec3(6.4, ground(vec2(6.4, 10.)), 10.2);
  if (won < .5) { e = p - vec3(4.6, -2.6, 12.4); e.xy = rot(.62) * e.xy; e.yz = rot(-.28) * e.yz; }
  e *= 1.25; vec2 m = engine(e); m.x /= 1.25; r = near(r, m);
  if (won > .5) {
    // Water that stands level in a long basin beside the road.
    r = near(r, vec2(max(p.y - .12, max(abs(p.x - .4) - 1.9, 4. - p.z)), 10.));
    r = near(r, vec2(box(vec3(abs(p.x - .4) - 2.05, p.y - .1, p.z - 60.), vec3(.16, .26, 56.), .03), 7.));
  } else r = near(r, vec2(p.y + 6.6 + .05 * noise(vec3(p.xz * 2., 1.)), 10.));
  return r;
}
vec3 normal(vec3 p, float e) { vec2 k = vec2(1, -1) * e; return normalize(k.xyy * map(p + k.xyy).x + k.yyx * map(p + k.yyx).x + k.yxy * map(p + k.yxy).x + k.xxx * map(p + k.xxx).x); }
float occlusion(vec3 p, vec3 n) { float o = 0., w = 1.; for (int i = 1; i < 6; i++) { float h = .09 * float(i * i) * .6; o += (h - map(p + n * h).x) * w; w *= .62; } return clamp(1. - o, 0., 1.); }
float shadow(vec3 p, vec3 l, float far) { float t = .08, s = 1.; for (int i = 0; i < 110; i++) { float d = map(p + l * t).x; s = min(s, 10. * d / t); t += clamp(d * .5, .04, .6); if (s < .01 || t > far) break; } return clamp(s, 0., 1.); }

/** The mesh on the ground: finer around the rigs. Diverged, its lines wander off, break and burn red. */
vec3 lattice(vec3 p, float t) {
  float px = .0010 * t, bad = 1. - won, d = pit(p.xz); vec2 g = p.xz;
  if (bad > .5) { float k = smoothstep(14., 0., d) * 2.4; g += k * (vec2(noise(vec3(g * .5, 3.)), noise(vec3(g * .5, 9.))) - .5) * 2.; }
  float s = 4.25; vec2 mid = (floor(p.xz / CELL) + .5) * CELL;
  for (int i = 0; i < 3; i++) { vec2 c = (floor(g / s) + .5) * s; if (max(abs(c.x - mid.x), abs(c.y - mid.y)) > s * 1.1) break; s *= .5; }
  vec2 f = abs(fract(g / s) - .5); float e = (.5 - max(f.x, f.y)) * s, line = .017 + px, fade = smoothstep(70., 12., t);
  vec3 ink = won > .5 ? GOLD : mix(vec3(1., .20, .05), vec3(.8, .75, .7), .35 * step(.72, noise(vec3(g * 1.3, 4.))));
  float broken = won > .5 ? 1. : smoothstep(.30, .55, noise(vec3(p.xz * .8, 6.))) * smoothstep(-.5, 1.5, d) * .8;
  return fade * broken * ink * (smoothstep(line * 1.6, line * .4, e) * 1.5 + .11 * exp(-e * 11.));
}

vec3 skyward(vec3 d) {
  float up = max(d.y, 0.), band = exp(-pow(up * 5.2, 1.3)), cloud = fbm(vec3(d.xz / (up + .16) * 1.1, 2.));
  if (won > .5) {
    vec3 c = mix(vec3(.020, .045, .075), vec3(.95, .40, .11), band * .85) + vec3(1., .62, .25) * .8 * exp(-pow((d.x + .22) * 3.2, 2.)) * exp(-up * 9.);
    return c * (.62 + .55 * cloud);
  }
  return mix(vec3(.016, .021, .028), vec3(.13, .135, .14), band * .7) * (.35 + 1.1 * cloud) + vec3(.8, .16, .04) * .12 * exp(-pow((d.x - .15) * 3., 2.)) * exp(-up * 7.);
}
float halo(vec3 o, vec3 d, vec3 c, float t) { vec3 q = c - o; float b = dot(q, d), k = sqrt(max(dot(q, q) - b * b, .5)); return (atan((t - b) / k) + atan(b / k)) / k; }

vec3 shade(vec3 o, vec3 d, bool again);
vec3 lit(vec3 o, vec3 d, float t, float id) {
  vec3 p = o + d * t, n = normal(p, .0011 * t + .001), v = -d, base = vec3(.1), glow = vec3(0); float metal = 0., rough = .8, grain = fbm(p * 3.1);
  if (id == 1.) {
    float deep_ = won > .5 ? 0. : smoothstep(-.3, -2., p.y);
    base = mix(vec3(.10, .085, .072), vec3(.19, .15, .12), grain) * (.65 + .7 * noise(p * 13.)); glow = lattice(p, t); rough = .75;
    base = mix(base, mix(vec3(.10, .07, .055), vec3(.24, .17, .12), smoothstep(.3, .7, noise(vec3(p.y * 2.4, p.xz * .12)))) * (.6 + .7 * grain), deep_);
  }
  else if (id == 4.) { base = vec3(.7, .66, .6); metal = 1.; rough = .3; if (won > .5) glow = WATER * .9; }
  else if (id == 6.) { base = vec3(.13, .135, .145) * (.6 + .8 * grain); metal = .85; rough = .42; }
  else if (id == 7.) { base = mix(vec3(.60, .21, .045), vec3(.10, .09, .09), smoothstep(.50, .64, fbm(p * 2.4 + 4.))); metal = .25; rough = .48; }
  else if (id == 8.) { glow = FIRE * (.7 + 1.5 * noise(p * 2.2)) * (won > .5 ? 1. : .25); }
  else if (id == 12.) { glow = FIRE * (.2 + 1.7 * pow(noise(p * 1.9 + 3.), 2.)) * (won > .5 ? 1. : .16); }
  else if (id == 9.) { base = mix(vec3(.34, .33, .32), vec3(.42, .16, .05), smoothstep(.45, .6, fbm(p * 1.3))) * (.7 + .5 * grain); metal = .8; rough = .42; }
  else if (id == 13.) { glow = won > .5 ? GOLD * 9. : vec3(1., .10, .03) * 7. * step(.62, h31(floor(p / 6.))); }
  else if (id == 10.) { base = vec3(.01, .02, .025); metal = 0.; rough = .06; n = normalize(n + .03 * (vec3(noise(p * vec3(5., 1., 2.)), 0., noise(p * vec3(5., 1., 2.) + 9.)) - .5)); if (won < .5) glow = WATER * .05; else glow = WATER * .10; }
  float ao = occlusion(p, n); vec3 c = vec3(0), f0 = mix(vec3(.04), base, metal), flat_ = base * (1. - metal);
  vec3 sun = won > .5 ? normalize(vec3(-.42, .30, .72)) : normalize(vec3(-.35, .72, .35)), tone = won > .5 ? vec3(3.6, 1.9, .85) : vec3(.52, .62, .74);
  vec3 at[3] = vec3[3](won > .5 ? vec3(-3., 6., -2.) : vec3(-6., 7., -1.), vec3(5.2, 1.6, 6.2), PIT + vec3(0., won > .5 ? 6. : -3.6, 0.));
  vec3 col[3] = vec3[3](won > .5 ? vec3(.55, .75, .95) * 34. : vec3(.55, .7, .85) * 40., won > .5 ? FIRE * 9. : FIRE * 2., won > .5 ? vec3(0) : vec3(1., .22, .05) * 34.);
  for (int i = 0; i < 4; i++) {
    vec3 l = sun, k = tone; float q = 1.;
    if (i > 0) { l = at[i - 1] - p; q = length(l); l /= q; k = col[i - 1] / (q * q + .6); }
    float nl = max(dot(n, l), 0.); if (nl <= 0.) continue;
    float sh = i == 0 ? shadow(p + n * .03, l, 24.) : 1.;
    vec3 m = normalize(l + v); float nh = max(dot(n, m), 0.), a = rough * rough, w = nh * nh * (a * a - 1.) + 1., spec = a * a / (PI * w * w) * .25 / max(.15, mix(max(dot(n, v), 0.), 1., .4));
    c += (flat_ / PI + (f0 + (1. - f0) * pow(1. - max(dot(m, v), 0.), 5.)) * min(spec, 12.)) * k * nl * sh;
  }
  float fr = pow(1. - max(dot(n, v), 0.), 5.); vec3 r = reflect(d, n);
  if (id != 10.) c += skyward(vec3(r.x, abs(r.y), r.z)) * mix(f0, vec3(1), fr * (1. - rough)) * (metal > .5 ? 1.1 : .3) * ao;
  c += flat_ * mix(vec3(.04, .04, .045), won > .5 ? vec3(.20, .17, .16) : vec3(.09, .11, .13), n.y * .5 + .5) * ao;
  return c * mix(.35, 1., ao) + glow;
}
/** Haze over the ground, thicker far away; it takes the colour of the sky behind it. */
vec3 air(vec3 c, vec3 o, vec3 d, float t) {
  float fog = 1. - exp(-pow(max(t - 9., 0.) * (won > .5 ? .021 : .028), 1.3)); vec3 far = skyward(normalize(vec3(d.x, max(d.y, .03), d.z)));
  c = mix(c, far * (won > .5 ? .85 : .9), fog);
  if (won < .5) {
    // Steam and dust stand over the pit.
    float sum = 0.; for (int i = 0; i < 26; i++) { float s = 7. + float(i) * .75; if (s > t) break; vec3 q = o + d * s; float k = smoothstep(4., -3., pit(q.xz)); sum += k * smoothstep(.42, .75, fbm(vec3(q.x * .42, q.y * .26, q.z * .42))) * exp(-max(q.y, 0.) * .13); }
    c = mix(c, vec3(.135, .145, .155) + vec3(.9, .22, .05) * .20 * exp(-max(o.y + d.y * 14., 0.) * .5), 1. - exp(-sum * .085));
  }
  return c;
}
vec3 shade(vec3 o, vec3 d, bool again) {
  float t = .5; vec2 h = vec2(0);
  for (int i = 0; i < 380; i++) { h = map(o + d * t); if (h.x < .0006 * t || t > 95.) break; t += h.x * .9; }
  if (t > 95.) return skyward(d);
  return air(lit(o, d, t, h.y), o, d, t);
}

void main() {
  vec2 uv = (gl_FragCoord.xy + origin - .5 * size) / size.y;
  vec3 o = won > .5 ? vec3(-1.2, 2.6, -3.) : vec3(-2.2, 4.4, -3.), f = normalize((won > .5 ? vec3(1.4, 3.4, 12.) : vec3(1.6, .9, 14.)) - o), r = normalize(cross(vec3(0, 1, 0), f)), u = cross(f, r), d = normalize(f * 1.25 + r * uv.x + u * uv.y);
  float t = .5; vec2 h = vec2(0);
  for (int i = 0; i < 380; i++) { h = map(o + d * t); if (h.x < .0006 * t || t > 95.) break; t += h.x * .9; }
  vec3 c;
  if (t > 95.) c = skyward(d);
  else {
    c = lit(o, d, t, h.y);
    if (h.y == 10.) {
      // The water shows the field upside down.
      vec3 p = o + d * t, n = normalize(vec3((noise(p * vec3(3., 1., 1.2)) - .5) * .05, 1., (noise(p * vec3(3., 1., 1.2) + 7.) - .5) * .05)), q = reflect(d, n);
      float s = .1; vec2 k = vec2(0); for (int i = 0; i < 160; i++) { k = map(p + n * .02 + q * s); if (k.x < .002 * s || s > 60.) break; s += k.x; }
      vec3 m = s > 60. ? skyward(q) : lit(p + n * .02, q, s, k.y); c += m * mix(.25, .95, pow(1. - max(dot(n, -d), 0.), 3.));
    }
    c = air(c, o, d, t);
  }
  float far = min(t, 60.);
  if (won > .5) c += GOLD * .05 * halo(o, d, vec3(-4., 1.6, 26.), far);
  else c += vec3(1., .2, .05) * .018 * halo(o, d, PIT + vec3(0., -2.5, 0.), far);
  c = c * 1.1; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  color = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}
