/** Thrown into the air: seconds, the factor on whatever hits it up there, and tiles it lands away, light and heavy. */
export const AIRBORNE = { time: 1, bonus: 1.5, reach: [1.3, 0.6] } as const;

/** The crack of the drill rig: tiles per second along the ground, and the seconds in which the ground swells before it breaks. */
export const KARST = { speed: 14, swell: 0.45 } as const;

/** Mark of the graph node: seconds that it lasts, seconds from the end of its bearer to the discharge, how many that hits, how many of them carry the mark on, how often it can be handed on, and tiles around the click in which somebody is found. */
export const GRAPH = { lasts: 8, delay: 0.18, links: 4, heirs: 2, depth: 3, grab: 1.5 } as const;

/** Share of what hits a boundary wall that its mirror image sends back to the one who fired. */
export const REFLECT = 0.4;
