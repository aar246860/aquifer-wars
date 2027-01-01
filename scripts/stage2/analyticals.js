// Analyticals: ivory, brass and closed-form teal. Round, polished, symmetrical.
import { BUILDING_MODELS } from '../../src/render/models.ts';
import { add, ball, bar, bolts, box, cage, disc, dome, fromSolids, group, mat, pipe, round, stand, standpipe, surface, TAU, THREE, torus, turned, WATER } from './kit.js';
import { building, frames } from './parts.js';

function dial(g) {
  turned(g, 'cyan', [0, 0, 3.4], [[0, 0], [4.6, 0], [3.4, 3], [0, 3]], 28);
  turned(g, 'brass', [0, 0, 6.4], [[11.4, 0], [14.6, 0], [14.6, 2.4], [13.8, 3], [12, 3], [11.4, 2.4], [11.4, 0]], 72);
  torus(g, 'bronze', [0, 0, 7.6], 14.6, 0.7); torus(g, 'cyan', [0, 0, 9.5], 12.9, 0.34);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, l = i % 6 ? (i % 2 ? 10.2 : 9.2) : 6.6; bar(g, i % 6 ? 'ivory' : 'brass', [Math.cos(a) * 12, Math.sin(a) * 12, 8.2], [Math.cos(a) * l, Math.sin(a) * l, 8.2], i % 6 ? 0.42 : 0.85); }
  turned(g, 'ivory', [0, 0, 6], [[0, 0], [7.2, 0], [7, 2.4], [5.6, 4.6], [3.4, 6], [0, 6.4]], 40); torus(g, 'brass', [0, 0, 8.6], 6.9, 0.55);
  for (const s of [1, -1]) { bar(g, 'bronze', [-3, s * 4, 11], [-13.4, s * 11.4, 1.6], 2, 0.9); bar(g, 'chrome', [-13, s * 11.1, 2], [-14.6, s * 12.2, 0], 0.9, 0.15); turned(g, 'brass', [-4, s * 4.6, 9.6], [[0, 0], [2.4, 0], [2.4, 1.8], [0, 2.4]], 20); }
}
function fork(g) {
  const z = 17, prong = (s) => [[20, s * 6.4, z], [12, s * 6.4, z], [4, s * 6.3, z], [-1.4, s * 5.2, z], [-4.2, s * 2.6, z]];
  pipe(g, 'brass', [...prong(1), [-4.8, 0, z], ...prong(-1).reverse()], 2.25, 120);
  bar(g, 'brass', [-13.6, 0, z], [-4, 0, z], 1.7, 2.1); for (const x of [-12, -9.6, -7.2]) torus(g, 'bronze', [x, 0, z], 2.15, 0.5, [0, Math.PI / 2, 0]);
  add(g, new THREE.SphereGeometry(3, 28, 20), 'ivory', [-15.4, 0, z]); torus(g, 'brass', [-14, 0, z], 2.4, 0.6, [0, Math.PI / 2, 0]);
  for (const s of [1, -1]) { bar(g, 'ivory', [17.4, s * 6.4, z], [22.4, s * 6.4, z], 2.55, 2.3); for (const x of [16.8, 14.8]) torus(g, 'bronze', [x, s * 6.4, z], 2.35, 0.45, [0, Math.PI / 2, 0]); add(g, new THREE.SphereGeometry(1.3, 16, 12), 'cyan', [22.8, s * 6.4, z]); }
  bar(g, 'cyan', [-3, 0, z], [18, 0, z], 1.35); add(g, new THREE.SphereGeometry(1.35, 16, 12), 'cyan', [18, 0, z]);
  for (const x of [1, 6, 11, 16]) torus(g, 'ivory', [x, 0, z], 2.2, 0.42, [0, Math.PI / 2, 0]);
  turned(g, 'bronze', [0, 0, 11], [[0, 0], [2.6, 0], [2, 4], [0, 4]], 20); turned(g, 'lens', [-4.4, 0, z + 1.6], [[0, 0], [1.9, 0], [1.4, 1.4], [0, 1.8]], 16);
}

