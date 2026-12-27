import type { Blueprint, Ellipse, Rect } from '../mapData';
import { cos, sin } from '../../engine/exact';

/** Main base and lower-left natural. Every map has the same ones, so an opening works everywhere. */
export const HOME = {
  rocks: [
    // walls around the main base: exits east (y 9-13) and south (x 5-11)
    [20, 0, 2, 9], [20, 14, 2, 7], [12, 19, 8, 2], [0, 19, 5, 2],
    // spurs that break up the straight ridges
    [19, 3, 1, 3], [22, 5, 1, 2], [22, 16, 1, 3], [15, 21, 3, 1], [1, 21, 2, 1],
  ] as Rect[],
  wells: [
    // main
    [3, 4], [2, 6], [2, 8], [2, 10], [3, 12], [6, 3], [9, 2], [12, 3],
    // lower-left natural
    [3, 34], [2, 36], [2, 38], [2, 40], [3, 42], [6, 43],
  ] as [number, number][],
  nodes: [[15, 5], [10, 43]] as [number, number][],
  /** Soft ground under the southern wells of the natural: overpumping there makes it subside. */
  lens: [4.5, 42.5, 3, 2.5] as Ellipse,
};

/** Outer lip of the lower-left natural. */
export const LIP: Rect[] = [[16, 31, 6, 2], [21, 33, 2, 5], [18, 30, 2, 1], [23, 35, 1, 2]];

/** A tilted ellipse around the map centre; `dx`, `dy` in tiles from there. */
export const tilted = (angle: number, rx: number, ry: number) => {
  const c = cos(angle), s = sin(angle);
  return (dx: number, dy: number): boolean => ((dx * c + dy * s) / rx) ** 2 + ((-dx * s + dy * c) / ry) ** 2 < 1;
};

export const STANDARD: Blueprint = {
  rocks: [
    ...HOME.rocks, ...LIP,
    // midfield cover
    [27, 12, 4, 2], [30, 14, 1, 2], [25, 25, 2, 3], [31, 4, 2, 4], [33, 5, 1, 2],
  ],
  // The first lenses cover the base exits.
  clay: [[21.5, 11.5, 5.6, 4.4], [27.5, 10, 5, 2.4], [8, 20.5, 5.6, 4.6], [18, 40.5, 4.8, 4.2], [13, 23.5, 3.5, 2.2], HOME.lens],
  fault: tilted(-0.5, 12.5, 6.5),
  wells: HOME.wells,
  rich: [[31, 20], [28, 21], [34, 21]],
  nodes: [...HOME.nodes, [31, 23]],
  sweep: [[30, 22], [12, 24], [50, 22], [26, 4], [36, 42], [4, 16], [58, 30]],
};
