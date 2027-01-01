// Stochastics: grown amethyst and signal emerald. Nothing is round, nothing is square: crystals, swarms of points, contours.
import { ball, bar, blob, box, group, loft, mat, plate, roll, seam, shard, stand, TAU } from './kit.js';
import { building, frames } from './parts.js';

const at = (pts, k, z) => pts.map(([x, y]) => [x * k, y * k, z]);
const spot = (g, m, x, y, z, s) => box(g, m, [x, y, z - s / 2], [s, s, s], 0.3, [roll(x, 1) * 0.8, roll(y, 2) * 0.8, roll(x + y, 3)]);
/** Stump of grown rock with a rough top. */
const mound = (g, pts, z, h, top = 0.92, m = 'rock') => { loft(g, m, at(pts, 1, z), at(pts, (1 + top) / 2 + 0.02, z + h * 0.6)); loft(g, m, at(pts, (1 + top) / 2 + 0.02, z + h * 0.6), at(pts, top, z + h)); };
/** Upright crystal with a small one or two at its foot. */
function crystal(g, x, y, z, r, h, seed, tip = null, kind = 'shaft') {
  const lean = (k) => (roll(seed, k) - 0.5) * h * 0.16;
  shard(g, [x, y, z], [x + lean(1), y + lean(2), z + h], r, seed, kind, tip);
  if (r > 5) for (let i = 0; i < 2; i++) { const a = roll(seed, 11 + i) * TAU; shard(g, [x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, z], [x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35, z + h * (0.28 + 0.16 * i)], r * 0.42, seed + i + 3, kind); }
}

// ---- units -------------------------------------------------------------------------------------

const HUSK = blob(7, 9, 7, 3), SHELL = blob(8, 17, 12, 11);
/** Seed crystal on four stilts; frame 0 stands still. */
function seed(g, f) {
  for (const [i, [x, y]] of [[9, -8], [-6, -9], [-6, 9], [9, 8]].entries()) {
    const step = f ? (((i % 2 ? f + 1 : f - 1) % 4) / 4) * TAU : 0, swing = f ? Math.cos(step) * 3 : 0, lift = f ? Math.max(0, Math.sin(step)) * 4 : 0;
    shard(g, [x * 0.35, y * 0.35, 8.6], [x * 1.04, y * 1.04, 13 + lift * 0.5], 1.9, i + 1, 'tip'); shard(g, [x * 0.98, y * 0.98, 13.4 + lift * 0.5], [x * 1.35 + swing, y * 1.4, lift], 1.6, i + 4, 'shaft');
  }
  loft(g, 'root', at(HUSK, 0.55, 6), at(HUSK, 1.04, 11.4)); loft(g, 'shaft', at(HUSK, 1.04, 11.4), at(HUSK, 0.66, 16)); seam(g, 'emerald', HUSK, 11.4, 0.5, 1.05);
  shard(g, [-2, 0, 14], [-3, 0.6, 27.4], 4.6, 5, 'bud'); shard(g, [-5, 3, 13], [-9, 5.6, 21], 2.2, 7, 'bud'); shard(g, [0, -3, 13], [2, -6, 20], 2, 8, 'shaft');
}
const horn = (g) => { shard(g, [5, 0, 12.4], [17, 0, 9], 2.6, 4, 'tip'); ball(g, 'emeraldHi', [6, 0, 12.8], 1.5); };

/** Samples that have not settled yet, round the splinter. */
const haze = (g, f) => { for (let i = 0; i < 5; i++) { const a = i * 2.4 + f * 1.3, r = 8 + roll(i, f) * 7; spot(g, i % 2 ? 'emerald' : 'mist', Math.cos(a) * r, -Math.sin(a) * r, 5 + roll(i, f + 9) * 12, 1.9); } };
function splinter(g) {
  shard(g, [-7, 0, 9.4], [15, 0, 6.8], 4.8, 2, 'shaft', 'tip'); for (const s of [1, -1]) { shard(g, [-1, s * 2.6, 8], [-13, s * 10.4, 12.6], 2.8, 3 + s, 'shaft', 'bud'); shard(g, [1, s * 2, 7], [6, s * 7.4, 2.4], 1.6, 6 + s, 'root'); }
  const p = blob(6, 3.8, 3.2, 2); loft(g, 'emeraldHi', at(p, 1, 11), at(p, 0.4, 15.4).map(([x, y, z]) => [x - 1.4, y, z]));
}

