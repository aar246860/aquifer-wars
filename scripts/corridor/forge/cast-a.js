// Five of the ten figures. Units are px of the world: +x forward, +y left, +z up; a head sits on its neck at z = 0.
import { F, S, THREE, TAU, ball, bar, bolts, box, disc, dome, dye, lit, mat, oval, pipe, plate, sculpt, sheet, slab, thin, torus, turned } from '/forge/sculpt.js';
import { armour, boot, cape, cloth, collar, crystal, eye, fist, guard, hull, pair, skirt, sleeve, spot } from '/forge/wear.js';

const NAVY = armour('#33456F', 0.42), DEEP = cloth('#25304E'), GOLD = armour('#C08A2C', 0.95), STEEL = armour('#5B656E', 0.7), IRON = armour('#383F46', 0.62); thin.set(GOLD, 0.58);

// ---- Zhou: hard hat, beard, ocular with four lights, furnace in the chest, the head of a pump jack as a maul -----------------------
const SKIN = dye('#B8704F', { wear: '#FFFFFF' }), BEARD = dye('#4A2C1C', { wear: '#FFFFFF' }), ORANGE = armour('#E0701E', 0.25, { grime: 0.8 });
export const zhou = {
  thigh(g, side, l) { sleeve(g, dye('#4B3F38', { wear: '#FFFFFF' }), 4.8, 4.1, l); guard(g, IRON, { r: 5.6, r2: 5, z: [1.5, 9], w: 1.2 }); bolts(g, [], 0.5); },
  shin(g, side, l) { bar(g, 'rubber', [0, 0, 0], [0, 0, l], 3.8, 3.4); guard(g, STEEL, { r: 5, r2: 5.8, z: [0.5, 10.5], w: 1.7, rise: 1.4 }); hull(g, ORANGE, [[6.6, 2.6, -2.6], [3, 3.6, -2], [3, -3.6, -2], [6.6, -2.6, -2.6]], [[7, 2, 2], [3.4, 3.4, 3], [3.4, -3.4, 3], [7, -2, 2]]); },
  foot: boot(IRON, STEEL, { l: 13.5, w: 9, h: 6.4, cuff: ORANGE }),
  hips(g) {
    sculpt(g, dye('#4B3F38', { wear: '#FFFFFF' }), S.block(-5.5, 3, [5, 7.4], [6.4, 8.6], { r: 1.6 }), { lo: [-9, -11, -8], hi: [9, 11, 6], cell: 1.5, chisel: 2.6 }); turned(g, IRON, [0, 0, 0.6], [[0, 0], [8.6, 0], [9, 1.6], [8.6, 3.2], [0, 3.2]], 10).scale.set(0.82, 1.06, 1);
    hull(g, ORANGE, [[8.6, 2.6, -0.4], [8.6, -2.6, -0.4], [6.6, -3, -0.4], [6.6, 3, -0.4]], [[8.8, 3, 4], [8.8, -3, 4], [6.6, -3.2, 4], [6.6, 3.2, 4]]); slab(g, IRON, [[6.4, 0], [8.2, -1], [7.4, -9.4], [5.6, -9]], 7, 0.6); pair((y) => { box(g, dye('#6B4A32', { wear: '#FFFFFF' }), [-1, y * 9.4, -5.4], [6, 3.2, 6], 0.9); box(g, GOLD, [-1, y * 11, -2.6], [1.8, 0.6, 1.4], 0.2); });
  },
  torso(g) {
    sculpt(g, IRON, S.melt(1.4, S.block(-1, 8, [6, 8.4], [8.4, 12], { r: 1.6 }), S.block(7, 17.5, [8.6, 13], [6.2, 9.4], { r: 2 })), { lo: [-11, -16, -4], hi: [11, 16, 20], cell: 1.5, chisel: 4.2, fine: F.seams([5.4, 14.4], 0.5, 0.4) });
    // Furnace door on the chest: bars in front of the fire.
    hull(g, STEEL, [[8, 6, 2.4], [10.6, 5, 2.8], [10.6, -5, 2.8], [8, -6, 2.4]], [[7, 7.4, 14], [10, 6.2, 13.4], [10, -6.2, 13.4], [7, -7.4, 14]]); hull(g, lit('#FF9A22', 1.7), [[10.2, 3.8, 4.4], [11, 3.6, 4.6], [11, -3.6, 4.6], [10.2, -3.8, 4.4]], [[9.6, 4.6, 11.6], [10.6, 4.4, 11.4], [10.6, -4.4, 11.4], [9.6, -4.6, 11.6]]);
    for (const y of [-2.7, 0, 2.7]) bar(g, IRON, [11.3, y * 0.9, 3.8], [10.8, y * 1.1, 12.2], 0.55, 0.55, 6); bolts(g, [], 0.6); for (const y of [-1, 1]) for (const z of [3.6, 12.6]) ball(g, 'steel', [10.7 - (z > 9 ? 0.3 : 0), y * (z > 9 ? 5.4 : 4.5), z], 0.62);
    // Collar of bolted steel.
    turned(g, STEEL, [0.6, 0, 14.6], [[5, 0], [9.6, 0], [9.8, 4.6], [8.8, 5.6], [7.4, 5.4], [6.6, 2]], 8).scale.set(0.96, 1.05, 1); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; ball(g, 'steel', [0.6 + Math.cos(a) * 9, Math.sin(a) * 9.8, 17], 0.75); }
    // Boiler and two stacks on the back.
    sculpt(g, STEEL, S.block(0, 15, [3.4, 7], [3.6, 7.6], { r: 1.6, x0: -10, x1: -10.6 }), { lo: [-16, -10, -2], hi: [-5, 10, 17], cell: 1.6, chisel: 4 }); for (const z of [4, 10]) box(g, ORANGE, [-10.4, 0, z], [8.2, 16.4, 1.5], 0.4);
    pair((y) => { turned(g, IRON, [-11.4, y * 4.4, 13], [[0, 0], [2.9, 0], [2.5, 2], [2.3, 9], [3.2, 9.4], [3.2, 11.6], [2.4, 11.6], [2.2, 10], [0, 10]], 10); disc(g, lit('#FF6A1E', 1.5), [-11.4, y * 4.4, 22.8], 2.1, 0.7, 10); });
  },
  head(g) {
    const skull = S.melt(1.1, S.egg([0, 0, 6.2], [6.1, 5.6, 6.6]), S.block(0, 6, [4.2, 4.4], [5.4, 5], { x0: 1, x1: 0.6, r: 1.6 }), S.rod([5.4, -3, 7.9], [5.4, 3, 7.9], 1), S.twin(S.ball([4.4, 3.2, 5], 1.9)));
    sculpt(g, SKIN, S.melt(0.5, S.cut(skull, S.twin(S.ball([7, 2.5, 6.5], 1.45))), S.rod([5.8, 0, 7.4], [7.7, 0, 4.9], 0.75, 1.25), S.twin(S.ball([6.9, 1.05, 4.6], 0.75))), { lo: [-8, -8, -2], hi: [10, 8, 14], cell: 0.85, chisel: 1.7 });
    ball(g, dye('#F2E6D2'), [5.5, 2.4, 6.5], 1.15); ball(g, dye('#20140E'), [6.35, 2.4, 6.5], 0.55); hull(g, BEARD, [[6, 1, 7.5], [7, 1.2, 7.6], [6.2, 4.4, 8.2], [5, 4.6, 8.2]], [[5.8, 1, 8.5], [6.7, 1.3, 8.7], [6, 4.4, 9.3], [4.8, 4.6, 9.2]]);
    // Beard in square locks, moustache over it.
    sculpt(g, BEARD, S.cut(S.melt(0.7, S.block(-5.4, 3, [3, 3.4], [4.6, 5.6], { x0: 4.4, x1: 2.6, r: 1 }), S.twin(S.rod([7.2, 0.9, 3.4], [6, 4.4, 1.2], 1.25, 0.9)), S.twin(S.rod([1, 5.5, 7.4], [2.2, 5, 1], 1, 1.5))), S.egg([7.8, 0, 1.75], [1.4, 1.9, 0.55])), { lo: [-4, -8, -8], hi: [10, 8, 10], cell: 0.85, chisel: 1.8, fine: F.strands(8, 0.34, 0, 0.5) });
    // Hard hat with stripes and a ridge.
    const shell = S.meet(S.egg([-0.4, 0, 8.2], [7.7, 7.2, 8]), S.under([0, 0, 8.4], [0.06, 0, -1])); sculpt(g, IRON, S.melt(0.5, shell, S.box([-0.6, 0, 14.8], [6.4, 1.5, 1.5], 0.6)), { lo: [-10, -9, 6], hi: [9, 9, 19], cell: 1, chisel: 3 });
    plate(g, STEEL, [[-7.8, 4.6], [-3, 7.9], [4, 7.7], [9.4, 5.2], [10.8, 0], [9.4, -5.2], [4, -7.7], [-3, -7.9], [-7.8, -4.6], [-8.6, 0]], 7.4, 1.7, 0.5); pair((y) => { for (const x of [-2.6, 1.6]) hull(g, ORANGE, [[x + 2.4, y * 7.1, 9.4], [x + 0.2, y * 7.4, 9.4], [x - 0.6, y * 6.4, 9.4], [x + 1.6, y * 6.2, 9.4]], [[x + 1, y * 4.3, 14.9], [x - 1.2, y * 4.5, 14.9], [x - 1.4, y * 3.2, 14.6], [x + 0.8, y * 3, 14.6]]); });
    for (const x of [-5, -0.6, 3.8]) ball(g, 'steel', [x, 0, 16.4 - Math.abs(x + 0.6) * 0.16], 0.85);
    // Ocular over the right eye, ear defenders.
    box(g, IRON, [6.4, -2.7, 4.4], [3.6, 4.6, 4.2], 0.7); for (const [y, z] of [[-1.8, 5.5], [-3.6, 5.5], [-1.8, 7.3], [-3.6, 7.3]]) box(g, lit('#FFD23C', 1.9), [8.1, y, z - 0.6], [0.7, 1.15, 1.2], 0.3); bar(g, 'steel', [5, -4.8, 6.6], [0, -6.2, 6.6], 0.8);
    pair((y) => { const o = new THREE.Group(); o.position.set(-0.6, y * 5.4, 4.8); o.rotation.x = -y * Math.PI / 2; g.add(o); turned(o, IRON, [0, 0, 0], [[0, 0], [3.8, 0], [3.8, 1.8], [2.8, 2.9], [0, 2.9]], 8); disc(o, ORANGE, [0, 0, 2.4], 1.7, 1, 8); });
  },
  shoulder(g, side) {
    sculpt(g, STEEL, S.block(-5.4, 5, [7.4, 6.4], [5.4, 4.4], { r: 1.2 }), { lo: [-10, -9, -8], hi: [10, 9, 7], cell: 1.35, chisel: 3.4 }); g.children[0].position.y = side * 2.6;
    hull(g, ORANGE, [[6.4, side * 8.8, -5.4], [-6.4, side * 8.8, -5.4], [-6.4, side * 9.8, -5], [6.4, side * 9.8, -5]], [[4.6, side * 6.4, 2.6], [-4.6, side * 6.4, 2.6], [-4.4, side * 7.6, 3], [4.4, side * 7.6, 3]]); for (const x of [-4.6, 4.6]) { ball(g, 'steel', [x * 1.18, side * 9.7, -3.6], 0.8); ball(g, 'steel', [x * 0.9, side * 1, 5], 0.8); }
  },
  arm(g, side, l) { sleeve(g, dye('#4B3F38', { wear: '#FFFFFF' }), 4.6, 4, l); },
  fore(g, side, l) { sculpt(g, SKIN, S.rod([0, 0, 0], [0, 0, l], 3.7, 2.7), { lo: [-5, -5, -5], hi: [5, 5, 14], cell: 1.3, chisel: 2.2 }); turned(g, IRON, [0, 0, 1.2], [[0, 0], [4.6, 0], [5.6, 5.4], [5, 6.4], [0, 6.4]], 8); torus(g, ORANGE, [0, 0, 6.2], 5.1, 0.8); fist(g, dye('#3A302A', { wear: '#FFFFFF' }), l, 3); },
  weapons: [(g) => {
    bar(g, 'steel', [0, 0, -12], [0, 0, 22], 1.35); turned(g, ORANGE, [0, 0, -15], [[0, 0], [2, 0], [3, 1.4], [2.4, 4], [0, 4]], 8); for (const z of [0, 12]) for (let i = -2; i < 3; i++) torus(g, dye('#5A3A26', { wear: '#FFFFFF' }), [0, 0, z + i * 1.5], 1.45, 0.72);
    // The horse head of a pump jack: flat hammer in front, curved beak behind.
    sculpt(g, IRON, S.block(17, 29.5, [6.6, 5], [7.2, 5.6], { r: 1 }), { lo: [-10, -8, 15], hi: [10, 8, 32], cell: 1.4, chisel: 3.6 }); hull(g, STEEL, [[6.6, 6, 16.4], [6.6, -6, 16.4], [10.4, -7, 15.4], [10.4, 7, 15.4]], [[6.6, 6, 30], [6.6, -6, 30], [10.4, -7, 31], [10.4, 7, 31]]); hull(g, 'steel', [[10.2, 6.4, 16], [10.2, -6.4, 16], [12.8, -5.8, 16.6], [12.8, 5.8, 16.6]], [[10.2, 6.4, 30.4], [10.2, -6.4, 30.4], [12.8, -5.8, 29.8], [12.8, 5.8, 29.8]]);
    slab(g, ORANGE, [[-5.6, 18.4], [-5.6, 30.4], [-10.4, 29.8], [-14.8, 26], [-17.4, 20.4], [-17.6, 13.4], [-14.4, 17], [-11, 19]], 6.6, 0.9); slab(g, IRON, [[-5, 20.4], [-5, 28.4], [-9.6, 27.6], [-13, 24.6], [-14.6, 20.8], [-10.6, 21.4]], 7.6, 0.5);
    pair((y) => { box(g, lit('#FF8A22', 1.8), [-0.2, y * 5.5, 20.4], [7.4, 0.7, 5.6], 0.2); for (const x of [-2.4, 0, 2.2]) box(g, IRON, [x, y * 5.9, 20], [0.7, 0.7, 6.4], 0.15); }); box(g, lit('#FF8A22', 1.6), [0, 0, 29.4], [6, 4.4, 0.8], 0.2);
  }],
};

