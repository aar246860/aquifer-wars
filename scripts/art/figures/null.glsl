// Null, chief architect of the agents. A pale synthetic face under blades of carbon; the visor is breaking into shards of light.
// 1 skin 2 eye 3 cable 4 dark chrome 5 cloth 6 rubber 7 light 8 lips 9 carbon 10 visor glass 11 seam
Face who() { return Face(.80, .55, 1.0, .75, .30, .8, vec3(-1, .9, 0), vec3(.050, .055, 0)); }
const vec3 LOOK = vec3(-2.6, .4, 9.);
const vec3 PALM = vec3(1.02, -1.78, 1.55);
vec3 toHead(vec3 p) { p -= vec3(-.06, .04, 0); p.xz *= rot(.10); p.yz *= rot(.15); p.xy *= rot(.17); return p; }
vec3 toBody(vec3 p) { p.xz *= rot(-.22); p.xy *= rot(.05); return p; }
/** A flat pointed plate from a to c, bowed over b: b has the breadth w; ax: the way it is broad. */
float leaf(vec3 p, vec3 a, vec3 b, vec3 c, vec3 ax, float w, float thick) {
  vec3 mid = (a + b * 2. + c) * .25; float reach = max(length(a - mid), length(c - mid)) + w, away = length(p - mid) - reach; if (away > .4) return away;
  float best = 1e9, t = 0.; vec3 q = a, o = vec3(0), g = vec3(0, 1, 0);
  for (int i = 1; i <= 10; i++) { float k = float(i) / 10.; vec3 r = mix(mix(a, b, k), mix(b, c, k), k), d = r - q, e = p - q; float h = clamp(dot(e, d) / dot(d, d), 0., 1.); vec3 v = e - d * h; float l = dot(v, v); if (l < best) { best = l; t = (float(i) - 1. + h) / 10.; o = v; g = d; } q = r; }
  g = normalize(g); ax = normalize(ax - g * dot(ax, g)); vec3 up = cross(g, ax); float s = abs(dot(o, ax)), u = dot(o, up), along = length(o - ax * dot(o, ax) - up * u);
  // A ridge in the middle, edges ground thin.
  float W = w * min(1., 2.6 * t + .35) * smoothstep(1., .45, t) + .004; return max(max(s - W, abs(u + .22 * s) - thick * (1.1 - s / w * .8)), along) * .8;
}
vec2 shroud(vec3 p) {
  float away = length(p - vec3(0, .15, -.4)) - 2.1; if (away > .4) return vec2(away, 9.);
  vec3 q = vec3(abs(p.x), p.yz); float l = p.x > 0. ? 1.18 : 1.;
  // Helm of few, large planes. The brow comes down to a beak between the eyes.
  float s = max(cut(q, vec3(0, 1.27, .0), vec3(.20, 1, .10)), cut(q, vec3(.58, 1.02, 0), vec3(.85, 1, .05))); s = max(s, cut(q, vec3(.86, .3, 0), vec3(1, .14, .10))); s = max(s, max(cut(q, vec3(0, .3, -1.28), vec3(.45, .1, -1)), cut(q, vec3(0, 1.05, -.75), vec3(.35, 1, -.9)))); s = max(s, cut(q, vec3(.70, .62, .62), vec3(1, .55, .95))); s = max(s, cut(q, vec3(0, .74, .86), vec3(.16, .62, 1))); s = max(s, cut(q, vec3(.34, .4, 1.0), vec3(.50, .06, 1)));
  float brow = p.y - (.115 + .26 * q.x - .10 * sq(q.x)), gate = max(brow, -(p.z - .16 + .10 * p.y)); s = max(s, -gate); s = max(s, -.80 - p.y + .2 * p.z);
  float seam = min(abs(q.x - .20 - .16 * (p.y - .3)), abs(p.z - .20 + .55 * (p.y - .5))); float skin = s; s = max(s, -max(seam - .011, -s - .03)); vec2 r = vec2(s, 9.);
  r = nearer(r, vec2(max(max(skin - .014, abs(brow - .030) - .013), -(p.z - .3)), 11.));
  // Fins, drawn back from the temple: three a side, straight as cuts, the far ones longer.
  vec3 A = vec3(.30, .86, .70), B = vec3(.84, .30, .34), C = vec3(1.02 * l, 1.42 * l, -1.75); r = nearer(r, vec2(shard(q, A, B, C, .045), 9.)); if (p.x < 0.) r = nearer(r, vec2(cap(q, mix(A, C, .06), mix(A, C, .97), .016), 11.));
  A = vec3(.80, .40, .44); B = vec3(.88, -.16, .16); C = vec3(1.42 * l, .62 * l, -1.72); r = nearer(r, vec2(shard(q, A, B, C, .045), 4.));
  A = vec3(.86, .0, .30); B = vec3(.84, -.52, .12); C = vec3(1.34 * l, -.16, -1.30); r = nearer(r, vec2(shard(q, A, B, C, .045), 9.));
  // Cheek plates: from the temple forward to a point under the cheekbone, then down the jaw.
  r = nearer(r, vec2(shard(q, vec3(.84, .22, .22), vec3(.82, -.62, .16), vec3(.60, -.30, .80), .035), 9.)); r = nearer(r, vec2(shard(q, vec3(.80, -.44, .26), vec3(.56, -1.06, .32), vec3(.40, -.92, .86), .035), 4.));
  r = nearer(r, vec2(torus((q - vec3(.90, .02, .02)).yxz, .13, .022), 7.)); r = nearer(r, vec2(cyl((q - vec3(.87, .02, .02)).yxz, .17, .05), 4.));
  return r;
}
/** Slab of glass over both eyes. Behind the near one its end has broken off along one straight line, and flies away in pieces. */
vec2 visor(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); if (length(p - vec3(-.3, .1, .9)) > 1.9) return vec2(length(p - vec3(-.3, .1, .9)) - 1.6, 10.);
  // One wedge: straight edges that close toward the temple, all of them ground to the same bevel.
  float front = smax(cut(q, vec3(.12, .02, 1.10), vec3(.36, .06, 1)), cut(q, vec3(.60, .02, .82), vec3(1, .04, .46)), .10), back = max(cut(q, vec3(.12, .02, .985), vec3(.36, .06, 1)), cut(q, vec3(.54, .02, .74), vec3(1, .04, .46)));
  float edge = max(cut(p, vec3(0, .235, 0), vec3(.0, 1, 0)), cut(q, vec3(.05, -.215, 0), vec3(.24, -1, 0))); edge = max(edge, p.x - 1.02); float s = max(max(front, -back), max(edge, (front + edge) * .7071 + .026)); s = max(s, -p.z - .10);
  float torn = -.66 + .62 * (p.y - .02), whole = max(s, torn - p.x); vec2 r = vec2(whole, 10.);
  // Where it is held: a clasp of chrome on the temple.
  r = nearer(r, vec2(bar(p, vec3(.985, .05, .10), vec3(.90, .06, .44), vec3(0, 1, 0), vec2(.055, .215), .05), 4.));
  r = nearer(r, vec2(max(max(front - .006, -back - .01), max(abs(p.x - torn) - .008, edge)), 7.));
  // The shards: few, thrown up and outward along one curve, smaller as they go.
  vec3 v[7]; v[0] = vec3(-.86, .06, .80); v[1] = vec3(-1.06, .22, .74); v[2] = vec3(-1.10, .02, .62); v[3] = vec3(-1.22, .40, .58); v[4] = vec3(-1.34, .24, .46); v[5] = vec3(-1.36, .60, .38); v[6] = vec3(-1.48, .80, .20);
  for (int i = 0; i < 7; i++) { float k = float(i), z = .185 * pow(.80, k); vec3 u = normalize(vec3(cos(k * 1.9 + .4), sin(k * 1.9 + .4), .3 * sin(k * 3.))), w = normalize(cross(vec3(-.25, .1, 1), u)); r = nearer(r, vec2(shard(p, v[i] + u * z, v[i] - u * z * .7 + w * z * .55, v[i] - u * z * .5 - w * z * .5, .012), i % 3 == 1 ? 7. : 10.)); }
  return r;
}
vec2 body(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); vec2 r = vec2(1e9, 0.);
  // Neck: a column of cables in a cage of rings.
  float a = atan(p.x, p.z + .22), R = length(vec2(p.x, p.z + .22 + .10 * (p.y + 1.))); if (R < 1.4 && p.y < -.4 && p.y > -2.6) { float c = R - .33 - .035 * abs(sin(a * 7.)); r = nearer(r, vec2(max(c, -2.5 - p.y) * .8, 3.)); for (int i = 0; i < 4; i++) r = nearer(r, vec2(max(abs(R - .37 - .02 * float(i)) - .035, abs(p.y + 1.02 + .20 * float(i) - .06 * cos(a)) - .035) * .85, 4.)); }
  // Trunk: narrow, plates like the hull of a boat.
  float t = max(max(cut(q, vec3(0, -2.4, .62), vec3(.55, .22, 1)), cut(q, vec3(0, -3.3, .72), vec3(.6, -.25, 1))), max(cut(q, vec3(1.12, -2.5, 0), vec3(1, .22, .15)), max(-p.z - .5, p.y + 1.72 - .10 * q.x))); t = max(t, -4.7 - p.y);
  float s1 = abs(q.x - .34 - .16 * (p.y + 2.)), s2 = abs(p.y + 2.62 + .45 * q.x); t = max(t, -(max(min(s1, s2) - .014, -t - .05))); r = nearer(r, vec2(t, 9.)); r = nearer(r, vec2(max(t + .035, -.001 - min(s1, s2) * 0.), 11.));
  vec3 g = p - vec3(0, -2.34, .66); g.yz *= rot(-.2); float gem = max(abs(g.x) * .9 + abs(g.y) * .45 - .13, abs(g.z) - .06); r = nearer(r, vec2(gem, 7.)); r = nearer(r, vec2(max(max(abs(g.x) * .9 + abs(g.y) * .45 - .185, abs(g.z) - .045), -(abs(g.x) * .9 + abs(g.y) * .45 - .135)), 4.));
  // Shoulders: large flat plates that overlap and end in points. The far side stands higher.
  float l = p.x > 0. ? 1.12 : 1., hi = p.x > 0. ? .34 : 0.;
  for (int i = 0; i < 4; i++) {
    float k = float(i); vec3 A = vec3(.34 + .12 * k, -1.42 - .20 * k, .52 - .02 * k), B = vec3(.62 + .20 * k, -2.42 - .16 * k, .86 - .05 * k), C = vec3((2.02 - .06 * k) * l, -1.02 - .52 * k + hi, -.10 - .06 * k), D = vec3(.50, -1.50 - .2 * k, -.8);
    float d = shard(q, A, B, C, .05); r = nearer(r, vec2(d, i == 1 ? 4. : 9.)); if (i == 0) r = nearer(r, vec2(cap(q, mix(A, C, .05), mix(A, C, .98), .015), 11.)); r = nearer(r, vec2(shard(q, A, C, D, .04), 9.));
  }
  // High collar.
  r = nearer(r, vec2(shard(q, vec3(.16, -2.05, .78), vec3(.78, -1.72, .10), vec3(1.02 * l, -.52 + hi * .5, -.10), .04), 9.)); if (p.x < 0.) r = nearer(r, vec2(cap(q, vec3(.18, -2.0, .80), vec3(1.0 * l, -.56 + hi * .5, -.08), .014), 11.));
  return r;
}
vec2 hand(vec3 p) {
  vec3 q = p - PALM; float away = length(q - vec3(.2, -.2, 0)) - 2.6; if (away > .3) return vec2(away, 9.);
  // Talons: three planed bones each, that narrow to a point; plates lie over the joints.
  vec3 up = normalize(vec3(.22, 1., .06)), fw = normalize(vec3(-.62, .10, 1.)); fw = normalize(fw - up * dot(fw, up)); vec3 sd = normalize(cross(up, fw)), l = vec3(dot(q, sd), dot(q, up), dot(q, fw)) / 1.26; vec2 r = vec2(1e9, 0.); vec3 a, f = vec3(1e9, 0., 1e9);
  a = digit(l, vec3(-.17, .20, .0), vec3(-.40, 1, .05), vec3(.25, 0, 1), vec3(.02, .55, .45), vec3(.36, .29, .33), .060, .10); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  a = digit(l, vec3(-.06, .25, .0), vec3(-.10, 1, .0), vec3(.05, 0, 1), vec3(-.05, .42, .40), vec3(.41, .32, .36), .062, .10); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  a = digit(l, vec3(.06, .24, .0), vec3(.16, 1, .0), vec3(-.05, 0, 1), vec3(.10, .60, .50), vec3(.38, .30, .34), .060, .10); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  a = digit(l, vec3(.17, .17, .0), vec3(.42, 1, .0), vec3(-.2, 0, 1), vec3(.25, .62, .50), vec3(.30, .24, .28), .050, .10); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  a = digit(l, vec3(-.19, -.10, .04), vec3(-1., .55, .35), vec3(.5, .8, .5), vec3(.05, .42, .45), vec3(.32, .27, .30), .070, .10); f.z = min(f.z, a.z); if (a.x < f.x) f.xy = a.xy;
  r = nearer(r, vec2(f.x, f.y > 2.02 ? 4. : 9.)); r = nearer(r, vec2(f.z, 4.));
  float palm = slab(l, vec3(0, -.27, 0), vec3(0, .27, .0), vec3(0, 0, -1), vec2(.135, .085), vec2(.225, .070), .05); r = nearer(r, vec2(palm, 9.)); r = nearer(r, vec2(max(abs(max(abs(l.x) * .9 + abs(l.y - .02) * .55, 0.) - .085) - .011, abs(l.z - .075) - .012), 7.));
  // The arm comes in from the lower corner: wrist, elbow, and the dark of the upper arm behind.
  vec3 W = PALM + vec3(-.05, -.42, -.03), E = vec3(1.92, -3.75, .85), S = vec3(1.75, -2.35, -.45); r.x *= 1.26 * .9;
  r = nearer(r, vec2(slab(p, W, E, vec3(.6, .1, 1.), vec2(.15, .13), vec2(.40, .34), .09), 9.)); r = nearer(r, vec2(slab(p, mix(W, E, .10), mix(W, E, .80), vec3(-.8, .1, .9), vec2(.17, .16), vec2(.33, .36), .10), 4.)); r = nearer(r, vec2(slab(p, S, E, vec3(0, 0, 1), vec2(.40, .36), vec2(.38, .36), .12), 9.));
  r = nearer(r, vec2(slab(p, W - normalize(E - W) * .02, W + normalize(E - W) * .09, vec3(0, 0, 1), vec2(.185, .165), vec2(.185, .165), .06), 4.));
  // What it holds: a small network in three layers, turning.
  vec3 c = PALM + vec3(-.42, .72, .78), n = p - c; if (length(n) < 1.) { n.xz *= rot(.5); n.xy *= rot(.25); n /= .88;
    vec3 v[7]; v[0] = vec3(-.26, .18, .0); v[1] = vec3(-.28, -.12, .08); v[2] = vec3(.0, .27, -.06); v[3] = vec3(.02, .01, .12); v[4] = vec3(-.02, -.27, -.02); v[5] = vec3(.27, .12, .03); v[6] = vec3(.27, -.15, -.05); float net = 1e9, dots = 1e9;
    for (int i = 0; i < 7; i++) { vec3 o = abs(n - v[i]); dots = min(dots, (o.x + o.y + o.z - .070) * .577); }
    for (int i = 0; i < 2; i++) for (int j = 2; j < 5; j++) net = min(net, cap(n, v[i], v[j], .009)); for (int i = 2; i < 5; i++) for (int j = 5; j < 7; j++) net = min(net, cap(n, v[i], v[j], .009));
    r = nearer(r, vec2(min(net, dots) * .85, 7.)); } else r = nearer(r, vec2(length(n) - .7, 7.));
  return r;
}
vec2 map(vec3 p) {
  vec3 h = toHead(p), b = toBody(p); vec2 r = face(h, who()); r = nearer(r, shroud(h)); r = nearer(r, visor(h)); r = nearer(r, body(b)); return nearer(r, hand(p));
}
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) {
  int k = int(m + .5); vec3 h = toHead(p); float w = fbm(p * 3.), s = fbm(p * 13.);
  if (k == 1) { c = mix(vec3(.50, .56, .55), vec3(.60, .64, .62), w); float a = abs(h.x); float seam = min(a + step(-.664, h.y) * 9., min(abs(a - .155 - .30 * max(-.90 - h.y, 0.)) + step(-.75, h.y) * 9., abs(h.y + .75 - 1.1 * (a - .155)) + step(a, .155) * 9.)); c *= 1. - .42 * hollow(h); c = mix(c, vec3(.02, .05, .035), smoothstep(.011, .005, seam) * step(.2, h.z)); c = mix(c, vec3(.05, .075, .065), max(browstroke(h, .040), mouthline(h))); gloss = .5; }
  else if (k == 2) { float q; c = ball(h, toHead(LOOK), vec3(.35, .95, .30), q); glow = vec3(.10, .55, .10) * q * step(.2, c.y) + vec3(.9, 1., .85) * spark(h, toHead(LOOK)); gloss = .95; }
  else if (k == 3) { c = vec3(.030, .038, .038); gloss = .5; }
  else if (k == 4) { c = mix(vec3(.045, .070, .074), vec3(.080, .115, .115), w); gloss = .85; metal = 1.; }
  else if (k == 6) { c = vec3(.020, .024, .025); gloss = .4; }
  else if (k == 7) { c = vec3(.2, .6, .25); glow = mix(vec3(.05, .80, .16), vec3(.80, 1.35, .16), step(.15, n.y)); if (length(p - vec3(0, -2.34, .66)) < .7) glow *= .42; gloss = 1.; }
  else if (k == 8) { c = h.y < -.664 ? vec3(.40, .43, .42) : vec3(.25, .28, .275); c = mix(c, vec3(.03, .05, .04), max(mouthline(h), smoothstep(.011, .005, abs(h.x)) * step(h.y, -.664))); gloss = .5; }
  else if (k == 9) { c = mix(vec3(.018, .025, .027), vec3(.034, .044, .046), w) ; if (length(p - PALM - vec3(0, .3, 0)) < 1.35) c *= 4.2; else { float f = abs(fract((p.x * .9 + p.y * 1.25 + p.z * .6) * .42 + .1) - .5); c *= .62; c = mix(c, vec3(.03, .17, .075), step(f, .022) + .5 * step(abs(f - .045), .006)); } gloss = .62; metal = 1.; }
  else if (k == 10) {
    // Dark at the bottom, lit from its upper edge; three rows of a scan, set in line; one hard streak across.
    float v = h.y, u = h.x; c = vec3(.012, .06, .035); glow = vec3(.01, .20, .05) * step(.02, v) + vec3(.02, .26, .06) * step(.13, v);
    for (int i = 0; i < 3; i++) { float y = -.055 + .055 * float(i), cell = floor(u * 11. + float(i) * .5), on = step(.30 + .12 * float(i), hash(vec3(cell, float(i), 3.))); glow += vec3(.22, 1.05, .28) * step(abs(v - y), .0095) * on * step(.12, fract(u * 11. + float(i) * .5)); }
    // The eye behind the glass: a cut almond of light with a dark slit, seen through.
    vec2 e = vec2(u + .47, v - .005); float lid = max(abs(e.x) * .42 + abs(e.y - .10 * e.x) - .062, abs(e.y) - .046); if (u < 0.) glow = lid < 0. ? (abs(e.x + .3 * e.y) < .017 ? vec3(.0, .03, .01) : length(e) < .050 ? vec3(.75, 1.45, .35) : vec3(.06, .50, .13)) : lid < .014 ? vec3(.0) : glow * (lid < .05 ? .35 : 1.);
    float streak = u - .36 - .55 * v; glow += vec3(.16, .55, .22) * (step(abs(streak), .045) + step(abs(streak - .10), .014)); gloss = u > .2 ? 1. : 0.; }
  else { c = vec3(.05, .5, .2); glow = vec3(.06, .62, .12); gloss = .6; }
}
