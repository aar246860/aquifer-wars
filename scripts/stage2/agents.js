// Agents: obsidian with clear edges, signal lime, amber when out of distribution; pale steel on what obeys physics.
import { add, ball, bar, bolts, box, corners, disc, dome, group, loft, mat, plate, roll, round, seam, stand, TAU, THREE, torus, turned } from './kit.js';
import { building, frames } from './parts.js';

/** Octagon stretched to a footprint; hexagon with a corner to the front. */
const octagon = (w, d, cut) => [[w - cut, d], [w, d - cut], [w, cut - d], [w - cut, -d], [cut - w, -d], [-w, cut - d], [-w, d - cut], [cut - w, d]];
const HEX = (r, turn = 0) => round(6, r, 0, turn).map(([x, y]) => [x, y]);
const at = (pts, k, z) => pts.map(([x, y]) => [x * k, y * k, z]);
/** Body with flat faces over one outline: scale below, height below, scale above, height above. */
const facet = (g, m, pts, a, z0, b, z1) => loft(g, m, at(pts, a, z0), at(pts, b, z1));
const spot = (g, m, x, y, z, s) => box(g, m, [x, y, z - s / 2], [s, s, s], 0.3);
/** Edge of a predicted bounding box: a broken line. */
function dashes(g, m, a, b, n, r) {
  const p = (t) => a.map((v, i) => v + (b[i] - v) * t);
  for (let i = 0; i < n; i++) bar(g, m, p((i + 0.18) / n), p((i + 0.78) / n), r, r, 8);
}

// ---- units -------------------------------------------------------------------------------------

/** Six legs in a tripod gait under a low shell; frame 0 stands still. */
function crawler(g, f) {
  for (const side of [1, -1]) for (let i = 0; i < 3; i++) {
    const step = f === 0 ? 0 : ((((i + (side > 0 ? 1 : 0)) % 2 ? f + 1 : f - 1) % 4) / 4) * TAU, swing = f === 0 ? 0 : Math.cos(step) * 3.5, lift = f === 0 ? 0 : Math.max(0, Math.sin(step)) * 4;
    const x = (1 - i) * 7, reach = (1 - i) * 13 + swing, hip = [x * 0.7, side * 5, 9], knee = [(x + reach) / 2 + (1 - i) * 1.5, side * 13, 15 + lift * 0.6], foot = [reach, side * 18, lift];
    bar(g, 'ash', hip, knee, 2, 1.5); bar(g, 'ash', knee, foot, 1.6, 0.5); ball(g, 'slate', hip, 2.3); ball(g, 'lime', knee, 1.8); torus(g, 'slate', knee, 1.9, 0.5, [Math.PI / 2, 0, 0]);
  }
  const shell = octagon(9.6, 7.4, 3.6);
  facet(g, 'obsidian', shell, 0.66, 5.4, 1, 9.4); facet(g, 'slate', shell, 1, 9.4, 1, 11); facet(g, 'obsidian', shell, 1, 11, 0.6, 15.6); seam(g, 'limeLow', shell, 10.2, 0.45, 1.01);
  box(g, 'lime', [-2, 0, 15.2], [6, 3.4, 1.1], 0.4); for (const s of [1, -1]) bar(g, 'ash', [-6, s * 3, 13], [-11, s * 4.6, 17.4], 0.6, 0.35);
}
function feeler(g) {
  bar(g, 'ash', [5, 0, 11], [12, 0, 12], 1.9, 1.7); torus(g, 'slate', [9, 0, 11.6], 2, 0.5, [0, Math.PI / 2, 0]);
  turned(g, 'obsidian', [13, 0, 8.8], [[0, 0], [2.4, 0], [4, 1.4], [4, 3], [0, 3]], 28); dome(g, 'limeHi', [13, 0, 11.6], 3, 2.8);
}

