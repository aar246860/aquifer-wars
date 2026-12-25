export const TICK_RATE = 24;
export const DT = 1 / TICK_RATE;
export const TILE = 32;
export const MAP_W = 64;
export const MAP_H = 48;
export const WORLD_W = MAP_W * TILE;
export const WORLD_H = MAP_H * TILE;

/**
 * The unit tables give speeds such as 2.6 without a unit. One speed point is 1.5 tiles per second:
 * a 2.6 unit then crosses the map corner to corner inside 500 ticks, which the pathing gate requires.
 */
export const SPEED_TILES_PER_POINT = 1.5;

export const secs = (s: number): number => Math.round(s * TICK_RATE);
export const speedPerTick = (points: number): number => (points * SPEED_TILES_PER_POINT * TILE) / TICK_RATE;

export const Terrain = { GRAVEL: 0, CLAY: 1, FAULT: 2, ROCK: 3, WATER: 4, BRIDGE: 5 } as const;
export type TerrainId = (typeof Terrain)[keyof typeof Terrain];
