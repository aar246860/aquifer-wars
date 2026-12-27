/**
 * Busts baked by scripts/portraits/bake.py. Only this file may name them, those in assets/busts/.
 * The beta is a single page and goes without them: there, and wherever they fail to load, the drawn portraits stay.
 */
import type { BustId } from './cast';
import { split, unpack, type BustMesh } from './file';

const FOUND: Record<string, string> = import.meta.env.MODE === 'beta' ? {} : import.meta.glob<string>('../../../assets/busts/*.bust', { eager: true, query: '?url', import: 'default' });

/** All busts of one faction together, in bytes. A match loads its own faction only. */
export const BUST_BUDGET = 1.5 * 1024 * 1024;

export interface BustData { mesh: BustMesh; paint: ImageBitmap }

/** Throws when the file is missing or broken. */
export async function loadBust(unit: BustId): Promise<BustData> {
  const url = Object.entries(FOUND).find(([path]) => path.split('/').at(-1)!.split('.')[0] === unit)?.[1], answer = url ? await fetch(url) : null;
  if (!answer?.ok) throw new Error(`bust: ${unit}`);
  const { mesh, paint } = split(new Uint8Array(await answer.arrayBuffer()));
  // Opacity says where the outline is and what glows, so the colours must come out as they were put in.
  const [raw, picture] = await Promise.all([
    new Response(new Blob([mesh as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    createImageBitmap(new Blob([paint as BlobPart], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
  ]);
  return { mesh: unpack(new Uint8Array(raw)), paint: picture };
}