const GEM = [[14, 0], [6, 10], [-9, 10], [-14, 0], [-9, -10], [6, -10]];
/** Corners of a predicted box, on the ground. The same after half a turn. */
const brackets = (g) => { for (const [x, y] of corners(17, 15)) { const l = 8, sx = Math.sign(x), sy = Math.sign(y); bar(g, 'lime', [x, y, 0.8], [x - sx * l, y, 0.8], 0.95, 0.95, 8); bar(g, 'lime', [x, y, 0.8], [x, y - sy * l, 0.8], 0.95, 0.95, 8); } };
/** Black-box prism, floating. `wild`: out of its distribution. */
function prism(g, wild) {
  const c = wild ? 'wild' : 'lime', hi = wild ? 'wildHi' : 'limeHi';
  facet(g, 'obsidian', GEM, 0.42, 9, 1, 17); facet(g, 'ash', GEM, 1.02, 17, 1.02, 17.9); facet(g, 'obsidian', GEM, 0.97, 17.9, 0.97, 19.4); facet(g, 'ash', GEM, 1.02, 19.4, 1.02, 20.2); seam(g, c, GEM, 18.7, 0.85, 1);
  facet(g, 'slate', GEM, 1, 20.2, 0.62, 26.4); facet(g, 'obsidian', GEM, 0.62, 26.4, 0.44, 29); facet(g, c, GEM, 0.32, 29, 0.26, 29.8);
  for (const [x, y] of GEM) bar(g, 'ash', [x, y, 20], [x * 0.62, y * 0.62, 26.4], 0.4, 0.3, 8);
  box(g, 'obsidian', [12, 0, 15.6], [6, 8, 5.6], 0.8); box(g, hi, [14.6, 0, 16.6], [1.6, 6, 3.6], 0.5);
  // Stray points it has not explained yet.
  spot(g, c, -15, -13, 24, 2.4); spot(g, hi, -19, 5, 17, 2); spot(g, c, -11, 16, 27, 2.2); spot(g, hi, 4, -15, 30, 1.8);
}

/** Circle with a tilted axis; every fourth piece is lit. */
function gimbal(g, z, r, tilt, turn, t, lit, dull) {
  const f = new THREE.Group(); f.position.set(0, 0, z); f.rotation.order = 'ZXY'; f.rotation.set(tilt, 0, turn); g.add(f);
  torus(f, dull, [0, 0, 0], r, t); const n = r > 18 ? 8 : 6;
  for (let i = 0; i < n; i++) { const s = new THREE.TorusGeometry(r, t * 1.55, 14, 16, (TAU / n) * 0.28); s.rotateZ((i / n) * TAU); add(f, s, i % 2 ? 'slate' : lit); }
  for (const a of [0, Math.PI]) ball(f, 'ash', [Math.cos(a) * r, Math.sin(a) * r, 0], t * 2);
}
/** A mass on a heavy foot between two calibration rings that turn against each other. Looks the same from every side. */
function guard(g, f) {
  const a = (f / 8) * TAU, H = HEX(8.5);
  for (let i = 0; i < 3; i++) { const t = Math.PI / 6 + (i * TAU) / 3, c = Math.cos(t), s = Math.sin(t); bar(g, 'ash', [c * 8, s * 8, 6], [c * 19, s * 19, 2.4], 3.6, 2.4); turned(g, 'slate', [c * 19, s * 19, 0], [[0, 0], [4.4, 0], [4.4, 1.4], [3, 3], [0, 3.4]], 24); }
  facet(g, 'slate', HEX(13.4), 1, 1.6, 0.8, 8); seam(g, 'lime', HEX(10.9), 8.3, 0.75);
  facet(g, 'obsidian', H, 0.8, 8.4, 1, 29); facet(g, 'ash', H, 1.06, 29, 1.06, 30.4); facet(g, 'slate', H, 1, 30.4, 0.45, 36.6); H.forEach(([x, y], i) => bar(g, i % 2 ? 'lime' : 'limeLow', [x * 0.9, y * 0.9, 12], [x * 1.01, y * 1.01, 28], 0.7, 0.7, 8));
  facet(g, 'limeHi', HEX(2.6), 1, 36, 0.6, 39);
  gimbal(g, 21, 22, 0.42, -a, 1.35, 'lime', 'bone'); gimbal(g, 21, 16, -0.6, a, 1.15, 'limeHi', 'bone');
}
/** A core that six observation points circle, linked with it and with each other. Eight pictures take it on by one third: then it looks the same again. */
function node(g, f) {
  const p = [0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6 + f / 24) * TAU; return [Math.cos(a) * 19, Math.sin(a) * 19, i % 2 ? 35 : 17]; }), c = [0, 0, 26];
  turned(g, 'slate', [0, 0, 1.5], [[0, 0], [9, 0], [13, 2.4], [13, 4], [7, 6.6], [0, 6.6]], 6); torus(g, 'lime', [0, 0, 4.8], 13.2, 0.8); bar(g, 'ash', [0, 0, 7], [0, 0, 19], 3, 2);
  p.forEach((a, i) => { bar(g, 'ash', a, p[(i + 1) % 6], 0.9, 0.9, 8); bar(g, 'slate', c, a, 1.6, 1, 8); });
  ball(g, 'obsidian', c, 8); for (const t of [0, Math.PI / 2]) torus(g, 'lime', c, 8, 0.8, [Math.PI / 2, t, 0]); torus(g, 'lime', c, 8, 0.8);
  p.forEach((a, i) => { ball(g, i % 2 ? 'limeHi' : 'lime', a, i % 2 ? 3.4 : 3); torus(g, 'obsidian', a, i % 2 ? 4 : 3.6, 1.1); });
}
const spark = (g) => { ball(g, 'limeHi', [0, 0, 36.5], 2.2); };
function emitter(g) {
  bar(g, 'ash', [9, 0, 21], [17, 0, 21], 2.6); bar(g, 'bone', [16, 0, 21], [21, 0, 21], 3.4, 1.7); for (const x of [12, 15]) torus(g, 'slate', [x, 0, 21], 2.7, 0.55, [0, Math.PI / 2, 0]); ball(g, 'limeHi', [21, 0, 21], 1.7);
}

