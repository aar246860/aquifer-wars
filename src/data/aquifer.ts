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

/** Share of a full load that a trip brings home. */
export const yieldAt = (head: number): number =>
  head >= AQUIFER.fullYield ? 1 : AQUIFER.minYield + (1 - AQUIFER.minYield) * (Math.max(0, head) / AQUIFER.fullYield);
