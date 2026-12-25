
// Behind the scenes of the endings: light, reflections, and the picture itself.
vec3 lit(vec3 o, vec3 d, float t, float id) {
  Place k = place(); vec3 p = o + d * t, n = normal(p, .0011 * t + .001), v = -d; Stuff s = Stuff(vec3(.1), vec3(0), 0., .8);
  matter(id, p, n, t, s);
  float ao = occlusion(p, n); vec3 c = vec3(0), f0 = mix(vec3(.04), s.base, s.metal), flat_ = s.base * (1. - s.metal);
  for (int i = 0; i < 4; i++) {
    vec3 l = k.sun, tone = k.tone; float q = 1.;
    if (i > 0) { l = k.lampAt[i - 1] - p; q = length(l); l /= q; tone = k.lamp[i - 1] / (q * q + .6); }
    float nl = max(dot(n, l), 0.); if (nl <= 0.) continue;
    float sh = i == 0 ? shadow(p + n * .03, l, 26.) : 1.;
    vec3 m = normalize(l + v); float nh = max(dot(n, m), 0.), a = s.rough * s.rough, w = nh * nh * (a * a - 1.) + 1., spec = a * a / (PI * w * w) * .25 / max(.15, mix(max(dot(n, v), 0.), 1., .4));
    c += (flat_ / PI + (f0 + (1. - f0) * pow(1. - max(dot(m, v), 0.), 5.)) * min(spec, 12.)) * tone * nl * sh;
  }
  float fr = pow(1. - max(dot(n, v), 0.), 5.); vec3 r = reflect(d, n);
  if (id != 10.) c += skyward(vec3(r.x, abs(r.y), r.z)) * mix(f0, vec3(1), fr * (1. - s.rough)) * (s.metal > .5 ? 1.1 : .5) * ao;
  c += flat_ * mix(k.below, k.above, n.y * .5 + .5) * ao;
  return c * mix(.35, 1., ao) + s.glow;
}
vec2 march(vec3 o, vec3 d, float far) { float t = .5; vec2 h = vec2(0); for (int i = 0; i < 380; i++) { h = map(o + d * t); if (h.x < .0006 * t || t > far) break; t += h.x * .9; } return vec2(t, h.y); }

void main() {
  Place k = place(); vec2 uv = (gl_FragCoord.xy + origin - .5 * size) / size.y;
  vec3 o = k.eye, f = normalize(k.at - o), r = normalize(cross(vec3(0, 1, 0), f)), u = cross(f, r), d = normalize(f * k.zoom + r * uv.x + u * uv.y), c;
  vec2 h = march(o, d, k.far); float t = h.x;
  if (t > k.far) c = skyward(d);
  else {
    c = lit(o, d, t, h.y);
    if (h.y == 10.) {
      // Water and polished floors show the place upside down.
      vec3 p = o + d * t; float rough = won > .5 ? .018 : .05; vec3 n = normalize(vec3((noise(p * vec3(2.4, 1., 1.)) - .5) * rough, 1., (noise(p * vec3(2.4, 1., 1.) + 7.) - .5) * rough)), q = reflect(d, n), from = p + n * .02 - q * .45;
      vec2 m = march(from, q, 60.); c += (m.x > 60. ? skyward(q) : lit(from, q, m.x, m.y)) * mix(.3, .95, pow(1. - max(dot(n, -d), 0.), 3.));
    }
  }
  c = air(c, o, d, min(t, k.far));
  c = c * 1.1; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  color = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}
