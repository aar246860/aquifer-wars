import type { FactionId } from '../../data';

/**
 * Pictures of the shell, from assets/shell/ (sizes and names: assets/shell/SOURCES.md). Only this file may name them. A picture
 * that is laid over one of the same name is used from the next build on. The beta carries a small cover and nothing else.
 */
const FOUND: Record<string, string> = import.meta.env.MODE === 'beta'
  ? import.meta.glob<string>('../../../assets/shell/beta/*.webp', { eager: true, query: '?url', import: 'default' })
  : import.meta.glob<string>('../../../assets/shell/*.webp', { eager: true, query: '?url', import: 'default' });

const art = (name: string): string | undefined => Object.entries(FOUND).find(([path]) => path.split('/').at(-1)!.split('.')[0] === name)?.[1];

export const COVER = art('cover');
/** How near every place of the cover is, white being nearest: for the drift. */
export const COVER_FAR = art('cover-far');
/** Somebody of that side in the light of the stage, on nothing. */
export const standing = (f: FactionId): string | undefined => art(`stage-${f}`);
/** The end of a match as this side sees it. */
export const ending = (f: FactionId, won: boolean): string | undefined => art(`result-${f}-${won ? 'won' : 'lost'}`);
