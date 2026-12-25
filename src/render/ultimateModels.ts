import type { BuildingType } from '../data';
import type { Solid, Vec3 } from './mesh';
import type { BuildingModel } from './models';

const TAU = Math.PI * 2;
// Same materials as the rest of each faction, see models.ts and agentModels.ts.
const IV = '#F2EFE9', ST = '#CFC7B4', BR = '#C59B27', BRD = '#93711B', CY = '#2EC4B6', GOLD = '#FFCF4A';
const GR = '#7C868F', GD = '#4C545B', OR = '#E07A22', RD = '#D9483B', BK = '#2C3135', STEEL = '#A3AEB5', CAP = '#DCE6EA', EMBER = '#FF5A2A';
const OB = '#1C1F24', OBM = '#30363E', OBL = '#4B545F', LM = '#84CC16', LMH = '#C6F26A', LMD = '#4C7A12';

const rod = (from: Vec3, to: Vec3, r: number, c: string, glow = false): Solid => ({ k: 'tube', from, to, r, c, glow });
const polar = (a: number, r: number, z: number): Vec3 => [Math.cos(a) * r, Math.sin(a) * r, z];
const chain = (pts: Vec3[], r: number, c: string, glow = false): Solid[] => pts.slice(1).map((p, i) => rod(pts[i], p, r, c, glow));

// ---- memory kernel sanctum -----------------------------------------------------------------------

const DOME_Z = 11, SANCTUM_FRAMES = 12;

/** Open dome of meridian ribs with a parallel at mid height. */
function armillary(r: number, h: number, ribs: number, turn: number, thick: number, c: string): Solid[] {
  const rib = (a: number): Vec3[] => Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * Math.PI; return [Math.cos(a) * Math.cos(t) * r, Math.sin(a) * Math.cos(t) * r, DOME_Z + Math.sin(t) * h]; });
  const loop = (k: number): Vec3[] => Array.from({ length: 29 }, (_, i) => polar((i / 28) * TAU, r * Math.cos(k), DOME_Z + h * Math.sin(k)));
  return [
    ...Array.from({ length: ribs }, (_, i) => chain(rib(turn + (i / ribs) * Math.PI), thick, c)).flat(),
    ...chain(loop(0.55), thick * 0.8, c),
  ];
}

/** Two waves on one circle, half a period apart: flux and gradient that lag behind each other. */
const waveRing = (r: number, z: number, amp: number, turn: number, thick: number, c: string): Solid[] =>
  chain(Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU; return polar(a, r, z + Math.sin(a * 4 + turn) * amp); }), thick, c, true);

const sanctum = (frame: number): Solid[] => {
  const k = frame / SANCTUM_FRAMES;
  return [
    // A turn by one rib spacing closes the loop.
    ...armillary(26, 36, 3, (-k * Math.PI) / 3, 1.3, BRD),
    { k: 'dome', at: [0, 0, 25], r: 3.4, h: 4, c: '#E4FFFC', glow: true },
    ...waveRing(18, 27, 4.5, k * TAU, 2.1, CY),
    ...waveRing(18, 27, 4.5, k * TAU + Math.PI, 2.1, GOLD),
    ...armillary(40, 52, 4, Math.PI / 8, 1.9, BR),
    { k: 'lathe', at: [0, 0, DOME_Z + 50], profile: [[5, 0], [6, 3], [2, 6], [1.2, 12], [0, 14]], c: BR, n: 16 },
  ];
};

// ---- coupled multiphysics foundry ----------------------------------------------------------------

const PRESS_FRAMES = 10, TOWER_Y = -14;

