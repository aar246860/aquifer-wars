// Numerics: dark armour with bright orange edges. Boxy, bolted, tracked.
import { add, ball, bar, bolts, box, corners, disc, dome, group, mat, pipe, round, slab, stand, surface, TAU, THREE, torus, track, turned } from './kit.js';
import { building, frames } from './parts.js';

// ---- siege tower -------------------------------------------------------------------------------

function hull(g, siege) {
  const z = siege ? 1.5 : 3;
  for (const s of [1, -1]) { track(g, s * 13.4, 42, { R: siege ? 4 : 4.8, guard: 'soot' }); const y = s * 18, top = siege ? 9.6 : 11.2; box(g, 'flare', [0, y, top], [35, 1.5, 1.8], 0.4); box(g, 'blaze', [0, y - s * 1.3, top + 0.7], [34, 1, 1.4], 0.3); for (const x of [-17.6, 17.6]) box(g, 'flare', [x, s * 14.2, top], [1.5, 8, 1.8], 0.4); bolts(g, [-12, -4, 4, 12].map((x) => [x, s * 15, top + 1.5])); }
  slab(g, 'soot', [[-19, z + 1], [-19, z + 7.5], [-14, z + 8.5], [12, z + 8.5], [20, z + 4], [20, z + 1.5], [16, z]], 19, 0.8);
  box(g, 'hazard', [-19.6, 0, z + 1.6], [3.4, 17, 5], 0.6);
  for (let i = 0; i < 5; i++) box(g, 'pitch', [-16 + i * 1.7, 0, z + 8], [0.8, 11, 1.5], 0.25);
  for (const s of [1, -1]) { bar(g, 'pitch', [-17, s * 7.5, z + 6], [-21.5, s * 7.5, z + 10], 1.5, 1.7); turned(g, 'lens', [17.4, s * 6.6, z + 5.4], [[0, 0], [1.4, 0], [1.4, 1.2], [0, 1.7]], 14); bar(g, 'blaze', [18.5, s * 4, z + 4], [21.8, s * 4, z + 2.8], 0.8); }
  if (siege) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const f = [sx * 25, sy * 23], root = [sx * 12, sy * 9, 8];
    bar(g, 'flare', root, [f[0], f[1], 13], 2.9, 2.2); bar(g, 'blaze', [sx * 10, sy * 12, 12], [sx * 20, sy * 18.6, 14.5], 1);
    turned(g, 'pitch', [...f, 0], [[0, 0], [6.4, 0], [6.4, 1.2], [4.4, 2.6], [0, 2.6]], 24); turned(g, 'blaze', [...f, 2], [[0, 0], [2, 0], [2, 18], [0, 18]], 20);
    turned(g, 'flare', [...f, 9], [[0, 0], [4, 0], [4, 7], [0, 7]], 24); turned(g, 'pitch', [...f, 19], [[0, 0], [3.6, 0], [3.6, 1.6], [0, 2.4]], 20);
    bolts(g, [0, 1, 2, 3, 4, 5].map((i) => [f[0] + Math.cos(i * 1.047) * 5.2, f[1] + Math.sin(i * 1.047) * 5.2, 1.4]), 0.6);
  }
}
/** Ring, housing, rams and the lattice at the front; `raise` is how far the rods stand out. */
function mount(g, raise) {
  turned(g, 'pitch', [0, 0, 10], [[0, 0], [12.5, 0], [12.5, 1.6], [11, 2.6], [0, 2.6]]); torus(g, 'blaze', [0, 0, 12.4], 11.4, 0.5);
  box(g, 'soot', [-5, 0, 12], [15.5, 15.5, 14.5], 1.1); box(g, 'hazard', [-5, 0, 23.6], [16.4, 16.4, 2], 0.5);
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) box(g, 'pitch', [-10 + i * 3, s * 7.8, 15], [1.6, 0.9, 6.5], 0.3);
  for (const [x, y] of [[-13, -9], [-13, 9], [3, -9], [3, 9]]) {
    turned(g, 'pitch', [x, y, 11], [[0, 0], [3, 0], [3, 10.5], [2.5, 12], [0, 12]], 24); torus(g, 'flare', [x, y, 20], 3.05, 0.55); turned(g, 'blaze', [x, y, 20], [[0, 0], [2.1, 0], [2.1, 7.5 + raise], [0, 7.5 + raise]], 20);
  }
  turned(g, 'blaze', [-5, 0, 24], [[0, 0], [4.4, 0], [4.4, 3 + raise], [0, 3 + raise]], 28);
  for (const s of [1, -1]) { pipe(g, 'rubber', [[-1, s * 8, 16], [5, s * 10.5, 14], [9, s * 9.5, 17], [13, s * 8, 20]], 0.9); bar(g, 'pitch', [2, s * 5.5, 14], [14, s * 7, 20.5], 1.9, 1.5); bar(g, 'blaze', [3, s * 3, 13], [13, s * 4.4, 18.5], 0.85); }
  // The lattice leans back a little, so that its face shows from every side.
  const f = new THREE.Group(); f.position.set(18.5, 0, 22.5); f.rotation.y = -0.32; g.add(f);
  box(f, 'pitch', [0, 0, -2], [17, 27, 3.2], 0.9); add(f, new THREE.BoxGeometry(13.6, 23.6, 0.6), 'mesh', [0, 0, 1.2]);
  for (let i = 0; i <= 4; i++) box(f, 'pitch', [-6.8 + i * 3.4, 0, 1.1], [0.75, 24, 1.1], 0.25);
  for (let i = 0; i <= 7; i++) box(f, 'pitch', [0, -11.9 + i * 3.4, 1.1], [14, 0.75, 1.1], 0.25);
  for (const [x, y] of [[-7.2, -12], [-7.2, 12], [7.2, -12], [7.2, 12]]) box(f, 'flare', [x, y, 0.4], [3, 3, 2], 0.5);
}
/** The weight on the rods: a dark block in a bright frame. */
function head(g) {
  box(g, 'soot', [-5, 0, 0], [20, 22, 5.2], 1); box(g, 'pitch', [-5, 0, 4.8], [13, 14, 2.6], 0.8);
  for (const s of [1, -1]) { box(g, 'flare', [-5, s * 10.8, 2.6], [21.4, 1.9, 3.2], 0.5); box(g, 'flare', [-5 + s * 9.8, 0, 2.6], [1.9, 21, 3.2], 0.5); box(g, 'hazard', [-5, s * 8.4, 5], [16, 1.7, 0.8], 0.3); }
  turned(g, 'brass', [-5, 0, 7.4], [[0, 0], [4.2, 0], [4.2, 1.4], [3.2, 2.2], [0, 2.2]], 28); turned(g, 'lens', [-5, 0, 9], [[0, 0], [2.9, 0], [2.7, 1], [1.6, 1.9], [0, 2.2]], 24);
  // Polished edges on the frame, and a light band on the housing.
  for (const s of [1, -1]) { box(g, 'blaze', [-5, s * 11.4, 5.5], [21, 0.7, 0.8], 0.25); box(g, 'blaze', [-5 + s * 10.4, 0, 5.5], [0.7, 22, 0.8], 0.25); }
  bolts(g, corners(8.6, 9.6).map(([x, y]) => [x - 5, y, 5.6]), 0.9, 1);
  bar(g, 'blaze', [-13, -9, 5], [-13, -9, 12], 0.35); turned(g, 'red', [-13, -9, 12], [[0, 0], [0.9, 0], [0.7, 1.4], [0, 1.6]], 10);
}

