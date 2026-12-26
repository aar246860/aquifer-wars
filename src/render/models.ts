import type { BuildingType, UnitType } from '../data';
import { AGENT_BUILDING_MODELS, AGENT_UNIT_MODELS } from './agentModels';
import { STOCHASTIC_BUILDING_MODELS, STOCHASTIC_UNIT_MODELS } from './stochasticModels';
import type { Solid, Vec3 } from './mesh';
import { ULTIMATE_BUILDING_MODELS } from './ultimateModels';

// Analyticals: ivory, brass, closed-form teal. Round, polished, symmetrical.
const IV = '#F2EFE9', ST = '#CFC7B4', BR = '#C59B27', BRD = '#93711B', CY = '#2EC4B6';
// Numerics: armour grey, warning orange, mesh red. Boxy, bolted, tracked.
const GR = '#7C868F', GD = '#4C545B', OR = '#E07A22', RD = '#D9483B', BK = '#2C3135', HOT = '#EE7A1E', STEEL = '#A3AEB5', MUD = '#6E5138', PIPE = '#5F87A3', RACK = '#5E7588';
// Resources
const CAP = '#DCE6EA', NODE = '#8FC24A';

type Look = Pick<Solid, 'c' | 'glow' | 'glass' | 'pattern' | 'phase'>;
const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];

/** Bent rod in the plane spanned by u and v. */
function arc(at: Vec3, u: Vec3, v: Vec3, r: number, from: number, to: number, thick: number, n: number, look: Look): Solid[] {
  const pt = (i: number): Vec3 => {
    const a = from + ((to - from) * i) / n, c = Math.cos(a) * r, s = Math.sin(a) * r;
    return [at[0] + u[0] * c + v[0] * s, at[1] + u[1] * c + v[1] * s, at[2] + u[2] * c + v[2] * s];
  };
  return Array.from({ length: n }, (_, i): Solid => ({ k: 'tube', from: pt(i), to: pt(i + 1), r: thick, ...look }));
}

const lighter = (hex: string): string => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.55 + 105).toString(16).padStart(2, '0')).join('');

/** See-through standpipe with a water column inside; `level` is the filled fraction. */
function standpipe(at: Vec3, r: number, h: number, level: number, water: string, glow: boolean, n = 12): Solid[] {
  const [x, y, z] = at, top = Math.max(1, h * level);
  return [
    { k: 'cyl', at: [x, y, z], r: r - 0.6, h: top, c: water, n, glow },
    { k: 'cyl', at: [x, y, z + top], r: r - 0.6, h: 0.8, c: lighter(water), n, glow: true },
    { k: 'cyl', at: [x, y, z], r, h, c: '#CFE6EA', n, glass: 0.24 },
    { k: 'tube', from: [x - r * 0.62, y + r * 0.6, z + 1], to: [x - r * 0.62, y + r * 0.6, z + h - 1], r: 0.45, c: '#FFFFFF', glow: true, glass: 0.7 },
  ];
}

const PROBE_LEVEL = [0.42, 0.2, 0.68, 0.38, 0.86, 1, 1];
/** Probe frames: 0 idle, 1-4 the column jumping while it samples, 5 loaded with data, 6 with compute. */
export const PROBE_LOADED = 5, PROBE_COMPUTE = 6;
/** Rover frames: 0-3 auger raised and turning, 4-7 the same with the bit in the ground. */
export const AUGER_DOWN = 4;
const FAINT = '#A9F3EB';

function auger(frame: number): Solid[] {
  const down = frame >= AUGER_DOWN, x = 15, tip = down ? 1 : 5, head = down ? 17 : 27;
  const turn = ((frame % 4) / 4) * Math.PI * 2, steps = 18, pitch = 7;
  const flight = (i: number): Vec3 => {
    const z = tip + 2 + ((head - tip - 3) * i) / steps, a = turn + (z / pitch) * Math.PI * 2;
    return [x + Math.cos(a) * 3.6, Math.sin(a) * 3.6, z];
  };
  return [
    { k: 'tube', from: [9, 4, 5], to: [9, 4, 33], r: 1.1, c: GD },
    { k: 'tube', from: [9, -4, 5], to: [9, -4, 33], r: 1.1, c: GD },
    { k: 'box', at: [9, 0, 32], size: [3, 11, 2.5], c: OR },
    { k: 'box', at: [13, 0, head], size: [9, 10, 6], c: OR, top: 0.86 },
    { k: 'cyl', at: [x, 0, tip + 1], r: 1.3, h: head - tip, c: GD, n: 8 },
    { k: 'tube', from: [x, 0, tip + 3], to: [x, 0, tip - 1], r: 2, r2: 0.3, c: CAP },
    ...Array.from({ length: steps }, (_, i): Solid => ({ k: 'tube', from: flight(i), to: flight(i + 1), r: 1.25, c: i % 2 ? CAP : STEEL })),
    ...(down ? [{ k: 'lathe', at: [x, 0, 0], profile: [[8.5, 0], [6, 2.6], [3.4, 3.4], [2, 1]], c: MUD } as Solid] : []),
  ];
}

/** Five-point stencil held as a shield. `lean` tips it back so the cross reads from every side. */
function stencil(at: Vec3, arm: number, lean: number): Solid[] {
  const up: Vec3 = [-Math.sin(lean), 0, Math.cos(lean)];
  const p = (a: number, b: number): Vec3 => [at[0] + up[0] * b, at[1] + a, at[2] + up[2] * b];
  const node = (a: number, b: number, c: string, s: number): Solid => {
    const [x, y, z] = p(a, b);
    return { k: 'box', at: [x, y, z - s / 2], size: [s, s, s], c, glow: true };
  };
  return [
    { k: 'tube', from: p(-arm, 0), to: p(arm, 0), r: 1.1, c: '#FFD9A0', glow: true },
    { k: 'tube', from: p(0, -arm), to: p(0, arm), r: 1.1, c: '#FFD9A0', glow: true },
    node(-arm, 0, HOT, 4.6), node(arm, 0, HOT, 4.6), node(0, arm, HOT, 4.6), node(0, -arm, HOT, 4.6), node(0, 0, '#FFB54D', 5),
  ];
}

