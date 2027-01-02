import type { MapId } from '../map/mapData';

/**
 * Ground water of the `pde2d` mode in SI units. The numbers are of the size textbooks give for a shallow semi-confined aquifer; within
 * that range they were chosen so that a match of ten to twenty minutes shows cones of depression that grow, meet and recover.
 * They describe no real site.
 */
export const HYDRO = {
  /** Side of a tile, m: the map is 2000 m by 1500 m. */
  cell: 31.25,
  /** Real time that passes in one second of the match, d. One second is one hour. */
  dayPerSecond: 1 / 24,
  /** Head at rest, also the level of the river and of the aquifer around the map, m above the bottom of the wells' screens. */
  rest: 40,
  /**
   * Drawdown inside a well at which its pump runs dry, m. The gauge of a well counts it down from 100 to 0.
   * Chosen so that a match brings home as much data as under the standard rules: at 20 the wells hardly ever ran low, and cheap armies won.
   */
  available: 16,
  /** m */
  wellRadius: 0.25,
  /** What one worker draws while it works at a well, m3/d. */
  pumping: 1200,
  /** Transmissivity, m2/d. */
  T: { gravel: 300, clay: 60, rock: 3, damage: 600, core: 0.3 },
  /** Storage coefficient of the aquifer itself. */
  S: 0.008,
  /** Leakance of the river bed, 1/d. */
  riverbed: 0.2,
  /** The aquifer goes on beyond the map; this far out it is at rest, m. */
  rimDistance: 400,
  clay: {
    /** Skeletal storage of the clay layers, elastic and virgin. */
    elastic: 0.002, virgin: 0.03,
    /** Drawdown the clay has already been through, m. */
    preloaded: 4,
  },
  /** Compaction from which on the ground slows everybody down, m. It does not come back. */
  sunken: 0.08,
  /** Relaxation time of the flux, d. 0 is Darcy's law; `?tau=` in hours sets another one. Bursts shorter than that then ring on cells of this size. */
  tauQ: 0,
} as const;

/** A fault: a tight core along a straight line through the middle of the map, within the broken rock that the map shows. */
export interface FaultTrace { /** Direction, rad, and half its length, tiles. */ angle: number; reach: number }
export const FAULT_TRACES: Record<MapId, readonly FaultTrace[]> = {
  standard: [{ angle: -0.5, reach: 12.5 }],
  river: [],
  // Runs a little askew within its belt, clear of the wells there.
  fault: [{ angle: 0.45, reach: 17.5 }, { angle: -0.5, reach: 13 }],
  basin: [{ angle: 0.64, reach: 20 }, { angle: -0.64, reach: 20 }],
};
/** Half the width of a core, tiles: just enough for a line of cells without a gap. */
export const CORE_HALF_WIDTH = 0.71;
