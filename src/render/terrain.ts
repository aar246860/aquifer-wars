import { MAP_H, MAP_W, TILE, Terrain, WORLD_H, WORLD_W } from '../engine/constants';
import { Prng } from '../engine/prng';
import type { Rect } from '../map/mapData';
import { hexToRgb, type Vec3 } from './mesh';
import { drawBridge } from './river';

/**
 * Procedural strata, built like a material graph: tileable noise textures -> warped material masks
 * -> height field -> relief lighting from the top left -> ordered dithering to a reduced palette.
 */
const T = 512;
const GRAVEL = hexToRgb('#C8BEAA'), CLAY = hexToRgb('#8E7F6B'), FAULT = hexToRgb('#5C524E'), ROCK = hexToRgb('#7A7468');
const WATER = hexToRgb('#2A6F93'), BANK = hexToRgb('#6E6250');
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const smooth = (t: number): number => t * t * (3 - 2 * t);
const step = (a: number, b: number, v: number): number => smooth(Math.max(0, Math.min(1, (v - a) / (b - a))));

function valueNoise(rng: Prng, freq: number, octaves: number): Float32Array {
  const out = new Float32Array(T * T);
  let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = freq << o;
    const grid = Float32Array.from({ length: n * n }, () => rng.next());
    for (let y = 0; y < T; y++) {
      const fy = (y / T) * n, y0 = Math.floor(fy), ty = smooth(fy - y0), r0 = y0 * n, r1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < T; x++) {
        const fx = (x / T) * n, x0 = Math.floor(fx), tx = smooth(fx - x0), x1 = (x0 + 1) % n;
        const a = grid[r0 + x0] + (grid[r0 + x1] - grid[r0 + x0]) * tx;
        const b = grid[r1 + x0] + (grid[r1 + x1] - grid[r1 + x0]) * tx;
        out[y * T + x] += (a + (b - a) * ty) * amp;
      }
    }
    sum += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

/** Distance between the two nearest cell points: zero along cell borders, which reads as cracks. */
function cells(rng: Prng, n: number): { edge: Float32Array; near: Float32Array; id: Float32Array } {
  const px = Float32Array.from({ length: n * n }, () => rng.next()), py = Float32Array.from({ length: n * n }, () => rng.next());
  const val = Float32Array.from({ length: n * n }, () => rng.next());
  const edge = new Float32Array(T * T), near = new Float32Array(T * T), id = new Float32Array(T * T);
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const fx = (x / T) * n, fy = (y / T) * n, cx = Math.floor(fx), cy = Math.floor(fy);
      let d1 = 9, d2 = 9, v = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const k = ((cy + j + n) % n) * n + ((cx + i + n) % n);
          const d = Math.hypot(cx + i + px[k] - fx, cy + j + py[k] - fy);
          if (d < d1) { d2 = d1; d1 = d; v = val[k]; } else if (d < d2) d2 = d;
        }
      }
      const o = y * T + x;
      edge[o] = d2 - d1;
      near[o] = d1;
      id[o] = v;
    }
  }
  return { edge, near, id };
}

/** The ground before any light falls on it: height, colour, and how much of it is rock, for every px. */
export interface Relief { W: number; H: number; height: Float32Array; rgb: Uint8Array; rockiness: Float32Array }

/** The drawn picture and the lit one are made of the same relief, one soon after the other. */
let last: { of: Uint8Array; seed: number; relief: Relief } | null = null;
/** Large, so whoever needs it last lets go of it. */
export const forgetRelief = (): void => { last = null; };

export function terrainRelief({ terrain }: { terrain: Uint8Array }, seed = 4207): Relief {
  if (last?.of === terrain && last.seed === seed) return last.relief;
  const relief = makeRelief(terrain, seed);
  last = { of: terrain, seed, relief };
  return relief;
}

