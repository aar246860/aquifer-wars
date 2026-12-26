import type { BuildingType, UnitType } from '../data';
import type { Solid, Vec3 } from './mesh';
import type { BuildingModel, UnitModel } from './models';

// Stochastics: deep amethyst and signal emerald. Nothing is round and nothing is square: grown, irregular
// crystals, loose swarms of points, and contour lines that never close to a perfect circle.
const ROCK = '#2A1A3A', AME = '#4C2A6A', AMM = '#6D4296', AML = '#A783CC', EM = '#10B981', EMD = '#0B6E50', EMH = '#6EE7B7', FOG = '#A7F3D0';
const TAU = Math.PI * 2;

/** Repeatable scatter in 0..1. */
const roll = (i: number, k = 0): number => { const v = Math.sin(i * 91.7 + k * 37.3 + 4.1) * 9631.7; return v - Math.floor(v); };
const rod = (from: Vec3, to: Vec3, r: number, c: string, glow = false, r2 = r): Solid => ({ k: 'tube', from, to, r, r2, c, glow });
const bit = (x: number, y: number, z: number, s: number, c: string): Solid => ({ k: 'box', at: [x, y, z - s / 2], size: [s, s, s], c, glow: true });

/** Closed outline that wanders in and out, no two sides alike. */
const blob = (n: number, rx: number, ry: number, seed: number, rough = 0.22): [number, number][] => Array.from({ length: n }, (_, i) => {
  const a = ((i + (roll(i, seed) - 0.5) * 0.5) / n) * TAU, k = 1 - rough * roll(i, seed + 7);
  return [Math.cos(a) * rx * k, Math.sin(a) * ry * k];
});

/** Upright crystal: a shaft that widens a little and ends in a faceted tip. */
const crystal = (x: number, y: number, z: number, r: number, h: number, seed: number, c = AME, tip = AMM): Solid[] => {
  const pts = blob(5 + (seed % 2), r, r, seed, 0.3);
  return [
    { k: 'poly', at: [x, y, z], pts, h: h * 0.68, c, base: 0.8 },
    { k: 'poly', at: [x, y, z + h * 0.68], pts, h: h * 0.32, c: tip, top: 0.12 },
  ];
};
/** Leaning crystal. */
const shard = (from: Vec3, to: Vec3, r: number, c = AME, tip = AMM): Solid[] => {
  const m: Vec3 = [from[0] + (to[0] - from[0]) * 0.6, from[1] + (to[1] - from[1]) * 0.6, from[2] + (to[2] - from[2]) * 0.6];
  return [rod(from, m, r * 0.85, c, false, r), rod(m, to, r, tip, false, 0.3)];
};
/** Contour line at one height through an outline. */
const contour = (pts: readonly (readonly [number, number])[], z: number, r: number, c: string, k = 1, glow = true): Solid[] =>
  pts.map(([x, y], i) => { const [a, b] = pts[(i + 1) % pts.length]; return rod([x * k, y * k, z], [a * k, b * k, z], r, c, glow); });

// ---- units ---------------------------------------------------------------------------------------

/** Four stilts of crystal; frame 0 stands still. */
const stilts = (frame: number): Solid[] => ([[9, 8], [-6, 9], [-6, -9], [9, -8]] as const).flatMap(([x, y], i) => {
  const step = frame === 0 ? 0 : (((i % 2 ? frame + 1 : frame - 1) % 4) / 4) * TAU, swing = frame ? Math.cos(step) * 3 : 0, lift = frame ? Math.max(0, Math.sin(step)) * 4 : 0;
  return [rod([x * 0.4, y * 0.4, 9], [x, y, 12 + lift * 0.5], 1.6, AML), rod([x, y, 12 + lift * 0.5], [x * 1.35 + swing, y * 1.4, lift], 1.5, AMM, false, 0.5)];
});

const HUSK = blob(7, 9, 7, 3), SHELL = blob(8, 17, 12, 11);
/** Six walking legs of the lurker, drawn in when it digs. */
const CLAWS: Solid[] = [1, -1].flatMap((s) => [0, 1, 2].flatMap((i) => {
  const x = 10 - i * 10, knee: Vec3 = [x * 1.3, s * 16, 17], foot: Vec3 = [x * 1.75, s * 23, 0];
  return [rod([x, s * 8, 9], knee, 2.2, AML), rod(knee, foot, 2.2, AMM, false, 0.5)];
}));
const SPINE = (z: number, r: number, h: number): Solid[] =>
  [-10, -3, 4].flatMap((x, i) => crystal(x, (i - 1) * 2.5, z, r - i * 0.5, h - i * 2.5, i + 21, AMM, i === 1 ? EMH : AML));

