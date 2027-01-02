import { MAP_H, MAP_W, TILE, Terrain } from '../../engine/constants';
import { Prng } from '../../engine/prng';
import type { MapId, MapLayout } from '../../map/mapData';

/**
 * What the painter needs to know about a map: how far every place is from the border of rock, clay, fault and water, which colours
 * its evening has, and what people have left behind. For the eye only: nothing in here is ever asked by the match.
 */

/** Places of the fields per tile. */
export const RES = 8;
const CELL = TILE / RES;
/** Places of one picture. */
interface Grid { w: number; h: number }

/** Mask at the resolution of the fields, blurred so that the corners of the tiles are gone before anything is measured. */
function rounded(inside: (k: number) => boolean, r: number, { w: W, h: H }: Grid): Float32Array {
  const row = W / RES;
  let a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = inside(Math.floor(y / RES) * row + Math.floor(x / RES)) ? 1 : 0;
  const n = 2 * r + 1;
  for (let pass = 0; pass < 4; pass++) {
    // Two box blurs each way are close to a bell. Beyond the edge the map goes on as it ends.
    const flat = pass % 2 === 0, len = flat ? W : H, rows = flat ? H : W, at = (i: number, j: number): number => (flat ? j * W + i : i * W + j);
    for (let j = 0; j < rows; j++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += a[at(Math.max(0, i), j)];
      for (let i = 0; i < len; i++) { b[at(i, j)] = sum / n; sum += a[at(Math.min(len - 1, i + r + 1), j)] - a[at(Math.max(0, i - r), j)]; }
    }
    [a, b] = [b, a];
  }
  return a;
}

/** Squared distance to the nearest marked place along one line (Felzenszwalb and Huttenlocher). */
function line(f: Float32Array, n: number, v: Int32Array, z: Float32Array, d: Float32Array): void {
  let k = 0;
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    v[++k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; d[q] = (q - v[i]) ** 2 + f[v[i]]; }
}
const FAR = 1e6;
function away(mask: Float32Array, from: boolean, { w: W, h: H }: Grid): Float32Array {
  const g = new Float32Array(W * H), n = Math.max(W, H), f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (let i = 0; i < g.length; i++) g[i] = mask[i] >= 0.5 === from ? 0 : FAR;
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = g[y * W + x]; line(f, H, v, z, d); for (let y = 0; y < H; y++) g[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = g[y * W + x]; line(f, W, v, z, d); for (let x = 0; x < W; x++) g[y * W + x] = Math.min(400, Math.sqrt(d[x]) * CELL); }
  return g;
}

/** Distance to the border in px of the world, above zero inside. */
export function signed(inside: (k: number) => boolean, r: number, grid: Grid = { w: MAP_W * RES, h: MAP_H * RES }): Float32Array {
  const mask = rounded(inside, r, grid), to = away(mask, false, grid), out = away(mask, true, grid);
  // Half a place each: the border runs between two of them.
  return to.map((v, i) => (v > 0 ? v - CELL / 2 : CELL / 2 - out[i]));
}

/** Rock, clay, fault, water: four numbers for every place. */
export function landFields(terrain: Uint8Array, w: number = MAP_W, h: number = MAP_H): Float32Array {
  const grid = { w: w * RES, h: h * RES }, n = grid.w * grid.h;
  const is = (...ids: number[]) => (k: number): boolean => ids.includes(terrain[k]);
  // The river runs on below its bridges.
  const all = [signed(is(Terrain.ROCK), 2, grid), signed(is(Terrain.CLAY), 7, grid), signed(is(Terrain.FAULT), 7, grid), signed(is(Terrain.WATER, Terrain.BRIDGE), 5, grid)], out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) out[i * 4 + c] = all[c][i];
  return out;
}

type Rgb = readonly [number, number, number];
const hex = (s: string): Rgb => { const n = parseInt(s.slice(1), 16), f = (v: number): number => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4); return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; };

