import type { BuildingType, UnitType } from '../data';
import type { Pattern, Solid, Vec3 } from './mesh';
import type { BuildingModel, UnitModel } from './models';

// Agents: obsidian and signal lime, amber when out of distribution. Faceted black boxes, dashed
// bounding boxes, point clouds; pale steel only on what obeys physics.
const OB = '#1C1F24', OBM = '#30363E', OBL = '#4B545F', LM = '#84CC16', LMH = '#C6F26A', LMD = '#4C7A12', AM = '#F59E0B', AMH = '#FFD27A', PH = '#DDE6D2', NODE = '#8FC24A';
const TAU = Math.PI * 2;

type Look = Pick<Solid, 'c' | 'glow' | 'glass' | 'pattern' | 'phase'>;

const box = (at: Vec3, size: Vec3, c: string, more: { rot?: number; top?: number; glow?: boolean; pattern?: Pattern; phase?: number; glass?: number } = {}): Solid => ({ k: 'box', at, size, c, ...more });
const rod = (from: Vec3, to: Vec3, r: number, c: string, glow = false, r2 = r): Solid => ({ k: 'tube', from, to, r, r2, c, glow });
const bit = (x: number, y: number, z: number, s: number, c: string): Solid => box([x, y, z - s / 2], [s, s, s], c, { glow: true });

/** Edge of a predicted bounding box: a broken line. */
function dashes(from: Vec3, to: Vec3, n: number, r: number, c: string): Solid[] {
  const at = (t: number): Vec3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
  return Array.from({ length: n }, (_, i) => rod(at((i + 0.18) / n), at((i + 0.78) / n), r, c, true));
}
const dashedLoop = (pts: Vec3[], n: number, r: number, c: string): Solid[] => pts.flatMap((p, i) => dashes(p, pts[(i + 1) % pts.length], n, r, c));

/** Corner brackets of a box lying on the ground. */
const brackets = (w: number, d: number, l: number, z: number, r: number, c: string): Solid[] =>
  ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).flatMap(([sx, sy]) => [
    rod([sx * w, sy * d, z], [sx * (w - l), sy * d, z], r, c, true),
    rod([sx * w, sy * d, z], [sx * w, sy * (d - l), z], r, c, true),
  ]);

/** Octagon stretched to a footprint. */
const octagon = (w: number, d: number, cut: number): [number, number][] =>
  [[w - cut, -d], [w, cut - d], [w, d - cut], [w - cut, d], [cut - w, d], [-w, d - cut], [-w, cut - d], [cut - w, -d]];
const plate = (pts: [number, number][], z: number, h: number, look: Look, top = 1, base = 1): Solid => ({ k: 'poly', at: [0, 0, z], pts, h, top, base, ...look });
const seam = (pts: [number, number][], z: number, r: number, c: string): Solid[] =>
  pts.map(([x, y], i) => { const [a, b] = pts[(i + 1) % pts.length]; return rod([x, y, z], [a, b, z], r, c, true); });

/** Circle with a tilted axis; `turn` spins the axis, `n` pieces of which every other one is lit. */
function gimbal(z: number, r: number, tilt: number, turn: number, thick: number, n: number, lit: string, dull: string): Solid[] {
  const pt = (i: number): Vec3 => {
    const a = (i / n) * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r * Math.cos(tilt), h = Math.sin(a) * r * Math.sin(tilt);
    return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), z + h];
  };
  return Array.from({ length: n }, (_, i) => rod(pt(i), pt(i + 1), i % 4 === 0 ? thick * 1.55 : thick, i % 4 === 0 ? lit : dull, i % 4 === 0));
}

// ---- units ---------------------------------------------------------------------------------------

/** Six legs in a tripod gait; frame 0 stands still. */
function legs(frame: number): Solid[] {
  const out: Solid[] = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < 3; i++) {
      const step = frame === 0 ? 0 : (((i + (side > 0 ? 0 : 1)) % 2 ? frame + 1 : frame - 1) % 4) / 4 * TAU;
      const swing = frame === 0 ? 0 : Math.cos(step) * 3.5, lift = frame === 0 ? 0 : Math.max(0, Math.sin(step)) * 4;
      const x = (1 - i) * 7, reach = (1 - i) * 13 + swing;
      const hip: Vec3 = [x * 0.7, side * 5, 9], knee: Vec3 = [(x + reach) / 2 + (1 - i) * 1.5, side * 13, 15 + lift * 0.6], foot: Vec3 = [reach, side * 18, lift];
      out.push(rod(hip, knee, 1.7, OBL), rod(knee, foot, 1.5, OBL, false, 0.6), bit(knee[0], knee[1], knee[2], 2.8, LM));
    }
  }
  return out;
}