/** From, to, thickness and level of every branch. */
const ANTLER: readonly [Vec3, Vec3, number, number][] = [
  [[0, 0, 5], [0, 0, 18], 5, 0], [[0, 0, 16], [-10, -3, 28], 3.6, 1], [[0, 0, 16], [10, 3, 28], 3.6, 1],
  [[-10, -3, 27], [-20, -8, 36], 2.6, 2], [[-10, -3, 27], [-6, 5, 41], 2.6, 2], [[10, 3, 27], [20, 8, 36], 2.6, 2], [[10, 3, 27], [6, -5, 41], 2.6, 2],
];

export const STOCHASTIC_UNIT_MODELS: Record<Extract<UnitType, 'seed' | 'swarm' | 'lurker' | 'braid'>, UnitModel> = {
  // Trunk that forks and forks again; the light runs up through it.
  braid: {
    half: 48, symmetric: true,
    body: (f) => [
      { k: 'poly', at: [0, 0, 0], pts: blob(8, 15, 12, 17), h: 7, c: ROCK, top: 0.7 },
      ...ANTLER.flatMap(([a, b, r, level]) => [...shard(a, b, r, AME, AMM), bit(b[0], b[1], b[2], Math.floor(f / 2) % 4 === level ? 5 : 3, level === 2 ? EMH : EM)]),
    ],
    turret: () => [bit(0, 0, 18, 4, EMH)],
  },
  // A seed crystal on four stilts, with the grain it will grow from in the middle.
  seed: {
    half: 30,
    body: (f) => [
      ...stilts(f),
      { k: 'poly', at: [0, 0, 7], pts: HUSK, h: 5, c: AME, base: 0.6 },
      { k: 'poly', at: [0, 0, 12], pts: HUSK, h: 4, c: AMM, top: 0.7 },
      ...crystal(-2, 0, 14, 4.5, 12, 5, EM, EMH),
    ],
    turret: () => shard([6, 0, 12], [16, 0, 9], 2.2, AML, FOG),
  },
  // One realisation: a splinter with two barbs and a few samples that have not settled yet.
  swarm: {
    half: 26,
    body: (f) => Array.from({ length: 5 }, (_, i) => {
      const a = i * 2.4 + f * 1.3, r = 8 + roll(i, f) * 7;
      return bit(Math.cos(a) * r, Math.sin(a) * r, 5 + roll(i, f + 9) * 12, 2, i % 2 ? EM : FOG);
    }),
    turret: () => [
      ...shard([-7, 0, 9], [14, 0, 7], 4.2, AMM, AML),
      ...shard([-2, 3, 8], [-12, 10, 12], 2.4, AME, EM), ...shard([-2, -3, 8], [-12, -10, 12], 2.4, AME, EM),
      { k: 'poly', at: [-2, 0, 11], pts: blob(5, 3.6, 3, 2), h: 4, c: EMH, glow: true, top: 0.4 },
    ],
  },
  // Low plated digger with a spine of sensing crystals. Dug in, only the tips are left above the ground.
  lurker: {
    half: 46,
    body: () => [
      ...CLAWS,
      { k: 'poly', at: [0, 0, 6], pts: SHELL, h: 6, c: ROCK, base: 0.7 },
      { k: 'poly', at: [0, 0, 12], pts: SHELL, h: 7, c: AME, top: 0.72 },
      ...contour(SHELL, 12, 0.9, EM),
      ...SPINE(17, 4.2, 15),
    ],
    turret: () => [...shard([9, 4, 12], [25, 6, 8], 2.8, AMM, FOG), ...shard([9, -4, 12], [25, -6, 8], 2.8, AMM, FOG), bit(13, 0, 15, 3.4, EMH)],
    altBody: () => [
      { k: 'poly', at: [0, 0, 0], pts: blob(9, 19, 15, 31), h: 2, c: '#3B2F33', top: 0.75 },
      ...contour(blob(9, 15, 12, 31), 2, 0.8, EM),
      ...SPINE(0, 3.8, 13),
    ],
    altTurret: () => [...shard([8, 4, 1], [17, 6, 6], 2.2, AMM, FOG), ...shard([8, -4, 1], [17, -6, 6], 2.2, AMM, FOG)],
  },
};

// ---- buildings -----------------------------------------------------------------------------------

const HIVE = blob(14, 63, 47, 41, 0.12), POOL = blob(12, 45, 45, 51, 0.14), PAD = blob(9, 31, 31, 61, 0.14), CORE = blob(11, 46, 46, 71, 0.12);

