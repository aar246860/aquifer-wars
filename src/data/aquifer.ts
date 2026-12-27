/**
 * Head of the observation wells, 0-100, and what follows from it.
 *
 *   dh_i/dt = recharge - sum over all pumping workers j of  pumping / (1 + d_ij / spacing)
 *
 * The specification leaves the pumping rate open. The head has no resting point between full and empty, so the
 * result is very sensitive to it: 1.0 never shows, 2.0 dries out every field. At 1.4 one worker alone never lowers
 * the head (it draws less than the recharge); eleven workers on one field bring it below 50 in about three minutes.
 */
export const AQUIFER = {
  full: 100,
  /** per second */
  recharge: 2,
  pumping: 1.4,
  /** tiles: wells further apart do not interfere */
  influence: 6,
  /** tiles: distance at which the influence has halved (R0) */
  spacing: 2.5,
  /** Wells within this many tiles of a river recharge faster. */
  riverReach: 4,
  riverFactor: 2.5,
  /** Full yield from this head upwards, then linearly down to `minYield` at zero. */
  fullYield: 50,
  minYield: 0.5,
} as const;

/** Overpumping a well that touches clay makes the ground around it give way. */
export const SUBSIDENCE = {
  /** Head below which the ground gives way. */
  below: 30,
  /** The head has to climb back to this before it can happen again. */
  rearm: 35,
  /** tiles */
  radius: 3,
  /** seconds */
  duration: 8,
  speedFactor: 0.6,
} as const;

/**
 * Before the ground gives way it cracks (Nardean et al. 2021): seconds between the first crack and the collapse, tiles that fall in,
 * the damage, seconds that somebody sits in the pit, and seconds of the way down.
 *
 * Besides the wells on clay, the clay at the gate of a base hollows out once `dry` of its wells within `reach` tiles are below
 * SUBSIDENCE.below. It then cracks under a crowd: `tread` units that march or fight side by side, at most once in `every` seconds for each base.
 */
export const FISSURE = { warn: 3, radius: 2.4, damage: 26, pit: 1.4, fall: 0.25, climb: 0.45, dry: 3, reach: 18, tread: 4, every: 14 } as const;

/**
 * Backwater of the river (Klammler et al. 2024): seconds until the first one and between two, seconds in which only the river shines,
 * tiles per second of the crest, tiles of high water behind it, tiles beyond the bank that it covers, damage once per flood, seconds and
 * tiles that it carries somebody along, and the head that the wells on the bank get back.
 */
export const FLOOD = { first: 100, every: 70, warn: 5, speed: 11, length: 34, spill: 0.9, damage: 20, carry: 0.5, throw: 2.6, refill: 45 } as const;

/** Share of a full load that a trip brings home. */
export const yieldAt = (head: number): number =>
  head >= AQUIFER.fullYield ? 1 : AQUIFER.minYield + (1 - AQUIFER.minYield) * (Math.max(0, head) / AQUIFER.fullYield);