// ---- buildings ---------------------------------------------------------------------------------

const LAKE = octagon(62, 46, 22), PATHS = 17;
function datalake(g) {
  plate(g, 'obsidian', LAKE, 0, 4, 1); plate(g, 'slate', LAKE.map(([x, y]) => [x * 0.97, y * 0.97]), 3.6, 3.6, 0.8); seam(g, 'lime', LAKE, 7, 0.8, 0.972);
  loft(g, 'ash', at(octagon(46, 33, 16), 1, 7), at(octagon(46, 33, 16), 0.93, 13)); plate(g, 'obsidian', octagon(39, 28, 13), 12.6, 1.2, 0.4);
  plate(g, mat('lime', { pattern: 'points', color: '#12161B', metal: 0.9 }), octagon(36, 25, 12), 13.2, 0.9, 0.2); seam(g, 'limeHi', octagon(37, 26, 12), 14, 0.8);
  for (const [x, y] of corners(50, 22)) { const H = HEX(6.5).map(([a, b]) => [a + x, b + y]), k = (r, z) => HEX(6.5 * r).map(([a, b]) => [a + x, b + y, z]); loft(g, 'slate', H.map(([a, b]) => [a, b, 6.8]), k(1, 9)); loft(g, 'obsidian', k(0.9, 9), k(0.52, 27)); loft(g, 'lime', k(0.5, 27), k(0.16, 32)); for (const [a, b] of HEX(1)) bar(g, 'ash', [x + a * 5.9, y + b * 5.9, 9], [x + a * 3.4, y + b * 3.4, 27], 0.35, 0.3, 6); }
  box(g, 'obsidian', [0, -43, 6.8], [27, 5.4, 4.6], 0.8); box(g, 'lime', [0, -45.8, 8], [20, 0.8, 2], 0.3); for (let i = 0; i < 6; i++) box(g, 'slate', [-20 + i * 8, 40, 6.8], [5, 6, 3], 0.6);
}
/** Loose data points welling up from the lake. */
function cloud(g, f) {
  const n = PATHS * 5;
  for (let i = 0; i < n; i++) {
    // After the last frame a point has reached the next one on its path, so the loop is seamless.
    const path = i % PATHS, s = ((i + (f / 6) * PATHS) % n) / n, a = path * 2.4 + s * 1.8, r = (24 - 17 * Math.sin(s * Math.PI * 0.8) + 12 * s ** 3) * (0.45 + ((path * 7) % PATHS) / PATHS);
    spot(g, ['limeHi', 'lime', 'limeLow'][path % 3], Math.cos(a) * r, -Math.sin(a) * r, 16 + s * 79, 4.2 - s * 1.6);
  }
}