/** Boring head with three threads; `f` thirds of the way from one to the next. */
function borer(f: number): Solid[] {
  const base: Vec3 = [14, 0, 17], tip: Vec3 = [33, 0, 9], axis: Vec3 = [0.92, 0, -0.39], up: Vec3 = [0.39, 0, 0.92];
  const p = (t: number, a: number, r: number): Vec3 => { const q = 8.4 * (1 - t) * r, c = Math.cos(a) * q, s = Math.sin(a) * q; return [base[0] + axis[0] * t * 21 + up[0] * c, s, base[2] + axis[2] * t * 21 + up[2] * c]; };
  return [
    { k: 'cyl', at: [-8, 0, 12], r: 8, h: 4, c: GD, n: 14 },
    { k: 'lathe', at: [-8, 0, 15], profile: [[4, 0], [8, 3], [9.6, 9], [8, 15], [4, 18], [0, 19]], c: '#2A9BE0', glow: true, n: 20 },
    ...arc([-8, 0, 24], X, Y, 10, 0, Math.PI * 2, 1, 20, { c: OR }), ...arc([-8, 0, 24], Y, Z, 10, 0, Math.PI * 2, 1, 20, { c: OR }),
    { k: 'box', at: [4, 0, 12], size: [16, 11, 9], c: GD },
    { k: 'tube', from: [-4, 8, 19], to: [13, 6, 18], r: 1.6, c: '#6FC3E8', glow: true }, { k: 'tube', from: [-4, -8, 19], to: [13, -6, 18], r: 1.6, c: '#6FC3E8', glow: true },
    { k: 'tube', from: [11, 0, 18.3], to: base, r: 9.6, c: OR }, { k: 'tube', from: base, to: tip, r: 7.6, r2: 0.4, c: CAP },
    ...[0, 1, 2].flatMap((k) => Array.from({ length: 9 }, (_, i): Solid => { const a = (t: number): number => ((k + f / 3) / 3 - t) * Math.PI * 2; return { k: 'tube', from: p(i / 9, a(i / 9), 1.05), to: p((i + 1) / 9, a((i + 1) / 9), 1.05), r: 0.9, c: HOT, glow: true }; })),
  ];
}

function ram(raise: number, strike: boolean): Solid[] {
  const top = strike ? 27 : 27 + raise;
  return [
    { k: 'box', at: [-3, 0, 9], size: [24, 22, 4], c: GD },
    { k: 'box', at: [-5, 0, 13], size: [15, 15, 14], c: GR, pattern: 'panel' },
    ...([[-13, -9], [-13, 9], [3, -9], [3, 9]] as const).flatMap(([x, y]): Solid[] => [
      { k: 'cyl', at: [x, y, 12], r: 2.4, h: 11, c: GD, n: 8 },
      { k: 'cyl', at: [x, y, 23], r: 1.4, h: top - 22, c: CAP, n: 8 },
    ]),
    { k: 'box', at: [-5, 0, 27], size: [8, 8, Math.max(1, top - 27)], c: CAP },
    { k: 'box', at: [-5, 0, top], size: [20, 22, 5], c: OR },
    { k: 'box', at: [-5, 0, top + 5], size: [12, 13, 2.5], c: GD },
    { k: 'cyl', at: [-5, 0, top + 7.5], r: 2.6, h: 1.5, c: '#6FC3E8', glow: true, n: 10 },
    // grid scanner on its boom, always at the front
    { k: 'tube', from: [6, 6, 13], to: [16, 7, 21 + raise * 0.3], r: 1.4, c: GD },
    { k: 'tube', from: [6, -6, 13], to: [16, -7, 21 + raise * 0.3], r: 1.4, c: GD },
    { k: 'box', at: [18, 0, 21 + raise * 0.3], size: [16, 26, 2.5], c: GD },
    { k: 'box', at: [18, 0, 23.5 + raise * 0.3], size: [13.8, 23.8, 0.6], c: BK, pattern: 'grid' },
  ];
}

const anchors = (): Solid[] => ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).flatMap(([sx, sy]): Solid[] => [
  { k: 'tube', from: [sx * 13, sy * 11, 7], to: [sx * 25, sy * 23, 13], r: 2.6, c: OR },
  { k: 'cyl', at: [sx * 25, sy * 23, 0], r: 6, h: 2, c: GD, n: 8 },
  { k: 'cyl', at: [sx * 25, sy * 23, 2], r: 2.3, h: 17, c: CAP, n: 8 },
  { k: 'cyl', at: [sx * 25, sy * 23, 10], r: 3.8, h: 5, c: OR, n: 8 },
  { k: 'cyl', at: [sx * 25, sy * 23, 19], r: 3.6, h: 2, c: GD, n: 8 },
]);

/** Chassis and turret turn separately. +x is forward, z is up, units are px. Some parts have animation frames. */
export interface UnitModel {
  half: number;
  body: (frame: number) => Solid[]; turret: (frame: number) => Solid[];
  /** The body looks the same from every side; only the turret shows the heading. */
  symmetric?: boolean;
  altBody?: (frame: number) => Solid[]; altTurret?: (frame: number) => Solid[];
}