/** The colours of the ground, in the order in which the painter asks for them. */
export const INKS = ['walkDark', 'walk', 'walkWarm', 'clayDark', 'clay', 'faultDark', 'fault', 'rockDark', 'rock', 'rockWarm', 'crown', 'rust', 'bed', 'silt', 'moss'] as const;
export interface Mood {
  ink: Record<(typeof INKS)[number], Rgb>;
  /** Light: the low sun, the sky in the shadows, what the ground throws back. */
  sun: Rgb; sky: Rgb; bounce: Rgb;
  /** Water: the depth, the shallows, the evening sky on it, the glints. */
  deep: Rgb; shallow: Rgb; mirror: Rgb; glint: Rgb;
  /** Scrub on the rocks. */
  scrub: Rgb;
  /** The tint of dark and of bright places in the finished picture. */
  dark: Rgb; bright: Rgb;
  /** Way of the fault: an angle in the plane of the map. */
  strike: number;
  /** Where its noise begins (a whole number), and the kind of plain, 0-1 each: damp silt, combed dust, scree. */
  own: readonly [seed: number, silt: number, dust: number, scree: number];
}

/** Three hours of one evening. River: the last gold on an estuary. Standard: rose and violet after the sun has gone behind the hills. Fault: embers over broken badlands. */
export const MOODS: Record<MapId, Mood> = {
  river: {
    ink: {
      walkDark: hex('#3E4341'), walk: hex('#54554C'), walkWarm: hex('#6A604A'), clayDark: hex('#37322F'), clay: hex('#4F463D'), faultDark: hex('#2C2E33'), fault: hex('#4B4A4A'),
      rockDark: hex('#4A4648'), rock: hex('#8A7560'), rockWarm: hex('#B98A58'), crown: hex('#7B735F'), rust: hex('#7E4A2E'), bed: hex('#5A5A44'), silt: hex('#A98A58'), moss: hex('#4B5136'),
    },
    sun: [2.75, 1.72, 0.84], sky: [0.27, 0.34, 0.52], bounce: [0.32, 0.2, 0.12], deep: hex('#07303B'), shallow: hex('#2F7F7A'), mirror: hex('#8FA3BC'), glint: [2.6, 1.55, 0.62], scrub: hex('#8C7A42'),
    dark: [0.93, 1, 1.1], bright: [1.05, 1, 0.92], strike: -0.5, own: [0, 1, 0, 0],
  },
  standard: {
    ink: {
      walkDark: hex('#3A3F46'), walk: hex('#505256'), walkWarm: hex('#665D59'), clayDark: hex('#322F35'), clay: hex('#4B4546'), faultDark: hex('#242A36'), fault: hex('#464B57'),
      rockDark: hex('#46424F'), rock: hex('#7D6E74'), rockWarm: hex('#BC8471'), crown: hex('#827683'), rust: hex('#83463F'), bed: hex('#4A4C54'), silt: hex('#A67F72'), moss: hex('#46504A'),
    },
    sun: [2.5, 1.48, 1.02], sky: [0.34, 0.37, 0.52], bounce: [0.3, 0.18, 0.18], deep: hex('#0B2740'), shallow: hex('#3B7486'), mirror: hex('#B79FC0'), glint: [2.5, 1.35, 0.85], scrub: hex('#8A6E5C'),
    dark: [0.96, 0.98, 1.08], bright: [1.06, 0.99, 0.95], strike: -0.5, own: [37, 0, 1, 0],
  },
  fault: {
    ink: {
      walkDark: hex('#403C3B'), walk: hex('#59504A'), walkWarm: hex('#70594A'), clayDark: hex('#3A2D2A'), clay: hex('#57443A'), faultDark: hex('#22292D'), fault: hex('#43484A'),
      rockDark: hex('#4A3A3B'), rock: hex('#7E604F'), rockWarm: hex('#B0744A'), crown: hex('#7C675A'), rust: hex('#8C3F28'), bed: hex('#4C4A42'), silt: hex('#AC7A4E'), moss: hex('#4C4A34'),
    },
    sun: [2.7, 1.56, 0.84], sky: [0.29, 0.31, 0.48], bounce: [0.36, 0.17, 0.1], deep: hex('#0A2C33'), shallow: hex('#38726B'), mirror: hex('#A79CA8'), glint: [2.8, 1.3, 0.5], scrub: hex('#8E6A3A'),
    dark: [0.96, 0.98, 1.08], bright: [1.06, 0.99, 0.91], strike: 0.62, own: [83, 0, 0, 1],
  },
  basin: {
    ink: {
      walkDark: hex('#373F42'), walk: hex('#4F5651'), walkWarm: hex('#67614E'), clayDark: hex('#332F33'), clay: hex('#51483F'), faultDark: hex('#202A33'), fault: hex('#434D57'),
      rockDark: hex('#43444D'), rock: hex('#7C7269'), rockWarm: hex('#B78E62'), crown: hex('#7B7B72'), rust: hex('#7C4B38'), bed: hex('#4C5450'), silt: hex('#A68A64'), moss: hex('#465441'),
    },
    sun: [2.6, 1.66, 0.96], sky: [0.29, 0.37, 0.53], bounce: [0.3, 0.2, 0.14], deep: hex('#082B3E'), shallow: hex('#337A82'), mirror: hex('#9DA6C0'), glint: [2.5, 1.5, 0.75], scrub: hex('#87785A'),
    dark: [0.94, 1, 1.09], bright: [1.05, 1, 0.94], strike: -0.5, own: [149, 0.5, 0.4, 0.2],
  },
};