function cacheBase(g) {
  plate(g, 'obsidian', octagon(31, 31, 11), 0, 3, 0.9); plate(g, 'slate', octagon(29.6, 29.6, 10.4), 2.6, 2.8, 0.7); torus(g, 'ash', [0, 0, 5.4], 25, 1.2);
  for (let i = 0; i < 16; i++) { const s = new THREE.TorusGeometry(25, 1.5, 10, 10, (TAU / 16) * 0.55); s.rotateZ((i / 16) * TAU); add(g, s, i % 4 ? 'lime' : 'limeHi', [0, 0, 5.6]); }
  turned(g, 'ash', [0, 0, 5], [[0, 0], [8, 0], [8, 1.4], [5.4, 4], [4.6, 8], [0, 8]], 32); bolts(g, corners(24, 24).map(([x, y]) => [x, y, 5]), 1.2, 1.2);
}
/** Cache lines: slabs on a spindle, neighbours turning against each other. */
function slabs(g, f) {
  for (let i = 0; i < 3; i++) {
    const z = 14 + i * 15, r = 19 - i * 2.5, pts = round(8, r, 0, ((f / 8) * (i % 2 ? 1 : -1) * Math.PI) / 4 + Math.PI / 8).map(([x, y]) => [x, y]);
    disc(g, 'limeHi', [0, 0, z - 6.4], 2.8, 7, 24); facet(g, 'ash', pts, 0.9, z - 1, 1, z); facet(g, mat('lime', { pattern: 'tokens', phase: i * 3, color: '#161A20', metal: 0.9 }), pts, 1, z, 1, z + 8); facet(g, 'slate', pts, 1, z + 8, 0.9, z + 9.4); seam(g, 'lime', pts, z + 8, 0.6);
  }
  disc(g, 'ash', [0, 0, 53], 4, 3, 24, 0.6);
}

const MAPS = [[46, 10], [35, 23], [24, 36], [14, 49]];
function featureBase(g) {
  plate(g, 'obsidian', octagon(31, 31, 9), 0, 3, 0.9); plate(g, 'slate', octagon(29.6, 29.6, 8.6), 2.6, 2.8, 0.7); turned(g, 'ash', [0, 0, 5], [[10, 0], [13.4, 0], [13.4, 1.6], [11.4, 2.6], [10, 2]], 40); dome(g, 'green', [0, 0, 5], 10.6, 3);
  for (const [x, y] of corners(1, 1)) { bar(g, 'ash', [x * 24, y * 24, 4], [x * 5, y * 5, 58], 1.7, 1.3); box(g, 'obsidian', [x * 24, y * 24, 4.6], [6, 6, 3], 0.8); }
  box(g, 'slate', [0, 0, 57], [11, 11, 4], 0.9); box(g, 'limeHi', [0, 0, 60.8], [4.4, 4.4, 3.6], 0.6);
}
/** Feature maps shrinking towards the top, points pulled up through them. */
function features(g, f) {
  MAPS.forEach(([s, z], i) => {
    const w = i === 3 ? 3.4 : 4.6, o = (s - w) / 2, m = i % 2 ? 'ash' : 'slate', q = [[o, o], [-o, o], [-o, -o], [o, -o]];
    for (const k of [1, -1]) { box(g, m, [0, k * o, z], [s, w, 4], 0.6); box(g, m, [k * o, 0, z], [w, s - w * 1.6, 4], 0.6); } seam(g, i === Math.floor((f / 6) * 4) ? 'limeHi' : 'limeLow', q, z + 4, 0.7);
  });
  for (let i = 0; i < 18; i++) { const s = ((i + f / 6) % 18) / 18, a = i * 2.4, r = 14 * (1 - s); spot(g, i % 3 ? 'green' : 'limeHi', Math.cos(a) * r, -Math.sin(a) * r, 9 + s * 49, 3.2 - s); }
}