export const UNIT_MODELS: Record<UnitType, UnitModel> = {
  ...AGENT_UNIT_MODELS,
  ...STOCHASTIC_UNIT_MODELS,
  // A column of water, and a float ring on three rods that follows it a quarter of a turn late.
  tide: {
    half: 48, symmetric: true,
    body: (f) => {
      const a = (f / 8) * Math.PI * 2, z = 17 + Math.sin(a - Math.PI / 2) * 7;
      return [
        { k: 'lathe', at: [0, 0, 1], profile: [[16, 0], [16, 2], [12, 4], [6, 6]], c: BR },
        ...standpipe([0, 0, 6], 6, 32, 0.62 + 0.28 * Math.sin(a), CY, true, 16),
        { k: 'cyl', at: [0, 0, 38], r: 7, h: 3, c: IV, n: 16 },
        ...[0, 1, 2].map((i): Solid => { const t = (i / 3) * Math.PI * 2 + 0.5; return { k: 'tube', from: [Math.cos(t) * 15, Math.sin(t) * 15, 2], to: [Math.cos(t) * 15, Math.sin(t) * 15, 32], r: 1, c: BRD }; }),
        { k: 'lathe', at: [0, 0, z], profile: [[17, 0], [17, 3], [13, 3], [13, 0]], c: BR, n: 36 },
        { k: 'lathe', at: [0, 0, z + 3], profile: [[16, 0], [16, 1], [14, 1], [14, 0]], c: CY, n: 36, glow: true },
      ];
    },
    turret: () => [{ k: 'cyl', at: [0, 0, 41], r: 2.4, h: 3, c: CY, glow: true }],
  },
  // Armillary sphere around a standpipe.
  probe: {
    half: 28,
    body: (f) => [
      { k: 'lathe', at: [0, 0, 1], profile: [[8.5, 0], [8, 2], [4, 3], [3.6, 5]], c: BR },
      { k: 'lathe', at: [0, 0, 12], profile: [[12, 0], [12, 1.7], [10, 1.7], [10, 0]], c: BR },
      ...arc([0, 0, 13], X, Z, 10.6, 0, Math.PI * 2, 0.85, 22, { c: BR }),
      ...arc([0, 0, 13], Y, Z, 10.6, 0, Math.PI * 2, 0.85, 22, { c: BRD }),
      ...standpipe([0, 0, 4], 3.7, 25, PROBE_LEVEL[f] ?? 0.42, f === PROBE_COMPUTE ? NODE : CY, true),
      { k: 'cyl', at: [0, 0, 29], r: 4.2, h: 2, c: IV, n: 12 },
    ],
    turret: () => [
      { k: 'tube', from: [11.5, 0, 13], to: [18, 0, 12], r: 2.2, r2: 0.4, c: IV },
    ],
  },
  // Tuning fork over a protractor ring, carried by a pair of dividers.
  theis: {
    half: 36,
    body: () => [
      { k: 'cyl', at: [0, 0, 5], r: 4, h: 2, c: CY, glow: true },
      { k: 'lathe', at: [0, 0, 7], profile: [[14, 0], [14, 2], [11.8, 2], [11.8, 0]], c: BR, n: 36 },
      ...Array.from({ length: 12 }, (_, i): Solid => {
        const a = (i / 12) * Math.PI * 2, l = i % 3 ? 10 : 7.5;
        return { k: 'tube', from: [Math.cos(a) * 12.2, Math.sin(a) * 12.2, 8.6], to: [Math.cos(a) * l, Math.sin(a) * l, 8.6], r: 0.7, c: IV };
      }),
      { k: 'lathe', at: [0, 0, 7], profile: [[6.5, 0], [6, 3], [3, 4.5], [0, 5]], c: IV },
      { k: 'tube', from: [-3, 4, 12], to: [-13, 11, 1], r: 1.9, r2: 0.6, c: BRD },
      { k: 'tube', from: [-3, -4, 12], to: [-13, -11, 1], r: 1.9, r2: 0.6, c: BRD },
    ],
    turret: () => [
      { k: 'tube', from: [-13, 0, 17], to: [-4, 0, 17], r: 1.9, c: BR },
      { k: 'tube', from: [-15, 0, 17], to: [-12, 0, 17], r: 2.8, c: IV },
      ...arc([2, 0, 17], X, Y, 6.2, Math.PI / 2, Math.PI * 1.5, 2.2, 10, { c: BR }),
      { k: 'tube', from: [2, 6.2, 17], to: [18, 6.2, 17], r: 2, c: BR },
      { k: 'tube', from: [2, -6.2, 17], to: [18, -6.2, 17], r: 2, c: BR },
      { k: 'tube', from: [17, 6.2, 17], to: [21, 6.2, 17], r: 2.2, c: IV },
      { k: 'tube', from: [17, -6.2, 17], to: [21, -6.2, 17], r: 2.2, c: IV },
      { k: 'tube', from: [-2, 0, 17], to: [17, 0, 17], r: 1.3, c: CY, glow: true },
    ],
  },
  // A real well, its image, and the boundary plane between them.
  mirror: {
    half: 38,
    body: () => [
      { k: 'lathe', at: [0, 11, 0], profile: [[9.5, 0], [9, 4], [6, 5]], c: BR },
      { k: 'lathe', at: [0, -11, 0], profile: [[9.5, 0], [9, 4], [6, 5]], c: IV },
      { k: 'box', at: [0, 0, 1], size: [9, 16, 3], c: BRD },
      ...standpipe([0, 11, 5], 6, 31, 0.86, CY, true, 16),
      { k: 'cyl', at: [0, 11, 36], r: 7, h: 3, c: BR, n: 16 },
      // the image: a see-through column in broken bands, without a cap
      { k: 'cyl', at: [0, -11, 6], r: 5.6, h: 29, c: FAINT, n: 16, glow: true, glass: 0.5, pattern: 'slices' },
      { k: 'box', at: [0, 0, 4], size: [19, 1.2, 26], c: '#DDF7F4', glass: 0.4 },
      { k: 'box', at: [0, 0, 30], size: [21, 2, 1.8], c: BR },
      { k: 'tube', from: [-10, 0, 3], to: [-10, 0, 31], r: 0.9, c: BR },
      { k: 'tube', from: [10, 0, 3], to: [10, 0, 31], r: 0.9, c: BR },
    ],
    turret: () => [
      { k: 'tube', from: [6, 0, 9], to: [17, 0, 9], r: 1.8, r2: 0.5, c: BR },
    ],
  },
  // Tracked rig with a vertical auger on a mast.
  rover: {
    half: 34,
    body: () => [
      { k: 'box', at: [-2, 9, 0], size: [25, 5, 7], c: BK, pattern: 'tread' },
      { k: 'box', at: [-2, -9, 0], size: [25, 5, 7], c: BK, pattern: 'tread' },
      { k: 'box', at: [-2, 0, 4], size: [23, 14, 4], c: GD },
      { k: 'box', at: [-8, 0, 8], size: [10, 13, 10], c: OR, top: 0.86 },
      { k: 'box', at: [-3.2, 0, 12], size: [1.4, 9, 4], c: '#8FC7DA' },
      { k: 'box', at: [2, 5, 8], size: [8, 4, 4], c: GR },
    ],
    turret: auger,
  },
  // Infantry behind the five-point stencil.
  upwind: {
    half: 34,
    body: () => [
      { k: 'box', at: [1, 5, 0], size: [11, 5, 5], c: BK },
      { k: 'box', at: [-2, -5, 0], size: [11, 5, 5], c: BK },
      { k: 'box', at: [-1, 0, 4], size: [8, 10, 5], c: GD },
    ],
    turret: () => [
      { k: 'box', at: [-3, 0, 9], size: [8, 12, 8], c: GR, top: 0.9 },
      { k: 'box', at: [-9, 0, 10], size: [5, 9, 8], c: GD },
      { k: 'cyl', at: [-3, 0, 17], r: 3.8, h: 4, c: GR, top: 0.8 },
      { k: 'tube', from: [-1, 7, 14], to: [8, 3, 13], r: 1.8, c: GD },
      { k: 'tube', from: [-1, -7, 14], to: [8, -3, 13], r: 1.8, c: GD },
      { k: 'tube', from: [6, 5, 9], to: [18, 5, 9], r: 1.5, c: BK },
      ...stencil([11, 0, 15], 12.5, 0.95),
    ],
    altTurret: () => [
      { k: 'box', at: [-5, 0, 7], size: [8, 12, 8], c: GR, top: 0.9 },
      { k: 'cyl', at: [-5, 0, 15], r: 3.8, h: 3, c: GR, top: 0.8 },
      { k: 'tube', from: [2, 5, 7], to: [17, 5, 7], r: 1.5, c: BK },
      ...stencil([11, 0, 17], 14, 0.7),
    ],
  },
  // Globe of water under pressure behind a boring head.
  karst: {
    half: 52,
    body: () => [
      { k: 'box', at: [0, 12, 0], size: [36, 7, 9], c: BK, pattern: 'tread' }, { k: 'box', at: [0, -12, 0], size: [36, 7, 9], c: BK, pattern: 'tread' },
      { k: 'box', at: [0, 0, 3], size: [32, 17, 7], c: GR }, { k: 'box', at: [-16, 0, 5], size: [4, 14, 4], c: OR, pattern: 'hazard' },
    ],
    turret: borer,
  },
  // Square hydraulic ram with a grid scanner. No barrel anywhere.
  mesh: {
    half: 50,
    body: () => [
      { k: 'box', at: [0, 13, 0], size: [38, 8, 9], c: BK, pattern: 'tread' },
      { k: 'box', at: [0, -13, 0], size: [38, 8, 9], c: BK, pattern: 'tread' },
      { k: 'box', at: [0, 0, 3], size: [35, 19, 6], c: GR },
      { k: 'box', at: [-17, 0, 5], size: [5, 15, 5], c: OR, pattern: 'hazard' },
    ],
    turret: (f) => ram(7, f === 1),
    altBody: () => [
      { k: 'box', at: [0, 13, 0], size: [36, 8, 7], c: BK, pattern: 'tread' },
      { k: 'box', at: [0, -13, 0], size: [36, 8, 7], c: BK, pattern: 'tread' },
      { k: 'box', at: [0, 0, 2], size: [34, 19, 7], c: GR },
      ...anchors(),
    ],
    altTurret: (f) => ram(20, f === 1),
  },
};