// ---- Lin Che: helmet with a tall brass crest and slits of light, dark blue armour, a rifle built like a levelling instrument ----------
export const lin = {
  thigh(g, side, l) { sleeve(g, DEEP, 3.7, 3.1, l); guard(g, NAVY, { r: 4.6, r2: 4, z: [1.4, 8.6], w: 1.25, trim: GOLD }); },
  shin(g, side, l) { sleeve(g, DEEP, 3, 2.6, l); guard(g, NAVY, { r: 3.9, r2: 3.6, z: [1.5, 10], w: 1.6 }); hull(g, GOLD, [[5.4, 1.6, -2.4], [2.6, 3, -1.8], [2.6, -3, -1.8], [5.4, -1.6, -2.4]], [[5.2, 0.8, 3], [2.8, 2.4, 2.4], [2.8, -2.4, 2.4], [5.2, -0.8, 3]]); bar(g, GOLD, [4.6, 0, 2.6], [4.1, 0, 10.6], 0.6, 0.5, 6); },
  foot: boot(NAVY, GOLD, { l: 10.4, w: 6, h: 5.6, cuff: GOLD }),
  hips(g) {
    sculpt(g, DEEP, S.block(-4.6, 2.4, [4.2, 5.6], [4.8, 6.4], { r: 1.6 }), { lo: [-7, -9, -7], hi: [7, 9, 5], cell: 1.4, chisel: 2.4 }); turned(g, GOLD, [0, 0, 0.6], [[0, 0], [6.4, 0], [6.9, 1.2], [6.4, 2.4], [0, 2.4]], 12).scale.set(0.86, 1.04, 1); hull(g, NAVY, oval(6, 1.1, 2.4, -0.4, 5.8), oval(6, 1.4, 2.6, 3.4, 5.8)); ball(g, lit('#46F2E4', 1.6), [6.9, 0, 1.6], 1.1);
    for (const [a, l] of [[0.62, 8], [1.57, 10], [2.5, 9]]) pair((y) => { const c = Math.cos(a), n = Math.sin(a) * y, q = (k, w, z) => [c * k - n * w, n * k + c * w * 1.05, z]; hull(g, NAVY, [q(5.6, 2.8, 0.6), q(5.6, -2.8, 0.6), q(6.8, -2.6, 0.6), q(6.8, 2.6, 0.6)], [q(7.8, 3, -l), q(7.8, -3, -l), q(8.8, -2.4, -l + 0.8), q(8.8, 2.4, -l + 0.8)]); pipe(g, GOLD, [q(8.4, 3, -l), q(8.8, 0, -l - 0.6), q(8.4, -3, -l)], 0.55, 6); });
  },
  torso(g) {
    sculpt(g, DEEP, S.block(-1, 8, [4.6, 5.8], [5.6, 7.4], { r: 1.8 }), { lo: [-8, -10, -4], hi: [8, 10, 11], cell: 1.5, fine: F.seams([1.4, 4, 6.4], 0.55, 0.42), chisel: 2.4 });
    sculpt(g, NAVY, S.melt(1.2, S.block(6, 17, [6.4, 8.8], [4.4, 6.8], { r: 1.6 }), S.twin(S.egg([2.8, 3.8, 11.4], [4.2, 4.2, 4.4]))), { lo: [-9, -11, 4], hi: [10, 11, 20], cell: 1.25, chisel: 3.4 });
    // Breastplate edges and the lamp in the middle.
    pipe(g, GOLD, [[1, 8.7, 7], [6, 5, 6.2], [7.2, 0, 4.8], [6, -5, 6.2], [1, -8.7, 7]], 0.75, 20); pair((y) => pipe(g, GOLD, [[7.4, y * 1, 10.4], [7, y * 4.2, 14], [3.8, y * 6.6, 16.8]], 0.65, 10)); slab(g, GOLD, [[6.4, 5], [8.4, 9.6], [7.6, 14.6], [5.6, 15]], 1.8, 0.4); eye(g, GOLD, lit('#46F2E4', 1.8), [7.7, 0, 11], 1.8);
    collar(g, NAVY, { r: [5.8, 7.4], z: [15.4, 21.6], gap: 0.62, trim: GOLD, x: 0.2, peak: 2 }); cape(g, cloth('#1C7F88'), { z: 16.4, long: 25, w: [6, 9.4], x: -6, trim: GOLD }); pair((y) => { const o = new THREE.Group(); o.position.set(-2, y * 5.8, 16.6); g.add(o); ball(o, GOLD, [0, 0, 0], 1.7); });
  },
  head(g) {
    const skull = S.melt(0.9, S.egg([-0.5, 0, 7.4], [6.7, 5.7, 6.4]), S.block(-1.6, 7, [3.8, 4], [6, 5.2], { x0: 0.6, x1: -0.2, r: 1 }), S.twin(S.rod([-5, 2, 1.6], [-6.6, 3, -1.4], 1.4, 0.9)));
    sculpt(g, NAVY, S.cut(skull, S.box([7.4, 0, 3], [3.4, 3.5, 5.4], 0.6)), { lo: [-10, -8, -4], hi: [9, 8, 16], cell: 0.85, chisel: 2.6 }); box(g, dye('#0A0F18'), [3, 0, -1.6], [3.4, 7, 9.6], 0.4);
    // Slits of light between cheek plates, nose piece and brow.
    pair((y) => {
      hull(g, lit('#FFC24A', 1.9), [[4.7, y * 1, -0.6], [5.6, y * 1, -0.8], [5.2, y * 2.2, -0.4], [4.3, y * 2.4, -0.4]], [[4.7, y * 0.9, 7.4], [6.2, y * 0.9, 7.2], [5.4, y * 4, 8.2], [4.3, y * 4, 8.2]]);
      hull(g, NAVY, [[6.6, y * 1.7, -2.6], [4, y * 3.8, -2], [2.6, y * 4.6, -1.4], [4, y * 1.7, -2.4]], [[7.6, y * 2, 4.4], [5.2, y * 4.8, 6.6], [2.8, y * 5.5, 7.4], [5, y * 2.4, 4.4]]); pipe(g, GOLD, [[6.8, y * 1.6, -2.4], [7.8, y * 1.9, 4.4], [5.4, y * 4.8, 6.8]], 0.42, 10); for (const z of [0, 1.6, 3.2]) bar(g, dye('#0A0F18'), [7 + z * 0.14, y * 2.3, z - 0.6], [5.4 + z * 0.14, y * 3.9, z + 0.2], 0.3, 0.3, 5);
      hull(g, GOLD, [[8, 0, 6.6], [5.6, y * 5, 8], [3.6, y * 5.8, 8.2], [6, 0, 7]], [[7.4, 0, 9.4], [5, y * 5, 10], [3.2, y * 5.7, 9.8], [5.6, 0, 9.6]]);
    });
    slab(g, GOLD, [[6.4, -3.4], [8.2, -2.4], [9, 4], [8.6, 9.6], [6.8, 9.6], [6.6, 3]], 1.5, 0.35); { const o = new THREE.Group(); o.position.set(7.3, 0, 10); o.rotation.y = Math.PI / 2 - 0.3; g.add(o); disc(o, GOLD, [0, 0, -1], 2, 2, 10); ball(o, NAVY, [0, 0, 1], 0.9); }
    // Crest: a sickle that climbs from the brow and ends in a point behind.
    slab(g, GOLD, [[7.4, 10], [7.2, 14.6], [4.4, 19.6], [-0.6, 23], [-7.4, 25.6], [-3.6, 21.6], [-2.4, 18], [-4, 15.2], [-7.4, 11.6], [-8.4, 7], [-6.4, 8.8], [-3.4, 12.4], [1, 13], [4.8, 11.4]], 2.2, 0.75); slab(g, dye('#8A5F1C', { metal: 0.9, wear: '#FFFFFF' }), [[5.6, 12.6], [5.2, 15.4], [2.6, 18.4], [-1.4, 20.6], [-0.6, 17], [-0.8, 14.4], [2.4, 14]], 2.9, 0.4);
    // Loupe on the right temple, hinge on the left one.
    box(g, GOLD, [1.4, -6.3, 4.4], [5.4, 2.8, 4.2], 0.6); box(g, lit('#54E6F4', 1.5), [2, -7.6, 5.2], [3.4, 0.7, 2.4], 0.2); { const o = new THREE.Group(); o.position.set(0.6, 5.2, 6.4); o.rotation.x = -Math.PI / 2; g.add(o); disc(o, GOLD, [0, 0, 0], 2.4, 1.6, 10); ball(o, lit('#46F2E4', 1.4), [0, 0, 1.6], 1); }
  },
  shoulder(g, side) {
    for (const [z, r, out] of [[-4.8, 5.4, 1.8], [-1.6, 5.6, 1]]) sculpt(g, NAVY, S.cut(S.egg([0, side * out, z], [r + 0.8, r, r * 0.95]), S.under([0, 0, z - 0.6], [0, 0, 1])), { lo: [-8, -8, -7], hi: [8, 8, 6], cell: 1.1, chisel: 2.8 }); torus(g, GOLD, [0, side * 1.8, -5.2], 5.4, 0.7).scale.set(1.12, 1, 1); torus(g, GOLD, [0, side * 1, -2], 5.5, 0.6).scale.set(1.14, 1, 1); ball(g, GOLD, [0, side * 1.4, 3.6], 1.3);
  },
  arm(g, side, l) { sleeve(g, DEEP, 3.2, 2.8, l); },
  fore(g, side, l) { sleeve(g, DEEP, 2.8, 2.3, l); turned(g, NAVY, [0, 0, 0.8], [[0, 0], [3.2, 0], [3.9, 5], [3.5, 6.4], [0, 6.4]], 9); torus(g, GOLD, [0, 0, 6.6], 3.4, 0.6); torus(g, GOLD, [0, 0, 1], 3.2, 0.5); fist(g, dye('#4A3626', { wear: '#FFFFFF' }), l, 2.2); },
  // Up is x here, the muzzle lies along z.
  weapons: [(g) => {
    sculpt(g, NAVY, S.melt(0.6, S.box([0.6, 0, 3], [2.4, 1.9, 8], 0.8), S.box([-0.6, 0, -11], [2.2, 1.4, 5], 0.8), S.rod([-1, 0, -1.4], [-4.6, 0, -3], 1.2, 1.2)), { lo: [-7, -4, -18], hi: [5, 4, 13], cell: 0.95, chisel: 2.6 }); box(g, GOLD, [-0.6, 0, -17.4], [5.4, 3.2, 1.6], 0.5); box(g, GOLD, [0.8, 0, 9.4], [5.2, 4.2, 2.4], 0.6);
    bar(g, 'steel', [1.4, 0, 11], [1.4, 0, 33], 1.25, 1.05, 10); bar(g, NAVY, [-0.8, 0, 11], [-0.8, 0, 23], 1.1, 0.9, 8); for (const z of [15, 19.4, 23.8]) { torus(g, GOLD, [1.4, 0, z], 1.7, 0.6); torus(g, lit('#46F2E4', 1.6), [1.4, 0, z + 1.4], 1.4, 0.34); } turned(g, GOLD, [1.4, 0, 31], [[0, 0], [1.8, 0], [2.7, 4.6], [1.9, 5], [1.3, 2], [0, 2]], 12); ball(g, lit('#7CFFF4', 2), [1.4, 0, 34], 1.3);
    // Telescope with a lens at both ends over a graduated arc.
    bar(g, GOLD, [5.6, 0, -4.4], [5.6, 0, 7], 1.6, 2.1, 12); turned(g, GOLD, [5.6, 0, 6.6], [[0, 0], [2.4, 0], [2.7, 2.2], [2.1, 2.2], [2, 1], [0, 1]], 12); ball(g, lit('#4FC4FF', 1.7), [5.6, 0, 7.8], 1.8).scale.z = 0.4; ball(g, lit('#4FC4FF', 1.2), [5.6, 0, -4.4], 1.3); { const o = new THREE.Group(); o.position.set(3, 0, 1.6); o.rotation.x = Math.PI / 2; g.add(o); torus(o, dye('#D9D2BE', { metal: 0.2, wear: '#FFFFFF' }), [0, 0, 0], 4.6, 0.7, [0, 0, -0.4], 3.6); torus(o, GOLD, [0, 0, 0], 3.4, 0.4); } for (const z of [-1, 4]) box(g, GOLD, [3.4, 0, z - 0.6], [2.4, 1.4, 1.2], 0.3);
  }],
};

