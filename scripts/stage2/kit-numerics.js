// Second stages of the numerics. Finite differences: everything square, riveted, locked to one grid. Meshless: plates and nodes that hold together without touching.
import { add, bar, bolts, box, corners, group, roll, TAU, THREE, torus, turned } from './kit.js';
import { PLAN } from './numerics.js';
import { frames } from './parts.js';

const { crawler, boom, borer, legs, trooper, command, screens } = PLAN;

// ---- finite differences ------------------------------------------------------------------------

/** Square lattice in a heavy frame, lit from behind: the face looks to the front and leans back. */
function lattice(g, at, w, h, nw, nh, lean = 0.3, back = 'mesh') {
  const f = new THREE.Group(); f.position.set(...at); f.rotation.y = -lean; g.add(f);
  add(f, new THREE.BoxGeometry(0.8, w - 2, h - 2), back, [-0.6, 0, h / 2]);
  for (let i = 0; i <= nw; i++) { const y = (i / nw - 0.5) * w, edge = i % nw === 0; box(f, edge ? 'flare' : 'pitch', [0.4, y, 0], [edge ? 3.4 : 1.8, edge ? 2.6 : 1.5, h], 0.4); }
  for (let i = 0; i <= nh; i++) { const z = (i / nh) * h, edge = i % nh === 0; box(f, edge ? 'flare' : 'pitch', [0.4, 0, z - (edge ? 1.3 : 0.75)], [edge ? 3.4 : 1.8, w + 2.4, edge ? 2.6 : 1.5], 0.4); }
  for (const s of [1, -1]) for (const z of [0, h]) box(f, 'blaze', [1.6, s * w * 0.5, z - 1.7], [3.4, 3.4, 3.4], 0.5);
  return f;
}
/** Two lattices beside the boring head, and a cell of square beams round the globe. */
function shutter(g) {
  for (const s of [1, -1]) {
    lattice(g, [18, s * 18, 3], 15, 24, 3, 5, 0.34);
    bar(g, 'pitch', [2, s * 10, 15], [16, s * 16, 14], 1.9); bar(g, 'chrome', [3, s * 10, 19], [13, s * 16, 22], 1.1);
  }
  const X = [-22, 5], Y = 13, Z = [14, 26, 39];
  for (const x of X) for (const s of [1, -1]) { box(g, 'pitch', [x + (x < 0 ? 2.6 : 0), s * (Y - 0.6), 8.4], [8, 7, 4.4], 0.7); box(g, 'soot', [x, s * Y, 9], [3.6, 3.6, 31], 0.5); box(g, 'amber', [x, s * Y, 39], [4.4, 4.4, 3.4], 0.6); }
  for (const z of Z.slice(1)) { for (const s of [1, -1]) box(g, 'flare', [-8.5, s * Y, z - 1.2], [25, 2.2, 2.4], 0.4); for (const x of X) box(g, 'flare', [x, 0, z - 1.2], [2.2, 24, 2.4], 0.4); }
  for (const k of [-1, 1]) { box(g, 'pitch', [-8.5, k * 4.4, 38], [25, 1.4, 1.5], 0.3); box(g, 'pitch', [-8.5 + k * 4.6, 0, 38], [1.4, 24, 1.5], 0.3); }
}

