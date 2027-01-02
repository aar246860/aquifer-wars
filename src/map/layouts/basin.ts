import type { Blueprint, Rect } from '../mapData';
import { HOME, tilted } from './standard';

const upward = tilted(0.64, 21, 3.1), downward = tilted(-0.64, 21, 3.1);

/**
 * The wide basin for four: one quarter is drawn, the other three are its reflections. Each quarter holds a main base, a natural on the
 * rim and a third site towards the middle; the four richest wells lie in the middle, where two faults cross.
 */
export const BASIN: Blueprint = {
  size: [80, 60],
  quarters: true,
  rocks: [
    ...HOME.rocks as Rect[],
    // the naturals of two neighbours on the rim stand back to back
    [39, 0, 1, 9], [37, 8, 2, 1],
    // ridge below the natural: in from the west and from the east
    [28, 12, 6, 2],
    // cover along the lines between the quarters
    [38, 15, 2, 3], [15, 28, 6, 2], [2, 28, 3, 2],
    // midfield
    [24, 17, 2, 3], [12, 24, 3, 2], [22, 25, 2, 2], [34, 20, 2, 2],
  ],
  // The first two cover the exits of the base; the others lie across the lines between the quarters.
  clay: [[21.5, 11.5, 5, 4], [8, 20.5, 5, 4], [40, 12.5, 3.2, 4], [9.5, 30, 6, 2.6], [27, 30, 5, 3]],
  fault: (dx, dy) => upward(dx, dy) || downward(dx, dy),
  wells: [
    // main
    ...HOME.wells.slice(0, 8),
    // natural
    [26, 1], [29, 1], [32, 1], [23, 3], [23, 6],
    // third
    [29, 27], [32, 27],
  ],
  rich: [[36, 27], [35, 1]],
  nodes: [[15, 5], [36, 4], [24, 22], [39, 29]],
  halls: [[29, 5], [28, 21]],
  sweep: [[39, 28], [39, 11], [39, 46], [10, 26], [68, 26], [10, 33], [68, 33], [26, 25], [53, 25], [26, 34], [53, 34]],
};