/** Parts that move are a sprite of their own, stamped over the still one: `frames` long at `fps`. */
export interface MovingPart {
  half: number; frames: number; fps: number;
  /** Runs only while the node is mined or a unit is in production. Leave out for always. */
  when?: 'mined' | 'producing';
  solids: (frame: number) => Solid[];
}
/** `solids` is the still part only; the whole building is `solids` plus frame 0 of `moving`. */
export interface BuildingModel { half: number; solids: Solid[]; moving?: MovingPart }

/** Theis-like cone: the head falls with the logarithm of the distance to the well. */
const CONE_FRAMES = 8;
const cone = (frame: number): Solid[] => {
  const R = 35, r0 = 3, rim = 23, depth = 21;
  const profile = Array.from({ length: 15 }, (_, i): [number, number] => {
    const r = r0 + (R - r0) * (1 - i / 14) ** 1.5;
    return [r, rim - (depth * Math.log(R / r)) / Math.log(R / r0)];
  });
  return [
    // One turn of the pattern is a third of a circle, because there are three arms.
    { k: 'lathe', at: [0, 0, 0], profile, c: CY, glow: true, pattern: 'swirl', phase: -frame / CONE_FRAMES, n: 48 },
    { k: 'cyl', at: [0, 0, 1], r: 3, h: 1.5, c: '#E4FFFC', glow: true, n: 12 },
  ];
};