/** The crosshead comes down on the sample, which gives way under it. */
const press = (frame: number): Solid[] => {
  const down = (1 - Math.cos((frame / PRESS_FRAMES) * TAU)) / 2, head = 44 - down * 13, tall = 17 - down * 5;
  return [
    { k: 'cyl', at: [0, TOWER_Y, 13], r: 13 + down * 2, h: tall, c: '#9A7B55', n: 18 },
    { k: 'cyl', at: [0, TOWER_Y, 13 + tall * 0.45], r: 13.6 + down * 2, h: 2.5, c: EMBER, glow: true, n: 18 },
    { k: 'cyl', at: [0, TOWER_Y, head - 8], r: 13, h: 5, c: STEEL, n: 18 },
    // Ends where the top beam hides it, because this part is stamped over the beam.
    { k: 'cyl', at: [0, TOWER_Y, head + 7], r: 6, h: Math.max(1, 43 - head), c: CAP, n: 14 },
    { k: 'box', at: [0, TOWER_Y, head], size: [58, 16, 8], c: OR },
    { k: 'box', at: [0, TOWER_Y + 8.4, head + 1], size: [58, 0.8, 6], c: OR, pattern: 'hazard' },
    ...[-31, 0, 31].map((x, i): Solid => ({ k: 'box', at: [x, 38.4, 10], size: [21, 0.8, 21], c: EMBER, pattern: 'jacobian', phase: frame + i * 3 })),
  ];
};

// ---- agent orchestrator hub ----------------------------------------------------------------------

const HUB_FRAMES = 12, MODES = 28;

/** Amplitudes of the lowest modes around a circle, running round once per loop. */
const spectrum = (frame: number): Solid[] => Array.from({ length: MODES }, (_, i): Solid[] => {
  const a = (i / MODES) * TAU, t = (frame / HUB_FRAMES) * TAU;
  const h = 4 + 15 * Math.abs(0.5 * Math.sin(a * 2 + t) + 0.32 * Math.sin(a * 3 - t) + 0.18 * Math.sin(a * 7 + t * 2));
  const [x, y] = polar(a, 37, 0);
  return [
    { k: 'box', at: [x, y, 7], size: [4, 4.6, h], rot: a, c: i % 4 ? LM : LMH, glow: true },
    { k: 'box', at: [x, y, 7 + h], size: [4.6, 5.2, 1.4], rot: a, c: OBL },
  ];
}).flat();

