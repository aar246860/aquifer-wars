// The Grey Mist, voice of the stochastics. Somebody under a hood of slate, in layers like the ground, who offers one crystal of an uncertain field.
// 1 skin 2 eye 4 dark silver 5 cloak 6 wrap 7 lit crystal 8 lips 9 slate 10 dark crystal
Face who() { return Face(.90, 1.15, 1.25, 1.35, .02, 1.45, vec3(0)); }
const vec3 LOOK = vec3(2.6, -1.3, 9.);
const vec3 PALM = vec3(-.60, -1.78, 2.15);
vec3 toHead(vec3 p) { p -= vec3(-.10, -.12, .35); p.xz *= rot(.02); p.yz *= rot(-.12); p.xy *= rot(.13); return p; }
float crystal(vec3 p, vec3 a, vec3 d, float l, float r, float turn) {
  d = normalize(d); vec3 x = normalize(cross(d, vec3(.31, .1, .95))), z = cross(x, d), o = p - a; float away = length(o - d * l * .5) - l * .5 - r; if (away > .5) return away;
  vec3 q = vec3(dot(o, x), dot(o, d), dot(o, z)); q.xz *= rot(turn); vec2 b = abs(q.xz); float hex = max(b.x * .866 + b.y * .5, b.y) - r; return max(max(hex, dot(vec3(q.xz, q.y - l), normalize(vec3(.75, 0., .62))) * 0. + (q.y - l) * .5 + hex * .87 + r * .87), -q.y - .1) * .95;
}
vec2 hood(vec3 p) {
  float away = length(p - vec3(0, -.1, -.1)) - 2.2; if (away > .4) return vec2(away, 5.);
  float ax = abs(p.x);
  // Cowl: a pointed shell, drawn forward over the brow and thrown to one side.
  vec3 q = p; q.x += .10 * smoothstep(.4, 1.6, p.y); float peak = .32 * smoothstep(.65, 1.7, q.y); vec3 e = q - vec3(0, .18, -.10 - peak);
  float a = atan(e.x, e.z), fold = .055 * abs(sin(a * 4.5 + 1.2 * sin(p.y * 2.))) + .020 * sin(a * 17. + p.y * 5.);
  float o = ell(e, vec3(1.00, 1.40, 1.36)) + fold, i = ell(e - vec3(0, -.10, .10), vec3(.88, 1.18, 1.36));
  float rim = p.z - (1.02 + .42 * p.y - .42 * smoothstep(.30, .0, ax) * 0. - .75 * sq(max(-.1 - p.y, 0.)) + .035 * sin(p.y * 5. + p.x * 2.)); float d = smax(o, -i, .03); d = smax(d, rim, .03); d = max(d, -1.55 - p.y);
  vec2 r = vec2(d * .75, 5.);
  // Its border: strips of slate in layers, each a little further back.
  for (int k = 0; k < 3; k++) { float f = float(k), s = max(max(abs(o + .012 - .045 * (2. - f)) - .024, abs(rim + .075 + .125 * f + .02 * sin(p.y * 15. + f * 2.)) - .060), -1.35 + .25 * f - p.y); r = nearer(r, vec2(s * .7, k == 1 ? 4. : 9.)); }
  return r;
}
vec2 cloak(vec3 p) {
  float ax = abs(p.x), a = atan(p.x, p.z + .5), w0 = a * 5.5 + 1.2 * sin(p.y * .9 + a * 1.5) + .7 * p.y, f = .22 * (pow(abs(sin(w0)), .75) - .55) + .03 * sin(w0 * 5.);
  // One shoulder far higher than the other.
  vec3 q = p; q.y += .30 * p.x * smoothstep(-2.5, 2.5, p.x + 1.) ; float d = ell(q - vec3(.10, -3.55, -.45), vec3(2.15, 2.35, 1.35)) + f * smoothstep(-1.3, -2.3, p.y); vec2 r = vec2(d * .72, 5.);
  // Scarf in heavy rolls round the neck and over the chin.
  for (int i = 0; i < 3; i++) { float k = float(i); vec3 s = p - vec3(-.08 + .05 * k, -.98 - .32 * k, .38 - .10 * k); s.yz *= rot(-.22 + .10 * k); s.xy *= rot(.10 - .09 * k); float b = atan(s.x, s.z); float t = length(vec2(length(s.xz * vec2(1., .92)) - .76 - .10 * k, s.y * .72)) - .205 + .050 * abs(sin(b * 3.2 + k * 1.7 + s.y * 7.)) - .02; r = nearer(r, vec2(t * .8, 6.)); }
  // Plates of slate on the high shoulder, and what grows out of them.
  vec3 s = p - vec3(-1.36, -1.42, .10); s.xy *= rot(.42);
  for (int i = 0; i < 4; i++) { float k = float(i); vec3 t = s - vec3(-.10 * k, -.20 * k, .03 * k); t.xz *= rot(.35 * sin(k * 2.7)); t.xy *= rot(.10 * sin(k * 4.)); r = nearer(r, vec2(cham(t, vec3(.74 + .05 * k, .085, .66 - .02 * k), .20), i == 2 ? 4. : 9.)); }
  return r;
}
vec2 crystals(vec3 p) {
  vec2 r = vec2(1e9, 0.); vec3 o = vec3(-1.50, -1.12, .10); if (length(p - o - vec3(-.2, .8, 0)) < 2.2) {
    r = nearer(r, vec2(crystal(p, o, vec3(-.42, 1., -.15), 1.75, .235, .3), 10.)); r = nearer(r, vec2(crystal(p, o + vec3(.32, .02, .1), vec3(-.10, 1., -.25), 1.12, .165, .9), 7.)); r = nearer(r, vec2(crystal(p, o + vec3(-.34, -.1, .15), vec3(-.95, .9, .1), 1.32, .175, .1), 10.)); r = nearer(r, vec2(crystal(p, o + vec3(-.05, -.05, .42), vec3(-.45, .8, .55), .92, .14, .5), 7.)); r = nearer(r, vec2(crystal(p, o + vec3(.45, -.1, .42), vec3(.10, .9, .45), .55, .10, .7), 10.)); r = nearer(r, vec2(crystal(p, o + vec3(-.5, -.15, .5), vec3(-1., .35, .5), .75, .11, .2), 10.));
  } else r = vec2(length(p - o - vec3(-.2, .8, 0)) - 1.9, 10.);
  return r;
}
vec2 hand(vec3 p) {
  vec3 q = p - PALM; float away = length(q - vec3(0, .25, 0)) - 1.6; if (away > .3) return vec2(away, 6.);
  // Open, palm up, fingers curled round what floats over it.
  vec3 up = normalize(vec3(.15, .22, 1.)), fw = normalize(vec3(.10, 1., -.12)), sd = normalize(cross(up, fw)); vec3 l = vec3(dot(q, sd), dot(q, up), dot(q, fw)) / 1.30; vec2 f = vec2(1e9, 0.), a, r;
  a = finger(l, vec3(-.17, .17, .0), vec3(-.35, 1, .0), vec3(.1, 0, 1), vec3(.25, .55, .45), vec3(.28, .21, .17), .062); if (a.x < f.x) f = a;
  a = finger(l, vec3(-.06, .21, .0), vec3(-.10, 1, .0), vec3(.05, 0, 1), vec3(.10, .45, .45), vec3(.31, .23, .18), .062); if (a.x < f.x) f = a;
  a = finger(l, vec3(.06, .20, .0), vec3(.14, 1, .0), vec3(0, 0, 1), vec3(.25, .50, .50), vec3(.29, .22, .17), .060); if (a.x < f.x) f = a;
  a = finger(l, vec3(.165, .14, .0), vec3(.38, 1, .0), vec3(-.1, 0, 1), vec3(.40, .55, .50), vec3(.23, .17, .14), .052); if (a.x < f.x) f = a;
  a = finger(l, vec3(-.20, -.10, .04), vec3(-1., .35, .35), vec3(.3, .2, 1), vec3(.10, .45, .40), vec3(.25, .21, .16), .070); if (a.x < f.x) f = a;
  float palm = smin(box(l, vec3(.205, .23, .07), .06), cone(l, vec3(0, -.2, 0), vec3(.05, -.9, -.25), .13, .17), .08); float d = smin(palm, f.x, .04); d += .005 * sin(f.y * 11. + l.x * 30.) * step(f.x, palm); r = vec2(d, 6.);
  // Bare tips.
  r = nearer(r, vec2(max(f.x - .002, 2.35 - f.y), 1.));
  float sleeve = max(abs(cone(l, vec3(.02, -.42, -.05), vec3(.15, -1.5, -.55), .24, .62) + .045 * sin(atan(l.x, l.z) * 6.)) - .03, -.42 - (l.y + .0) * 1. - .42 + .0); sleeve = max(sleeve, l.y + .40); r = nearer(r, vec2(sleeve * .8, 5.)); r = nearer(r, vec2(max(abs(cone(l, vec3(.02, -.42, -.05), vec3(.15, -1.5, -.55), .24, .62) + .045 * sin(atan(l.x, l.z) * 6.)) - .045, abs(l.y + .44) - .035) * .8, 4.));
  r.x *= 1.3 * .9;
  // The crystal over it, and splinters that have not decided yet.
  vec3 c = PALM + vec3(.02, .86, .12); r = nearer(r, vec2(max(crystal(p, c - vec3(0, .0, 0), vec3(.12, 1., .05), .46, .17, .4), -9.), 7.)); r = nearer(r, vec2(crystal(p, c + vec3(0, .06, 0), vec3(-.12, -1., -.05), .42, .17, .4), 7.));
  for (int i = 0; i < 9; i++) { float k = float(i), t = k * 2.399; vec3 s = c + vec3(cos(t) * (.36 + .035 * k), -.18 + .085 * k, sin(t) * (.36 + .02 * k)); r = nearer(r, vec2(crystal(p, s, vec3(sin(k * 5.), 1.2, cos(k * 3.)), .13 + .05 * sin(k * 7.), .035, k), i % 2 == 0 ? 7. : 10.)); }
  return r;
}
vec2 map(vec3 p) {
  vec3 h = toHead(p); vec2 r = face(h, who()); r = nearer(r, hood(h)); r = nearer(r, vec2(throat(p), 6.)); r = nearer(r, cloak(p)); r = nearer(r, crystals(p)); return nearer(r, hand(p));
}
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) {
  int k = int(m + .5); vec3 h = toHead(p); float w = fbm(p * 3.), s = fbm(p * 13.);
  if (k == 1) { c = mix(vec3(.52, .40, .40), vec3(.60, .46, .43), w); if (h.z > .2) { float v = abs(abs(h.x) - .30); float mark = smoothstep(.030, .015, v) * step(h.y, -.14) * step(-.62, h.y) * step(.45, noise(vec3(floor(h.y * 26.), 3., 1.))); c = mix(c, vec3(.16, .07, .30), mark * .9); glow = vec3(.32, .10, .85) * mark * .35; } gloss = .35; }
  else if (k == 2) { float q; c = ball(h, toHead(LOOK), vec3(.42, .22, .85), q); glow = mix(vec3(.16, .05, .55), vec3(.55, .36, .95), smoothstep(.3, .75, c.z)) * q * smoothstep(.05, .35, c.z) * (h.x > 0. ? 1.25 : .8); gloss = .95; }
  else if (k == 4) { c = mix(vec3(.16, .15, .20), vec3(.28, .26, .33), w); gloss = .75; metal = 1.; }
  else if (k == 5) { c = mix(vec3(.040, .032, .068), vec3(.066, .052, .100), w); gloss = .12; }
  else if (k == 6) { c = mix(vec3(.060, .050, .070), vec3(.095, .080, .105), s); gloss = .1; }
  else if (k == 7) { c = vec3(.6, .35, .95); glow = mix(vec3(.55, .13, 1.5), vec3(1.5, .75, 1.5), step(.35, n.x * .6 + n.y * .7)) * (.45 + .55 * step(-.1, n.x - n.z * .3)); gloss = 1.; }
  else if (k == 8) { c = vec3(.40, .24, .27); gloss = .4; }
  else if (k == 9) { float l = fract(p.y * 5. + 1.6 * w); c = mix(vec3(.045, .046, .066), vec3(.090, .088, .118), step(.5, l) * .5 + w * .5); gloss = .35; }
  else { c = mix(vec3(.10, .035, .22), vec3(.20, .08, .40), step(.2, n.x + n.y * .5)); glow = vec3(.10, .02, .28) * step(.35, n.y + n.x * .5); gloss = 1.; }
}
