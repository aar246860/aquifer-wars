import { MAP_H, MAP_W, Terrain, type TerrainId } from '../engine/constants';
import { FAULT } from './layouts/fault';
import { RIVER } from './layouts/river';
import { STANDARD } from './layouts/standard';

export type MapId = 'standard' | 'river' | 'fault';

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
  rocks: Rect[];
  clay: Ellipse[];
  /** Zones given in tiles from the map centre. They have to be their own point reflection. */
  fault?: (dx: number, dy: number) => boolean;
  water?: (dx: number, dy: number) => boolean;
  bridges?: Rect[];
  wells: [number, number][];
  rich: [number, number][];
  nodes: [number, number][];
  /** Where an army looks for the last hidden buildings; covers both halves. */
  sweep: [number, number][];
}

export interface MapLayout {
  id: MapId;
  terrain: Uint8Array;
  resources: ResourceSpot[];
  bridges: Rect[];
  /** Soft ground, both halves. */
  clay: Ellipse[];
  /** Hall origin (top-left tile) per player. */
  starts: [Spot, Spot];
  /** Hall origins that suit an expansion. */
  naturals: Spot[];
  sweep: Spot[];
}

const BLUEPRINTS: Record<MapId, Blueprint> = { standard: STANDARD, river: RIVER, fault: FAULT };

const mirrorRect = ([x, y, w, h]: Rect): Rect => [MAP_W - x - w, MAP_H - y - h, w, h];

export function createLayout(id: MapId = 'standard'): MapLayout {
  const { rocks, clay, fault, water, bridges = [], wells, rich, nodes, sweep } = BLUEPRINTS[id];
  const terrain = new Uint8Array(MAP_W * MAP_H);
  const soft = (x: number, y: number): boolean => clay.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1);
  const paint = (rects: Rect[], t: TerrainId): void => {
    for (const [x, y, w, h] of rects) for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) terrain[ty * MAP_W + tx] = t;
  };
  const zone = (inside: ((dx: number, dy: number) => boolean) | undefined, t: TerrainId): void => {
    if (!inside) return;
    for (let i = 0; i < terrain.length; i++) if (inside((i % MAP_W) + 0.5 - MAP_W / 2, Math.floor(i / MAP_W) + 0.5 - MAP_H / 2)) terrain[i] = t;
  };
  const both = (rects: Rect[]): Rect[] => rects.flatMap((r) => [r, mirrorRect(r)]);

  for (let i = 0; i < terrain.length; i++) {
    const x = (i % MAP_W) + 0.5, y = Math.floor(i / MAP_W) + 0.5;
    if (soft(x, y) || soft(MAP_W - x, MAP_H - y)) terrain[i] = Terrain.CLAY;
  }
  zone(fault, Terrain.FAULT);
  paint(both(rocks), Terrain.ROCK);
  zone(water, Terrain.WATER);
  paint(both(bridges), Terrain.BRIDGE);

  const resources: ResourceSpot[] = [];
  const add = (res: 'data' | 'compute', x: number, y: number, w: number, h: number, isRich: boolean): void => {
    resources.push({ res, tx: x, ty: y, w, h, rich: isRich });
    const [mx, my] = mirrorRect([x, y, w, h]);
    if (mx !== x || my !== y) resources.push({ res, tx: mx, ty: my, w, h, rich: isRich });
  };
  for (const [x, y] of wells) add('data', x, y, 2, 1, false);
  for (const [x, y] of rich) add('data', x, y, 2, 1, true);
  for (const [x, y] of nodes) add('compute', x, y, 2, 2, false);

  const start = { tx: 8, ty: 8 };
  const natural = { tx: 8, ty: 37 };
  const mirrorHall = (p: Spot): Spot => ({ tx: MAP_W - p.tx - 4, ty: MAP_H - p.ty - 3 });
  return {
    id, terrain, resources, bridges: both(bridges), clay: clay.flatMap(([cx, cy, rx, ry]): Ellipse[] => [[cx, cy, rx, ry], [MAP_W - cx, MAP_H - cy, rx, ry]]),
    starts: [start, mirrorHall(start)], naturals: [natural, mirrorHall(natural)],
    sweep: sweep.map(([tx, ty]) => ({ tx, ty })),
  };
}
