/**
 * The corridor: one lane from west to east, the same for both sides after half a turn round its middle.
 * Lengths are px of the world. Nothing in here asks the simulation of the standard game.
 */
export const W = 2048, H = 1536;
export const CX = W / 2, CY = 800;
/** Where units may stand, west and east. */
export const WEST = 96, EAST = W - WEST;

/** Steps of the simulation in a second. */
export const HZ = 60, STEP = 1 / HZ;

const bell = (d: number, flat: number, soft: number): number => { const a = Math.max(0, Math.abs(d) - flat) / soft; return a >= 1 ? 0 : (1 - a * a) ** 2; };
/** The well altars lie in bays beside the lane, each nearer to one side. */
export const ALTARS = [{ x: CX - 200, y: CY - 206 }, { x: CX + 200, y: CY + 206 }] as const;
export const ALTAR_R = 46;

/** How far the lane reaches from its middle line to the north at `x`; to the south it is the same at the mirrored place. */
export function reach(x: number): number {
  const ends = 34 * bell(x - 150, 90, 150) + 34 * bell(x - (W - 150), 90, 150);
  return 146 + 13 * Math.sin(x * 0.0123 + 0.6) + ends + 118 * bell(x - ALTARS[0].x, 52, 74);
}
export const northOf = (x: number): number => CY - reach(x);
export const southOf = (x: number): number => CY + reach(W - x);

export const TEAMS = 2, SIDE = 3, HEROES = TEAMS * SIDE;
/** Most small ones of a side on the field at a time. */
export const CROWD = 8;
/** Places in the list of units: heroes, then the small ones, then towers and cores. A bit mask over all of them fits into one number. */
export const MINION0 = HEROES, STONE0 = MINION0 + TEAMS * CROWD, UNITS = STONE0 + 6;

/** Core, inner and outer tower of the west; the east has them half a turn further. */
export const STONES = [{ x: 178, y: CY, r: 46 }, { x: 426, y: CY + 34, r: 34 }, { x: 694, y: CY - 40, r: 34 }] as const;
export const stoneAt = (team: number, i: number): { x: number; y: number; r: number } => { const s = STONES[i]; return team === 0 ? s : { x: W - s.x, y: 2 * CY - s.y, r: s.r }; };
/** Where heroes come back. */
export const homeX = (team: number): number => (team === 0 ? 128 : W - 128);
/** East for the west side, west for the other. */
export const ahead = (team: number): number => (team === 0 ? 1 : -1);

/** Length of a way. `Math.hypot` takes any number of values and leaves garbage behind. */
export const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);
