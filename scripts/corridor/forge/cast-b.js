// Three of the ten figures: Shen, Mesh and Pinn. Units are px of the world: +x forward, +y left, +z up; a head sits on its neck at z = 0.
import { F, S, TAU, ball, bar, box, disc, dye, lit, pipe, sculpt, sheet, slab, torus, turned } from '/forge/sculpt.js';
import { armour, boot, cloth, crystal, eye, fist, guard, hull, pair, skirt, sleeve, spot } from '/forge/wear.js';

export const rivets = (g, spots, r = 0.7) => { for (const p of spots) ball(g, 'steel', p, r); };

// ---- Shen: short dark hair, round goggles, scarf over the mouth, a pale field coat, a lantern on a staff --------------------------------
const COAT = cloth('#A79C86'), LINING = cloth('#5A4A78'), WOOL = cloth('#6A5590'), BROWN = dye('#5B4232', { wear: '#FFFFFF' }), BRASS = armour('#B0823A', 0.9), GLOW = lit('#B46CFF', 1.6), AMBER = lit('#FFC46A', 1.7), HAIR = dye('#2A2430', { wear: '#FFFFFF' });
export const shen = {
  thigh(g, side, l) { sleeve(g, cloth('#3F3A48'), 3.6, 3, l); if (side > 0) box(g, BROWN, [0.6, -3.4, 2.6], [4.4, 2.2, 5], 0.6); },
  shin(g, side, l) { sleeve(g, cloth('#3F3A48'), 3, 2.7, l); turned(g, BROWN, [0, 0, 3.4], [[0, 0], [3.7, 0], [3.4, 8.4], [0, 8.4]], 10); torus(g, BRASS, [0, 0, 4.4], 3.7, 0.5); },
  foot: boot(BROWN, dye('#33262A', { wear: '#FFFFFF' }), { l: 10, w: 6, h: 5.4 }),
  hips(g) {
    skirt(g, COAT, { top: 3.4, bottom: -19, r: [6.4, 7.4], R: [11.4, 12.6], gap: 0.55, folds: 6, trim: LINING, back: 2 }); turned(g, BROWN, [0, 0, 0.8], [[0, 0], [6.8, 0], [7.2, 1.3], [6.8, 2.6], [0, 2.6]], 12).scale.set(0.95, 1.1, 1); box(g, BRASS, [6.8, 0, 0.8], [1.2, 3, 2.8], 0.4);
    // Map case and flasks at the belt.
    { const o = spot(g, [-6.6, 0, -1], [Math.PI / 2, 0, 0]); turned(o, BROWN, [0, 0, -7], [[0, 0], [2.2, 0], [2.2, 14], [0, 14]], 10); for (const z of [-7.4, 5.8]) turned(o, BRASS, [0, 0, z], [[0, 0], [2.6, 0], [2.6, 1.6], [0, 1.6]], 10); }
    pair((y) => { turned(g, GLOW, [3.6, y * 7.6, -4.4], [[0, 0], [1.2, 0], [1.2, 3], [0.6, 4], [0, 4]], 8); turned(g, BRASS, [3.6, y * 7.6, -0.6], [[0, 0], [1, 0], [1, 1.2], [0, 1.2]], 8); });
  },
  torso(g) {
    sculpt(g, COAT, S.melt(1.4, S.block(-1, 9, [5.2, 6.2], [6, 7.8], { r: 1.8 }), S.block(8, 17, [6.2, 8.4], [4.6, 6.6], { r: 2 })), { lo: [-9, -11, -4], hi: [9, 11, 20], cell: 1.35, chisel: 3, fine: F.folds(0.2, 0.7, 0.5, 0.3) });
    slab(g, LINING, [[5.2, 0], [6.6, 1], [7.4, 9], [6.2, 15], [4.4, 15]], 3.6, 0.3); pair((y) => { hull(g, COAT, [[7, y * 1.4, 2], [7.4, y * 2, 2], [6, y * 5.6, 5], [5.4, y * 5, 5]], [[6, y * 3.4, 16], [6.8, y * 4, 16], [4, y * 7, 14.6], [3.4, y * 6.4, 14.6]]); for (const z of [1.4, 4]) ball(g, BRASS, [7.1, y * 2.6, z], 0.6); });
    pipe(g, BROWN, [[3.6, 6.8, 15.4], [7.6, 0.6, 7.6], [5.8, -5.8, 1]], 0.9, 14); box(g, BRASS, [7.4, 0.6, 6.2], [1.2, 2.4, 2.4], 0.3);
    sculpt(g, WOOL, S.melt(0.5, S.turn(S.ring([0.6, 0, 16.2], 6.2, 2.5, 0.9), [0.08, 0.14, 0], [0.6, 0, 16.2]), S.turn(S.ring([1, 0, 19], 5, 2, 0.9), [-0.1, 0.18, 0], [1, 0, 19])), { lo: [-10, -10, 10], hi: [11, 10, 24], cell: 1.25, chisel: 2.4, fine: F.folds(0.3, 0.6, 1.3, 0.34, 0.8) });
    for (const y of [-1.6, 3]) sheet(g, WOOL, (u, v) => [-6 - 4.4 * v * v - Math.sin(u * 6 + y) * 0.7 * v, y + (u - 0.5) * (3.8 + 1.4 * v), 16.6 - (20 + y) * v], 8, 8, (x, q, z) => [1, 0, Math.max(0, (16.6 - z) / 21) ** 1.3]);
  },
  head(g) {
    const skin = dye('#D2A07C', { wear: '#FFFFFF' }), skull = S.melt(1, S.egg([-0.2, 0, 6.4], [5.6, 5, 6.6]), S.block(0.4, 5, [3.2, 3.2], [4.6, 4.4], { x0: 1.4, x1: 0.8, r: 1.4 })); sculpt(g, skin, S.melt(0.4, skull, S.rod([5.2, 0, 7.4], [6.9, 0, 5], 0.6, 0.9)), { lo: [-7, -7, -2], hi: [9, 7, 14], cell: 0.95, chisel: 1.7 });
    // Hair cut straight above the brow, longer at the back.
    sculpt(g, HAIR, S.cut(S.melt(0.8, S.egg([-1, 0, 7.8], [6.9, 6.2, 7]), S.twin(S.rod([-1.4, 4.6, 7], [-1, 5, 1.6], 1.8, 1.1)), S.rod([-4.4, 0, 6], [-5, 0, 0.6], 3.4, 2.4), S.rod([1, -2, 13.8], [5.4, 3, 12.6], 1.6, 0.8)), S.box([7.4, 0, 3.6], [5.2, 8, 6.2], 0.4)), { lo: [-10, -9, -4], hi: [9, 9, 17], cell: 0.95, chisel: 1.9, fine: F.strands(11, 0.36, 0, 0.3) });
    // Mask with three seams.
    sculpt(g, WOOL, S.meet(S.melt(0.8, S.egg([0.2, 0, 3.4], [6.6, 5.7, 6.4]), S.rod([5.6, 0, 4.2], [6.8, 0, 3.4], 1, 1.1)), S.under([5, 0, 5.4], [0.16, 0, 1])), { lo: [-8, -8, -5], hi: [10, 8, 8], cell: 0.95, chisel: 0, fine: F.seams([0.2, 2, 3.8], 0.55, 0.3) });
    pair((y) => { eye(g, BRASS, AMBER, [5.6, y * 2.6, 7.5], 2); ball(g, lit('#FFF0C8', 1.4), [6.9, y * 2.6 + 0.6, 8.2], 0.42); }); pipe(g, BROWN, [[5, 4.4, 7.5], [1, 6, 8], [-5, 4.6, 8.6], [-7.7, 0, 8.8], [-5, -4.6, 8.6], [1, -6, 8], [5, -4.4, 7.5]], 0.62, 26);
  },
  shoulder(g, side) { sculpt(g, COAT, S.cut(S.egg([0, side * 1, -2], [5.6, 4.8, 5]), S.under([0, 0, -4], [0, 0, 1])), { lo: [-7, -8, -6], hi: [7, 8, 5], cell: 1.25, chisel: 2.6 }); slab(g, BROWN, [[-2.6, -1.4], [2.6, -1.4], [2.2, 3.4], [-2.2, 3.4]], 0.8, 0.2, side * 4.6); if (side > 0) crystal(g, GLOW, [0, 2.4, 2], [0.2, 0.5, 1], 1.2, 5); },
  arm(g, side, l) { sleeve(g, COAT, 3.4, 3.1, l); },
  fore(g, side, l) { sleeve(g, COAT, 3, 3.3, l - 2.4); torus(g, LINING, [0, 0, l - 2], 3.3, 0.7); fist(g, BROWN, l, 2.1); },
  weapons: [(g) => {
    bar(g, dye('#6A4A34', { wear: '#FFFFFF' }), [0, 0, -30], [0, 0, 30], 1.15, 1.1, 8); turned(g, BRASS, [0, 0, -32], [[0, 0], [0.5, 0], [1.8, 3], [1.4, 4.2], [0, 4.2]], 8); for (const z of [-8, 14]) for (let i = 0; i < 3; i++) torus(g, WOOL, [0, 0, z + i * 1.3], 1.3, 0.62);
    pipe(g, BRASS, [[0, 0, 27], [0.6, 0, 33], [4, 0, 35.6], [7.6, 0, 33], [8, 0, 26.4]], 0.95, 18); turned(g, BRASS, [0, 0, 24.6], [[0, 0], [1.7, 0], [2, 1.4], [1.6, 2.8], [0, 2.8]], 8);
  }],
  // The lantern hangs from the crook.
  own: [(g) => {
    bar(g, BRASS, [0, 0, 1.4], [0, 0, -1.6], 0.35, 0.35, 5); turned(g, BRASS, [0, 0, -4.6], [[0, 0], [3.6, 0], [2.6, 1.8], [0.8, 3.2], [0, 3.2]], 6); turned(g, GLOW, [0, 0, -10.4], [[0, 0], [2, 0], [2.7, 3], [2, 6], [0, 6]], 6);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; bar(g, BRASS, [Math.cos(a) * 3.1, Math.sin(a) * 3.1, -10.8], [Math.cos(a) * 3.1, Math.sin(a) * 3.1, -4.2], 0.35, 0.35, 5); } turned(g, BRASS, [0, 0, -12.4], [[0, 0], [2.4, 0], [3.6, 1.2], [3.6, 2], [0, 2]], 6);
  }],
};