function makeRelief(terrain: Uint8Array, seed: number): Relief {
  const rng = new Prng(seed);
  const broad = valueNoise(rng, 4, 4), mid = valueNoise(rng, 16, 3), fine = valueNoise(rng, 128, 2);
  const cracks = cells(rng, 14), pebbles = cells(rng, 40);

  const mask = (id: number, tx: number, ty: number): number =>
    terrain[Math.max(0, Math.min(MAP_H - 1, ty)) * MAP_W + Math.max(0, Math.min(MAP_W - 1, tx))] === id ? 1 : 0;

  const wet = terrain.includes(Terrain.WATER);
  const W = WORLD_W, H = WORLD_H;
  const height = new Float32Array(W * H);
  const rgb = new Uint8Array(W * H * 3);
  const rockiness = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const gy = y / TILE - 0.5, ty = Math.floor(gy), fy = gy - ty;
    for (let x = 0; x < W; x++) {
      const gx = x / TILE - 0.5, tx = Math.floor(gx), fx = gx - tx;
      const t = (y % T) * T + (x % T), t2 = ((y * 2 + 137) % T) * T + ((x * 2 + 71) % T);
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const at = (id: number): number =>
        mask(id, tx, ty) * w00 + mask(id, tx + 1, ty) * w10 + mask(id, tx, ty + 1) * w01 + mask(id, tx + 1, ty + 1) * w11;
      const wob = (mid[t] - 0.5) * 0.75 + (fine[t] - 0.5) * 0.18;
      const rock = step(0.44, 0.56, at(Terrain.ROCK) + wob * 0.42);
      const clay = step(0.42, 0.58, at(Terrain.CLAY) + wob);
      const fault = step(0.42, 0.58, at(Terrain.FAULT) + wob);

      // gravel: fine speckle and scattered pebbles
      const peb = pebbles.id[t] > 0.72 ? step(0.34, 0.2, pebbles.near[t]) : 0;
      let tone = 0.9 + (broad[t] - 0.5) * 0.26 + (fine[t] - 0.5) * 0.24 + peb * 0.05;
      let h = peb * 2.2 + mid[t] * 1.5 + fine[t] * 1.1;
      let c: Vec3 = [GRAVEL[0] * tone, GRAVEL[1] * tone, GRAVEL[2] * tone];

      const blend = (to: Vec3, toneTo: number, hTo: number, k: number): void => {
        c = [c[0] + (to[0] * toneTo - c[0]) * k, c[1] + (to[1] * toneTo - c[1]) * k, c[2] + (to[2] * toneTo - c[2]) * k];
        h += (hTo - h) * k;
      };
      if (clay > 0) {
        // slanted bedding planes
        const band = Math.sin((x * 0.55 + y + broad[t] * 90) * 0.32) * 0.5 + 0.5;
        tone = 0.95 + (band > 0.72 ? -0.14 : 0) + (mid[t] - 0.5) * 0.26 + (fine[t] - 0.5) * 0.08;
        blend(CLAY, tone, (band > 0.72 ? -1.4 : 0) + mid[t] * 2, clay);
      }
      if (fault > 0) {
        const crack = step(0.09, 0.0, cracks.edge[t]);
        tone = 0.92 + (cracks.id[t] - 0.5) * 0.36 + (fine[t2] - 0.5) * 0.2 - crack * 0.5;
        const slab = cracks.id[t] * 5 - crack * 6;
        blend(FAULT, tone, slab + mid[t] * 2, fault);
        // faint survey hatching marks the danger zone
        if ((x + y) % 56 < 6 && fault > 0.9) { c[0] += 34; c[1] += 14; }
      }
      if (rock > 0) {
        const crack = step(0.07, 0.0, cracks.edge[t2]);
        tone = 1.02 + (cracks.id[t2] - 0.5) * 0.24 + (fine[t] - 0.5) * 0.16 - crack * 0.34;
        blend(ROCK, tone, 20 + cracks.id[t2] * 7 + mid[t] * 5 - crack * 4, rock);
      }
      if (wet) {
        // The river runs on below its bridges. The bank stays close to the tiles that really block.
        const depth = at(Terrain.WATER) + at(Terrain.BRIDGE) + (fine[t] - 0.5) * 0.16;
        blend(BANK, 0.9 + (fine[t] - 0.5) * 0.3, -2, step(0.2, 0.4, depth));
        const ripple = Math.sin((y * 0.5 + mid[t] * 60 + broad[t2] * 40) * 0.35);
        blend(WATER, 1.22 - step(0.5, 1, depth) * 0.3 + (ripple > 0.8 ? 0.12 : 0) + (mid[t2] - 0.5) * 0.2, -14, step(0.44, 0.52, depth));
      }
      const o = y * W + x;
      height[o] = h;
      rockiness[o] = rock;
      rgb[o * 3] = Math.max(0, Math.min(255, c[0]));
      rgb[o * 3 + 1] = Math.max(0, Math.min(255, c[1]));
      rgb[o * 3 + 2] = Math.max(0, Math.min(255, c[2]));
    }
  }

  return { W, H, height, rgb, rockiness };
}

export function renderTerrain(layout: { terrain: Uint8Array; bridges: readonly Rect[] }, seed = 4207): HTMLCanvasElement {
  const { terrain, bridges } = layout, { W, H, height, rgb, rockiness } = terrainRelief(layout, seed);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const img = g.createImageData(W, H);
  const hAt = (x: number, y: number): number => height[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = y * W + x;
      const slope = hAt(x + 1, y + 1) - hAt(x - 1, y - 1);
      let light = 1 + Math.max(-0.42, Math.min(0.34, slope * 0.055));
      const h = height[o];
      for (let s = 1; s <= 4; s++) {
        if (hAt(x - s * 5, y - s * 4) - h > s * 3.6 + 2.5) { light *= 0.6; break; }
      }
      const d = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 10;
      for (let k = 0; k < 3; k++) img.data[o * 4 + k] = Math.round((rgb[o * 3 + k] * light + d) / 10) * 10;
      img.data[o * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  for (const b of bridges) drawBridge(g, b);

  // Survey crosses every 8 tiles, as on a site plan.
  g.fillStyle = 'rgba(13,16,19,0.22)';
  for (let y = 8; y < MAP_H; y += 8) {
    for (let x = 8; x < MAP_W; x += 8) {
      if (rockiness[y * TILE * W + x * TILE] > 0.3 || terrain[y * MAP_W + x] >= Terrain.WATER) continue;
      g.fillRect(x * TILE - 5, y * TILE, 11, 1);
      g.fillRect(x * TILE, y * TILE - 5, 1, 11);
    }
  }
  return canvas;
}