/** Square tower of steel cells with two barrels. `d`: which way they point, 1 east, -1 west. */
function post(g, x, y, d) {
  const w = 15, h = 52, c = corners(w / 2, w / 2);
  box(g, 'pitch', [x, y, 0], [22, 22, 6], 0.9); box(g, 'hazard', [x, y, 5.4], [20, 20, 2.4], 0.4);
  for (const [a, b] of c) box(g, 'soot', [x + a, y + b, 6], [3.8, 3.8, h], 0.5);
  for (let i = 0; i < 4; i++) { const z = 8 + i * 13; for (const s of [1, -1]) { box(g, i % 2 ? 'pitch' : 'flare', [x, y + s * w / 2, z], [w, 2.2, 2.6], 0.4); box(g, i % 2 ? 'pitch' : 'flare', [x + s * w / 2, y, z], [2.2, w, 2.6], 0.4); } }
  box(g, 'ember', [x, y, 11], [w - 4, w - 4, 34], 0.5);
  for (const s of [1, -1]) { box(g, 'pitch', [x, y + s * 5.8, 10], [1.3, 1.2, 38], 0.2); box(g, 'pitch', [x + s * 5.8, y, 10], [1.2, 1.3, 38], 0.2); }
  box(g, 'soot', [x, y, h + 4], [21, 21, 5], 0.9); box(g, 'flare', [x, y, h + 8.6], [22, 22, 1.8], 0.4);
  box(g, 'soot', [x - d * 1, y, h + 10], [14, 14, 9], 1); box(g, 'hazard', [x - d * 1, y, h + 18.6], [11, 11, 1.4], 0.3);
  for (const s of [1, -1]) { box(g, 'pitch', [x + d * 13, y + s * 3.4, h + 12], [17, 4.4, 4.4], 0.5); box(g, 'flare', [x + d * 21, y + s * 3.4, h + 11.4], [3.4, 5.8, 5.6], 0.5); box(g, 'hot', [x + d * 22.9, y + s * 3.4, h + 12.6], [0.8, 3, 3], 0.2); }
}
/** Four towers on the corners of one cell, and the beams of the grid between them. */
function battery(g) {
  const X = 66, Y = 50;
  for (const [x, y] of corners(X, Y)) post(g, x, y, Math.sign(x));
  for (const s of [1, -1]) {
    for (const z of [22, 48]) { box(g, 'soot', [0, s * Y, z], [2 * X - 17, 3.6, 4], 0.5); box(g, 'hot', [0, s * (Y + 1.9), z + 1], [2 * X - 20, 0.7, 1.8], 0.2); box(g, 'soot', [s * X, 0, z], [3.6, 2 * Y - 17, 4], 0.5); }
    for (const x of [-38, -19, 0, 19, 38]) box(g, 'pitch', [x, s * Y, 4], [2.4, 2.4, 46], 0.4); for (const y of [-18, 18]) box(g, 'pitch', [s * X, y, 4], [2.4, 2.4, 46], 0.4);
  }
  for (const s of [1, -1]) bolts(g, [-38, 0, 38].map((x) => [x, s * Y, 52]), 1.2, 1.2);
}

// ---- meshless ----------------------------------------------------------------------------------

