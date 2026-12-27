import type { Blueprint } from '../mapData';
import { HOME, LIP } from './standard';
import { sin } from '../../engine/exact';

export const HALF_WIDTH = 2.1;
/** Centre line of the channel, in tiles from the map centre. Odd, so the river is its own reflection. */
export const BENDS = { swing: 3.4, turn: 0.17 } as const;
export const channel = (dy: number): number => BENDS.swing * sin(dy * BENDS.turn);

/** A river from the northern to the southern edge, crossed by two bridges. Its banks hold the wells worth fighting for. */
export const RIVER: Blueprint = {
  rocks: [
    ...HOME.rocks, ...LIP,
    // cover on the way to the bridge and behind the bank
    [25, 16, 2, 2], [22, 26, 2, 2], [26, 2, 2, 3], [27, 5, 1, 1],
  ],
  clay: [[21.5, 11.5, 5.6, 4.4], [8, 20.5, 5.6, 4.6], [18, 40.5, 4.8, 4.2], [13, 23.5, 3.5, 2.2], HOME.lens, [27, 41, 3.4, 3]],
  water: (dx, dy) => Math.abs(dx - channel(dy)) < HALF_WIDTH,
  bridges: [[26, 10, 7, 4]],
  wells: [...HOME.wells, [24, 18], [27, 30]],
  rich: [[26, 20], [26, 23], [27, 26]],
  nodes: [...HOME.nodes, [21, 22]],
  sweep: [[24, 22], [38, 22], [12, 24], [50, 22], [24, 6], [38, 40], [26, 44], [36, 3], [4, 16], [58, 30]],
};