const screens = (frame: number): Solid[] => [
  { k: 'box', at: [-32, 21.5, 11], size: [52, 1.5, 16], c: OR, pattern: 'screen', phase: frame },
  { k: 'box', at: [-39, 7.5, 33], size: [37, 1.5, 14], c: OR, pattern: 'screen', phase: frame + 9 },
];

/** Head rings floating above the datum tower. */
const headRings = (frame: number): Solid[] => {
  const lift = Math.sin((frame / 10) * Math.PI * 2) * 2.5;
  const torus = (r: number, z: number, t: number, c: string): Solid => ({
    k: 'lathe', at: [0, 0, z], n: 48, c, glow: true,
    profile: Array.from({ length: 9 }, (_, i): [number, number] => [r + Math.cos((i / 8) * Math.PI * 2) * t, Math.sin((i / 8) * Math.PI * 2) * t]),
  });
  return [torus(19, 76 + lift, 1.7, CY), torus(11.5, 80 + lift * 0.6, 1.3, '#7FF3E8'), { k: 'dome', at: [0, 0, 78 + lift * 0.3], r: 2.6, h: 3, c: '#E4FFFC', glow: true }];
};

/** Glass column inside a brass coil; the water brightens and rises as it is drawn. */
const FLOW_GLOW = ['#1E9F97', '#27B5AB', '#37D0C4', '#66E8DC', '#37D0C4', '#27B5AB'];
const flowColumn = (frame: number): Solid[] => {
  const turns = 4, n = 60, h = 40;
  const coil = (i: number): Vec3 => { const a = (i / n) * turns * Math.PI * 2; return [Math.cos(a) * 17, Math.sin(a) * 17, 8 + (i / n) * h]; };
  return [
    ...standpipe([0, 0, 6], 11.5, 46, [0.62, 0.68, 0.76, 0.84, 0.76, 0.68][frame], FLOW_GLOW[frame], true, 20),
    ...Array.from({ length: n }, (_, i): Solid => ({ k: 'tube', from: coil(i), to: coil(i + 1), r: 1.6, c: BR })),
    { k: 'lathe', at: [0, 0, 52], profile: [[13.5, 0], [13.5, 3], [6, 5], [6, 7], [0, 7]], c: BR },
    { k: 'cyl', at: [0, 0, 59], r: 3.5, h: 2, c: NODE, glow: true, n: 12 },
  ];
};

/** Upright channel wall that follows an arc in plan, water running along its crest. */
function channel(cx: number, cy: number, r: number, mid: number, span: number, h: number, n: number): Solid[] {
  return Array.from({ length: n }, (_, i) => {
    const a = mid + (((i + 0.5) / n) - 0.5) * span, len = (r * span) / n + 1.5;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    const part = (z: number, w: number, tall: number, look: Look): Solid => ({ k: 'box', at: [x, y, z], size: [w, len, tall], rot: a, ...look });
    return [part(6, 9, h, { c: IV }), part(6 + h, 11, 3, { c: BR }), part(9 + h, 5, 0.8, { c: CY, glow: true })];
  }).flat();
}

const gateFloor = (frame: number): Solid[] => [
  { k: 'box', at: [0, 0, 6], size: [35, 84, 1], c: CY, pattern: 'streams', phase: frame / 8 },
];

/** Dot matrix on the three rack fronts. */
const jobLights = (frame: number): Solid[] => [-19, 0, 19].map((x, i): Solid => (
  { k: 'box', at: [x, 23.5, 9], size: [13, 1, 27], c: OR, pattern: 'jobs', phase: frame / 2 + i * 1.7 }));

/** Three plungers of the high-pressure pump, a third of a stroke apart. */
const plungers = (frame: number): Solid[] => [-20, -7, 6].flatMap((x, i): Solid[] => {
  const z = 31 + Math.sin((frame / 6 + i / 3) * Math.PI * 2) * 5;
  return [
    { k: 'cyl', at: [x, -14, 28], r: 2.8, h: z - 26, c: CAP, n: 10 },
    { k: 'cyl', at: [x, -14, z + 2], r: 5, h: 4, c: OR, n: 12 },
  ];
});

/** Trolley, hoist and the cell it carries along the gantry beam. */
const trolley = (frame: number): Solid[] => {
  const x = Math.sin((frame / 24) * Math.PI * 2) * 24;
  return [
    { k: 'box', at: [x, 2, 57], size: [15, 17, 6], c: OR },
    { k: 'box', at: [x, 2, 63], size: [8, 9, 3], c: GD },
    { k: 'tube', from: [x - 4, 12, 57], to: [x - 4, 12, 36], r: 0.7, c: CAP },
    { k: 'tube', from: [x + 4, 12, 57], to: [x + 4, 12, 36], r: 0.7, c: CAP },
    { k: 'box', at: [x, 12, 22], size: [15, 15, 14], c: OR, pattern: 'grid' },
  ];
};