/** Three-axis printer round a dashed build volume. */
function printer(g) {
  plate(g, 'obsidian', octagon(47, 47, 9.4), 0, 3.4, 1); plate(g, 'slate', octagon(45.4, 45.4, 9), 3, 3.4, 0.8); seam(g, 'limeLow', octagon(45.4, 45.4, 9), 6.2, 0.7);
  plate(g, 'ash', HEX(26), 6, 1.6, 0.6); plate(g, 'obsidian', HEX(24.4), 7, 2.2, 0.6); seam(g, 'lime', HEX(25), 8.4, 0.7);
  for (const [x, y] of corners(40, 38)) { box(g, 'slate', [x, y, 6], [8.6, 8.6, 50], 0.9); box(g, 'obsidian', [x, y, 6], [11, 11, 5], 1); box(g, 'lime', [x, y - 4.4, 13], [2, 0.8, 36], 0.3); }
  for (const x of [40, -40]) { box(g, 'ash', [x, 0, 54], [6.4, 84, 5], 0.8); bar(g, 'bone', [x, 40, 59.6], [x, -40, 59.6], 0.8); }
  const v = 27, c = [[v, v], [-v, v], [-v, -v], [v, -v]]; c.forEach(([x, y], i) => { const [a, b] = c[(i + 1) % 4]; dashes(g, 'limeHi', [x, y, 10], [a, b, 10], 5, 0.7); dashes(g, 'limeHi', [x, y, 10], [x, y, 44], 4, 0.7); });
}
function printing(g, f) {
  const h = 4 + (f / 11) * 20, z = 9, x = Math.sin((f / 12) * TAU * 2) * 11, y = -Math.cos((f / 12) * TAU) * 9, tip = z + h + 5;
  facet(g, mat('lime', { pattern: 'layers', color: '#1A1F26', metal: 0.85 }), HEX(17), 1, z, 1, z + h); seam(g, 'limeHi', HEX(17.2), z + h, 0.8);
  box(g, 'ash', [0, y, 58], [86, 6, 5], 0.8); box(g, 'lime', [0, y - 3.2, 59.4], [80, 0.8, 1.6], 0.3); for (const s of [1, -1]) box(g, 'obsidian', [s * 40, y, 57.4], [9, 9.6, 7], 1);
  box(g, 'obsidian', [x, y, 54.6], [13.4, 13.4, 10], 1.1); box(g, 'limeHi', [x, y - 6.8, 57.8], [8, 0.8, 3.6], 0.3); bar(g, 'bone', [x, y, 55], [x, y, tip + 3], 1.7); bar(g, 'slate', [x, y, tip + 6], [x, y, tip + 2.4], 3, 2.6); bar(g, 'limeHi', [x, y, tip + 3], [x, y, tip - 3], 2.4, 0.4);
}

