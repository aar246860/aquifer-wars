// Second stages of the stochastics. Geostatistics: masts, dishes and contours laid exactly over the ground. Stochastic analysis: the same thing several times over, none of it quite there.
import { add, ball, bar, blob, box, group, loft, mat, roll, seam, shard, TAU, THREE, torus, turned } from './kit.js';
import { PLAN } from './stochastics.js';
import { frames } from './parts.js';

const { at, crystal, splinter, haze, digger, pincers, dug, tips, prior, heart, HIVE } = PLAN;
const frame = (g, pos, turn, k = 1) => { const f = new THREE.Group(); f.position.set(...pos); f.rotation.order = 'ZYX'; f.rotation.set(...turn); f.scale.setScalar(k); g.add(f); return f; };

// ---- geostatistics -----------------------------------------------------------------------------

const LINE = { color: '#1C1846', emit: '#8E8BFF' }, LINE_HI = { color: '#2A2660', emit: '#D6D2FF' }, METAL = { color: '#3A3658', metal: 0.85, wear: '#C9C4E8' }, PALE = { color: '#8F8AB4', metal: 0.7, wear: '#F4F2FF' };
/** Open dish on a yoke, looking along +x and a little up, with a crystal in its focus. */
function dish(g, r) {
  const f = frame(g, [0, 0, 0], [0, -0.42, 0]), s = new THREE.SphereGeometry(r * 1.5, 10, 5, 0, TAU, 0, Math.asin(1 / 1.5)); s.rotateX(Math.PI); s.translate(0, 0, r * 1.5); s.rotateY(Math.PI / 2);
  add(f, s, mat('ash', { ...PALE, double: true }), [-r * 0.2, 0, 0]); const d = r * (1.5 - Math.sqrt(1.25)) - r * 0.2, rim = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU; return [d, Math.sin(a) * r, Math.cos(a) * r]; });
  rim.forEach((p, i) => { bar(f, mat('tip', { ...LINE_HI, pattern: undefined }), p, rim[(i + 1) % 10], r * 0.07, r * 0.07, 8); if (i % 3 === 0) bar(f, mat('ash', METAL), p, [r * 1.05, 0, 0], r * 0.05, r * 0.05, 8); }); shard(f, [r * 0.85, 0, 0], [r * 1.5, 0, 0], r * 0.17, 3, 'bud');
}
/** Mast of the surveyor: the dish on its back looks ahead, the long rod takes the sample. */
function survey(g, deep) {
  const z = deep ? 2 : 15, top = z + 34;
  for (const s of [1, -1]) bar(g, mat('ash', METAL), [-15, s * 7, z], [-8, 0, z + 17], 1.5, 1.2, 8); bar(g, mat('ash', METAL), [-8, 0, z], [-8, 0, top], 2.3, 1.7, 8); for (const k of [8, 15, 22]) box(g, mat('ash', PALE), [-8, 0, z + k], [5, 5, 2], 0.5);
  dish(frame(g, [-4, 0, top + 3], [0, 0, 0]), deep ? 11 : 13);
  // The rod, pointing down ahead like a lance.
  if (!deep) { bar(g, mat('ash', METAL), [-6, -9, 33], [25, -9, 20], 1.9, 1.6, 8); for (const k of [0.3, 0.6]) box(g, mat('ash', PALE), [-6 + 31 * k, -9, 33 - 13 * k - 2], [3.4, 5, 5], 0.6); shard(g, [24, -9, 20.4], [43, -9, 12.4], 4, 8, 'shaft', 'bud'); bar(g, mat('ash', METAL), [-8, 0, 30], [-4, -9, 32], 1.4, 1.4, 8); }
  const n = deep ? 3 : 1; for (let i = 0; i < n; i++) seam(g, mat('tip', { ...(i ? LINE : LINE_HI), pattern: undefined }), blob(13, 24 + i * 9, 21 + i * 8, 91 + i, 0.2), 1, 0.85);
}
/** Masts on the corners; the game turns the dishes on them. The same list is in src/render/stage2/kits.ts. */
export const DISHES = [[-74, 40, 54], [74, 40, 54], [-74, -48, 40], [74, -48, 40]];
function contours(g) {
  [[1.1, 9], [1.24, 5.6], [1.38, 2.2]].forEach(([k, z], i) => { const p = HIVE.map(([x, y]) => [x * k, y * k]); loft(g, i % 2 ? 'rock' : 'root', p.map(([x, y]) => [x, y, 0]), p.map(([x, y]) => [x * 0.985, y * 0.985, z])); seam(g, mat('tip', { ...(i ? LINE : LINE_HI), pattern: undefined }), p, z + 0.4, 1.1); });
  for (const [x, y, z] of DISHES) { box(g, 'rock', [x, y, 0], [17, 17, 7], 1); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; bar(g, mat('ash', METAL), [x + Math.cos(a) * 8, y + Math.sin(a) * 8, 6], [x, y, z - 12], 1.7, 1.3, 8); } bar(g, mat('ash', METAL), [x, y, z - 16], [x, y, z - 4], 2.6, 2.2, 8); box(g, mat('ash', PALE), [x, y, z - 6], [7, 7, 3], 0.6); }
  // Rods in the ground between them, where the head is known.
  for (const [x, y] of [[-32, -64], [34, -62], [-96, -4], [96, -6]]) { bar(g, mat('ash', METAL), [x, y, 0], [x, y, 24], 1.5, 1.1, 8); shard(g, [x, y, 22], [x, y, 34], 3, 4, 'bud'); torus(g, mat('tip', { ...LINE_HI, pattern: undefined }), [x, y, 2.6], 6, 0.8); }
}