/** Tapering lattice tower with the drill string down the middle. */
function derrick(x: number, y: number, z: number, h: number, wide: number, narrow: number): Solid[] {
  const levels = 5, out: Solid[] = [];
  const at = (l: number, sx: number, sy: number): Vec3 => {
    const w = (wide + ((narrow - wide) * l) / levels) / 2;
    return [x + sx * w, y + sy * w, z + (h * l) / levels];
  };
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  for (let l = 0; l < levels; l++) {
    C.forEach(([sx, sy], i) => {
      const [nx, ny] = C[(i + 1) % 4];
      out.push({ k: 'tube', from: at(l, sx, sy), to: at(l + 1, sx, sy), r: 1.7, c: STEEL });
      out.push({ k: 'tube', from: at(l + 1, sx, sy), to: at(l + 1, nx, ny), r: 1.1, c: l % 2 ? OR : STEEL });
      out.push({ k: 'tube', from: at(l, sx, sy), to: at(l + 1, nx, ny), r: 0.75, c: GD });
      out.push({ k: 'tube', from: at(l, nx, ny), to: at(l + 1, sx, sy), r: 0.75, c: GD });
    });
  }
  out.push(
    { k: 'tube', from: [x, y, z], to: [x, y, z + h], r: 1.8, c: CAP },
    { k: 'box', at: [x, y, z + h * 0.52], size: [8, 8, 9], c: OR },
    { k: 'box', at: [x, y, z + h], size: [narrow + 7, narrow + 7, 4], c: OR },
    { k: 'box', at: [x, y, z + h + 4], size: [3.5, 3.5, 4], c: RD, glow: true },
  );
  return out;
}

