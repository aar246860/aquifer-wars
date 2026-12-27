// The Grey Mist, voice of the stochastics. Somebody under a hood of slate, the mouth bound, who offers one crystal of an uncertain field. Its light is the only light.
// 1 skin 2 eye 4 dark silver 5 cloak 6 wrap 7 lit crystal 8 lips 9 slate 10 dark crystal 11 nail
Face who() { return Face(.90, 1.15, 1.25, 1.2, .02, 1.9, vec3(-1, 1.6, 0), vec3(0, 0, .070)); }
const vec3 LOOK = vec3(2.6, -1.0, 9.);
const vec3 PALM = vec3(-.62, -1.86, 1.95);
const vec3 BROOCH = vec3(.62, -1.72, .98);
vec3 toHead(vec3 p) { p -= vec3(-.10, -.12, .35); p.xz *= rot(-.10); p.yz *= rot(-.06); p.xy *= rot(.15); return p; }
float crystal(vec3 p, vec3 a, vec3 d, float l, float r, float turn) {
  d = normalize(d); vec3 x = normalize(cross(d, vec3(.31, .1, .95))), z = cross(x, d), o = p - a; float away = length(o - d * l * .5) - l * .5 - r; if (away > .5) return away;
  vec3 q = vec3(dot(o, x), dot(o, d), dot(o, z)); q.xz *= rot(turn); vec2 b = abs(q.xz); float hex = max(b.x * .866 + b.y * .5, b.y) - r; return max(max(hex, (q.y - l) * .5 + hex * .87 + r * .87), -q.y - .1) * .95;
}
/** Saw tooth with a long slope and a short one, as cloth falls: 0 to 1. */
float saw(float u) { u = fract(u); return u < .72 ? u / .72 : (1. - u) / .28; }
/** Cloth bound over nose and mouth: a wedge of few planes, pulled tight from the ears. */
vec2 mask(vec3 h) {
  vec3 p = vec3(abs(h.x), h.yz); if (length(h - vec3(0, -.2, .2)) > 1.9) return vec2(length(h - vec3(0, -.2, .2)) - 1.6, 6.);
  float d = max(cut(p, vec3(0, -.36, 1.200), vec3(.60, .40, 1)), cut(p, vec3(0, -.36, 1.200), vec3(.56, -.24, 1)));
  d = max(d, cut(p, vec3(.52, -.4, .74), vec3(1, .02, .46))); d = max(d, cut(p, vec3(.42, -.90, .70), vec3(.62, -.50, .62))); d = max(d, -1.32 - p.y); d = max(d, -p.z);
  // Three pulls from the ear, no two alike.
  float a = atan(p.y + .22, .95 - p.x); d -= .030 * saw(a * 1.45 + .20 * sin(a * 3.) + .1) * smoothstep(.0, -.25, h.x);
  float edge = p.y + .275 + .06 * p.x; vec2 r = vec2(max(d, edge), 6.);
  // The border is folded over once.
  r = nearer(r, vec2(max(d - .032, abs(edge + .055) - .050), 6.));
  // And over the forehead, down to a point between the brows.
  float cap_ = max(ell(p - vec3(0, .33, -.14), vec3(.80, .92, 1.02)), cut(p, vec3(0, .55, .87), vec3(.40, .10, 1))), low = .215 + .16 * p.x - .12 * max(0., .16 - p.x) - p.y;
  cap_ = max(cap_ - .020 * saw(atan(p.y - .2, p.x + .3) * 1.7), cut(p, vec3(.55, .4, .6), vec3(1, .1, .5))); return nearer(r, vec2(max(cap_, low), 6.));
}
vec2 hood(vec3 p) {
  float away = length(p - vec3(0, -.1, -.1)) - 2.4; if (away > .4) return vec2(away, 5.);
  // Heavy cloth over the head: the peak has sunk forward and to one side, the borders sag, one of them is torn.
  vec3 q = p; q.x += .20 * smoothstep(.2, 1.5, p.y); q.y += .10 * sq(q.x + .1) * step(0., q.x); vec3 a = vec3(abs(q.x), q.yz); float k = .26, side = sign(q.x);
  float o = smax(cut(a, vec3(0, 1.30, .9), vec3(.72, 1, -.20)), cut(a, vec3(1.00, .25, 0), vec3(1, .26, -.05)), k); o = smax(o, cut(a, vec3(1.08, -.5, 0), vec3(1, -.20, .02)), k);
  o = smax(o, cut(a, vec3(0, 1.18, -.55), vec3(.30, .9, -1)), k); o = smax(o, cut(a, vec3(0, .1, -1.52), vec3(.45, .05, -1)), k); o = smax(o, cut(a, vec3(.78, .1, -1.05), vec3(1, .1, -.9)), k);
  // Few deep folds, no two alike: they start at the border and die out on the crown.
  float w = atan(q.y - 1.5, 1.3 - q.z + .3 * a.x), f = sin(w * 5.2 + side * 1.1 + .8 * sin(w * 2.3)); o -= .085 * (pow(abs(f), .7) * sign(f)) * smoothstep(1.2, .2, q.y) + .02 * sin(w * 13. + side);
  float sag = .075 * sin(q.y * 3.1 + side * 1.3) + .035 * sin(q.y * 7.3 + side * 2.), torn = side > 0. ? .34 * max(0., 1. - abs(q.y + .30) * 3.4) + .16 * max(0., 1. - abs(q.y - .16) * 6.) : 0.;
  float i = o + .085, rim = q.z - min(1.10 + .34 * q.y, 1.02 + .95 * (q.y + .05)) + sag + torn;
  float d = max(max(smax(o, -i, .02), rim), -1.75 - p.y); vec2 r = vec2(d * .62, 5.);
  // The border is turned over once; a thread of silver runs in it.
  float hem = smax(smax(o - .030, -(o + .115), .03), abs(rim + .055) - .060, .04); hem = max(hem, -1.5 - p.y); r = nearer(r, vec2(hem * .6, 6.)); float thread = max(max(o - .040, -o), abs(rim + .135) - .010); return nearer(r, vec2(max(thread, -1.3 - p.y) * .6, 4.));
}
vec2 cloak(vec3 p) {
  // Everything hangs from one brooch. The shoulder on the side of the crystal has sunk, the other is drawn up.
  vec3 q = p; q.y -= .34 * p.x; vec3 o = p - BROOCH; float a = atan(o.y, o.x), far = length(o.xy), w = a * 1.55 + .55 * sin(a * 1.3 + .8), f = saw(w) * (.10 + .15 * far) + .035 * saw(w * 3. + .3 * far) * smoothstep(.6, 1.6, far);
  float d = max(ell(q - vec3(.05, -3.75, -.50), vec3(2.10, 2.40, 1.45)), -4.8 - p.y) - f * smoothstep(.15, .6, far) + .10; vec2 r = vec2(d * .62, 5.);
  // Throat cloth: one wide turn, one narrow, crossing.
  for (int i = 0; i < 2; i++) {
    float k = float(i); vec3 s = p - vec3(-.02 + .10 * k, -1.16 - .34 * k, .26 - .04 * k); s.yz *= rot(-.24 + .12 * k); s.xy *= rot(mix(.20, -.26, k)); float R = length(s.xz * vec2(1., .90)) - (.80 + .16 * k), b = atan(s.x, s.z), y = s.y + .06 * saw(b * .8 + k * .3);
    float t = max(max(R * .80 + y * .60, R * .92 - y * .38) - .165 + .03 * k, max(-R - .22, abs(y) - (.27 - .07 * k))) - .035 * saw(b * 1.1 + y * 1.3 + k * .37); r = nearer(r, vec2(t * .7, 6.));
  }
  // Brooch: a ring of silver with one splinter through it.
  vec3 g = p - BROOCH - vec3(0, 0, .12); g.xz *= rot(-.35); r = nearer(r, vec2(torus(g.xzy, .19, .038), 4.)); r = nearer(r, vec2(crystal(p, BROOCH + vec3(-.24, -.26, .16), vec3(.7, .75, .1), .66, .050, .2), 10.));
  // Slate on the raised shoulder, three slabs that slid.
  vec3 s = p - vec3(1.34, -1.08, -.40); s.xy *= rot(.10);
  r = nearer(r, vec2(cham(s - vec3(.10, -.42, .0), vec3(.74, .10, .72), .22), 9.)); vec3 t = s - vec3(.02, -.18, .06); t.xz *= rot(.30); t.xy *= rot(-.10); r = nearer(r, vec2(cham(t, vec3(.56, .11, .60), .18), 9.)); t = s - vec3(-.05, .04, -.02); t.xz *= rot(-.35); r = nearer(r, vec2(cham(t, vec3(.40, .08, .42), .14), 4.));
  return r;
}
vec2 crystals(vec3 p) {
  vec3 o = vec3(1.28, -1.02, -.45); float away = length(p - o - vec3(.1, .7, 0)) - 1.8; if (away > .4) return vec2(away, 10.);
  vec2 r = vec2(crystal(p, o, vec3(.30, 1., -.10), 1.62, .215, .3), 10.); r = nearer(r, vec2(crystal(p, o + vec3(-.26, .02, .15), vec3(-.08, 1., .05), .95, .150, .9), 10.)); r = nearer(r, vec2(crystal(p, o + vec3(.32, -.08, .15), vec3(.85, .9, .1), 1.10, .150, .1), 10.));
  r = nearer(r, vec2(crystal(p, o + vec3(.05, -.02, .36), vec3(.35, .85, .5), .62, .105, .5), 10.)); return nearer(r, vec2(crystal(p, o + vec3(-.42, -.06, .30), vec3(-.6, .8, .3), .46, .08, .7), 10.));
}
vec2 hand(vec3 p) {
  vec3 q = p - PALM; float away = length(q - vec3(0, .1, 0)) - 1.9; if (away > .3) return vec2(away, 6.);
  // Open under the crystal, palm up. Long bones, bound to the second joint, nails like splinters.
  vec3 up = normalize(vec3(.22, .45, 1.)), fw = normalize(vec3(.06, 1., -.10)); fw = normalize(fw - up * dot(fw, up)); vec3 sd = normalize(cross(up, fw)), l = vec3(dot(q, sd), dot(q, up), dot(q, fw)) / 1.32; vec2 r = vec2(1e9, 0.); vec3 a, f = vec3(1e9, 0., 1e9);
  a = digit(l, vec3(-.17, .0, .20), vec3(-.42, .10, 1.), vec3(.2, 1, 0), vec3(.10, .55, .45), vec3(.36, .27, .24), .058, .22); if (a.x < f.x) f = a;
  a = digit(l, vec3(-.055, .02, .24), vec3(-.12, .05, 1.), vec3(0, 1, 0), vec3(-.10, .34, .35), vec3(.41, .30, .26), .060, .22); if (a.x < f.x) f = a;
  a = digit(l, vec3(.06, .02, .23), vec3(.20, .10, 1.), vec3(-.1, 1, 0), vec3(.12, .62, .60), vec3(.38, .28, .25), .058, .22); if (a.x < f.x) f = a;
  a = digit(l, vec3(.165, .0, .17), vec3(.56, .20, 1.), vec3(-.3, 1, 0), vec3(.30, .95, .80), vec3(.29, .22, .20), .050, .22); if (a.x < f.x) f = a;
  a = digit(l, vec3(-.19, .02, -.08), vec3(-1., .25, .25), vec3(.2, 1, .2), vec3(.15, .55, .45), vec3(.28, .26, .22), .066, .24); if (a.x < f.x) f = a;
  float palm = slab(l, vec3(0, -.01, -.24), vec3(0, 0, .24), vec3(0, 1, 0), vec2(.125, .095), vec2(.205, .070), .06); float bone = min(palm, f.x);
  float wrap = min(palm, max(f.x, f.y - 1.12)) - .012 - .008 * saw((l.z + .35 * l.x) * 6.); r = nearer(r, vec2(bone, 1.)); r = nearer(r, vec2(wrap, 6.)); r = nearer(r, vec2(max(f.x - .004, 2.45 - f.y), 11.));
  // Arm and a torn cuff: a pipe of cloth whose border is cut in unequal points.
  float arm = cone(l, vec3(0, -.02, -.20), vec3(.05, -.55, -1.5), .165, .27); r = nearer(r, vec2(arm, 6.));
  vec3 A = vec3(0, -.10, -.42), D = normalize(vec3(.03, -.42, -1.)); vec3 v = l - A; float t = dot(v, D); vec3 c = v - D * t; float g = atan(c.y, c.x), R = .24 + .27 * max(t, 0.) + .05 * saw(g * .8 + .1), tear = .07 * abs(fract(g * 1.114 + .2) - .5) * 2. + .02 * abs(fract(g * 2.7) - .5) * 2.;
  float cuff = max(abs(length(c * vec3(1., .85, 1.)) - R) - .022, tear - t - .10); cuff = max(cuff, t - 1.6); r = nearer(r, vec2(cuff * .55, 5.)); r.x *= 1.32 * .9;
  // What floats there: one great crystal with two points, and splinters that have not decided yet.
  vec3 k = PALM + vec3(-.04, 1.44, .40); r = nearer(r, vec2(gem(p, k, vec3(.16, 1., .0), .80, .56, .225, .25), 7.));
  for (int i = 0; i < 6; i++) { float e = float(i), n = e * 2.399 + .5; vec3 s = k + vec3(cos(n) * (.30 + .04 * e), .55 + .13 * e, sin(n) * (.30 + .02 * e)); r = nearer(r, vec2(crystal(p, s, vec3(sin(e * 5.), 1.4, cos(e * 3.)), .20 - .015 * e, .040 - .003 * e, e), i % 2 == 0 ? 7. : 10.)); }
  return r;
}
vec2 map(vec3 p) {
  vec3 h = toHead(p); vec2 r = face(h, who()); r = nearer(r, mask(h)); r = nearer(r, hood(h)); r = nearer(r, vec2(throat(p), 6.)); r = nearer(r, cloak(p)); r = nearer(r, crystals(p)); return nearer(r, hand(p));
}
/** The crystal is the lamp: neither it nor the hand under it stands in its own light. */
float casts(vec3 p) { vec3 h = toHead(p); float d = min(min(face(h, who()).x, mask(h).x), min(hood(h).x, cloak(p).x)); return d; }
#define CASTS casts
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) {
  int k = int(m + .5); vec3 h = toHead(p); float w = fbm(p * 3.), s = fbm(p * 13.);
  if (k == 1) { c = vec3(.40, .32, .42) * (.94 + .12 * w); c *= 1. - .35 * hollow(h); c *= mix(1., .14, smoothstep(-.004, .004, h.y - .052 - .07 * h.x + .05 * abs(abs(h.x) - .30))); c = mix(c, vec3(.045, .030, .075), browstroke(h, .055)); gloss = .3; }
  else if (k == 2) { float q; c = ball(h, toHead(LOOK), vec3(.46, .20, .95), q); c *= vec3(.75, .68, .95); glow = vec3(.34, .10, .95) * q * step(.10, c.z) * .55 + vec3(.95, .85, 1.) * spark(h, toHead(LOOK)); gloss = .2; }
  else if (k == 4) { c = mix(vec3(.17, .16, .21), vec3(.27, .25, .32), w); gloss = .7; metal = 1.; }
  else if (k == 5) { c = mix(vec3(.034, .047, .068), vec3(.050, .065, .090), w); gloss = .08; }
  else if (k == 6) { c = mix(vec3(.074, .088, .108), vec3(.098, .114, .136), w); c *= mix(1., .10, smoothstep(.0, .02, h.y - .19) * step(length(h - vec3(0, .3, 0)), 1.12)); gloss = .08; }
  else if (k == 7) { c = vec3(.6, .35, .95); float f = n.x * .55 + n.y * .65 + n.z * .25; c = vec3(.10, .03, .22); glow = f > .58 ? vec3(1.15, .80, 1.35) : f > .12 ? vec3(.46, .14, .98) : f > -.30 ? vec3(.17, .03, .52) : vec3(.07, .01, .26);
    // Planes seen through it, turned the other way.
    float in_ = step(.0, dot(p - PALM - vec3(.05, 1.30, 0.), vec3(1., .55, 0.))) ; glow *= .80 + .5 * in_; gloss = .6; }
  else if (k == 9) { float l = fract(p.y * 4. + 1.2 * w); c = mix(vec3(.065, .066, .090), vec3(.105, .102, .135), step(.5, l)); gloss = .3; }
  else if (k == 11) { c = vec3(.10, .085, .14); gloss = .8; }
  else { float f = n.x * .5 + n.y * .7 + n.z * .2; c = f > .45 ? vec3(.30, .18, .52) : f > 0. ? vec3(.13, .055, .28) : vec3(.05, .018, .13); glow = c * .22; gloss = .9; }
}
