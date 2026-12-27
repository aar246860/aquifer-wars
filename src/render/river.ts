import { MAP_H, MAP_W, TILE, Terrain, WORLD_H } from '../engine/constants';
import { channel } from '../map/layouts/river';
import type { MapLayout, Rect } from '../map/mapData';

type G = CanvasRenderingContext2D;

/** Steel deck on timber sleepers, with a shadow on the water. Drawn once into the terrain picture. */
export function drawBridge(g: G, [tx, ty, tw, th]: Rect): void {
  const x = tx * TILE, y = ty * TILE, w = tw * TILE, h = th * TILE;
  g.fillStyle = 'rgba(13,16,19,0.45)';
  g.fillRect(x + 8, y + h, w - 8, 10);
  g.fillStyle = '#2E2A2A';
  g.fillRect(x, y, w, h);
  for (let i = 0; i < w; i += 16) {
    g.fillStyle = (i / 16) % 2 ? '#5A4B41' : '#645447';
    g.fillRect(x + i + 1, y + 8, 14, h - 16);
    g.fillStyle = '#75624F';
    g.fillRect(x + i + 1, y + 8, 14, 2);
    g.fillStyle = '#231D1B';
    g.fillRect(x + i + 7, y + 16, 2, 2);
    g.fillRect(x + i + 7, y + h - 18, 2, 2);
  }
  // stone abutments where the deck meets the banks
  for (const at of [x - 8, x + w - 4]) {
    for (let i = 0; i < h; i += 16) {
      g.fillStyle = '#3F3A33';
      g.fillRect(at, y + i, 12, 16);
      g.fillStyle = (i / 16) % 2 ? '#6B645D' : '#5D5751';
      g.fillRect(at + 1, y + i + 1, 10, 14);
    }
  }
  // girders on both sides
  for (const top of [y, y + h - 8]) {
    g.fillStyle = '#14181B';
    g.fillRect(x - 10, top - 1, w + 20, 10);
    g.fillStyle = '#5A3A2C';
    g.fillRect(x - 9, top, w + 18, 8);
    g.fillStyle = '#8A5A3E';
    g.fillRect(x - 9, top, w + 18, 2);
    for (let i = 4; i < w; i += 24) { g.fillStyle = '#8E6A3C'; g.fillRect(x + i, top + 4, 3, 2); }
  }
}

const LANES = 11, DROPS = 5;
const frac = (v: number): number => v - Math.floor(v);

/** Streaks carried along the channel. They run on the water only, never over a bridge or a bank. */
export function drawCurrent(g: G, layout: MapLayout, time: number, camY: number, h: number): void {
  const wet = (x: number, y: number): boolean => layout.terrain[Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE)] === Terrain.WATER;
  for (let lane = 0; lane < LANES; lane++) {
    const across = ((lane + 0.5) / LANES - 0.5) * 3.4;
    // The current is fastest in the middle.
    const pace = 0.055 * (1.25 - Math.abs(across) * 0.4);
    for (let i = 0; i < DROPS * 3; i++) {
      const y = frac(time * pace + frac(lane * 0.618 + i / (DROPS * 3))) * WORLD_H;
      if (y < camY - 20 || y > camY + h + 20) continue;
      const len = 8 + ((lane * 7 + i * 5) % 10);
      g.fillStyle = (lane + i) % 3 ? '#4FA9CF' : '#A9DDEB';
      for (let k = 0; k < len; k += 2) {
        const yy = Math.round(y + k), x = Math.round((32 + channel(yy / TILE - MAP_H / 2) + across) * TILE);
        if (yy < WORLD_H - 2 && wet(x, yy) && wet(x, yy + 2)) g.fillRect(x, yy, 2, 2);
      }
    }
  }
}