// ---- Eos: mitre with a cyan stone, long white beard, monocle, a coat like a robe, staff with a turning aperture -----------------------
const PALE = dye('#D9AE8C', { wear: '#FFFFFF' }), SNOW = dye('#D8DCE2', { wear: '#FFFFFF' }), CYAN = lit('#46F2E4', 1.7);
export const eos = {
  thigh(g, side, l) { sleeve(g, DEEP, 3.8, 3.2, l); },
  shin(g, side, l) { sleeve(g, DEEP, 3.1, 2.6, l); guard(g, NAVY, { r: 3.8, r2: 3.6, z: [2, 10], w: 1.4, trim: GOLD }); },
  foot: boot(NAVY, GOLD, { l: 10, w: 6, h: 5.4, cuff: GOLD }),
  hips(g) {
    skirt(g, cloth('#2B3A63'), { top: 3.4, bottom: -20.5, r: [6.8, 8], R: [11.6, 13], gap: 0.36, folds: 7, trim: GOLD, back: 2 }); turned(g, GOLD, [0, 0, 1], [[0, 0], [7.2, 0], [7.7, 1.3], [7.2, 2.6], [0, 2.6]], 14).scale.set(0.95, 1.12, 1);
    // Stole down the front, with a scale of depth on it.
    slab(g, cloth('#1C7F88'), [[6.6, 1.4], [8, 1.4], [9.8, -15.4], [8.8, -15.4]], 5.4, 0.3); slab(g, GOLD, [[8.6, -14.4], [10.2, -14.4], [10.4, -17], [8.8, -17]], 6.2, 0.35); for (let i = 0; i < 5; i++) box(g, GOLD, [8.1 + i * 0.42, i % 2 ? 0.8 : 0, -2 - i * 2.4], [1.1, i % 2 ? 2 : 3.6, 0.7], 0.2); eye(g, GOLD, CYAN, [8, 0, 2.2], 1.7);
  },
  torso(g) {
    sculpt(g, NAVY, S.melt(1.4, S.block(-1, 9, [5.6, 6.6], [6.6, 8.6], { r: 1.8 }), S.block(8, 17.4, [6.8, 9], [4.8, 7], { r: 2 })), { lo: [-9, -12, -4], hi: [9, 12, 20], cell: 1.4, chisel: 3.4, fine: F.folds(0.3, 0.2, 0.6, 0.25) });
    slab(g, cloth('#1C7F88'), [[5.4, 0], [7.2, 1], [8, 9], [6.6, 16], [4.6, 16]], 5, 0.4); pair((y) => { pipe(g, GOLD, [[6.8, y * 2.8, -0.6], [7.8, y * 3, 8], [6.6, y * 3.6, 14], [4, y * 5, 17.4]], 0.7, 16); for (const z of [3, 6.6, 10.2]) ball(g, GOLD, [7.8, y * 4.8, z], 0.7); }); slab(g, GOLD, [[7.4, 6.4], [8.8, 9.2], [8.4, 12], [6.8, 12]], 3, 0.4); crystal(g, CYAN, [8.6, 0, 7], [0.05, 0, 1], 1.2, 4.6, 4);
    // Mantle in two layers and a collar that stands up.
    collar(g, NAVY, { r: [6, 12.4], z: [17.8, 10.4], gap: 0.5, wide: 1.12, trim: GOLD, bow: 1.4 }); collar(g, cloth('#2B3A63'), { r: [5.4, 10], z: [18.6, 13.6], gap: 0.55, wide: 1.1, trim: GOLD, bow: 1.2 }); collar(g, NAVY, { r: [5.6, 8.8], z: [16, 24.4], gap: 0.72, trim: GOLD, peak: 1.6 });
    cape(g, cloth('#2B3A63'), { z: 15.6, long: 30, w: [7, 11], x: -7, trim: GOLD, out: 5 });
  },
  head(g) {
    const skull = S.melt(1, S.egg([-0.2, 0, 6.4], [5.6, 4.9, 6.4]), S.block(0.6, 5, [3.2, 3], [4.6, 4.2], { x0: 1.6, x1: 0.8, r: 1.4 }), S.rod([4.9, -2.8, 8.1], [4.9, 2.8, 8.1], 0.95), S.twin(S.ball([3.8, 3, 4.9], 1.5)));
    sculpt(g, PALE, S.melt(0.45, S.cut(skull, S.twin(S.ball([6.3, 2.3, 6.7], 1.35))), S.rod([5.2, 0, 7.8], [7.4, 0, 4.7], 0.6, 0.95)), { lo: [-7, -7, -2], hi: [9, 7, 13], cell: 0.85, chisel: 1.6 });
    ball(g, dye('#F2E6D2'), [4.9, -2.2, 6.7], 1.05); ball(g, dye('#20303E'), [5.7, -2.2, 6.7], 0.5); pair((y) => hull(g, SNOW, [[5.4, y * 0.9, 7.7], [6.9, y * 1.1, 7.7], [5.6, y * 4.4, 8.9], [4.4, y * 4.4, 8.8]], [[5.2, y * 0.9, 8.8], [6.4, y * 1.2, 9.1], [5.2, y * 4.6, 10.2], [4.2, y * 4.4, 9.9]])); eye(g, GOLD, CYAN, [6.2, 2.3, 6.7], 1.35);
    // Beard down to the belt, moustache, hair behind the ears.
    sculpt(g, SNOW, S.join(S.melt(1, S.rod([5, 0, 2.8], [7.6, 0, -5], 3.5, 2.7), S.rod([7.6, 0, -5], [9, 0, -13.5], 2.7, 0.5), S.twin(S.rod([2.6, 4.4, 5.4], [5.4, 2.6, 0], 1.3, 2)), S.twin(S.rod([6.7, 0.8, 4], [7, 3.6, 0.4], 1, 0.55))), S.twin(S.melt(0.8, S.rod([-1.6, 4.9, 8], [-3.6, 5, 0.4], 1.7, 1.5), S.rod([-3, 4.4, 1.6], [-5, 4.4, -4], 1.8, 0.7)))), { lo: [-9, -8, -16], hi: [13, 8, 11], cell: 1, chisel: 1.5, fine: F.strands(9, 0.42, 0, 0.45) });
    // Mitre: two leaves that meet in a point, gold on all their edges.
    const ring = [[6, 3.4], [3, 5.4], [-3, 5.6], [-6.2, 3.6], [-6.2, -3.6], [-3, -5.6], [3, -5.4], [6, -3.4]], at = (k, z, x = 0) => ring.map(([a, b]) => [a * k + x, b * k, z]);
    hull(g, NAVY, at(1.04, 9.4), at(1.24, 17.6, -0.3)); hull(g, NAVY, at(1.24, 17.6, -0.3), [[3.6, 0.7, 29.4], [2.6, 1.2, 29], [-1.6, 1.2, 27], [-3.4, 0.7, 26], [-3.4, -0.7, 26], [-1.6, -1.2, 27], [2.6, -1.2, 29], [3.6, -0.7, 29.4]]);
    hull(g, GOLD, at(1.12, 8.8), at(1.16, 11.2)); hull(g, GOLD, at(1.28, 16.7, -0.3), at(1.29, 18.2, -0.3)); pair((y) => { pipe(g, GOLD, [[7.3, y * 4, 17.4], [5.8, y * 2.4, 23.4], [3.8, 0, 29.8]], 0.75, 10); pipe(g, GOLD, [[-7.8, y * 4.4, 17.4], [-6, y * 2.4, 22], [-3.4, 0, 26.2]], 0.65, 10); pipe(g, GOLD, [[7.4, 0, 11.4], [7.9, y * 2.3, 15.6], [6.6, 0, 21.4]], 0.6, 10); }); crystal(g, CYAN, [7.5, 0, 12.4], [-0.02, 0, 1], 1.6, 6.8, 4); ball(g, GOLD, [3.8, 0, 30], 1.2); ball(g, GOLD, [5.6, 0, 23.4], 1.2);
  },
  shoulder(g, side) { sculpt(g, NAVY, S.cut(S.egg([0, side * 1.6, -2.4], [6.2, 5.4, 5.6]), S.under([0, 0, -4], [0, 0, 1])), { lo: [-8, -8, -6], hi: [8, 8, 5], cell: 1.2, chisel: 3 }); torus(g, GOLD, [0, side * 1.6, -3.8], 5.6, 0.75).scale.set(1.08, 0.96, 1); slab(g, GOLD, [[-1, -3], [1, -3], [0.8, 3.6], [-0.8, 3.6]], 0.01, 0.01); },
  arm(g, side, l) { sleeve(g, cloth('#2B3A63'), 3.6, 3.5, l); },
  fore(g, side, l) { sleeve(g, cloth('#2B3A63'), 3.3, 4.6, l - 2.2, { chisel: 2.4 }); torus(g, GOLD, [0, 0, l - 1.2], 4.5, 0.8); disc(g, dye('#141B30'), [0, 0, l - 1.6], 4.2, 0.6, 12); fist(g, PALE, l + 0.6, 2); },
  weapons: [(g) => {
    bar(g, dye('#4A3323', { wear: '#FFFFFF' }), [0, 0, -30], [0, 0, 17], 1.15, 1.25, 8); turned(g, GOLD, [0, 0, -32], [[0, 0], [0.5, 0], [1.9, 3], [1.5, 4.4], [0, 4.4]], 8); for (const z of [-14, 6, 11]) turned(g, GOLD, [0, 0, z], [[0, 0], [1.6, 0], [2.1, 0.9], [1.6, 1.8], [0, 1.8]], 8); turned(g, GOLD, [0, 0, 15.4], [[0, 0], [1.7, 0], [3.2, 2.6], [1.8, 4], [0, 4]], 8);
    pair((y) => pipe(g, GOLD, [[0, y * 1.2, 18], [0, y * 7.6, 20.4], [0, y * 9.4, 27], [0, y * 7, 33.6], [0, y * 3.4, 36.6]], 1.05, 16)); ball(g, CYAN, [0, 0, 27], 2.5); pair((y) => crystal(g, CYAN, [0, y * 3.2, 36.4], [0, y * 0.3, 1], 0.9, 3.6, 4));
  }],
  own: [(g) => { torus(g, GOLD, [0, 0, 0], 5.6, 0.75); torus(g, lit('#46F2E4', 1.5), [0, 0, 0], 4.5, 0.4); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; box(spot(g, [Math.cos(a) * 5.7, Math.sin(a) * 5.7, 0], [0, 0, a]), GOLD, [0, 0, -0.9], [1.8, 1, 1.8], 0.2); } }],
};

