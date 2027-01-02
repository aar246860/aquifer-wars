/**
 * Sprites baked by scripts/stage2/bake.mjs. Only this file may name image files, those in assets/stage2/.
 * One atlas holds what every match needs, and each faction has its own: a match loads those that take part in it.
 * The beta is a single page and goes without them: there, and wherever they fail to load, the drawn sprites stay.
 */
import type { FactionId } from '../../data';
import { metalLevel } from '../quality';

const BETA = import.meta.env.MODE === 'beta';
const TABLES: Record<string, () => Promise<Table>> = BETA ? {} : import.meta.glob<Table>('../../../assets/stage2/*.json', { import: 'default' });
const FOUND: Record<string, string> = BETA ? {} : { ...import.meta.glob<string>('../../../assets/stage2/*.webp', { eager: true, query: '?url', import: 'default' }), ...import.meta.glob<string>('../../../assets/stage2/*.avif', { eager: true, query: '?url', import: 'default' }) };

export const CHANNELS = ['diffuse', 'normal', 'emissive', 'shadow'] as const;
export type Channel = (typeof CHANNELS)[number];
/** A fifth picture, half the size, that only the full finish of metal and stone needs: roughness, openness to the sky, edges rubbed bright. */
const MASK = 'mask';
/** What the bake writes beside the pictures: `turns` are the headings of a part, for those that have more than one. */
export interface Table { width: number; height: number; scale: number; turns: Record<string, number>; sprites: Record<string, readonly number[]> }
/** Page and place on it, and offset from the middle of the thing, px of the world. */
export interface Cut { page: number; u0: number; v0: number; u1: number; v1: number; x: number; y: number; w: number; h: number }
/** One file set, `first` is the page it begins on. */
export interface Part { set: string; first: number; height: number; images: Record<Channel, ImageBitmap>; mask: ImageBitmap | null }
export interface Atlas { pages: number; cuts: ReadonlyMap<string, Cut>; turns: ReadonlyMap<string, number>; parts: Part[] }

/** An atlas is cut into pages of this size, which lie one behind the other on the card. */
export const PAGE = { w: 2048, h: 1024 } as const;
/** Px up the screen for every px of height: what the camera of the bake sees at 55 degrees. */
export const LIFT = 1 / Math.tan((55 * Math.PI) / 180);

export const pagesOf = (t: Pick<Table, 'height'>): number => Math.ceil(t.height / PAGE.h);

export function cutsOf({ scale, sprites }: Pick<Table, 'scale' | 'sprites'>, first = 0): [string, Cut][] {
  return Object.entries(sprites).map(([key, [x, y, w, h, left, top]]) => {
    const page = Math.floor(y / PAGE.h), v = y - page * PAGE.h;
    return [key, { page: first + page, u0: x / PAGE.w, v0: v / PAGE.h, u1: (x + w) / PAGE.w, v1: (v + h) / PAGE.h, x: left, y: top, w: w / scale, h: h / scale }];
  });
}

export async function picture(set: string, channel: Channel | typeof MASK): Promise<ImageBitmap> {
  const from = Object.entries(FOUND).find(([path]) => path.includes(`/${set}_${channel}.`))?.[1], answer = from ? await fetch(from) : null;
  if (!answer?.ok) throw new Error(`${set}_${channel}`);
  // Alpha carries data of its own; colours must not be multiplied by it.
  return createImageBitmap(await answer.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** While sides are still being chosen: has the browser fetch and keep the files, so that the curtain need not wait for the network. */
export function fetchAhead(factions: Iterable<FactionId>, kits: readonly string[] = []): void {
  const sets = ['common', ...new Set(factions), ...kits];
  for (const [path, url] of Object.entries(FOUND)) if (sets.some((s) => path.includes(`/${s}_`)) && (metalLevel() === 2 || !path.includes(`_${MASK}.`))) void fetch(url, { priority: 'low' }).then((r) => r.blob()).catch(() => undefined);
}

/** The fifth picture of a set, or null: the picture goes on without it. */
export const maskOf = (set: string): Promise<ImageBitmap | null> => picture(set, MASK).catch(() => null);

/** All or nothing: null when a file is missing or cannot be read. `kits`: what second stages add. */
export async function loadAtlas(factions: Iterable<FactionId>, kits: readonly string[] = []): Promise<Atlas | null> {
  try {
    const full = metalLevel() === 2, loaded = await Promise.all(['common', ...new Set(factions), ...kits].map(async (set) => {
      const table = Object.entries(TABLES).find(([path]) => path.endsWith(`/${set}.json`))?.[1];
      if (!table) throw new Error(set);
      const [t, mask, ...images] = await Promise.all([table(), full ? maskOf(set) : null, ...CHANNELS.map((c) => picture(set, c))]);
      return { set, t, mask, images: Object.fromEntries(CHANNELS.map((c, i) => [c, images[i]])) as Record<Channel, ImageBitmap> };
    }));
    const atlas = { pages: 0, cuts: new Map<string, Cut>(), turns: new Map<string, number>(), parts: [] as Part[] };
    for (const { set, t, mask, images } of loaded) {
      for (const [key, cut] of cutsOf(t, atlas.pages)) atlas.cuts.set(key, cut);
      for (const [name, n] of Object.entries(t.turns)) atlas.turns.set(name, n);
      atlas.parts.push({ set, first: atlas.pages, height: t.height, images, mask });
      atlas.pages += pagesOf(t);
    }
    return atlas;
  } catch { return null; }
}
