// Korr, foreman of the numericals. A broad man in gun metal, lit from below by the slag in his own gauntlet.
// 1 skin 2 eye 3 beard 4 bare steel 5 cloth 6 rubber 7 slag 8 lips 9 painted plate 10 lamp glass 11 brass
Face who() { return Face(1.13, 1.30, 1.10, 1.05, .20, 1.5, vec3(0)); }
const vec3 LOOK = vec3(3.3, -2.0, 8.);
const vec3 FIST = vec3(-.55, -1.42, 2.15);
vec3 toHead(vec3 p) { p -= vec3(.04, -.16, .20); p.xz *= rot(.04); p.yz *= rot(-.10); p.xy *= rot(.10); return p; }
vec3 toBody(vec3 p) { p.y -= .50; p.xz *= rot(-.20); p.xy *= rot(-.07); return p; }
float beard(vec3 p) {
  float away = length(p - vec3(0, -.8, .45)) - 1.05; if (away > .3) return away;
  vec3 q = vec3(abs(p.x), p.yz); float d = 1e9;
  for (int i = 0; i < 5; i++) { float t = float(i) / 4.; vec3 a = mix(vec3(.72, -.02, .06), vec3(.40, -.80, .62), t); d = smin(d, blade(q, a, a + vec3(.07, -.22, .06), a + vec3(-.10, -.42 - .10 * t, .10), vec3(0, .3, 1), .18, 1.8, 4., .16), .02); }
  for (int i = 0; i < 7; i++) {
    float k = float(i) - 3., s = k / 3., odd = i % 2 == 0 ? 1. : -1.; vec3 a = vec3(s * .40, -.82 + .12 * s * s, .86 - .22 * s * s);
    d = smin(d, blade(p, a, vec3(s * .50, -1.12, 1.06 - .20 * s * s), vec3(s * .40 + .03 * odd, -1.40 - .10 * (1. - s * s) + .05 * odd, .92 - .12 * abs(s)), vec3(1, 0, -.6 * s), .16, 1.4, 3., .17), .015);
  }
  d = min(d, blade(q, vec3(.0, -.48, .99), vec3(.24, -.47, 1.05), vec3(.46, -.98, .84), vec3(.5, .8, 0), .115, 1.3, 4., .17));
  return min(d, blade(q, vec3(.14, -.47, .95), vec3(.36, -.48, .94), vec3(.56, -.86, .68), vec3(.5, .8, 0), .085, 1.4, 3., .16));
}
float brows(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); if (length(q - vec3(.35, .22, .8)) > .7) return length(q - vec3(.35, .22, .8)) - .45;
  return blade(q, vec3(.07, .115, .93), vec3(.32, .225, .965), vec3(.60, .20, .70), vec3(.2, 1, 0), .066, 1.3, 3., .2);
}
vec2 helmet(vec3 p) {
  float away = length(p - vec3(0, .3, -.1)) - 1.7; if (away > .4) return vec2(away, 9.);
  vec3 q = vec3(abs(p.x), p.yz);
  // A shell of flat plates, not a dome.
  float s = ell(p - vec3(0, .34, -.14), vec3(.98, .96, 1.16));
  s = max(s, cut(q, vec3(.42, .98, 0), vec3(.42, 1, .12))); s = max(s, cut(q, vec3(.72, .78, 0), vec3(1, .75, .1))); s = max(s, cut(q, vec3(0, .9, -.6), vec3(.2, .8, -1))); s = max(s, cut(q, vec3(.86, .4, 0), vec3(1, .12, 0))); s = max(s, cut(q, vec3(0, .80, .72), vec3(0, .80, 1))); s = max(s, cut(q, vec3(.55, .5, .78), vec3(.75, .1, .8)));
  // Open in front of the face, long over the ears.
  float gate = max(max(p.y - .36, -(p.z - .10 - .22 * (p.y))), q.x - .84); s = smax(s, -gate, .01); s = max(s, -.62 - p.y - .3 * p.z);
  float seams = min(abs(q.x - .30), abs(p.z + .18 + .1 * p.y)); s = max(s, -(max(seams - .012, -(s + .035))));
  vec2 r = vec2(s, 9.);
  vec3 k = p - vec3(0, .37, .98); k.yz *= rot(-.30); float peak = max(max(cham(k, vec3(.66, .055, .34), .04), cut(vec3(abs(k.x), k.yz), vec3(.46, 0, .24), vec3(.75, 0, .8))), -1.); r = nearer(r, vec2(peak, 4.));
  // Brow band, bolted; keel over the crown.
  float band_ = max(max(abs(p.y - .42 - .05 * p.z) - .085, ell(p - vec3(0, .34, -.12), vec3(1.05, 1.03, 1.22))), -gate); band_ = max(band_, cut(q, vec3(.55, .5, .85), vec3(.75, .0, .8))); r = nearer(r, vec2(band_, 4.));
  r = nearer(r, vec2(max(max(max(abs(p.x) - .13, ell(p - vec3(0, .34, -.14), vec3(1.05, 1.08, 1.24))), .42 - p.y), p.y - 1.08 + .1 * p.z), 4.));
  for (int i = 0; i < 3; i++) { vec3 b = q - vec3(.22 + .24 * float(i), .44, .98 - .20 * sq(float(i) * .8)); r = nearer(r, vec2(sphere(b, .040), 11.)); }
  // Ear cup with a hinge.
  vec3 e = q - vec3(.93, .02, -.06); r = nearer(r, vec2(cyl(e.yxz, .30, .09) - .015, 4.)); r = nearer(r, vec2(cyl((e - vec3(.09, 0, 0)).yxz, .19, .05), 9.)); r = nearer(r, vec2(torus((e - vec3(.14, 0, 0)).yxz, .12, .03), 11.));
  // Cheek guard.
  r = nearer(r, vec2(bar(q, vec3(.88, -.12, .06), vec3(.74, -.66, .42), vec3(1, 0, 0), vec2(.16, .045), .03), 9.));
  return r;
}
/** The glass before one eye: a grid in a square frame, on an arm from the ear. */
vec2 monocle(vec3 p) {
  vec3 q = p - vec3(-.40, .0, 1.03); q.xz *= rot(.42); q.xy *= rot(.05); if (length(q) > 1.6) return vec2(length(q) - 1.2, 4.);
  float o = cham(q, vec3(.265, .225, .055), .05), i = cham(q, vec3(.205, .165, .2), .035); vec2 r = vec2(max(o, -i), 4.);
  r = nearer(r, vec2(cham(q, vec3(.21, .17, .012), .03), 10.));
  vec2 g = abs(fract(q.xy / vec2(.1025, .0825) + .5) - .5) * vec2(.1025, .0825); r = nearer(r, vec2(max(min(g.x, g.y) - .007, cham(q, vec3(.21, .17, .030), .03)), 4.));
  r = nearer(r, vec2(bar(p, vec3(-.62, .02, .92), vec3(-.96, .06, .02), vec3(0, 1, 0), vec2(.035, .06), .02), 11.));
  return r;
}
vec2 fist(vec3 p) {
  vec3 l = p - FIST; float away = length(l - vec3(0, 0, -.5)) - 1.9; if (away > .4) return vec2(away, 9.);
  l.xz *= rot(-.62); l.yz *= rot(.18); l.xy *= rot(.10); l /= 1.62; vec2 r = vec2(1e9, 0.); float core = box(l - vec3(0, .02, -.06), vec3(.40, .24, .28), .1);
  for (int i = 0; i < 4; i++) {
    float x = (float(i) - 1.5) * .225, k = 1. - .05 * abs(float(i) - 1.2) * 1.3; vec3 K = vec3(x, .27 * k, .20), A = vec3(x * 1.02, -.09, .47 * k), B = vec3(x, -.335, .27), C = vec3(x * .96, -.20, .02);
    r = nearer(r, vec2(bar(l, K, A - vec3(0, -.03, .02), vec3(0, 1, .6), vec2(.096, .092), .035), 9.)); r = nearer(r, vec2(bar(l, A - vec3(0, .07, .01), B, vec3(0, .3, 1), vec2(.090, .080), .03), 4.)); r = nearer(r, vec2(bar(l, B, C, vec3(0, -1, .4), vec2(.082, .072), .03), 9.));
    core = min(core, min(cap(l, K, A, .072), cap(l, A, B, .07)));
    r = nearer(r, vec2(cyl((l - K - vec3(0, .02, .03)).yxz, .100, .088) - .006, 4.)); r = nearer(r, vec2(sphere(l - K - vec3(0, .105, .07), .030), 11.));
  }
  // Thumb, laid across.
  r = nearer(r, vec2(bar(l, vec3(.50, .02, -.02), vec3(.44, -.26, .36), vec3(1, 0, .4), vec2(.10, .10), .035), 9.)); r = nearer(r, vec2(bar(l, vec3(.40, -.31, .40), vec3(.02, -.36, .56), vec3(0, 0, 1), vec2(.095, .085), .03), 4.)); core = min(core, cap(l, vec3(.48, -.05, .05), vec3(.36, -.30, .40), .08));
  // Back of the hand: four plates, each split again, as a mesh is refined.
  vec3 b = l - vec3(0, .27, -.17); b.yz *= rot(-.14); vec2 c = vec2(b.x / .235, b.z / .18), f = abs(fract(c) - .5); float cells = max(cham(b, vec3(.46, .075, .33), .05), (max(f.x * .235, f.y * .18) - .0) - min(.235 * .5 - .016, .18 * .5 - .0)); cells = max(cells, -(.0155 - min((.5 - f.x) * .235, (.5 - f.y) * .18)));
  r = nearer(r, vec2(cells, 9.));
  // Cuff: thick rings and the arm in a cage.
  vec3 w = (l - vec3(0, .02, -.50)).xzy; r = nearer(r, vec2(band(w, .40, vec2(.075, .085), .02), 4.)); r = nearer(r, vec2(band(w + vec3(0, .24, 0), .45, vec2(.06, .07), .02), 9.)); r = nearer(r, vec2(band(w + vec3(0, .48, 0), .50, vec2(.07, .10), .02), 4.));
  float a = atan(w.x, w.z), n = floor(a / (PI / 4.) + .5) * PI / 4.; vec3 v = w; v.xz *= rot(n); r = nearer(r, vec2(cham(v - vec3(0, -.32, .47), vec3(.05, .30, .05), .02), 11.));
  core = min(core, cyl(w + vec3(0, .35, 0), .36, .45));
  r = nearer(r, vec2(core, 7.)); r.x *= 1.62 * .9; return r;
}
vec2 trunk(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); vec2 r = vec2(ell(p - vec3(0, -3.0, -.35), vec3(1.95, 1.6, .95)), 6.);
  // Breast plate in slabs, a hatch with a grating in the middle.
  float b = smax(cut(q, vec3(0, -2.2, .88), vec3(.30, .36, 1)), cut(q, vec3(0, -3.0, .92), vec3(.34, -.18, 1)), .02); b = max(b, max(q.x - 1.75, p.y + 1.72 + .10 * q.x)); b = max(b, -p.z - .3); b = max(b, -4.6 - p.y);
  b = max(b, -(max(abs(q.x - .66) - .014, -b - .05))); r = nearer(r, vec2(b, 9.));
  vec3 h = p - vec3(0, -2.62, .92); h.yz *= rot(-.10); float fr = max(cham(h, vec3(.47, .36, .14), .10), -cham(h, vec3(.36, .25, .4), .06)); r = nearer(r, vec2(fr, 4.));
  float bars = max(min(abs(fract(h.x / .18 + .5) - .5) * .18, abs(fract(h.y / .125 + .5) - .5) * .125) - .017, cham(h, vec3(.37, .26, .07), .05)); r = nearer(r, vec2(bars, 4.)); r = nearer(r, vec2(cham(h, vec3(.37, .26, .0), .05), 7.));
  for (int i = 0; i < 4; i++) { vec3 s = h - vec3(i < 2 ? -.41 : .41, i % 2 == 0 ? -.30 : .30, .13); r = nearer(r, vec2(sphere(s, .034), 11.)); }
  // Gorget: a tall ring the head sinks into.
  vec3 g = p - vec3(0, -1.66, .02); g.yz *= rot(.26); float R = .92 - .10 * g.y; float ring = max(abs(length(g.xz * vec2(1, .92)) - R) - .075, abs(g.y) - .30); r = nearer(r, vec2(ring * .85, 9.)); r = nearer(r, vec2(band(g - vec3(0, .29, 0), .90, vec2(.105, .055), .02) * .85, 4.)); r = nearer(r, vec2(band(g + vec3(0, .28, 0), .97, vec2(.11, .06), .02) * .85, 4.));
  r = nearer(r, vec2(cyl(g, .80, .2), 6.));
  return r;
}
vec2 pauldron(vec3 p) {
  vec2 r = vec2(1e9, 0.);
  // The near one, a block of armour in three steps with a burnt edge.
  vec3 q = p - vec3(1.98, -1.62, .10); q /= 1.12; q.xy *= rot(-.24); q.xz *= rot(.10); float away = length(q) - 2.;
  if (away < .4) {
    for (int i = 0; i < 3; i++) { float k = float(i); vec3 s = q - vec3(.13 * k, -.42 * k, .02 * k), t = s; float d = cham(t, vec3(.98 - .10 * k, .30, .98 - .07 * k), .22); d = max(d, cut(vec3(s.x, s.y, abs(s.z)), vec3(.2, .22, .5), vec3(.30, 1, .42))); d = max(d, -cham(t + vec3(.1, .22, 0), vec3(.92 - .1 * k, .30, .88 - .07 * k), .2));
      r = nearer(r, vec2(d, 9.)); float rim = max(max(cham(t, vec3(1.015 - .10 * k, .32, 1.015 - .07 * k), .22), abs(s.y + .24) - .055), -cham(t, vec3(.90 - .1 * k, .5, .90 - .07 * k), .2)); r = nearer(r, vec2(rim, 4.)); }
    for (int i = 0; i < 4; i++) { vec3 s = q - vec3(-.52 + .36 * float(i), .02, .97 - .05 * abs(float(i) - 1.5)); r = nearer(r, vec2(sphere(s, .05), 11.)); }
    // Stacks behind the shoulder.
    for (int i = 0; i < 2; i++) { vec3 s = p - vec3(1.28 + .46 * float(i), -.62 - .20 * float(i), -1.0); s.xy *= rot(-.10); float t = max(cyl(s, .19, .95), -cyl(s - vec3(0, .5, 0), .135, .9)); r = nearer(r, vec2(t, 4.)); r = nearer(r, vec2(band(s - vec3(0, .62, 0), .20, vec2(.045, .06), .01), 11.)); r = nearer(r, vec2(cyl(s - vec3(0, .55, 0), .14, .02), 7.)); }
  } else r = vec2(away, 9.);
  // The far one is only the harness of the gauntlet.
  vec3 f = p - vec3(-1.62, -2.0, -.05); r = nearer(r, vec2(max(sphere(f, .72), cut(f, vec3(-.3, .2, .4), vec3(-.6, .5, .6))), 9.)); return r;
}
vec2 arm(vec3 p) {
  vec2 r = vec2(cone(p, vec3(-1.9, -1.7, .0), vec3(-2.3, -2.7, .7), .46, .50), 6.); r = nearer(r, vec2(cone(p, vec3(-2.3, -2.7, .7), FIST + vec3(-.45, -.15, -1.0), .50, .55), 6.));
  vec2 h = rod(p, vec3(-1.05, -.95, -.7), vec3(-2.55, -.35, .1), vec3(-1.95, -1.95, 1.2)); return nearer(r, vec2(h.x - .11 - .022 * sin(h.y * 110.), 6.));
}
vec2 map(vec3 p) {
  vec3 h = toHead(p), b = toBody(p); vec2 r; float far = length(h - vec3(0, 0, 0));
  if (far < 2.2) { r = face(h, who()); r = nearer(r, vec2(beard(h), 3.)); r = nearer(r, vec2(brows(h), 3.)); r = nearer(r, helmet(h)); r = nearer(r, monocle(h)); } else r = vec2(far - 1.9, 9.);
  r = nearer(r, vec2(throat(p), 1.)); r = nearer(r, trunk(b)); r = nearer(r, pauldron(b)); r = nearer(r, arm(p)); return nearer(r, fist(p));
}
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) {
  int k = int(m + .5); vec3 h = toHead(p); float w = fbm(p * 3.), s = fbm(p * 13.);
  if (k == 1) { c = mix(vec3(.50, .29, .19), vec3(.56, .24, .15), smoothstep(.34, .0, length(vec3(abs(h.x) - .42, h.y + .22, h.z - .7)))); c = mix(c, vec3(.46, .17, .11), smoothstep(.22, .05, length(h - vec3(0, -.33, 1.05))) * .6); c = mix(c, vec3(.11, .075, .06), smoothstep(.50, .72, fbm(h * 5. + 2.)) * .55);
    float scar = length(vec2(h.x - .47 - .10 * (h.y + .1) , max(abs(h.y + .12) - .36, 0.))); c = mix(c, vec3(.62, .36, .29), smoothstep(.026, .012, scar) * step(0., h.x)); gloss = .42; }
  else if (k == 2) { float q; c = ball(h, toHead(LOOK), vec3(.52, .27, .09), q); gloss = .95; }
  else if (k == 3) { c = mix(vec3(.050, .036, .032), vec3(.17, .14, .125), smoothstep(.45, .65, w)); gloss = .35; }
  else if (k == 4) { c = mix(vec3(.085, .09, .105), vec3(.17, .165, .165), w); c = mix(c, vec3(.26, .10, .04), smoothstep(.56, .70, s) * .6); gloss = .7; metal = 1.; }
  else if (k == 6) { c = vec3(.030, .029, .032); gloss = .4; }
  else if (k == 7) { float q = fbm(p * 5. + 4.); c = vec3(.6, .2, .05); glow = mix(vec3(1.0, .13, .01), vec3(2.3, 1.0, .20), smoothstep(.36, .66, q)); }
  else if (k == 8) { c = vec3(.36, .17, .13); gloss = .4; }
  else if (k == 9) { c = mix(vec3(.030, .036, .047), vec3(.050, .055, .068), w); c = mix(c, vec3(.16, .06, .03), smoothstep(.55, .75, fbm(p * vec3(6., 1.6, 6.) + 9.)) * .5); gloss = .55; metal = 1.; }
  else if (k == 10) { c = vec3(.4, .16, .04); glow = vec3(1.25, .42, .06) * (.55 + .9 * smoothstep(.2, -.2, h.y)); gloss = 1.; }
  else { c = mix(vec3(.52, .28, .09), vec3(.70, .42, .14), w); gloss = .75; metal = 1.; }
}
