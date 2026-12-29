// Field bodies of the ten corridor heroes. Units are px of the world: +x forward, +y left, +z up, feet on z = 0.
// One skeleton for all: feet, hips, back and hands are set by a pose, legs and arms follow from where feet and hands are.
// Large heads, broad shoulders and heavy weapons on purpose: the camera looks down at 55 degrees and a hero is 60 px tall.
import { THREE, TAU, V, add, ball, bar, bolts, box, disc, dome, group, loft as hull, mat, pipe, plate, shard, slab, surface, torus, turned } from '/scripts/stage2/kit.js';

/** Room round the origin. Staffs, halo and shadow need this much; the atlas keeps only what is covered. */
const HALF = 72;
/** Px of the world that one full stride (six frames of `walk`) covers. */
export const STRIDE = 52;

/** As `loft` of the kit, but the outside is always outside, whichever way the second outline lies from the first. */
function loft(g, material, lo, hi) {
  const o = hull(g, material, lo, hi), p = o.geometry.attributes.position, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0); let volume = 0;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); volume += a.dot(b.cross(c)); }
  if (volume < 0) { for (let i = 0; i < p.count; i += 3) { b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); p.setXYZ(i + 1, c.x, c.y, c.z); p.setXYZ(i + 2, b.x, b.y, b.z); } o.geometry.computeVertexNormals(); }
  return o;
}

const made = new Map();
/** Colours of clothes and skin that the kit does not have. */
const dye = (color, more = {}) => { const key = color + JSON.stringify(more); if (!made.has(key)) made.set(key, surface({ color, metal: 0.05, ...more })); return made.get(key); };
const cloth = (color, more = {}) => dye(color, { double: true, ...more });
const lit = (emit, glow = 1.2, more = {}) => dye('#101416', { emit, glow, ...more });

// ---- skeleton ------------------------------------------------------------------------------------

/** Space along a bone: z runs from a to b, x looks as far forward as it can. */
function bone(g, a, b, forward = [1, 0, 0]) {
  const from = V(...a), z = V(...b).sub(from), l = z.length() || 1; z.divideScalar(l);
  let x = V(...forward); x.addScaledVector(z, -x.dot(z)); if (x.length() < 0.05) { x = V(0, 0, 1); x.addScaledVector(z, -x.dot(z)); } x.normalize();
  const o = new THREE.Group(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z)); o.position.copy(from); o.length = l; g.add(o); return o;
}
/** Two bones from a to b that bend towards `hint`. Gives the joint and the end, which is nearer when b is out of reach. */
function bend(a, b, l1, l2, hint) {
  const A = V(...a), d = V(...b).sub(A), far = Math.max(2, Math.min(d.length(), (l1 + l2) * 0.995)); d.normalize();
  const h = V(...hint); h.addScaledVector(d, -h.dot(d)).normalize();
  const along = (l1 * l1 - l2 * l2 + far * far) / (2 * far), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  return [A.clone().addScaledVector(d, along).addScaledVector(h, out).toArray(), A.clone().addScaledVector(d, far).toArray()];
}

const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** Where feet, hips and back are. `sway` is how far cloth hangs behind, `beat` runs from -1 to 1 with the arms. */
function stance(kind, f) {
  if (kind === 'walk') {
    const p = f / 6, s = STRIDE / 4, foot = (q, y) => { q -= Math.floor(q); if (q < 0.5) return [s - 4 * s * q, y, 0, q > 0.36 ? -0.35 : q < 0.05 ? 0.3 : 0]; const t = (q - 0.5) * 2, e = t * t * (3 - 2 * t); return [-s + 2 * s * e, y, Math.sin(Math.PI * t) * 6, -0.75 + t * 1.05]; };
    return { hip: [1, 0, 20.4 - 0.9 * Math.cos(2 * TAU * p)], lean: 0.2, twist: 0.2 * Math.cos(TAU * p), left: foot(p, 5), right: foot(p + 0.5, -5), sway: 6, beat: Math.cos(TAU * p), wave: TAU * p };
  }
  const still = { hip: [0, 0, 21], lean: 0.04, twist: 0, left: [3, 6.5, 0, 0], right: [-3, -6.5, 0, 0], sway: 1, beat: 0, wave: 0.6 };
  if (kind === 'strike') return [
    { ...still, hip: [-3, 0, 19.6], lean: -0.1, twist: -0.55, left: [8, 6, 0, 0], right: [-8, -6.5, 0, 0], sway: 2 },
    { ...still, hip: [5, 0, 18.8], lean: 0.32, twist: 0.42, left: [13, 6, 0, 0], right: [-9, -6, 0, -0.4], sway: 7 },
    { ...still, hip: [4, 0, 19.2], lean: 0.24, twist: 0.26, left: [12, 6, 0, 0], right: [-8, -6, 0, -0.3], sway: 4 },
  ][f];
  if (kind === 'cast') return [
    { ...still, hip: [-2, 0, 18.8], lean: -0.05, twist: -0.18, left: [6, 7.5, 0, 0], right: [-6, -7.5, 0, 0], sway: -1 },
    { ...still, hip: [3, 0, 20], lean: 0.18, twist: 0.12, left: [10, 7, 0, 0], right: [-7, -7, 0, -0.25], sway: 8 },
  ][f];
  return still;
}

/** A sheet of cloth from a function of (across, down), both 0-1. */
function sheet(g, material, at, nu = 20, nv = 8) {
  const p = [], id = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; id.push(a, a + 1, b, b, a + 1, b + 1); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(id); q.computeVertexNormals();
  return add(g, q, material);
}
/** Skirt or coat round the hips, open in front by `gap` radians on each side, with folds and a hem that hangs behind the way. */
function skirt(g, material, s, { top = 18, bottom = 3, r = [7, 8.5], R = [11, 13], gap = 0.5, folds = 7, trim = null, rag = 0 } = {}) {
  const at = (u, v) => {
    const a = gap + u * (TAU - 2 * gap), c = Math.cos(a), n = Math.sin(a), e = v * v * 0.4 + v * 0.6, fold = 1 + 0.10 * v * Math.sin(a * folds + s.wave), k = 0.5 - 0.5 * c;
    const x = c * (r[0] + (R[0] - r[0]) * e) * fold - s.sway * v * v * (0.35 + k * 0.9), y = n * (r[1] + (R[1] - r[1]) * e) * fold + Math.sin(s.wave) * v * v * 1.2;
    return [x + s.hip[0], y, top + (bottom - top + rag * (Math.abs(Math.sin(a * 5.5 + 1)) - 0.2)) * v + s.sway * 0.22 * v * v * k * 2];
  };
  sheet(g, material, at, 44, 8);
  if (trim) { const line = (v, from = 0, to = 1) => Array.from({ length: 23 }, (_, i) => at(from + ((to - from) * i) / 22, v)); pipe(g, trim, line(1), 0.62); for (const u of [0, 1]) pipe(g, trim, Array.from({ length: 6 }, (_, i) => at(u, i / 5)), 0.62, 20); }
}
/** Cape on the back of the shoulders, in the space of the back. */
function cape(g, material, s, { z = 17, long = 32, w = [9, 14], x = -6, trim = null, rag = 0, folds = 3.2 } = {}) {
  const at = (u, v) => { const k = u * 2 - 1, wide = w[0] + (w[1] - w[0]) * v; return [x - (1 - k * k) * 2.2 - (s.sway * 1.3 + 2.4) * v * v - Math.cos(k * folds * 3 + s.wave) * 1.1 * v, k * wide, z - (long - rag * Math.abs(Math.sin(u * 13))) * v + s.sway * 0.6 * v * v]; };
  sheet(g, material, at, 26, 9);
  if (trim) { pipe(g, trim, Array.from({ length: 15 }, (_, i) => at(i / 14, 1)), 0.6); for (const u of [0, 1]) pipe(g, trim, Array.from({ length: 7 }, (_, i) => at(u, i / 6)), 0.6, 24); }
}

/** Puts a body together. `d` dresses it: every part gets a group in its own space. */
function body(kind, f, d) {
  return group((g) => {
    const s = stance(kind, f), k = d.size ?? 1, wide = d.wide ?? 10; s.kind = kind; s.f = f;
    if (d.low) s.hip = [s.hip[0], s.hip[1], s.hip[2] - d.low];
    const all = new THREE.Group(); all.scale.setScalar(k); g.add(all);
    // Legs.
    for (const [side, foot] of [[1, s.left], [-1, s.right]]) {
      const [x, y, z, pitch] = foot, out = d.apart ?? 0, hip = [s.hip[0], side * 4.6, s.hip[2]], ankle = [x - (pitch < 0 ? -pitch * 1.5 : 0), y + side * out, z + 4 + Math.max(0, -pitch) * 4], [knee, end] = bend(hip, ankle, 10.4, 10.4, [1, side * 0.25, 0.1]);
      d.thigh(bone(all, hip, knee), side); d.shin(bone(all, knee, end), side);
      const o = new THREE.Group(); o.position.set(...end); o.rotation.set(0, -pitch, side * 0.16, 'ZYX'); all.add(o); d.foot(o, side);
    }
    // Hips and back.
    const mid = new THREE.Group(); mid.position.set(...s.hip); all.add(mid); d.hips?.(mid, s);
    const turn = new THREE.Group(), back = new THREE.Group(); turn.rotation.z = s.twist; back.rotation.y = s.lean + (d.hunch ?? 0); turn.add(back); mid.add(turn);
    d.torso(back, s); d.around?.(all, s);
    const head = new THREE.Group(); head.position.set(...(d.neck ?? [1.5, 0, 20])); head.rotation.set(0, -(s.lean + (d.hunch ?? 0)) * 0.8 + (d.nod ?? 0), -s.twist * 0.7, 'ZYX'); back.add(head); d.head(head, s);
    // Arms go where the hands are.
    const h = d.hands(s);
    for (const [side, to] of [[1, h.L], [-1, h.R]]) {
      const from = [0, side * wide, 15.5], [elbow, end] = bend(from, to, d.upper ?? 9.5, d.lower ?? 9.5, h.hint?.[side > 0 ? 0 : 1] ?? [-0.55, side * 0.75, -0.5]);
      d.arm(bone(back, from, elbow), side); const fore = bone(back, elbow, end); d.fore(fore, side); d.hand?.(fore, side, s);
      const p = new THREE.Group(); p.position.set(0, side * wide, 16.5); p.rotation.x = -side * 0.22; back.add(p); d.shoulder?.(p, side, s);
    }
    // A weapon has a place for the hand and a way it points.
    for (const w of h.weapons ?? []) { const o = bone(back, w.at, w.at.map((v, i) => v + w.to[i]), w.forward ?? [1, 0, 0]); w.build(o, s); }
    d.after?.(all, s, back);
  });
}