// ---- Mesh: furnace of a man. Helmet like a stove with a grid, bolted slabs, stacks, a mortar on the right shoulder ----------------------
const CAST = armour('#444A50', 0.62), PLATE = armour('#646B70', 0.68), RUST = armour('#C2601F', 0.3, { grime: 0.9 }), FIRE = lit('#FF8A1E', 1.8);
const boilerplate = (g, material, z0, z1, a, b, o = {}) => sculpt(g, material, S.block(z0, z1, a, b, { r: 0.9, cut: 0.8, ...o }), { lo: [-15, -15, z0 - 2], hi: [15, 15, z1 + 2], cell: 1.6, chisel: 4.4 });
export const mesh = {
  thigh(g, side, l) { bar(g, 'rubber', [0, 0, 0], [0, 0, l], 4.4, 4, 9); guard(g, PLATE, { r: 6, r2: 5.6, z: [0.6, 9.4], w: 1.5 }); rivets(g, [[5.9, 1.8, 2.6], [5.9, -1.8, 2.6], [5.7, 1.6, 7.4], [5.7, -1.6, 7.4]]); },
  shin(g, side, l) { bar(g, 'rubber', [0, 0, 0], [0, 0, l], 4, 3.8, 9); boilerplate(g, CAST, 1.6, 11.4, [4.4, 4.2], [5.4, 5], { x0: 0.4 }); hull(g, RUST, [[7, 3, -3], [2.6, 4.4, -2.4], [2.6, -4.4, -2.4], [7, -3, -3]], [[7.4, 2.4, 2.4], [3, 4, 3.4], [3, -4, 3.4], [7.4, -2.4, 2.4]]); box(g, FIRE, [5.9, 0, 6], [0.8, 3.4, 1], 0.2); },
  foot: boot(CAST, PLATE, { l: 14, w: 10, h: 6.2, cuff: CAST }),
  hips(g) {
    boilerplate(g, CAST, -5, 3, [5.6, 7.6], [7, 9]); turned(g, PLATE, [0, 0, 1.4], [[0, 0], [9, 0], [9.4, 1.4], [9, 2.8], [0, 2.8]], 10).scale.set(0.86, 1.08, 1); slab(g, PLATE, [[6.8, 1], [8.8, 0], [8, -9.6], [6.2, -9]], 8, 0.6); rivets(g, [[8.9, 2.6, -2], [8.9, -2.6, -2], [8.3, 2.6, -7], [8.3, -2.6, -7]]);
    pair((y) => { slab(g, CAST, [[4.6, 1], [-4.6, 1], [-3.8, -8], [3.8, -8]], 1.8, 0.5, y * 10); box(g, RUST, [0, y * 11, -5.4], [5, 0.8, 1.6], 0.2); });
  },
  torso(g) {
    boilerplate(g, CAST, 0, 17, [7, 8.6], [8.4, 12.4]); boilerplate(g, PLATE, 7.6, 15.4, [2.6, 8.4], [2.2, 8], { x0: 7.4, x1: 6.8 }); rivets(g, [[10.2, 6.6, 9.2], [10.2, -6.6, 9.2], [9.4, 6.2, 14], [9.4, -6.2, 14]], 0.8);
    // Grate over the belly.
    box(g, FIRE, [6.6, 0, 1.2], [2.6, 8.4, 5], 0.4); for (const y of [-3.4, -1.7, 0, 1.7, 3.4]) bar(g, CAST, [8.2, y, 0.8], [8.4, y, 6.6], 0.42, 0.42, 5); for (const z of [2.4, 4.6]) bar(g, CAST, [8.3, -4.4, z], [8.3, 4.4, z], 0.42, 0.42, 5);
    boilerplate(g, PLATE, 0, 16, [3.8, 8], [4, 8.8], { x0: -9, x1: -9.6 }); for (const z of [3, 8, 13]) box(g, RUST, [-13.4, 0, z], [1.4, 12, 1.4], 0.3);
    // Two stacks behind the left shoulder.
    for (const [x, y, h] of [[-9.4, 9, 17], [-10.6, 3.4, 13]]) {
      turned(g, CAST, [x, y, 14], [[0, 0], [3, 0], [2.6, 2], [2.4, h - 5], [3.4, h - 4.4], [3.4, h], [2.4, h], [2.2, h - 2], [0, h - 2]], 9); disc(g, FIRE, [x, y, 14 + h - 1.6], 2.2, 0.6, 9);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; box(spot(g, [x + Math.cos(a) * 2.3, y + Math.sin(a) * 2.3, 14 + h * 0.42], [0, 0, a]), FIRE, [0, 0, 0], [0.8, 1, 3.6], 0.2); }
    }
    turned(g, CAST, [2.6, 1.2, 13], [[0, 0], [9.4, 0], [9.8, 3.4], [8.4, 4.8], [0, 4.8]], 8); box(g, CAST, [-2, -9, 13], [8.6, 6.6, 7], 0.9, undefined, 0.85);
  },
  head(g) {
    boilerplate(g, CAST, -1, 11, [6.6, 6], [6, 5.4], { x0: 0, x1: -0.6 }); hull(g, PLATE, [[8.8, 5.4, 8.8], [8.8, -5.4, 8.8], [-7, -7, 7.8], [-7, 7, 7.8]], [[6.6, 4, 13.2], [6.6, -4, 13.2], [-5.6, -5.4, 13], [-5.6, 5.4, 13]]); hull(g, PLATE, [[10, 4, 8.4], [10, -4, 8.4], [4, -7.2, 7.6], [4, 7.2, 7.6]], [[9.4, 4, 10.4], [9.4, -4, 10.4], [4, -6.8, 10.4], [4, 6.8, 10.4]]); box(g, CAST, [-0.6, 0, 12.4], [9, 3, 2.2], 0.6);
    box(g, FIRE, [5.4, 0, 0.6], [2.8, 8.4, 7.4], 0.4); for (const y of [-3.4, -1.7, 0, 1.7, 3.4]) bar(g, CAST, [7.2, y, 0.4], [7.2, y, 8.4], 0.4, 0.4, 5); for (const z of [2, 3.8, 5.6, 7.2]) bar(g, CAST, [7.2, -4.4, z], [7.2, 4.4, z], 0.4, 0.4, 5); hull(g, PLATE, [[7.6, 5, -3], [7.6, -5, -3], [3, -6.4, -2.6], [3, 6.4, -2.6]], [[8.4, 5, 0.8], [8.4, -5, 0.8], [3, -6.8, 1.4], [3, 6.8, 1.4]]);
    pair((y) => { hull(g, PLATE, [[7.8, y * 4.4, 0], [7.8, y * 5.4, 0], [2, y * 7.2, 0], [2, y * 6, 0]], [[7.8, y * 4.6, 8.6], [7.8, y * 5.6, 8.6], [2, y * 7, 8.6], [2, y * 5.8, 8.6]]); rivets(g, [[5.4, y * 6.5, 2], [5.4, y * 6.4, 6.8], [-4, y * 6.6, 9.4], [7.8, y * 4, -1.2]]); turned(spot(g, [-1.6, y * 6, 4], [-y * Math.PI / 2, 0, 0]), RUST, [0, 0, 0], [[0, 0], [2.8, 0], [2.4, 1.8], [0, 1.8]], 6); });
  },
  shoulder(g, side) {
    sculpt(g, PLATE, S.block(-6.4, 4.6, [8.2, 7], [5.6, 4.6], { r: 1 }), { lo: [-11, -10, -9], hi: [11, 10, 7], cell: 1.6, chisel: 4.4 }); g.children[0].position.y = side * 3; hull(g, CAST, [[8.8, side * 9.8, -8], [-8.8, side * 9.8, -8], [-8.8, side * 11.2, -7.6], [8.8, side * 11.2, -7.6]], [[7, side * 9, -2], [-7, side * 9, -2], [-7, side * 10.4, -1.6], [7, side * 10.4, -1.6]]);
    hull(g, RUST, [[6, side * 9.6, -1.4], [-6, side * 9.6, -1.4], [-6, side * 10.2, -1], [6, side * 10.2, -1]], [[4.8, side * 7.8, 3], [-4.8, side * 7.8, 3], [-4.6, side * 8.6, 3.4], [4.6, side * 8.6, 3.4]]); for (const x of [-1, 1]) rivets(g, [[x * 7.6, side * 10.8, -5], [x * 4.4, side * 1.4, 4.4], [x * 5.4, side * 6, 2.6]], 0.85);
  },
  arm(g, side, l) { bar(g, 'rubber', [0, 0, 0], [0, 0, l], 4.2, 3.8, 9); torus(g, CAST, [0, 0, l * 0.6], 4, 0.9); },
  fore(g, side, l) { boilerplate(g, CAST, -0.6, l - 1.4, [4, 4], [5.2, 5]); box(g, RUST, [0, 0, l * 0.34], [11, 5, 1.8], 0.4); rivets(g, [[5, 2, l * 0.7], [5, -2, l * 0.7]]); bar(g, 'steel', [-4.6, side * 3.4, 0], [-5.2, side * 3.8, l - 2], 0.9, 0.9, 7); fist(g, PLATE, l + 1.4, 3.6); },
  // The mortar: its barrel runs along z, up is x.
  own: [(g) => {
    turned(g, CAST, [0, 0, -7.4], [[0, 0], [3.4, 0], [4.8, 2], [4.8, 7], [4, 8.4], [4, 18], [5.2, 18.8], [5.2, 23], [3.8, 23.4], [3.4, 20], [0, 20]], 10); disc(g, FIRE, [0, 0, 11.6], 3.4, 1.2, 10); for (const z of [2, 5.4]) torus(g, RUST, [0, 0, z], 4.2, 0.9); pair((y) => turned(spot(g, [0, y * 4.4, -2.6], [-y * Math.PI / 2, 0, 0]), PLATE, [0, 0, 0], [[0, 0], [2.6, 0], [2.6, 1.6], [0, 1.6]], 8));
    box(g, CAST, [4.8, 0, -5.4], [2, 3, 7.4], 0.5); for (const z of [-4.4, -1.6]) box(g, FIRE, [5.9, 0, z], [0.5, 1.8, 1.8], 0.2); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ball(g, 'steel', [Math.cos(a) * 5.2, Math.sin(a) * 5.2, 13.6], 0.75); }
  }],
};