function axiom(g) {
  box(g, 'stone', [0, 0, 0], [126, 94, 4], 1.2); box(g, 'slab', [0, 0, 3.4], [118, 86, 4], 0.9);
  for (const [x, y] of [[-60.5, -44.5], [60.5, -44.5], [-60.5, 44.5], [60.5, 44.5]]) box(g, 'brass', [x, y, 0], [7, 7, 6], 0.9);
  for (let i = 0; i < 3; i++) box(g, i === 1 ? 'brass' : 'ivory', [0, -47 + i * 3.4, 0], [30 - i * 2, 5, 3 + i * 2.2], 0.6);
  turned(g, 'ivory', [0, 0, 7], [[30, 0], [45, 0], [45, 4.6], [42, 6], [42, 11], [39.6, 12.4], [39.6, 16], [35.6, 16], [35.6, 0]], 96);
  torus(g, 'cyan', [0, 0, 13.4], 43, 0.75); turned(g, 'brass', [0, 0, 22], [[35, 0], [40.6, 0], [40.6, 2], [39.6, 3], [36.4, 3], [35, 1.6], [35, 0]], 96);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; box(g, i % 6 ? 'ivory' : 'brass', [Math.cos(a) * 43, Math.sin(a) * 43, 7], [3.4, i % 6 ? 2.2 : 4, i % 6 ? 11 : 15], 0.6, [0, 0, a]); if (i % 2) turned(g, 'bronze', [Math.cos(a) * 37.8, Math.sin(a) * 37.8, 24.8], [[0, 0], [1, 0], [1, 0.8], [0, 1.2]], 10); }
  for (const [x, y, level] of [[-53, 36, 0.9], [53, 36, 0.72], [-53, -35, 0.62], [53, -35, 0.8]]) {
    turned(g, 'brass', [x, y, 7], [[0, 0], [7.4, 0], [7.4, 2], [5.6, 4], [0, 4]], 32); standpipe(g, [x, y, 11], 4.4, 33, level, WATER[3]);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; bar(g, 'brass', [x + Math.cos(a) * 5, y + Math.sin(a) * 5, 11], [x + Math.cos(a) * 5, y + Math.sin(a) * 5, 44], 0.65); }
    for (const z of [22, 33]) torus(g, 'bronze', [x, y, z], 5, 0.45); turned(g, 'brass', [x, y, 44], [[0, 0], [5.8, 0], [5.8, 1.6], [3.6, 3.4], [1.2, 6], [0, 6.4]], 32);
  }
}
/** The turning cone of depression: head falls with the logarithm of the distance to the well. */
function cone(g, phase) {
  const R = 35, r0 = 3, points = Array.from({ length: 30 }, (_, i) => { const r = r0 + (R - r0) * (1 - i / 29) ** 1.5; return new THREE.Vector2(r, 23 - (21 * Math.log(R / r)) / Math.log(R / r0)); });
  const geometry = new THREE.LatheGeometry(points.reverse(), 96); geometry.rotateX(Math.PI / 2);
  add(g, geometry, surface({ color: '#0D4A4C', metal: 0.7, emit: '#22E0CC', pattern: 'swirl', phase, double: true })); turned(g, 'cyan', [0, 0, 1.4], [[0, 0], [3.4, 0], [2, 1.6], [0, 1.8]], 24);
}

// ---- units -------------------------------------------------------------------------------------