/** Low plated digger with a spine of sensing crystals. Dug in, only the tips are left above the ground. */
const spine = (g, z, r, h) => [-10, -3, 4].forEach((x, i) => shard(g, [x, (1 - i) * 2.5, z], [x - 2.4, (1 - i) * 3.4, z + h - i * 2.5], r - i * 0.5, i + 21, 'shaft', i === 1 ? 'bud' : 'tip'));
function digger(g) {
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const x = 10 - i * 10; shard(g, [x, s * 7, 9], [x * 1.34, s * 16.6, 18], 2.7, i + 2, 'tip'); shard(g, [x * 1.28, s * 15.8, 17.6], [x * 1.75, s * 23.4, 0], 2.5, i + 6, 'shaft'); }
  loft(g, 'rock', at(SHELL, 0.7, 5), at(SHELL, 1, 11)); loft(g, 'root', at(SHELL, 1, 11.4), at(SHELL, 0.86, 15.6)); loft(g, 'shaft', at(SHELL, 0.82, 15.4), at(SHELL, 0.6, 18.8)); seam(g, 'emerald', SHELL, 11.4, 0.75, 1.01);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4; shard(g, [Math.cos(a) * 11, Math.sin(a) * 7.4, 14], [Math.cos(a) * 16, Math.sin(a) * 11.6, 17.4], 1.6, i + 30, 'root'); } spine(g, 17.4, 4.4, 16);
}
const pincers = (g) => { for (const s of [1, -1]) { shard(g, [8, s * 3.6, 12.6], [18, s * 8, 11.4], 3.2, 3 + s, 'shaft'); shard(g, [17, s * 8, 11.6], [27, s * 4.4, 7.4], 2.4, 8 + s, 'tip', 'bud'); } ball(g, 'emeraldHi', [13, 0, 14.6], 2.1); };
function dug(g) {
  const p = blob(9, 19.6, 15.6, 31); loft(g, 'earth', at(p, 1, 0), at(p, 0.72, 2.6)); for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, r = 13 + roll(i, 4) * 4; const q = blob(5, 2.4, 2, i).map(([x, y]) => [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8]); loft(g, 'earth', q.map(([x, y]) => [x, y, 0]), q.map(([x, y]) => [Math.cos(a) * r + (x - Math.cos(a) * r) * 0.5, Math.sin(a) * r * 0.8 + (y - Math.sin(a) * r * 0.8) * 0.5, 2.8 + roll(i, 5) * 1.6])); }
  seam(g, 'emerald', blob(9, 14, 11, 31), 2.5, 0.6); spine(g, 0.6, 3.9, 13.4);
}
const tips = (g) => { for (const s of [1, -1]) shard(g, [8, s * 3.6, 0.6], [18, s * 6.4, 6.6], 2.5, 5 + s, 'shaft', 'bud'); };