/** Ways to hold a long staff in the right hand. */
function staff(s) {
  const b = s.beat, q = {
    idle: [{ R: [6, -14, 7], to: [0.04, -0.08, 1], L: [5, 12.5, 1] }],
    walk: [{ R: [5 - 3 * b, -14, 4], to: [0.3, -0.1, 1], L: [2 + 7 * b, 12, 2.5] }],
    strike: [{ R: [1, -14, 8], to: [-0.6, -0.15, 1], L: [11, 7, 11] }, { R: [12, -5, 8], to: [1, 0.05, 0.16], L: [6, 9, 7] }, { R: [11, -3, 6], to: [0.7, 0.75, 0.25], L: [4, 11, 5] }],
    cast: [{ R: [9, -7, 17], to: [-0.1, 0, 1], L: [10, 6, 12] }, { R: [11, -9, 6], to: [0.05, -0.05, 1], L: [15, 9, 18] }],
  }[s.kind].at(s.kind === 'walk' ? 0 : s.f);
  return q;
}

// ---- shared pieces -------------------------------------------------------------------------------

const limb = (upper, r, r2 = r, z0 = 0) => (g) => { bar(g, upper, [0, 0, z0], [0, 0, g.length], r, r2); ball(g, upper, [0, 0, g.length], r2); };
const boot = (material, sole, { l = 10, w = 6.4, h = 5 } = {}) => (g) => { box(g, sole, [1.8, 0, -4], [l, w, 1.6], 0.6); box(g, material, [1, 0, -2.6], [l - 1.6, w - 0.6, h], 1.6, undefined, 0.78); };
/** Points round an oval in the plane z. */
const oval = (n, rx, ry, z, x = 0, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * TAU; return [x + Math.cos(a) * rx, Math.sin(a) * ry, z]; });
/** Chest from the hips to the neck: narrow below, broad above. */
const chest = (g, material, { w = 9.5, d = 6.4, waist = 0.68, z = 17.5, n = 10 } = {}) => { const m = oval(n, d, w, z * 0.72, 0.4, 0.31); loft(g, material, oval(n, d * waist, w * waist, -1.5, 0, 0.31), m); loft(g, material, m, oval(n, d * 0.62, w * 0.72, z, 0, 0.31)); };

// ---- the ten -------------------------------------------------------------------------------------

