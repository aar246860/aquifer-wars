/**
 * What a match can play by besides the standard rules. All of it is declared here and hangs on `SimOptions.rules`;
 * without that object the simulation runs exactly as it always has.
 */
export interface MatchRuleset {
  /** Seconds before the barrier between the sides comes down. 0 or left out: no ceasefire. */
  ceasefire?: number;
  /** Everything unlocked, a full account, and quicker work. */
  turbo?: boolean;
  /** Side of every player. Left out: everybody for themselves. */
  teams?: readonly number[];
  /** Most bandwidth a player can have; left out: the usual one. */
  bandwidth?: number;
}

/** What the turbo rules change. Factors above 1 are quicker. */
export const TURBO = {
  data: 1200, compute: 600,
  workers: 8,
  /** Bandwidth on top of what the buildings give. */
  bandwidth: 20,
  build: 2, train: 1.8, research: 2, cooldown: 1.8, charge: 2, mine: 1.6,
} as const;

/** Factors of a match by the standard rules. */
export const USUAL = { bandwidth: 0, build: 1, train: 1, research: 1, cooldown: 1, charge: 1, mine: 1 } as const;

/** Seconds a ceasefire can last, as the menu offers them. */
export const CEASEFIRES = [0, 300, 480] as const;
export type Ceasefire = (typeof CEASEFIRES)[number];

/** Most bandwidth each of four players can have: fewer bodies than in a duel, so that four late armies still fit one field. */
export const CROWD_BANDWIDTH = 44;
/** Most bandwidth in a duel with the long ceasefire: eight minutes would fill the usual 60 long before the barrier falls. */
export const LONG_TRUCE_BANDWIDTH = 76;
/** Most bandwidth by the number of players and the length of the ceasefire; undefined: the usual one. */
export const bandwidthFor = (players: number, ceasefire = 0): number | undefined => (players > 2 ? CROWD_BANDWIDTH : ceasefire >= 480 ? LONG_TRUCE_BANDWIDTH : undefined);
/** Seconds in which one of four can finish a new hall after losing the last one, by the usual pace of building. Without workers there is nothing to wait for. */
export const REBUILD = 90;
/** What is left of a fallen side goes down at this many pieces per tick. */
export const COLLAPSE_PER_TICK = 2;