/** Grown trunk that forks and forks again. The light runs up through it, from the root into all four tips. */
const BRANCH = [[[0, 0, 4], [0.6, 0, 19], 6.2, 0], [[0, 0, 16], [-10, -4, 29], 4.4, 1], [[0, 0, 16], [10, 4, 28], 4.4, 1], [[-9.6, -3.8, 27], [-21, -9, 37], 3.1, 2], [[-9.6, -3.8, 27], [-6, 5, 44], 3.1, 2], [[9.6, 3.8, 26], [21, 9, 36], 3.1, 2], [[9.6, 3.8, 26], [6, -5, 43], 3.1, 2]];
function braid(g, f) {
  const foot = blob(9, 18, 14, 17); mound(g, foot, 0, 6.4, 0.66, 'rock'); seam(g, 'emerald', foot, 2.6, 0.6, 0.96);
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.5; shard(g, [Math.cos(a) * 7, Math.sin(a) * 6, 5], [Math.cos(a) * 21, Math.sin(a) * 16, 0.6], 2.6, i + 3, 'root'); }
  BRANCH.forEach(([a, b, r, level], i) => {
    shard(g, a, b, r, i + 11, 'shaft', level === 2 ? 'bud' : null);
    // Beads of light on their way up.
    for (let j = 0; j < 2; j++) { const s = ((f / 8) * 3 - level + j * 1.5 + 3) % 3; if (s < 1) spot(g, 'emeraldHi', a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s - r * 0.5, a[2] + (b[2] - a[2]) * s + 1.5, 4.4 - level * 0.7); }
    if (level === 2) ball(g, ((f / 8) * 3) % 3 > 2 ? 'emeraldHi' : 'emerald', b, 2.3);
  });
}
const bead = (g) => ball(g, 'emeraldHi', [0, 0, 20.5], 3);

// ---- buildings ---------------------------------------------------------------------------------

const HIVE = blob(14, 63, 47, 41, 0.12), POOL = blob(12, 45, 45, 51, 0.14), PAD = blob(9, 31, 31, 61, 0.14), CORE = blob(11, 46, 46, 71, 0.12);
/** Rubble of small crystals along the rim of a pad. */
const rubble = (g, pts, z, n, seed) => { for (let i = 0; i < n; i++) { const [x, y] = pts[Math.floor(roll(i, seed) * pts.length)], k = 0.78 + roll(i, seed + 1) * 0.16, h = 4 + roll(i, seed + 2) * 7; shard(g, [x * k, y * k, z - 1], [x * (k + 0.05), y * (k + 0.05), z + h], 1.6 + roll(i, seed + 3) * 1.6, i + seed, i % 4 ? 'shaft' : 'bud'); } };

function prior(g) {
  mound(g, HIVE, 0, 7.4, 0.92); seam(g, 'emerald', HIVE, 7, 0.8, 0.95); seam(g, 'emeraldLow', HIVE, 7.8, 0.6, 0.74); rubble(g, HIVE, 6, 22, 40);
  for (const [x, y, r, h, s, tip, kind] of [[-44, 12, 12, 50, 1], [-24, 30, 14, 66, 2], [4, 34, 15, 78, 3, 'tip'], [30, 27, 13, 60, 4], [47, 8, 11, 44, 5], [-50, -12, 8, 28, 6, 'bud'], [50, -14, 9, 30, 7, 'tip'], [-30, -32, 8, 20, 8, 'tip'], [32, -32, 7, 17, 9, 'bud']]) crystal(g, x, y, 5, r, h, s, tip, kind);
  shard(g, [-14, 8, 7], [-35, -6, 36], 6, 12, 'shaft', 'tip'); shard(g, [16, 8, 7], [37, -4, 34], 6, 13, 'shaft', 'tip'); mound(g, blob(9, 20, 16, 46, 0.15).map(([x, y]) => [x, y - 6]), 6, 7, 0.86, 'root');
}
/** The breathing heart of the hive and the probability it gives off. */
function heart(g, f) {
  const phase = (f / 8) * TAU, beat = 0.5 + 0.5 * Math.sin(phase), p = blob(8, 14.6, 11.6, 45, 0.18), top = 28 + beat * 4, mv = (l) => l.map(([x, y, z]) => [x, y - 6, z]), m = mat('bud', { from: 10, span: 18, glow: 0.75 + beat * 0.8 });
  loft(g, m, mv(at(p, 0.8, 11)), mv(at(p, 1, 18))); loft(g, m, mv(at(p, 1, 18)), mv(at(p, 0.42, top))); seam(g, 'emeraldHi', p.map(([x, y]) => [x, y - 6]), 18, 0.5);
  for (let i = 0; i < 26; i++) { const a = i * 2.4 + Math.sin(phase + i) * 0.12, r = 24 + roll(i, 3) * 34; spot(g, ['emerald', 'mist', 'tip'][i % 3], Math.cos(a) * r, -Math.sin(a) * r * 0.72, 34 + roll(i, 5) * 46 + Math.sin(phase + i * 1.7) * 3, 2.4 + roll(i, 8) * 1.4); }
}