// ---- tracked auger -----------------------------------------------------------------------------

function rover(g) {
  for (const s of [1, -1]) { track(g, s * 9, 28, { R: 3.4, width: 5.6, pads: 24, guard: 'plate', wheels: 4 }); box(g, 'orange', [0, s * 12.2, 8.6], [22, 1.2, 1.4], 0.35); }
  slab(g, 'plate', [[-13, 4], [-13, 8], [-10, 9], [8, 9], [12, 6.4], [12, 4.4], [9, 3]], 12.6, 0.7);
  slab(g, 'orange', [[-13, 8.4], [-13, 17], [-11, 18.6], [-5, 18.6], [-2.6, 14], [-2.6, 8.4]], 12.4, 0.9);
  add(g, new THREE.BoxGeometry(0.5, 9.4, 4.6), mat('glassy', { emit: '#2C8FB4', glow: 0.7 }), [-3.5, 0, 15.4], [0, -0.48, 0]);
  for (const s of [1, -1]) {
    add(g, new THREE.BoxGeometry(4.6, 0.5, 4), 'glassy', [-7.6, s * 6.2, 15]); box(g, 'gun', [2.4, s * 4.6, 8.6], [8.4, 2.8, 4.4], 0.6);
    turned(g, 'lens', [9.8, s * 4.4, 8.2], [[0, 0], [1.2, 0], [1.2, 1], [0, 1.5]], 12); pipe(g, 'rubber', [[-3, s * 5.4, 10], [2, s * 7, 14], [8, s * 5, 17]], 0.65);
  }
  for (let i = 0; i < 4; i++) box(g, 'dark', [-12 + i * 1.5, 0, 18.4], [0.8, 8, 1], 0.25);
  bar(g, 'dark', [-12, 4.6, 17], [-12, 4.6, 22.6], 0.9, 1.1); turned(g, 'amber', [-6.4, -4, 18.6], [[0, 0], [1.2, 0], [1, 1.6], [0, 2]], 14);
}
/** Mast and gearbox. The bit is a sprite of its own, because turning the rig and turning the bit come to the same. */
function mast(g, down) {
  const top = down ? 17 : 27;
  for (const s of [1, -1]) { bar(g, 'gun', [8.6, s * 4.2, 7], [8.6, s * 4.2, 33], 1.25); bar(g, 'chrome', [6.8, s * 2.4, 8], [6.8, s * 2.4, top + 2], 0.7); }
  for (const z of [13, 19, 25]) box(g, 'dark', [8.6, 0, z], [1.4, 8.6, 1.1], 0.3);
  box(g, 'orange', [8.8, 0, 32], [4, 11.6, 2.8], 0.7); turned(g, 'steel', [8.8, 0, 34.6], [[0, 0], [2, 0], [2, 1.2], [0, 1.6]], 20);
  box(g, 'orange', [12.8, 0, top], [9.4, 10, 6.2], 1); box(g, 'plate', [12.8, 0, top + 6], [6.4, 7, 1.4], 0.5);
  for (const s of [1, -1]) box(g, 'dark', [13, s * 5.1, top + 1.6], [6, 0.7, 2.8], 0.25); turned(g, 'gun', [15, 0, top - 2], [[0, 0], [2.8, 0], [2.8, 2.2], [0, 2.2]], 24);
}
/** `f` eighths of a turn. */
function bit(g, f, down) {
  const tip = down ? 1 : 5, top = down ? 17 : 27, turn = (f / 8) * TAU, n = 60;
  bar(g, 'gun', [0, 0, tip + 1], [0, 0, top], 1.5); bar(g, 'chrome', [0, 0, tip + 3], [0, 0, tip - 1], 2.2, 0.2);
  pipe(g, 'chrome', Array.from({ length: n + 1 }, (_, i) => { const z = tip + 2 + ((top - tip - 3) * i) / n, a = turn - (z / 7) * TAU; return [Math.cos(a) * 3.3, Math.sin(a) * 3.3, z]; }), 1.15, 160);
  if (down) turned(g, mat('mud', { pattern: 'rock' }), [0, 0, 0], [[0, 0], [8.8, 0], [7.4, 1.6], [4.6, 3.6], [2.6, 3.2], [2.2, 1], [0, 1]], 28);
}

