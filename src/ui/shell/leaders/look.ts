import type { FactionId } from '../../../data';

/** Where the face is on each plate (0 to 1), the colour of what glows there, and which way things in its air move. */
export const LOOK: Record<FactionId, { face: [number, number]; tone: [number, number, number]; rise: [number, number] }> = {
  analyticals: { face: [0.46, 0.316], tone: [1, 0.82, 0.45], rise: [0.35, -0.6] },
  numerics: { face: [0.5, 0.3], tone: [1, 0.5, 0.14], rise: [0.5, -2.2] },
  agents: { face: [0.43, 0.336], tone: [0.36, 1, 0.47], rise: [-1.4, -0.4] },
  stochastics: { face: [0.48, 0.326], tone: [0.76, 0.52, 1], rise: [0.2, -0.9] },
};