// ---- Pinn: closed helmet with a slit like a T, broken ring behind it, plates in layers, a tall shield ------------------------------------
const JET = armour('#2B333C', 0.5), EDGE = armour('#74828E', 0.85), PLATE_ = armour('#93A3AF', 0.62), HIDE = cloth('#20262E'), MOSS = cloth('#2E7A4E'), JADE = lit('#38F59A', 1.8);
export const pinn = {
  thigh(g, side, l) { sleeve(g, HIDE, 4.4, 3.8, l); guard(g, JET, { r: 5.4, r2: 4.8, z: [0.8, 9.4], w: 1.4, trim: EDGE }); },
  shin(g, side, l) { sleeve(g, HIDE, 3.7, 3.2, l); guard(g, JET, { r: 4.9, r2: 4.7, z: [0.8, 11], w: 1.8 }); hull(g, EDGE, [[7, 0.6, -3.6], [2.8, 3.8, -1.6], [2.8, -3.8, -1.6], [7, -0.6, -3.6]], [[6.4, 1, 3.6], [3, 3, 3.4], [3, -3, 3.4], [6.4, -1, 3.6]]); bar(g, JADE, [5.6, 0, 4.4], [5.2, 0, 10], 0.4, 0.4, 5); },
  foot: boot(JET, EDGE, { l: 12.6, w: 7.6, h: 6, cuff: JET }),
  hips(g) {
    sculpt(g, HIDE, S.block(-5, 3, [4.8, 6.6], [6, 7.6], { r: 1.6 }), { lo: [-8, -10, -7], hi: [8, 10, 6], cell: 1.5, chisel: 2.6 }); turned(g, EDGE, [0, 0, 0.8], [[0, 0], [7.8, 0], [8.2, 1.2], [7.8, 2.4], [0, 2.4]], 10).scale.set(0.88, 1.08, 1); hull(g, JET, [[7, 2.6, 1], [7, -2.6, 1], [5.6, -3, 1], [5.6, 3, 1]], [[8.4, 0.4, -10], [8.4, -0.4, -10], [7.2, -0.4, -10], [7.2, 0.4, -10]]); slab(g, JADE, [[7, 0.4], [7.9, 1.6], [7, 2.8], [6.4, 1.6]], 2.6, 0.2);
    for (const [a, l] of [[0.72, 9], [1.57, 11], [2.45, 10]]) pair((y) => { const c = Math.cos(a), n = Math.sin(a) * y, q = (k, w, z) => [c * k - n * w, n * k + c * w * 1.05, z]; for (const [k, z, h] of [[0, 1, 0.55], [0.6, -l * 0.42, 0.62]]) hull(g, JET, [q(6.4 + k, 3.2, z), q(6.4 + k, -3.2, z), q(7.6 + k, -3, z), q(7.6 + k, 3, z)], [q(7.8 + k, 3.2, z - l * h), q(7.8 + k, -3.2, z - l * h), q(9 + k, -2.4, z - l * h - 1), q(9 + k, 2.4, z - l * h - 1)]); });
  },
  torso(g) {
    sculpt(g, HIDE, S.block(-1, 9, [5.2, 6.8], [6.4, 9], { r: 1.8 }), { lo: [-9, -12, -4], hi: [9, 12, 12], cell: 1.5, chisel: 2.6 }); for (const z of [0.6, 3.6]) hull(g, JET, [[7.4, 3, z - 0.6], [7.4, -3, z - 0.6], [2, -7.4, z], [2, 7.4, z]], [[7.8, 3.4, z + 2.4], [7.8, -3.4, z + 2.4], [2, -8, z + 3], [2, 8, z + 3]]);
    sculpt(g, JET, S.melt(1, S.block(6.4, 17.4, [7, 10.6], [5, 8], { r: 1.4 }), S.twin(S.egg([3.6, 4.4, 11.6], [4.4, 5, 4.6]))), { lo: [-10, -13, 4], hi: [11, 13, 20], cell: 1.4, chisel: 3.8 });
    pair((y) => { pipe(g, EDGE, [[8, 0, 5.8], [7.4, y * 5, 7.4], [2, y * 10, 9]], 0.7, 12); hull(g, JADE, [[8.4, y * 0.3, 8], [8.8, y * 0.9, 8.4], [7.9, y * 4.4, 13.8], [7.5, y * 3.8, 13.8]], [[8.4, y * 0.3, 9.6], [8.6, y * 0.9, 10], [7.7, y * 4.6, 14.8], [7.3, y * 4, 14.8]]); });
    turned(g, JET, [0.4, 0, 14.8], [[5, 0], [8.8, 0], [8.4, 4.4], [7, 6], [6, 5.6], [5.8, 2]], 9).scale.set(0.98, 1.08, 1); torus(g, EDGE, [0.4, 0, 20.4], 6.8, 0.7).scale.set(0.98, 1.08, 1);
    sheet(g, MOSS, (u, v) => { const k = u * 2 - 1; return [-6.6 - 4.4 * v * v - Math.cos(k * 9) * v, k * (7.6 + 2.4 * v), 14.6 - (24 - 4 * Math.abs(Math.sin(u * 11))) * v]; }, 22, 8, (x, y, z) => [1, 0, Math.max(0, (14.6 - z) / 24) ** 1.4]);
  },
  head(g) {
    const skull = S.melt(0.8, S.egg([-0.4, 0, 7], [6.4, 5.7, 6.8]), S.block(-1.8, 7, [4, 3.4], [6, 5.4], { x0: 1.2, x1: 0, r: 0.8 })); sculpt(g, JET, S.cut(skull, S.box([7, 0, 6.8], [2.4, 4.4, 1.15], 0.2), S.box([7, 0, 2.6], [2.4, 0.95, 4.6], 0.2)), { lo: [-9, -8, -4], hi: [9, 8, 16], cell: 0.9, chisel: 3 }); box(g, JADE, [3.9, 0, 5.7], [2.4, 8.4, 2.2], 0.2); box(g, JADE, [4, 0, -1.4], [2.4, 1.8, 7.6], 0.2);
    // Brow and cheeks as sharp plates, a low ridge over the crown.
    pair((y) => { hull(g, EDGE, [[8.2, 0, 7.8], [4.8, y * 5.4, 8.8], [3.2, y * 6.2, 9], [5.8, 0, 8.2]], [[7.4, 0, 10.4], [4.2, y * 5.2, 11], [2.8, y * 5.8, 11], [5.6, 0, 11]]); hull(g, JET, [[6.4, y * 1.3, -3], [5, y * 3.4, -2.6], [1.4, y * 5.6, -1], [4, y * 1.3, -2.6]], [[7.6, y * 1.4, 5], [5.8, y * 4.6, 5.4], [1.6, y * 6.4, 5.8], [5, y * 1.4, 5]]); pipe(g, EDGE, [[6.6, y * 1.2, -2.8], [7.8, y * 1.3, 5], [5.8, y * 4.8, 5.4]], 0.36, 10); });
    slab(g, JET, [[6.2, 10.4], [4.6, 14.6], [-2, 15.6], [-7, 12.6], [-8, 7], [-6, 7], [-3, 12], [3, 12]], 2.6, 0.6); slab(g, EDGE, [[6, 11.4], [4.8, 15.2], [-2, 16.4], [-5, 14.8], [-2, 15], [4, 14]], 1, 0.2);
  },
  shoulder(g, side) {
    for (const [z, k, o] of [[-5.4, 0.86, 3.4], [-1.8, 0.96, 1.9], [1.8, 0.94, 0]]) { sculpt(g, z > 0 ? PLATE_ : JET, S.cut(S.egg([0, side * (o + 1.6), z], [7.8 * k, 7 * k, 5.4]), S.under([0, 0, z - 0.4], [0, 0, 1])), { lo: [-9, -13, -7], hi: [9, 13, 9], cell: 1.45, chisel: 3.4 }); if (z > 0) torus(g, EDGE, [0, side * (o + 1.6), z - 0.2], 7 * k, 0.5).scale.set(1.12, 1, 1); } box(g, JADE, [5.6, side * 3.6, 2.4], [0.8, 3, 0.8], 0.2);
  },
  arm(g, side, l) { sleeve(g, HIDE, 3.8, 3.4, l); },
  fore(g, side, l) {
    sleeve(g, HIDE, 3.3, 2.7, l); turned(g, JET, [0, 0, -0.4], [[0, 0], [3.8, 0], [5, 6], [4.4, 8], [0, 8]], 8); torus(g, EDGE, [0, 0, 6.8], 4.6, 0.6); fist(g, HIDE, l, 2.9); if (side > 0) return;
    for (const a of [-0.5, 0.5]) bar(g, JADE, [4.6, a * 4, 1], [5.2, a * 4.4, 6], 0.36, 0.36, 5); for (const y of [-1.7, 0, 1.7]) hull(g, EDGE, [[3.4, y - 0.6, l - 2], [3.4, y + 0.6, l - 2], [1, y + 0.6, l + 2.4], [1, y - 0.6, l + 2.4]], [[5, y, l + 1.4], [5, y + 0.1, l + 1.5], [4.4, y + 0.1, l + 3], [4.4, y, l + 3]]);
  },
  // The shield on the left hand: up is x, it looks along z.
  weapons: [null, (g) => {
    const rim = (k, z) => [[17, 0], [13, 8], [2, 9.8], [-9, 7.6], [-18, 0], [-9, -7.6], [2, -9.8], [13, -8]].map(([x, y]) => [x * k, y * k, z - (Math.abs(y) / 9.8) ** 2 * 2.6 * k]);
    hull(g, JET, rim(1, 2.4), rim(0.95, 4.8)); hull(g, PLATE_, rim(0.95, 4.2), rim(0.82, 5.8)); hull(g, JET, rim(0.8, 5.2), rim(0.62, 7.2)); for (const y of [-1, 1]) pipe(g, JADE, [[12.6, 0, 6.2], [8, y * 5.4, 5.4], [0.6, y * 7, 4.8], [-7, y * 5.2, 5.2], [-13.6, 0, 6.2]], 0.42, 22);
    slab(g, JADE, [[-7, 7], [7, 7], [4, 8.2], [-4, 8.2]], 1, 0.2); turned(g, EDGE, [0, 0, 6.6], [[0, 0], [3.6, 0], [2.8, 1.8], [0, 1.8]], 6); disc(g, JADE, [0, 0, 8.2], 1.6, 0.6, 6); bar(g, HIDE, [-4, 0, 1.6], [4, 0, 1.6], 1, 1, 7);
  }],
  own: [(g) => { const o = spot(g, [0, 0, 0], [0, Math.PI / 2, 0]); for (const [a, l] of [[0.2, 1.5], [2.1, 0.8], [3.3, 1.5], [5.2, 0.8]]) { torus(o, JET, [0, 0, 0], 13, 1.15, [0, 0, a], l); torus(o, JADE, [0, 0, 0], 11.9, 0.36, [0, 0, a + 0.05], l - 0.1); } }],
};
