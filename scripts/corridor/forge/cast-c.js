// Two of the ten figures: Lurker and Tide. Units are px of the world: +x forward, +y left, +z up; a head sits on its neck at z = 0.
import { S, TAU, ball, bar, box, disc, dye, lit, pipe, sculpt, thin, torus, turned } from '/forge/sculpt.js';
import { armour, boot, cloth, collar, crystal, eye, fist, guard, hull, pair, sleeve, spot } from '/forge/wear.js';

// ---- Lurker: a hill that walks. Flat stone for a hat, a row of lights, crystals along the back, claws -------------------------------------
const ROCK = dye('#6C6872', { metal: 0.05, wear: '#FFFFFF', grime: 0.5 }), SLAB = dye('#8A8378', { metal: 0.04, wear: '#FFFFFF', grime: 0.7 }), DARK = dye('#3D3846', { wear: '#FFFFFF' }), VEIN = lit('#A34DFF', 1.7), GEM = lit('#8E45E0', 1.25);
const boulder = (g, material, at, r, chisel = 4) => { const [a, b, c] = r, f = S.meet(S.egg([0, 0, 0], r), S.box([0, 0, 0], [a * 0.9, b * 0.88, c * 0.9], 0.3)), o = sculpt(g, material, f, { lo: [-a - 2, -b - 2, -c - 2], hi: [a + 2, b + 2, c + 2], cell: Math.max(1.3, Math.min(a, b, c) * 0.3), chisel }); o.position.set(...at); return o; };
export const lurker = {
  thigh(g, side, l) { sleeve(g, DARK, 4.8, 4, l); boulder(g, ROCK, [2, -side * 0.6, 4.4], [4.6, 5, 6]); },
  shin(g, side, l) { sleeve(g, DARK, 4, 3.8, l); boulder(g, ROCK, [1.4, 0, 6.4], [4.6, 4.8, 6]); boulder(g, SLAB, [4.4, 0, 0.2], [2.6, 3.4, 3.4], 2.6); },
  foot(g) { boulder(g, ROCK, [2, 0, -1], [7.4, 5.4, 4]); for (const y of [-2.8, 0, 2.8]) hull(g, SLAB, [[6.4, y - 1.4, -4], [6.4, y + 1.4, -4], [6, y + 1.2, -0.6], [6, y - 1.2, -0.6]], [[11, y * 1.15 - 0.3, -4], [11, y * 1.15 + 0.3, -4], [10, y * 1.15 + 0.3, -3], [10, y * 1.15 - 0.3, -3]]); },
  hips(g) { sculpt(g, DARK, S.block(-5, 4, [5, 7], [6.4, 8.6], { r: 2 }), { lo: [-9, -11, -7], hi: [9, 11, 7], cell: 1.6, chisel: 3 }); boulder(g, ROCK, [5, 0, -2.4], [3.4, 5, 5]); pair((y) => boulder(g, ROCK, [-0.6, y * 7.6, -2], [5, 3.4, 5.4])); collar(g, cloth('#4C3A6A'), { r: [7.6, 10.6], z: [2.6, -9], gap: 0.6, wide: 1.1, n: 30 }); },
  torso(g) {
    sculpt(g, DARK, S.melt(2, S.egg([0, 0, 5], [7.4, 9, 7.4]), S.egg([1, 0, 12.4], [8.4, 11.4, 7])), { lo: [-11, -14, -5], hi: [12, 14, 22], cell: 1.7, chisel: 3.4 }); boulder(g, ROCK, [5.8, 5, 11.4], [4.6, 5.6, 5]); boulder(g, ROCK, [5.8, -5, 11.4], [4.6, 5.6, 5]); boulder(g, SLAB, [6.4, 0, 5], [3.4, 5.4, 3.8]); for (const y of [-1, 1]) pipe(g, VEIN, [[9.4, y * 0.4, 14.6], [9.6, y * 0.8, 9], [8.6, y * 3.6, 6.4], [6, y * 6.4, 6]], 0.45, 14);
    boulder(g, ROCK, [-5.4, 0, 12], [6, 9.6, 7]); boulder(g, SLAB, [-3.4, 0, 17.4], [6, 8, 3.6]); pair((y) => pipe(g, cloth('#4C3A6A'), [[6.4, y * 8, 16], [8, y * 3, 13.8], [8.2, 0, 13.4]], 1.7, 12));
    // Rows of crystal down the spine, the tallest between the shoulders.
    for (const [x, y, z, a, b, c, r, h] of [[-5, 3.4, 18.4, -0.55, 0.3, 1, 2.5, 15], [-5.6, -3, 18.2, -0.6, -0.26, 1, 2.6, 17], [-8.6, 0.6, 16, -0.9, 0.05, 0.9, 2.5, 14], [-9, 5.4, 13.4, -1, 0.55, 0.7, 2, 10], [-9.2, -5.4, 13.2, -1, -0.5, 0.7, 2.1, 11], [-10.4, 1.6, 9.6, -1, 0.15, 0.45, 2, 9], [-10, -2.6, 8.4, -1, -0.25, 0.35, 1.8, 8], [-2.4, 6.4, 18.4, -0.35, 0.7, 1, 1.8, 9], [-2.4, -6.6, 18.4, -0.35, -0.7, 1, 1.8, 9]]) crystal(g, h > 12 ? VEIN : GEM, [x, y, z], [a, b, c], r, h);
  },
  head(g) {
    boulder(g, ROCK, [-0.4, 0, 3.4], [6, 6, 5.6], 3); hull(g, DARK, [[6.6, 4.2, 3.2], [6.6, -4.2, 3.2], [1, -6, 3.4], [1, 6, 3.4]], [[7, 4.6, 7.6], [7, -4.6, 7.6], [1, -6.4, 7.8], [1, 6.4, 7.8]]); for (const [y, r] of [[-3.6, 0.7], [-1.3, 0.95], [1.3, 0.95], [3.6, 0.7]]) ball(g, VEIN, [7, y, 5.4], r);
    // Jaw of two stones, and the cap: one wide slab, higher in the middle.
    boulder(g, SLAB, [5, 0, -0.4], [4, 5, 3.2], 2.4); pair((y) => { boulder(g, ROCK, [3.4, y * 4.4, 0.4], [3.6, 2.6, 3.4], 2.4); hull(g, SLAB, [[7.6, y * 1.2, 0.4], [8.8, y * 1.8, 0.4], [7.6, y * 3.4, 0.4], [6.6, y * 2.2, 0.4]], [[8.8, y * 1.9, 3.4], [9, y * 2, 3.4], [8.8, y * 2.2, 3.4], [8.6, y * 2, 3.4]]); });
    const rim = Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU, k = 1 + 0.1 * Math.sin(i * 2.7 + 1); return [Math.cos(a) * 12.4 * k - 1, Math.sin(a) * 13 * k]; }), at = (k, z, dx = 0) => rim.map(([x, y], i) => [x * k + dx, y * k, z + 0.5 * Math.sin(i * 1.9)]);
    hull(g, SLAB, at(0.9, 6.2), at(1, 7.8)); hull(g, SLAB, at(1, 7.8), at(0.62, 11.2, -0.6)); hull(g, ROCK, at(0.62, 11.2, -0.6), at(0.24, 13.2, -1)); for (const [x, y, a, b, h] of [[-6, 3.4, -0.4, 0.3, 5], [-5, -2.6, -0.3, -0.3, 6], [-7.4, -0.4, -0.6, 0, 4.4]]) crystal(g, GEM, [x, y, 10], [a, b, 1], 1.3, h);
  },
  shoulder(g, side) { boulder(g, ROCK, [0, side * 2.4, -0.6], [7.4, 6.6, 6], 4.6); boulder(g, SLAB, [0.4, side * 3.4, 3.4], [5.4, 4.8, 3]); for (const [x, r, h] of [[-2.4, 1.6, 8], [1.4, 1.3, 6]]) crystal(g, VEIN, [x, side * 4, 4.6], [-0.2, side * 0.55, 1], r, h); },
  arm(g, side, l) { sleeve(g, DARK, 4.2, 3.6, l); boulder(g, ROCK, [0, 0, l * 0.6], [4.6, 4.4, 4.4]); },
  fore(g, side, l) {
    sleeve(g, DARK, 3.6, 3.4, l); boulder(g, ROCK, [0.4, 0, l * 0.5], [5.4, 5.4, 6.4]); boulder(g, SLAB, [2.6, 0, l * 0.36], [3.4, 4, 5], 2.6); crystal(g, GEM, [-3.4, 0, l * 0.4], [-1, 0, -0.5], 1.4, 6);
    // Three claws and a thumb.
    boulder(g, DARK, [0.4, 0, l + 1.4], [3.6, 4, 3.4], 2.4);
    for (const [x, y] of [[1.8, -2.8], [2.6, 0], [1.8, 2.8], [-2.4, 0]]) {
      const Y = y * 1.2, z = l + 6.5, ring = (k, h, dx) => [[x - k + dx, Y - k, h], [x + k + dx, Y - k, h], [x + k + dx, Y + k, h], [x - k + dx, Y + k, h]];
      hull(g, ROCK, ring(1.3, l + 2, 0), ring(1, z, 0.6)); hull(g, VEIN, ring(0.85, z - 0.2, 0.6), ring(0.1, l + 12, 2.3));
    }
  },
};

