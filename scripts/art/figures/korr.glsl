// Korr, foreman of the numericals. A broad man in gun metal, lit from below by the slag in his own gauntlet.
// 1 skin 2 eye 3 beard 4 bare steel 5 cloth 6 rubber 7 slag 8 lips 9 painted plate 10 lamp glass 11 brass
Face who() { return Face(1.13, 1.25, 1.05, 1.25, .10, 1.5, vec3(1, 1.3, 0), vec3(0)); }
const vec3 LOOK = vec3(3.3, -2.0, 8.);
const vec3 FIST = vec3(-.52, -1.60, 2.10);
vec3 toHead(vec3 p) { p -= vec3(.04, -.16, .20); p.xz *= rot(-.17); p.yz *= rot(-.08); p.xy *= rot(.10); return p; }
vec3 toBody(vec3 p) { p.y -= .50; p.xz *= rot(-.20); p.xy *= rot(-.07); return p; }
float beard(vec3 p) {
  float away = length(p - vec3(0, -.8, .45)) - 1.05; if (away > .3) return away;
  vec3 q = vec3(abs(p.x), p.yz); float d = 1e9;
  for (int i = 0; i < 5; i++) { float t = float(i) / 4.; vec3 a = mix(vec3(.72, -.02, .06), vec3(.40, -.80, .62), t); d = smin(d, blade(q, a, a + vec3(.07, -.22, .06), a + vec3(-.10, -.42 - .10 * t, .10), vec3(0, .3, 1), .18, 1.8, 4., .16), .02); }
  for (int i = 0; i < 7; i++) {
    float k = float(i) - 3., s = k / 3., odd = i % 2 == 0 ? 1. : -1.; vec3 a = vec3(s * .40, -.70 + .06 * s * s, .86 - .22 * s * s);
    d = smin(d, blade(p, a, vec3(s * .50, -1.06, 1.08 - .20 * s * s), vec3(s * .40 + .03 * odd, -1.40 - .10 * (1. - s * s) + .05 * odd, .92 - .12 * abs(s)), vec3(1, 0, -.6 * s), .16, 1.4, 3., .17), .015);
  }
  d = min(d, blade(q, vec3(.0, -.52, .99), vec3(.20, -.58, 1.08), vec3(.50, -1.10, .84), vec3(.5, .8, 0), .155, 1.7, 4., .17));
  return min(d, blade(q, vec3(.14, -.47, .95), vec3(.36, -.48, .94), vec3(.56, -.86, .68), vec3(.5, .8, 0), .085, 1.4, 3., .16));
}
float brows(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); if (length(q - vec3(.35, .22, .8)) > .7) return length(q - vec3(.35, .22, .8)) - .45;
  return blade(q, vec3(.07, .115, .93), vec3(.32, .225, .965), vec3(.62, .245, .80), vec3(.2, 1, 0), .066, 1.3, 3., .2);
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
  vec3 k = p - vec3(0, .335, .93); k.yz *= rot(-.46); vec3 ak = vec3(abs(k.x), k.yz); float peak = max(max(cham(k, vec3(.70, .050, .27), .035), cut(ak, vec3(.34, 0, .24), vec3(.55, 0, .8))), -k.y - .05); peak = max(peak, .010 - abs(ak.x - .30)); vec3 ch = k - vec3(-.42, 0, .20); ch.xz *= rot(.6); peak = max(peak, -cham(ch, vec3(.05, .2, .06), .01)); r = nearer(r, vec2(peak, 9.)); r = nearer(r, vec2(max(max(cham(k - vec3(0, .02, .01), vec3(.72, .055, .28), .035), cut(ak, vec3(.36, 0, .25), vec3(.55, 0, .8))), -cut(ak, vec3(.32, 0, .20), vec3(.55, 0, .8))), 4.));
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
  // It stands before the far eye, square to where that eye looks, and hangs on a bent arm from the brow band.
  vec3 q = p - vec3(-.345, .0, 1.00); q.xz *= rot(.22); q.xy *= rot(.10); if (length(q) > 1.6) return vec2(length(q) - 1.2, 4.);
  float o = cham(q, vec3(.225, .190, .060), .07), i = cham(q, vec3(.165, .130, .2), .05); vec2 r = vec2(max(o, -i), 4.);
  r = nearer(r, vec2(cham(q + vec3(0, 0, .02), vec3(.17, .135, .010), .05), 10.));
  vec2 g = abs(fract(q.xy / vec2(.11, .0867) + .5) - .5) * vec2(.11, .0867); r = nearer(r, vec2(max(min(g.x, g.y) - .008, cham(q, vec3(.17, .135, .026), .05)), 4.));
  r = nearer(r, vec2(bar(p, vec3(-.50, .14, .98), vec3(-.70, .42, .62), vec3(0, 1, .4), vec2(.030, .045), .015), 11.)); return nearer(r, vec2(bar(p, vec3(-.70, .42, .64), vec3(-.88, .44, .20), vec3(0, 1, 0), vec2(.035, .055), .02), 4.));
}
vec2 fist(vec3 p) {
  vec3 l = p - FIST; float away = length(l - vec3(0, 0, -.5)) - 1.9; if (away > .4) return vec2(away, 9.);
  // Turned by a third, so that the backs of the fingers, the knuckles and the thumb are all seen.
  l.xz *= rot(-1.02); l.yz *= rot(.26); l.xy *= rot(.16); l /= 1.36; vec2 r = vec2(1e9, 0.); float hot = cham(l - vec3(-.02, -.05, .13), vec3(.36, .25, .33), .12);
  for (int i = 0; i < 4; i++) {
    // Four fingers of different strength; each joint has its own angle.
    float k = float(i), x = -.345 + .225 * k - .008 * k * k, big = i == 0 ? 1.0 : i == 1 ? 1.06 : i == 2 ? .98 : .82, drop = .035 * sq(k - 1.2); vec3 K = vec3(x, .285 - drop, .235), A = vec3(x * 1.03, .02 - drop, .545 * big + .02), B = vec3(x * 1.02, -.30 - .02 * k, .43 * big), C = vec3(x, -.33, .10); float w = .089 * big;
    r = nearer(r, vec2(slab(l, K + vec3(0, -.02, -.02), A + vec3(0, .03, -.02), vec3(0, 1, .9), vec2(w, .10 * big), vec2(w * .93, .085 * big), .045), 9.));
    r = nearer(r, vec2(slab(l, A + vec3(0, .035, -.03), B + vec3(0, .03, .0), vec3(0, .1, 1), vec2(w * .95, .085 * big), vec2(w * .86, .075 * big), .035), 4.)); r = nearer(r, vec2(slab(l, B, C, vec3(0, -1, .3), vec2(w * .84, .075), vec2(w * .78, .07), .03), 9.));
    // Knuckle: a wedge that rides over the joint. Second joint: a clasp.
    vec3 u = l - K - vec3(0, .035, .015); u.yz *= rot(.62); r = nearer(r, vec2(max(cham(u, vec3(w * 1.08, .085, .135), .05), cut(u, vec3(0, .06, .10), vec3(0, .7, 1))), 4.)); r = nearer(r, vec2(slab(l, A + vec3(0, .055, -.005), A + vec3(0, -.065, .0), vec3(0, .1, 1), vec2(w * 1.04, .098 * big), vec2(w * 1.02, .090 * big), .04), 9.));
  }
  // Thumb: two plates and a nail plate, bent across the first two fingers.
  r = nearer(r, vec2(slab(l, vec3(.50, .02, -.08), vec3(.55, -.24, .30), vec3(1, .2, .2), vec2(.13, .115), vec2(.115, .10), .05), 9.)); r = nearer(r, vec2(slab(l, vec3(.54, -.22, .28), vec3(.28, -.36, .60), vec3(.5, -.1, 1), vec2(.115, .095), vec2(.10, .08), .045), 4.)); r = nearer(r, vec2(slab(l, vec3(.32, -.345, .575), vec3(.03, -.38, .63), vec3(.1, -.1, 1), vec2(.095, .08), vec2(.075, .055), .04), 9.));
  // Back of the hand: one shield, split once lengthwise and once across, as a mesh is refined; its last quarter is split again.
  vec3 b = l - vec3(.0, .275, -.12); b.yz *= rot(-.20); float plate = max(cham(b, vec3(.44, .085, .31), .09), cut(b, vec3(0, .085, .1), vec3(0, 1, .35))); vec2 c = b.xz; float seam = min(abs(c.x - .02), abs(c.y + .03)); if (c.x > .02 && c.y > -.03) seam = min(seam, min(abs(c.x - .22), abs(c.y - .12))); plate = max(plate, .012 - seam); r = nearer(r, vec2(plate, 9.));
  // Cuff: two heavy rings of eight sides, and the furnace between them.
  vec3 w = (l - vec3(0, .0, -.52)).xzy; float a = atan(w.x, w.z), n = floor(a / (PI / 4.) + .5) * PI / 4.; vec3 v = w; v.xz *= rot(-n); float oct = v.z;
  r = nearer(r, vec2(max(abs(oct - .40) - .07, abs(w.y) - .10), 4.)); r = nearer(r, vec2(max(abs(oct - .47) - .09, abs(w.y + .42) - .17), 9.)); r = nearer(r, vec2(max(oct - .575, abs(w.y + .42) - .045), 4.)); r = nearer(r, vec2(cham(v - vec3(0, -.18, .41), vec3(.055, .14, .05), .02), 4.));
  hot = min(hot, max(oct - .36, abs(w.y + .2) - .4)); r = nearer(r, vec2(hot, 7.)); r.x *= 1.36 * .85; return r;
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
  // The near one: lames over a dome, large above, small below, each tucked under the one before; a strap holds them.
  vec3 q = p - vec3(1.70, -2.20, .10); q.xy *= rot(-.10); q.xz *= rot(.18); float away = length(q) - 2.3;
  if (away < .4) {
    vec3 R = vec3(1.36, 1.24, 1.28), l; r = vec2(ell(q - vec3(-.1, .05, -.1), R * .68), 6.);
    // Four slabs of armour, each under the one above, as roof plates lie; every one has a bright ground border.
    // They look forward and out, towards us; each is folded twice, so that it has a front and two cheeks.
    vec3 O = normalize(vec3(.42, 0, .91)), T = vec3(O.z, 0, -O.x), v = vec3(dot(q, T), q.y, dot(q, O));
    for (int i = 0; i < 5; i++) { float k = float(i), g = -.05 + .36 * k; vec3 u = vec3(v.x - .10, cos(g) * v.y + sin(g) * v.z - 1.24 + .035 * k, -sin(g) * v.y + cos(g) * v.z); u.y += .42 * max(abs(u.x) - .50, 0.); float s = max(cham(u, vec3(1.10 - .05 * k, .070, .33), .06), cut(vec3(abs(u.x), 0, u.z), vec3(.90 - .05 * k, 0, .33), vec3(1, 0, .8))); r = nearer(r, vec2(s * .8, 9.)); r = nearer(r, vec2(max(s - .016, .24 - u.z) * .8, 4.)); if (i < 4) { vec3 b = vec3(abs(u.x) - .40, u.y - .075, u.z + .02); r = nearer(r, vec2(sphere(b, .045), 11.)); } }
    // A guard for the neck stands on the first.
    { vec3 u = v - vec3(.0, 1.42, -.22); u.z += .30 * u.y; u.z += .35 * max(abs(u.x) - .45, 0.); r = nearer(r, vec2(cham(u, vec3(.95, .26, .060), .10) * .8, 9.)); r = nearer(r, vec2(cham(u - vec3(0, .25, 0), vec3(.98, .045, .085), .05) * .8, 4.)); }
    // The upper arm under it, in quilted leather with one steel cuff.
    vec3 A = vec3(1.62, -2.35, .10), B = vec3(2.05, -4.6, .35); float t = clamp(dot(p - A, B - A) / dot(B - A, B - A), 0., 1.); r = nearer(r, vec2(cone(p, A, B, .74, .60) + .030 * smoothstep(.10, .0, abs(fract(t * 7.) - .5)), 6.)); r = nearer(r, vec2(slab(p, mix(A, B, .62), mix(A, B, .80), vec3(-.4, 0, 1), vec2(.72, .70), vec2(.68, .66), .25), 4.));
  } else r = vec2(away, 9.);
  // Stacks behind the shoulder, one taller, cut aslant.
  for (int i = 0; i < 2; i++) { vec3 s = p - vec3(1.12 + .50 * float(i), -.55 - .34 * float(i), -1.05); s.xy *= rot(-.10); float t = max(max(cyl(s, .20, 1.1), s.y - .62 + .5 * s.x), -cyl(s - vec3(0, .5, 0), .145, .9)); r = nearer(r, vec2(t, 4.)); r = nearer(r, vec2(band(s - vec3(0, .30, 0), .21, vec2(.045, .06), .01), 9.)); r = nearer(r, vec2(cyl(s - vec3(0, .38, 0), .15, .02), 7.)); }
  // The far one is only the harness of the gauntlet.
  vec3 f = p - vec3(-1.62, -2.0, -.05); r = nearer(r, vec2(max(sphere(f, .72), cut(f, vec3(-.3, .2, .4), vec3(-.6, .5, .6))), 9.)); return r;
}
vec2 arm(vec3 p) {
  vec2 r = vec2(cone(p, vec3(-1.9, -1.7, .0), vec3(-2.3, -2.7, .7), .46, .50), 6.); r = nearer(r, vec2(cone(p, vec3(-2.3, -2.7, .7), FIST + vec3(-.45, -.15, -1.0), .50, .55), 6.));
  // Forearm: three shells of plate, each pushed into the next.
  vec3 E = vec3(-2.3, -2.75, .7), W = FIST + vec3(-.45, -.15, -1.0); for (int i = 0; i < 3; i++) { float k = float(i); vec3 a = mix(E, W, .02 + .32 * k), b = mix(E, W, .36 + .32 * k); r = nearer(r, vec2(slab(p, a, b, vec3(-.3, 1, .4), vec2(.50 + .03 * k), vec2(.60 + .03 * k), .20), 9.)); r = nearer(r, vec2(slab(p, mix(a, b, .84), b, vec3(-.3, 1, .4), vec2(.62 + .03 * k), vec2(.63 + .03 * k), .20), 4.)); }
  vec2 h = rod(p, vec3(-1.05, -.95, -.7), vec3(-2.55, -.35, .1), vec3(-1.95, -1.95, 1.2)); return nearer(r, vec2(h.x - .11 - .022 * sin(h.y * 110.), 6.));
}
vec2 map(vec3 p) {
  vec3 h = toHead(p), b = toBody(p); vec2 r; float far = length(h - vec3(0, 0, 0));
  if (far < 2.2) { r = face(h, who()); r.x = smin(r.x, ell(vec3(abs(h.x), h.yz) - vec3(.40, .27, .62), vec3(.24, .17, .22)), .08); r = nearer(r, vec2(beard(h), 3.)); r = nearer(r, vec2(brows(h), 3.)); r = nearer(r, helmet(h)); r = nearer(r, monocle(h)); } else r = vec2(far - 1.9, 9.);
  r = nearer(r, vec2(throat(p), 1.)); r = nearer(r, trunk(b)); r = nearer(r, pauldron(b)); r = nearer(r, arm(p)); return nearer(r, fist(p));
}
#define CASTS casts
/** The slag shines out between the fingers: the gauntlet does not shade its own light. */
float casts(vec3 p) { vec3 h = toHead(p), b = toBody(p); return min(min(min(face(h, who()).x, beard(h)), min(helmet(h).x, monocle(h).x)), min(trunk(b).x, pauldron(b).x)); }
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) {
  int k = int(m + .5); vec3 h = toHead(p); float w = fbm(p * 3.), s = fbm(p * 13.);
  if (k == 1) { c = vec3(.48, .285, .19) * (.94 + .12 * w); c *= 1. - .40 * hollow(h) * vec3(.85, 1., 1.); c = mix(c, vec3(.075, .055, .048), step(.52, fbm(h * 6. + 2.)) * step(h.y, -.30 + .5 * (abs(h.x) - .4)) * .8);
    float scar = abs(h.x - .47 - .16 * (h.y + .1)) + max(abs(h.y + .10) - .34, 0.) * 2.; c = mix(c, vec3(.60, .38, .31), step(scar, .0095) * step(0., h.x) * step(.25, noise(h * 14.))); c = mix(c, vec3(.05, .03, .025), mouthline(h)); gloss = .4; }
  else if (k == 2) { float q; c = ball(h, toHead(LOOK), vec3(.62, .30, .06), q); glow = vec3(1., .85, .6) * spark(h, toHead(LOOK)); gloss = .2; }
  else if (k == 3) { c = mix(vec3(.034, .024, .022), vec3(.10, .080, .072), smoothstep(.45, .65, w)); gloss = .35; }
  else if (k == 4) { c = mix(vec3(.085, .09, .105), vec3(.17, .165, .165), w); c = mix(c, vec3(.26, .10, .04), smoothstep(.56, .70, s) * .6); gloss = .7; metal = 1.; }
  else if (k == 6) { c = vec3(.030, .029, .032); gloss = p.x > 1.1 ? .06 : .4; }
  else if (k == 7) { float q = fbm(p * 5. + 4.); c = vec3(.6, .2, .05); glow = q > .60 ? vec3(2.2, 1.15, .28) : q > .46 ? vec3(1.5, .42, .05) : vec3(.75, .10, .01); }
  else if (k == 8) { c = vec3(.36, .17, .13); gloss = .4; }
  else if (k == 9) { c = mix(vec3(.030, .036, .047), vec3(.050, .055, .068), w); c = mix(c, vec3(.16, .06, .03), smoothstep(.55, .75, fbm(p * vec3(6., 1.6, 6.) + 9.)) * .5); gloss = .55; metal = 1.;
    // The shoulder bears the stripes of the rig, half rubbed off.
    if (p.x > .8) {
      gloss = .16; float along = p.x * .9 - p.y * .55, across = p.y + .30 * p.x;
      float stripe = step(.5, fract(along * 2.6)) * step(abs(across + 1.02), .20) * smoothstep(.40, .50, fbm(p * 7. + 2.)); c = mix(c, vec3(.50, .19, .035), stripe * .85);
    }
  }
  else if (k == 10) { c = vec3(.4, .16, .04); glow = vec3(1.25, .42, .06) * (.55 + .9 * smoothstep(.2, -.2, h.y)); gloss = 1.; }
  else { c = mix(vec3(.52, .28, .09), vec3(.70, .42, .14), w); gloss = .75; metal = 1.; }
}