// ---- stochastic analysis -----------------------------------------------------------------------

/** Turns everything in a group into something half there. */
const GHOST = [{ color: '#5A1A66', emit: '#B84CFF' }, { color: '#4A1A70', emit: '#A04CFF' }, { color: '#2E2A78', emit: '#7A6CFF' }];
function ghost(g, build, i, glass = 0.5) { const q = new THREE.Group(); build(q); const m = mat('cyan', { ...GHOST[i % 3], glow: 0.5, glass }); q.traverse((o) => { if (o.isMesh) o.material = m; }); g.add(q); return q; }
/** Three more of the splinter, each a little elsewhere, and a crown of needles on the one that is real. */
function several(g) {
  [[-9, 17, 6, 0.34, 1.12], [-13, -16, 4, -0.38, 1.08], [-21, 1, 11, 0.06, 0.95]].forEach(([x, y, z, a, k], i) => { const q = ghost(g, splinter, i, 0.56); q.position.set(x, y, z); q.rotation.z = a; q.scale.setScalar(k); });
  for (let i = 0; i < 5; i++) shard(g, [-4 - i, (i - 2) * 2.2, 11], [-14 - (i % 2) * 5, (i - 2) * 6.4, 25 - Math.abs(i - 2) * 3.4], 1.9, i + 3, 'bud');
}
const SPLIT = [[-46, 6, 8, 0.1, 0.94], [46, 2, 4, -0.1, 0.94], [0, 24, 44, 0.03, 0.8]];
/** The crystals of the hall once more, moved. The three flicker one after the other. */
function copy(g, i) {
  const [x, y, z, a, k] = SPLIT[i];
  const q = ghost(g, (h) => { for (const [cx, cy, r, l, s] of [[-28, 8, 12, 54, 1], [-10, 22, 14, 70, 2], [12, 20, 14, 82, 3], [30, 10, 12, 52, 4], [2, -4, 9, 36, 6]]) crystal(h, cx, cy, 5, r, l, s); }, i, 0.46); q.position.set(x, y, z); q.rotation.set(0, i === 2 ? 0 : x * 0.0052, a); q.scale.setScalar(k);
  for (let j = 0; j < 9; j++) { const b = j * 2.4 + i, r = 30 + roll(j, i) * 34, px = x + Math.cos(b) * r, py = y + Math.sin(b) * r * 0.5, pz = 24 + roll(j, i + 4) * 66 + z * 0.5; shard(g, [px, py, pz], [px + 7, py + 2, pz + 6], 2, j + 1, i % 2 ? 'tip' : 'bud'); }
}

const old = { lurker: (g) => { digger(g); pincers(g); }, deep: (g) => { dug(g); tips(g); }, swarm: (g) => { haze(g, 0); splinter(g); } }, hall = (g) => { prior(g); heart(g, 0); };
export const kits = {
  ...frames('lurker+kriging', 2, (deep) => ({ half: 78, turns: 32, build: () => group((g) => survey(g, !!deep)), hold: () => group(deep ? old.deep : old.lurker) })),
  'swarm+ensemble': { half: 60, turns: 32, build: () => group(several), hold: () => group(splinter) },
  'prior+kriging': { half: 156, build: () => group(contours), hold: () => group(hall) },
  dish: { half: 42, turns: 16, still: true, build: () => group((g) => dish(g, 14)) },
  ...frames('prior+ensemble', 3, (i) => ({ half: 166, still: true, build: () => group((g) => copy(g, i)), hold: () => group(prior) })),
};
export const studies = {
  lurker: { half: 90, build: () => group(old.lurker) }, 'lurker+kriging': { half: 90, build: () => group((g) => { old.lurker(g); survey(g, false); }) },
  swarm: { half: 70, build: () => group(old.swarm) }, 'swarm+ensemble': { half: 70, build: () => group((g) => { old.swarm(g); several(g); }) },
  prior: { half: 160, still: true, build: () => group(hall) }, 'prior+kriging': { half: 160, still: true, build: () => group((g) => { hall(g); contours(g); DISHES.forEach((p, i) => dish(frame(g, p, [0, 0, -0.9 - i * 0.5]), 14)); }) }, 'prior+ensemble': { half: 160, still: true, build: () => group((g) => { hall(g); for (const i of [0, 1, 2]) copy(g, i); }) },
};