const TEAL = ['#0F5E5A', '#25E8D6'], PALE = { color: '#0B3436', emit: '#C8FFF8' };
const LEVEL = [0.42, 0.2, 0.68, 0.38, 0.86, 1, 1];
/** Armillary sphere round a standpipe. Looks the same after every quarter turn. */
function probe(g, f) {
  turned(g, 'brass', [0, 0, 0], [[0, 0], [9, 0], [9, 1.4], [7.6, 2.6], [4.6, 3.4], [4, 5.4], [0, 5.4]], 48);
  torus(g, 'bronze', [0, 0, 1.4], 9, 0.55); bolts(g, round(8, 7.6, 2.4), 0.55, 0.7);
  standpipe(g, [0, 0, 4.6], 3.7, 24, LEVEL[f], f === 6 ? ['#2A5A1C', '#7BEA3A'] : TEAL, 0.85); cage(g, 'brass', [0, 0, 4.6], 4.3, 24, 4, 0.5);
  turned(g, 'brass', [0, 0, 12.4], [[10.2, 0], [12.6, 0], [12.6, 1.8], [12, 2.4], [10.8, 2.4], [10.2, 1.8], [10.2, 0]], 72);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, l = i % 6 ? 10.8 : 10.2; bar(g, i % 6 ? 'ivory' : 'cyan', [Math.cos(a) * 11.6, Math.sin(a) * 11.6, 14.9], [Math.cos(a) * l, Math.sin(a) * l, 14.9], i % 6 ? 0.35 : 0.6); }
  for (const t of [0, Math.PI / 2]) torus(g, 'brass', [0, 0, 14], 11, 0.95, [Math.PI / 2, t, 0]);
  turned(g, 'ivory', [0, 0, 27.6], [[0, 0], [4.8, 0], [4.8, 1.4], [3.2, 3], [0, 3.6]], 36); torus(g, 'brass', [0, 0, 28.4], 4.7, 0.45); ball(g, 'cyan', [0, 0, 31.6], 1.1);
}
function needle(g) {
  bar(g, 'brass', [10.6, 0, 13.4], [13.4, 0, 13], 2.5, 2.2); torus(g, 'bronze', [12, 0, 13.2], 2.4, 0.45, [0, Math.PI / 2, 0]);
  bar(g, 'ivory', [13, 0, 13.1], [18.4, 0, 12], 1.9, 0.5); ball(g, 'cyan', [18.6, 0, 12], 0.8);
}

/** Water that is not there, in broken bands. */
const image = (g, at, r, h) => {
  turned(g, mat('cyan', { pattern: 'slices', color: '#0B3436', emit: '#4FE9DA', glass: 0.56 }), at, [[0, 0], [r, 0], [r, h], [0, h]], 48);
  torus(g, 'cyan', [at[0], at[1], at[2] + h], r, 0.5); torus(g, 'cyan', [at[0], at[1], at[2] + 0.5], r, 0.45);
};
/** A real well, its image, and the boundary plane between them. */
function mirror(g) {
  box(g, 'bronze', [0, 0, 0.6], [11, 16, 3.4], 0.9);
  for (const [s, m, rim] of [[-1, 'brass', 'bronze'], [1, 'ivory', 'brass']]) {
    turned(g, m, [0, s * 11, 0], [[0, 0], [10, 0], [10, 1.8], [8.8, 3.4], [6.8, 4.6], [6.8, 5.6], [0, 5.6]], 48);
    torus(g, rim, [0, s * 11, 2], 9.9, 0.5); bolts(g, round(6, 8.6, 3.4, 0.5).map(([x, y, z]) => [x, y + s * 11, z]), 0.6, 0.8, 'brass');
  }
  standpipe(g, [0, -11, 5], 5.9, 31, 0.86, TEAL, 0.8); cage(g, 'brass', [0, -11, 5], 6.5, 31, 4, 0.6);
  for (const z of [15, 26]) torus(g, 'brass', [0, -11, z], 6.4, 0.45);
  turned(g, 'brass', [0, -11, 35.6], [[0, 0], [7.4, 0], [7.4, 1.8], [5.6, 3.4], [2, 4], [1.6, 6], [0, 6.4]], 40);
  image(g, [0, 11, 6], 5.7, 29);
  add(g, new THREE.BoxGeometry(18, 0.9, 25), mat('cyan', { color: '#3B7C80', metal: 0.9, emit: '#0E4A48', glass: 0.5 }), [0, 0, 17]);
  for (const x of [-10, 10]) { bar(g, 'brass', [x, 0, 2.4], [x, 0, 31], 1); ball(g, 'ivory', [x, 0, 32], 1.5); }
  box(g, 'brass', [0, 0, 29.4], [21, 2, 1.9], 0.6); box(g, 'brass', [0, 0, 4], [21, 2.2, 1.4], 0.5);
}
function spout(g) {
  bar(g, 'brass', [5.6, 0, 9], [12, 0, 9], 2.3, 2); torus(g, 'bronze', [9, 0, 9], 2.3, 0.45, [0, Math.PI / 2, 0]);
  bar(g, 'ivory', [12, 0, 9], [17, 0, 9], 1.9, 0.8); ball(g, 'cyan', [17, 0, 9], 1);
}

