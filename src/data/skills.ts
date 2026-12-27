/** Thrown into the air: seconds, the factor on whatever hits it up there, and tiles it lands away, light and heavy. */
export const AIRBORNE = { time: 1, bonus: 1.5, reach: [1.3, 0.6] } as const;

/** The crack of the drill rig: tiles per second along the ground, and the seconds in which the ground swells before it breaks. */
export const KARST = { speed: 14, swell: 0.45 } as const;

/** Mark of the graph node: seconds that it lasts, seconds from the end of its bearer to the discharge, how many that hits, how many of them carry the mark on, how often it can be handed on, and tiles around the click in which somebody is found. */
export const GRAPH = { lasts: 8, delay: 0.18, links: 4, heirs: 2, depth: 3, grab: 1.5 } as const;

/**
 * Rise and ebb of the lag machine: seconds of warning, tiles and seconds of the push, seconds until the water comes back, tiles beyond the
 * circle from which it still takes somebody along, seconds of the way in, tiles of the clash in the middle, damage more for every other one in it, and how many of them count.
 */
export const TIDE = { warn: 0.4, push: 1.2, pushTime: 0.3, lag: 1, grab: 0.9, pull: 0.4, clash: 1.7, perHead: 1.5, most: 7 } as const;

/**
 * Stream of the splitter: seconds in which only the paths show, seconds and tiles of each stretch, half its width in tiles, how far the arms turn
 * away at each fork (radians, least and most), the chance of one more fork, tiles around every end that bursts, its share of the damage, seconds that the bed stays wet.
 */
export const BRAID = { warn: 0.55, step: 0.2, reach: [3, 2.7, 2.3, 1.7], width: 0.5, turn: [[0.24, 0.42], [0.16, 0.34], [0.14, 0.28]], rare: 0.15, tip: 0.95, share: 0.6, dry: 1.1 } as const;

/** Share of what hits a boundary wall that its mirror image sends back to the one who fired. */
export const REFLECT = 0.4;