// ---- Tide: a tank of brass and dark blue with three standpipes for a face, a hand wheel on top, a staff with a swinging disc ---------------
const BLUE = armour('#33456F', 0.45), GILT = armour('#C08A2C', 0.95), WATER = lit('#3BE6E0', 1.6), EBON = dye('#0E141F'), NAPE = cloth('#25304E'); thin.set(GILT, 0.55);
export const tide = {
  thigh(g, side, l) { bar(g, 'rubber', [0, 0, 0], [0, 0, l], 4, 3.6, 9); guard(g, BLUE, { r: 5.2, r2: 4.7, z: [1, 9], w: 1.4, trim: GILT }); },
  shin(g, side, l) { bar(g, 'rubber', [0, 0, 0], [0, 0, l], 3.6, 3.4, 9); turned(g, BLUE, [0, 0, 2], [[0, 0], [4.2, 0], [5, 4], [4.6, 9.6], [0, 9.6]], 9); torus(g, GILT, [0, 0, 6], 4.9, 0.7); turned(spot(g, [3.4, 0, 0.4], [0, Math.PI / 2, 0]), GILT, [0, 0, 0], [[0, 0], [2.6, 0], [2, 1.8], [0, 1.8]], 8); },
  foot: boot(BLUE, GILT, { l: 12.4, w: 8, h: 6, cuff: GILT }),
  hips(g) {
    sculpt(g, NAPE, S.block(-5, 3, [4.8, 6.4], [6, 7.6], { r: 1.8 }), { lo: [-8, -10, -7], hi: [8, 10, 6], cell: 1.5, chisel: 2.6 }); turned(g, GILT, [0, 0, 0.6], [[0, 0], [8, 0], [8.5, 1.4], [8, 2.8], [0, 2.8]], 14).scale.set(0.92, 1.08, 1); eye(g, GILT, WATER, [7.4, 0, 2], 1.8);
    for (const a of [0.7, 1.57, 2.5]) pair((y) => { const c = Math.cos(a), n = Math.sin(a) * y, q = (k, w, z) => [c * k - n * w, n * k + c * w * 1.05, z]; hull(g, BLUE, [q(6.6, 3, 0.6), q(6.6, -3, 0.6), q(7.8, -2.8, 0.6), q(7.8, 2.8, 0.6)], [q(8.6, 3.4, -9), q(8.6, -3.4, -9), q(9.8, -3, -8.6), q(9.8, 3, -8.6)]); pipe(g, GILT, [q(9.3, 3.4, -9), q(9.8, 0, -9.4), q(9.3, -3.4, -9)], 0.6, 6); });
  },
  torso(g) {
    sculpt(g, BLUE, S.melt(1.6, S.egg([0, 0, 6], [8, 9, 8.6]), S.block(8, 16.6, [6.8, 9.6], [5.6, 8], { r: 2 })), { lo: [-11, -12, -5], hi: [11, 12, 20], cell: 1.45, chisel: 3.6 }); for (const z of [2.4, 12]) torus(g, GILT, [0, 0, z], z < 5 ? 7.9 : 7.7, 0.8).scale.set(1, z < 5 ? 1.12 : 1.24, 1);
    // Gauge in the chest, and the large pipes that go from it over the shoulders.
    { const o = spot(g, [6.8, 0, 7.2], [0, Math.PI / 2 - 0.06, 0]); turned(o, GILT, [0, 0, 0], [[0, 0], [4.6, 0], [4.6, 1.8], [3.8, 2.4], [3.6, 1.4], [0, 1.4]], 16); disc(o, dye('#D9D2BE', { wear: '#FFFFFF' }), [0, 0, 0.9], 3.6, 0.7, 14); box(o, EBON, [0.9, 0.6, 1.6], [3, 0.5, 0.4], 0.1, [0, 0, 0.6]); for (let i = 0; i < 5; i++) { const a = -1 + i * 0.5 + Math.PI; ball(o, EBON, [Math.cos(a) * 2.8, Math.sin(a) * 2.8, 1.6], 0.32); } }
    pair((y) => { pipe(g, GILT, [[8, y * 4.6, 4], [10.4, y * 5.8, 9.4], [8.4, y * 6, 16.4], [3.4, y * 5.4, 19.4]], 1.5, 22); torus(g, GILT, [9.9, y * 5.8, 10.4], 1.6, 0.7, [0.2, 0.2, 0]); turned(g, WATER, [-8.2, y * 4.6, 2], [[0, 0], [2.6, 0], [2.6, 13], [0, 13]], 9); for (const z of [0.6, 7.4, 14.6]) turned(g, GILT, [-8.2, y * 4.6, z], [[0, 0], [3.2, 0], [3.2, 1.8], [0, 1.8]], 9); });
    box(g, BLUE, [-7, 0, 1], [4, 5, 13], 0.8); turned(g, GILT, [1, 0, 15], [[0, 0], [7.4, 0], [7.8, 1.6], [6.6, 3.4], [0, 3.4]], 10);
  },
  head(g) {
    sculpt(g, BLUE, S.melt(0.8, S.block(1, 13, [6.2, 6], [6.6, 6.4], { r: 1.2 }), S.egg([0, 0, 13], [6.4, 6.2, 4.6])), { lo: [-9, -9, -2], hi: [9, 9, 20], cell: 1.2, chisel: 3.4 }); for (const [z, r] of [[0, 7], [12.6, 7.2]]) turned(g, GILT, [0, 0, z], [[0, 0], [r - 0.4, 0], [r, 0.9], [r - 0.4, 1.9], [0, 1.9]], 8);
    // Window with three standpipes, each with its own level.
    hull(g, GILT, [[6, 5.2, 2.4], [8, 4.8, 2.6], [8, -4.8, 2.6], [6, -5.2, 2.4]], [[6, 5.2, 12.6], [8, 4.8, 12.4], [8, -4.8, 12.4], [6, -5.2, 12.6]]); box(g, EBON, [7.4, 0, 3.4], [1.6, 8.2, 8.2], 0.2);
    for (const [y, h] of [[-2.7, 6.8], [0, 4.6], [2.7, 3]]) { bar(g, WATER, [8.4, y, 3.8], [8.4, y, 3.8 + h], 0.95, 0.95, 8); bar(g, dye('#2C3A4C', { metal: 0.3 }), [8.4, y, 3.8 + h], [8.4, y, 11.2], 0.9, 0.9, 8); for (const z of [3.4, 11]) disc(g, GILT, [8.4, y, z], 1.25, 0.8, 8); }
    pair((y) => { const o = spot(g, [-0.4, y * 6, 6.6], [-y * Math.PI / 2, 0, 0]); turned(o, GILT, [0, 0, 0], [[0, 0], [3, 0], [3, 1.4], [2, 1.8], [2, 3], [2.6, 3.2], [2.6, 4.2], [0, 4.2]], 8); });
    bar(g, GILT, [0, 0, 16], [0, 0, 21], 1.2, 1, 8); torus(g, GILT, [0, 0, 21], 5.6, 0.85); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI; bar(g, GILT, [Math.cos(a) * 5.4, Math.sin(a) * 5.4, 21], [-Math.cos(a) * 5.4, -Math.sin(a) * 5.4, 21], 0.6, 0.6, 6); } ball(g, WATER, [0, 0, 21.6], 1.3);
  },
  shoulder(g, side) { sculpt(g, BLUE, S.cut(S.egg([0, side * 1.8, -2.2], [6.8, 6, 6]), S.under([0, 0, -4], [0, 0, 1])), { lo: [-9, -9, -6], hi: [9, 9, 6], cell: 1.35, chisel: 3.4 }); torus(g, GILT, [0, side * 1.8, -3.8], 6.2, 0.85).scale.set(1.08, 0.96, 1); turned(spot(g, [0, side * 6.4, -0.6], [-side * 1.1, 0, 0]), GILT, [0, 0, 0], [[0, 0], [2.4, 0], [2, 1.4], [0, 1.4]], 6); },
  arm(g, side, l) { bar(g, 'rubber', [0, 0, 0], [0, 0, l], 3.5, 3.3, 9); for (const z of [3, 5.4, 7.8]) torus(g, NAPE, [0, 0, z], 3.4, 0.7); },
  fore(g, side, l) { bar(g, 'rubber', [0, 0, 0], [0, 0, l], 3, 2.6, 9); turned(g, BLUE, [0, 0, -0.4], [[0, 0], [3.4, 0], [4.8, 5], [4.4, 7.6], [0, 7.6]], 9); torus(g, GILT, [0, 0, 7], 4.5, 0.75); torus(g, GILT, [0, 0, 0.2], 3.5, 0.6); fist(g, dye('#4A3626', { wear: '#FFFFFF' }), l, 2.6); },
  weapons: [(g) => {
    bar(g, dye('#3E3348', { metal: 0.3, wear: '#FFFFFF' }), [0, 0, -30], [0, 0, 20], 1.3, 1.3, 8); turned(g, GILT, [0, 0, -32], [[0, 0], [0.6, 0], [2.2, 3], [1.7, 4.6], [0, 4.6]], 8); for (const z of [-12, 5, 10]) turned(g, GILT, [0, 0, z], [[0, 0], [1.8, 0], [2.3, 0.9], [1.8, 1.8], [0, 1.8]], 8); turned(g, GILT, [0, 0, 17], [[0, 0], [2, 0], [2.8, 2.4], [1.6, 4], [0, 4]], 8);
    pair((y) => pipe(g, GILT, [[0, y * 1, 20], [0, y * 6.6, 18.6], [0, y * 9.6, 24], [0, y * 8.4, 31], [0, y * 3, 34.6], [0, 0, 35]], 1.15, 20)); bar(g, GILT, [0, -3, 35], [0, 3, 35], 1.4, 1.4, 8);
  }],
  // Disc of a pendulum with water in it.
  own: [(g) => { bar(g, 'steel', [0, 0, 9.4], [0, 0, 2], 0.5, 0.5, 6); const o = spot(g, [0, 0, 0], [0, Math.PI / 2, 0]); turned(o, GILT, [0, 0, -1.3], [[0, 0], [5.2, 0], [5.6, 1.3], [5.2, 2.6], [0, 2.6]], 16); for (const z of [-1.7, 1]) disc(o, WATER, [0, 0, z], 3.9, 0.7, 14); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; for (const z of [-1.4, 1.4]) ball(o, GILT, [Math.cos(a) * 4.6, Math.sin(a) * 4.6, z], 0.5); } }],
};
