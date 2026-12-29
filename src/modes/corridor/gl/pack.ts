/**
 * Sprites of the corridor: one file set for what stands on the lane (towers, cores, small ones) and one for each hero, all with
 * the same four pictures as those of the big maps. A match loads the field and its six heroes. Only this file names them.
 */
import { CHANNELS, PAGE, type Channel, type Table } from '../../../render/stage2/atlas';

const TABLES = import.meta.glob<Table>('../../../../assets/heroes/*.json', { import: 'default' });
const FOUND: Record<string, string> = { ...import.meta.glob<string>('../../../../assets/heroes/*.webp', { eager: true, query: '?url', import: 'default' }), ...import.meta.glob<string>('../../../../assets/heroes/*.avif', { eager: true, query: '?url', import: 'default' }) };

/** Eleven numbers for a sprite: place and size around the middle, px of the world; cut; page. */
export const CUT = 9;
export interface Pack {
  pages: number;
  /** Number of a sprite by its name, as `eos/walk/3/12`, and its place in `cuts`. */
  names: Map<string, number>;
  cuts: Float32Array;
  parts: { first: number; height: number; images: Record<Channel, ImageBitmap> }[];
}

async function picture(set: string, channel: Channel): Promise<ImageBitmap> {
  const from = Object.entries(FOUND).find(([path]) => path.includes(`/${set}_${channel}.`))?.[1], answer = from ? await fetch(from) : null;
  if (!answer?.ok) throw new Error(`${set}_${channel}`);
  return createImageBitmap(await answer.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

export const present = (set: string): boolean => Object.keys(TABLES).some((p) => p.endsWith(`/${set}.json`));

export async function loadPack(sets: readonly string[], tell: (share: number) => void): Promise<Pack> {
  let done = 0; const all = sets.length * 5, one = <T>(v: T): T => { tell(++done / all); return v; };
  const loaded = await Promise.all(sets.map(async (set) => {
    const table = Object.entries(TABLES).find(([path]) => path.endsWith(`/${set}.json`))?.[1];
    if (!table) throw new Error(set);
    const [t, ...images] = await Promise.all([table().then(one), ...CHANNELS.map((c) => picture(set, c).then(one))]);
    return { set, t, images: Object.fromEntries(CHANNELS.map((c, i) => [c, images[i]])) as Record<Channel, ImageBitmap> };
  }));
  const names = new Map<string, number>(), rows: number[] = [], parts: Pack['parts'] = []; let pages = 0;
  for (const { set, t, images } of loaded) {
    for (const [key, [x, y, w, h, left, top]] of Object.entries(t.sprites)) {
      const page = Math.floor(y / PAGE.h), v = y - page * PAGE.h;
      names.set(`${set}/${key}`, rows.length / CUT);
      rows.push(left, top, w / t.scale, h / t.scale, x / PAGE.w, v / PAGE.h, (x + w) / PAGE.w, (v + h) / PAGE.h, pages + page);
    }
    parts.push({ first: pages, height: t.height, images }); pages += Math.ceil(t.height / PAGE.h);
  }
  return { pages, names, cuts: new Float32Array(rows), parts };
}
