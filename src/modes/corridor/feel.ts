/**
 * What the corridor feels like, in one place, read while the match runs. The match itself is played with the values below;
 * only the strip for trying things out (`?debug&corridor`) writes into it.
 */
export const USUAL = {
  /** Bodies that lean, coil and stretch; share of the damping they normally have. */
  motion: true, damp: 1,
  /** Most frames for which a blow holds the two whom it concerns; 0 and off are the same. */
  stop: true, frames: 4,
  /** Shaking of the view, share of the normal strength. */
  shake: true, trauma: 1,
  /** An order that cannot be carried out yet is kept for so many ms. */
  buffer: true, keep: 120,
  /** Trails and sparks, share of the normal number. */
  trails: true, density: 1,
  /** Legs with weight. */
  legs: true,
};
export type Feel = typeof USUAL;
export const FEEL: Feel = { ...USUAL };