export const BUILDING_MODELS: Record<BuildingType, BuildingModel> = {
  ...AGENT_BUILDING_MODELS,
  ...STOCHASTIC_BUILDING_MODELS,
  ...ULTIMATE_BUILDING_MODELS,
  // Plinth engraved with lines of equal head around a turning cone of depression.
  axiom: {
    half: 92,
    solids: [
      { k: 'box', at: [0, 0, 0], size: [124, 92, 7], c: ST, top: 0.97, pattern: 'contour' },
      { k: 'box', at: [0, 42, 0], size: [30, 12, 6], c: BR },
      { k: 'lathe', at: [0, 0, 7], profile: [[44, 0], [44, 5], [41.5, 6], [41.5, 11], [39, 12], [39, 15.5]], c: IV, n: 56 },
      { k: 'lathe', at: [0, 0, 18], profile: [[45, -7], [45, -5.5], [42, -5]], c: CY, glow: true, n: 56 },
      { k: 'lathe', at: [0, 0, 22], profile: [[40, 0], [40, 2.5], [36, 2.5], [35, 0.5]], c: BR, n: 56 },
      // piezometers: the head is highest farthest from the well
      ...([[-54, -37, 0.9], [54, -37, 0.72], [-54, 36, 0.62], [54, 36, 0.8]] as const).flatMap(([x, y, level]): Solid[] => [
        { k: 'cyl', at: [x, y, 7], r: 6.5, h: 4, c: BR, n: 16 },
        ...standpipe([x, y, 11], 4.4, 33, level, CY, true),
        { k: 'cyl', at: [x, y, 44], r: 5.2, h: 2.5, c: BR, n: 12 },
      ]),
    ],
    moving: { half: 60, frames: CONE_FRAMES, fps: 9, solids: cone },
  },
  // Brass datum column with a staff gauge and a standpipe; head rings hover above it.
  boundary: {
    half: 82,
    solids: [
      { k: 'lathe', at: [0, 0, 0], profile: [[30, 0], [30, 4], [25, 5], [25, 8], [17, 9], [17, 12], [10, 14]], c: ST, n: 40 },
      { k: 'lathe', at: [0, 0, 5], profile: [[27.5, 0], [27.5, 1.6], [25, 1.6]], c: CY, glow: true, n: 40 },
      { k: 'cyl', at: [0, 0, 12], r: 9, h: 52, c: BR, top: 0.6, n: 20 },
      ...[20, 30, 40, 50].map((z): Solid => ({ k: 'cyl', at: [0, 0, z], r: 9.6 - (z - 12) * 0.07, h: 2, c: IV, n: 20 })),
      ...standpipe([0, 11, 12], 3.4, 44, 0.8, CY, true),
      { k: 'cyl', at: [0, 11, 56], r: 4.2, h: 2.5, c: BRD, n: 12 },
      { k: 'lathe', at: [0, 0, 63], profile: [[5, 0], [9, 2], [9, 4], [3, 6], [0, 9]], c: BR, n: 24 },
    ],
    moving: { half: 82, frames: 10, fps: 6, solids: headRings },
  },
  // Glass flow column in a brass coil, over the compute node.
  analyticExtractor: {
    half: 66,
    solids: [
      { k: 'lathe', at: [0, 0, 0], profile: [[30, 0], [30, 4], [25, 6], [21, 6]], c: ST, n: 40 },
      { k: 'cyl', at: [0, 0, 0], r: 22, h: 6, c: BRD, n: 32 },
      ...[0, 1, 2, 3].map((i): Solid => { const a = Math.PI / 4 + (i * Math.PI) / 2; return { k: 'cyl', at: [Math.cos(a) * 25, Math.sin(a) * 25, 5], r: 3, h: 3, c: NODE, glow: true, n: 10 }; }),
    ],
    moving: { half: 66, frames: 6, fps: 9, when: 'mined', solids: flowColumn },
  },
  // Two curved channel walls squeeze the flow through the gate between them.
  darcy: {
    half: 82,
    solids: [
      { k: 'box', at: [0, 0, 0], size: [92, 90, 6], c: ST, top: 0.97, pattern: 'panel' },
      ...channel(-62, 0, 37, 0, 2, 26, 9),
      ...channel(62, 0, 37, Math.PI, 2, 26, 9),
      ...channel(-62, 0, 22, 0, 1.7, 14, 6),
      ...channel(62, 0, 22, Math.PI, 1.7, 14, 6),
      ...arc([0, -31, 30], X, Z, 38, 0, Math.PI, 2.6, 16, { c: BR }),
      ...arc([0, -31, 30], X, Z, 32.5, 0, Math.PI, 1, 16, { c: CY, glow: true }),
      { k: 'cyl', at: [-38, -31, 6], r: 5, h: 26, c: BR, n: 14 },
      { k: 'cyl', at: [38, -31, 6], r: 5, h: 26, c: BR, n: 14 },
    ],
    moving: { half: 60, frames: 8, fps: 7, solids: gateFloor },
  },
  // Drill site: derrick, container computing station, discharge main.
  command: {
    half: 104,
    solids: [
      { k: 'box', at: [0, 0, 0], size: [124, 92, 6], c: GD, pattern: 'panel' },
      { k: 'box', at: [-32, 6, 6], size: [56, 30, 24], c: GR, pattern: 'corrugated' },
      { k: 'box', at: [-39, -6, 30], size: [42, 26, 20], c: OR, pattern: 'corrugated' },
      { k: 'box', at: [-12, -6, 30], size: [9, 18, 6], c: GD },
      { k: 'box', at: [-32, -28, 6], size: [56, 24, 18], c: GD, pattern: 'corrugated' },
      { k: 'box', at: [34, -8, 6], size: [46, 46, 5], c: BK },
      { k: 'box', at: [34, 16, 6], size: [46, 3, 7], c: OR, pattern: 'hazard' },
      { k: 'cyl', at: [34, -8, 11], r: 8, h: 4, c: STEEL, n: 14 },
      ...derrick(34, -8, 11, 74, 36, 11),
      // discharge main: wellhead, elbow, past the containers
      { k: 'tube', from: [34, -4, 13], to: [34, 32, 13], r: 5, c: PIPE },
      { k: 'tube', from: [34, 32, 13], to: [-50, 32, 13], r: 5, c: PIPE },
      { k: 'tube', from: [-50, 32, 13], to: [-50, 18, 13], r: 5, c: PIPE },
      ...[20, -4, -28].map((x): Solid => ({ k: 'tube', from: [x, 32, 13], to: [x + 3, 32, 13], r: 6.6, c: OR })),
      { k: 'cyl', at: [34, 32, 6], r: 7.5, h: 15, c: GR, n: 14 },
      { k: 'cyl', at: [34, 32, 21], r: 4, h: 2, c: OR, n: 10 },
    ],
    moving: { half: 72, frames: 5, fps: 2, solids: screens },
  },
  // Blue-grey blade racks, orange cooling fins on the flanks, job lights on the fronts.
  server: {
    half: 54,
    solids: [
      { k: 'box', at: [0, 0, 0], size: [62, 60, 5], c: GD, pattern: 'panel' },
      ...[-19, 0, 19].flatMap((x): Solid[] => [
        { k: 'box', at: [x, 0, 5], size: [16, 46, 34], c: RACK, pattern: 'corrugated' },
        { k: 'box', at: [x, 0, 39], size: [14, 42, 1.5], c: '#3F5261' },
        { k: 'cyl', at: [x, -10, 40.5], r: 5.5, h: 1.5, c: BK, n: 14 },
        { k: 'cyl', at: [x, 9, 40.5], r: 5.5, h: 1.5, c: BK, n: 14 },
      ]),
      ...[-1, 1].flatMap((side): Solid[] => Array.from({ length: 6 }, (_, i): Solid => ({ k: 'box', at: [side * 29.5, -18 + i * 7.4, 7], size: [5, 2.8, 29], c: OR }))),
    ],
    moving: { half: 54, frames: 10, fps: 4, solids: jobLights },
  },
  // Triplex plunger pump feeding a manifold of fat orange mains.
  refinery: {
    half: 60,
    solids: [
      { k: 'box', at: [0, 0, 0], size: [62, 60, 5], c: GD, pattern: 'panel' },
      { k: 'box', at: [-7, -14, 5], size: [42, 20, 14], c: RACK },
      { k: 'box', at: [-7, -3.2, 7], size: [42, 1.5, 4], c: OR, pattern: 'hazard' },
      ...[-20, -7, 6].flatMap((x): Solid[] => [
        { k: 'cyl', at: [x, -14, 19], r: 6, h: 9, c: STEEL, n: 14 },
        { k: 'tube', from: [x, -6, 12], to: [x, 11, 12], r: 3.8, c: OR },
        { k: 'tube', from: [x, 0, 12], to: [x, 3, 12], r: 5, c: GD },
      ]),
      { k: 'tube', from: [-27, 12, 12], to: [16, 12, 12], r: 6.4, c: OR },
      { k: 'tube', from: [-29, 12, 12], to: [-26, 12, 12], r: 8, c: GD },
      { k: 'tube', from: [12, 12, 12], to: [15, 12, 12], r: 8, c: GD },
      { k: 'tube', from: [22, 12, 12], to: [22, -24, 12], r: 5.4, c: OR },
      { k: 'cyl', at: [22, 12, 5], r: 9, h: 18, c: STEEL, n: 16 },
      { k: 'cyl', at: [22, 12, 23], r: 6, h: 2, c: NODE, glow: true, n: 14 },
      { k: 'tube', from: [-7, 12, 18], to: [-7, 12, 25], r: 1.4, c: GD },
      { k: 'lathe', at: [-7, 12, 25], profile: [[7, 0], [7, 1.6], [1.2, 1.6], [1.2, 3], [0, 3]], c: RD, n: 18 },
    ],
    moving: { half: 60, frames: 6, fps: 10, when: 'mined', solids: plungers },
  },
  // Open gantry crane over a floor marked out in cells.
  fvm: {
    half: 88,
    solids: [
      { k: 'box', at: [0, 0, 0], size: [92, 92, 5], c: '#4A555E', pattern: 'raster' },
      ...([[-21, -21, 16], [21, -21, 10], [-21, 21, 7]] as const).flatMap(([x, y, h]): Solid[] => [
        { k: 'box', at: [x, y, 5], size: [26, 26, h], c: GR, pattern: 'panel' },
        { k: 'box', at: [x, y, 5 + h], size: [22, 22, 1], c: BK, pattern: 'grid' },
      ]),
      ...[-41, 41].flatMap((x): Solid[] => [
        { k: 'box', at: [x, 0, 5], size: [5, 84, 3], c: BK },
        { k: 'tube', from: [x, -26, 8], to: [x, -4, 50], r: 2.6, c: OR },
        { k: 'tube', from: [x, 30, 8], to: [x, 8, 50], r: 2.6, c: OR },
        { k: 'tube', from: [x, -15, 28], to: [x, 19, 28], r: 1.6, c: STEEL },
        { k: 'box', at: [x, -26, 5], size: [9, 11, 6], c: GD },
        { k: 'box', at: [x, 30, 5], size: [9, 11, 6], c: GD },
      ]),
      ...[-5, 9].map((y): Solid => ({ k: 'box', at: [0, y, 50], size: [92, 4, 7], c: OR })),
      { k: 'box', at: [0, 11.3, 51], size: [92, 0.8, 5], c: OR, pattern: 'hazard' },
      ...[-28, -14, 0, 14, 28].map((x): Solid => ({ k: 'box', at: [x, 2, 52], size: [2.5, 11, 3], c: GD })),
    ],
    moving: { half: 74, frames: 24, fps: 5, when: 'producing', solids: trolley },
  },
};