/** Column of water with a heavy float ring on three rods: the ring follows the water a quarter of a turn late. */
function tide(g, f) {
  const a = (f / 8) * TAU, level = 0.6 + 0.3 * Math.sin(a), z = 18 + Math.sin(a - Math.PI / 2) * 7.5;
  turned(g, 'bronze', [0, 0, 0], [[0, 0], [19, 0], [19, 1.8], [17.4, 3.2], [13, 4], [11, 6], [0, 6]], 64); torus(g, 'brass', [0, 0, 2], 18.6, 0.8); torus(g, 'cyan', [0, 0, 4.4], 12.6, 0.6); bolts(g, round(9, 16, 3.4), 0.7, 0.9, 'brass');
  standpipe(g, [0, 0, 6], 6.6, 34, level, TEAL, 1); cage(g, 'brass', [0, 0, 6], 7.3, 34, 4, 0.6); torus(g, 'brass', [0, 0, 7], 7.2, 0.9);
  turned(g, 'ivory', [0, 0, 39.6], [[0, 0], [8.6, 0], [8.6, 1.8], [6.4, 3.8], [2.4, 4.6], [0, 4.6]], 40); torus(g, 'brass', [0, 0, 40.4], 8.4, 0.7);
  for (const [x, y] of round(3, 16, 0, 0.5)) { bar(g, 'brass', [x, y, 2], [x, y, 35], 1.1); ball(g, 'ivory', [x, y, 36], 1.9); for (let i = 0; i < 6; i++) torus(g, 'ivory', [x, y, 7 + i * 4.6], 1.25, 0.3); }
  turned(g, 'brass', [0, 0, z], [[12.6, 0], [19.4, 0], [19.8, 1.4], [19.4, 3.4], [12.6, 3.4], [12.6, 0]], 72); torus(g, mat('cyan', { emit: '#7DFFF2' }), [0, 0, z + 3.8], 16, 1.1); torus(g, 'bronze', [0, 0, z + 1.6], 19.8, 0.6);
}
const valve = (g) => { ball(g, mat('cyan', PALE), [0, 0, 46.6], 2.4); torus(g, 'brass', [0, 0, 45], 2, 0.5); };

// ---- buildings ---------------------------------------------------------------------------------

