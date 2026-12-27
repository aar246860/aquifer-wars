// Eos, speaker of the council of the analyticals. An old man of brass and ink-green cloth, who measures a harmonic prism.
// 1 skin 2 eye 3 hair 4 brass 5 cloth 6 leather 7 prism 8 lips 9 enamel plate 10 lit gem
Face who() { return Face(.98, 1.0, 1.0, 1.2, .35, 1.0, vec3(-1, 1.2, 0)); }
const vec3 PRISM = vec3(.50, -1.62, 1.95);
const vec3 LOOK = vec3(-1.3, -1.0, 6.);
/** The head sits turned and lowered on the neck. */
vec3 toHead(vec3 p) { p.y += .02; p.xz *= rot(.04); p.yz *= rot(.03); p.xy *= rot(-.08); return p; }
float strand(float u) { return abs(fract(u) - .5) * 2.; }
/** Height over the plane in which the circlet lies: above the brow in front, down to the ears behind. */
float tiara(vec3 p) { return dot(p - vec3(0, .56, .80), normalize(vec3(0, 1., -.30))); }
vec2 hair(vec3 p) {
  float away = length(p - vec3(0, .1, -.4)) - 2.1; if (away > .4) return vec2(away, 3.);
  // Under everything a cap, so that no skin shows between the ribbons.
  float up = tiara(p), d = smax(ell(p - vec3(0, .37, -.20), vec3(.835, .965, 1.09)), max(-up, -p.y - .35 + max(p.z + .12, 0.)), .05);
  d = max(d, -up);
  // Mane: three ribbons a side, one large, one half of it, one a quarter, and a lock that got loose.
  vec3 q = vec3(abs(p.x), p.yz); float o = p.x > 0. ? .12 : 0.;
  d = min(d, ribbon(q, vec3(.66, .30, -.10), vec3(1.04, -.55, -.42), vec3(.80 + o, -1.75, -.20), vec3(.45, 0, 1), .30, .15)); d = min(d, ribbon(q, vec3(.72, .22, .10), vec3(.95, -.42, .02), vec3(.74, -1.22 - o, .12), vec3(.2, 0, 1), .15, .10)); d = min(d, ribbon(q, vec3(.45, .4, -.85), vec3(1.05, -.45, -1.05), vec3(1.15 - o, -1.7, -.75), vec3(.8, 0, .8), .30, .15));
  d = min(d, ribbon(p, vec3(-.70, .26, .02), vec3(-1.22, -.50, .10), vec3(-1.08, -1.38, .24), vec3(.6, 0, 1), .060, .055)); return vec2(d, 3.);
}
/** The circlet of the speaker: a band of brass that rises to a point over the brow, with enamel let in and one stone.  */
vec2 circlet(vec3 p) {
  // Over the crown an astronomer's cap: a dome of enamel under brass meridians that meet in a finial.
  vec3 c = p - vec3(0, .37, -.20); float above = tiara(p), dome = ell(c, vec3(.88, 1.02, 1.12)); vec2 cap_ = vec2(max(dome, .02 - above) * .85, 9.);
  if (dome < .5) {
    float a = atan(c.x, c.z + .25), seg = 6. / PI, off = abs(fract(a * seg + .5) - .5) / seg * length(c.xz + vec2(0, .25)), y = c.y; cap_ = nearer(cap_, vec2(max(max(dome - .045, off - .030), .02 - above) * .7, 4.));
    cap_ = nearer(cap_, vec2(max(dome - .040, abs(y - .70 + .10 * c.z) - .022) * .7, 4.)); cap_ = nearer(cap_, vec2(cyl(c - vec3(0, 1.05, -.12), .10, .06) - .01, 4.)); cap_ = nearer(cap_, vec2(ell(c - vec3(0, 1.18, -.12), vec3(.060, .13, .060)), 4.));
  }
  float ax = abs(p.x), up = tiara(p), e = ell(p - vec3(0, .37, -.20), vec3(.93, 1.035, 1.175)), tall = .085 + .20 * max(0., 1. - ax * 3.6) * step(0., p.z);
  if (abs(up) > .7 || e > .6) return nearer(cap_, vec2(max(abs(up) - .5, e - .3) + .1, 4.));
  float low = -up - .10 - .07 * max(0., 1. - ax * 5.), high = up - tall, slab = max(low, high), d = max(abs(e) - .040, slab);
  // Two raised rims with a sunk field between them.
  float rim = max(abs(e) - .068, abs(slab) - .022); vec2 r = vec2(d, 9.); r = nearer(r, vec2(rim, 4.));
  float rib = max(max(abs(e) - .060, slab), abs(fract(ax * 6.5) - .5) / 6.5 - .010); if (ax > .16) r = nearer(r, vec2(rib, 4.));
  vec3 g = p - vec3(0, .665, .955); g.yz *= rot(-.42); float stone = max(abs(g.x) * .80 + abs(g.y) * .55, 0.) - .070; stone = max(stone * .8, abs(g.z) - .075 + .5 * (abs(g.x) + abs(g.y)));
  r = nearer(r, vec2(stone, 10.)); return nearer(cap_, vec2(r.x * .8, r.y));
}
float beard(vec3 p) {
  float away = length(p - vec3(0, -.95, .55)) - 1.25; if (away > .3) return away;
  vec3 q = vec3(abs(p.x), p.yz); float d = 1e9;
  // Along the jaw: three flats that overlap like shingles.
  for (int i = 0; i < 3; i++) { float t = float(i) / 2.; vec3 a = mix(vec3(.66, .12, .06), vec3(.46, -.62, .58), t); d = min(d, ribbon(q, a, a + vec3(.09, -.36, .09), a + vec3(-.14, -.78, .16), vec3(0, .3, 1), .20, .12)); }
  // The beard: one great ribbon, two half as wide, four a quarter, all thrown to one side; two that got loose.
  d = min(d, ribbon(p, vec3(-.04, -.70, .84), vec3(-.02, -1.24, 1.16), vec3(.34, -2.20, .82), vec3(1, 0, 0), .30, .17));
  d = min(d, ribbon(p, vec3(.26, -.72, .76), vec3(.44, -1.22, .98), vec3(.60, -1.88, .74), vec3(1, 0, -.7), .20, .14)); d = min(d, ribbon(p, vec3(-.30, -.72, .74), vec3(-.44, -1.20, .96), vec3(-.10, -1.96, .80), vec3(1, 0, .7), .20, .14));
  for (int i = 0; i < 4; i++) { float k = float(i) - 1.5, s = k / 1.5; d = min(d, ribbon(p, vec3(s * .24, -.76, .90 - .10 * s * s), vec3(s * .40, -1.15, 1.20 - .22 * s * s), vec3(.20 + s * .36, -1.72 + .16 * sin(k * 4.), 1.04 - .12 * s * s), vec3(1, 0, -.6 * s), .10, .085)); }
  d = min(d, ribbon(p, vec3(-.40, -.80, .72), vec3(-.70, -1.25, .86), vec3(-.50, -1.70, .98), vec3(1, 0, .6), .045, .04)); d = min(d, ribbon(p, vec3(.30, -.9, .80), vec3(.74, -1.40, .92), vec3(.86, -1.86, .98), vec3(1, 0, -.6), .045, .04));
  // Moustache: rooted under the nose, grown into the beard.
  d = min(d, ribbon(q, vec3(.0, -.50, .98), vec3(.22, -.55, 1.09), vec3(.50, -1.20, .86), vec3(.6, .8, 0), .145, .10)); d = min(d, ribbon(q, vec3(.12, -.48, .95), vec3(.40, -.52, .94), vec3(.66, -1.02, .64), vec3(.5, .8, 0), .085, .07));
  return min(d, ribbon(p, vec3(0, -.735, .90), vec3(0, -.90, 1.04), vec3(.06, -1.22, 1.12), vec3(1, 0, 0), .10, .07));
}
float brows(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); if (length(q - vec3(.35, .22, .8)) > .7) return length(q - vec3(.35, .22, .8)) - .45;
  float d = blade(q, vec3(.08, .125, .915), vec3(.30, .245, .945), vec3(.54, .215, .74), vec3(.3, 1, 0), .056, 1.4, 3., .20);
  return min(d, blade(q, vec3(.30, .205, .90), vec3(.46, .285, .86), vec3(.63, .27, .64), vec3(.3, 1, 0), .042, 1.4, 3., .20));
}
vec3 toProp(vec3 p) { vec3 q = p - PRISM; q.xy *= rot(.05); q.yz *= rot(.12); return q; }
/** Calipers: two straight legs from one hinge, a graduated arc between them, and the prism held by its two points. */
vec2 prop(vec3 p) {
  vec3 q = toProp(p), a = vec3(abs(q.x), q.yz); if (length(q - vec3(0, .4, 0)) > 1.7) return vec2(length(q - vec3(0, .4, 0)) - 1.3, 4.);
  vec2 r = vec2(gem(q, vec3(0), vec3(1, .001, 0), .47, .47, .185, .35), 7.);
  float legs = slab(a, vec3(.035, 1.16, 0), vec3(.60, .06, 0), vec3(0, 0, 1), vec2(.060, .040), vec2(.034, .028), .015); legs = min(legs, slab(a, vec3(.615, .10, 0), vec3(.44, -.01, 0), vec3(0, 0, 1), vec2(.036, .030), vec2(.006, .006), .01)); r = nearer(r, vec2(legs, 4.));
  float groove = slab(a, vec3(.10, 1.04, .04), vec3(.50, .26, .032), vec3(0, 0, 1), vec2(.018, .012), vec2(.012, .012), .003); r.x = max(r.x, -groove);
  vec3 h = q - vec3(0, 1.16, 0); float R = length(h.xy), t = atan(h.x, -h.y), wide = abs(t) - .60; float arc = max(max(abs(R - .70) - .050, abs(h.z + .030) - .012), wide); float tick = max(max(abs(R - .70) - .075, abs(h.z + .025) - .020), max(abs(fract(t * 14.) - .5) / 14. * .70 - .006, wide)); r = nearer(r, vec2(min(arc, tick), 4.));
  r = nearer(r, vec2(cyl((q - vec3(0, 1.16, 0)).xzy, .105, .070) - .008, 4.)); return nearer(r, vec2(cyl((q - vec3(0, 1.16, 0)).xzy, .050, .092), 10.));
}
/** The hand that holds the pivot of the calipers from behind, two fingers raised. */
const vec3 PALM = vec3(.58, .65, .02);
const vec3 REACH = vec3(-.52, .80, .28);
vec2 hand(vec3 p) {
  vec3 q = p - PRISM; if (length(q - PALM) > 1.6) return vec2(length(q - PALM) - 1.3, 6.);
  // A surveyor's glove. Thumb and forefinger close on the hinge; the others fold away behind, each further than the last.
  vec3 F = normalize(REACH), N = normalize(vec3(-.80, -.42, .35)); N = normalize(N - F * dot(F, N)); vec3 X = cross(F, N), l = vec3(dot(q - PALM, X), dot(q - PALM, F), dot(q - PALM, N)) / 1.12, a, f = vec3(1e9, 0., 1e9); vec2 r;
  a = digit(l, vec3(.165, .22, .0), vec3(.05, 1, .10), vec3(0, 0, 1), vec3(.16, .72, .50), vec3(.32, .23, .17), .078, .62); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  a = digit(l, vec3(.050, .25, -.02), vec3(.0, 1, .0), vec3(0, 0, 1), vec3(.34, .90, .60), vec3(.35, .25, .18), .080, .62); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  a = digit(l, vec3(-.065, .235, -.02), vec3(-.04, 1, .0), vec3(0, 0, 1), vec3(.05, .62, .55), vec3(.33, .24, .17), .075, .62); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  a = digit(l, vec3(-.170, .19, -.02), vec3(-.16, 1, -.08), vec3(0, 0, 1), vec3(-.12, .42, .45), vec3(.27, .19, .15), .064, .62); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  a = digit(l, vec3(.17, -.08, .08), vec3(.42, .80, .72), vec3(-.4, .5, .6), vec3(.0, .22, .30), vec3(.27, .24, .18), .092, .64); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  float palm = slab(l, vec3(0, -.26, 0), vec3(0, .26, 0), vec3(0, 0, -1), vec2(.165, .100), vec2(.225, .085), .06); r = vec2(smin(palm, f.x, .03), 6.);
  // Brass over the knuckles, an enamel plate on the back of the hand, a stitched cuff.
  r = nearer(r, vec2(max(f.z - .002, -l.z - .10 + .0), 4.)); r = nearer(r, vec2(slab(l, vec3(0, -.16, -.075), vec3(0, .17, -.070), vec3(0, 0, -1), vec2(.120, .045), vec2(.170, .040), .03), 9.)); r.x *= 1.12; return r;
}
vec2 robe(vec3 p) {
  float ax = abs(p.x);
  // Trunk.
  float d = ell(p - vec3(0, -3.0, -.25), vec3(1.30, 1.55, .80));
  d = smin(d, ell(p - vec3(0, -2.05, -.35), vec3(1.55, .52, .62)), .3);
  vec2 r = vec2(d, 5.);
  // Mantle: falls from the shoulders in deep folds.
  float a = atan(p.x, p.z + .3), w0 = a * 6.5 + 1.1 * sin(p.y * 1.1 + a) + .5 * p.y, fold = .24 * (pow(abs(sin(w0)), .75) - .55);
  vec3 q = p - vec3(0, -3.3, -.45); float m = ell(q, vec3(2.05, 2.15, 1.20)) + fold * smoothstep(-1.62, -2.5, p.y);
  float hole = cut(vec3(ax, p.yz), vec3(.42, -2.2, .55), vec3(-1., -.16, .42));
  m = smax(m, hole, .05); m = smax(m, p.y + 1.62 + .20 * ax, .08); r = nearer(r, vec2(m * .62, 5.));
  float hem = max(abs(m) - .035, abs(hole + .02) - .055); r = nearer(r, vec2(hem * .5, 4.));
  // Breast plate in facets under it, with a round stone.
  vec3 b = vec3(ax, p.yz) - vec3(0, -2.75, .50); float plate = smax(smax(cut(b, vec3(0, .1, .16), vec3(.42, .20, 1)), cut(b, vec3(0, -.4, .14), vec3(.38, -.35, 1)), .02), max(ax - .70, abs(b.y) - .95), .03);
  plate = max(plate, -b.z - .4); r = nearer(r, vec2(plate, 9.));
  vec3 g = p - vec3(0, -2.42, .66); g.yz *= rot(-.16);
  r = nearer(r, vec2(torus(g.xzy, .215, .042), 4.)); r = nearer(r, vec2(ell(g, vec3(.185, .185, .09)), 10.));
  for (int i = 0; i < 3; i++) { vec3 k = p - vec3(0, -2.42, .60); float R = .36 + .13 * float(i); float t = max(band((k).xzy, R, vec2(.012, .10), .004), -.02 + k.y * .0); t = max(t, plate - .018); r = nearer(r, vec2(t, 4.)); }
  return r;
}
vec2 collar(vec3 p) {
  // Tall plates round the neck, open in front: straight tops, every second one a step lower, the far side higher.
  float a = atan(p.x, p.z + .25), R = .72 + .20 * (p.y + 1.9) + .10 * sin(a) * step(0., a), s = length(vec2(p.x, p.z + .28)) - R, base = floor(a * 1.60 + .5), side = a * 1.60 > base ? 1. : -1.; vec2 r = vec2(1e9, 9.);
  for (int i = 0; i < 2; i++) {
    float n = base + side * float(i); if (n * n < 1. || n * n > 25.) continue;
    float high = -1.06 - .26 * cos(n / 1.60) + .16 * sin(n / 1.60) - .10 * mod(abs(n), 2.), across = abs(a - n / 1.60) * R - .5 / 1.60 * R + .014, edge = max(max(across, p.y - high), -2.05 - p.y);
    r = nearer(r, vec2(max(abs(s) - .035, edge) * .8, 9.)); r = nearer(r, vec2(max(abs(s) - .058, max(edge, -edge - .055)) * .8, 4.));
  }
  return r;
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
  vec3 w = PRISM + PALM - normalize(REACH) * .30, e = vec3(2.30, -3.75, .95), s = vec3(1.72, -2.35, -.15), dir = normalize(e - w); float t = dot(p - w, dir); vec3 o = p - w - dir * t; float g = atan(o.z, o.x);
  // Cloth in few hard folds that wind round the arm; a bracer of enamel between two brass rings.
  float d = cone(p, w, e, .17, .52); d = min(d, cone(p, e, s, .52, .54)); d -= .075 * abs(fract(t * 1.15 + g * .22) - .5) * smoothstep(.55, 1., t); vec2 r = vec2(d * .8, 5.);
  float br = max(slab(p, w + dir * .04, w + dir * .74, vec3(-.3, .2, 1), vec2(.175, .16), vec2(.27, .25), .09), -1.); r = nearer(r, vec2(br, 9.));
  for (int i = 0; i < 2; i++) { float k = .03 + .70 * float(i), z = .185 + .100 * float(i); r = nearer(r, vec2(slab(p, w + dir * k, w + dir * (k + .085), vec3(-.3, .2, 1), vec2(z + .022, z), vec2(z + .022, z), .09), 4.)); } return r;
}
#define CASTS casts
vec2 map(vec3 p) {
  vec3 h = toHead(p); vec2 r = vec2(1e9, 0.); float far = length(h - vec3(0, -.2, -.1));
  if (far < 2.3) { r = face(h, who()); r = nearer(r, hair(h)); r = nearer(r, circlet(h)); r = nearer(r, vec2(beard(h), 3.)); r = nearer(r, vec2(brows(h), 3.)); } else r = vec2(far - 2.0, 3.);
  r = nearer(r, vec2(throat(p), 1.)); r = nearer(r, robe(p)); r = nearer(r, collar(p)); r = nearer(r, halo(p)); r = nearer(r, prop(p)); r = nearer(r, hand(p));
  return nearer(r, sleeve(p));
}
/** The prism is a lamp: what holds it does not shade it. */
float casts(vec3 p) { vec3 h = toHead(p); float far = length(h - vec3(0, -.2, -.1)), d = far < 2.3 ? min(min(face(h, who()).x, hair(h).x), min(circlet(h).x, beard(h))) : far - 2.0; return min(d, min(robe(p).x, collar(p).x)); }
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) {
  int k = int(m + .5); vec3 h = toHead(p); float w = fbm(p * 4.), s = fbm(p * 14.);
  // The harmonics of the prism: rings of gold where a drawdown would have equal steps, s = W(r2) with u = .16 r2, on whatever faces it.
  vec3 to = PRISM + vec3(0, .2, .2) - p; float r2 = dot(to, to), u = .16 * r2, W1 = -.5772 - log(u) + u - u * u * .25 + u * u * u / 18., ring = smoothstep(.10, .06, abs(fract(W1 * 3.4) - .5)) * step(.10, dot(n, normalize(to))) * smoothstep(4.6, 2.0, r2);
  if (k == 1) { c = vec3(.60, .42, .32) * (.94 + .12 * w); c *= 1. - .36 * hollow(h); c = mix(c, vec3(.16, .10, .08), mouthline(h)); glow = vec3(.34, .20, .05) * ring; gloss = .35; }
  else if (k == 2) { float q; c = ball(h, toHead(LOOK), vec3(.20, .62, .72), q); glow = vec3(1., .95, .85) * spark(h, toHead(LOOK)); gloss = .2; }
  else if (k == 3) { c = mix(vec3(.60, .64, .67), vec3(.76, .77, .75), step(.5, w)); glow = vec3(.36, .22, .05) * ring; gloss = .25; }
  else if (k == 4) { c = mix(vec3(.72, .47, .17), vec3(.88, .64, .27), w); c = mix(c, vec3(.16, .34, .31), smoothstep(.52, .68, fbm(p * 5. + 3.)) * .75); gloss = .8; metal = 1.; }
  else if (k == 5) {
    c = mix(vec3(.011, .056, .105), vec3(.016, .082, .145), w); gloss = .12;
    // Gold thread beside the hem: two lines, and between them the falling limb of a drawdown curve, over and over.
    float u = -cut(vec3(abs(p.x), p.yz), vec3(.42, -2.2, .55), vec3(-1., -.16, .42)), v = fract(p.y * 1.9), arc = .115 + .20 * (1. - exp(-3.2 * v));
    if (p.z > -.3 && u > .05 && u < .5) { float t = min(min(abs(u - .10), abs(u - .36)), max(abs(u - arc) * .8, 0.)); c = mix(c, vec3(.62, .42, .15), smoothstep(.014, .006, t)); }
  }
  else if (k == 6) { c = vec3(.10, .075, .065) * (.8 + .5 * s); gloss = .4; }
  else if (k == 7) { c = vec3(.05, .16, .18); vec3 m = n; m.xy *= rot(.05); m.yz *= rot(.12); float f = m.y * .8 + m.z * .35 - m.x * .35; gloss = .5; glow = f > .66 ? vec3(.92, 1.05, 1.0) : f > .25 ? vec3(.35, .95, 1.0) : f > -.15 ? vec3(.06, .42, .50) : f > -.55 ? vec3(1.15, .66, .14) : vec3(.02, .16, .22); }
  else if (k == 8) { c = vec3(.50, .26, .22); gloss = .5; }
  else if (k == 9) { c = mix(vec3(.018, .100, .180), vec3(.026, .150, .250), w); c = mix(c, vec3(.30, .24, .15), smoothstep(.70, .74, s) * .35); gloss = .65; metal = 0.; }
  else { c = vec3(.3, .9, .9); glow = vec3(.12, .72, .95) * (.5 + .5 * n.y); gloss = 1.; }
}