const prism = (frame: number): Solid[] => {
  const turn = (frame / HUB_FRAMES) * (TAU / 6), lift = 26 + Math.sin((frame / HUB_FRAMES) * TAU) * 2;
  const hex = (r: number): [number, number][] => Array.from({ length: 6 }, (_, i) => { const a = turn + (i / 6) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const part = (z: number, h: number, base: number, top: number, c: string, r = 17): Solid => ({ k: 'poly', at: [0, 0, lift + z], pts: hex(r), h, base, top, c });
  const edge = (z: number, r: number): Solid[] => hex(r).map(([x, y], i) => { const [p, q] = hex(r)[(i + 1) % 6]; return rod([x, y, lift + z], [p, q, lift + z], 0.9, LMH, true); });
  return [
    { k: 'cyl', at: [0, 0, 8], r: 9, h: 1.5, c: LMH, glow: true, n: 18 },
    part(0, 12, 0.12, 1, OB), part(12, 12, 1, 1, OBM), part(24, 20, 1, 0.1, OBL),
    ...edge(12, 17.3), ...edge(24, 17.3),
    // slots that show the layers of the tensor
    ...hex(17.2).map(([x, y]) => rod([x, y, lift + 12.5], [x, y, lift + 23.5], 0.9, LM, true)),
    { k: 'dome', at: [0, 0, lift + 42], r: 2.4, h: 4, c: LMH, glow: true },
  ];
};

const OCT = (w: number, cut: number): [number, number][] => [[w - cut, -w], [w, cut - w], [w, w - cut], [w - cut, w], [cut - w, w], [-w, w - cut], [-w, cut - w], [cut - w, -w]];

export const ULTIMATE_BUILDING_MODELS: Record<Extract<BuildingType, 'sanctum' | 'thmFoundry' | 'orchestrator'>, BuildingModel> = {
  // Double armillary dome around a floating dual-phase wave ring.
  sanctum: {
    half: 88,
    solids: [
      { k: 'box', at: [0, 0, 0], size: [94, 92, 5], c: ST, top: 0.97, pattern: 'contour' },
      { k: 'lathe', at: [0, 0, 5], profile: [[45, 0], [45, 3], [42, 4], [42, 6], [0, 6]], c: IV, n: 48 },
      { k: 'lathe', at: [0, 0, 6], profile: [[45.6, 0], [45.6, 1.4], [44, 1.4]], c: CY, glow: true, n: 48 },
      { k: 'cyl', at: [0, 0, 11], r: 34, h: 0.8, c: '#17474A', n: 40, pattern: 'contour' },
      { k: 'lathe', at: [0, 0, 11], profile: [[36, 0], [36, 1.8], [33.5, 1.8], [33.5, 0]], c: BR, n: 40 },
      ...([[-41, -40], [41, -40], [-41, 40], [41, 40]] as const).flatMap(([x, y]): Solid[] => [
        { k: 'cyl', at: [x, y, 5], r: 5, h: 9, c: BR, n: 14 }, { k: 'dome', at: [x, y, 14], r: 4, h: 4, c: IV },
      ]),
    ],
    moving: { half: 88, frames: SANCTUM_FRAMES, fps: 7, solids: sanctum },
  },
  // Hydraulic compaction tower behind three cabinets that hold the Jacobian.
  thmFoundry: {
    half: 92,
    solids: [
      { k: 'box', at: [0, 0, 0], size: [94, 92, 5], c: GD, pattern: 'panel' },
      { k: 'box', at: [0, TOWER_Y, 5], size: [74, 38, 8], c: GR, pattern: 'panel' },
      { k: 'box', at: [0, TOWER_Y + 19.4, 6], size: [74, 0.8, 6], c: OR, pattern: 'hazard' },
      ...([[-30, -12], [30, -12], [-30, 12], [30, 12]] as const).flatMap(([x, y]): Solid[] => [
        { k: 'cyl', at: [x, TOWER_Y + y, 13], r: 3.6, h: 63, c: STEEL, n: 12 },
        { k: 'cyl', at: [x, TOWER_Y + y, 13], r: 5.5, h: 5, c: OR, n: 12 },
      ]),
      { k: 'box', at: [0, TOWER_Y, 74], size: [74, 34, 9], c: GD },
      { k: 'box', at: [0, TOWER_Y, 83], size: [46, 22, 7], c: OR, top: 0.86 },
      ...[-14, 14].map((x): Solid => ({ k: 'cyl', at: [x, TOWER_Y, 90], r: 5, h: 7, c: STEEL, n: 12 })),
      { k: 'box', at: [0, TOWER_Y, 90], size: [5, 5, 6], c: RD, glow: true },
      ...[-31, 0, 31].flatMap((x): Solid[] => [
        { k: 'box', at: [x, 30, 5], size: [25, 16, 28], c: BK },
        { k: 'box', at: [x, 30, 33], size: [23, 14, 2], c: EMBER, glow: true },
        { k: 'box', at: [x, 30, 35], size: [19, 10, 1.5], c: GD },
        rod([x, 22, 28], [x, TOWER_Y + 17, 11], 1.8, OR),
      ]),
    ],
    moving: { half: 92, frames: PRESS_FRAMES, fps: 6, solids: press },
  },
  // Obsidian prism floating inside the spectrum of its own operator.
  orchestrator: {
    half: 88,
    solids: [
      { k: 'poly', at: [0, 0, 0], pts: OCT(47, 14), h: 5, c: OBM, pattern: 'panel' },
      ...OCT(47, 14).map(([x, y], i, all) => { const [p, q] = all[(i + 1) % 8]; return rod([x, y, 5], [p, q, 5], 0.9, LMD, true); }),
      { k: 'ring', at: [0, 0, 5], r: 42, inner: 32, h: 2, c: OBL },
      { k: 'cyl', at: [0, 0, 5], r: 27, h: 1.5, c: OB, n: 28, pattern: 'points' },
      { k: 'cyl', at: [0, 0, 5], r: 13, h: 3, c: OBL, n: 20 },
      ...([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).map(([x, y]): Solid => ({ k: 'box', at: [x * 37, y * 37, 5], size: [6, 6, 5], c: LM, glow: true, rot: Math.PI / 4 })),
    ],
    moving: { half: 88, frames: HUB_FRAMES, fps: 8, solids: (f) => [...spectrum(f), ...prism(f)] },
  },
};
