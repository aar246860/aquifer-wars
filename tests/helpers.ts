import { Sim } from '../src/engine/sim';
import type { SimEvent, Unit } from '../src/engine/types';
import { TILE } from '../src/engine/constants';

export const at = (t: number): number => (t + 0.5) * TILE;

export function run(sim: Sim, ticks: number, each?: (events: SimEvent[]) => void): void {
  for (let i = 0; i < ticks; i++) {
    sim.step();
    each?.(sim.events);
  }
}

/** Steps until the condition holds; throws instead of passing silently when it never does. */
export function runUntil(sim: Sim, done: () => boolean, limit: number, what: string): number {
  const start = sim.tick;
  while (!done()) {
    if (sim.tick - start >= limit) throw new Error(`timed out after ${limit} ticks: ${what}`);
    sim.step();
  }
  return sim.tick - start;
}

/** Empty map with one far-off building each, so the match does not end at once. */
export function arena(seed = 1): Sim {
  const sim = new Sim({ seed, empty: true });
  sim.spawnBuilding(0, 'boundary', 0, 0, true);
  sim.spawnBuilding(1, 'server', 62, 46, true);
  return sim;
}

/** Smallest centre distance between two units, as a share of their combined radii. */
export function tightestPair(units: Unit[]): number {
  let min = Infinity;
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i], b = units[j];
      min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y) / (a.r + b.r));
    }
  }
  return min;
}