const SENSE = [0, 1, 2].map((i) => Math.PI / 2 - (i * TAU) / 3 - 0.25);
function variogram(g) {
  mound(g, PAD, 0, 5.4, 0.9); seam(g, 'emeraldLow', PAD, 5.4, 0.7, 0.86); rubble(g, PAD, 5, 12, 60); crystal(g, 0, 0, 4, 8, 22, 12);
  for (const [i, a] of SENSE.entries()) shard(g, [Math.cos(a) * 6, Math.sin(a) * 6, 13], [Math.cos(a) * 21, Math.sin(a) * 21, 60 + i * 5], 5.6, i + 12, 'bud'); crystal(g, -19, -14, 4, 5, 13, 13, 'tip'); crystal(g, 20, -9, 4, 4.5, 11, 14, 'tip');
}
/** Contour lines running up the three prongs: the variogram climbing to its sill. */
const climbing = (g, f) => { for (let i = 0; i < 3; i++) { const s = (f / 6 + i) / 3, r = 11 + 13 * Math.sin((s * Math.PI) / 2); seam(g, s > 0.66 ? 'mist' : 'emerald', blob(10, r, r, 65, 0.16), 10 + s * 40, 0.8); } };

function sampler(g) {
  mound(g, PAD, 0, 5.4, 0.92); seam(g, 'emerald', PAD, 5.6, 0.7, 0.82); rubble(g, PAD, 5, 12, 80); const p = blob(9, 13, 13, 63); plate(g, 'root', p.map(([x, y]) => [x * 1.2, y * 1.2]), 4.6, 1.8, 0.6); loft(g, 'green', at(p, 1, 5), at(p, 0.7, 7.8));
  for (let i = 0; i < 5; i++) { const a = -((i / 5) * TAU + roll(i, 6) * 0.4), x = Math.cos(a), y = Math.sin(a); shard(g, [x * 25, y * 25, 3.6], [x * 7, y * 7, 44 + roll(i, 9) * 14], 5.4 - roll(i, 2) * 1.4, i + 50, 'shaft', i % 2 ? 'tip' : 'bud'); }
}
const samples = (g, f) => { for (let i = 0; i < 16; i++) { const s = ((i + f / 6) % 16) / 16, a = i * 2.4, r = 13 * (1 - s) + 2; spot(g, i % 3 ? 'green' : 'mist', Math.cos(a) * r, -Math.sin(a) * r, 7 + s * 46, 3.2 - s); } };

function spawner(g) {
  mound(g, POOL, 0, 6.4, 0.94); const r = blob(12, 34, 32, 53, 0.16), w = blob(12, 29, 27, 53, 0.16); mound(g, r, 5.6, 5.6, 0.95, 'root'); plate(g, mat('emeraldLow', { color: '#0C5A44', metal: 0.8 }), w, 10.8, 0.9, 0.3); seam(g, 'emerald', blob(12, 22, 20, 55, 0.22), 11.8, 0.7); seam(g, 'emeraldHi', blob(10, 13, 11, 57, 0.25), 11.8, 0.7); rubble(g, POOL, 5, 16, 90);
  for (const [x, y, q, h, s, tip] of [[-34, 26, 9, 42, 15], [-12, 38, 8, 50, 16, 'tip'], [16, 37, 9, 38, 17], [37, 20, 8, 32, 18, 'bud'], [-39, -6, 6, 22, 19, 'tip'], [38, -14, 6, 18, 20, 'tip'], [-26, -34, 6, 14, 22, 'bud'], [20, -37, 5, 12, 23, 'tip']]) crystal(g, x, y, 4.6, q, h, s, tip);
}
/** Draws boiling up from the pool, half of them already in the shape of a splinter. */
const brood = (g, f) => { for (let i = 0; i < 22; i++) { const s = (roll(i) + f / 8) % 1, a = i * 2.4 + s, r = 5 + roll(i, 2) * 21, x = Math.cos(a) * r, y = -Math.sin(a) * r, z = 10 + Math.sin(s * Math.PI) * (14 + roll(i, 4) * 22); if (i % 2) spot(g, 'mist', x, y, z, 2.8); else shard(g, [x - 4.4, y, z], [x + 5, y - 2, z + 2.6], 2.3, i + 1, 'tip'); } };