// ---- karst rig: a globe of water under pressure behind a boring head ------------------------------

function crawler(g) {
  for (const s of [1, -1]) {
    track(g, s * 12, 37, { R: 4.4, width: 7.4, pads: 28, guard: 'soot', wheels: 5 });
    box(g, 'flare', [0, s * 16.2, 10.2], [30, 1.5, 1.8], 0.4); box(g, 'blaze', [0, s * 14.6, 10.9], [29, 0.9, 1.2], 0.3);
  }
  slab(g, 'soot', [[-17, 4], [-17, 9.5], [-13, 11], [10, 11], [16, 7], [16, 5], [12, 3]], 16.6, 0.8);
  box(g, 'hazard', [-17.4, 0, 4.6], [2.6, 15, 4.6], 0.6); turned(g, 'pitch', [-2, 0, 10.4], [[0, 0], [11, 0], [11, 1.4], [9.6, 2.4], [0, 2.4]], 40);
  for (const s of [1, -1]) turned(g, 'red', [-17, s * 6.4, 9.6], [[0, 0], [1.2, 0], [1, 1.4], [0, 1.6]], 12);
}
/** The globe, and the boom that carries the boring head. */
const BASE = [13.5, 0, 17], LEAN = 1.92;
function boom(g) {
  const water = surface({ color: '#0C4A7C', metal: 0.5, emit: '#2FB4FF', glow: 0.75 });
  // The globe, held by hoops.
  ball(g, water, [-8.5, 0, 24], 9.6);
  for (const a of [0, Math.PI / 2]) torus(g, 'flare', [-8.5, 0, 24], 9.9, 0.95, [Math.PI / 2, a, 0]);
  torus(g, 'blaze', [-8.5, 0, 24], 10, 0.8); turned(g, 'pitch', [-8.5, 0, 12], [[0, 0], [8.4, 0], [8.4, 3], [6.6, 5], [0, 5]], 36);
  turned(g, 'flare', [-8.5, 0, 33], [[0, 0], [3.4, 0], [3.4, 1.6], [2, 2.6], [0, 2.6]], 24); bar(g, 'chrome', [-8.5, 0, 35], [-8.5, 0, 38.6], 1);
  // Boom, with a hose of glowing water on either side.
  box(g, 'soot', [4, 0, 13], [16, 11, 8.4], 1.1); box(g, 'hazard', [3.4, 0, 21], [12, 11.6, 1.6], 0.4);
  for (const s of [1, -1]) {
    pipe(g, water, [[-6, s * 8.6, 20], [0, s * 10.4, 19], [7, s * 9.4, 19], [13, s * 6, 18]], 1.7);
    bar(g, 'flare', [-1, s * 6.6, 14], [13, s * 6.6, 17], 1.8, 1.6); bar(g, 'chrome', [3, s * 6.6, 12], [13, s * 6.6, 13], 1);
  }
}
/** `f` thirds of the way from one thread to the next: the head has three, so that three pictures make it turn. */
function borer(g, f) {
  const h = new THREE.Group(); h.position.set(...BASE); h.rotation.y = LEAN; g.add(h);
  turned(h, 'flare', [0, 0, -2.6], [[0, 0], [9.4, 0], [10, 1], [10, 3.6], [9, 4.6], [0, 4.6]], 40); torus(h, 'blaze', [0, 0, 1.8], 9.2, 0.7);
  bolts(h, round(8, 7.6, -2.8).map(([x, y, z]) => [x, y, z]), 0.8, 0.9);
  const L = 22, R = 8.4, at = (t) => R * (1 - t) ** 0.85 + 0.35;
  turned(h, 'chrome', [0, 0, 2], [[0, 0], ...[0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [at(t) * 0.86, t * L]), [0, L + 0.6]], 40);
  for (let k = 0; k < 3; k++) {
    const turn = ((k + f / 3) / 3) * TAU, line = (r) => Array.from({ length: 31 }, (_, i) => { const t = i / 30, a = turn - t * TAU * 1.05; return [Math.cos(a) * at(t) * r, Math.sin(a) * at(t) * r, 2 + t * L]; });
    pipe(h, 'pitch', line(0.98), 1.35, 90); pipe(h, 'hot', line(1.12), 0.62, 90);
  }
}

