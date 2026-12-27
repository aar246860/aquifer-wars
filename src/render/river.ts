import { MAP_H, MAP_W, TILE, Terrain, WORLD_H } from '../engine/constants';
import { channel } from '../map/layouts/river';
import type { MapLayout, Rect } from '../map/mapData';
import type { Relief } from './terrain';

type G = CanvasRenderingContext2D;

/** Steel deck on timber sleepers, with a shadow on the water. Drawn once into the terrain picture. */
export function drawBridge(g: G, [tx, ty, tw, th]: Rect): void {
  const x = tx * TILE, y = ty * TILE, w = tw * TILE, h = th * TILE;
  g.fillStyle = 'rgba(13,16,19,0.45)';
  g.fillRect(x + 8, y + h, w - 8, 10);
  g.fillStyle = '#5A4A38';
  g.fillRect(x, y, w, h);
  for (let i = 0; i < w; i += 16) {
    g.fillStyle = (i / 16) % 2 ? '#8A7459' : '#947E62';
    g.fillRect(x + i + 1, y + 8, 14, h - 16);
    g.fillStyle = '#A8926F';
    g.fillRect(x + i + 1, y + 8, 14, 2);
    g.fillStyle = '#3B3128';
    g.fillRect(x + i + 7, y + 16, 2, 2);
    g.fillRect(x + i + 7, y + h - 18, 2, 2);
  }
  // stone abutments where the deck meets the banks
  for (const at of [x - 8, x + w - 4]) {
    for (let i = 0; i < h; i += 16) {
      g.fillStyle = '#3F3A33';
      g.fillRect(at, y + i, 12, 16);
      g.fillStyle = (i / 16) % 2 ? '#8C8474' : '#7A7264';
      g.fillRect(at + 1, y + i + 1, 10, 14);
    }
  }
  // girders on both sides
  for (const top of [y, y + h - 8]) {
    g.fillStyle = '#14181B';
    g.fillRect(x - 10, top - 1, w + 20, 10);
    g.fillStyle = '#59646D';
    g.fillRect(x - 9, top, w + 18, 8);
    g.fillStyle = '#8A969F';
    g.fillRect(x - 9, top, w + 18, 2);
    for (let i = 4; i < w; i += 24) { g.fillStyle = '#C59B27'; g.fillRect(x + i, top + 4, 3, 2); }
  }
}

/** The same decks for the lit picture: planks, girders and abutments with a height of their own. May be laid twice. */
export function layDecks({ W, H, height, rgb }: Relief, bridges: readonly Rect[]): void {
  const speck = (x: number, y: number): number => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (const [tx, ty, tw, th] of bridges) {
    const x0 = tx * TILE, y0 = ty * TILE, w = tw * TILE, h = th * TILE;
    for (let y = Math.max(0, y0 - 3); y < Math.min(H, y0 + h + 3); y++) for (let x = Math.max(0, x0 - 12); x < Math.min(W, x0 + w + 12); x++) {
      const i = x - x0, j = y - y0, o = y * W + x, edge = Math.min(j + 3, h + 2 - j), end = i < 2 || i >= w - 2;
      let c: [number, number, number], up: number;
      if (edge < 10) {
        // Girder: a rounded steel beam with a yellow band now and then.
        const k = edge / 10, seam = i % 32 === 0, mark = Math.abs((((i % 96) + 96) % 96) - 48) < 7;
        c = mark ? [214, 158, 44] : [142, 154, 164]; up = 17 + 6 * Math.sin(Math.PI * k) - (seam ? 3 : 0);
      } else if (end) {
        const seam = (j % 16 === 0) || i === 1 || i === w - 2, t = 0.86 + 0.24 * speck(Math.floor(j / 16), tx + (i < 2 ? 0 : 9));
        c = [158 * t, 148 * t, 128 * t]; up = 9 - (seam ? 3 : 0);
      } else {
        // Planks lie across the way, each with its own shade and grain.
        const n = Math.floor(i / 11), at = i % 11, gap = at === 0, t = 0.8 + 0.34 * speck(n, ty) + 0.09 * (speck(n * 7 + at, Math.floor(j / 9)) - 0.5), bolt = (j === 13 || j === h - 14) && at > 4 && at < 7;
        c = gap ? [34, 25, 18] : bolt ? [70, 64, 60] : [196 * t, 152 * t, 104 * t]; up = gap ? 2 : 9 + (at === 1 || at === 10 ? -1 : 0) + speck(n, 3) * 1.6;
      }
      height[o] = up;
      for (let q = 0; q < 3; q++) rgb[o * 3 + q] = Math.max(0, Math.min(255, c[q]));
    }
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
