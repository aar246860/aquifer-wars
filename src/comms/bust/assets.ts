/**
 * Busts baked by scripts/busts/bake.mjs. Only this file may name them, those in assets/busts/.
 * The beta is a single page and goes without them: there, and wherever they fail to load, the drawn portraits stay.
 */
import type { BustId } from './cast';
import { unpack, type BustData } from './file';

const FOUND: Record<string, string> = import.meta.env.MODE === 'beta' ? {} : import.meta.glob<string>('../../../assets/busts/*.bust', { eager: true, query: '?url', import: 'default' });

/** All busts of one faction together, in bytes. A match loads its own faction only. */
export const BUST_BUDGET = 1.5 * 1024 * 1024;

/** Throws when the file is missing or broken. `size` is what came over the line. */
export async function loadBust(unit: BustId): Promise<{ data: BustData; size: number }> {
  const url = Object.entries(FOUND).find(([path]) => path.split('/').at(-1)!.split('.')[0] === unit)?.[1], answer = url ? await fetch(url) : null;
  if (!answer?.ok) throw new Error(`bust: ${unit}`);
  const packed = await answer.arrayBuffer();
  const raw = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return { data: unpack(new Uint8Array(raw)), size: packed.byteLength };
}