/** What was left behind when the pumps moved on. `set` ones stand at a height of their own, the others on whatever is below them. */
export const PROP = { bridge: 0, pier: 1, wall: 2, gauge: 3, pipe: 4 } as const;
/** Middle, half length and half breadth in px, angle, kind, number of its own, height. */
export type Prop = readonly [x: number, y: number, a: number, b: number, turn: number, kind: number, seed: number, high: number];

export interface Land { /** Size in tiles. */ w: number; h: number; fields: Float32Array; mood: Mood; set: Prop[]; loose: Prop[]; tufts: number[] }

/** Props and scrub stand on tiles that nobody can enter: rock, and the water beside the banks. */
export function dress(layout: Pick<MapLayout, 'terrain' | 'bridges'> & Partial<Pick<MapLayout, 'w' | 'h'>>, fields: Float32Array, seed = 91): Pick<Land, 'set' | 'loose' | 'tufts'> {
  const { w: MW = MAP_W, h: MH = MAP_H } = layout, W = MW * RES, H = MH * RES, many = (MW * MH) / (MAP_W * MAP_H);
  const { terrain, bridges } = layout, rng = new Prng(seed), set: Prop[] = [], loose: Prop[] = [], tufts: number[] = [];
  const id = (x: number, y: number): number => terrain[Math.max(0, Math.min(MH - 1, y)) * MW + Math.max(0, Math.min(MW - 1, x))], rock = (x: number, y: number): boolean => id(x, y) === Terrain.ROCK;
  const roll = (a: number, b: number): number => a + (b - a) * rng.next();
  const at = (x: number, y: number, c: number): number => fields[(Math.max(0, Math.min(H - 1, Math.floor(y / CELL))) * W + Math.max(0, Math.min(W - 1, Math.floor(x / CELL)))) * 4 + c];
  bridges.forEach(([x, y, w, h], i) => set.push([(x + w / 2) * TILE, (y + h / 2) * TILE, (w / 2) * TILE + 10, (h / 2) * TILE + 2, 0, PROP.bridge, i % 2, 12]));
  // Walls of old concrete hold up some of the long southern faces, gauges stand on the rock above.
  for (let y = 1; y < MH - 1; y++) for (let x = 0; x < MW; x++) {
    let n = 0;
    while (x + n < MW && rock(x + n, y) && rock(x + n, y - 1) && !rock(x + n, y + 1) && id(x + n, y + 1) < Terrain.WATER) n++;
    if (n < 4) { x += Math.max(0, n - 1); continue; }
    if (rng.next() < 0.6) { const half = Math.min(n / 2 - 0.9, roll(1.1, 1.9)), mid = roll(x + 1 + half, x + n - 1 - half); set.push([mid * TILE, (y + 1) * TILE - 5, half * TILE, 6, 0, PROP.wall, rng.next() * 99, roll(25, 31)]); }
    loose.push([(x + roll(0.8, n - 0.8)) * TILE, (y + 1) * TILE - 18, 9, 9, 0, PROP.gauge, rng.next() * 99, roll(15, 20)]);
    x += n - 1;
  }
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (rock(x, y) && rock(x, y - 1) && rock(x - 1, y) && rock(x + 1, y) && !rock(x, y + 1) && rng.next() < 0.05) loose.push([(x + 0.5) * TILE, (y + 1) * TILE - 19, 26, 4, roll(-0.2, 0.2), PROP.pipe, rng.next() * 99, 6]);
  // Dykes that the river has mostly taken back: rows of blocks from the bank into the water.
  const dry = (y: number): boolean => bridges.every(([, by, , bh]) => y < by * TILE - 60 || y > (by + bh) * TILE + 50);
  for (let y = 90, side = 1; y < MH * TILE - 60; y += roll(150, 230), side = -side) {
    if (!dry(y)) continue;
    const row = Array.from({ length: MW * RES }, (_, i) => at(i * CELL, y, 3)), wet = row.flatMap((v, i) => (v > 0 ? [i * CELL] : []));
    if (wet.length < 12) continue;
    const l = roll(20, 32), bank = side > 0 ? wet[0] : wet[wet.length - 1];
    set.push([bank + side * (l - 4), y, l, 8, side * roll(-0.1, 0.22), PROP.pier, rng.next() * 99, roll(7, 11)]);
  }
  // Scrub on the rocks, reeds in the shallows: place in the picture, size, shade, reed or not. Scrub that would hang on a face is left out when it is drawn.
  const share = (n: number, f: () => number[] | null): void => { for (let i = 0; i < n; i++) { const t = f(); if (t) tufts.push(...t); } };
  share(Math.round(5200 * many), () => {
    const x = roll(0, MW * TILE), y = roll(0, MH * TILE), d = at(x, y, 0);
    // In clumps.
    if (d < 7 || Math.sin(x * 0.021 + 3) * Math.sin(y * 0.026 + x * 0.008) < roll(0.1, 0.95)) return null;
    return [x, y, roll(7, 13), rng.next() * 0.98];
  });
  share(Math.round(16000 * many), () => {
    const x = roll(0, MW * TILE), y = roll(0, MH * TILE), d = at(x, y, 3);
    if (d < 1 || d > 11 || !dry(y) || Math.sin(y * 0.023 + (x > (MW / 2) * TILE ? 2 : 0)) < roll(0.1, 1)) return null;
    return [x, y, roll(8, 14), 1 + rng.next() * 0.98];
  });
  // From north to south, so that near ones cover far ones.
  const order = Array.from({ length: tufts.length / 4 }, (_, i) => i).sort((a, b) => tufts[a * 4 + 1] - tufts[b * 4 + 1]);
  return { set, loose, tufts: order.flatMap((i) => tufts.slice(i * 4, i * 4 + 4)) };
}