const NAVY = '#27314C', NAVY2 = '#36456B', IVORY = '#DDD4BC';
const HEROES = {
  // Eos: tall mitre with a cyan jewel, long white beard, ivory coat with gold hems, staff with a ring.
  eos: {
    wide: 9.5,
    thigh: limb(dye(NAVY), 3.4, 3), shin: limb(dye(NAVY), 3, 2.6), foot: boot('brass', 'bronze', { l: 9.5, w: 5.8 }),
    around: (g, s) => skirt(g, cloth(IVORY, { wear: '#FFFFFF' }), s, { top: s.hip[2] + 3, bottom: 2.5, r: [6.2, 7.6], R: [12, 14], gap: 0.42, trim: 'brass' }),
    torso(g, s) {
      chest(g, dye(IVORY, { wear: '#FFFFFF' }), { w: 9.6 }); disc(g, 'brass', [0, 0, -1], 7, 2.6, 28);
      // Mantle in dark blue with a high collar.
      sheet(g, cloth(NAVY2), (u, v) => { const a = u * TAU, k = 0.55 + v * 0.62; return [Math.cos(a) * 7.6 * k - 0.8, Math.sin(a) * 12.4 * k, 20.5 - v * v * 7]; }, 32, 6);
      pipe(g, 'brass', oval(20, 7.6 * 1.17, 12.4 * 1.17, 13.5, -0.8), 0.75, 64, true);
      sheet(g, cloth(NAVY), (u, v) => { const a = 0.8 + u * (TAU - 1.6); return [Math.cos(a) * (6.4 + v * 1.8), Math.sin(a) * (6.8 + v * 2), 17 + v * 6.5]; }, 24, 3); pipe(g, 'brass', Array.from({ length: 15 }, (_, i) => { const a = 0.8 + (i / 14) * (TAU - 1.6); return [Math.cos(a) * 8.2, Math.sin(a) * 8.8, 23.5]; }), 0.55, 40);
      box(g, 'brass', [5.6, 0, 1], [1.2, 5, 11], 0.4); box(g, 'cyan', [6.2, 0, 3], [1, 1.6, 7], 0.3);
      cape(g, cloth(IVORY, { wear: '#FFFFFF' }), s, { z: 15, long: 31, w: [8.5, 13], x: -6.6, trim: 'brass' }); cape(g, cloth(NAVY2), s, { z: 15.4, long: 26, w: [3, 4.6], x: -8, trim: 'brass' });
    },
    head(g) {
      ball(g, dye('#C9A184'), [0.8, 0, 5], 5.4); ball(g, dye('#D5D6D2'), [-1.4, 0, 5.4], 5.6);
      // Beard down to the chest.
      loft(g, dye('#F2F1EC', { wear: '#FFFFFF', emit: '#E8ECF2', glow: 0.16 }), [[4.4, 5, 4.6], [7.4, 3, 4], [8.6, 0, 3.6], [7.4, -3, 4], [4.4, -5, 4.6], [2.6, 0, 3]], [[9.4, 2.6, -8], [11.4, 1.4, -10], [12, 0, -12], [11.4, -1.4, -10], [9.4, -2.6, -8], [7.6, 0, -8]]);
      box(g, dye('#B98D70'), [6, 0, 4.2], [2.2, 1.7, 3], 0.6); torus(g, 'brass', [5.5, -2.5, 6.4], 1.7, 0.5, [0, Math.PI / 2, 0]); ball(g, 'cyan', [5.6, -2.5, 6.4], 1.4);
      disc(g, 'brass', [-0.3, 0, 8.2], 6.4, 2.4, 28);
      loft(g, dye(NAVY2, { metal: 0.2, wear: '#8FA0CC' }), oval(8, 5.8, 6.2, 10, -0.3, 0.39), oval(8, 5.6, 7.6, 16, -0.6, 0.39)); loft(g, dye(NAVY2, { metal: 0.2, wear: '#8FA0CC' }), oval(8, 5.6, 7.6, 16, -0.6, 0.39), oval(8, 1.6, 1, 24, -0.8, 0.39));
      pipe(g, 'brass', [[5.3, 7.2, 15.6], [3, 4, 20.5], [0.4, 0, 24.6], [3, -4, 20.5], [5.3, -7.2, 15.6]], 0.75, 30);
      pipe(g, 'brass', [[6, 0, 10], [6.4, 3, 14], [5, 0, 20.5], [6.4, -3, 14], [6, 0, 10]], 0.7, 40); add(g, new THREE.OctahedronGeometry(2.5), lit('#38F4E4', 1.5), [5.6, 0, 14.6]).scale.set(0.6, 0.9, 1.5);
    },
    shoulder(g, side) { dome(g, 'brass', [0, 0, -2], 5.4, 4, 20); torus(g, 'bronze', [0, 0, -2], 5.3, 0.7); ball(g, 'cyan', [0, side * 2, 1.6], 1.2); },
    arm: limb(dye(IVORY, { wear: '#FFFFFF' }), 3.4, 3.2), fore: (g) => { turned(g, dye(IVORY, { wear: '#FFFFFF' }), [0, 0, 0], [[0, 0], [3, 0], [4.8, g.length - 1.5], [0, g.length - 1.5]], 20); torus(g, 'brass', [0, 0, g.length - 1.5], 4.5, 0.65); ball(g, dye('#C9A184'), [0, 0, g.length], 2.3); },
    hands(s) { const q = staff(s); return { ...q, weapons: [{ at: q.R, to: q.to, build(g) {
      bar(g, 'brass', [0, 0, -23], [0, 0, 20], 1.25); for (const z of [-22, -4, 4, 14]) disc(g, 'bronze', [0, 0, z], 1.9, 1.6, 16);
      torus(g, 'brass', [0, 0, 27], 7.6, 1.25, [Math.PI / 2, 0, 0]); torus(g, 'cyan', [0, 0, 27], 5.2, 0.55, [Math.PI / 2, 0, 0]); ball(g, lit('#5CFFF2', 1.7), [0, 0, 27], 3.2); for (const a of [0, 1, 2, 3]) { const c = Math.cos(a * TAU / 4), n = Math.sin(a * TAU / 4); bar(g, 'brass', [c * 6, 0, 27 + n * 6], [c * 10, 0, 27 + n * 10], 0.8, 0.3); }
    } }] }; },
  },

  // Zhou: helmet with orange stripes, beard, slab shoulders, a pump-jack head as a maul.
  zhou: {
    wide: 12.5, upper: 10, lower: 10, apart: 2.4, neck: [2, 0, 19.5],
    thigh(g) { bar(g, 'dark', [0, 0, 0], [0, 0, g.length], 4.6, 4); box(g, 'orange', [2.6, 0, 1.5], [4, 7, 7.5], 1); }, shin(g) { bar(g, 'dark', [0, 0, 0], [0, 0, g.length], 4, 4.4); box(g, 'plate', [1.6, 0, -1.5], [6.5, 8, 9], 1.2); ball(g, 'orange', [2.4, 0, 0], 3); }, foot: boot('plate', 'orange', { l: 13, w: 9, h: 6 }),
    hips(g) { box(g, 'dark', [0, 0, -4], [11, 16, 7], 1.6); box(g, 'hazard', [6, 0, -6], [1.4, 8, 8], 0.4); },
    torso(g) {
      loft(g, mat('dark'), oval(8, 7, 9, 0, 0, 0.39), oval(8, 9.5, 14, 10, 0.5, 0.39)); loft(g, mat('gun'), oval(8, 9.5, 14, 10, 0.5, 0.39), oval(8, 7.5, 11, 18.5, 0, 0.39));
      // Furnace door on the chest.
      box(g, 'orange', [8, 0, 4], [4, 11, 9.5], 1); box(g, lit('#FFA028', 1.5), [9.7, 0, 5.6], [1.2, 7.6, 6], 0.3); for (const y of [-2.6, 0, 2.6]) box(g, 'dark', [10.2, y, 5.4], [0.9, 0.9, 6.6], 0.2);
      turned(g, 'plate', [0.8, 0, 15.5], [[0, 0], [9.2, 0], [9.6, 5], [6.8, 5], [6.8, 2], [0, 2]], 8);
      // Boiler and two stacks on the back.
      box(g, 'plate', [-9, 0, 3], [7, 15, 14], 1.8); for (const y of [-4.4, 4.4]) { bar(g, 'dark', [-10, y, 13], [-11.5, y, 24], 2.5); disc(g, 'orange', [-11.5, y, 23], 3.1, 1.6, 20); ball(g, 'ember', [-11.6, y, 24.6], 1.8); }
    },
    head(g) {
      ball(g, dye('#B97E5C'), [1, 0, 4.4], 5.6); loft(g, dye('#4A2E1F', { wear: '#8A5A3C' }), [[2, 5.6, 3.6], [6.4, 3, 3.8], [7, 0, 3.6], [6.4, -3, 3.8], [2, -5.6, 3.6], [1, 0, 3]], [[3, 4, -3.4], [6.6, 2.6, -5], [7.6, 0, -5.6], [6.6, -2.6, -5], [3, -4, -3.4], [2, 0, -3]]);
      box(g, dye('#A96C4C'), [6.4, 0, 4], [2.2, 2.2, 2.6], 0.7);
      dome(g, mat('orange'), [0, 0, 6.8], 7.4, 7.6, 28); torus(g, 'dark', [0.4, 0, 6.9], 7.3, 0.9); plate(g, mat('orange'), [[3, 6.8], [8.8, 5], [10.4, 0], [8.8, -5], [3, -6.8]], 6, 1.4, 0.5); box(g, 'dark', [-0.4, 0, 12.8], [12, 3.2, 2.4], 0.9);
      box(g, 'dark', [5.6, 3.3, 4.2], [3.4, 4.2, 3.6], 0.6); for (const [y, z] of [[2.4, 5], [4.2, 5], [2.4, 6.8], [4.2, 6.8]]) ball(g, lit('#FFD23C', 1.7), [7.4, y, z], 0.72);
      for (const y of [-1, 1]) { disc(g, 'plate', [0, y * 6, 2.6], 0.1, 0.1); box(g, 'plate', [-0.4, y * 6.6, 1.6], [6, 3, 6.4], 1.2); }
    },
    shoulder(g, side) { box(g, 'orange', [0, side * 2.4, -4.6], [15, 11, 8.6], 2, undefined, 0.8); box(g, 'dark', [0, side * 7.4, -6.6], [12, 1.8, 8], 0.6); box(g, 'plate', [0, side * 1.4, 3.6], [8, 5, 1.6], 0.6); bolts(g, [[5, side * 5.6, 2.8], [-5, side * 5.6, 2.8]], 1, 1); },
    arm: limb(mat('dark'), 4.6, 4.2), fore(g) { bar(g, 'dark', [0, 0, 0], [0, 0, g.length], 4, 4); turned(g, 'plate', [0, 0, 1], [[0, 0], [4.8, 0], [5.8, 7], [0, 7]], 8); torus(g, 'orange', [0, 0, 8], 5.4, 0.9); ball(g, 'rubber', [0, 0, g.length], 3.6); },
    hands(s) {
      const b = s.beat, q = {
        idle: [{ R: [10, -9, 1], to: [0.3, 0.75, 0.62] }], walk: [{ R: [9 - b, -9, 2 + b], to: [0.25, 0.8, 0.62] }],
        strike: [{ R: [2, -10, 13], to: [-0.75, 0.2, 0.75] }, { R: [15, -3, 6], to: [1, 0.1, -0.3] }, { R: [14, -2, 3], to: [0.95, 0.25, -0.5] }],
        cast: [{ R: [8, -6, 20], to: [-0.2, 0.2, 1] }, { R: [15, -3, 2], to: [0.75, 0.05, -0.75] }],
      }[s.kind].at(s.kind === 'walk' ? 0 : s.f), n = V(...q.to).normalize(), along = s.kind === 'idle' || s.kind === 'walk' ? 14 : 10;
      return { R: q.R, L: q.R.map((v, i) => v + n.getComponent(i) * along), hint: [[-0.4, 0.8, -0.6], [-0.6, -0.8, -0.3]], weapons: [{ at: q.R, to: q.to, build(g) {
        bar(g, 'steel', [0, 0, -9], [0, 0, 24], 1.7); disc(g, 'orange', [0, 0, -11], 2.8, 3, 16); for (const z of [3, 13]) bar(g, 'rubber', [0, 0, z - 3], [0, 0, z + 3], 2.2);
        // Head like the horse head of a pump jack: a flat hammer in front, a curved beak behind.
        box(g, 'plate', [0, 0, 19], [15, 10.5, 11.5], 1.5); box(g, 'orange', [9.6, 0, 18], [6, 13, 13.5], 1.4); box(g, 'steel', [13.2, 0, 19.2], [2, 11.6, 11], 0.6);
        slab(g, 'orange', [[-6, 20], [-6, 29.5], [-13, 27], [-16.5, 21.5], [-16, 16], [-11.5, 19.5]], 7, 0.9);
        for (const y of [-5.5, 5.5]) box(g, lit('#FF8A22', 1.6), [-0.4, y, 21.5], [8, 0.8, 5.5], 0.2); box(g, lit('#FF8A22', 1.4), [0, 0, 30], [7, 5, 0.8], 0.2);
      } }] };
    },
  },

  // Null: hood that ends in blown strands, white lower face, green visor, two short blades.
  null: {
    wide: 8.8, neck: [2.6, 0, 18.4],
    thigh: limb(dye('#2A3037', { metal: 0.4, wear: '#76838E' }), 3.2, 2.6), shin(g) { bar(g, 'obsidian', [0, 0, 0], [0, 0, g.length], 2.7, 2.1); box(g, 'ash', [1.2, 0, 0], [3.4, 4, 7], 0.8); box(g, 'lime', [3, 0, 1], [0.5, 0.8, 5], 0.2); }, foot: boot('obsidian', 'ash', { l: 9, w: 5 }),
    around(g, s) { skirt(g, cloth('#4A5561', { wear: '#A8B8C4' }), s, { top: s.hip[2] + 2, bottom: 6, r: [5, 6.4], R: [9, 11], gap: 1.25, folds: 5, trim: 'limeLow', rag: 4 }); },
    torso(g, s) {
      chest(g, mat('obsidian'), { w: 8.4, d: 5.4, waist: 0.6 }); loft(g, mat('slate'), [[5, 5, 5], [6.8, 0, 3], [5, -5, 5], [4, 0, 6]], [[4, 6, 16], [6.4, 0, 14], [4, -6, 16], [2, 0, 17]]);
      for (const y of [-1, 1]) { pipe(g, 'lime', [[7.1, y * 0.6, 4], [7, y * 1.4, 10], [6.2, y * 3.4, 17], [2, y * 6.6, 20.5]], 0.55, 30); loft(g, cloth('#3C4550', { wear: '#9AAAB6' }), [[4, y * 3, 14], [0, y * 7, 14.6], [-5, y * 5, 15], [-1, y * 4, 14]], [[6, y * 5.4, 21], [1, y * 9.8, 22.6], [-6, y * 7, 21.5], [0, y * 6.4, 19]]); }
      cape(g, cloth('#3E4853', { wear: '#9AAAB6' }), s, { z: 16, long: 21, w: [6, 9.5], x: -5, rag: 9, trim: null, folds: 4 });
    },
    head(g, s) {
      ball(g, dye('#E8ECE8'), [1.6, 0, 4], 4.4); loft(g, dye('#E8ECE8', { wear: '#FFFFFF' }), [[5, 2.6, 2.4], [6.4, 0, 2.2], [5, -2.6, 2.4], [2, 0, 2]], [[4.6, 1, -1.4], [5.2, 0, -1.8], [4.6, -1, -1.4], [3, 0, -1]]);
      const hood = dye('#66727F', { metal: 0.35, wear: '#B4C4CF' });
      loft(g, hood, [[4, 6.2, 5.6], [-1, 7, 3], [-5.6, 4.6, 0], [-6.6, 0, -1], [-5.6, -4.6, 0], [-1, -7, 3], [4, -6.2, 5.6], [6.8, 0, 7.6]], [[4.6, 3.6, 12], [0, 4.6, 13], [-4, 3, 12.6], [-5, 0, 12.4], [-4, -3, 12.6], [0, -4.6, 13], [4.6, -3.6, 12], [8.6, 0, 11]]);
      // The hood ends in strands that the way blows back.
      const drag = 1 + s.sway * 0.035; for (const [y, z, l, up] of [[0, 12, 14, 5], [3, 9.4, 12, 1.5], [-3, 9.4, 12, 1.5], [4.8, 5, 10, -2], [-4.8, 5, 10, -2]]) loft(g, hood, [[-2, y + 1.9, z - 2], [-2, y - 1.9, z - 2], [-2, y, z + 1.6]], [[-4 - l * drag, y * 1.5 + 0.25, z + up - 0.2], [-4 - l * drag, y * 1.5 - 0.25, z + up - 0.2], [-4.4 - l * drag, y * 1.5, z + up + 0.3]]);
      pipe(g, 'lime', [[8.4, 0, 11.2], [3, 0, 13.2], [-3, 0, 13]], 0.55, 20);
      // Visor, a wide pointed band.
      loft(g, lit('#5CF26A', 1.5, { metal: 0.4 }), [[3.6, 6.8, 6], [7.9, 0, 4.2], [3.6, -6.8, 6], [3, 0, 5]], [[3.4, 8.6, 9.6], [9.2, 0, 7.6], [3.4, -8.6, 9.6], [3, 0, 8.4]]);
    },
    shoulder(g, side) { loft(g, mat('slate'), [[5, -side * 2, -2], [-5, -side * 2, -2], [-4, side * 5, -5], [4, side * 5, -5]], [[3.6, -side * 1, 2.4], [-3.6, -side * 1, 2.4], [-3, side * 6.4, 1.8], [2.6, side * 6.4, 1.8]]); bar(g, 'lime', [3.4, side * 6, 1.6], [-3.4, side * 6, 1.6], 0.5); },
    arm: limb(dye('#2A3037', { metal: 0.4, wear: '#76838E' }), 2.7, 2.4), fore(g) { bar(g, 'obsidian', [0, 0, 0], [0, 0, g.length], 2.6, 2); box(g, 'ash', [0, 0, 1], [4.6, 4.6, 5.5], 1); ball(g, 'obsidian', [0, 0, g.length], 2.2); },
    hands(s) {
      const b = s.beat, q = {
        idle: [[[7, -13, 2], [0.75, -0.55, 0.35], [8, 13, 3], [0.8, 0.5, 0.3]]], walk: [[[-1 - 6 * b, -13, 3], [-0.75, -0.45, 0.1], [-1 + 6 * b, 13, 3], [-0.75, 0.45, 0.1]]],
        strike: [[[-3, -15, 15], [-0.5, -0.5, 0.8], [11, 7, 8], [0.7, -0.5, 0.4]], [[16, 0, 9], [0.85, 0.65, 0], [-4, 13, 7], [-0.8, 0.5, 0.2]], [[12, 7, 6], [0.3, 1, -0.05], [-2, 14, 8], [-0.6, 0.7, 0.3]]],
        cast: [[[9, -6, 9], [0.2, 0.8, 0.7], [9, 6, 10], [0.2, -0.8, 0.7]], [[12, -13, 13], [0.7, -0.75, 0.3], [12, 13, 13], [0.7, 0.75, 0.3]]],
      }[s.kind].at(s.kind === 'walk' ? 0 : s.f);
      const blade = (g) => { bar(g, 'dark', [0, 0, -4], [0, 0, 3], 1.1); box(g, 'ash', [0, 0, 2.4], [5, 2, 1.8], 0.4); slab(g, mat('ash'), [[-1.4, 4], [2.2, 4], [3.2, 12], [0.4, 21], [-1.8, 13]], 1.4, 0.4); slab(g, lit('#8CFF2E', 1.6), [[1.9, 4.6], [3.1, 5], [4.1, 12], [0.6, 22.4], [2.4, 12]], 1.1, 0.25); };
      return { R: q[0], L: q[2], weapons: [{ at: q[0], to: q[1], forward: [0, 0, -1], build: blade }, { at: q[2], to: q[3], forward: [0, 0, -1], build: blade }] };
    },
  },

  // The Gray Mist: ragged violet cloak, glowing goggles over a breathing mask, crystal shards that float.
  mist: {
    wide: 8.8, neck: [2, 0, 18.6],
    thigh: limb(dye('#3A3148'), 3.2, 2.8), shin: limb(dye('#4A4256'), 2.8, 2.4), foot: boot(dye('#5B5468', { wear: '#9C93AC' }), 'dark', { l: 9, w: 5.4 }),
    around(g, s) { skirt(g, cloth('#5F4C78', { wear: '#A98CCB' }), s, { top: s.hip[2] + 4, bottom: 1.8, r: [6, 7.4], R: [13.5, 15.5], gap: 0.3, folds: 9, rag: 5 }); },
    torso(g, s) {
      chest(g, dye('#4A3A60'), { w: 8.6 }); for (const z of [2, 7]) torus(g, dye('#7C7488', { metal: 0.3 }), [0, 0, z], 6.2 + z * 0.22, 0.9);
      // Shawl in heavy folds.
      for (const [z, r, c] of [[13, 1.22, '#6E5A88'], [16, 1.02, '#7F6A9A'], [18.6, 0.82, '#6E5A88']]) sheet(g, cloth(c, { wear: '#C4A8E4' }), (u, v) => { const a = u * TAU; return [Math.cos(a) * (6.4 + 3 * v) * r + 0.6, Math.sin(a) * (8.4 + 4 * v) * r, z + 3 - v * (5.4 + Math.sin(a * 4 + z) * 1.4)]; }, 36, 4);
      cape(g, cloth('#4C3B66', { wear: '#A98CCB' }), s, { z: 14, long: 33, w: [9, 14.5], x: -6.4, rag: 8 });
    },
    head(g) {
      ball(g, dye('#1C1726'), [1.4, 0, 5], 4.8);
      const hood = cloth('#6B5688', { wear: '#C4A8E4' });
      sheet(g, hood, (u, v) => { const a = -2.05 + u * 4.1 + Math.PI, t = v * 1.8, c = Math.cos(a), n = Math.sin(a), k = Math.max(0, c), r = Math.sin(t) * 7.6 + 0.2, peak = Math.exp(-n * n * 9) * 1.8 * Math.sin(t); return [c * (r + peak) * 1.1 - 0.6 + (1 - v) * 1.2 + k * 1.6, n * r, 5.2 + Math.cos(t) * 9.4 + peak * 0.6]; }, 34, 10); for (const [z, x] of [[13.6, -0.4], [9.4, -7.4]]) box(g, dye('#8E889C', { metal: 0.45, wear: '#D6D0E2' }), [x, 0, z], [3, 2.6, 1.6], 0.5);
      sheet(g, hood, (u, v) => { const a = 0.75 + u * (TAU - 1.5); return [Math.cos(a) * (7.4 + v * 1.4) - v * 0.8, Math.sin(a) * (7 + v * 2.4), 4.6 - v * 6.5]; }, 28, 4);
      for (const y of [-2.9, 2.9]) { const o = new THREE.Group(); o.position.set(5.9, y, 7); o.rotation.set(0, Math.PI / 2 - 0.45, y * 0.09, 'ZYX'); g.add(o); torus(o, dye('#8E889C', { metal: 0.45, wear: '#D6D0E2' }), [0, 0, 0], 2.7, 0.8); ball(o, lit('#A24BFF', 1.5), [0, 0, 0], 2.3); }
      loft(g, dye('#8E889C', { metal: 0.45, wear: '#D6D0E2' }), [[4, 3.4, 4], [7, 0, 4.2], [4, -3.4, 4], [3, 0, 3.4]], [[4.6, 2, -1], [8, 0, 0.4], [4.6, -2, -1], [3, 0, -0.6]]);
    },
    shoulder(g, side) { loft(g, dye('#6E687C', { metal: 0.3, wear: '#BDB6CC' }), oval(6, 5.6, 5, -4), oval(6, 3, 2.6, 1.6)); if (side < 0) for (const [x, y, h, r, k] of [[0, 0, 11, 2.3, 1], [-3, -1.6, 7.5, 1.7, 2], [2.8, -1.4, 7, 1.6, 3], [0.6, -3.4, 6, 1.4, 4]]) shard(g, [x, y, 0], [x * 1.7, y * 2.2, h], r, k, 'shaft', 'tip'); },
    arm: limb(dye('#5B4478'), 3, 2.9), fore(g) { turned(g, dye('#5F4C78', { wear: '#A98CCB' }), [0, 0, 0], [[0, 0], [2.8, 0], [5, g.length - 1], [0, g.length - 1]], 9); ball(g, dye('#8E889C'), [0, 0, g.length + 0.6], 2.2); },
    hands(s) {
      const b = s.beat, q = { idle: [[9, -11, 8], [9, 11, 8]], walk: [[4 - 5 * b, -13, 5], [4 + 5 * b, 13, 5]] }[s.kind] ?? { strike: [[[-2, -14, 16], [10, 8, 9]], [[17, -4, 13], [2, 13, 5]], [[14, -1, 9], [2, 13, 5]]], cast: [[[8, -9, 18], [8, 9, 18]], [[16, -8, 13], [16, 8, 13]]] }[s.kind][s.f];
      return { R: q[0], L: q[1], weapons: [] };
    },
    after(g, s) {
      // Shards round the shoulders; they gather over the hand and fly off.
      const n = 5; for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.4 + (s.kind === 'walk' ? s.wave * 0.17 : 0); let p = [Math.cos(a) * 18 - 2, Math.sin(a) * 19, 34 + Math.sin(a * 2 + s.wave) * 3], to = [0.12, 0, 1], l = 11;
        if (s.kind === 'strike') { if (s.f === 0) p = mix(p, [-4, -14, 52], 0.55); if (s.f === 1) { p = [27 + (i % 2) * 5, (i - 2) * 6, 34 + (i % 3) * 3]; to = [1, (i - 2) * 0.12, 0]; } if (s.f === 2) { p = mix(p, [28, (i - 2) * 6, 34], 0.45); to = [0.6, 0, 0.8]; } }
        if (s.kind === 'cast') { if (s.f === 0) p = [Math.cos(a) * 9 + 4, Math.sin(a) * 9, 60 - (i % 2) * 5]; else { p = [Math.cos(a) * 24 + 3, Math.sin(a) * 25, 34 + (i % 2) * 5]; to = [Math.cos(a), Math.sin(a), 0.4]; } l = 12; }
        const d = V(...to).normalize().multiplyScalar(l / 2).toArray(); shard(g, p, p.map((v, k) => v + d[k] * 1.1), 2.9, i + 2, 'shaft', 'tip'); shard(g, p, p.map((v, k) => v - d[k] * 1.6), 2.7, i + 2, 'shaft');
      }
    },
  },

  // Lin Che: helmet with a tall brass crest, dark blue armour, a rifle built like a levelling instrument.
  lin: {
    wide: 9.2, neck: [2, 0, 18.8],
    thigh(g) { bar(g, dye(NAVY), [0, 0, 0], [0, 0, g.length], 3.4, 2.9); box(g, dye(NAVY2, { metal: 0.5, wear: '#9FB2E0' }), [1.8, 0, 1.5], [3.2, 5.6, 6], 0.8); }, shin(g) { bar(g, dye(NAVY), [0, 0, 0], [0, 0, g.length], 2.9, 2.6); box(g, 'brass', [1.6, 0, -0.6], [3, 4.8, 8], 0.9); }, foot: boot(dye(NAVY2, { metal: 0.5, wear: '#9FB2E0' }), 'brass', { l: 9.5, w: 5.6 }),
    hips(g) { torus(g, 'brass', [0, 0, 1.4], 6.6, 1.1); for (const y of [-1, 1]) { box(g, dye(NAVY2, { metal: 0.5, wear: '#9FB2E0' }), [0.6, y * 6.6, -6.5], [7.4, 2, 8], 0.7, [y * 0.22, 0, 0]); } },
    torso(g, s) {
      chest(g, dye(NAVY2, { metal: 0.5, wear: '#9FB2E0' }), { w: 9.2 }); loft(g, mat('brass'), [[6, 3.4, 5], [7.4, 0, 3], [6, -3.4, 5], [4, 0, 5]], [[5.6, 6.6, 14.6], [7.2, 0, 13], [5.6, -6.6, 14.6], [3, 0, 15]]); ball(g, lit('#46F2E4', 1.5), [7.2, 0, 10.4], 1.8);
      turned(g, dye(NAVY, { metal: 0.4 }), [0.6, 0, 15.6], [[0, 0], [6.4, 0], [6.8, 4.4], [5, 4.4], [5, 2], [0, 2]], 20); torus(g, 'brass', [0.6, 0, 20], 6, 0.6);
      cape(g, cloth('#1E7F86', { wear: '#5FD6D6' }), s, { z: 16, long: 23, w: [6, 8.5], x: -6, trim: 'brass' });
    },
    head(g) {
      const h = dye(NAVY2, { metal: 0.6, wear: '#A9BBE6' }); dome(g, h, [0, 0, 5], 6.7, 7, 28); turned(g, h, [0, 0, -1], [[0, 0], [5.6, 0], [6.7, 6], [0, 6]], 24);
      // Closed face with a slit of light, brass brow and nose piece.
      loft(g, mat('brass'), [[4.4, 5.6, 5.4], [8, 0, 4.4], [4.4, -5.6, 5.4], [3, 0, 5]], [[3.4, 6.4, 8.4], [7.4, 0, 9], [3.4, -6.4, 8.4], [2, 0, 8]]); box(g, 'brass', [7, 0, -1.4], [1.6, 2, 7], 0.5); for (const y of [-1, 1]) loft(g, lit('#46F2E4', 1.7), [[5.4, y * 4.9, 2.8], [7.3, y * 1.1, 2.4], [5, y * 3, 2.4]], [[5.4, y * 5.1, 5.2], [7.6, y * 1.1, 4.8], [5, y * 3, 5]]);
      // Crest: a sickle from the brow to the neck.
      slab(g, 'brass', [[7.2, 9], [8.6, 13], [6.6, 17.4], [1.6, 20.4], [-4.6, 20], [-10.6, 15.4], [-13.2, 8.6], [-9.4, 12], [-5, 13.6], [-1, 13.2], [3, 11.8]], 2.6, 0.6); for (const y of [-1, 1]) { ball(g, 'brass', [0, y * 6.4, 5], 2.4); ball(g, 'cyan', [0, y * 7.8, 5], 1.3); }
    },
    shoulder(g, side) { dome(g, dye(NAVY2, { metal: 0.5, wear: '#9FB2E0' }), [0, side * 0.6, -3.4], 6, 5.2, 20); torus(g, 'brass', [0, side * 0.6, -3.2], 5.9, 0.9); },
    arm: limb(dye(NAVY), 3, 2.7), fore(g) { bar(g, dye(NAVY), [0, 0, 0], [0, 0, g.length], 2.8, 2.4); turned(g, 'brass', [0, 0, 1.6], [[0, 0], [3.4, 0], [3.8, 5.4], [0, 5.4]], 16); ball(g, 'dark', [0, 0, g.length], 2.4); },
    hands(s) {
      const b = s.beat, q = {
        idle: [{ R: [5, -9, 5], to: [0.86, 0.5, 0.2] }], walk: [{ R: [5 - b, -9, 5 + b * 0.6], to: [0.75, 0.62, 0.25] }],
        strike: [{ R: [6, -7, 14], to: [1, 0.55, 0.1], s: 0 }, { R: [2, -7, 14.5], to: [1, -0.4, -0.12], s: 1 }, { R: [4, -7, 13.5], to: [1, -0.22, -0.14], s: 0 }],
        cast: [{ R: [5, -8, 10], to: [0.8, 0.2, 0.62], s: 0 }, { R: [4, -7, 14], to: [1, -0.1, 0], s: 1 }],
      }[s.kind].at(s.kind === 'walk' ? 0 : s.f), n = V(...q.to).normalize();
      return { R: q.R, L: q.R.map((v, i) => v + n.getComponent(i) * 11), hint: [[0, 0.7, -0.8], [-0.7, -0.8, -0.2]], weapons: [{ at: q.R, to: q.to, forward: [0, 0, 1], build(g) {
        // x is up here, z runs to the muzzle.
        bar(g, 'dark', [1.4, 0, -10], [1.4, 0, 6], 2); box(g, dye(NAVY2, { metal: 0.5 }), [-1.2, 0, -14], [6.4, 3, 8], 0.9); box(g, 'brass', [1.4, 0, -2], [5, 4, 15], 0.9); bar(g, 'steel', [1.8, 0, 12], [1.8, 0, 33], 1.35); bar(g, 'brass', [1.8, 0, 13], [1.8, 0, 17], 2.1); turned(g, 'brass', [1.8, 0, 31], [[0, 0], [2.4, 0], [3.2, 4], [1.6, 4], [1.6, 1], [0, 1]], 20); ball(g, lit('#5CFFF2', q.s ? 2.6 : 1.4), [1.8, 0, 34.4], q.s ? 2.8 : 1.5);
        // Telescope with a lens at both ends, and a graduated arc.
        bar(g, 'brass', [6, 0, -4], [6, 0, 9], 2.2, 2.7); ball(g, lit('#4FC4FF', 1.4), [6, 0, 9.2], 2.3); torus(g, 'ivory', [4, 0, 3], 5.6, 0.8, [Math.PI / 2, 0, 0]); for (const z of [19, 23, 27]) torus(g, 'cyan', [1.8, 0, z], 1.6, 0.5);
      } }] };
    },
  },

  // Shen Zhiwei: pale hooded coat thrown back, dark hair, round goggles, scarf over the mouth, a lantern on a staff.
  shen: {
    wide: 8.6, neck: [1.8, 0, 18.4],
    thigh: limb(dye('#3E3A48'), 3.1, 2.7), shin: limb(dye('#524A56'), 2.8, 2.5), foot: boot(dye('#5A4638', { wear: '#9A7C62' }), 'dark', { l: 9, w: 5.4 }),
    around(g, s) { skirt(g, cloth('#C9C4DA', { wear: '#FFFFFF' }), s, { top: s.hip[2] + 3, bottom: 5, r: [5.8, 7], R: [11.5, 13], gap: 0.62, folds: 6, trim: 'shaft' }); },
    torso(g, s) {
      chest(g, dye('#5A5468'), { w: 8.4 }); sheet(g, cloth('#D6D1E6', { wear: '#FFFFFF' }), (u, v) => { const a = 0.55 + u * (TAU - 1.1), k = 0.5 + v * 0.7; return [Math.cos(a) * 8 * k - 0.6, Math.sin(a) * 12.4 * k, 19.4 - v * v * 13]; }, 30, 6);
      // Scarf.
      torus(g, dye('#7A6A86', { wear: '#B4A4C2' }), [1.2, 0, 18.2], 5.2, 2.6); torus(g, dye('#6A5C78', { wear: '#B4A4C2' }), [1.4, 0, 20.6], 4.4, 2.1); cape(g, cloth('#7A6A86', { wear: '#B4A4C2' }), s, { z: 19, long: 22, w: [2.2, 3.2], x: -6.6, rag: 2 });
      bar(g, dye('#5A4638'), [5.6, 7, 14], [5.2, -6, 1], 1); box(g, dye('#6B5442', { wear: '#A98A6E' }), [1, -8.6, -4], [7, 4, 6.4], 1); box(g, 'brass', [1, -10.8, -1.6], [2, 0.8, 2], 0.3);
      cape(g, cloth('#BDB6D2', { wear: '#FFFFFF' }), s, { z: 14, long: 27, w: [8.4, 12], x: -5.8, trim: 'shaft' });
    },
    head(g) {
      ball(g, dye('#B58E74'), [1.4, 0, 5.4], 5); ball(g, dye('#16131C', { wear: '#4A4258' }), [-0.8, 0, 6.8], 6.1); loft(g, dye('#16131C', { wear: '#4A4258' }), [[-1, 6, 6], [-6, 3.4, 5], [-6, -3.4, 5], [-1, -6, 6]], [[1, 5.4, 0], [-4.6, 3.4, -1.6], [-4.6, -3.4, -1.6], [1, -5.4, 0]]); ball(g, dye('#16131C', { wear: '#4A4258' }), [-6.4, 0, 10], 2.8);
      torus(g, 'dark', [0.6, 0, 6.2], 5.9, 0.75); for (const y of [-2.6, 2.6]) { const o = new THREE.Group(); o.position.set(5.6, y, 6.2); o.rotation.y = Math.PI / 2; g.add(o); torus(o, 'brass', [0, 0, 0], 2.2, 0.75); ball(o, lit(y > 0 ? '#FFC060' : '#7ADFF2', 1.5), [0, 0, 0], 1.7); }
    },
    shoulder(g, side) { loft(g, dye('#C9C4DA', { wear: '#FFFFFF' }), oval(7, 4.6, 4.2, -3.4), oval(7, 2, 2, 1.4)); if (side > 0) shard(g, [0, 0.6, 0], [-1, 3, 7], 1.7, 2, 'tip'); },
    arm: limb(dye('#C9C4DA', { wear: '#FFFFFF' }), 3, 2.8), fore(g) { turned(g, dye('#C9C4DA', { wear: '#FFFFFF' }), [0, 0, 0], [[0, 0], [2.8, 0], [3.8, g.length - 2], [0, g.length - 2]], 16); torus(g, 'shaft', [0, 0, g.length - 2.2], 3.6, 0.55); ball(g, dye('#5A4638'), [0, 0, g.length], 2.2); },
    hands(s) { const q = staff(s); return { ...q, weapons: [{ at: q.R, to: q.to, build(g) {
      bar(g, dye('#6B5442', { wear: '#C0A080' }), [0, 0, -22], [0, 0, 22], 1.25); for (const z of [-3, 5, 16]) torus(g, 'brass', [0, 0, z], 1.3, 0.55);
      // A crook that carries a long glass tube filled with light.
      pipe(g, 'brass', [[0, 0, 20], [0, 0, 27], [3.4, 0, 30], [7.4, 0, 28], [8, 0, 25]], 1.05, 30); disc(g, 'brass', [8, 0, 23], 3.8, 1.8, 20); bar(g, lit('#9A6BFF', 1.6), [8, 0, 17], [8, 0, 23.4], 3); bar(g, lit('#54E6F4', 1.7), [8, 0, 10.6], [8, 0, 17], 3); disc(g, 'brass', [8, 0, 8.6], 3.8, 2, 20); for (const a of [0.5, 2.6, 4.7]) bar(g, 'brass', [8 + Math.cos(a) * 3.2, Math.sin(a) * 3.4, 9.6], [8 + Math.cos(a) * 3.2, Math.sin(a) * 3.4, 24], 0.45);
    } }] }; },
  },

  // Siege car: a box with legs, grid of light for a face, mortar on the right shoulder.
  mesh: {
    wide: 12.4, apart: 2.2, neck: [3.4, 1.4, 16.4], upper: 9.5, lower: 9.5,
    thigh(g) { bar(g, 'dark', [0, 0, 0], [0, 0, g.length], 3.6); box(g, 'plate', [0.6, 0, 1], [7, 6.6, 7], 1); }, shin(g) { bar(g, 'steel', [0, 0, 0], [0, 0, g.length], 2.2); box(g, 'plate', [0.8, 0, 1], [7, 7.4, 9], 1.2, undefined, 1.12); box(g, 'flare', [4.6, 0, 2], [0.9, 3.4, 5], 0.3); }, foot: boot('plate', 'gun', { l: 13.5, w: 9, h: 5 }),
    hips(g) { box(g, 'dark', [0, 0, -3.5], [10, 14, 6], 1.4); },
    torso(g, s) {
      box(g, 'plate', [-1, 0, 0.5], [17, 21, 17], 2.4, undefined, 0.88); box(g, 'gun', [7, 0, 2], [3, 14, 12], 1); for (const y of [-4.2, 4.2]) box(g, 'flare', [8.8, y, 3.6], [0.9, 3.4, 8.6], 0.3); box(g, lit('#FF9A2C', 1.4), [8.9, 0, 4], [0.7, 2.6, 7.6], 0.2);
      box(g, 'crate', [-9.6, 0, 2.6], [4.6, 14, 11], 1); bar(g, 'dark', [-8, 7.6, 14], [-9, 8, 26], 2.2); disc(g, 'flare', [-9, 8, 25], 2.8, 2, 16); ball(g, 'ember', [-9, 8, 27], 1.6);
      // Mortar.
      const raise = s.kind === 'cast' ? [1.05, 0.8][s.f] : s.kind === 'strike' ? [0.42, 0.42, 0.42][s.f] : 0.3, kick = (s.kind === 'strike' || s.kind === 'cast') && s.f === 1 ? -4 : 0, m = bone(g, [-2, -9, 21.5], [-2 + Math.cos(raise), -9, 21.5 + Math.sin(raise)], [0, 0, 1]);
      box(g, 'gun', [-2, -9, 14.5], [8, 6.6, 6], 1); bar(m, 'pitch', [0, 0, -11 + kick], [0, 0, 6 + kick], 5.2, 5); bar(m, 'gun', [0, 0, 6 + kick], [0, 0, 21 + kick], 4.4, 5); torus(m, 'flare', [0, 0, 20.6 + kick], 5, 1.4); torus(m, 'flare', [0, 0, 3 + kick], 5.1, 1); disc(m, lit('#FF8420', kick ? 3 : 1.3), [0, 0, 19.4 + kick], 4, 2, 24); disc(m, 'flare', [0, 0, -13 + kick], 4.4, 2.4, 20);
    },
    head(g) {
      box(g, 'soot', [0, 0, -0.5], [12, 11.4, 11], 1.6, undefined, 0.86); box(g, 'flare', [0, 0, 9.4], [9.4, 8.6, 2], 0.7); box(g, 'soot', [0, 0, 10.6], [9.8, 2.4, 1.6], 0.4); box(g, 'gun', [5.6, 0, 1.6], [2, 9.6, 7.6], 0.6); box(g, lit('#FF9A2C', 1.8), [6.4, 0, 2.4], [1, 7.8, 6], 0.2); for (const y of [-2.4, 0, 2.4]) box(g, 'soot', [7, y, 2.2], [0.5, 0.7, 6.4], 0.1); for (const z of [4, 6]) box(g, 'soot', [7, 0, z], [0.5, 8, 0.6], 0.1);
    },
    shoulder(g, side) { if (side > 0) { box(g, 'flare', [0, 2.4, -5], [13, 9.4, 8.4], 1.6, undefined, 0.84); box(g, 'soot', [0, 2.4, 2.8], [7, 4.4, 1.4], 0.4); } else box(g, 'plate', [0, -3.4, -8], [11, 7, 7], 1.4); },
    arm: limb(mat('dark'), 3.8, 3.6), fore(g) { bar(g, 'steel', [0, 0, 0], [0, 0, g.length], 2.6); box(g, 'plate', [0, 0, 0.6], [7.6, 7.6, 7.6], 1.3, undefined, 1.1); ball(g, 'dark', [0, 0, g.length + 0.4], 3.4); },
    hands(s) {
      const b = s.beat, q = { idle: [[8, -16, 1], [8, 16, 1]], walk: [[2 - 6 * b, -16, 1], [2 + 6 * b, 16, 1]] }[s.kind] ?? { strike: [[[9, -14, 12], [10, 12, 5]], [[4, -14, 11], [8, 14, 4]], [[7, -14, 11], [9, 13, 4]]], cast: [[[5, -15, 13], [9, 11, 4]], [[2, -15, 11], [10, 14, 6]]] }[s.kind][s.f];
      return { R: q[0], L: q[1] };
    },
  },

  // Guardian: closed helmet inside a broken ring, layered plates, a shield as tall as the hero.
  pinn: {
    wide: 11.8, apart: 1.8, upper: 9.8, lower: 9.8, neck: [1.6, 0, 19],
    thigh(g) { bar(g, 'obsidian', [0, 0, 0], [0, 0, g.length], 4.2, 3.6); box(g, 'slate', [2, 0, 1], [4.4, 7, 7.6], 1); }, shin(g) { bar(g, 'obsidian', [0, 0, 0], [0, 0, g.length], 3.6); box(g, 'ash', [1.2, 0, -0.6], [6, 7.2, 9], 1.2); box(g, 'lime', [4.4, 0, 1], [0.6, 1.2, 6], 0.2); }, foot: boot('slate', 'obsidian', { l: 12, w: 8, h: 5.6 }),
    hips(g) { box(g, 'obsidian', [0, 0, -3], [10, 14, 6], 1.4); for (const y of [-6.4, 0, 6.4]) box(g, 'slate', [5 - Math.abs(y) * 0.3, y, -7.6], [2, 5.8, 9], 0.7); },
    torso(g, s) {
      for (const [z, w, d] of [[0, 9, 6.4], [5, 11, 7.6], [10, 12.6, 8.6]]) loft(g, mat(z === 10 ? 'ash' : 'slate'), oval(8, d * 0.9, w * 0.9, z, 0, 0.39), oval(8, d, w, z + 5.4, 0.3, 0.39)); loft(g, mat('slate'), oval(8, 8.6, 12.6, 15.4, 0.3, 0.39), oval(8, 5, 7, 19.6, 0, 0.39));
      loft(g, lit('#A6FF3C', 1.5), [[8.4, 0, 8], [8.6, 2.4, 11], [8.6, -2.4, 11]], [[9, 0, 9], [9.4, 1.6, 11], [9.4, -1.6, 11]]); for (const y of [-1, 1]) bar(g, 'lime', [8.7, y * 2.6, 11.6], [7.2, y * 8.6, 15.4], 0.6);
      cape(g, cloth('#2F4A2A', { wear: '#7FB060' }), s, { z: 15, long: 29, w: [8.5, 12], x: -8, trim: null });
    },
    head(g) {
      const h = mat('ash'); loft(g, h, oval(8, 6, 5.4, -1, 0, 0.39), oval(8, 7, 6.4, 6, 0.2, 0.39)); loft(g, h, oval(8, 7, 6.4, 6, 0.2, 0.39), oval(8, 3.8, 2.6, 12.4, -0.6, 0.39)); box(g, 'slate', [-0.4, 0, 10.6], [10, 2.6, 3.4], 0.9);
      box(g, lit('#A6FF3C', 1.7), [6.8, 0, 5.4], [1.2, 9, 1.8], 0.3); box(g, lit('#A6FF3C', 1.7), [7, 0, -0.4], [1, 1.7, 6], 0.3);
      // Ring round the head, broken in four.
      for (const y of [-1, 1]) bar(g, 'ash', [-4, y * 4, 1], [-3.6, y * 11, 11], 0.9); const ring = new THREE.Group(); ring.position.set(-3.6, 0, 7.4); ring.rotation.y = -0.55; g.add(ring); for (let i = 0; i < 4; i++) { const a = add(ring, new THREE.TorusGeometry(13.6, 1.35, 8, 16, 1.02), 'ash', [0, 0, 0]); a.rotation.set(0, Math.PI / 2, 0); a.rotation.order = 'YXZ'; a.rotation.set(0, Math.PI / 2, i * (TAU / 4) + 0.27); const b = add(ring, new THREE.TorusGeometry(11.7, 0.62, 8, 16, 0.86), lit('#A6FF3C', 1.5), [0, 0, 0]); b.rotation.order = 'YXZ'; b.rotation.set(0, Math.PI / 2, i * (TAU / 4) + 0.35); }
    },
    shoulder(g, side) { for (const [z, r] of [[-6.6, 7.6], [-3, 7], [0.4, 5.6]]) { const p = turned(g, z === -3 ? 'ash' : 'slate', [0, side * 1.6, z], [[0, 0], [r, 0], [r * 0.8, 4], [0, 4.4]], 8); p.scale.set(1, 0.92, 1); } torus(g, 'lime', [0, side * 1.6, -2.7], 7, 0.5); },
    arm: limb(mat('obsidian'), 4, 3.6), fore(g) { bar(g, 'obsidian', [0, 0, 0], [0, 0, g.length], 3.6, 3); box(g, 'ash', [0, 0, 1], [6.6, 6.6, 7], 1.3); ball(g, 'obsidian', [0, 0, g.length], 3.2); },
    hands(s) {
      const b = s.beat, q = {
        idle: [{ R: [7, -15, 1], L: [11, 11, 7], n: [1, 0.5, 0] }], walk: [{ R: [1 - 6 * b, -15, 2], L: [11, 11, 7 + b * 0.8], n: [1, 0.55, 0] }],
        strike: [{ R: [-4, -14, 7], L: [7, 9, 8], n: [1, 0.55, 0.1] }, { R: [-3, -14, 6], L: [17, 1, 8], n: [1, -0.36, -0.15] }, { R: [0, -15, 5], L: [15, 3, 7], n: [1, -0.2, -0.1] }],
        cast: [{ R: [9, -6, 12], L: [10, 6, 13], n: [1, 0.2, 0.5] }, { R: [12, -14, 14], L: [15, 2, 7], n: [1, -0.1, 0] }],
      }[s.kind].at(s.kind === 'walk' ? 0 : s.f);
      return { ...q, hint: [[-0.5, 0.8, -0.4], [-0.6, -0.8, -0.4]], weapons: [{ at: q.L, to: q.n, forward: [0, 0, 1], build(g) {
        // The shield stands across the way it points: x is up, y to the side, z outwards.
        const edge = [[21, 0], [18, 8.6], [4, 11.4], [-14, 9.6], [-22, 3.4], [-22, -3.4], [-14, -9.6], [4, -11.4], [18, -8.6]]; plate(g, mat('ash'), edge, 2.4, 2.6, 1); plate(g, mat('obsidian'), edge.map(([x, y]) => [x * 0.86, y * 0.82]), 4.6, 1.2, 0.4);
        // Lattice of light: what goes in must come out.
        const L = lit('#8CFF2E', 1.7), dots = [[14, 0], [8, 5.6], [8, -5.6], [0, 0], [-7, 6], [-7, -6], [-14, 0]]; for (const [x, y] of dots) ball(g, L, [x, y, 6], 1.7); for (const [i, j] of [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [1, 4], [2, 5]]) bar(g, L, [...dots[i], 5.9], [...dots[j], 5.9], 0.62);
      } }] };
    },
  },

  // Ambusher: bent low under a flat shell of stone, crystals along the back, claws to the ground.
  lurker: {
    wide: 11, hunch: 0.62, neck: [7.4, 0, 13.4], nod: 0.42, upper: 11, lower: 11.5, apart: 3.4, low: 1.2,
    thigh(g) { bar(g, dye('#54404F', { wear: '#9A8496' }), [0, 0, 0], [0, 0, g.length], 4.6, 3.6); }, shin(g) { bar(g, dye('#54404F', { wear: '#9A8496' }), [0, 0, 0], [0, 0, g.length], 3.6, 2.8); shard(g, [1.4, 0, 1.5], [4.4, 0, -4], 1.8, 3, 'shaft'); }, foot(g) { box(g, dye('#6C5666', { wear: '#C4AEC0' }), [1.6, 0, -4], [9.5, 7, 4.4], 1.2, undefined, 0.8); for (const y of [-2.2, 0, 2.2]) shard(g, [5, y, -2.4], [10, y * 1.5, -3.6], 1.3, 2, 'tip'); },
    hips(g) { ball(g, dye('#54404F', { wear: '#9A8496' }), [0, 0, 0], 7); },
    torso(g) {
      const stone = dye('#6C5666', { wear: '#C4AEC0' }); loft(g, stone, oval(9, 6.4, 8, -2), oval(9, 8.6, 12.4, 10, 0.4)); loft(g, stone, oval(9, 8.6, 12.4, 10, 0.4), oval(9, 5, 7.4, 18));
      box(g, lit('#8E3CFF', 1.2), [7.2, 0, 3], [2, 1.2, 9], 0.3); for (const y of [-1, 1]) bar(g, lit('#8E3CFF', 1.2), [7.6, y * 0.6, 8], [6.4, y * 6.4, 13], 0.7);
      // Two rows of crystal along the back.
      for (const [x, y, z, h, r, k] of [[-7, 0, 15, 19, 3.6, 1], [-8, 5.6, 12, 14, 3, 2], [-8, -5.6, 12, 15, 3, 3], [-7.6, 0, 6, 14, 3, 4], [-7, 5.4, 3, 9, 2.3, 5], [-7, -5.4, 3, 9, 2.3, 6], [-4, 8.6, 15, 10, 2.4, 7], [-4, -8.6, 15, 10, 2.4, 8]]) shard(g, [x + 2, y * 0.8, z], [x - h * 0.72, y * 1.5, z + h * 0.62], r, k, 'shaft', 'tip');
    },
    head(g) {
      const shell = dye('#9A8492', { wear: '#EADBE6' }); loft(g, dye('#3A2C38'), oval(7, 5, 5.6, -1), oval(7, 6.4, 6.6, 5));
      loft(g, shell, [[10.6, 0, 4.4], [6, 8.8, 4], [-5, 9.6, 3.4], [-9, 0, 3], [-5, -9.6, 3.4], [6, -8.8, 4]], [[5.6, 0, 9.4], [2.4, 4.6, 10], [-4, 5, 9.6], [-6, 0, 9], [-4, -5, 9.6], [2.4, -4.6, 10]]);
      box(g, lit('#8E3CFF', 1), [6, 0, 1.6], [2.4, 10, 1.6], 0.4); for (const y of [-4.4, -2.2, 0, 2.2, 4.4]) ball(g, lit('#C07CFF', 1.9), [9.2 - Math.abs(y) * 0.62, y, 7], 1.3); shard(g, [-2, 0, 8.6], [-7, 0, 17], 2.4, 5, 'shaft', 'tip');
    },
    shoulder(g, side) { loft(g, dye('#836C7C', { wear: '#D8C6D4' }), oval(7, 7.4, 6.8, -5.4, 0, 0.3), oval(7, 4.4, 4, 2.4, 0, 0.3)); shard(g, [-1, side * 2, 0], [-5, side * 9, 9], 2.6, 4, 'shaft', 'tip'); shard(g, [2, side * 3, -1], [2, side * 10, 4], 1.9, 6, 'shaft', 'tip'); },
    arm: limb(dye('#54404F', { wear: '#9A8496' }), 4, 3.6), fore(g) { const m = dye('#6C5666', { wear: '#C4AEC0' }); turned(g, m, [0, 0, 0], [[0, 0], [3.4, 0], [5.6, 7], [4, 11], [0, 11]], 8); },
    hand(g, side) { for (const y of [-3, 0, 3]) shard(g, [0.5, y, g.length - 1], [3, y * 1.6, g.length + 13 - Math.abs(y)], 2, 2 + Math.abs(y), 'tip'); shard(g, [0, side * -3, g.length - 3], [4, side * -7, g.length + 4], 1.6, 3, 'tip'); },
    hands(s) {
      const b = s.beat, q = { idle: [[10, -17, -1], [12, 17, 0]], walk: [[7 - 8 * b, -17, 0], [7 + 8 * b, 17, 0]] }[s.kind] ?? { strike: [[[2, -18, 24], [13, 13, 4]], [[20, -3, 18], [4, 18, 8]], [[17, 9, 9], [2, 18, 9]]], cast: [[[6, -15, 25], [6, 15, 25]], [[19, -11, 9], [19, 11, 9]]] }[s.kind][s.f];
      return { R: q[0], L: q[1], hint: [[-0.3, 1, 0.5], [-0.3, -1, 0.5]] };
    },
  },

  // Delay unit: a brass tank with standpipes for a head and a hand wheel on top, a disc that swings on a pole.
  tide: {
    wide: 10.6, neck: [1, 0, 17.4],
    thigh(g) { bar(g, 'bronze', [0, 0, 0], [0, 0, g.length], 3.6, 3.2); torus(g, 'brass', [0, 0, 5], 3.6, 0.9); }, shin(g) { bar(g, 'bronze', [0, 0, 0], [0, 0, g.length], 3, 3); turned(g, 'ivory', [0, 0, 0], [[0, 0], [3.6, 0], [4.8, 8], [0, 8]], 16); }, foot: boot('brass', 'bronze', { l: 11, w: 7.4, h: 5 }),
    around(g, s) { skirt(g, cloth('#1F5E66', { wear: '#5FC6C6' }), s, { top: s.hip[2] + 1, bottom: 8, r: [6.6, 7.8], R: [10.4, 11.8], gap: 0.75, folds: 8, trim: 'brass' }); },
    torso(g) {
      turned(g, 'bronze', [0, 0, -1], [[0, 0], [6.6, 0], [10.2, 6], [10.4, 12], [7.4, 18], [0, 18]], 32).scale.set(0.82, 1, 1); for (const [z, r] of [[0, 7], [6, 10.3], [12, 10.4]]) torus(g, 'brass', [0, 0, z], r, 0.95).scale.set(0.84, 1, 1);
      // Gauge on the chest, pipes over the shoulders to the tank on the back.
      const o = new THREE.Group(); o.position.set(8.4, 0, 8.6); o.rotation.y = Math.PI / 2; g.add(o); disc(o, 'brass', [0, 0, -1], 4.8, 2.4, 28); disc(o, lit('#2FE0D4', 1.2), [0, 0, 1.2], 3.6, 0.8, 24); bar(o, 'dark', [0, 0, 2.2], [-2.4, 1.6, 2.2], 0.45);
      for (const y of [-1, 1]) { pipe(g, 'brass', [[6, y * 5, 6], [6.6, y * 7.4, 13], [1, y * 6.6, 19], [-7, y * 5, 17], [-9, y * 4.4, 10]], 1.5, 40); bar(g, 'brass', [-9.5, y * 4.4, 0], [-9.5, y * 4.4, 15], 3.9); dome(g, 'brass', [-9.5, y * 4.4, 15], 3.9, 3, 20); torus(g, 'cyan', [-9.5, y * 4.4, 8], 4, 0.7); }
    },
    head(g) {
      turned(g, dye(NAVY2, { metal: 0.6, wear: '#9FB2E0' }), [0, 0, 0], [[0, 0], [6, 0], [7.2, 3], [7.2, 9], [5.4, 12.4], [0, 13]], 28); for (const [z, r] of [[1.4, 6.8], [9.6, 7.3]]) torus(g, 'brass', [0, 0, z], r, 1);
      // Three standpipes where a face would be, each filled to another height.
      box(g, 'brass', [6.6, 0, 1.8], [2.4, 9.4, 7.6], 0.6); for (const [y, h] of [[-2.9, 3.4], [0, 5.8], [2.9, 4.6]]) { bar(g, 'dark', [7.9, y, 2.4], [7.9, y, 8.8], 1.25); bar(g, lit('#3CF0E6', 1.8), [8.15, y, 2.4], [8.15, y, 2.4 + h], 1.3); } for (const y of [-1, 1]) { ball(g, 'brass', [0, y * 7, 5], 2.6); }
      bar(g, 'brass', [0, 0, 12.6], [0, 0, 16.4], 1.3); torus(g, 'gold', [0, 0, 16.8], 6.2, 1.05); for (const a of [0, 1.05, 2.1]) bar(g, 'brass', [Math.cos(a) * 6, Math.sin(a) * 6, 16.8], [-Math.cos(a) * 6, -Math.sin(a) * 6, 16.8], 0.8);
    },
    shoulder(g, side) { dome(g, dye('#24717A', { metal: 0.5, wear: '#8FE0DE' }), [0, side, -4], 6.8, 6.2, 22); torus(g, 'brass', [0, side, -3.8], 6.5, 1); disc(g, 'brass', [0, side, 1.4], 1.8, 1.4, 12); },
    arm: limb(mat('bronze'), 3.2, 3), fore(g) { bar(g, 'bronze', [0, 0, 0], [0, 0, g.length], 2.8); turned(g, dye('#24717A', { metal: 0.5, wear: '#8FE0DE' }), [0, 0, 1], [[0, 0], [3.4, 0], [4.6, 6.5], [0, 6.5]], 16); torus(g, 'brass', [0, 0, 7.6], 4.2, 0.8); ball(g, 'brass', [0, 0, g.length], 2.7); },
    hands(s) { const q = staff(s), swing = { idle: 0.25, walk: 0.55 * s.beat, strike: [-0.9, 0.5, 0.9][s.f], cast: [0, 0.8][s.f] }[s.kind]; return { ...q, weapons: [{ at: q.R, to: q.to, build(g) {
      bar(g, 'bronze', [0, 0, -22], [0, 0, 24], 1.4); for (const z of [-20, -4, 5]) disc(g, 'brass', [0, 0, z], 2.2, 1.8, 16);
      // Yoke with a heavy crescent pendulum.
      const o = new THREE.Group(); o.position.set(0, 0, 24); o.rotation.y = swing * 0.5; g.add(o); disc(o, 'brass', [0, 0, -1], 2.8, 3, 16); const w = new THREE.Group(); w.rotation.x = Math.PI / 2; o.add(w); w.position.z = 0;
      torus(w, 'brass', [0, 0, 0], 9.6, 1.5); disc(w, lit('#1FB8C0', 0.7, { metal: 0.4 }), [0, 0, -0.6], 8.4, 1.2, 36); for (const r of [6.4, 3.8]) torus(w, lit('#7CFFF4', 1.6), [0, 0, 0], r, 0.62); ball(w, 'gold', [0, 0, 0], 2.2);
    } }] }; },
  },
};
HEROES.tide.half = 78; HEROES.eos.size = 0.93; HEROES.zhou.size = 1.02; HEROES.pinn.size = 1.04;

/** Every hero has the same frames; each of them is one part with its own headings. */
const FRAMES = { idle: 1, walk: 6, strike: 3, cast: 2 };
export const SPRITES = Object.fromEntries(Object.entries(HEROES).map(([id, dress]) => [id, Object.fromEntries(Object.entries(FRAMES).flatMap(([kind, n]) => Array.from({ length: n }, (_, f) => [`${kind}/${f}`, { half: dress.half ?? HALF, turns: 16, build: () => body(kind, f, dress) }])))]));
