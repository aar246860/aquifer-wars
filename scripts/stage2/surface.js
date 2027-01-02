// One material for everything: writes colour, normal, light of its own and place into four float targets. The fourth part of the colour is one plus the roughness, zero where nothing is.
import * as THREE from 'three';

/** Shared by all: undoes the turn of the model, so that patterns stay where they are on it. */
export const unturn = { value: new THREE.Matrix4() };
const PATTERN = Object.fromEntries(['', 'contour', 'panel', 'hazard', 'cells', 'column', 'swirl', 'slices', 'screen', 'jobs', 'raster', 'streams', 'points', 'tokens', 'layers', 'jacobian', 'crystal', 'corrugated', 'rock', 'grille', 'wood'].map((n, i) => [n, i]));

export function surface({ color, metal = 0, emit = '#000000', glow = 1, wear = null, grime = 0, rough = 0.85 - 0.45 * metal, pattern = '', phase = 0, from = 0, span = 1, double = false, glass = 1, hold = false }) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: double ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { unturn, color: { value: new THREE.Color(color) }, emit: { value: new THREE.Color(emit).multiplyScalar(glow) }, metal: { value: metal }, wear: { value: wear ? 1 : 0 }, grime: { value: grime }, rough: { value: rough }, pattern: { value: PATTERN[pattern] ?? 0 }, phase: { value: phase }, column: { value: new THREE.Vector2(from, span) }, glass: { value: glass }, hold: { value: hold ? 1 : 0 } },
    vertexShader: `uniform mat4 unturn; out vec3 vPos, vNormal, vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vPos = w.xyz; vAt = (unturn * w).xyz; vNormal = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; in vec3 vPos, vNormal, vAt;
      uniform vec3 color, emit; uniform float metal, wear, grime, rough, phase, glass, hold; uniform int pattern; uniform vec2 column;
      layout(location=0) out vec4 oColor; layout(location=1) out vec4 oNormal; layout(location=2) out vec4 oEmit; layout(location=3) out vec4 oPos;
      const vec3 EYE = vec3(0., -.5736, .8192);
      float line(float v, float w) { float d = abs(fract(v) - .5); return smoothstep(.5 - w, .5 - w * .35, d); }
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21) + .137); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vnoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float r = 0.; for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2), q = i + o; vec3 w = mix(1. - f, f, o); r += hash(q.xy + q.z * 17.3) * w.x * w.y * w.z; } return r; }
      void main() {
        // See-through: only some of the samples of a pixel are covered.
        if (glass < 1.) { ivec2 b = ivec2(gl_FragCoord.xy) & 3; float t = float((((b.x ^ b.y) & 1) << 3 | (b.y & 1) << 2 | (((b.x ^ b.y) >> 1) & 1) << 1 | (b.y >> 1) & 1)) / 16.; if (t >= glass) discard; }
        if (hold > .5) { oColor = oNormal = oEmit = oPos = vec4(0.); return; }
        vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.), c = color, e = emit; float m = metal, h = 0., dull = rough; vec3 p = vAt;
        vec3 flatN = normalize(cross(dFdx(p), dFdy(p))); bool top = abs(flatN.z) > .7;
        // Place on the face: seen from above, or along the wall and up.
        vec2 q = top ? p.xy : vec2(dot(p.xy, normalize(vec2(-flatN.y, flatN.x) + 1e-5)), p.z);
        if (pattern == 1 && top) { float r = length(p.xy * vec2(1., 1.18)); float g = line(log(max(r, 1.)) * 5.2 + .5, .07) * step(column.x > 0. ? column.x : 46., r) + line(p.x / 29.5, .012) + line(p.y / 28.7, .012); h = -g * .5; c *= 1. - .55 * min(g, 1.); dull += .12 * min(g, 1.); }
        if (pattern == 2) { float g = top ? line(p.x / 8.2 + .2, .05) + line(p.y / 9.4 + .5, .045) : line((p.x + p.y) / 7.6, .05) + line(p.z / 5.4 + .3, .06); g = min(g, 1.); h = -g * .5; c *= 1. - .6 * g; vec2 id = floor(q / vec2(8.2, 9.4) + .5); c *= .9 + .2 * hash(id + 3.); dull += .30 * g + .36 * (hash(id + 11.) - .5); }
        if (pattern == 3) { float s = smoothstep(.46, .5, abs(fract((p.x + p.y + p.z) * .2) - .5) * 2.); c = mix(vec3(.022, .024, .027), c, s); m = mix(.2, m, s); dull += .10 * (1. - s); }
        if (pattern == 4) { vec2 k = fract(p.xy / 3.4 + .5) - .5, id = floor(p.xy / 3.4 + .5); float v = .72 + .28 * sin(id.x * 2.1 + id.y * 1.3); e *= v * (1.15 - dot(k, k) * 1.6); }
        if (pattern == 5) { float t = clamp((p.z - column.x) / column.y, 0., 1.); e *= .35 + .9 * t * t + .5 * pow(1. - abs(n.z), 1.) * step(.55, n.y * -.35 + n.x * -.6 + .35); }
        if (pattern == 6) { float r = length(p.xy), a = atan(p.y, p.x) / 6.2831853 * 3. + log(r) * 1.5 + phase, s = abs(fract(a) - .5) * 2.; float w = smoothstep(.35, .95, s), ring = line(log(r) * 3.2, .1); e *= .05 + w * w * .62 + ring * .16 + .5 * smoothstep(9., 3., r); h = w * .8; }
        if (pattern == 7) { float b = smoothstep(.28, .4, abs(fract(p.z / 5.) - .5) * 2.); e *= .12 + b * (.55 + .45 * sin(p.z * .9 + phase)); }
        if (pattern == 8) { vec2 k = q / vec2(3.4, 3.); vec2 id = floor(k); k = fract(k); float on = step(.16, k.x) * step(.2, k.y), v = hash(id + vec2(phase * 5. + 17., 3.)); float curve = smoothstep(.9, .2, abs(q.y - column.x - column.y * (.5 + .28 * sin(q.x * .32 + phase * 1.3) + .12 * sin(q.x * .9)))); e *= on * (.12 + .4 * step(.7, v)) + curve * 1.1; }
        if (pattern == 9) { vec2 k = q / vec2(2.6, 3.4), id = floor(k); k = fract(k); float on = step(.24, k.x) * step(.34, k.y), done = fract(hash(vec2(id.y, 5.)) + phase * (.1 + .08 * mod(id.y, 3.))); float along = fract(q.x / 14. + .5); e *= on * (along < done ? 1. : .09); }
        if (pattern == 10 && top) { vec2 k = abs(p.xy - floor(p.xy / 14. + .5) * 14.); float a = smoothstep(1., .5, min(k.x, k.y)), b = smoothstep(1.5, .8, min(abs(p.x), abs(p.y))); c = mix(mix(c, vec3(.55, .6, .64), a * .8), vec3(.8, .24, .03), b); h = -a * .2; float s = line((p.x + p.y) / 3.2, .1) * .3; c *= 1. - s * (1. - max(a, b)) * .5; }
        if (pattern == 11) { float psi = p.x / (.5 + pow(p.y / 42., 2.) * .9), l = smoothstep(.55, .95, abs(fract(psi / 6.) - .5) * 2.), crest = .5 + .5 * sin(p.y * .32 + phase * 6.2831853 + sin(psi * .4)); e *= .1 + l * (.25 + .75 * crest) + .16 * crest; h = l * .3 + crest * .5; }
        if (pattern == 12) { vec2 k = q / 3.2, id = floor(k); k = fract(k) - .5; float v = hash(id + 7.), on = smoothstep(.36, .2, length(k)) * step(.48, v); e *= on * (.35 + .9 * fract(v * 7. + phase)); }
        if (pattern == 13) { float row = floor(q.y / 2.8), at = q.x + hash(vec2(row, 9. + phase)) * 20., id = floor(at / 4.6); float on = step(.42, fract(q.y / 2.8)) * step(.26, fract(at / 4.6)) * step(.3, hash(vec2(id, row + phase))); e *= on * (.35 + .75 * hash(vec2(row, id))); }
        if (pattern == 14) { float l = line(p.z / 2.4, .16); e *= l * .5; h = -l * .3; }
        if (pattern == 15) { vec2 k = vec2(q.x - column.x, q.y - column.y) / 2.1, id = floor(k); k = fract(k); float on = step(.2, k.x) * step(.2, k.y), o = abs(id.x + id.y - 9.); float hot = step(mod(id.y + phase, 5.), 1.5); e *= on * (o < .5 ? .75 + .75 * hot : (o < 1.5 || abs(o - 4.) < .5) ? .42 : .05); }
        if (pattern == 16) {
          // Light held inside: more of it at the edges and along flaws, the tip clearer than the root.
          n = normalize(mix(n, normalize(cross(dFdx(vPos), dFdy(vPos))), .85)); if (dot(n, EYE) < 0.) n = -n;
          float t = clamp((p.z - column.x) / column.y, 0., 1.), rim = pow(1. - abs(dot(n, EYE)), 2.), flaw = pow(1. - abs(vnoise(p * .55) - .5) * 2., 7.), body = vnoise(p * .23 + 5.);
          c = mix(c * .45, c * 1.35, t * .75 + body * .35); e *= .05 + .32 * t * t + .26 * flaw * (.3 + t) + .24 * rim; h = flaw * .16; }
        if (pattern == 17 && !top) { float w = sin(q.x * 6.2831853 / 3.1); h = w * .5; c *= .82 + .18 * w; dull -= .07 * w; }
        if (pattern == 18) { float a = vnoise(p * .33), b = vnoise(p * 1.1 + 9.), crack = smoothstep(.1, .0, abs(vnoise(p * .2 + 3.) - .5)); c *= .74 + .42 * a + .18 * b - .22 * crack; h = a * 1.3 + b * .4 - crack * .7; dull += .10 * crack - .12 * (b - .5); }
        if (pattern == 19) { float s = smoothstep(.2, .32, abs(fract(q.y / 1.9) - .5)); c *= mix(.22, 1., s); h = s * .6; dull += .25 * (1. - s); }
        if (h != 0.) { vec3 dx = dFdx(vPos), dy = dFdy(vPos), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1), hx = dFdx(h), hy = dFdy(h); n = normalize(abs(det) * n - clamp(sign(det) * (hx * r1 + hy * r2), -abs(det) * 1.2, abs(det) * 1.2)); }
        oColor = vec4(c, 1. + clamp(dull, .05, 1.)); oNormal = vec4(n, m); oEmit = vec4(e, grime); oPos = vec4(vPos, glass < 1. ? 0. : wear);
      }`,
  });
}
