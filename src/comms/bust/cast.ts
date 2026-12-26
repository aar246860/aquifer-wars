import type { FactionId, UnitType } from '../../data';
import type { Rank } from '../machine';

type V3 = readonly [number, number, number];
/** The new units share the face of the tactical rank. */
export type BustId = Exclude<UnitType, 'karst' | 'graph' | 'tide' | 'braid'> | 'axiom' | 'command' | 'datalake' | 'prior';
/** Whose face belongs to a rank: worker, line, tactical, command. */
export const BUST_OF: Record<FactionId, Record<Rank, BustId>> = {
  analyticals: { worker: 'probe', line: 'theis', tactical: 'mirror', command: 'axiom' },
  numerics: { worker: 'rover', line: 'upwind', tactical: 'mesh', command: 'command' },
  agents: { worker: 'crawler', line: 'blackbox', tactical: 'pinn', command: 'datalake' },
  stochastics: { worker: 'seed', line: 'swarm', tactical: 'lurker', command: 'prior' },
};
export interface Role {
  faction: FactionId;
  /** Which way the figure stands (radians, to the right of the picture), where the camera looks, and how much of it is seen, cm. */
  yaw: number; look: V3; tall: number;
  /** Turn and tilt of the head at rest, on top of `yaw`. */
  head: readonly [yaw: number, pitch: number, roll: number];
  key: V3; keyColor: V3; fillColor: V3; rimA: V3; rimAColor: V3; rimB: V3; rimBColor: V3; sky: V3; ground: V3;
  glow: V3; iris: V3; hair: V3;
  hall: { deep: V3; haze: V3; a: V3; b: V3; seed: number };
  ink: V3;
  /** Colour of gems at rest: 0.25 deep blue, 0.75 violet. */
  gem?: number;
}
const at = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

/** The largest picture anybody asks for: four times the frame of the console. */
export const LARGEST = { w: 464, h: 496 } as const;

// How each faction is lit. Whoever differs says so below.
const ANALYTICAL: Role = {
  faction: 'analyticals',
  yaw: 0.52, look: [0.6, -3.6, 0], tall: 35, head: [0.1, -0.05, 0.02],
  key: at(0.82, 0.62, 0.62), keyColor: [3.5, 3.15, 2.75], fillColor: [0.16, 0.3, 0.36], rimA: at(-0.8, 0.35, -0.6), rimAColor: [0.5, 2.3, 2.9], rimB: at(0.9, 0.3, -0.75), rimBColor: [0.4, 1.3, 1.6], sky: [0.13, 0.2, 0.23], ground: [0.035, 0.04, 0.042],
  glow: [0.1, 0.82, 1.0], iris: [0.1, 0.17, 0.19], hair: [0.03, 0.02, 0.014], hall: { deep: [0.008, 0.018, 0.022], haze: [0.03, 0.075, 0.085], a: [0.12, 0.5, 0.6], b: [0.6, 0.3, 0.1], seed: 3 }, ink: [0.36, 0.95, 0.9],
};
const NUMERIC: Role = {
  faction: 'numerics',
  yaw: 0.5, look: [0.4, -3.6, 0], tall: 36, head: [0.1, -0.03, 0],
  key: at(0.8, 0.7, 0.6), keyColor: [3.4, 3.0, 2.55], fillColor: [0.24, 0.24, 0.24], rimA: at(-0.8, 0.4, -0.6), rimAColor: [2.3, 1.5, 0.85], rimB: at(0.9, 0.25, -0.75), rimBColor: [1.7, 0.95, 0.45], sky: [0.2, 0.2, 0.2], ground: [0.045, 0.034, 0.026],
  glow: [1.0, 0.5, 0.12], iris: [0.12, 0.15, 0.17], hair: [0.05, 0.035, 0.024], hall: { deep: [0.018, 0.013, 0.01], haze: [0.075, 0.05, 0.034], a: [1.0, 0.42, 0.1], b: [0.85, 0.5, 0.2], seed: 8 }, ink: [1.0, 0.66, 0.3],
};
const AGENT: Role = {
  faction: 'agents',
  yaw: 0.52, look: [0.4, -3.4, 0], tall: 36, head: [0.1, 0.02, 0],
  key: at(0.55, 0.85, 0.45), keyColor: [3.5, 3.6, 3.6], fillColor: [0.2, 0.25, 0.23], rimA: at(-0.8, 0.45, -0.6), rimAColor: [1.0, 1.9, 1.25], rimB: at(0.9, 0.25, -0.7), rimBColor: [0.75, 1.7, 0.35], sky: [0.15, 0.19, 0.18], ground: [0.02, 0.028, 0.024],
  glow: [0.62, 1.0, 0.1], iris: [0, 0, 0], hair: [0, 0, 0], hall: { deep: [0.009, 0.016, 0.013], haze: [0.03, 0.06, 0.048], a: [0.25, 0.55, 0.2], b: [0.16, 0.4, 0.3], seed: 14 }, ink: [0.77, 1.0, 0.32],
};
const STOCHASTIC: Role = {
  faction: 'stochastics',
  yaw: 0.86, look: [3, -4, 0], tall: 38, head: [0.04, 0.05, 0.02],
  key: at(0.7, 0.8, 0.5), keyColor: [3.2, 2.95, 2.9], fillColor: [0.24, 0.22, 0.28], rimA: at(-0.8, 0.4, -0.6), rimAColor: [1.35, 0.95, 2.1], rimB: at(0.9, 0.3, -0.7), rimBColor: [0.7, 0.6, 1.6], sky: [0.17, 0.15, 0.21], ground: [0.045, 0.03, 0.045],
  glow: [0.06, 0.95, 0.5], iris: [0, 0, 0], hair: [0, 0, 0], hall: { deep: [0.014, 0.011, 0.02], haze: [0.05, 0.036, 0.075], a: [0.4, 0.2, 0.7], b: [0.25, 0.25, 0.6], seed: 21 }, ink: [0.74, 0.55, 1.0],
};