/** Brass datum column with a staff gauge and a standpipe. */
function boundary(g) {
  turned(g, 'slab', [0, 0, 0], [[0, 0], [31, 0], [31, 3], [29.6, 4.2], [25.4, 4.6], [25.4, 7.4], [24.4, 8.4], [17.6, 8.8], [17.6, 11], [16, 12.4], [0, 12.4]], 80);
  torus(g, 'cyan', [0, 0, 5.4], 27, 0.8); torus(g, 'brass', [0, 0, 8.6], 24.4, 0.6); bolts(g, round(12, 28.6, 4.2), 1, 1.1, 'brass');
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * TAU) / 4, c = Math.cos(a), s = Math.sin(a); bar(g, 'ivory', [c * 19, s * 19, 9], [c * 8, s * 8, 26], 1.9, 1.3); ball(g, 'brass', [c * 19, s * 19, 9.6], 2.5); }
  turned(g, 'brass', [0, 0, 11], [[0, 0], [11, 0], [9.4, 3], [8.6, 4], [5.8, 51], [7, 52], [9.4, 54], [9.4, 56], [4, 58], [2, 61], [0, 62]], 56);
  for (let i = 0; i < 9; i++) { const r = 9 - i * 0.32, h = i % 2 ? 0.9 : 2; turned(g, i % 2 ? 'bronze' : 'ivory', [0, 0, 18 + i * 5], [[0, 0], [r, 0], [r, h], [0, h]], 48); }
  standpipe(g, [0, -11.4, 12], 3.5, 44, 0.8, WATER[3], 0.7); cage(g, 'brass', [0, -11.4, 12], 4, 44, 4, 0.45);
  turned(g, 'bronze', [0, -11.4, 56], [[0, 0], [4.8, 0], [4.8, 1.6], [2, 3.4], [0, 3.6]], 28); for (const z of [24, 42]) bar(g, 'brass', [0, -11, z], [0, -5, z], 1);
}
/** Rings of equal head hovering over it. */
function headRings(g, f) {
  const lift = Math.sin((f / 10) * TAU) * 2.5;
  torus(g, 'cyan', [0, 0, 76 + lift], 19, 1.6); torus(g, 'brass', [0, 0, 76 + lift], 21.4, 0.6); torus(g, mat('cyan', { emit: '#7DFFF2' }), [0, 0, 80 + lift * 0.6], 11.5, 1.2); ball(g, mat('cyan', PALE), [0, 0, 79.5 + lift * 0.3], 2.4);
  for (let i = 0; i < 4; i++) { const a = (i / 4 + f / 40) * TAU; ball(g, 'ivory', [Math.cos(a) * 20, Math.sin(a) * 20, 76 + lift], 1.7); }
}
/** Glass column in a brass coil over the compute node. */
function flowBase(g) {
  turned(g, 'slab', [0, 0, 0], [[0, 0], [31, 0], [31, 3], [29, 4.4], [25, 6], [0, 6]], 72); disc(g, 'bronze', [0, 0, 5], 20.5, 1.8, 64); torus(g, 'brass', [0, 0, 6.6], 20.4, 0.9); torus(g, 'cyan', [0, 0, 5.2], 27.6, 0.55);
  for (const [x, y] of round(4, 25, 0, Math.PI / 4)) { turned(g, 'brass', [x, y, 4], [[0, 0], [4.4, 0], [4.4, 2.4], [3.4, 3.4], [0, 3.4]], 28); dome(g, 'green', [x, y, 7], 2.7, 2.2); }
  bolts(g, round(8, 24.6, 5.6), 0.9, 1, 'brass');
}
function flow(g, f) {
  const n = 96, coil = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * 4 * TAU; return [Math.cos(a) * 17, -Math.sin(a) * 17, 8 + (i / n) * 40]; });
  standpipe(g, [0, 0, 6], 11.2, 46, [0.62, 0.68, 0.76, 0.84, 0.76, 0.68][f], TEAL, [0.42, 0.5, 0.62, 0.85, 0.62, 0.5][f]); pipe(g, 'brass', coil, 1.65, 400);
  for (const [x, y] of round(3, 1, 0, 0.5)) bar(g, 'bronze', [x * 17, y * 17, 6], [x * 14, y * 14, 53], 1.1);
  turned(g, 'brass', [0, 0, 52], [[0, 0], [14.4, 0], [14.4, 2.4], [12, 4], [6.6, 5], [6, 7.4], [0, 7.4]], 56); torus(g, 'ivory', [0, 0, 53], 14.2, 0.6); dome(g, 'green', [0, 0, 59.2], 3.6, 2.6);
}
/** Curved channel walls that squeeze the flow through a gate. */
function channel(g, cx, r, mid, span, h) {
  const arc = (r0, r1, z, tall, m) => {
    const s = new THREE.Shape(); s.absarc(0, 0, r1, mid - span / 2, mid + span / 2, false); s.absarc(0, 0, r0, mid + span / 2, mid - span / 2, true);
    add(g, new THREE.ExtrudeGeometry(s, { depth: tall - 0.8, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.4, bevelOffset: -0.4, bevelSegments: 2, curveSegments: 40 }), m, [cx, 0, z + 0.4]);
  };
  arc(r - 4.5, r + 4.5, 5.5, h, 'ivory'); arc(r - 5.6, r + 5.6, 5.5 + h, 3, 'brass'); arc(r - 5.2, r + 5.2, 5.5, 2, 'bronze'); arc(r - 1.8, r + 1.8, 8 + h, 1.2, 'cyan');
  for (let i = 0; i < 7; i++) { const a = mid + (i / 6 - 0.5) * span * 0.92; box(g, 'bronze', [cx + Math.cos(a) * (r + 4.6), Math.sin(a) * (r + 4.6), 7], [1.2, 1.6, h - 1], 0.4, [0, 0, a]); }
}
function gate(g) {
  box(g, 'stone', [0, 0, 0], [94, 92, 3.4], 1.1); box(g, mat('slab', { pattern: 'panel' }), [0, 0, 2.8], [88, 86, 3.2], 0.8);
  for (const x of [-44, 44]) for (const y of [-43, 43]) box(g, 'brass', [x, y, 0], [6, 6, 6.6], 0.8);
  for (const s of [1, -1]) {
    channel(g, s * 62, 37, s > 0 ? Math.PI : 0, 2, 26); channel(g, s * 62, 22, s > 0 ? Math.PI : 0, 1.7, 14);
    turned(g, 'brass', [s * 38, 31, 6], [[0, 0], [6.6, 0], [6.6, 2], [5, 3.6], [4.6, 22], [6, 24], [6, 26], [0, 26]], 36); torus(g, 'ivory', [s * 38, 31, 18], 5, 0.8);
  }
  const at = (a, r) => [Math.cos(a) * r, 31, 30 + Math.sin(a) * r], arch = (r) => Array.from({ length: 25 }, (_, i) => at((i / 24) * Math.PI, r));
  pipe(g, 'brass', arch(38), 2.7, 90); pipe(g, 'cyan', arch(33), 1, 90); for (let i = 1; i < 12; i++) bar(g, i % 3 ? 'bronze' : 'ivory', at((i / 12) * Math.PI, 33), at((i / 12) * Math.PI, 38), 0.8);
  turned(g, 'ivory', [0, 31, 66], [[0, 0], [5, 0], [5, 3], [2.4, 5.4], [0, 6]], 32); dome(g, 'cyan', [0, 31, 71.6], 2, 2);
}
const streams = (g, f) => box(g, mat('cyan', { pattern: 'streams', phase: f / 8, color: '#0A3A3C', metal: 0.75 }), [0, 0, 5.4], [35, 84, 1], 0.2);