export const WELL_LEVELS = 6;
/** Clear blue when full, through green, to silty brown when nearly dry. */
const WATER = ['#7E4E2A', '#94803A', '#5E9150', '#2F9A92', '#2483C0', '#2E9FE6'];

/** Observation wells with glass casings: height and colour of the water give the head. */
export function wellModel(level: number, rich: boolean): BuildingModel {
  const casing = rich ? '#D08A2E' : '#5E6F7B', cap = rich ? '#F1D27A' : CAP;
  const fill = 0.1 + (0.82 * level) / (WELL_LEVELS - 1), water = WATER[level];
  return {
    half: 44,
    solids: [
      { k: 'box', at: [0, 1, 0], size: [60, 26, 3], c: '#A79E8B', top: 0.94 },
      ...([[-20, 2, 25], [1, -4, 32], [21, 4, 21]] as const).flatMap(([x, y, h]): Solid[] => [
        { k: 'lathe', at: [x, y, 3], profile: [[9.6, 0], [9, 3], [7, 3.6]], c: casing, n: 16 },
        ...standpipe([x, y, 6], 6.6, h, fill, water, true, 16),
        { k: 'tube', from: [x + 6.4, y, 6], to: [x + 6.4, y, 6 + h], r: 1, c: casing },
        { k: 'tube', from: [x - 6.4, y, 6], to: [x - 6.4, y, 6 + h], r: 1, c: casing },
        { k: 'cyl', at: [x, y, 6 + h], r: 7.6, h: 3, c: cap, n: 16 },
        { k: 'cyl', at: [x, y, 9 + h], r: 2.6, h: 2, c: casing, n: 10 },
      ]),
    ],
  };
}

export const NODE_MODEL: BuildingModel = {
  half: 46,
  solids: [
    { k: 'cyl', at: [0, 0, 0], r: 29, h: 3, c: '#5A6356', n: 10 },
    { k: 'ring', at: [0, 0, 3], r: 13, inner: 8, h: 4, c: '#3B4239' },
    { k: 'cyl', at: [0, 0, 3], r: 8, h: 2, c: NODE, glow: true },
    ...([[-19, -9, 13], [19, -9, 17], [-17, 13, 9], [17, 13, 11]] as const).flatMap(([x, y, h]): Solid[] => [
      { k: 'box', at: [x, y, 3], size: [11, 9, h], c: '#465046' },
      { k: 'box', at: [x, y, 3 + h], size: [7, 5, 2], c: NODE, glow: true },
    ]),
  ],
};

/** One tile of the boundary: a standpipe whose water stands as high as the wall is healthy. */
export const WALL_LEVELS = 4;
export const wallModel = (level: number): BuildingModel => ({
  half: 46,
  solids: [
    { k: 'lathe', at: [0, 0, 0], profile: [[15.5, 0], [15, 3], [12, 4.5]], c: BR },
    ...standpipe([0, 0, 4], 12, 34, 0.25 + (0.7 * level) / (WALL_LEVELS - 1), CY, true, 20),
    { k: 'lathe', at: [0, 0, 38], profile: [[13, 0], [13, 2.5], [9, 2.5], [9, 0]], c: IV },
  ],
});

/** The image well: a standpipe that is not really there. */
export const IMAGE_WELL_MODEL: BuildingModel = {
  half: 46,
  solids: [{ k: 'cyl', at: [0, 0, 0], r: 11, h: 40, c: FAINT, n: 20, glow: true, glass: 0.45, pattern: 'slices' }],
};