/** Plate that has come off: a flat, pointed splinter of armour with a hot edge. */
function flake(g, at, [a, b, c], l, w, m = 'soot') {
  const f = new THREE.Group(); f.position.set(...at); f.rotation.set(a, b, c); g.add(f);
  const s = new THREE.Shape([[-l / 2, 0], [-l * 0.2, w / 2], [l * 0.24, w * 0.42], [l / 2, 0], [l * 0.24, -w * 0.42], [-l * 0.2, -w / 2]].map(([x, y]) => new THREE.Vector2(x, y)));
  const lay = (k, depth, z, mm) => { const q = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 1 }); q.scale(k, k, 1); add(f, q, mm, [0, 0, z]); };
  lay(1, 1.1, 0, m); lay(1.05, 0.3, -0.8, 'ember');
}
/** Node: a faceted core in a broken shell. */
function node(g, [x, y, z], r, lit = 'amber') {
  const core = new THREE.IcosahedronGeometry(r, 0); add(g, core, lit, [x, y, z], [0.4, 0.2, 0.3]);
  const e = new THREE.IcosahedronGeometry(r * 1.22, 0), p = e.attributes.position, seen = new Set();
  for (let i = 0; i < p.count; i += 3) for (let k = 0; k < 3; k++) {
    const q = (n) => [p.getX(n), p.getY(n), p.getZ(n)], u = q(i + k), v = q(i + ((k + 1) % 3)), key = [u, v].map((t) => t.map((n) => n.toFixed(2)).join()).sort().join('|');
    if (!seen.has(key)) { seen.add(key); const t = new THREE.Group(); t.position.set(x, y, z); t.rotation.set(0.4, 0.2, 0.3); g.add(t); bar(t, 'flare', u, v, r * 0.1, r * 0.1, 6); }
  }
}
/** The trooper without its shield: the armour hangs round it in splinters, and a ring of nodes takes the blows. */
function loose(g, low) {
  trooper(g, low, true);
  const z0 = low ? 7 : 10, lift = low ? 15 : 19;
  for (const s of [1, -1]) {
    flake(g, [-1, s * 12.6, z0 + 9], [s * -0.9, 0.1, s * 0.3], 12, 5.6); flake(g, [-9, s * 11, z0 + 2], [s * -1.1, 0.4, s * 0.5], 9.5, 4.4); flake(g, [7, s * 12, z0 + 3], [s * -1.1, -0.3, s * -0.35], 8.5, 4);
    flake(g, [-12.5, s * 5, z0 + 12], [s * -0.3, -0.5, s * 0.35], 11, 4.6);
  }
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.2, r = 21, z = lift - 4 + Math.sin(i * 2.3) * 4; node(g, [Math.cos(a) * r, Math.sin(a) * r, z], i % 3 ? 2.7 : 3.7); }
  // Three larger ones stand before it where the shield was.
  for (const y of [-7, 0, 7]) bar(g, 'hot', [14, y, z0 + 4 + Math.abs(y) * 0.3], [17.5, y * 1.5, z0 + 5], 0.5, 0.2, 6);
}

/** One node of the field round the hall: the game lets it rise and sink. */
const float = (g, size) => { node(g, [0, 0, 0], size); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + roll(i, size) * 0.5; flake(g, [Math.cos(a) * size * 2, Math.sin(a) * size * 2, (roll(i, 3) - 0.5) * size * 1.6], [roll(i, 5) * 2, roll(i, 6) * 2, a + TAU / 4], size * 1.3, size * 0.55); } };

export const SIZES = [6, 8.5, 11];
export const kits = {
  'karst+fdm': { half: 70, turns: 32, build: () => group(shutter), hold: () => group((g) => { crawler(g); }) },
  ...frames('upwind+meshless', 2, (low) => ({ half: 52, turns: 32, build: () => group((g) => loose(g, !!low)) })),
  'command+fdm': { half: 148, build: () => group(battery), hold: () => group((g) => { command(g); screens(g, 0); }) },
  ...frames('node', 3, (i) => ({ half: 36, still: true, build: () => group((g) => float(g, SIZES[i])) })),
};

/** Where the nodes hang round a hall, px of the world: x, y to the north, height, size. The game has the same list. */
export const FIELD = [[-78, 44, 44, 1], [-30, 62, 74, 2], [34, 60, 62, 0], [80, 38, 70, 2], [-88, -4, 62, 0], [88, -8, 40, 1], [-66, -50, 40, 2], [-6, -62, 30, 1], [60, -52, 48, 2], [2, 10, 104, 1]];
const field = (g) => { for (const [x, y, z, i] of FIELD) { const t = new THREE.Group(); t.position.set(x, y, z); g.add(t); float(t, SIZES[i]); } };
const karst = (g) => { crawler(g); boom(g); borer(g, 0); }, hall = (g) => { command(g); screens(g, 0); };
export const studies = {
  karst: { half: 84, build: () => group(karst) }, 'karst+fdm': { half: 84, build: () => group((g) => { karst(g); shutter(g); }) },
  upwind: { half: 54, build: () => group((g) => { legs(g); trooper(g, false); }) }, 'upwind+meshless': { half: 54, build: () => group((g) => { legs(g); loose(g, false); }) },
  command: { half: 160, still: true, build: () => group(hall) }, 'command+fdm': { half: 160, still: true, build: () => group((g) => { hall(g); battery(g); }) }, 'command+meshless': { half: 160, still: true, build: () => group((g) => { hall(g); field(g); }) },
};
