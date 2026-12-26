/** Thrown into the air: seconds, the factor on whatever hits it up there, and tiles it lands away, light and heavy. */
export const AIRBORNE = { time: 1, bonus: 1.5, reach: [1.3, 0.6] } as const;

/** The crack of the drill rig: tiles per second along the ground, and the seconds in which the ground swells before it breaks. */
export const KARST = { speed: 14, swell: 0.45 } as const;