// ---- infantry ----------------------------------------------------------------------------------

function legs(g) {
  for (const [x, s] of [[1.6, 1], [-1.8, -1]]) {
    box(g, 'dark', [x, s * 4.6, 0], [10.6, 5.2, 3], 1); box(g, 'gun', [x + 3.6, s * 4.6, 1.6], [4, 4.8, 2], 0.8);
    bar(g, 'gun', [x - 1, s * 4.6, 2.4], [x * 0.3 - 1, s * 3.6, 8.4], 2.1, 2.4); box(g, 'orange', [x + 0.8, s * 4.8, 4.2], [1.8, 3.6, 3], 0.5);
  }
  box(g, 'plate', [-1.2, 0, 6.6], [8, 9.4, 3.6], 1.1); for (const s of [1, -1]) box(g, 'dark', [-0.6, s * 4.8, 6], [4.4, 2, 3], 0.6);
}
/** Five-point stencil held as a shield, tipped back so that the cross reads from every side. */
function stencil(g, at, arm, lean) {
  // In the frame of the shield: x to the front, y across, z up along it.
  const f = new THREE.Group(), r = arm * 0.78; f.position.set(...at); f.rotation.y = -lean; g.add(f);
  for (const s of [1, -1]) for (const end of [[0, s * arm], [s * arm * 0, s * arm]].map((_, i) => (i ? [0, s * arm] : [s * arm, 0]))) { bar(f, 'hot', [0, 0, 0], [0, ...end], 0.95); bar(f, 'gun', [-1.4, 0, 0], [-1.4, ...end], 1.3); }
  for (const [y, z] of [[0, 0], [arm, 0], [-arm, 0], [0, arm], [0, -arm]]) { const mid = !y && !z, k = mid ? 5.4 : 4.9; box(f, 'dark', [-0.7, y, z - k / 2 - 0.3], [2.6, k + 0.6, k + 0.6], 0.8); box(f, mid ? 'hot' : 'amber', [0.7, y, z - k / 2 + 0.3], [1.6, k - 0.8, k - 0.6], 0.5); }
  for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4, b = a + TAU / 4; bar(f, 'gun', [-1.4, Math.cos(a) * r, Math.sin(a) * r], [-1.4, Math.cos(b) * r, Math.sin(b) * r], 0.6); }
}
function trooper(g, low, bare = false) {
  const x = low ? -5 : -3, z = low ? 7 : 9;
  box(g, 'plate', [x, 0, z], [8.4, 11, 8], 1.8, undefined, 0.92); box(g, 'orange', [x + 3.7, 0, z + 3], [1.6, 6.4, 3], 0.5); box(g, 'dark', [x - 6, 0, z + 0.8], [4.8, 9, 8], 1);
  for (const s of [1, -1]) { turned(g, 'steel', [x - 6.4, s * 2.4, z + 8], [[0, 0], [1.4, 0], [1.4, 1.2], [0, 1.8]], 16); box(g, 'orange', [x - 0.2, s * 6.6, z + 4.8], [6, 3.6, 3.6], 1.2); }
  box(g, 'red', [x - 8.4, 0, z + 5.6], [0.5, 4, 1.2], 0.2);
  dome(g, 'gun', [x + 0.4, 0, z + 7.6], 4, 5); torus(g, 'dark', [x + 0.4, 0, z + 8.2], 3.9, 0.7); box(g, 'hot', [x + 3.6, 0, z + 8.8], [1.6, 4.4, 1.2], 0.4); box(g, 'orange', [x - 0.2, 0, z + 11.8], [5, 1.1, 1.3], 0.4);
  for (const s of [1, -1]) { const e = low ? [x + 6, s * 6.4, z + 1.6] : [x + 5, s * 7.4, z + 2]; bar(g, 'gun', [x + 0.4, s * 6.8, z + 5], e, 1.8, 1.6); bar(g, 'dark', e, [9, s * 3.4, low ? 12 : 13], 1.6, 1.4); }
  const y = -5, h = low ? 7.6 : 9.4;
  bar(g, 'dark', [low ? 1 : 4, y, h], [12, y, h], 1.5); bar(g, 'chrome', [11, y, h], [18.4, y, h], 1.05, 0.95); turned(g, 'orange', [18, y, h - 1.4], [[0, 0], [1.2, 0], [1.2, 2.8], [0, 2.8]], 14); box(g, 'gun', [low ? 2 : 5, y, h - 1.8], [6, 2.4, 3.6], 0.6);
  if (!bare) stencil(g, [11, 0, low ? 17 : 15.4], low ? 13.4 : 12, low ? 0.7 : 0.95);
}

// ---- buildings ---------------------------------------------------------------------------------

