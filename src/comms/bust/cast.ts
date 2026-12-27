import type { FactionId, UnitType } from '../../data';
import type { CommsView, Rank } from '../machine';

type V3 = readonly [number, number, number];
/** Every unit has a head of its own, and so have the four headquarters, under the name of their hall. */
export type BustId = UnitType | 'axiom' | 'command' | 'datalake' | 'prior';
/** Who speaks for a rank when no unit is named: worker, line, tactical, command. */
export const BUST_OF: Record<FactionId, Record<Rank, BustId>> = {
  analyticals: { worker: 'probe', line: 'theis', tactical: 'mirror', command: 'axiom' },
  numerics: { worker: 'rover', line: 'upwind', tactical: 'mesh', command: 'command' },
  agents: { worker: 'crawler', line: 'blackbox', tactical: 'pinn', command: 'datalake' },
  stochastics: { worker: 'seed', line: 'swarm', tactical: 'lurker', command: 'prior' },
};
/** Everybody of a faction who can come on the line. */
export const SQUAD: Record<FactionId, readonly BustId[]> = {
  analyticals: ['probe', 'theis', 'mirror', 'tide', 'axiom'],
  numerics: ['rover', 'upwind', 'mesh', 'karst', 'command'],
  agents: ['crawler', 'blackbox', 'pinn', 'graph', 'datalake'],
  stochastics: ['seed', 'swarm', 'lurker', 'braid', 'prior'],
};
/** What a figure is lit by. Its colours and its shape come from its painting. */
export interface Role {
  faction: FactionId;
  /** Where the main light comes from, seen by the camera, and the colour that its shadows take on. */
  key: V3; shade: V3;
  /** Hard light on the edge that is turned away, and bounce light from below. */
  rim: V3; bounce: V3;
  glow: V3; ink: V3;
  hall: { deep: V3; haze: V3; light: V3; seed: number };
}
const at = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

/** The largest picture anybody asks for: four times the frame of the console. */
export const LARGEST = { w: 464, h: 496 } as const;

const LIGHT: Record<FactionId, Role> = {
  analyticals: { faction: 'analyticals', key: at(0.75, 0.6, 0.6), shade: [0.62, 0.86, 1], rim: [0.25, 1.5, 1.75], bounce: [0.02, 0.09, 0.11], glow: [0.1, 0.82, 1], ink: [0.36, 0.95, 0.9], hall: { deep: [0.006, 0.02, 0.027], haze: [0.03, 0.1, 0.12], light: [0.12, 0.5, 0.58], seed: 3 } },
  numerics: { faction: 'numerics', key: at(0.6, 0.75, 0.6), shade: [0.8, 0.86, 1], rim: [1.7, 0.72, 0.2], bounce: [0.42, 0.13, 0.02], glow: [1, 0.5, 0.12], ink: [1, 0.66, 0.3], hall: { deep: [0.017, 0.012, 0.01], haze: [0.09, 0.05, 0.03], light: [0.9, 0.34, 0.07], seed: 8 } },
  agents: { faction: 'agents', key: at(0.5, 0.85, 0.5), shade: [0.7, 0.95, 0.95], rim: [0.3, 1.5, 0.95], bounce: [0.01, 0.07, 0.045], glow: [0.2, 1, 0.55], ink: [0.77, 1, 0.32], hall: { deep: [0.006, 0.015, 0.014], haze: [0.025, 0.07, 0.06], light: [0.08, 0.5, 0.33], seed: 14 } },
  stochastics: { faction: 'stochastics', key: at(0.65, 0.75, 0.55), shade: [0.8, 0.8, 1], rim: [1.05, 0.55, 1.9], bounce: [0.09, 0.03, 0.15], glow: [0.62, 0.3, 1], ink: [0.74, 0.55, 1], hall: { deep: [0.013, 0.01, 0.024], haze: [0.06, 0.04, 0.1], light: [0.38, 0.17, 0.72], seed: 21 } },
};
export const FACTIONS = Object.keys(SQUAD) as FactionId[];
export const CAST = Object.fromEntries(FACTIONS.flatMap((f) => SQUAD[f].map((id) => [id, LIGHT[f]]))) as Record<BustId, Role>;
export const FACTION_INDEX = { analyticals: 0, numerics: 1, agents: 2, stochastics: 3 } as const;

/** Whose head is on the line: that of the unit itself; buildings are answered for by the headquarters. */
export const bustFor = (v: Pick<CommsView, 'faction' | 'rank' | 'subject'>): BustId => SQUAD[v.faction].find((id) => id === v.subject) ?? BUST_OF[v.faction][v.rank];