function sanctumBase(g) {
  fromSolids(g, BUILDING_MODELS.sanctum.solids, (s) => (s.k === 'cyl' && s.r === 5) || s.k === 'dome');
  torus(g, 'brass', [0, 0, 8.4], 45, 0.8); bolts(g, round(24, 40, 11), 1, 1.2, 'brass');
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; box(g, i % 4 ? 'ivory' : 'brass', [Math.cos(a) * 44, Math.sin(a) * 44, 5], [3.4, 3, 6.6], 0.6, [0, 0, a]); }
  for (const x of [-41, 41]) for (const y of [-40, 40]) { turned(g, 'brass', [x, y, 4], [[0, 0], [6.4, 0], [6.4, 2], [4.6, 3.4], [4.2, 10], [5.4, 11], [5.4, 12], [0, 12]], 36); dome(g, 'ivory', [x, y, 16], 4.2, 4); ball(g, 'cyan', [x, y, 21], 1.4); }
}
/** Two open domes turning in each other round a pair of waves, half a period apart. */
function sanctum(g, f) {
  const k = f / 12;
  const ribs = (r, h, n, turn, t, m) => {
    for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI; pipe(g, m, Array.from({ length: 25 }, (_, j) => { const b = (j / 24) * Math.PI; return [Math.cos(a) * Math.cos(b) * r, Math.sin(a) * Math.cos(b) * r, 11 + Math.sin(b) * h]; }), t, 72); }
    for (const b of [0.55, 1.05]) torus(g, m, [0, 0, 11 + h * Math.sin(b)], r * Math.cos(b), t * 0.75);
  };
  const wave = (turn, m) => pipe(g, m, Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * TAU; return [Math.cos(a) * 18, Math.sin(a) * 18, 27 + Math.sin(a * 4 + turn) * 4.5]; }), 2, 220, true);
  ribs(26, 36, 3, (k * Math.PI) / 3, 1.25, 'bronze'); wave(k * TAU, 'cyan'); wave(k * TAU + Math.PI, 'gold'); ball(g, mat('cyan', PALE), [0, 0, 28], 3.8);
  ribs(40, 52, 4, Math.PI / 8, 1.85, 'brass'); turned(g, 'brass', [0, 0, 61], [[0, 0], [5.4, 0], [6.4, 3], [2.4, 6], [1.3, 12], [0, 15]], 32); ball(g, 'ivory', [0, 0, 68], 2.2);
}
/** One tile of the boundary: the water stands as high as the wall is healthy. */
function wall(g, level) {
  turned(g, 'brass', [0, 0, 0], [[0, 0], [16.2, 0], [16.2, 1.8], [14.6, 3.4], [12.6, 4.8], [0, 4.8]], 56); torus(g, 'bronze', [0, 0, 2], 16, 0.6); bolts(g, round(8, 14.2, 3.6), 0.9, 1);
  standpipe(g, [0, 0, 4], 11.8, 34, 0.25 + (0.7 * level) / 3, TEAL, 0.75); cage(g, 'brass', [0, 0, 4], 12.5, 34, 6, 0.75); torus(g, 'brass', [0, 0, 21], 12.4, 0.6);
  turned(g, 'ivory', [0, 0, 38], [[9.4, 0], [13.6, 0], [13.6, 2], [12.6, 3], [10.4, 3], [9.4, 2], [9.4, 0]], 56); torus(g, 'brass', [0, 0, 39], 13.6, 0.5);
}

