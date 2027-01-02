import { MAP_H, MAP_W, TILE, Terrain } from '../engine/constants';
import { Prng } from '../engine/prng';
import type { MapLayout } from '../map/mapData';
import type { Vec3 } from './mesh';
import { drawBridge } from './river';
import { MOODS } from './stage2/land';

/**
 * The ground where there is no lit stage: drawn once by the processor, in the colours of the same evening as the painted one
 * (stage2/painter.ts). Tileable noise -> warped masks of the materials -> heights -> a low sun from the left with cool shadows.
 */
const T = 512;
/** Colours of a map from 0 to 255 as they are on a display, in the light of the plain. */
function inks({ ink, sun, sky, shallow, deep }: (typeof MOODS)[MapLayout['id']]): Record<'walk' | 'warm' | 'clay' | 'fault' | 'rock' | 'face' | 'water' | 'depth' | 'bank', Vec3> {
  const lit = (c: readonly number[], k: number): Vec3 => [0, 1, 2].map((i) => 255 * Math.min(1, c[i] * (sky[i] + sun[i] * k)) ** (1 / 2.2)) as Vec3;
  return { walk: lit(ink.walk, 0.3), warm: lit(ink.walkWarm, 0.3), clay: lit(ink.clay, 0.24), fault: lit(ink.fault, 0.24), rock: lit(ink.crown, 0.52), face: lit(ink.rockWarm, 0.5), water: lit(shallow, 0.12), depth: lit(deep, 0.5), bank: lit(ink.silt, 0.1) };
}
/** Shadows take the colour of the sky. */
const COOL = [0.92, 1.02, 1.2];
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

export function renderTerrain({ id, terrain, bridges, w: across = MAP_W, h: down = MAP_H }: Pick<MapLayout, 'id' | 'terrain' | 'bridges'> & Partial<Pick<MapLayout, 'w' | 'h'>>, seed = 4207): HTMLCanvasElement {
  const ink = inks(MOODS[id]);
  const rng = new Prng(seed);
  const broad = valueNoise(rng, 4, 4), mid = valueNoise(rng, 16, 3), fine = valueNoise(rng, 128, 2);
  const cracks = cells(rng, 14), pebbles = cells(rng, 40);

  const mask = (id: number, tx: number, ty: number): number =>
    terrain[Math.max(0, Math.min(down - 1, ty)) * across + Math.max(0, Math.min(across - 1, tx))] === id ? 1 : 0;

  const wet = terrain.includes(Terrain.WATER);
  const W = across * TILE, H = down * TILE;
  const height = new Float32Array(W * H);
  const rgb = new Uint8Array(W * H * 3);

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
      const peb = pebbles.id[t] > 0.93 ? step(0.34, 0.2, pebbles.near[t]) : 0;
      let tone = 0.97 + (broad[t] - 0.5) * 0.3 + (fine[t] - 0.5) * 0.12 + peb * 0.04;
      const warm = step(0.46, 0.66, broad[t2]) * 0.7;
      let h = peb * 1.6 + mid[t] * 1.5 + fine[t] * 0.6;
      let c = ink.walk.map((v, i) => (v + (ink.warm[i] - v) * warm) * tone) as Vec3;

      const blend = (to: Vec3, toneTo: number, hTo: number, k: number): void => {
        c = [c[0] + (to[0] * toneTo - c[0]) * k, c[1] + (to[1] * toneTo - c[1]) * k, c[2] + (to[2] * toneTo - c[2]) * k];
        h += (hTo - h) * k;
      };
      if (clay > 0) {
        tone = 0.98 + (mid[t] - 0.5) * 0.22 + (fine[t] - 0.5) * 0.08;
        blend(ink.clay, tone, mid[t] * 2 - 1, clay);
      }
      if (fault > 0) {
        const crack = step(0.09, 0.0, cracks.edge[t]);
        tone = 0.92 + (cracks.id[t] - 0.5) * 0.36 + (fine[t2] - 0.5) * 0.2 - crack * 0.5;
        const slab = cracks.id[t] * 5 - crack * 6;
        blend(ink.fault, tone, slab + mid[t] * 2, fault);
      }
      if (rock > 0) {
        // A face to the south, in layers, and a worn crown.
        const face = 1 - step(0.5, 0.62, mask(Terrain.ROCK, tx, ty + 1) * (1 - fx) * (1 - fy) + mask(Terrain.ROCK, tx + 1, ty + 1) * fx * (1 - fy) + mask(Terrain.ROCK, tx, ty + 2) * (1 - fx) * fy + mask(Terrain.ROCK, tx + 1, ty + 2) * fx * fy + wob * 0.42), band = Math.sin((y + mid[t] * 14) * 0.7) * 0.5 + 0.5;
        tone = (1 + (broad[t2] - 0.5) * 0.3 + (fine[t] - 0.5) * 0.12) * (1 - face * (0.3 + 0.2 * band));
        blend(ink.rock.map((v, i) => v + (ink.face[i] - v) * face) as Vec3, tone, 20 + mid[t] * 7 - face * 7, rock);
      }
      if (wet) {
        // The river runs on below its bridges. The bank stays close to the tiles that really block.
        const depth = at(Terrain.WATER) + at(Terrain.BRIDGE) + (fine[t] - 0.5) * 0.16;
        blend(ink.bank, 0.62 + (fine[t] - 0.5) * 0.2, -2, step(0.2, 0.4, depth));
        const ripple = Math.sin((y * 0.9 + mid[t] * 26 + broad[t2] * 40) * 0.35), k = step(0.5, 0.95, depth);
        blend(ink.water.map((v, i) => v + (ink.depth[i] - v) * k) as Vec3, 1 + (ripple > 0.8 ? 0.22 : 0) + (mid[t2] - 0.5) * 0.2, -14, step(0.44, 0.52, depth));
      }
      const o = y * W + x;
      height[o] = h;
      rgb[o * 3] = Math.max(0, Math.min(255, c[0]));
      rgb[o * 3 + 1] = Math.max(0, Math.min(255, c[1]));
      rgb[o * 3 + 2] = Math.max(0, Math.min(255, c[2]));
    }
  }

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
      let shade = 0;
      for (let s = 1; s <= 4; s++) {
        if (hAt(x - s * 5, y - s * 4) - h > s * 3.6 + 2.5) { light *= 0.5; shade = 1; break; }
      }
      const d = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 5;
      for (let k = 0; k < 3; k++) img.data[o * 4 + k] = Math.round((rgb[o * 3 + k] * light * (shade ? COOL[k] : 1) + d) / 5) * 5;
      img.data[o * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  for (const b of bridges) drawBridge(g, b);

  return canvas;
}
