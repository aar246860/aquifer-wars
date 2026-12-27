// A head in planes, as it is taught to painters: forehead, temple, cheekbone, hollow, jaw. Eyes at y = 0, chin at -1.15.
vec3 EYE = vec3(.305, -.015, .60);
/** last: how far the nose comes down, how far the mouth lies back, how low the brows sit. */
struct Face { float jaw, brow, cheek, age, lid, frown; vec3 gaze, last; };
/** Each figure says who it is. */
Face who();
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
/** The edge of the upper lid, from the inner corner over its highest place to the outer: two straight cuts. */
float lidline(float w, float lid) { return min(-.040 + .46 * (w + .16), .012 - .34 * (w - .15)) - .045 * (1. - lid); }
/** x: distance, y: what it is: 1 skin, 2 eye, 8 lips. */
vec2 face(vec3 q, Face f) {
  if (length(q - vec3(0, -.05, 0)) > 1.9) return vec2(length(q - vec3(0, -.05, 0)) - 1.55, 1.);
  float d = skull(q, f), side = sign(q.x); vec3 p = vec3(abs(q.x), q.yz);
  // Cheekbone: a planed beam from beside the nose to the ear. Under it one flat falls to the corner of the mouth, another to the jaw.
  d = smin(d, slab(p, vec3(.30, -.235, .735), vec3(.665, -.075, .12), vec3(.5, .6, .6), vec2(.085, .070 * f.cheek), vec2(.07, .06), .03), .05);
  d = smin(d, ell(p - vec3(0, -.68, .575 - f.last.y), vec3(.34, .30, .31)), .06);
  d = smax(d, cut(p, vec3(.645, -.20, .36), vec3(.80, -.14 - .06 * f.age, .36)), .025);
  d = smax(d, cut(p, vec3(.33, -.52, .70), vec3(.62, .10, .78)), .025);
  vec3 b = p; b.y -= -.035 * f.frown + .14 * smoothstep(.0, .45, p.x) * f.frown * .6 - .16 * sq(max(p.x - .4, 0.) * 2.);
  // A beam with a front and an under side that meet in an edge, so that the brow throws a straight shadow.
  float ridge = slab(b, vec3(.0, .165, .79), vec3(.63, .20, .34), vec3(0, 1, .25), vec2(.085, .062) * f.brow, vec2(.10, .07) * f.brow, .025);
  d = smin(d, ridge, .09);
  // Sockets, then the shelf of the brow over them, drawn down to the middle.
  vec3 k = p - vec3(.325, -.030, .87); k.xz *= rot(-.35); d = smax(d, -cham(k, vec3(.215, .118, .20), .07), .03);
  // The temple closes the outer end of the brow.
  d = smin(d, ell(p - vec3(.490, .11, .545), vec3(.12, .15, .11)), .14);
  d = smin(d, ell(p - vec3(0, .17, .79), vec3(.10, .12, .09)), .06);
  // Nose: a wedge of four planes with small wings.
  float dn = f.last.x, n = cut(p, vec3(0, -.10, 1.0), vec3(0, .50, .86));
  n = smax(n, cut(p, vec3(0, -.35, 1.155), vec3(0, -.25, 1)), .03);
  n = smax(n, cut(p, vec3(.052, -.02, .92), vec3(.88, .20, .40)), .02);
  n = smax(n, cut(p, vec3(0, -.425 - dn, .98), vec3(0, -1, .30)), .03);
  n = smax(n, -(p.z - .5), .02); n = smax(n, p.y - .22, .05);
  float hump = ell(p - vec3(0, .02, .915), vec3(.055, .12, .06));
  n = smin(n, hump, .05);
  n = smin(n, ell(p - vec3(.108 - .4 * dn, -.365 - dn, .90), vec3(.052, .062, .10)), .035);
  d = smin(d, n, .045);
  d = smax(d, -ell(p - vec3(.062, -.437 - dn, .97), vec3(.030, .024, .055) * (dn > .02 ? .5 : 1.)), .015);
  // Fold from the wing of the nose to the corner of the mouth.
  float fold = cone(p, vec3(.17, -.36, .86), vec3(.285, -.66, .76), .012, .02);
  d = smax(d, -(fold - .008 * f.age), .05);
  // Mouth: closed, firm, corners a little down.
  // Two flats that meet in one line: the upper looks down, the lower up.
  float line = p.y + .662 + .10 * max(p.x - .04, 0.), reach = p.x - .165;
  float up = max(max(cut(p, vec3(0, -.655, .914 - f.last.y - .38 * p.x), vec3(0, -.30, 1)), -line), max(line - .052 + .22 * max(p.x - .035, 0.) + .10 * max(.035 - p.x, 0.), reach)), low = max(max(cut(p, vec3(0, -.668, .904 - f.last.y - .38 * p.x), vec3(0, .12, 1)), line), max(-line - .066 + .30 * max(p.x - .06, 0.), reach));
  up = max(up, .7 - p.z); low = max(low, .7 - p.z); float lips = min(up, low);
  d = smax(d, -(length(vec2(line, max(p.x - .15, 0.))) - .009) , .012);
  d = smax(d, -ell(p - vec3(0, -.835, .905), vec3(.13, .035, .055)), .06);
  vec2 r = vec2(d, 1.);
  float l2 = smin(d, lips, .02); r = vec2(l2, lips < d + .010 ? 8. : 1.);
  // Ear: a leaf with a rim.
  vec3 e = p - vec3(.70, -.06, -.02); e.xz *= rot(.35); e.yz *= rot(-.18);
  float ear = smax(ell(e, vec3(.055, .25, .15)), -ell(e - vec3(.05, .02, .02), vec3(.045, .17, .085)), .02);
  r.x = smin(r.x, ear, .03);
  // Lids: a shell round the ball, open between two arcs.
  vec3 o = p - EYE; float w = o.x + .01;
  float hi = lidline(w, f.lid), lo = max(-.052 - .16 * (w + .16), -.080 + .75 * (w - .05));
  float shell = max(length(o) - .181, -max(max(o.y - hi, lo - o.y), -(o.z)));
  float fat = max(max(length(o - vec3(0, .008, .0)) - .190, hi + .022 - o.y), cut(o, vec3(0, .06, .176), vec3(.10, .75, 1)));
  shell = min(shell, max(fat, -o.z));
  // Two flats lead to the opening: one falls from the brow to the lashes, one rises from the cheek.
  // Toward their borders both sink into the skull.
  float bow = (w > 0. ? .25 : .60) * w + 1.8 * sq(w) + 1.5 * max(w - .13, 0.), over = max(smax(o.z - .186 - .05 * o.y + bow, max(o.y - .27, abs(w) - .26), .12), hi - o.y), below = max(smax(o.z - .176 - .26 * o.y + bow, max(-.23 - o.y, abs(w) - .26), .12), o.y - lo);
  shell = min(shell, min(max(over, -o.z), max(below, -o.z)));
  r.x = smin(r.x, shell, .045);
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
  // The lid throws a hard shadow over the upper third.
  Face f = who(); float x = (p.x - c.x) * sign(p.x) + .01, edge = lidline(x, f.lid) - .034 - (p.y - c.y); w = mix(w, k, core) * mix(.30, 1., smoothstep(-.003, .003, edge));
  return w;
}
/** The light in an eye: one cut corner of a window, on the side of the lamp (f.gaze.x: which side, f.gaze.y: how bright). */
float spark(vec3 p, vec3 target) {
  Face f = who(); vec3 c = vec3(sign(p.x) * EYE.x, EYE.yz), n = normalize(p - c), g = normalize(target - c); vec2 v = vec2(n.x - g.x - f.gaze.x * .17, n.y - g.y - .13);
  return f.gaze.y * smoothstep(.012, -.004, max(abs(v.x + .35 * v.y) - .070, abs(v.y - .12 * v.x) - .050));
}
/** The plane under the cheekbone, as a painter sets it down: straight from the ear to the corner of the mouth. */
float hollow(vec3 h) {
  vec2 p = vec2(abs(h.x), h.y);
  float e = max(dot(p - vec2(.63, -.13), vec2(-.54, .843)), max(dot(p - vec2(.27, -.36), vec2(-.99, -.12)), dot(p - vec2(.31, -.68), vec2(.48, -.875))));
  return smoothstep(.006, -.006, e) * step(.15, h.z);
}
/** Where the lips meet: a cut, deeper in the corners. */
float mouthline(vec3 h) { float x = abs(h.x), y = h.y + .662 + .10 * max(x - .04, 0.); return smoothstep(.004, -.003, max(abs(y) - .0075 - .012 * smoothstep(.12, .18, x), x - .20)) * step(.4, h.z); }
/** An eyebrow set down in one stroke: a wedge, broad at the nose, that rises and breaks. */
float browstroke(vec3 h, float thick) {
  float x = abs(h.x), low = (x < .42 ? .118 + .26 * (x - .10) : .201 - .30 * (x - .42)) - who().last.z, w = thick * min(1., (x - .055) * 14.) * (1. - smoothstep(.30, .62, x) * .85);
  return smoothstep(.006, -.006, max(max(low - h.y, h.y - low - w), max(.06 - x, x - .60))) * step(.2, h.z);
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