const GEM: [number, number][] = [[14, 0], [6, 10], [-9, 10], [-14, 0], [-9, -10], [6, -10]];
/** Black-box prism. Frame 0 in distribution, 1 out of it. */
const prism = (frame: number): Solid[] => {
  const c = frame ? AM : LM, hi = frame ? AMH : LMH;
  return [
    plate(GEM, 10, 7, { c: OB }, 1, 0.45),
    plate(GEM, 17, 3, { c: OBL }),
    plate(GEM, 20, 9, { c: OBM }, 0.5),
    ...seam(GEM.map(([x, y]) => [x * 1.02, y * 1.02]), 18.6, 0.9, c),
    // output slit at the front, one status facet on top
    box([12.5, 0, 16.6], [5, 6, 4], hi, { glow: true }),
    { k: 'poly', at: [0, 0, 29], pts: GEM.map(([x, y]) => [x * 0.3, y * 0.34]), h: 0.8, c, glow: true },
    // stray data points it has not explained yet
    bit(-15, 13, 24, 2.4, c), bit(-19, -5, 17, 2, hi), bit(-11, -16, 27, 2.2, c), bit(4, 15, 30, 1.8, hi),
  ];
};

export const GUARD_FRAMES = 8;
const HEX = (r: number): [number, number][] => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * r, Math.sin((i / 6) * TAU) * r]);

export const NODE_FRAMES = 8;

export const AGENT_UNIT_MODELS: Record<Extract<UnitType, 'crawler' | 'blackbox' | 'pinn' | 'graph'>, UnitModel> = {
  crawler: {
    half: 30,
    body: (f) => [
      ...legs(f),
      { k: 'poly', at: [0, 0, 6], pts: octagon(9, 7, 3.5), h: 4, c: OB, base: 0.7 },
      { k: 'poly', at: [0, 0, 10], pts: octagon(9, 7, 3.5), h: 5, c: OBM, top: 0.6 },
      box([-2, 0, 15], [6, 4, 1], LM, { glow: true }),
    ],
    turret: () => [
      rod([5, 0, 11], [13, 0, 12], 1.6, OBL),
      { k: 'dome', at: [13, 0, 10], r: 3.2, h: 4, c: LMH, glow: true },
    ],
  },
  // Floating prism inside its own predicted bounding box.
  blackbox: {
    half: 38,
    body: () => brackets(17, 15, 8, 1, 1, LM),
    turret: prism,
  },
  // A mass on a heavy foot, kept in balance by two counter-rotating calibration rings.
  pinn: {
    half: 50, symmetric: true,
    body: (f) => {
      const a = (f / GUARD_FRAMES) * TAU;
      return [
        ...[0, 1, 2].map((i): Solid => { const t = Math.PI / 6 + (i * TAU) / 3; return rod([Math.cos(t) * 8, Math.sin(t) * 8, 6], [Math.cos(t) * 19, Math.sin(t) * 19, 2], 3.6, OBL, false, 2.6); }),
        plate(HEX(13), 2, 6, { c: OBM }, 0.8),
        ...seam(HEX(10.6), 8.4, 0.8, LM),
        plate(HEX(8.5), 9, 20, { c: OB }, 1, 0.8),
        plate(HEX(8.5), 29, 7, { c: OBL }, 0.45),
        ...[0, 1, 2, 3, 4, 5].map((i): Solid => { const t = (i / 6) * TAU; return rod([Math.cos(t) * 7.6, Math.sin(t) * 7.6, 13], [Math.cos(t) * 8.6, Math.sin(t) * 8.6, 28], 0.7, i % 2 ? LM : LMD, true); }),
        { k: 'cyl', at: [0, 0, 36], r: 2.4, h: 2.5, c: LMH, glow: true, n: 6 },
        ...gimbal(21, 22, 0.42, a, 1.5, 32, LM, PH),
        ...gimbal(21, 16, -0.6, -a, 1.3, 24, LMH, '#A9B5A0'),
      ];
    },
    turret: () => [
      rod([9, 0, 21], [17, 0, 21], 2.6, OBL),
      rod([16, 0, 21], [21, 0, 21], 3.4, PH, false, 1.6),
      bit(21, 0, 21, 2.6, LMH),
    ],
  },
  // A core that six observation points circle, all linked with their neighbours. Eight pictures take it on by one third.
  graph: {
    half: 48, symmetric: true,
    body: (f) => {
      const p = [0, 1, 2, 3, 4, 5].map((i): [number, number, number] => { const a = (i / 6 + f / NODE_FRAMES / 3) * TAU; return [Math.cos(a) * 18, Math.sin(a) * 18, i % 2 ? 33 : 17]; });
      return [
        plate(HEX(12), 2, 5, { c: OBM }, 0.8),
        ...seam(HEX(10), 7, 0.8, LM),
        ...p.map((a, i): Solid => rod(a, p[(i + 1) % 6], 1, OBL)),
        ...p.map((a): Solid => rod([0, 0, 25], a, 1, PH)),
        { k: 'cyl', at: [0, 0, 20], r: 6.5, h: 10, c: OB, n: 8 },
        ...p.map(([x, y, z]): Solid => bit(x, y, z, 5, LMH)),
      ];
    },
    turret: () => [bit(0, 0, 31, 5, LMH)],
  },
};

