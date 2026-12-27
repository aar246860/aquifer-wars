import { BUILDINGS, type BuildingType } from '../../data';
import { TILE } from '../../engine/constants';
import { BOX } from './kit';

/**
 * When something falls into its place while a building goes up, as shares of the work done. What is seen and what is heard both keep
 * to this, so they cannot drift apart. The last step has always been taken before the work is done.
 */
export interface Beats { at: readonly number[]; /** Seconds from there until it arrives. */ lag: number }

/** Pairs of plates from the outside in: from which share of the reach to which, and how many. */
export const bandsOf = (w: number): readonly (readonly [number, number, number])[] => (w < 80 ? [[0.45, 1, 4], [0, 0.45, 2]] : [[0.66, 1, w > 100 ? 12 : 8], [0.32, 0.66, 8], [0, 0.32, w > 100 ? 4 : 2]]);
/** Cells the space of a building is divided into. */
export const cellsOf = (type: BuildingType, size: number, least: number): readonly [number, number] => { const b = BOX[type]; return [Math.max(least, Math.round((b.x1 - b.x0) / size)), Math.max(least, Math.round((b.y1 - b.y0) / size))]; };
export const cellOf = (w: number): number => (w < 80 ? 31 : 27);
/** Steps in which the noise is taken away, and the share of the work at which one begins. */
export const EPOCHS = 10;
export const epochAt = (epoch: number): number => 0.03 + (0.81 * epoch) / EPOCHS;

const row = (n: number, from: number, span: number): number[] => Array.from({ length: n }, (_, i) => from + (span * i) / n);
const known = new Map<BuildingType, Beats>();
export function beats(type: BuildingType): Beats {
  let b = known.get(type);
  if (b) return b;
  const { faction, w } = BUILDINGS[type], [nx, ny] = cellsOf(type, cellOf(w * TILE), 2);
  if (faction === 'analyticals') b = { at: row(bandsOf(w * TILE).reduce((n, x) => n + x[2] / 2, 0), 0.21, 0.59), lag: w < 3 ? 0.95 : 1.31 };
  else if (faction === 'numerics') b = { at: row(nx * ny, 0.225, 0.595), lag: 0.36 };
  else if (faction === 'agents') b = { at: Array.from({ length: EPOCHS }, (_, i) => epochAt(i + 1)), lag: 0.05 };
  else b = { at: row(nx * ny, 0.24, 0.6), lag: 0.1 };
  known.set(type, b);
  return b;
}
