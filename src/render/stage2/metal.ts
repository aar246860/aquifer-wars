/**
 * Worn metal and wet stone: what buildings and armour are made of, beyond one number for "metal".
 * Three levels, see `metalLevel` in `quality.ts`: 0 is the picture as it was, 1 guesses the roughness from what the atlases hold already,
 * 2 reads it from a fifth picture (`_mask`: roughness, openness to the sky, edges rubbed bright) and adds clouds in the metal and wet banks.
 * No pass and no target is added. The roughness travels in the third part of the direction, below one half, where a direction that is seen
 * from above never comes; whoever does not write it (ground, heroes, holograms, whatever is see-through) is lit as before.
 */

/** For programs that write things: `u` is the place in the atlas, or the finish is guessed. */
export const DRESS = `uniform mediump sampler2DArray R; uniform float metalOn;
/** Brighter, and still of the same color. */
vec3 lifted(vec3 c, float k) { return c * min(k, .84 / max(max(c.r, max(c.g, c.b)), .001)); }
/** Dull where nothing better is known: paint and stone more than metal, rubbed places less. */
vec3 guessed(float metal, vec3 c) { return vec3(clamp(mix(.84, .47, metal) - (dot(c, vec3(.3, .59, .11)) - .25) * .22 * metal, .3, .9), 1., 0.); }
/** k: roughness, how open it lies, how much its edge is rubbed. */
void dress(vec3 k, inout vec3 c, inout float metal, inout float third) {
  float cave = 1. - k.g, rubbed = smoothstep(.22, .80, k.b) * (.35 + .65 * metal), soaked = smoothstep(.50, .28, k.r) * smoothstep(.22, .08, metal);
  // Corners keep dirt and lose their shine; rubbed edges show the bare metal; wet stone is darker than dry.
  c *= (1. - .55 * cave * (.45 + .55 * metal)) * (1. + .95 * (.54 - k.r) * (.2 + .8 * metal)) * mix(1., .70, metal); c = mix(c, max(c, lifted(c, 2.5)), rubbed * .92); c *= 1. - .42 * soaked;
  metal = min(1., metal + .35 * rubbed); third = clamp(mix(k.r, .95, smoothstep(.25, .95, cave) * .8) - .05 * rubbed, .18, .96) * .5;
}
`;

/** For the light: three tones of sun as with a broad brush, a highlight as wide as the surface is dull, and a sky of three strokes in it. */
export const SHEEN = `uniform float metalOn;
/** Brighter, and still of the same color: no part of it runs against white before the others. */
vec3 lit(vec3 c, float k) { float top = max(c.r, max(c.g, c.b)); return c * min(k, .86 / max(top, .001)) * mix(vec3(1.), c / max(top, .001), .85); }
struct Finish { vec3 body, bare; float rough, shine, top, warm; };
Finish finishOf(vec3 c, float m, float third) {
  Finish f; f.rough = third * 2.; float a = f.rough * f.rough; a *= a;
  // Metal shows its colour in what it mirrors, paint and stone in what they scatter.
  f.body = c * (1. - .66 * m); f.bare = mix(vec3(.05), lit(c, 2.1), m) + .20 * smoothstep(.15, .40, m) * (1. - m) * (1. - f.rough); f.shine = clamp(2. / a - 2., 3., 90.); f.top = min((f.shine + 2.) * .125, 7.) * (.25 * f.rough + .25); f.warm = smoothstep(.04, .22, c.r - c.b) * m; return f;
}
/** Never whiter than a brush would set it. */
float held(float v) { return v / (1. + .34 * v); }
/** Flat tone, half tone, light: with edges, but not without the slope between them. */
float toned(float d) { return mix(max(d, 0.), .30 * smoothstep(.02, .15, d) + .34 * smoothstep(.34, .47, d) + .36 * smoothstep(.68, .80, d), .55); }
vec3 glint(Finish f, vec3 n, vec3 l, vec3 k, vec3 eye) { float d = dot(n, l); return k * (f.body * max(d, 0.) + f.bare * held(pow(max(dot(n, normalize(l + eye)), 0.), f.shine) * f.top) * smoothstep(.0, .12, d)); }
vec3 sunlit(Finish f, vec3 n, vec3 l, vec3 k, vec3 eye) { float d = dot(n, l); return k * (f.body * toned(d) + f.bare * held(pow(max(dot(n, normalize(l + eye)), 0.), f.shine) * f.top) * smoothstep(.0, .12, d)); }
/** What stands in the metal: dark ground, a warm strip over the horizon where the sun goes down, and the evening sky. The duller, the softer. \`cloud\`: 0-1. */
vec3 mirrored(Finish f, vec3 n, vec3 eye, vec3 sky, float cloud) {
  vec3 r = reflect(-eye, n); float w = mix(.08, .80, f.rough), up = smoothstep(.02 - w, .20 + w, r.z), low = (r.z - .24) / (.10 + .38 * f.rough), strip = exp(-low * low) * smoothstep(-.9, 1., -r.x) * (1. - smoothstep(.72, .97, n.z)), away = 1. - max(dot(n, eye), 0.), edge = away * away; edge *= edge * away;
  vec3 seen = mix(vec3(.046, .038, .036), mix(vec3(.38, .50, .66), sky * 1.3, .4) * mix(.45, 1.75, cloud) * mix(vec3(1.), vec3(.98, .84, .62), f.warm), up) + vec3(1.05, .66, .32) * strip * .72;
  vec3 back = f.bare + (max(vec3(1. - f.rough) * mix(vec3(1.), vec3(1., .78, .46), f.warm), f.bare) - f.bare) * edge;
  // Old brass takes on the color of the water on the side that looks away from the sun.
  return seen * back + vec3(.004, .085, .078) * f.warm * smoothstep(.15, .85, dot(n, vec3(.66, .42, .62))) * (1. - .6 * f.rough);
}
`;

/** Bank of a channel, for the ground: p px of the world, w px from the shore (below zero on land). Gives how wet it is, 0-1. */
export const BANK = `uniform float metalOn;
float soakedBank(float w, vec4 g, float z) { float far = 13. + 5. * g.r; return smoothstep(-far, -far * .15, w) * step(w, 0.) * (.72 + .28 * g.g) * smoothstep(26., 10., z); }
`;