function floor(g, w, d, h) {
  box(g, 'dark', [0, 0, 0], [w + 1.5, d + 1.5, h - 2], 1); box(g, 'deck', [0, 0, h - 2.6], [w, d, 2.6], 0.7);
  for (const [x, y] of corners(w / 2 - 3, d / 2 - 3)) { box(g, 'orange', [x, y, h - 1], [6, 6, 1.6], 0.5); bolts(g, [[x, y, h + 0.5]], 1.2, 1.1); }
}
/** Lattice tower with the drill string down the middle. */
function derrick(g, x, y, z, h, wide, narrow) {
  const n = 5, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (l, [sx, sy]) => { const w = (wide + ((narrow - wide) * l) / n) / 2; return [x + sx * w, y + sy * w, z + (h * l) / n]; };
  for (let l = 0; l < n; l++) C.forEach((c, i) => {
    const d = C[(i + 1) % 4];
    bar(g, 'steel', at(l, c), at(l + 1, c), 1.8, 1.7); bar(g, l % 2 ? 'orange' : 'steel', at(l + 1, c), at(l + 1, d), 1.15); bar(g, 'gun', at(l, c), at(l + 1, d), 0.7); bar(g, 'gun', at(l, d), at(l + 1, c), 0.7);
  });
  for (const c of C) { const [a, b] = at(0, c); box(g, 'dark', [a, b, z - 1], [6, 6, 3], 0.7); bolts(g, [[a - 2, b - 2, z + 2], [a + 2, b + 2, z + 2]], 0.7); }
  bar(g, 'chrome', [x, y, z], [x, y, z + h], 1.7); box(g, 'orange', [x, y, z + h * 0.52], [8.4, 8.4, 9.6], 1); box(g, 'hazard', [x, y, z + h * 0.52 + 2.4], [8.9, 8.9, 2.4], 0.3);
  box(g, 'orange', [x, y, z + h], [narrow + 8, narrow + 8, 4], 0.9); for (const s of [1, -1]) turned(g, 'steel', [x + s * 3, y, z + h + 4], [[0, 0], [2.6, 0], [2.6, 1.4], [0, 1.4]], 20); box(g, 'red', [x, y, z + h + 4], [3, 3, 4.4], 0.6);
}
function command(g) {
  floor(g, 124, 92, 6);
  for (const [x, y, z, l, w, h, m] of [[-32, -6, 6, 56, 30, 24, 'paint'], [-39, 6, 30, 42, 26, 20, 'crate'], [-32, 28, 6, 56, 24, 18, 'rack']]) {
    box(g, m, [x, y, z], [l, w, h], 0.8); for (const [a, b] of corners(l / 2 - 0.8, w / 2 - 0.8)) box(g, 'gun', [x + a, y + b, z - 0.2], [2.6, 2.6, h + 0.6], 0.4);
    for (const s of [1, -1]) box(g, 'gun', [x, y + s * (w / 2 - 0.8), z + h - 1.6], [l, 2, 2], 0.4);
  }
  box(g, 'dark', [-32, -21.2, 9.6], [54, 1.2, 18.4], 0.4); box(g, 'dark', [-39, -7.2, 31.6], [39, 1.2, 16.4], 0.4);
  box(g, 'gun', [-12, 6, 30], [9.4, 18, 6.4], 0.9); for (const s of [-4, 4]) { torus(g, 'steel', [-12, 6 + s, 36.4], 3, 0.5); disc(g, 'rubber', [-12, 6 + s, 36], 2.8, 0.7); }
  for (let i = 0; i < 4; i++) box(g, 'steel', [-54 + i * 10, 8, 50], [6, 12, 1.4], 0.4);
  bar(g, 'chrome', [-56, 14, 50], [-56, 14, 66], 0.6); bar(g, 'chrome', [-51, 14, 50], [-51, 14, 60], 0.45); torus(g, 'steel', [-24, 10, 55], 4.4, 0.8, [0.9, 0.3, 0]); bar(g, 'gun', [-24, 10, 50], [-24, 10, 55], 1);
  box(g, 'rubber', [34, 8, 5.4], [47, 47, 5.6], 0.8); box(g, 'hazard', [34, -16, 6], [46, 3, 7], 0.5); turned(g, 'steel', [34, 8, 11], [[0, 0], [9, 0], [9, 2], [7, 4], [0, 4]], 32);
  bolts(g, round(8, 7.6, 13.6).map(([x, y, z]) => [x + 34, y + 8, z]), 0.8); derrick(g, 34, 8, 11, 74, 36, 11);
  // Discharge main: wellhead, elbow, past the containers.
  pipe(g, 'main', [[34, 4, 13], [34, -26, 13], [34, -32, 13], [28, -32, 13], [-44, -32, 13], [-50, -32, 13], [-50, -26, 13], [-50, -18, 13]], 4.8, 200);
  for (const x of [20, -4, -28]) { bar(g, 'orange', [x, -32, 13], [x + 3, -32, 13], 6.6); box(g, 'gun', [x + 1.5, -32, 5.6], [5, 7, 4], 0.6); for (let i = 0; i < 6; i++) { const b = -32 + Math.cos((i / 6) * TAU) * 5.4, c = 13 + Math.sin((i / 6) * TAU) * 5.4; bar(g, 'chrome', [x - 0.6, b, c], [x + 3.6, b, c], 0.6); } }
  turned(g, 'gun', [34, -32, 5.6], [[0, 0], [8.4, 0], [8.4, 2], [7.2, 3], [7.2, 13], [8, 14], [8, 16], [0, 16]], 32); torus(g, 'orange', [34, -32, 25], 5, 0.9); bar(g, 'steel', [34, -32, 20], [34, -32, 25], 1.1);
  for (const [x, y] of [[5, 0], [0, 5]]) bar(g, 'orange', [34 - x, -32 - y, 25], [34 + x, -32 + y, 25], 0.6);
}
const screens = (g, f) => {
  add(g, new THREE.BoxGeometry(51, 0.8, 15), mat('amber', { pattern: 'screen', phase: f, from: 14, span: 9 }), [-32, -22, 18.6]);
  add(g, new THREE.BoxGeometry(36, 0.8, 13), mat('amber', { pattern: 'screen', phase: f + 9, from: 36, span: 8 }), [-39, -8, 40]);
};
function server(g) {
  floor(g, 62, 60, 5);
  for (const x of [-19, 0, 19]) {
    box(g, 'rack', [x, 0, 4.6], [16.4, 46, 34], 1); box(g, 'dark', [x, -22.6, 7.4], [14.4, 1.6, 29.4], 0.5); box(g, 'gun', [x, 0, 38], [14.6, 42, 2.4], 0.7); for (const s of [1, -1]) box(g, 'orange', [x, s * 21.6, 37.6], [15, 1.4, 1.6], 0.4);
    for (const y of [10, -9]) { torus(g, 'steel', [x, y, 40.6], 5.4, 0.7); disc(g, 'rubber', [x, y, 40], 5.2, 0.6); for (const [a, b] of round(6, 4.8, 0, 0.5)) bar(g, 'gun', [x, y, 41], [x + a, y + b, 40.8], 0.7, 1); }
    pipe(g, 'rubber', [[x - 3, 22, 30], [x - 3, 27, 26], [x - 3, 28, 12], [x - 3, 27, 5]], 1.3); pipe(g, 'rubber', [[x + 3, 22, 24], [x + 3, 26, 21], [x + 3, 27, 10], [x + 3, 26, 5]], 1.3);
  }
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) box(g, 'orange', [s * 29.4, 18 - i * 7.4, 6], [5, 2.6, 30], 0.5); bar(g, 'chrome', [s * 29.4, 21, 34], [s * 29.4, -22, 34], 1.1); }
}
const jobs = (g, f) => { for (const [i, x] of [-19, 0, 19].entries()) add(g, new THREE.BoxGeometry(12.8, 0.8, 27), mat('amber', { pattern: 'jobs', phase: f / 2 + i * 1.7 }), [x, -23.6, 22.2]); };
function refinery(g) {
  floor(g, 62, 60, 5); box(g, 'rack', [-7, 14, 4.6], [43, 20, 14.6], 1); box(g, 'hazard', [-7, 3.4, 7], [43, 1.6, 4], 0.4); for (const s of [1, -1]) box(g, 'gun', [-7, 14 + s * 9.4, 18.2], [43, 2, 1.6], 0.4);
  for (const x of [-20, -7, 6]) {
    turned(g, 'steel', [x, 14, 18.6], [[0, 0], [6.6, 0], [6.6, 1.4], [5.8, 2.4], [5.8, 7.6], [6.6, 8.4], [6.6, 10], [0, 10]], 36); bolts(g, round(6, 5.6, 28.4).map(([a, b, z]) => [x + a, 14 + b, z]), 0.7, 0.9);
    bar(g, 'orange', [x, 6, 12], [x, -11, 12], 3.8); bar(g, 'gun', [x, 0.4, 12], [x, -2.6, 12], 5.2);
  }
  bar(g, 'orange', [-27, -12, 12], [16, -12, 12], 6.4); for (const x of [-29, 11.6]) bar(g, 'gun', [x, -12, 12], [x + 3, -12, 12], 8.2); add(g, new THREE.SphereGeometry(6, 28, 16), 'gun', [-29, -12, 12]);
  pipe(g, 'orange', [[22, -12, 12], [22, 6, 12], [22, 18, 12], [22, 24, 9], [22, 25, 4]], 5.4, 90); bar(g, 'gun', [22, 4, 12], [22, 7, 12], 6.8);
  turned(g, 'steel', [22, -12, 4.6], [[0, 0], [10, 0], [10, 2], [8.8, 3], [8.8, 15], [7, 18.4], [0, 18.4]], 40); torus(g, 'orange', [22, -12, 14], 8.9, 0.8); dome(g, 'green', [22, -12, 23], 5.4, 2.6);
  bar(g, 'gun', [-7, -12, 18], [-7, -12, 26], 1.4); torus(g, 'red', [-7, -12, 26], 6, 1); for (const [a, b] of round(3, 6, 0, 0.4)) bar(g, 'steel', [-7, -12, 26], [-7 + a, -12 + b, 26], 0.7);
}
const plungers = (g, f) => {
  for (const [i, x] of [-20, -7, 6].entries()) {
    const z = 31 + Math.sin((f / 6 + i / 3) * TAU) * 5;
    turned(g, 'chrome', [x, 14, 26], [[0, 0], [2.9, 0], [2.9, z - 24], [0, z - 24]], 24); turned(g, 'orange', [x, 14, z + 2], [[0, 0], [5.4, 0], [5.4, 3.2], [4, 4.6], [0, 4.6]], 32); turned(g, 'gun', [x, 14, z + 6.4], [[0, 0], [2, 0], [2, 1.2], [0, 1.6]], 16);
  }
};
function fvm(g) {
  box(g, 'dark', [0, 0, 0], [94, 94, 3], 1); box(g, 'floor', [0, 0, 2.4], [91, 91, 2.6], 0.7); for (const [x, y] of corners(43, 43)) box(g, 'orange', [x, y, 1], [7, 7, 4.6], 0.7);
  for (const [x, y, h] of [[-21, 21, 16], [21, 21, 10], [-21, -21, 7]]) {
    box(g, 'plate', [x, y, 4.6], [26, 26, h], 1); box(g, 'dark', [x, y, 4.2 + h], [23.4, 23.4, 1.4], 0.4); add(g, new THREE.BoxGeometry(21.4, 21.4, 0.5), 'grid', [x, y, 5.8 + h]);
    for (const [a, b] of corners(12, 12)) box(g, 'orange', [x + a, y + b, 4 + h], [3, 3, 2.2], 0.5);
  }
  for (const x of [-41, 41]) {
    box(g, 'rubber', [x, 0, 4.4], [6, 84, 3], 0.6); bar(g, 'chrome', [x, 41, 8], [x, -41, 8], 0.9); bar(g, 'orange', [x, 26, 8], [x, 4, 50], 2.7); bar(g, 'orange', [x, -30, 8], [x, -8, 50], 2.7);
    bar(g, 'steel', [x, 15, 28], [x, -19, 28], 1.6); bar(g, 'steel', [x, 15, 28], [x, -8, 50], 0.9); bar(g, 'steel', [x, -19, 28], [x, 4, 50], 0.9);
    for (const y of [26, -30]) { box(g, 'gun', [x, y, 5], [9.4, 11.4, 6.4], 1); box(g, 'hazard', [x, y, 7], [9.8, 11.8, 1.8], 0.3); }
  }
  for (const y of [5, -9]) { box(g, 'plate', [0, y, 50], [92, 4, 7], 0.7); for (const z of [49.8, 56]) box(g, 'orange', [0, y, z], [93, 4.8, 1.4], 0.4); }
  box(g, 'hazard', [0, -11.4, 51.4], [91, 0.8, 4.4], 0.3); for (const x of [-40, -28, -14, 0, 14, 28, 40]) box(g, 'gun', [x, -2, 52], [2.5, 11, 3], 0.5);
}
/** Trolley, hoist and the cell it carries along the gantry. */
function trolley(g, f) {
  const x = Math.sin((f / 24) * TAU) * 24;
  box(g, 'orange', [x, -2, 57], [15.6, 17.6, 5.6], 1); box(g, 'plate', [x, -2, 62.4], [9, 10, 3.4], 0.8); turned(g, 'amber', [x + 5, 3, 62.6], [[0, 0], [1.4, 0], [1.2, 1.8], [0, 2.2]], 14);
  for (const s of [1, -1]) { bar(g, 'chrome', [x + s * 4, -12, 58], [x + s * 4, -12, 36], 0.7); turned(g, 'gun', [x + s * 7, 6, 58], [[0, 0], [1.4, 0], [1.4, 3], [0, 3]], 14); }
  box(g, 'gun', [x, -12, 34.6], [13, 5, 2.4], 0.7); box(g, 'plate', [x, -12, 21.6], [15.4, 15.4, 13.6], 0.9); for (const [a, b] of corners(7.4, 7.4)) box(g, 'orange', [x + a, b - 12, 21.4], [2.2, 2.2, 14], 0.5);
  add(g, new THREE.BoxGeometry(12, 12, 0.6), 'grid', [x, -12, 35.3]); add(g, new THREE.BoxGeometry(12, 0.6, 10.4), 'ember', [x, -19.7, 28.4]);
  for (let i = -1; i < 2; i++) { box(g, 'dark', [x + i * 3.6, -19.9, 23], [0.8, 0.8, 11], 0.2); box(g, 'dark', [x, -19.9, 28 + i * 3.4], [12, 0.8, 0.8], 0.2); }
}
/** The press stands behind three cabinets that hold the Jacobian. */
const Y = 14;
function foundry(g) {
  floor(g, 94, 92, 5); box(g, 'plate', [0, Y, 4.6], [75, 39, 8.6], 1); box(g, 'hazard', [0, Y - 19.6, 6], [74, 1, 6], 0.4);
  for (const [x, y] of corners(30, 12)) { turned(g, 'chrome', [x, Y + y, 13], [[0, 0], [3.5, 0], [3.5, 63], [0, 63]], 28); turned(g, 'orange', [x, Y + y, 12.6], [[0, 0], [6.4, 0], [6.4, 3], [5, 5.6], [0, 5.6]], 28); torus(g, 'gun', [x, Y + y, 70], 4.4, 1.1); }
  box(g, 'plate', [0, Y, 74], [75, 35, 9], 1.3); box(g, 'orange', [0, Y, 82.6], [46, 22, 7.4], 1.2, undefined, 0.88); box(g, 'red', [0, Y, 89.6], [4.4, 4.4, 6], 0.8);
  for (const s of [1, -1]) { box(g, 'orange', [0, Y + s * 17, 80.4], [76, 2, 3], 0.6); box(g, 'orange', [s * 37, Y, 80.4], [2, 35, 3], 0.6); for (let i = 0; i < 5; i++) box(g, 'gun', [-28 + i * 14, Y + s * 17.7, 75], [2.4, 1.4, 6], 0.4); }
  for (const x of [-14, 14]) {
    turned(g, 'steel', [x, Y, 89.4], [[0, 0], [6, 0], [6, 1.4], [5, 2.4], [5, 6.4], [3, 8.4], [0, 8.4]], 32); bolts(g, round(6, 5.4, 90.6).map(([a, b, z]) => [x + a, Y + b, z]), 0.6);
    pipe(g, 'rubber', [[x, Y - 4, 92], [x, Y - 14, 91], [x, Y - 18.6, 84], [x, Y - 18.8, 76]], 1.4);
  }
  for (const x of [-31, 0, 31]) {
    box(g, 'dark', [x, -30, 4.6], [25.6, 16.6, 28.6], 1.2); box(g, 'gun', [x, -30, 32], [26.4, 17.4, 2.4], 0.7); box(g, 'ember', [x, -30, 33.8], [20, 11, 1.2], 0.4); for (let i = 0; i < 5; i++) box(g, 'gun', [x - 8 + i * 4, -30, 34.2], [1.6, 12.4, 1.6], 0.4);
    for (const s of [1, -1]) box(g, 'orange', [x + s * 12.4, -37.8, 5], [1.6, 1.6, 27], 0.4); pipe(g, 'orange', [[x, -22, 26], [x, -17, 25], [x, -10, 14], [x, -5, 10]], 1.9);
  }
}
/** The crosshead comes down on the sample, which gives way under it. */
function press(g, f) {
  const down = (1 - Math.cos((f / 10) * TAU)) / 2, z = 44 - down * 13, tall = 17 - down * 5, r = 13 + down * 2;
  turned(g, mat('stone', { color: '#8A6A44', pattern: 'rock' }), [0, Y, 13], [[0, 0], [r, 0], [r + 1, tall * 0.5], [r, tall], [0, tall]], 40); torus(g, 'ember', [0, Y, 13 + tall * 0.5], r + 1, 1.3);
  turned(g, 'steel', [0, Y, z - 8], [[0, 0], [13.4, 0], [13.4, 3], [11, 5], [9, 8.4], [0, 8.4]], 40); turned(g, 'chrome', [0, Y, z + 6], [[0, 0], [6.2, 0], [6.2, 70 - z], [0, 70 - z]], 32);
  box(g, 'plate', [0, Y, z], [58, 16, 8], 1); for (const s of [1, -1]) box(g, 'orange', [0, Y + s * 7.8, z + 6], [59, 1.8, 2.6], 0.5); box(g, 'hazard', [0, Y - 8.3, z + 0.6], [57, 0.8, 5], 0.3);
  for (const [x, y] of corners(30, 12)) turned(g, 'gun', [x, Y + y, z + 1], [[3.7, 0], [6, 0], [6, 6], [3.7, 6], [3.7, 0]], 24);
  for (const [i, x] of [-31, 0, 31].entries()) add(g, new THREE.BoxGeometry(21.6, 0.7, 21.6), mat('ember', { pattern: 'jacobian', from: x - 10.6, span: 10, phase: f + i * 3 }), [x, -38.6, 20.6]);
}

