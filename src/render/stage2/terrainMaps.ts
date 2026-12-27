import type { Relief } from '../terrain';
import { SHORE, SUN } from './shaders';

/** What the compositor needs of the ground: colour with the reach of the sun in alpha, direction with height in alpha. */
export interface TerrainMaps { width: number; height: number; color: Uint8Array; normal: Uint8Array }

/** Brightness of the ground, 0-1, after it has been pressed together: sand far down, basalt only a little, so that both stay below the units. */
export const press = (y: number): number => Math.min(0.1 + 0.205 * y ** 1.2, 0.03 + 0.32 * y ** 1.25);
/** How much of the desert there is in this brightness, 0-1: only sand gets a little more yellow, and no more light. */
export const warmth = (y: number): number => { const k = Math.max(0, Math.min(1, (y - 0.38) / 0.3)); return k * k * (3 - 2 * k); };

/** ms that a long job may keep the page: a few while the match runs, more while nobody sees the field anyway. */
export const SLICE = { seen: 10, behind: 70 } as const;
/** Lets the page draw whenever a long job has kept it for that long. */
export function breather(behind: () => boolean = () => false): () => Promise<void> | undefined {
  let since = performance.now();
  return () => (performance.now() - since < (behind() ? SLICE.behind : SLICE.seen) ? undefined : new Promise<void>((done) => { requestAnimationFrame(() => setTimeout(() => { since = performance.now(); done(); })); }));
}

export async function terrainMaps({ W, H, height, rgb }: Relief, rest = breather()): Promise<TerrainMaps> {
  const color = new Uint8Array(W * H * 4), normal = new Uint8Array(W * H * 4);
  const at = (x: number, y: number): number => height[(y < 0 ? 0 : y >= H ? H - 1 : y) * W + (x < 0 ? 0 : x >= W ? W - 1 : x)];
  const soft = (v: number): number => 0.95 * Math.tanh(v * 0.42);
  const flat = Math.hypot(SUN[0], SUN[1]), dx = SUN[0] / flat, dy = SUN[1] / flat, rise = SUN[2] / flat;
  for (let y = 0; y < H; y++, await rest()) for (let x = 0; x < W; x++) {
    const o = y * W + x, h = height[o];
    const sx = soft((at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) / 8);
    const sy = soft((at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) / 8);
    const l = Math.hypot(sx, sy, 1);
    let sun = 1, shut = 0;
    for (let s = 3; s <= 27; s += 4) { const over = at(Math.round(x + dx * s), Math.round(y + dy * s)) - h - s * rise * 0.62 - 1; if (over > 0) sun = Math.min(sun, Math.max(0, 1 - over / 3)); }
    for (const r of [3, 8]) shut += Math.max(0, at(x - r, y) - h - 1) + Math.max(0, at(x + r, y) - h - 1) + Math.max(0, at(x, y - r) - h - 1) + Math.max(0, at(x, y + r) - h - 1);
    const r = rgb[o * 3], g = rgb[o * 3 + 1], b = rgb[o * 3 + 2], bright = (0.3 * r + 0.59 * g + 0.11 * b) / 255, k = (press(bright) / Math.max(0.02, bright)) / (1 + shut * 0.014);
    const warm = warmth(bright); color[o * 4] = Math.min(255, r * k * (1.03 + 0.03 * warm)); color[o * 4 + 1] = Math.min(255, g * k); color[o * 4 + 2] = Math.min(255, b * k * (0.97 - 0.15 * warm)); color[o * 4 + 3] = sun * 255;
    normal[o * 4] = (-sx / l) * 127 + 128; normal[o * 4 + 1] = (-sy / l) * 127 + 128; normal[o * 4 + 2] = (1 / l) * 127 + 128; normal[o * 4 + 3] = Math.min(255, SHORE * Math.max(0, Math.min(1, (h + 13) / 6)) + Math.max(0, h * 3));
  }
  return { width: W, height: H, color, normal };
}