// ---- Null: hood of torn cloth, half a white face, a visor like a blade, two short swords ------------------------------------------------
const NIGHT = cloth('#313844'), GLASS = armour('#2B323B', 0.45), ACID = lit('#38F59A', 1.8), CHINA = dye('#D5DBDD', { wear: '#FFFFFF' });
export const nul = {
  thigh(g, side, l) { sleeve(g, cloth('#20252D'), 3.6, 2.9, l); guard(g, GLASS, { r: 4.3, r2: 3.7, z: [1, 9], w: 1.1 }); bar(g, ACID, [4.6, 0, 2.4], [4.1, 0, 8], 0.35, 0.35, 5); },
  shin(g, side, l) { sleeve(g, cloth('#20252D'), 2.9, 2.2, l); guard(g, GLASS, { r: 3.7, r2: 3, z: [0.6, 10.6], w: 1.5 }); hull(g, GLASS, [[5.6, 0.5, -3.6], [2.6, 2.6, -1], [2.6, -2.6, -1], [5.6, -0.5, -3.6]], [[4.6, 1, 3], [2.8, 2.2, 3], [2.8, -2.2, 3], [4.6, -1, 3]]); },
  foot: boot(GLASS, dye('#4C5764', { metal: 0.5, wear: '#FFFFFF' }), { l: 10.6, w: 5.2, h: 5.4 }),
  hips(g) {
    sculpt(g, NIGHT, S.block(-4.6, 3, [4, 5.2], [4.8, 6], { r: 1.6 }), { lo: [-7, -8, -7], hi: [7, 8, 6], cell: 1.4, chisel: 2.4 }); skirt(g, NIGHT, { top: 3.4, bottom: -15, r: [5.6, 6.6], R: [10, 11], gap: 0.95, folds: 9, rag: 6, back: 3 }); turned(g, GLASS, [0, 0, 1], [[0, 0], [6, 0], [6.4, 1.1], [6, 2.2], [0, 2.2]], 9).scale.set(0.92, 1.1, 1); slab(g, ACID, [[5.8, 0.6], [6.8, 2.2], [5.8, 3.8], [5.2, 2.2]], 3, 0.2); pair((y) => { box(spot(g, [0, y * 7.4, -4], [y * 0.2, 0, 0]), GLASS, [0, 0, -3], [4.4, 2, 6.4], 0.5); });
  },
  torso(g) {
    sculpt(g, NIGHT, S.block(-1, 8, [4, 5], [5, 6.8], { r: 1.6 }), { lo: [-7, -9, -4], hi: [7, 9, 11], cell: 1.4, chisel: 2.2, fine: F.seams([1, 3.4, 5.8], 0.5, 0.4) }); sculpt(g, GLASS, S.melt(1, S.block(6, 16.6, [5.6, 8], [4, 6.2], { r: 1.6 }), S.twin(S.egg([2.6, 3.4, 11], [3.8, 3.9, 4.2]))), { lo: [-9, -11, 4], hi: [9, 11, 20], cell: 1.25, chisel: 3.2 });
    pair((y) => pipe(g, ACID, [[6.6, y * 0.6, 6.6], [7, y * 1.6, 11], [5, y * 4.6, 15.6]], 0.36, 10)); collar(g, NIGHT, { r: [5.2, 9.4], z: [14.4, 24], gap: 0.6, trim: ACID, peak: 0.6, wide: 1.1 }); collar(g, GLASS, { r: [5.2, 11], z: [17.2, 11.6], gap: 0.8, wide: 1.1, bow: 1.2 });
    cape(g, NIGHT, { z: 16, long: 28, w: [7, 10], x: -6, rag: 9, out: 5 });
  },
  head(g) {
    sculpt(g, CHINA, S.melt(0.5, S.egg([0.6, 0, 5.4], [5.2, 4.2, 6.2]), S.block(-0.8, 3, [1.8, 1.5], [3.4, 3.2], { x0: 3.8, x1: 2.4, r: 0.8 }), S.rod([4.8, 0, 7], [6.6, 0, 4.6], 0.5, 0.75), S.rod([5, -1, 2.3], [5, 1, 2.3], 0.7)), { lo: [-6, -6, -4], hi: [9, 6, 13], cell: 0.85, chisel: 2 }); bar(g, dye('#3A4148'), [5.85, -1.1, 2.4], [5.85, 1.1, 2.4], 0.2, 0.2, 5);
    // Hood: open in front, drawn to a point above the brow, torn behind.
    const shell = S.melt(1.2, S.egg([-1.2, 0, 7.6], [7.4, 6.6, 8]), S.rod([2.6, 0, 13.4], [7.2, 0, 13], 2.6, 0.8), S.rod([-3, 0, 12], [-8.6, 0, 13.6], 3.4, 0.7), S.twin(S.rod([-2.6, 4.4, 3], [-3, 4.4, -3.4], 2.6, 1.8)));
    sculpt(g, NIGHT, S.cut(shell, S.egg([5.6, 0, 4.4], [6.4, 4.7, 7.8])), { lo: [-12, -9, -7], hi: [10, 9, 18], cell: 1, chisel: 2.8, fine: F.folds(0.5, 0.2, 0.7, 0.3) });
    for (const [x, y, z, a, b, c, w] of [[-5, 2.6, 11, -15, 7, 15.6, 2.4], [-6, -2.4, 10, -16.4, -5.6, 12, 2.2], [-6, 1.4, 7, -15, 3.4, 5.4, 2.4], [-5, -3.4, 5, -12.6, -8, 1.6, 2], [-4, 3.6, 3.4, -11, 7.6, -1.4, 1.8]]) hull(g, NIGHT, [[x, y - w, z], [x + 1.4, y, z - w * 0.7], [x, y + w, z], [x + 1.4, y, z + w * 0.9]], [[a, b - 0.15, c], [a, b, c - 0.15], [a, b + 0.15, c], [a, b, c + 0.15]]);
    // The visor: two blades that sweep back over the temples.
    pair((y) => { hull(g, ACID, [[7.4, 0, 6.2], [7.9, 0, 7.7], [7, 0, 8.7], [6, 0, 7.4]], [[1, y * 9.4, 10.9], [1.2, y * 9.5, 11.1], [1, y * 9.5, 11.2], [0.8, y * 9.3, 11]]); hull(g, dye('#12241F', { metal: 0.4 }), [[6.6, 0, 7], [7.4, 0, 8.6], [6.6, 0, 9.8], [5, 0, 8.6]], [[0.6, y * 8.8, 11], [1, y * 9, 11.6], [0.6, y * 9, 11.9], [0.2, y * 8.6, 11.2]]); });
  },
  shoulder(g, side) { for (const [z, k, o] of [[1.6, 1, 0], [-2, 0.82, 1.2]]) hull(g, GLASS, [[5.4 * k, side * (o + 1), z - 1.6], [0, side * (o + 9 * k), z - 3.4], [-5.4 * k, side * (o + 1), z - 1.6], [0, side * (o - 3.4), z - 1.4]], [[3 * k, side * o, z + 1.6], [0, side * (o + 4 * k), z + 1.4], [-3 * k, side * o, z + 1.6], [0, side * (o - 2.6), z + 1.8]]); bar(g, ACID, [3.6, side * 4.4, -0.4], [-3.6, side * 4.4, -0.4], 0.32, 0.32, 5); },
  arm(g, side, l) { sleeve(g, cloth('#20252D'), 2.9, 2.5, l); },
  fore(g, side, l) { sleeve(g, cloth('#20252D'), 2.5, 2.1, l); guard(g, GLASS, { r: 3.4, r2: 2.9, z: [-0.6, 7.4], w: 1.8 }); bar(g, ACID, [3.7, 0, 1], [3.2, 0, 6.6], 0.3, 0.3, 5); fist(g, dye('#20252D', { wear: '#FFFFFF' }), l, 2.1); },
  weapons: [1, 2].map(() => (g) => {
    bar(g, dye('#1B2027', { wear: '#FFFFFF' }), [0, 0, -3.6], [0, 0, 3], 0.95, 0.95, 8); hull(g, GLASS, [[2.4, 1.1, 2.4], [2.4, -1.1, 2.4], [-2.2, -1.1, 2.4], [-2.2, 1.1, 2.4]], [[3.4, 0.8, 4.6], [3.4, -0.8, 4.6], [-2.2, -0.8, 4.2], [-2.2, 0.8, 4.2]]);
    // One long cutting edge that glows, a dark back with a step in it.
    slab(g, armour('#6B7884', 0.85), [[-1.6, 4], [1.6, 4], [2.4, 14], [1.2, 23.4], [-1.5, 28.4], [-1.2, 15], [-2.2, 14]], 1.1, 0.3); slab(g, ACID, [[1.4, 4.6], [2.5, 4.6], [3.3, 14], [2, 23.4], [-1.5, 29.6], [1, 23], [2.2, 14]], 0.55, 0.1); ball(g, ACID, [0, 0, -4], 0.9);
  }),
};

