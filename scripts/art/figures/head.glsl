// A head in planes, as it is taught to painters: forehead, temple, cheekbone, hollow, jaw. Eyes at y = 0, chin at -1.15.
vec3 EYE = vec3(.305, -.015, .60);
struct Face { float jaw, brow, cheek, age, lid, frown; vec3 gaze; };
float skull(vec3 q, Face f) {
  vec3 p = q; float ax = abs(p.x); p.x = ax;
  float d = smax(cut(p, vec3(0, .55, .80), vec3(0, .26, 1)), cut(p, vec3(.40, .5, .72), vec3(.62, .16, .8)), .03);
  d = smax(d, cut(p, vec3(.635, .3, .2), vec3(1, .1, .14)), .05);
  d = smax(d, cut(p, vec3(.30, -.25, .745), vec3(.42, -.1, 1)), .04);
  d = smax(d, cut(p, vec3(0, -.7, .80), vec3(.12, .06, 1)), .05);
  d = smax(d, cut(p, vec3(.60 * f.jaw, -.40, .2), vec3(1, -.30, .22)), .04);
  d = smax(d, cut(p, vec3(.44 * f.jaw, -.66, .54), vec3(.9, -.24, .72)), .03);
  d = smax(d, cut(p, vec3(.38 * f.jaw, -.90, .30), vec3(.34, -.82, -.44)), .03);
  d = smax(d, cut(p, vec3(0, -1.16, .5), vec3(0, -1, .12)), .05);
  d = smax(d, cut(p, vec3(0, 0, -.35), vec3(0, 0, -1)), .1);
  d = smax(d, cut(p, vec3(0, .74, .72), vec3(.18, .85, 1)), .10);
  d = smax(d, p.y - .95, .3);
  d = smin(d, ell(p - vec3(0, .32, -.16), vec3(.70, .84, .93)), .12);
  // Chin: a cut stone of its own.
  d = smin(d, box(p - vec3(0, -1.02, .66), vec3(.19 * f.jaw, .13, .17), .07), .09);
  return d;
}
/** x: distance, y: what it is: 1 skin, 2 eye, 8 lips. */
vec2 face(vec3 q, Face f) {
  if (length(q - vec3(0, -.05, 0)) > 1.9) return vec2(length(q - vec3(0, -.05, 0)) - 1.55, 1.);
  float d = skull(q, f), side = sign(q.x); vec3 p = vec3(abs(q.x), q.yz);
  // Cheekbone: a beam from beside the nose to the ear.
  d = smin(d, cone(p, vec3(.40, -.24, .615), vec3(.61, -.09, .16), .115 * f.cheek, .075), .16);
  // Hollow under it.
  d = smax(d, -ell(p - vec3(.63, -.50, .52), vec3(.16, .24, .20) * f.age), .12);
  d = smin(d, ell(p - vec3(0, -.68, .575), vec3(.34, .30, .31)), .10);
  vec3 b = p; b.y -= -.035 * f.frown + .14 * smoothstep(.0, .45, p.x) * f.frown * .6 - .16 * sq(max(p.x - .4, 0.) * 2.);
  float ridge = cone(b, vec3(.06, .20, .80), vec3(.53, .235, .555), .085 * f.brow, .07 * f.brow);
  d = smin(d, ridge, .13);
  // Sockets, then the shelf of the brow over them, drawn down to the middle.
  d = smax(d, -ell(p - vec3(.315, -.035, .87), vec3(.225, .130, .21)), .045);
  d = smin(d, ell(p - vec3(0, .17, .79), vec3(.10, .12, .09)), .06);
  // Nose: a wedge of four planes with small wings.
  float n = cut(p, vec3(0, -.10, 1.0), vec3(0, .50, .86));
  n = smax(n, cut(p, vec3(0, -.35, 1.155), vec3(0, -.25, 1)), .03);
  n = smax(n, cut(p, vec3(.052, -.02, .92), vec3(.88, .20, .40)), .02);
  n = smax(n, cut(p, vec3(0, -.425, .98), vec3(0, -1, .30)), .03);
  n = smax(n, -(p.z - .5), .02); n = smax(n, p.y - .22, .05);
  float hump = ell(p - vec3(0, .02, .915), vec3(.055, .12, .06));
  n = smin(n, hump, .05);
  n = smin(n, ell(p - vec3(.108, -.365, .90), vec3(.052, .062, .10)), .035);
  d = smin(d, n, .045);
  d = smax(d, -ell(p - vec3(.062, -.437, .97), vec3(.030, .024, .055)), .015);
  // Fold from the wing of the nose to the corner of the mouth.
  float fold = cone(p, vec3(.17, -.36, .86), vec3(.285, -.66, .76), .012, .02);
  d = smax(d, -(fold - .008 * f.age), .05);
  // Mouth: closed, firm, corners a little down.
  float line = p.y + .665 + .06 * p.x * p.x * 3. - .012 * cos(p.x * 22.) * smoothstep(.2, 0., p.x);
  float up = max(cone(vec3(p.x, line, p.z), vec3(0, .036, .872), vec3(.225, .006, .812), .046, .018), -line), low = max(cone(vec3(p.x, line, p.z), vec3(0, -.046, .855), vec3(.205, -.014, .808), .056, .022), line);
  float lips = min(up, low);
  d = smax(d, -(length(vec2(line, max(p.x - .20, 0.))) - .010 * smoothstep(.25, .12, p.x)) , .03);
  d = smax(d, -ell(p - vec3(0, -.835, .90), vec3(.16, .045, .07)), .05);
  vec2 r = vec2(d, 1.);
  float l2 = smin(d, lips, .02); r = vec2(l2, lips < d + .010 ? 8. : 1.);
  // Ear: a leaf with a rim.
  vec3 e = p - vec3(.70, -.06, -.02); e.xz *= rot(.35); e.yz *= rot(-.18);
  float ear = smax(ell(e, vec3(.055, .25, .15)), -ell(e - vec3(.05, .02, .02), vec3(.045, .17, .085)), .02);
  r.x = smin(r.x, ear, .03);
  // Lids: a shell round the ball, open between two arcs.
  vec3 o = p - EYE; float w = o.x + .01;
  float hi = .052 * f.lid - 1.7 * w * w + .10 * w - max(-w - .05, 0.) * .6, lo = -.078 + 1.75 * w * w + .06 * w;
  float shell = max(length(o) - .181, -max(max(o.y - hi, lo - o.y), -(o.z)));
  float fat = max(length(o - vec3(0, .012, .0)) - .197, hi + .030 - o.y);
  shell = min(shell, max(fat, -o.z));
  r.x = smin(r.x, shell, .022);
  float ball = length(o) - .170;
  if (ball < r.x) r = vec2(ball, 2.);
  return r;
}
/** Colour of the ball of an eye: white, iris with a dark rim, pupil. t: the point looked at. */
vec3 ball(vec3 p, vec3 target, vec3 iris, out float core) {
  vec3 c = vec3(sign(p.x) * EYE.x, EYE.yz), n = normalize(p - c), g = normalize(target - c); float a = acos(clamp(dot(n, g), -1., 1.));
  core = smoothstep(.50, .46, a);
  vec3 w = vec3(.74, .72, .70), k = mix(iris * 1.35, iris * .5, smoothstep(.22, .46, a));
  k = mix(k, vec3(.012), smoothstep(.40, .47, a)); k = mix(vec3(.008), k, smoothstep(.17, .20, a));
  return mix(w, k, core);
}
float throat(vec3 q) {
  vec3 p = vec3(abs(q.x), q.yz);
  float d = cone(p, vec3(0, -.60, -.18), vec3(0, -2.2, -.42), .43, .50);
  d = smin(d, cone(p, vec3(.52, -.45, -.12), vec3(.09, -1.75, .10), .085, .065), .12);
  return smin(d, ell(p - vec3(0, -1.32, .24), vec3(.10, .16, .09)), .10);
}

/** A finger of three bones from a, first along d, bent towards g by the angles c. x: distance, y: 0 at the first joint, 3 at the tip. */
vec2 finger(vec3 p, vec3 a, vec3 d, vec3 g, vec3 c, vec3 len, float r) {
  vec2 best = vec2(1e9, 0.); float t = 0.; d = normalize(d); g = normalize(g - d * dot(g, d));
  for (int i = 0; i < 3; i++) {
    t += c[i]; vec3 e = a + (d * cos(t) + g * sin(t)) * len[i], v = e - a, q = p - a; float h = clamp(dot(q, v) / dot(v, v), 0., 1.);
    float w = r * (1. - .13 * (float(i) + h)) * (1. - .16 * sin(h * PI)), l = length(q - v * h) - w;
    if (l < best.x) best = vec2(smin(l, best.x, .012), float(i) + h);
    a = e;
  }
  return best;
}

/** One lock of hair: starts w wide, swells, ends in a point; f: how flat, seen along z. */
float lock_(vec3 p, vec3 a, vec3 b, vec3 c, float w) { vec2 r = rod(p, a, b, c); return r.x - w * (.30 + 1.1 * r.y) * (1. - r.y) * 1.75; }
