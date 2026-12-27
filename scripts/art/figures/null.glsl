// Null, chief architect of the agents. A pale synthetic face under blades of carbon; the visor is breaking into shards of light.
// 1 skin 2 eye 3 cable 4 dark chrome 5 cloth 6 rubber 7 light 8 lips 9 carbon 10 visor glass 11 seam
Face who() { return Face(.86, .55, 1.12, .55, .62, .5, vec3(0)); }
const vec3 LOOK = vec3(-2.6, .4, 9.);
const vec3 PALM = vec3(1.12, -1.42, 1.75);
vec3 toHead(vec3 p) { p -= vec3(-.06, .04, 0); p.xz *= rot(.10); p.yz *= rot(.15); p.xy *= rot(.09); return p; }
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
  float s = ell(p - vec3(0, .34, -.15), vec3(.93, 1.02, 1.16)); s = max(s, cut(q, vec3(.80, .3, 0), vec3(1, .14, .10))); s = max(s, cut(q, vec3(.36, 1.05, .1), vec3(.55, 1, .15))); s = max(s, cut(q, vec3(0, .74, .86), vec3(.16, .62, 1))); s = max(s, cut(q, vec3(.34, .4, 1.0), vec3(.50, .06, 1)));
  float brow = p.y - (.115 + .26 * q.x - .10 * sq(q.x)), gate = max(brow, -(p.z - .16 + .10 * p.y)); s = max(s, -gate); s = max(s, -.80 - p.y + .2 * p.z);
  float seam = min(abs(q.x - .20 - .16 * (p.y - .3)), abs(p.z - .20 + .55 * (p.y - .5))); float skin = s; s = max(s, -max(seam - .011, -s - .03)); vec2 r = vec2(s, 9.);
  r = nearer(r, vec2(max(max(skin - .014, abs(brow - .030) - .013), -(p.z - .3)), 11.));
  // Fins, drawn back from the temple: three a side, straight as cuts, the far ones longer.
  vec3 A = vec3(.30, .86, .70), B = vec3(.84, .30, .34), C = vec3(1.02 * l, 1.42 * l, -1.75); r = nearer(r, vec2(shard(q, A, B, C, .045), 9.)); r = nearer(r, vec2(cap(q, mix(A, C, .06), mix(A, C, .97), .016), 11.));
  A = vec3(.80, .40, .44); B = vec3(.88, -.16, .16); C = vec3(1.42 * l, .62 * l, -1.72); r = nearer(r, vec2(shard(q, A, B, C, .045), 4.)); r = nearer(r, vec2(cap(q, mix(A, C, .06), mix(A, C, .97), .013), 11.));
  A = vec3(.86, .0, .30); B = vec3(.84, -.52, .12); C = vec3(1.34 * l, -.16, -1.30); r = nearer(r, vec2(shard(q, A, B, C, .045), 9.));
  // Cheek plates: from the temple forward to a point under the cheekbone, then down the jaw.
  r = nearer(r, vec2(shard(q, vec3(.84, .22, .22), vec3(.82, -.62, .16), vec3(.60, -.30, .80), .035), 9.)); r = nearer(r, vec2(shard(q, vec3(.80, -.44, .26), vec3(.56, -1.06, .32), vec3(.40, -.92, .86), .035), 4.));
  r = nearer(r, vec2(torus((q - vec3(.90, .02, .02)).yxz, .13, .022), 7.)); r = nearer(r, vec2(cyl((q - vec3(.87, .02, .02)).yxz, .17, .05), 4.));
  return r;
}
/** Slab of glass over the eyes. On the figure's left it is whole; on the right it has come apart. */
vec2 visor(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); if (length(p - vec3(-.3, .1, .9)) > 1.9) return vec2(length(p - vec3(-.3, .1, .9)) - 1.6, 10.);
  float front = max(cut(q, vec3(.12, .02, 1.07), vec3(.36, .10, 1)), cut(q, vec3(.58, .02, .80), vec3(1, .06, .42))), back = max(cut(q, vec3(.12, .02, .985), vec3(.36, .10, 1)), cut(q, vec3(.52, .02, .74), vec3(1, .06, .42)));
  float s = max(front, -back); s = max(s, max(p.y - .215 - .10 * q.x, -.135 + .16 * q.x - p.y - .06 * smoothstep(.16, .0, q.x))); s = max(s, -p.z + .02);
  float torn = -.13 - .16 * abs(fract(p.y * 4.6 + .35) - .5) - .35 * (p.y - .04), whole = max(s, torn - p.x); vec2 r = vec2(whole, 10.);
  float slit = max(max(max(front - .014, -back), abs(p.y - .045 - .05 * q.x) - .013), max(torn + .04 - p.x, -p.z + .1)); r = nearer(r, vec2(slit, 7.));
  r = nearer(r, vec2(max(max(front - .010, -back - .01), max(abs(p.x - torn) - .009, max(p.y - .23, -.14 - p.y))), 7.));
  // The shards: few, thrown up and outward along one curve, smaller as they go.
  vec3 v[7]; v[0] = vec3(-.27, .315, 1.10); v[1] = vec3(-.47, .235, 1.08); v[2] = vec3(-.45, .47, 1.08); v[3] = vec3(-.68, .33, .98); v[4] = vec3(-.72, .60, .92); v[5] = vec3(-.95, .47, .80); v[6] = vec3(-1.10, .74, .62);
  for (int i = 0; i < 7; i++) { float k = float(i), z = .150 - .014 * k; vec3 u = normalize(vec3(cos(k * 1.9 + .4), sin(k * 1.9 + .4), .3 * sin(k * 3.))), w = normalize(cross(vec3(-.25, .1, 1), u)); r = nearer(r, vec2(shard(p, v[i] + u * z, v[i] - u * z * .7 + w * z * .55, v[i] - u * z * .5 - w * z * .5, .012), i % 3 == 1 ? 7. : 10.)); }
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
    float d = shard(q, A, B, C, .05); r = nearer(r, vec2(d, i % 2 == 0 ? 9. : 4.)); r = nearer(r, vec2(cap(q, mix(A, C, .05), mix(A, C, .98), .015), 11.)); r = nearer(r, vec2(shard(q, A, C, D, .04), 9.));
  }
  // High collar.
  r = nearer(r, vec2(shard(q, vec3(.16, -2.05, .78), vec3(.78, -1.72, .10), vec3(1.02 * l, -.52 + hi * .5, -.10), .04), 9.)); r = nearer(r, vec2(cap(q, vec3(.18, -2.0, .80), vec3(1.0 * l, -.56 + hi * .5, -.08), .014), 11.));
  return r;
}
vec2 hand(vec3 p) {
  vec3 q = p - PALM; float away = length(q - vec3(0, .1, 0)) - 1.5; if (away > .3) return vec2(away, 9.);
  vec3 up = normalize(vec3(.10, 1., .12)), fw = normalize(vec3(-.55, -.05, 1.)), sd = normalize(cross(up, fw)); vec3 l = vec3(dot(q, sd), dot(q, up), dot(q, fw)) / 1.22; vec2 r = vec2(1e9, 0.);
  // Long fingers, spread as if they held something round, in slim plates over cable.
  vec2 f = vec2(1e9, 0.), a;
  a = finger(l, vec3(-.17, .16, .02), vec3(-.42, 1, .10), vec3(.1, 0, 1), vec3(.10, .55, .40), vec3(.34, .25, .22), .058); if (a.x < f.x) f = a;
  a = finger(l, vec3(-.06, .20, .0), vec3(-.13, 1, .05), vec3(.05, 0, 1), vec3(.05, .45, .40), vec3(.37, .27, .23), .058); if (a.x < f.x) f = a;
  a = finger(l, vec3(.06, .19, .0), vec3(.16, 1, .05), vec3(0, 0, 1), vec3(.10, .55, .45), vec3(.35, .26, .22), .055); if (a.x < f.x) f = a;
  a = finger(l, vec3(.165, .13, .0), vec3(.45, 1, .05), vec3(-.1, 0, 1), vec3(.10, .60, .50), vec3(.28, .20, .18), .048); if (a.x < f.x) f = a;
  a = finger(l, vec3(-.19, -.14, .06), vec3(-1., .45, .45), vec3(.3, .5, .6), vec3(.05, .40, .40), vec3(.28, .25, .20), .064); if (a.x < f.x) f = a;
  r = nearer(r, vec2(max(f.x, -9.), 6.)); float gap = abs(fract(f.y + .5) - .5); float plate = max(f.x - .018, .085 - gap); r = nearer(r, vec2(plate, 9.)); r = nearer(r, vec2(max(max(f.x - .006, gap - .035), f.y - 2.6), 11.));
  float palm = cham(l - vec3(-.01, -.02, 0), vec3(.21, .23, .07), .08); r = nearer(r, vec2(palm, 9.)); r = nearer(r, vec2(max(abs(length((l - vec3(-.01, 0, .07)).xy) - .10) - .012, abs(l.z - .07) - .012), 7.));
  vec3 w = l - vec3(0, -.34, -.01); r = nearer(r, vec2(cone(l, vec3(0, -.22, 0), vec3(.05, -1.4, -.25), .11, .24), 3.)); r = nearer(r, vec2(leaf(l, vec3(.0, -.24, -.08), vec3(-.02, -.8, .16), vec3(.05, -1.6, .10), vec3(1, 0, 0), .24, .04), 9.)); r = nearer(r, vec2(band(w, .135, vec2(.03, .035), .01), 4.));
  r.x *= 1.22 * .9;
  // What it holds: a small network in three layers, turning.
  vec3 c = PALM + vec3(-.42, .52, .62), n = p - c; if (length(n) < 1.) { n.xz *= rot(.5); n.xy *= rot(.25); n /= 1.15;
    vec3 v[7]; v[0] = vec3(-.26, .18, .0); v[1] = vec3(-.28, -.12, .08); v[2] = vec3(.0, .27, -.06); v[3] = vec3(.02, .01, .12); v[4] = vec3(-.02, -.27, -.02); v[5] = vec3(.27, .12, .03); v[6] = vec3(.27, -.15, -.05); float net = 1e9, dots = 1e9;
    for (int i = 0; i < 7; i++) dots = min(dots, sphere(n - v[i], .046));
    for (int i = 0; i < 2; i++) for (int j = 2; j < 5; j++) net = min(net, cap(n, v[i], v[j], .009)); for (int i = 2; i < 5; i++) for (int j = 5; j < 7; j++) net = min(net, cap(n, v[i], v[j], .009));
    r = nearer(r, vec2(min(net, dots) * 1.15, 7.)); } else r = nearer(r, vec2(length(n) - .7, 7.));
  return r;
}
vec2 map(vec3 p) {
  vec3 h = toHead(p), b = toBody(p); vec2 r = face(h, who()); r = nearer(r, shroud(h)); r = nearer(r, visor(h)); r = nearer(r, body(b)); return nearer(r, hand(p));
}
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) {
  int k = int(m + .5); vec3 h = toHead(p); float w = fbm(p * 3.), s = fbm(p * 13.);
  if (k == 1) { c = mix(vec3(.50, .56, .55), vec3(.60, .64, .62), w); float a = abs(h.x); float seam = min(abs(a - .185 - .06 * (h.y + .8)) + step(-.72, h.y) * 9., abs(h.y + .30 - .75 * (a - .40)) + step(a, .40) * 9.); c = mix(c, vec3(.02, .05, .045), smoothstep(.012, .005, seam)); gloss = .55; }
  else if (k == 2) { float q; c = ball(h, toHead(LOOK), vec3(.08, .85, .55), q); glow = vec3(.02, .55, .32) * q * .9; gloss = .95; }
  else if (k == 3) { c = vec3(.030, .038, .038); gloss = .5; }
  else if (k == 4) { c = mix(vec3(.045, .070, .074), vec3(.080, .115, .115), w); gloss = .85; metal = 1.; }
  else if (k == 6) { c = vec3(.020, .024, .025); gloss = .4; }
  else if (k == 7) { c = vec3(.2, .9, .6); glow = vec3(.12, 1.5, .86) * (.75 + .5 * n.y); gloss = 1.; }
  else if (k == 8) { c = vec3(.33, .36, .36); gloss = .6; }
  else if (k == 9) { c = mix(vec3(.018, .025, .027), vec3(.034, .044, .046), w) ; gloss = .62; metal = 1.; }
  else if (k == 10) { c = vec3(.015, .11, .085); float v = h.y; glow = vec3(.01, .34, .20) * (.35 + .9 * smoothstep(-.12, .22, v)) + vec3(.05, 1.0, .55) * step(.5, fract(v * 34.)) * step(.72, noise(vec3(floor(v * 34.) * 3.7, floor(h.x * 14.), 1.))) * .8; gloss = 1.; }
  else { c = vec3(.05, .5, .33); glow = vec3(.02, .62, .36); gloss = .6; }
}
