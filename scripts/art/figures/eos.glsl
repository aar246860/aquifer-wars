// Eos, speaker of the council of the analyticals. An old man of brass and ink-green cloth, who measures a harmonic prism.
// 1 skin 2 eye 3 hair 4 brass 5 cloth 6 leather 7 prism 8 lips 9 enamel plate 10 lit gem
Face who() { return Face(.98, 1.05, 1.08, 1.15, .50, 1.05, vec3(0)); }
const vec3 PRISM = vec3(.86, -1.20, 1.95);
const vec3 LOOK = vec3(-1.1, -1.2, 6.);
/** The head sits turned and lowered on the neck. */
vec3 toHead(vec3 p) { p.y += .02; p.xz *= rot(.06); p.yz *= rot(-.10); p.xy *= rot(-.05); return p; }
float strand(float u) { return abs(fract(u) - .5) * 2.; }
/** Height over the plane in which the circlet lies: above the brow in front, down to the ears behind. */
float tiara(vec3 p) { return dot(p - vec3(0, .56, .80), normalize(vec3(0, 1., -.30))); }
vec2 hair(vec3 p) {
  float ax = abs(p.x), d = 1e9, away = length(p - vec3(0, -.1, -.4)) - 1.9; if (away > .4) return vec2(away, 3.);
  // Under everything a cap, so that no skin shows between the blades.
  float up = tiara(p); d = smax(ell(p - vec3(0, .37, -.20), vec3(.835, .965, 1.09)), max(-up, -p.y - .35 + max(p.z + .12, 0.)), .05);
  // Combed back hard from the brow in broad blades that rise first and then lie down.
  for (int i = 0; i < 13; i++) {
    float k = float(i) - 6., s = k / 6., c = 1. - s * s, h = .07 * sin(k * 7.3), v = abs(s);
    vec3 a = vec3(s * .74, .62 - .36 * s * s * v, .72 - .46 * v * v * v), b = vec3(s * (1.16 + h), 1.74 - .92 * s * s + 1.6 * h, .50 - .44 * v), e = vec3(s * 1.18 + h, .80 - .95 * s * s + 2. * h, -1.62 + .30 * s * s);
    d = smin(d, blade(p, a, b, e, vec3(1, -1.3 * s, 0), .235 + .8 * h, 1.7, 4., .20), .008);
  }
  // Nothing of it stands through the circlet.
  d = max(d, max(-up, min(.14 - up, ell(p - vec3(0, .37, -.20), vec3(.89, .99, 1.13)))));
  // Mane: from the temples and the back of the skull down past the collar.
  for (int i = 0; i < 8; i++) {
    float k = float(i), s = i % 2 == 0 ? 1. : -1., t = floor(k * .5) / 3.;
    vec3 a = vec3(s * mix(.66, .42, t), mix(.22, .55, t), mix(-.12, -.75, t)), b = vec3(s * mix(1.02, .92, t), mix(-.45, -.15, t), mix(-.55, -1.30, t)), e = vec3(s * mix(.86, 1.12, t), mix(-1.35, -1.75, t) + .2 * sin(k * 3.), mix(-.30, -1.0, t));
    d = smin(d, blade(p, a, b, e, vec3(.35 * s, 0, 1), .24, 2.0, 5., .17), .02);
  }
  return vec2(d, 3.);
}
/** The circlet of the speaker: a band of brass that rises to a point over the brow, with enamel let in and one stone. The hair starts behind it. */
vec2 circlet(vec3 p) {
  float ax = abs(p.x), up = tiara(p), e = ell(p - vec3(0, .37, -.20), vec3(.93, 1.035, 1.175)), tall = .085 + .20 * max(0., 1. - ax * 3.6) * step(0., p.z);
  if (abs(up) > .7 || e > .6) return vec2(max(abs(up) - .5, e - .3) + .1, 4.);
  float low = -up - .10 - .07 * max(0., 1. - ax * 5.), high = up - tall, slab = max(low, high), d = max(abs(e) - .040, slab);
  // Two raised rims with a sunk field between them.
  float rim = max(abs(e) - .068, abs(slab) - .022); vec2 r = vec2(d, 9.); r = nearer(r, vec2(rim, 4.));
  float rib = max(max(abs(e) - .060, slab), abs(fract(ax * 6.5) - .5) / 6.5 - .010); if (ax > .16) r = nearer(r, vec2(rib, 4.));
  vec3 g = p - vec3(0, .665, .955); g.yz *= rot(-.42); float stone = max(abs(g.x) * .80 + abs(g.y) * .55, 0.) - .070; stone = max(stone * .8, abs(g.z) - .075 + .5 * (abs(g.x) + abs(g.y)));
  r = nearer(r, vec2(stone, 10.)); return vec2(r.x * .8, r.y);
}
float beard(vec3 p) {
  float away = length(p - vec3(0, -.95, .55)) - 1.15; if (away > .3) return away;
  vec3 q = vec3(abs(p.x), p.yz); float d = 1e9;
  // Along the jaw, in short blades that overlap.
  for (int i = 0; i < 4; i++) { float t = float(i) / 3.; vec3 a = mix(vec3(.66, .10, .04), vec3(.44, -.74, .58), t); d = smin(d, blade(q, a, a + vec3(.05, -.30, .07), a + vec3(-.12, -.62, .14), vec3(0, .3, 1), .17, 2.0, 4., .16), .02); }
  // The beard itself: blades of uneven length that close to one point, thrown a little to a side.
  for (int i = 0; i < 9; i++) {
    float k = float(i) - 4., s = k / 4., m = 1. - abs(s), odd = i % 2 == 0 ? 1. : -1.;
    vec3 a = vec3(s * .42, -.80 + .16 * s * s, .78 - .26 * s * s), b = vec3(s * .62 + .03 * odd, -1.26 - .10 * odd, 1.02 + .07 * odd - .30 * s * s), c = vec3(.24 + s * .34, -1.62 - .62 * m * m + .14 * odd, .78 - .16 * abs(s) + .10 * odd);
    d = smin(d, blade(p, a, b, c, vec3(1, 0, -.7 * s), .17 + .03 * odd, 1.35, 3., .17), .008);
  }
  for (int i = 0; i < 6; i++) { float k = float(i) - 2.5, s = k / 2.5; d = min(d, blade(p, vec3(s * .30, -.86, .90 - .12 * s * s), vec3(s * .46, -1.22, 1.13 - .20 * s * s), vec3(.22 + s * .30, -1.72 + .13 * sin(k * 4.), .96 - .10 * s * s), vec3(1, 0, -.6 * s), .085, 1.3, 2., .15)); }
  // Moustache.
  d = min(d, blade(q, vec3(.02, -.47, .99), vec3(.22, -.50, 1.08), vec3(.50, -1.12, .84), vec3(.5, .8, 0), .095, 1.5, 4., .16));
  d = min(d, blade(q, vec3(.13, -.47, .95), vec3(.36, -.50, .95), vec3(.62, -.95, .66), vec3(.5, .8, 0), .080, 1.5, 3., .16));
  return min(d, blade(p, vec3(0, -.79, .89), vec3(0, -.92, .97), vec3(.03, -1.2, 1.02), vec3(1, 0, 0), .06, 1.4, 3., .15));
}
float brows(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); if (length(q - vec3(.35, .22, .8)) > .7) return length(q - vec3(.35, .22, .8)) - .45;
  float d = blade(q, vec3(.08, .125, .915), vec3(.30, .245, .945), vec3(.54, .215, .74), vec3(.3, 1, 0), .056, 1.4, 3., .20);
  return min(d, blade(q, vec3(.30, .205, .90), vec3(.46, .285, .86), vec3(.63, .27, .64), vec3(.3, 1, 0), .042, 1.4, 3., .20));
}
vec2 prop(vec3 p) {
  // The prism: six sides, two points.
  vec3 q = p - PRISM; q.xy *= rot(.28); q.yz *= rot(.2);
  vec3 a = abs(q); float hex = max(a.x * .866 + a.z * .5, a.z) - .15, d = max(hex, (a.y - .42) * .62 + (length(q.xz)) * .78 - .02);
  vec2 r = vec2(d * .9, 7.);
  // Calipers: two bowed legs, a graduated arc, a pivot above.
  float legs = 1e9; for (int i = 0; i < 2; i++) { float s = i == 0 ? 1. : -1.; vec2 l = rod(q, vec3(0, .92, 0), vec3(s * .62, .55, 0), vec3(s * .20, -.18, 0)); legs = min(legs, l.x - mix(.050, .016, l.y)); }
  r = nearer(r, vec2(legs, 4.));
  float arc = max(band(q.xzy - vec3(0, 0, .90), .52, vec2(.030, .012), .004), q.y - .74); arc = max(arc, -(q.y - .48)); r = nearer(r, vec2(arc, 4.));
  r = nearer(r, vec2(cyl((q - vec3(0, .93, 0)).xzy, .095, .06) - .008, 4.)); r = nearer(r, vec2(cap(q, vec3(0, .93, 0), vec3(0, 1.18, 0), .034), 4.));
  return nearer(r, vec2(sphere(q - vec3(0, 1.20, 0), .055), 4.));
}
/** The hand that holds the pivot of the calipers from behind, two fingers raised. */
vec2 hand(vec3 p) {
  vec3 q = p - PRISM; if (length(q - vec3(.1, .6, -.1)) > 1.8) return vec2(length(q - vec3(.1, .6, -.1)) - 1.5, 6.);
  q /= 1.18; vec3 P = vec3(.36, .50, -.42);
  vec3 up = normalize(vec3(-.12, 1., .10)), fw = normalize(vec3(-.45, .1, 1.)), sd = normalize(cross(up, fw));
  vec3 l = vec3(dot(q - P, sd), dot(q - P, up), dot(q - P, fw));
  float palm = box(l, vec3(.215, .24, .085), .07); palm = smin(palm, box(l - vec3(0, -.25, 0), vec3(.15, .14, .10), .08), .08);
  vec2 f = vec2(1e9, 0.);
  // Fore and middle finger meet the thumb at the pivot; the other two stand off.
  vec2 a = finger(l, vec3(-.155, .22, .0), vec3(-.12, 1, .15), vec3(-.35, 0, 1), vec3(.35, .85, .65), vec3(.27, .20, .15), .080); if (a.x < f.x) f = a;
  a = finger(l, vec3(-.050, .25, .0), vec3(-.03, 1, .10), vec3(-.25, 0, 1), vec3(.45, .95, .65), vec3(.30, .21, .15), .084); if (a.x < f.x) f = a;
  a = finger(l, vec3(.060, .235, .0), vec3(.08, 1, .05), vec3(0, 0, 1), vec3(.15, .50, .45), vec3(.28, .20, .15), .078); if (a.x < f.x) f = a;
  a = finger(l, vec3(.160, .19, .0), vec3(.22, 1, .0), vec3(0, 0, 1), vec3(.02, .30, .30), vec3(.22, .16, .13), .068); if (a.x < f.x) f = a;
  a = finger(l, vec3(-.20, -.10, .04), vec3(-.55, .75, .55), vec3(0, .7, .6), vec3(.0, .25, .30), vec3(.24, .20, .15), .088); if (a.x < f.x) f = a;
  vec2 r = vec2(smin(palm, f.x, .035), 6.);
  // Brass on the back of the hand and at every joint.
    float ring = max(f.x - .014, abs(fract(f.y + .5) - .56) - .075); ring = max(ring, f.y - 2.6); ring = max(ring, .02 - palm);
  r = nearer(r, vec2(ring, 4.));
  float back = max(box(l - vec3(0, .02, -.03), vec3(.20, .20, .085), .03), l.z + .055); r = nearer(r, vec2(back, 9.));
  r = nearer(r, vec2(max(box(l - vec3(0, .02, -.03), vec3(.215, .215, .09), .03), l.z + .075) , 4.));
  // Cuff and the arm down and back to the elbow.
  vec3 w = l - vec3(0, -.46, 0); float cuff = band(w, .19, vec2(.045, .11), .02); r = nearer(r, vec2(cuff, 4.));
  r.x *= 1.18; return r;
}
vec2 robe(vec3 p) {
  float ax = abs(p.x);
  // Trunk.
  float d = ell(p - vec3(0, -3.0, -.25), vec3(1.30, 1.55, .80));
  d = smin(d, ell(p - vec3(0, -2.05, -.35), vec3(1.55, .52, .62)), .3);
  vec2 r = vec2(d, 5.);
  // Mantle: falls from the shoulders in deep folds.
  float a = atan(p.x, p.z + .3), w0 = a * 6.5 + 1.1 * sin(p.y * 1.1 + a) + .5 * p.y, fold = .24 * (pow(abs(sin(w0)), .75) - .55) + .035 * sin(w0 * 5.3 + p.y * 2.);
  vec3 q = p - vec3(0, -3.3, -.45); float m = ell(q, vec3(2.05, 2.15, 1.20)) + fold * smoothstep(-1.62, -2.5, p.y);
  float hole = cut(vec3(ax, p.yz), vec3(.42, -2.2, .55), vec3(-1., -.16, .42));
  m = smax(m, hole, .05); m = smax(m, p.y + 1.62 + .20 * ax, .08); r = nearer(r, vec2(m * .8, 5.));
  float hem = max(abs(m) - .035, abs(hole + .02) - .055); r = nearer(r, vec2(hem * .8, 4.));
  // Breast plate in facets under it, with a round stone.
  vec3 b = vec3(ax, p.yz) - vec3(0, -2.75, .50); float plate = smax(smax(cut(b, vec3(0, .1, .16), vec3(.42, .20, 1)), cut(b, vec3(0, -.4, .14), vec3(.38, -.35, 1)), .02), max(ax - .70, abs(b.y) - .95), .03);
  plate = max(plate, -b.z - .4); r = nearer(r, vec2(plate, 9.));
  vec3 g = p - vec3(0, -2.42, .66); g.yz *= rot(-.16);
  r = nearer(r, vec2(torus(g.xzy, .215, .042), 4.)); r = nearer(r, vec2(ell(g, vec3(.185, .185, .09)), 10.));
  for (int i = 0; i < 3; i++) { vec3 k = p - vec3(0, -2.42, .60); float R = .36 + .13 * float(i); float t = max(band((k).xzy, R, vec2(.012, .10), .004), -.02 + k.y * .0); t = max(t, plate - .018); r = nearer(r, vec2(t, 4.)); }
  return r;
}
vec2 collar(vec3 p) {
  // Tall plates round the neck, open in front, the left one higher.
  float a = atan(p.x, p.z + .25), h = -1.02 + .30 * cos(a * 1.) * -1. + .16 * sin(a) , R = .70 + .20 * (p.y + 1.9) + .10 * sin(a) * step(0., a);
  float s = length(vec2(p.x, p.z + .28)) - R, seg = abs(fract(a * 1.60 + .5) - .5) / 1.60 * R;
  float d = max(abs(s) - .035, p.y - h - .10 * cos(a * 10.05)); d = max(d, -2.05 - p.y); d = max(d, .52 - abs(a)); float whole = d; d = max(d, .016 - seg);
  vec2 r = vec2(d * .8, 9.);
  float rim = max(max(abs(s) - .062, abs(p.y - h - .10 * cos(a * 10.05) + .02) - .035), .50 - abs(a)); float end = max(max(abs(s) - .062, abs(abs(a) - .52) * R - .035), max(p.y - h - .1, -2.05 - p.y));
  return nearer(r, vec2(min(rim, end) * .75, 4.));
}
vec2 shoulder(vec3 p) {
  // Only the far shoulder is armoured: three shells, one over the other. The near one carries the cloth.
  vec3 q = p - vec3(1.55, -2.12, -.30); q.xy *= rot(-.42); vec2 r = vec2(1e9, 0.);
  if (length(q) > 1.8) return vec2(length(q) - 1.4, 9.);
  for (int i = 0; i < 3; i++) {
    float k = float(i); vec3 s = q - vec3(.10 * k, -.26 * k, 0); float e = ell(s, vec3(.80 - .05 * k, .62, .84 - .04 * k)), sh = max(abs(e) - .035, -(s.y - .02 + .10 * s.x));
    r = nearer(r, vec2(sh * .85, 9.)); float rim = max(abs(e) - .062, abs(s.y - .05 + .10 * s.x) - .045); r = nearer(r, vec2(rim * .85, 4.));
  }
  vec3 s = q - vec3(-.05, .60, .15); r = nearer(r, vec2(torus(s, .17, .035), 4.)); return nearer(r, vec2(ell(s, vec3(.14, .09, .14)), 10.));
}
vec2 halo(vec3 p) {
  // The circle of an instrument behind the head, broken on one side, a second one across it.
  vec3 q = p - vec3(.0, .28, -1.05); q.xz *= rot(.20); q.yz *= rot(.12); q = q.xzy; float a = atan(q.x, q.z);
  float R = 1.60, d = band(q, R, vec2(.085, .045), .012); float gap = -(abs(a - 2.35) - .62) * R; d = max(d, gap);
  float tick = max(band(q, R - .15, vec2(.075, .018), .004), abs(fract(a * 14.324) - .5) / 14.324 * R - .011); tick = max(tick, gap); d = min(d, tick);
  float major = max(band(q, R + .17, vec2(.13, .026), .004), abs(fract(a * 1.9099) - .5) / 1.9099 * R - .030); d = min(d, max(major, gap));
  float groove = band(q, R, vec2(.018, .06), .004); d = max(d, -groove);
  vec3 t = q; t.xy *= rot(1.05); t.yz *= rot(.35); d = min(d, max(band(t, 1.42, vec2(.030, .020), .006), -1.));
  vec2 r = vec2(d, 4.);
  for (int i = 0; i < 3; i++) { float b = -.75 + 1.05 * float(i); vec3 n = q - vec3(sin(b) * R, .06, cos(b) * R); r = nearer(r, vec2(torus(n, .105, .026), 4.)); r = nearer(r, vec2(sphere(n, .085), 10.)); }
  return r;
}
vec2 sleeve(vec3 p) {
  vec3 w = PRISM + vec3(.42, -.02, -.47), e = vec3(2.05, -3.45, .75), s = vec3(1.72, -2.35, -.15);
  float d = cone(p, w, e, .20, .46); d = smin(d, cone(p, e, s, .46, .52), .15);
  vec3 dir = normalize(e - w); float t = dot(p - w, dir); d += .030 * sin(t * 15. + 3. * noise(p * 2.)) * smoothstep(.1, .5, t);
  vec2 r = vec2(d * .85, 5.); float bracer = max(cone(p, w, e, .235, .40), abs(t - .42) - .30); bracer = max(bracer, .0 - t + .06);
  r = nearer(r, vec2(bracer * .9, 9.)); for (int i = 0; i < 2; i++) r = nearer(r, vec2(max(cone(p, w, e, .262, .425), abs(t - .13 - .56 * float(i)) - .04) * .9, 4.)); return r;
}
vec2 map(vec3 p) {
  vec3 h = toHead(p); vec2 r = vec2(1e9, 0.); float far = length(h - vec3(0, -.2, -.1));
  if (far < 2.3) { r = face(h, who()); r = nearer(r, hair(h)); r = nearer(r, circlet(h)); r = nearer(r, vec2(beard(h), 3.)); r = nearer(r, vec2(brows(h), 3.)); } else r = vec2(far - 2.0, 3.);
  r = nearer(r, vec2(throat(p), 1.)); r = nearer(r, robe(p)); r = nearer(r, collar(p)); r = nearer(r, shoulder(p)); r = nearer(r, halo(p)); r = nearer(r, prop(p)); r = nearer(r, hand(p));
  return nearer(r, sleeve(p));
}
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) {
  int k = int(m + .5); vec3 h = toHead(p); float w = fbm(p * 4.), s = fbm(p * 14.);
  if (k == 1) { c = mix(vec3(.60, .42, .32), vec3(.66, .34, .25), smoothstep(.34, .0, length(vec3(abs(h.x) - .42, h.y + .22, h.z - .7)))); c = mix(c, vec3(.55, .27, .22), smoothstep(.22, .05, length(h - vec3(0, -.33, 1.05))) * .6); c *= .92 + .16 * w; gloss = .35; }
  else if (k == 2) { float q; c = ball(h, toHead(LOOK), vec3(.25, .60, .62), q); gloss = .95; }
  else if (k == 3) { c = mix(vec3(.62, .66, .68), vec3(.80, .80, .76), w); gloss = .45; }
  else if (k == 4) { c = mix(vec3(.72, .47, .17), vec3(.88, .64, .27), w); c = mix(c, vec3(.16, .34, .31), smoothstep(.52, .68, fbm(p * 5. + 3.)) * .75); gloss = .8; metal = 1.; }
  else if (k == 5) {
    c = mix(vec3(.012, .070, .092), vec3(.018, .100, .120), w); gloss = .12;
    // Gold thread beside the hem: two lines, and between them the falling limb of a drawdown curve, over and over.
    float u = -cut(vec3(abs(p.x), p.yz), vec3(.42, -2.2, .55), vec3(-1., -.16, .42)), v = fract(p.y * 1.9), arc = .115 + .20 * (1. - exp(-3.2 * v));
    if (p.z > -.3 && u > .05 && u < .5) { float t = min(min(abs(u - .10), abs(u - .36)), max(abs(u - arc) * .8, 0.)); c = mix(c, vec3(.62, .42, .15), smoothstep(.014, .006, t)); }
  }
  else if (k == 6) { c = vec3(.10, .075, .065) * (.8 + .5 * s); gloss = .4; }
  else if (k == 7) { c = vec3(.5, .95, .95); vec3 q = p - PRISM; glow = mix(vec3(.25, 1.25, 1.2), vec3(1.6, 1.25, .55), smoothstep(-.35, .4, q.y + .25 * n.x)) * (.55 + .65 * abs(n.x)); gloss = 1.; }
  else if (k == 8) { c = vec3(.50, .26, .22); gloss = .5; }
  else if (k == 9) { c = mix(vec3(.02, .125, .15), vec3(.03, .19, .21), w); c = mix(c, vec3(.30, .24, .15), smoothstep(.60, .72, s) * .6); gloss = .65; metal = 1.; }
  else { c = vec3(.3, .9, .9); glow = vec3(.15, .95, .9) * (.5 + .5 * n.y); gloss = 1.; }
}