// ---- buildings -----------------------------------------------------------------------------------

const LAKE = octagon(62, 46, 22), RIM = octagon(46, 33, 16);

/** Column of loose data points welling up from the lake, each rising on a path of its own. */
const LAKE_FRAMES = 6, PATHS = 17;
const cloud = (frame: number): Solid[] => {
  const n = PATHS * 5;
  return Array.from({ length: n }, (_, i) => {
    // After the last frame a point has reached the next one on its path, so the loop is seamless.
    const path = i % PATHS, s = ((i + (frame / LAKE_FRAMES) * PATHS) % n) / n;
    const a = path * 2.4 + s * 1.8, spread = 0.45 + ((path * 7) % PATHS) / PATHS;
    const r = (24 - 17 * Math.sin(s * Math.PI * 0.8) + 12 * s ** 3) * spread;
    return bit(Math.cos(a) * r, Math.sin(a) * r, 15 + s * 80, 4.4 - s * 1.6, [LMH, LM, '#6BA512'][path % 3]);
  });
};

/** Cache lines: slabs on a common spindle, neighbours turning against each other. */
const CACHE_FRAMES = 8;
const slabs = (frame: number): Solid[] => [0, 1, 2].flatMap((i): Solid[] => {
  const z = 14 + i * 15, turn = ((frame / CACHE_FRAMES) * (i % 2 ? -1 : 1) * Math.PI) / 4, r = 19 - i * 2.5;
  const pts = Array.from({ length: 8 }, (_, k): [number, number] => { const a = turn + ((k + 0.5) / 8) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
  return [
    { k: 'cyl', at: [0, 0, z - 6], r: 3, h: 6, c: LMH, glow: true, n: 8 },
    plate(pts, z, 8, { c: OB, pattern: 'tokens', phase: i * 3 }),
    plate(pts, z + 8, 1.2, { c: OBL }, 0.9),
    ...seam(pts, z + 8, 0.7, LM),
  ];
});

/** Data points pulled up through the feature maps. */
const FEATURE_FRAMES = 6;
const MAPS = [[46, 10], [35, 23], [24, 36], [14, 49]] as const;
const features = (frame: number): Solid[] => [
  ...MAPS.flatMap(([s, z], i): Solid[] => {
    const w = i === 3 ? 3.4 : 4.4, o = (s - w) / 2, c = i % 2 ? OBL : OBM;
    return [box([0, o, z], [s, w, 4], c), box([0, -o, z], [s, w, 4], c), box([o, 0, z], [w, s - w * 2, 4], c), box([-o, 0, z], [w, s - w * 2, 4], c),
      ...seam([[o, o], [-o, o], [-o, -o], [o, -o]], z + 4.2, 0.75, i === Math.floor((frame / FEATURE_FRAMES) * 4) ? LMH : LM)];
  }),
  ...Array.from({ length: 18 }, (_, i) => {
    const s = ((i + frame / FEATURE_FRAMES) % 18) / 18, a = i * 2.4, r = 14 * (1 - s);
    return bit(Math.cos(a) * r, Math.sin(a) * r, 8 + s * 50, 3.2 - s, i % 3 ? NODE : LMH);
  }),
];

/** Print chamber: the prism grows layer by layer under a head that moves on three axes. */
const PRINT_FRAMES = 12;
const printing = (frame: number): Solid[] => {
  const done = frame / (PRINT_FRAMES - 1), h = 4 + done * 20, z = 9;
  const x = Math.sin((frame / PRINT_FRAMES) * TAU * 2) * 11, y = Math.cos((frame / PRINT_FRAMES) * TAU) * 9, head = z + h + 5;
  return [
    plate(HEX(17), z, h, { c: OB, pattern: 'layers' }),
    ...seam(HEX(17.4), z + h, 1, LMH),
    // bridge (y), carriage (x), nozzle (z)
    box([0, y, 58], [86, 6, 5], OBL), box([0, y + 3.2, 59], [86, 0.8, 1.6], LM, { glow: true }),
    box([x, y, 55], [13, 13, 9], OBM), box([x, y + 6.6, 57.5], [8, 0.8, 4], LMH, { glow: true }),
    rod([x, y, 55], [x, y, head + 3], 1.7, PH), rod([x, y, head + 3], [x, y, head - 3], 2.4, LMH, true, 0.4),
  ];
};

export const AGENT_BUILDING_MODELS: Record<Extract<BuildingType, 'datalake' | 'tokenCache' | 'featureWell' | 'proxyPrinter'>, BuildingModel> = {
  // Obsidian octagon with a lake of points in the middle.
  datalake: {
    half: 104,
    solids: [
      plate(LAKE, 0, 7, { c: OBM, pattern: 'panel' }),
      ...seam(LAKE, 7, 1, LM),
      plate(RIM, 7, 6, { c: OBL }, 0.94),
      plate(octagon(36, 25, 12), 13, 0.8, { c: OB, pattern: 'points' }),
      ...seam(octagon(37, 26, 12), 13.6, 1, LMH),
      ...([[50, -22], [50, 22], [-50, 22], [-50, -22]] as const).flatMap(([x, y]): Solid[] => [
        { k: 'poly', at: [x, y, 7], pts: HEX(6.5), h: 20, c: OB, top: 0.55 },
        { k: 'poly', at: [x, y, 27], pts: HEX(3.6), h: 4, c: LM, glow: true, top: 0.3 },
      ]),
      box([0, 43, 7], [26, 5, 4], OB), box([0, 45.7, 8], [20, 0.8, 2], LM, { glow: true }),
    ],
    moving: { half: 84, frames: LAKE_FRAMES, fps: 9, solids: cloud },
  },
  // Spinning cache slabs over a dashed calibration ring.
  tokenCache: {
    half: 64,
    solids: [
      plate(octagon(30, 30, 11), 0, 5, { c: OBM }),
      ...Array.from({ length: 16 }, (_, i): Solid => { const a = (i / 16) * TAU, b = ((i + 0.55) / 16) * TAU; return rod([Math.cos(a) * 25, Math.sin(a) * 25, 5.4], [Math.cos(b) * 25, Math.sin(b) * 25, 5.4], 1.1, i % 4 ? LM : LMH, true); }),
      { k: 'cyl', at: [0, 0, 5], r: 7, h: 8, c: OBL, n: 8, top: 0.7 },
    ],
    moving: { half: 64, frames: CACHE_FRAMES, fps: 5, solids: slabs },
  },
  // Feature maps shrinking towards the top, one convolution after the other.
  featureWell: {
    half: 62,
    solids: [
      plate(octagon(30, 30, 9), 0, 5, { c: OBM }),
      { k: 'cyl', at: [0, 0, 5], r: 11, h: 2, c: NODE, glow: true, n: 16 },
      ...([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).map(([x, y]) => rod([x * 24, y * 24, 4], [x * 5, y * 5, 58], 1.5, OBL)),
      box([0, 0, 57], [10, 10, 4], OBL), bit(0, 0, 63, 4, LMH),
    ],
    moving: { half: 62, frames: FEATURE_FRAMES, fps: 9, when: 'mined', solids: features },
  },
  // Three-axis printer around a dashed build volume.
  proxyPrinter: {
    half: 88,
    solids: [
      plate(octagon(46, 46, 9), 0, 6, { c: OBM, pattern: 'panel' }),
      ...seam(octagon(46, 46, 9), 6, 0.9, LMD),
      plate(HEX(25), 6, 3, { c: OBL }),
      ...seam(HEX(25), 9, 0.9, LM),
      ...([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).flatMap(([x, y]): Solid[] => [
        box([x * 40, y * 38, 6], [8, 8, 50], OBL), box([x * 40, y * 38 + 3.8, 12], [2, 0.8, 38], LM, { glow: true }),
      ]),
      box([40, 0, 54], [6, 83, 5], '#626D79'), box([-40, 0, 54], [6, 83, 5], '#626D79'),
      ...dashedLoop([[27, 27, 10], [-27, 27, 10], [-27, -27, 10], [27, -27, 10]], 5, 0.8, LMH),
      ...([[27, 27], [27, -27], [-27, 27], [-27, -27]] as const).flatMap(([x, y]) => dashes([x, y, 10], [x, y, 44], 4, 0.8, LMH)),
    ],
    moving: { half: 88, frames: PRINT_FRAMES, fps: 5, when: 'producing', solids: printing },
  },
};
