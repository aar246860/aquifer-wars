import type { FactionId } from '../../../data';

/** Where the face is on each plate (0 to 1), for tall headgear also where its crown is, the colour of what glows there, and which way things in its air move. */
export const LOOK: Record<FactionId, { face: [number, number]; crown?: number; tone: [number, number, number]; rise: [number, number] }> = {
  analyticals: { face: [0.45, 0.43], crown: 0.045, tone: [0.45, 0.92, 1], rise: [0.35, -0.6] },
  numerics: { face: [0.49, 0.36], crown: 0.047, tone: [1, 0.5, 0.14], rise: [0.5, -2.2] },
  agents: { face: [0.46, 0.35], tone: [0.36, 1, 0.47], rise: [-1.4, -0.4] },
  stochastics: { face: [0.5, 0.31], tone: [0.76, 0.52, 1], rise: [0.2, -0.9] },
};