const HUB = octagon(47, 47, 14), MODES = 28;
function hub(g) {
  plate(g, 'obsidian', HUB, 0, 3, 1); plate(g, 'slate', HUB.map(([x, y]) => [x * 0.97, y * 0.97]), 2.6, 2.8, 0.7); seam(g, 'limeLow', HUB, 5.2, 0.7, 0.972);
  turned(g, 'ash', [0, 0, 5], [[31.4, 0], [42.6, 0], [42.6, 1.4], [41.4, 2.4], [32.6, 2.4], [31.4, 1.4], [31.4, 0]], 80); disc(g, mat('lime', { pattern: 'points', color: '#12161B', metal: 0.9 }), [0, 0, 5], 27, 1.4, 64); torus(g, 'ash', [0, 0, 6.2], 27.4, 0.7);
  turned(g, 'ash', [0, 0, 5], [[0, 0], [14, 0], [14, 1.6], [11.4, 3], [11.4, 3.8], [0, 3.8]], 48); disc(g, 'limeHi', [0, 0, 8.4], 8.8, 1.2, 40);
  for (const [x, y] of corners(37, 37)) { box(g, 'slate', [x, y, 5], [9, 9, 3], 0.8, [0, 0, Math.PI / 4]); box(g, 'lime', [x, y, 7.6], [5.6, 5.6, 3], 0.7, [0, 0, Math.PI / 4]); }
}
/** The lowest modes round a circle, and a prism floating over them. */
function spectrum(g, f) {
  const t = (f / 12) * TAU, lift = 26 + Math.sin(t) * 2, H = HEX(17, -t / 6), up = (pts, z) => pts.map(([x, y]) => [x, y, lift + z]);
  for (let i = 0; i < MODES; i++) {
    const a = (i / MODES) * TAU, h = 4 + 15 * Math.abs(0.5 * Math.sin(a * 2 + t) + 0.32 * Math.sin(a * 3 - t) + 0.18 * Math.sin(a * 7 + t * 2)), x = Math.cos(a) * 37, y = -Math.sin(a) * 37;
    box(g, i % 4 ? 'lime' : 'limeHi', [x, y, 7], [4, 4.6, h], 0.4, [0, 0, -a]); box(g, 'ash', [x, y, 7 + h], [4.8, 5.4, 1.5], 0.4, [0, 0, -a]);
  }
  const k = (s) => H.map(([x, y]) => [x * s, y * s]);
  loft(g, 'obsidian', up(k(0.12), 0), up(k(1), 12)); loft(g, 'slate', up(k(0.98), 12), up(k(0.98), 24)); loft(g, 'obsidian', up(k(1), 24), up(k(0.1), 44));
  for (const z of [12, 24]) H.forEach(([x, y], i) => { const [a, b] = H[(i + 1) % 6]; bar(g, 'limeHi', [x, y, lift + z], [a, b, lift + z], 0.85, 0.85, 8); });
  H.forEach(([x, y]) => { bar(g, 'lime', [x, y, lift + 12.5], [x, y, lift + 23.5], 0.85, 0.85, 8); bar(g, 'ash', [x, y, lift + 24], [x * 0.1, y * 0.1, lift + 44], 0.5, 0.3, 8); bar(g, 'ash', [x, y, lift + 12], [x * 0.12, y * 0.12, lift], 0.5, 0.3, 8); }); ball(g, 'limeHi', [0, 0, lift + 45], 2.3);
}

/** What the second stages are built round (kit-agents.js). */
export const PLAN = { octagon, facet, HEX, node, spark, guard, emitter, datalake, cloud };

export default {
  ...frames('crawler/body', 5, (f) => ({ half: 32, turns: 32, build: () => group((g) => crawler(g, f)) })),
  'crawler/turret/0': { half: 30, turns: 32, build: () => group(feeler) },
  'blackbox/body/0': { half: 30, turns: 16, build: () => group(brackets) },
  ...frames('blackbox/turret', 2, (wild) => ({ half: 42, turns: 32, build: () => group((g) => prism(g, !!wild)) })),
  ...frames('pinn/body', 8, (f) => ({ half: 48, build: () => group((g) => guard(g, f)) })),
  ...frames('graph/body', 8, (f) => ({ half: 46, build: () => group((g) => node(g, f)) })),
  'graph/turret/0': { half: 46, build: () => group(spark) },
  'pinn/turret/0': { half: 40, turns: 32, build: () => group(emitter), shade: () => stand(8, 8, 28) },
  ...building('datalake', 112, datalake, 6, cloud),
  ...building('tokenCache', 72, cacheBase, 8, slabs),
  ...building('featureWell', 72, featureBase, 6, features),
  ...building('proxyPrinter', 98, printer, 12, printing),
  ...building('orchestrator', 98, hub, 12, spectrum),
};
