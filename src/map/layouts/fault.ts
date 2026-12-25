import type { Blueprint } from '../mapData';
import { HOME, tilted } from './standard';

const belt = tilted(0.62, 17.5, 7), heart = tilted(-0.5, 13, 8);

/**
 * The straight way between the bases runs through broken rock, where analytic shields hold only 70 %. Two mesas
 * walled in by rock flank it; the detours past them, along the map edges, are longer but stay on sound ground.
 */
export const FAULT: Blueprint = {
  rocks: [
    ...HOME.rocks,
    // lower-left mesa, open to the west and to the north-east
    [17, 29, 7, 2], [27, 31, 4, 2], [30, 33, 2, 4], [18, 38, 9, 2], [26, 37, 5, 2], [16, 30, 2, 2], [17, 37, 2, 2],
    // cover inside the belt
    [25, 15, 2, 2], [24, 24, 2, 2],
  ],
  clay: [[21.5, 11.5, 4.4, 4], [8, 20.5, 5.6, 4.6], [13, 23.5, 3.5, 2.2], [15.5, 42.5, 4, 3], HOME.lens, [24.5, 35.5, 3.4, 2.2]],
  fault: (dx, dy) => belt(dx, dy) || heart(dx, dy),
  wells: HOME.wells,
  rich: [[31, 20], [28, 21], [34, 21], [25, 18], [23, 35]],
  nodes: [...HOME.nodes, [31, 23]],
  sweep: [[30, 22], [24, 34], [38, 12], [12, 24], [50, 22], [26, 4], [36, 42], [4, 16], [58, 30]],
};