export function landOf(layout: Pick<MapLayout, 'id' | 'terrain' | 'bridges'> & Partial<Pick<MapLayout, 'w' | 'h'>>): Land {
  const { w = MAP_W, h = MAP_H } = layout, fields = landFields(layout.terrain, w, h);
  return { w, h, fields, mood: MOODS[layout.id], ...dress(layout, fields) };
}

/** Four kinds of noise in one picture that joins itself on all sides: broad, broad of another seed, fine, grain. */
export const QUILT = 256;
export function quilt(seed = 7): Uint8Array {
  const N = QUILT, out = new Uint8Array(N * N * 4), rng = new Prng(seed), soft = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  for (const [c, first, octaves] of [[0, 8, 4], [1, 8, 4], [2, 32, 2], [3, 128, 1]] as const) {
    const sum = new Float32Array(N * N);
    for (let o = 0, amp = 1; o < octaves; o++, amp *= 0.5) {
      const n = first << o, grid = Float32Array.from({ length: n * n }, () => rng.next()), k = N / n;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const gx = x / k, gy = y / k, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = soft(gx - x0), fy = soft(gy - y0), x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
        const a = grid[y0 * n + x0] * (1 - fx) + grid[y0 * n + x1] * fx, b = grid[y1 * n + x0] * (1 - fx) + grid[y1 * n + x1] * fx;
        sum[y * N + x] += (a * (1 - fy) + b * fy) * amp;
      }
    }
    // Stretched to the whole range, so that a threshold means the same in all four.
    let low = Infinity, high = -Infinity;
    for (const v of sum) { if (v < low) low = v; if (v > high) high = v; }
    for (let i = 0; i < sum.length; i++) out[i * 4 + c] = ((sum[i] - low) / (high - low)) * 255;
  }
  return out;
}
