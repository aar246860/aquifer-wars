// Tools of the sculptor. Units: a head is 2.3 high; x to the figure's left, y up, z forward.
#define PI 3.14159265
float sq(float x) { return x * x; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float sphere(vec3 p, float r) { return length(p) - r; }
float ell(vec3 p, vec3 r) { float k = length(p / r), q = length(p / (r * r)); return k * (k - 1.) / max(q, 1e-4); }
float cap(vec3 p, vec3 a, vec3 b, float r) { vec3 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
/** A bone that grows from r1 to r2. */
float cone(vec3 p, vec3 a, vec3 b, float r1, float r2) { vec3 d = b - a, q = p - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - mix(r1, r2, h); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
/** Box with cut edges, as of a machined plate. */
float cham(vec3 p, vec3 b, float c) { vec3 q = abs(p) - b; float m = max(q.x, max(q.y, q.z)); return max(m, max(q.x + q.y, max(q.y + q.z, q.z + q.x)) * .7071 + c * .7071); }
float cyl(vec3 p, float r, float h) { vec2 q = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(q.x, q.y), 0.) + length(max(q, 0.)); }
float torus(vec3 p, float R, float r) { return length(vec2(length(p.xz) - R, p.y)) - r; }
/** Ring of square section. */
float band(vec3 p, float R, vec2 b, float r) { vec2 q = abs(vec2(length(p.xz) - R, p.y)) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
/** Half space: everything behind the plane through a that looks along n. */
float cut(vec3 p, vec3 a, vec3 n) { return dot(p - a, normalize(n)); }
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
/** Distance to a bent rod (quadratic curve, taken in a few straight pieces), and how far along it, 0 to 1. */
vec2 rod(vec3 p, vec3 a, vec3 b, vec3 c) {
  vec2 best = vec2(1e9, 0.); vec3 q = a;
  for (int i = 1; i <= 8; i++) {
    float t = float(i) / 8.; vec3 r = mix(mix(a, b, t), mix(b, c, t), t), d = r - q, e = p - q;
    float h = clamp(dot(e, d) / dot(d, d), 0., 1.), l = length(e - d * h);
    if (l < best.x) best = vec2(l, (float(i) - 1. + h) / 8.);
    q = r;
  }
  return best;
}
/** The nearer of two things, each with the number of its material. */
vec2 nearer(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

/**
 * A blade of hair or cloth from a over b to c. ax: the way it is broad, w: half its breadth, flat: how many times thinner than broad.
 * n furrows run along it. It starts at a third of its breadth, swells and closes to a point.
 */
float blade(vec3 p, vec3 a, vec3 b, vec3 c, vec3 ax, float w, float flat_, float n, float deep) {
  vec3 mid = (a + b * 2. + c) * .25; float reach = max(length(a - mid), length(c - mid)) + w, away = length(p - mid) - reach; if (away > .5) return away;
  float best = 1e9, t = 0.; vec3 q = a, o = vec3(0), g = vec3(0, 1, 0);
  for (int i = 1; i <= 12; i++) {
    float k = float(i) / 12.; vec3 r = mix(mix(a, b, k), mix(b, c, k), k), d = r - q, e = p - q; float h = clamp(dot(e, d) / dot(d, d), 0., 1.); vec3 v = e - d * h; float l = dot(v, v);
    if (l < best) { best = l; t = (float(i) - 1. + h) / 12.; o = v; g = d; } q = r;
  }
  g = normalize(g); ax = normalize(ax - g * dot(ax, g)); vec3 up = cross(g, ax);
  float W = w * (.42 + 1.5 * t) * (1. - t) * 1.32 + .004, s = dot(o, ax), u = dot(o, up), l = length(o);
  float furrow = abs(fract(s / w * n * .5 + .37 * sin(t * 3.)) - .5) * 2.;
  float f = length(vec2(s, u * flat_)) / max(l, 1e-4);
  return max((l * f - W) / max(f, 1.), l - W) + deep * w * furrow * (1. - t);
}
/** Machined bar from a to b with cut edges; up: the way its height looks, size: half width and half height. */
float bar(vec3 p, vec3 a, vec3 b, vec3 up, vec2 size, float c) {
  vec3 z = b - a; float l = length(z); z /= l; vec3 x = normalize(cross(up, z)), y = cross(z, x), q = p - (a + b) * .5;
  return cham(vec3(dot(q, x), dot(q, y), dot(q, z)), vec3(size, l * .5), c);
}
/** Flat three-cornered plate with ground edges. */
float shard(vec3 p, vec3 a, vec3 b, vec3 c, float thick) {
  vec3 mid = (a + b + c) / 3.; float reach = max(length(a - mid), max(length(b - mid), length(c - mid))), away = length(p - mid) - reach - thick; if (away > .5) return away;
  vec3 n = normalize(cross(b - a, c - a)), q = p - a; float u = dot(q, n);
  float e = max(dot(q, normalize(cross(b - a, n))), max(dot(p - b, normalize(cross(c - b, n))), dot(p - c, normalize(cross(a - c, n)))));
  return max(abs(u) - thick, (e + abs(u) * .9) * .743);
}
/** A bar that narrows: half width and half height s1 at a, s2 at b; up: the way its flat back looks. */
float slab(vec3 p, vec3 a, vec3 b, vec3 up, vec2 s1, vec2 s2, float c) {
  vec3 z = b - a; float l = length(z); z /= l; vec3 x = normalize(cross(up, z)), y = cross(z, x), q = p - a; float t = dot(q, z); vec2 s = mix(s1, s2, clamp(t / l, 0., 1.)), v = abs(vec2(dot(q, x), dot(q, y))) - s;
  float cc = c * min(1., min(s.x, s.y) / .05); return max(max(max(v.x, v.y), (v.x + v.y) * .7071 + cc * .7071), abs(t - l * .5) - l * .5);
}
/**
 * A finger in three planed bones from a along d, bent towards g by the angles c. r: half breadth, tip: breadth of the end against that of the root.
 * x: distance, y: 0 at the first joint, 3 at the tip, z: distance to the plates over the joints.
 */
vec3 digit(vec3 p, vec3 a, vec3 d, vec3 g, vec3 c, vec3 len, float r, float tip) {
  float t = 0., best = 1e9, along = 0., knuckle = 1e9; d = normalize(d); g = normalize(g - d * dot(g, d)); vec3 root = a; float whole = len.x + len.y + len.z;
  if (length(p - a) - whole - r > .4) return vec3(length(p - a) - whole - r, 0., 1e9);
  for (int i = 0; i < 3; i++) {
    float k = float(i), w1 = r * (1. - .13 * k), w2 = i == 2 ? r * tip : r * (1. - .13 * (k + 1.)) * .92; float t0 = t; t += c[i];
    vec3 dir = d * cos(t) + g * sin(t), up = d * sin(t) - g * cos(t), e = a + dir * len[i]; float l = slab(p, a - dir * r * .25, e, up, vec2(w1, w1 * .92), vec2(w2, w2 * .86), r * .42);
    if (l < best) along = k + clamp(dot(p - a, dir) / len[i], 0., 1.); best = smin(best, l, r * .12);
    float m = (t0 + t) * .5; vec3 bend = d * cos(m) + g * sin(m), back = d * sin(m) - g * cos(m);
    knuckle = min(knuckle, slab(p, a - bend * w1 * .85 + back * w1 * .35, a + bend * w1 * .95 + back * w1 * .35, back, vec2(w1 * 1.10, w1 * .82), vec2(w1 * .98, w1 * .70), r * .35)); a = e;
  }
  return vec3(best, along, knuckle);
}
/**
 * Lames that fan out over a dome, one tucked under the other: x plate, y its lower border, z which one. a0: where the first begins, da: how wide one is, both as
 * angles round the z axis; piv: how far inward the fan turns.
 */
vec3 lames(vec3 q, vec3 R, int N, float a0, float da, float piv) {
  float th = atan(q.y, q.x + piv), far = length(q.xy + vec2(piv, 0.)); vec3 r = vec3(1e9, 1e9, 0.);
  for (int i = 0; i < N; i++) {
    float k = float(i), hi = a0 - da * k * (1. - .035 * k), lo = hi - da * 1.12, e = ell(q, R * (1. - .045 * k)); float w = max(th - hi - .30, lo - th) * far * .8;
    float pl = max(abs(e) - .030, w), rim = max(abs(e) - .062, abs(th - lo - .045) * far * .8 - .038);
    if (min(pl, rim) < min(r.x, r.y)) r.z = k; r.x = min(r.x, pl); r.y = min(r.y, rim);
  }
  return r;
}
/** A crystal with two points, l1 up and l2 down. */
float gem(vec3 p, vec3 a, vec3 d, float l1, float l2, float r, float turn) {
  d = normalize(d); vec3 x = normalize(cross(d, vec3(.31, .1, .95))), z = cross(x, d), o = p - a, q = vec3(dot(o, x), dot(o, d), dot(o, z)); q.xz *= rot(turn); vec2 b = abs(q.xz); float hex = max(b.x * .866 + b.y * .5, b.y);
  return max(hex - r, max((q.y - l1) * .42 + hex * .90, (-q.y - l2) * .42 + hex * .90)) * .95;
}
/** A ribbon of hair from a over b to c: two flats that meet in a ridge, w half its breadth, h how high the ridge stands. ax: the way it is broad. It ends in a point. */
float ribbon(vec3 p, vec3 a, vec3 b, vec3 c, vec3 ax, float w, float h) {
  vec3 mid = (a + b * 2. + c) * .25; float reach = max(length(a - mid), length(c - mid)) + w, away = length(p - mid) - reach; if (away > .4) return away;
  float best = 1e9, t = 0.; vec3 q = a, o = vec3(0), g = vec3(0, 1, 0);
  for (int i = 1; i <= 12; i++) { float k = float(i) / 12.; vec3 r = mix(mix(a, b, k), mix(b, c, k), k), d = r - q, e = p - q; float f = clamp(dot(e, d) / dot(d, d), 0., 1.); vec3 v = e - d * f; float l = dot(v, v); if (l < best) { best = l; t = (float(i) - 1. + f) / 12.; o = v; g = d; } q = r; }
  g = normalize(g); ax = normalize(ax - g * dot(ax, g)); float s = abs(dot(o, ax)), u = abs(dot(o, cross(g, ax))), W = w * min(1., 1.8 * t + .55) * pow(max(1. - t, 0.), .62) + .004, H = h * (1. - .55 * t) * min(1., W / w * 1.6);
  return max((s / W + u / H - 1.) / length(vec2(1. / W, 1. / H)), abs(dot(o, g)) - .01) * .9;
}