/** What the kits of the second stage are built on. */
export const PLAN = { crawler, boom, borer, legs, trooper, stencil, command, screens };

export default {
  'mesh/body/0': { half: 40, turns: 32, build: () => group((g) => hull(g, false)), shade: () => stand(11, 12, 22) },
  'mesh/body/1': { half: 56, turns: 32, build: () => group((g) => hull(g, true)), shade: () => stand(11, 12, 34) },
  'mesh/turret/0': { half: 60, turns: 32, build: () => group((g) => mount(g, 7)), shade: () => group((g) => box(g, 'dark', [-5, 0, 34], [21, 23, 8])) },
  'mesh/turret/1': { half: 76, turns: 32, build: () => group((g) => mount(g, 20)), shade: () => group((g) => box(g, 'dark', [-5, 0, 47], [21, 23, 8])) },
  // Baked on the ground; the game lifts it, which in this projection is a shift up the screen. It casts no ground shadow of its own.
  'mesh/head': { half: 30, turns: 32, build: () => group(head), still: true },
  'rover/body/0': { half: 36, turns: 32, build: () => group(rover) },
  ...frames('rover/turret', 2, (down) => ({ half: 48, turns: 32, build: () => group((g) => mast(g, !!down)) })),
  ...frames('rover/raised', 8, (f) => ({ half: 30, build: () => group((g) => bit(g, f, false)) })),
  ...frames('rover/down', 8, (f) => ({ half: 30, build: () => group((g) => bit(g, f, true)) })),
  'karst/body/0': { half: 34, turns: 32, build: () => group(crawler), shade: () => stand(12, 14, 26) },
  'karst/turret/0': { half: 46, turns: 32, build: () => group(boom) },
  ...frames('karst/drill', 3, (f) => ({ half: 46, turns: 32, still: true, build: () => group((g) => borer(g, f)) })),
  'upwind/body/0': { half: 26, turns: 32, build: () => group(legs), shade: () => stand(6, 12, 8) },
  ...frames('upwind/turret', 2, (low) => ({ half: 40, turns: 32, build: () => group((g) => trooper(g, !!low)) })),
  ...building('command', 116, command, 5, screens),
  ...building('server', 66, server, 10, jobs),
  ...building('refinery', 68, refinery, 6, plungers),
  ...building('fvm', 98, fvm, 24, trolley),
  ...building('thmFoundry', 112, foundry, 10, press),
};
