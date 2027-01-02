import { MAP_H, MAP_W, Terrain, type TerrainId } from '../engine/constants';
import { BASIN } from './layouts/basin';
import { FAULT } from './layouts/fault';
import { RIVER } from './layouts/river';
import { STANDARD } from './layouts/standard';

export type MapId = 'standard' | 'river' | 'fault' | 'basin';

export interface ResourceSpot {
  res: 'data' | 'compute';
  tx: number; ty: number; w: number; h: number;
  rich: boolean;
}

export type Rect = [x: number, y: number, w: number, h: number];
/** Centre and radii, in tiles. */
export type Ellipse = [cx: number, cy: number, rx: number, ry: number];
type Spot = { tx: number; ty: number };

/** Only one half of a map is authored; the other half is its point reflection, so both sides are equal. */
export interface Blueprint {
  /** Tiles; left out: the usual size. */
  size?: [w: number, h: number];
  /** A quarter is authored instead of a half: reflected to the other side, downwards, and both. */
  quarters?: true;
  rocks: Rect[];
  clay: Ellipse[];
  /** Zones given in tiles from the map centre. They have to be their own reflection. */
  fault?: (dx: number, dy: number) => boolean;
  water?: (dx: number, dy: number) => boolean;
  bridges?: Rect[];
  wells: [number, number][];
  rich: [number, number][];
  nodes: [number, number][];
  /** Hall origins that suit an expansion, where they are not the usual ones. */
  halls?: [number, number][];
  /** Where an army looks for the last hidden buildings; covers both halves. */
  sweep: [number, number][];
}

export interface MapLayout {
  id: MapId;
  /** Size in tiles. */
  w: number; h: number;
  terrain: Uint8Array;
  resources: ResourceSpot[];
  bridges: Rect[];
  /** Soft ground, both halves. */
  clay: Ellipse[];
  /** Hall origin (top-left tile) per player: upper left, lower right, and with four of them upper right and lower left. */
  starts: Spot[];
  /** Hall origins that suit an expansion. */
  naturals: Spot[];
  sweep: Spot[];
}

const BLUEPRINTS: Record<MapId, Blueprint> = { standard: STANDARD, river: RIVER, fault: FAULT, basin: BASIN };

export function createLayout(id: MapId = 'standard'): MapLayout {
  const { size: [W, H] = [MAP_W, MAP_H], quarters, rocks, clay, fault, water, bridges = [], wells, rich, nodes, halls, sweep } = BLUEPRINTS[id];
  const terrain = new Uint8Array(W * H);
  /** All places of a rectangle: itself, its point reflection, and of a quarter the other two as well. */
  const all = ([x, y, w, h]: Rect): Rect[] => {
    const mx = W - x - w, my = H - y - h;
    return quarters ? [[x, y, w, h], [mx, my, w, h], [mx, y, w, h], [x, my, w, h]] : [[x, y, w, h], [mx, my, w, h]];
  };
  const soft = (x: number, y: number): boolean => clay.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1);
  const paint = (rects: Rect[], t: TerrainId): void => {
    for (const [x, y, w, h] of rects) for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) terrain[ty * W + tx] = t;
  };
  const zone = (inside: ((dx: number, dy: number) => boolean) | undefined, t: TerrainId): void => {
    if (!inside) return;
    for (let i = 0; i < terrain.length; i++) if (inside((i % W) + 0.5 - W / 2, Math.floor(i / W) + 0.5 - H / 2)) terrain[i] = t;
  };
  const both = (rects: Rect[]): Rect[] => rects.flatMap(all);

  for (let i = 0; i < terrain.length; i++) {
    const x = (i % W) + 0.5, y = Math.floor(i / W) + 0.5;
    if (soft(x, y) || soft(W - x, H - y) || (quarters && (soft(W - x, y) || soft(x, H - y)))) terrain[i] = Terrain.CLAY;
  }
  zone(fault, Terrain.FAULT);
  paint(both(rocks), Terrain.ROCK);
  zone(water, Terrain.WATER);
  paint(both(bridges), Terrain.BRIDGE);

  const resources: ResourceSpot[] = [];
  const add = (res: 'data' | 'compute', x: number, y: number, w: number, h: number, isRich: boolean): void => {
    all([x, y, w, h]).forEach(([tx, ty], i, list) => { if (list.findIndex((o) => o[0] === tx && o[1] === ty) === i) resources.push({ res, tx, ty, w, h, rich: isRich }); });
  };
  for (const [x, y] of wells) add('data', x, y, 2, 1, false);
  for (const [x, y] of rich) add('data', x, y, 2, 1, true);
  for (const [x, y] of nodes) add('compute', x, y, 2, 2, false);

  const hall = ([x, y]: readonly [number, number]): Spot[] => all([x, y, 4, 3]).map(([tx, ty]) => ({ tx, ty }));
  return {
    id, w: W, h: H, terrain, resources, bridges: both(bridges), clay: clay.flatMap(([cx, cy, rx, ry]) => all([cx, cy, 0, 0]).filter(([x, y], i, list) => list.findIndex((o) => o[0] === x && o[1] === y) === i).map(([x, y]): Ellipse => [x, y, rx, ry])),
    starts: hall([8, 8]), naturals: (halls ?? [[8, 37]] as [number, number][]).flatMap(hall),
    sweep: sweep.map(([tx, ty]) => ({ tx, ty })),
  };
}
