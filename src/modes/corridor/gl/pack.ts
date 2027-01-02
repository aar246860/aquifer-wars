/**
 * Pictures of the corridor: sprites for what stands on the lane (towers, cores, small ones), with the same pictures as those of the
 * big maps, and a mesh with four maps for each hero. A match loads the field and its six heroes. Only this file names them.
 */
import { CHANNELS, PAGE, type Channel, type Table } from '../../../render/stage2/atlas';

const SUITS: Record<string, string> = { ...import.meta.glob<string>('../../../../assets/figures/*.mesh', { eager: true, query: '?url', import: 'default' }), ...import.meta.glob<string>('../../../../assets/figures/*.webp', { eager: true, query: '?url', import: 'default' }), ...import.meta.glob<string>('../../../../assets/figures/*.avif', { eager: true, query: '?url', import: 'default' }) };
/** A figure as the card wants it: points of 20 bytes each, triangles, and four maps of `size` texels (the last one of half as many). */
export interface Suit { points: ArrayBuffer; order: Uint16Array<ArrayBuffer>; size: number; images: Record<'albedo' | 'normal' | 'mix' | 'glow', ImageBitmap> }

/** Undoes what the forge did to the mesh: columns of differences, high and low bytes apart. */
export function unroll(raw: Uint8Array): { points: ArrayBuffer; order: Uint16Array<ArrayBuffer> } {
  const head = new DataView(raw.buffer, raw.byteOffset, 8), n = head.getUint32(0, true), m = head.getUint32(4, true), points = new ArrayBuffer(n * 20), half = new Uint16Array(points), byte = new Uint8Array(points), order = new Uint16Array(m); let at = 8;
  const wide = (count: number, to: Uint16Array, from: number, step: number): void => { let v = 0; for (let i = 0; i < count; i++) { const z = raw[at + i] | (raw[at + count + i] << 8); v = (v + ((z >>> 1) ^ -(z & 1))) & 65535; to[from + i * step] = v; } at += count * 2; };
  const slim = (from: number): void => { let v = 0; for (let i = 0; i < n; i++) { v = (v + raw[at + i]) & 255; byte[from + i * 20] = v; } at += n; };
  for (const o of [0, 1, 2, 8, 9]) wide(n, half, o, 10); for (const o of [6, 7, 8, 9, 10, 12, 13, 14]) slim(o); wide(m, order, 0, 1); return { points, order };
}
async function got(name: string): Promise<Response> { const from = Object.entries(SUITS).find(([path]) => path.includes(`/${name}.`))?.[1], answer = from ? await fetch(from) : null; if (!answer?.ok) throw new Error(name); return answer; }
export async function loadSuit(id: string, size: number): Promise<Suit> {
  const map = async (name: 'albedo' | 'normal' | 'mix' | 'glow'): Promise<ImageBitmap> => { const s = name === 'glow' ? size / 2 : size; return createImageBitmap(await (await got(`${id}_${name}`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: s, resizeHeight: s, resizeQuality: 'high' }); };
  const [mesh, albedo, normal, mix, glow] = await Promise.all([got(id).then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), map('albedo'), map('normal'), map('mix'), map('glow')]);
  return { ...unroll(new Uint8Array(mesh)), size, images: { albedo, normal, mix, glow } };
}

const TABLES = import.meta.glob<Table>('../../../../assets/heroes/*.json', { import: 'default' });
const FOUND: Record<string, string> = { ...import.meta.glob<string>('../../../../assets/heroes/*.webp', { eager: true, query: '?url', import: 'default' }), ...import.meta.glob<string>('../../../../assets/heroes/*.avif', { eager: true, query: '?url', import: 'default' }) };

/** Eleven numbers for a sprite: place and size around the middle, px of the world; cut; page. */
export const CUT = 9;
export interface Pack {
  pages: number;
  /** Number of a sprite by its name, as `field/tower/0`, and its place in `cuts`. */
  names: Map<string, number>;
  cuts: Float32Array;
  parts: { set: string; first: number; height: number; images: Record<Channel, ImageBitmap>; mask: ImageBitmap | null }[];
  /** The figures, in the order they were asked for. */
  suits: Suit[];
}

export async function picture(set: string, channel: Channel | 'mask'): Promise<ImageBitmap> {
  const from = Object.entries(FOUND).find(([path]) => path.includes(`/${set}_${channel}.`))?.[1], answer = from ? await fetch(from) : null;
  if (!answer?.ok) throw new Error(`${set}_${channel}`);
  return createImageBitmap(await answer.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** Pictures of the field, and the figures of these heroes with maps of `size` texels. `worn`: with the picture for the full finish of metal and stone, if it can be had. */
export async function loadPack(sets: readonly string[], heroes: readonly string[], size: number, worn: boolean, tell: (share: number) => void): Promise<Pack> {
  let done = 0; const all = sets.length * 5 + heroes.length, one = <T>(v: T): T => { tell(++done / all); return v; };
  const suits = Promise.all(heroes.map((id) => loadSuit(id, size).then(one))), loaded = await Promise.all(sets.map(async (set) => {
    const table = Object.entries(TABLES).find(([path]) => path.endsWith(`/${set}.json`))?.[1];
    if (!table) throw new Error(set);
    const [t, mask, ...images] = await Promise.all([table().then(one), worn ? picture(set, 'mask').catch(() => null) : null, ...CHANNELS.map((c) => picture(set, c).then(one))]);
    return { set, t, mask, images: Object.fromEntries(CHANNELS.map((c, i) => [c, images[i]])) as Record<Channel, ImageBitmap> };
  }));
  const names = new Map<string, number>(), rows: number[] = [], parts: Pack['parts'] = []; let pages = 0;
  for (const { set, t, mask, images } of loaded) {
    for (const [key, [x, y, w, h, left, top]] of Object.entries(t.sprites)) {
      const page = Math.floor(y / PAGE.h), v = y - page * PAGE.h;
      names.set(`${set}/${key}`, rows.length / CUT);
      rows.push(left, top, w / t.scale, h / t.scale, x / PAGE.w, v / PAGE.h, (x + w) / PAGE.w, (v + h) / PAGE.h, pages + page);
    }
    parts.push({ set, first: pages, height: t.height, images, mask }); pages += Math.ceil(t.height / PAGE.h);
  }
  return { pages, names, cuts: new Float32Array(rows), parts, suits: await suits };
}