/** Everybody who can be on the line: the units, and the headquarters under the name of their hall. */
export const CAST: Record<BustId, Role> = {
  probe: { ...ANALYTICAL, tall: 38, look: [1, -3.2, 0], head: [0.13, -0.13, 0.02], hair: [0.3, 0.3, 0.3] },
  theis: ANALYTICAL,
  mirror: { ...ANALYTICAL, tall: 37, look: [-1.3, -3.4, 0], yaw: 0.45, fillColor: [0.24, 0.36, 0.4], head: [0.03, -0.06, 0.02], hair: [0.012, 0.008, 0.006], iris: [0.035, 0.062, 0.075] },
  axiom: { ...ANALYTICAL, tall: 38.5, look: [0, -2.6, 0], head: [0.06, -0.05, 0], hair: [0.5, 0.48, 0.45] },
  rover: { ...NUMERIC, look: [-0.8, -3.9, 0], tall: 37, head: [0.12, -0.07, 0], iris: [0.075, 0.08, 0.07], hair: [0.028, 0.019, 0.013] },
  upwind: NUMERIC,
  mesh: { ...NUMERIC, look: [-1.2, -4.6, 0], tall: 40, iris: [0.09, 0.11, 0.12], hair: [0.14, 0.13, 0.12] },
  command: { ...NUMERIC, yaw: 0.28, look: [0, -5.2, 0], tall: 41, iris: [0.085, 0.105, 0.115], hair: [0.03, 0.02, 0.014] },
  crawler: { ...AGENT, tall: 36, glow: [0.25, 1.0, 0.25] },
  blackbox: AGENT,
  pinn: { ...AGENT, tall: 38, glow: [0.25, 1.0, 0.25] },
  datalake: { ...AGENT, tall: 38, look: [0.2, -3.2, 0], key: at(0.45, 0.75, 0.6), keyColor: [3.1, 3.2, 3.2], fillColor: [0.62, 0.68, 0.65], glow: [0.25, 1.0, 0.25], iris: [0.1, 0.75, 0.24] },
  seed: { ...STOCHASTIC, yaw: 0.5, look: [0, -4.4, 0], tall: 39, head: [0, 0.14, 0.02], gem: 0.06 },
  swarm: STOCHASTIC,
  lurker: { ...STOCHASTIC, yaw: 1.15, look: [7, -4.6, 0], tall: 42.5, head: [0, 0.02, 0], gem: 0.88 },
  prior: { ...STOCHASTIC, yaw: 0.14, look: [0, -4.6, 0], tall: 43, head: [0, 0.06, 0], gem: 0.92 },
};
export const FACTION_INDEX = { analyticals: 0, numerics: 1, agents: 2, stochastics: 3 } as const;