function assimilator(g) {
  mound(g, CORE, 0, 6.4, 0.93); const r = blob(11, 38, 38, 73, 0.12); mound(g, r, 5.6, 4.6, 0.94); seam(g, 'emerald', CORE, 6.2, 0.8, 0.95); rubble(g, CORE, 5.6, 14, 120); loft(g, 'shaft', at(blob(7, 9, 9, 75), 1, 9.6), at(blob(7, 9, 9, 75), 0.4, 17));
  for (let i = 0; i < 6; i++) { const a = -((i / 6) * TAU + 0.35), x = Math.cos(a), y = Math.sin(a); shard(g, [x * 39, y * 39, 4.6], [x * 31, y * 31, 28 + (y > 0 ? 26 : 0) + roll(i, 4) * 8], 6.8, i + 70, 'shaft', i % 2 ? 'tip' : 'bud'); }
}
/** Two strands round a floating core; the rings below close in on it. */
function helix(g, f) {
  const t = f / 12, n = 9, p = (i, side) => { const a = t * TAU + side * Math.PI + (i / n) * TAU * 0.9, r = 15 - Math.abs(i - n / 2) * 1.1; return [Math.cos(a) * r, -Math.sin(a) * r, 30 + i * 6.4]; }, c = blob(6, 6.4, 6.4, 77, 0.2);
  for (const side of [0, 1]) for (let i = 0; i < n; i++) { bar(g, side ? 'emerald' : 'tip', p(i, side), p(i + 1, side), 2.4, 2.4, 10); ball(g, side ? 'emerald' : 'tip', p(i + 1, side), 2.45); } for (const i of [1, 3, 5, 7]) bar(g, 'mist', p(i, 0), p(i, 1), 0.85, 0.85, 8);
  const m = mat('bud', { from: 44, span: 28, glow: 1.4 }); loft(g, m, at(c, 0.2, 46), at(c, 1, 58)); loft(g, m, at(c, 1, 58), at(c, 0.15, 71));
  for (const o of [0, 0.5]) { const s = (t + o) % 1, r = 38 - 24 * s; seam(g, s > 0.6 ? 'mist' : 'emerald', blob(14, r, r, 79, 0.2 * (1 - s)), 11 + s * 6, 0.95); }
}

/** What the second stages are built round (kit-stochastics.js). */
export const PLAN = { at, crystal, splinter, haze, digger, pincers, dug, tips, prior, heart, HIVE };

export default {
  ...frames('seed/body', 5, (f) => ({ half: 32, turns: 32, build: () => group((g) => seed(g, f)) })),
  'seed/turret/0': { half: 30, turns: 32, build: () => group(horn) },
  ...frames('swarm/body', 4, (f) => ({ half: 26, build: () => group((g) => haze(g, f)) })),
  'swarm/turret/0': { half: 28, turns: 32, build: () => group(splinter) },
  'lurker/body/0': { half: 48, turns: 32, build: () => group(digger) },
  'lurker/body/1': { half: 36, turns: 32, build: () => group(dug) },
  'lurker/turret/0': { half: 42, turns: 32, build: () => group(pincers), shade: () => stand(8, 8, 10) },
  'lurker/turret/1': { half: 32, turns: 32, build: () => group(tips) },
  ...frames('braid/body', 8, (f) => ({ half: 48, build: () => group((g) => braid(g, f)) })),
  'braid/turret/0': { half: 46, build: () => group(bead) },
  ...building('prior', 116, prior, 8, heart),
  ...building('variogram', 80, variogram, 6, climbing),
  ...building('sampler', 72, sampler, 6, samples),
  ...building('spawner', 92, spawner, 8, brood),
  ...building('assimilator', 100, assimilator, 12, helix),
};