const HIVE_FRAMES = 8;
/** The breathing heart of the hive and the probability it gives off. */
const heart = (frame: number): Solid[] => {
  const phase = (frame / HIVE_FRAMES) * TAU, beat = 0.5 + 0.5 * Math.sin(phase);
  return [
    { k: 'poly', at: [0, 6, 14], pts: blob(8, 15, 12, 45, 0.18), h: 13 + beat * 4, c: beat > 0.6 ? EMH : EM, glow: true, top: 0.5 },
    ...Array.from({ length: 26 }, (_, i) => {
      const a = i * 2.4 + Math.sin(phase + i) * 0.12, r = 24 + roll(i, 3) * 34;
      return bit(Math.cos(a) * r, Math.sin(a) * r * 0.72, 34 + roll(i, 5) * 46 + Math.sin(phase + i * 1.7) * 3, 2.4 + roll(i, 8) * 1.4, [EM, FOG, AML][i % 3]);
    }),
  ];
};

const NODE_FRAMES = 6;
/** Contour lines running up the three prongs: the variogram climbing to its sill. */
const climbing = (frame: number): Solid[] => [0, 1, 2].flatMap((i) => {
  const s = (frame / NODE_FRAMES + i) / 3, r = 11 + 13 * Math.sin((s * Math.PI) / 2);
  return contour(blob(10, r, r, 65, 0.16), 10 + s * 40, 0.9, s > 0.66 ? FOG : EM);
});

const SAMPLE_FRAMES = 6;
const samples = (frame: number): Solid[] => Array.from({ length: 16 }, (_, i) => {
  const s = ((i + frame / SAMPLE_FRAMES) % 16) / 16, a = i * 2.4, r = 13 * (1 - s) + 2;
  return bit(Math.cos(a) * r, Math.sin(a) * r, 6 + s * 46, 3.2 - s, i % 3 ? '#8FC24A' : FOG);
});

const BROOD_FRAMES = 8;
/** Draws boiling up from the pool, half of them already in the shape of a splinter. */
const brood = (frame: number): Solid[] => Array.from({ length: 22 }, (_, i) => {
  const s = (roll(i) + frame / BROOD_FRAMES) % 1, a = i * 2.4 + s, r = 5 + roll(i, 2) * 21, x = Math.cos(a) * r, y = Math.sin(a) * r, z = 9 + Math.sin(s * Math.PI) * (14 + roll(i, 4) * 22);
  return i % 2 ? bit(x, y, z, 3, FOG) : rod([x - 4, y, z], [x + 4, y + 2, z + 2], 2, AML, false, 0.4);
});

const HELIX_FRAMES = 12;
/** Two strands around a floating core; the rings below close in on it. */
const helix = (frame: number): Solid[] => {
  const t = frame / HELIX_FRAMES, n = 9;
  const at = (i: number, side: number): Vec3 => {
    const a = t * TAU + side * Math.PI + (i / n) * TAU * 0.9, r = 15 - Math.abs(i - n / 2) * 1.1;
    return [Math.cos(a) * r, Math.sin(a) * r, 30 + i * 6.4];
  };
  return [
    ...[0, 1].flatMap((side) => Array.from({ length: n }, (_, i) => rod(at(i, side), at(i + 1, side), 2.5, side ? EM : AML, side === 1))),
    ...[1, 3, 5, 7].map((i) => rod(at(i, 0), at(i, 1), 1, FOG, true)),
    { k: 'poly', at: [0, 0, 46], pts: blob(6, 6, 6, 77, 0.2), h: 12, c: EMH, glow: true, base: 0.2 },
    { k: 'poly', at: [0, 0, 58], pts: blob(6, 6, 6, 77, 0.2), h: 12, c: EMH, glow: true, top: 0.15 },
    ...[0, 0.5].flatMap((o) => { const s = (t + o) % 1, r = 38 - 24 * s; return contour(blob(14, r, r, 79, 0.2 * (1 - s)), 11 + s * 6, 1.1, s > 0.6 ? FOG : EM); }),
  ];
};

