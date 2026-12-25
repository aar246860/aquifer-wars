
// Before the scenes of the endings of three sides; tail.glsl stands behind them. (The numerics carry all of it in their own file.)
// won 1: the side has won. won 0: the same place after it has lost.
uniform float won;
struct Stuff { vec3 base, glow; float metal, rough; };
/** Where the camera stands and looks, how close, the sun, three lamps, and the light from above and below. */
struct Place { vec3 eye, at; float zoom; vec3 sun, tone; vec3 lampAt[3], lamp[3]; vec3 above, below; float far; };
vec2 map(vec3 p);
vec3 skyward(vec3 d);
void matter(float id, vec3 p, inout vec3 n, float t, inout Stuff s);
vec3 air(vec3 c, vec3 o, vec3 d, float t);
Place place();
vec3 normal(vec3 p, float e) { vec2 k = vec2(1, -1) * e; return normalize(k.xyy * map(p + k.xyy).x + k.yyx * map(p + k.yyx).x + k.yxy * map(p + k.yxy).x + k.xxx * map(p + k.xxx).x); }
float occlusion(vec3 p, vec3 n) { float o = 0., w = 1.; for (int i = 1; i < 6; i++) { float h = .09 * float(i * i) * .6; o += (h - map(p + n * h).x) * w; w *= .62; } return clamp(1. - o, 0., 1.); }
float shadow(vec3 p, vec3 l, float far) { float t = .08, s = 1.; for (int i = 0; i < 90; i++) { float d = map(p + l * t).x; s = min(s, 10. * d / t); t += clamp(d * .5, .04, .8); if (s < .01 || t > far) break; } return clamp(s, 0., 1.); }
float halo(vec3 o, vec3 d, vec3 c, float t) { vec3 q = c - o; float b = dot(q, d), k = sqrt(max(dot(q, q) - b * b, .5)); return (atan((t - b) / k) + atan(b / k)) / k; }
/** A six-sided column along y, r wide and h high, with a slanted point `tip` high. */
float hexagon(vec3 p, float r, float h, float tip) { vec2 q = abs(p.xz); float w = max(q.x, q.x * .5 + q.y * .866); return max(max(w - r, (w - r) * .6 + (p.y - h + tip + .3 * p.x) * .6), -p.y); }
