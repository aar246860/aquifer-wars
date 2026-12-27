Face who() { return Face(1., 1., 1., 1., 1., 1., vec3(0)); }
vec2 map(vec3 p) { Face f = who(); vec2 r = face(p, f); return nearer(r, vec2(throat(p), 1.)); }
void stuff(float m, vec3 p, vec3 n, inout vec3 c, inout float gloss, inout float metal, inout vec3 glow) { float k; if (m > 1.5 && m < 2.5) c = ball(p, vec3(-3., .3, 6.), vec3(.2,.5,.55), k); else c = m > 7. ? vec3(.5,.3,.26) : vec3(.62,.5,.42); }