export const STOCHASTIC_BUILDING_MODELS: Record<Extract<BuildingType, 'prior' | 'variogram' | 'sampler' | 'spawner' | 'assimilator'>, BuildingModel> = {
  // A grown crown of amethyst around a beating heart.
  prior: {
    half: 104,
    solids: [
      { k: 'poly', at: [0, 0, 0], pts: HIVE, h: 7, c: ROCK, top: 0.93 },
      ...contour(HIVE, 6.6, 1, EM, 0.94), ...contour(HIVE, 7.4, 0.7, EMD, 0.74, false),
      ...crystal(-44, -12, 6, 12, 50, 1), ...crystal(-24, -30, 6, 14, 66, 2), ...crystal(4, -34, 6, 15, 78, 3, AME, AML), ...crystal(30, -27, 6, 13, 60, 4), ...crystal(47, -8, 6, 11, 44, 5),
      ...crystal(-50, 12, 6, 8, 28, 6, AMM, EMH), ...crystal(50, 14, 6, 9, 30, 7, AMM, AML), ...crystal(-30, 32, 6, 8, 20, 8, AMM, AML), ...crystal(32, 32, 6, 7, 17, 9, AMM, EMH),
      ...shard([-14, -8, 8], [-34, 6, 34], 6, AMM, AML), ...shard([16, -8, 8], [36, 4, 32], 6, AMM, AML),
    ],
    moving: { half: 104, frames: HIVE_FRAMES, fps: 6, solids: heart },
  },
  // Three prongs that sense the ground in three directions.
  variogram: {
    half: 64,
    solids: [
      { k: 'poly', at: [0, 0, 0], pts: PAD, h: 5, c: ROCK, top: 0.9 },
      ...contour(PAD, 5, 0.9, EMD, 0.86),
      ...crystal(0, 0, 4, 8, 22, 12, AME, AMM),
      ...[0, 1, 2].flatMap((i) => { const a = -Math.PI / 2 + (i * TAU) / 3 + 0.25, x = Math.cos(a), y = Math.sin(a); return shard([x * 6, y * 6, 14], [x * 21, y * 21, 60 + i * 5], 5.2, EM, EMH); }),
      ...crystal(-19, 14, 4, 5, 13, 13, AMM, AML), ...crystal(20, 9, 4, 4.5, 11, 14, AMM, AML),
    ],
    moving: { half: 64, frames: NODE_FRAMES, fps: 5, solids: climbing },
  },
  // Crystals leaning in over a compute node.
  sampler: {
    half: 62,
    solids: [
      { k: 'poly', at: [0, 0, 0], pts: PAD, h: 5, c: ROCK, top: 0.92 },
      { k: 'poly', at: [0, 0, 5], pts: blob(9, 13, 13, 63), h: 2, c: '#8FC24A', glow: true },
      ...[0, 1, 2, 3, 4].flatMap((i) => { const a = (i / 5) * TAU + roll(i, 6) * 0.4, x = Math.cos(a), y = Math.sin(a); return shard([x * 25, y * 25, 4], [x * 7, y * 7, 44 + roll(i, 9) * 14], 5 - roll(i, 2) * 1.4, i % 2 ? AME : AMM, i % 2 ? AML : EMH); }),
      ...contour(PAD, 5.2, 0.9, EM, 0.8),
    ],
    moving: { half: 62, frames: SAMPLE_FRAMES, fps: 9, when: 'mined', solids: samples },
  },
  // An open pool of realisations between broken crystals.
  spawner: {
    half: 88,
    solids: [
      { k: 'poly', at: [0, 0, 0], pts: POOL, h: 6, c: ROCK, top: 0.94 },
      { k: 'poly', at: [0, 0, 6], pts: blob(12, 34, 32, 53, 0.16), h: 5, c: AME, top: 0.96 },
      { k: 'poly', at: [0, 0, 11], pts: blob(12, 29, 27, 53, 0.16), h: 0.8, c: EMD, glow: true },
      ...contour(blob(12, 22, 20, 55, 0.22), 11.8, 0.9, EM), ...contour(blob(10, 13, 11, 57, 0.25), 11.8, 0.9, EMH),
      ...crystal(-34, -26, 5, 9, 42, 15), ...crystal(-12, -38, 5, 8, 50, 16, AME, AML), ...crystal(16, -37, 5, 9, 38, 17), ...crystal(37, -20, 5, 8, 32, 18, AME, EMH),
      ...crystal(-39, 6, 5, 6, 22, 19, AMM, AML), ...crystal(38, 14, 5, 6, 18, 20, AMM, AML), ...crystal(-26, 34, 5, 6, 14, 22, AMM, EMH), ...crystal(20, 37, 5, 5, 12, 23, AMM, AML),
    ],
    moving: { half: 88, frames: BROOD_FRAMES, fps: 8, when: 'producing', solids: brood },
  },
  // The core everything converges on.
  assimilator: {
    half: 96,
    solids: [
      { k: 'poly', at: [0, 0, 0], pts: CORE, h: 6, c: ROCK, top: 0.93 },
      { k: 'poly', at: [0, 0, 6], pts: blob(11, 38, 38, 73, 0.12), h: 4, c: AME, top: 0.95 },
      ...contour(CORE, 6, 1, EM, 0.94),
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => { const a = (i / 6) * TAU + 0.35, x = Math.cos(a), y = Math.sin(a); return shard([x * 39, y * 39, 5], [x * 31, y * 31, 28 + (y < 0 ? 26 : 0) + roll(i, 4) * 8], 6.4, i % 2 ? AME : AMM, i % 2 ? AML : EMH); }),
      { k: 'poly', at: [0, 0, 10], pts: blob(7, 9, 9, 75), h: 7, c: AMM, top: 0.4 },
    ],
    moving: { half: 96, frames: HELIX_FRAMES, fps: 9, solids: helix },
  },
};