/** What the second stages are built round (kit-analyticals.js). */
export const PLAN = { tide, valve, mirror, spout, axiom, cone };

export default {
  'theis/body/0': { half: 34, turns: 32, build: () => group(dial), shade: () => stand(5, 14, 6) },
  'theis/turret/0': { half: 46, turns: 32, build: () => group(fork) },
  ...frames('probe/body', 7, (f) => ({ half: 30, turns: 8, build: () => group((g) => probe(g, f)) })),
  'probe/turret/0': { half: 30, turns: 32, build: () => group(needle) },
  'mirror/body/0': { half: 44, turns: 32, build: () => group(mirror) },
  'mirror/turret/0': { half: 30, turns: 32, build: () => group(spout) },
  ...frames('tide/body', 8, (f) => ({ half: 46, build: () => group((g) => tide(g, f)) })),
  'tide/turret/0': { half: 46, build: () => group(valve) },
  ...building('axiom', 104, axiom, 8, (g, f) => cone(g, -f / 8)),
  ...building('boundary', 100, boundary, 10, headRings),
  ...building('analyticExtractor', 76, flowBase, 6, flow),
  ...building('darcy', 92, gate, 8, streams),
  ...building('sanctum', 96, sanctumBase, 12, sanctum),
  ...frames('wall', 4, (i) => ({ half: 50, build: () => group((g) => wall(g, i)) })),
  'image-well': { half: 50, still: true, build: () => group((g) => image(g, [0, 0, 0], 11, 40)) },
};