// ---- Mist: hood and scarf in violet, goggles cut like a stone, crystals that hang in the air around the shoulders ------------------------
const PLUM = cloth('#5D4A78'), DUSK = cloth('#3A3050'), SLATE = armour('#737884', 0.5), VIOLET = lit('#A64DFF', 1.7), LILAC = lit('#C98BFF', 1.5), HAZE = cloth('#9A86BE');
export const mist = {
  thigh(g, side, l) { sleeve(g, DUSK, 3.7, 3.1, l); bar(g, SLATE, [0, 0, 6], [0, 0, 7.6], 3.9, 3.9, 9); if (side < 0) box(g, dye('#4A3A30', { wear: '#FFFFFF' }), [0, 3.6, 3], [4.6, 2.4, 5], 0.7); },
  shin(g, side, l) { sleeve(g, DUSK, 3, 2.7, l); guard(g, SLATE, { r: 3.8, r2: 3.6, z: [1, 9], w: 1.2 }); for (const z of [5, 9]) torus(g, dye('#2A2436', { wear: '#FFFFFF' }), [0, 0, z], 3.1, 0.6); },
  foot: boot(dye('#3A3348', { wear: '#FFFFFF' }), SLATE, { l: 10, w: 6, h: 5.4 }),
  hips(g) { sculpt(g, DUSK, S.block(-4.6, 3, [4.2, 5.4], [5, 6.2], { r: 1.6 }), { lo: [-7, -9, -7], hi: [7, 9, 6], cell: 1.4, chisel: 2.4 }); skirt(g, PLUM, { top: 3.4, bottom: -18.5, r: [6.2, 7.2], R: [11.4, 12.4], gap: 0.7, folds: 8, rag: 3.4, back: 2.4 }); turned(g, SLATE, [0, 0, 0.4], [[0, 0], [6.8, 0], [7.4, 1.6], [6.8, 3.4], [0, 3.4]], 12).scale.set(0.94, 1.1, 1); box(g, SLATE, [6.6, 0, 0.8], [1.6, 3.4, 3], 0.4); pair((y) => { for (const x of [3.4, -0.6]) turned(g, VIOLET, [x, y * 7.7, -3.4], [[0, 0], [0.9, 0], [0.9, 3], [0, 3]], 7); }); },
  torso(g) {
    sculpt(g, PLUM, S.melt(1.2, S.block(-1, 9, [5, 6.2], [5.8, 7.6], { r: 1.8 }), S.block(8, 16.8, [6, 8.2], [4.6, 6.4], { r: 2 })), { lo: [-9, -11, -4], hi: [9, 11, 20], cell: 1.35, chisel: 2.8, fine: F.folds(0.2, 0.9, 0.5, 0.34) }); pipe(g, dye('#4A3A30', { wear: '#FFFFFF' }), [[4.4, 6.4, 15.6], [7, 1, 8], [5.6, -5.6, 1.4]], 0.95, 14); box(g, SLATE, [7, 0.8, 6.4], [1.4, 2.6, 2.6], 0.4);
    // Scarf in heavy turns, one end over the back.
    sculpt(g, PLUM, S.melt(0.5, S.turn(S.ring([0.8, 0, 16.4], 6.4, 2.7, 0.9), [0.08, 0.16, 0], [0.8, 0, 16.4]), S.turn(S.ring([1.2, 0, 19.6], 5.2, 2.2, 0.9), [-0.12, 0.2, 0], [1.2, 0, 19.6]), S.rod([5, 2, 15.4], [7, 3, 7.4], 2.5, 1.7)), { lo: [-10, -11, 4], hi: [12, 11, 25], cell: 1.25, chisel: 2.4, fine: F.folds(0.3, 0.6, 1.3, 0.4, 0.8) });
    sheet(g, PLUM, (u, v) => [-6 - 5 * v * v - Math.sin(u * 7) * 0.8 * v, 2 + (u - 0.5) * (6 + 2 * v), 17 - (12 - 3 * Math.abs(Math.sin(u * 9))) * v], 12, 8, (x, y, z) => [1, 0, Math.max(0, (17 - z) / 12) ** 1.3]);
  },
  head(g) {
    sculpt(g, dye('#4A3A42', { wear: '#FFFFFF' }), S.egg([0.4, 0, 6], [5, 4.6, 6.2]), { lo: [-6, -6, -2], hi: [7, 6, 14], cell: 1.2, chisel: 1.6 });
    const shell = S.melt(1.4, S.egg([-1, 0, 7.4], [7.9, 7.1, 8.4]), S.rod([2, 0, 14.2], [6.6, 0, 13.6], 2.4, 1), S.twin(S.rod([-2, 5, 4], [-2.4, 5.6, -4], 2.4, 2)), S.rod([-5, 0, 6], [-7.4, 0, -2], 4, 3));
    sculpt(g, PLUM, S.cut(shell, S.egg([6, 0, 4.6], [5.8, 5, 6.9])), { lo: [-13, -10, -8], hi: [10, 10, 18], cell: 1, chisel: 3, fine: F.folds(0.7, 0.3, 0.8, 0.34) }); for (const [x, y, z, r] of [[1, 4.6, 14, -0.7], [1.6, -4.8, 13.6, 0.7], [-3, 0, 16, 0]]) box(spot(g, [x, y, z], [r, 0.1, 0]), SLATE, [0, 0, -0.6], [4.4, 1.8, 1.4], 0.4);
    // Goggles of six facets in a steel frame, breathing mask with slots.
    pair((y) => { hull(g, VIOLET, [[6.6, 0, 5.6], [5.4, y * 3.9, 6.2], [4.4, y * 4.3, 6.4], [5, 0, 5.6]], [[6.9, 0, 9], [5.2, y * 4.3, 9.4], [4.2, y * 4.5, 9.4], [5, 0, 9]]); hull(g, LILAC, [[7, y * 0.6, 6.4], [6.4, y * 2.6, 6.8], [5.8, y * 2.6, 6.8], [6.4, y * 0.6, 6.4]], [[7.1, y * 0.7, 8.4], [6.6, y * 1.6, 8.7], [6, y * 1.6, 8.7], [6.5, y * 0.7, 8.4]]); pipe(g, SLATE, [[7.1, 0, 5.2], [5.7, y * 4.2, 5.8], [4.6, y * 4.8, 7.8], [5.6, y * 4.4, 9.8], [7.2, 0, 9.4]], 0.5, 16); });
    hull(g, SLATE, [[7.4, 1.2, -1], [7.4, -1.2, -1], [2.6, -3.8, 0], [2.6, 3.8, 0]], [[8, 0.9, 4.9], [8, -0.9, 4.9], [3.6, -4.4, 5.4], [3.6, 4.4, 5.4]]); pair((y) => { for (const x of [0, 1, 2]) bar(g, dye('#17151F'), [7 - x * 1.1, y * (1.7 + x * 0.62), 1], [7.4 - x * 1.1, y * (1.6 + x * 0.66), 3.4], 0.32, 0.32, 5); const o = spot(g, [4.6, y * 3.6, 0.6], [-y * 1.1, 0.4, 0]); disc(o, SLATE, [0, 0, 0], 1.8, 1.6, 9); disc(o, VIOLET, [0, 0, 1.3], 1, 0.6, 9); });
  },
  shoulder(g, side) {
    sculpt(g, side < 0 ? SLATE : PLUM, S.cut(S.egg([0, side * 1.2, -2], [6, 5.2, 5.2]), S.under([0, 0, -3.8], [0, 0, 1])), { lo: [-8, -8, -6], hi: [8, 8, 5], cell: 1.25, chisel: 2.8 });
    if (side < 0) { for (const [x, y, z, a, b, c, r, h] of [[0, -2, 1, -0.1, -0.35, 1, 2, 11], [2.6, -3, 0.6, 0.45, -0.6, 1, 1.5, 7], [-2.8, -2.6, 0.6, -0.5, -0.5, 1, 1.6, 8], [0.6, -4.8, -1, 0.1, -1.2, 0.8, 1.3, 6]]) crystal(g, VIOLET, [x, y, z], [a, b, c], r, h); torus(g, SLATE, [0, -1.2, -3.6], 5.4, 0.8); } else { box(g, SLATE, [0, 3, 1], [4.6, 2, 1.6], 0.4); }
  },
  arm(g, side, l) { sleeve(g, HAZE, 3.5, 3.1, l); },
  fore(g, side, l) { sleeve(g, DUSK, 2.8, 2.4, l); guard(g, SLATE, { r: 3.6, r2: 3.2, z: [0.6, 7], w: 1.7 }); eye(g, SLATE, VIOLET, [3.6, 0, 3.8], 1); fist(g, dye('#2A2436', { wear: '#FFFFFF' }), l, 2.1); },
  // Whatever it throws gathers over the open hands.
  weapons: [1, 2].map(() => (g) => { ball(g, LILAC, [0, 0, 5.4], 1.5); torus(g, VIOLET, [0, 0, 5.4], 2.7, 0.35); }),
  own: [0, 1, 2, 3, 4].map((i) => (g) => { const r = [2.2, 1.7, 2, 1.6, 1.9][i], h = [9, 7, 8, 6.4, 7.6][i]; crystal(g, i % 2 ? LILAC : VIOLET, [0, 0, -h * 0.3], [0, 0, 1], r, h * 0.75); crystal(g, VIOLET, [0, 0, -h * 0.28], [0, 0, -1], r, h * 0.4); }),
};
void [dome, mat];
