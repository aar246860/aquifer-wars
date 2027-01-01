import type { FactionId } from '../../data';
import type { BranchId } from '../../data/branches';

/**
 * Pictures of the shell, from assets/shell/ (sizes and names: assets/shell/SOURCES.md). Only this file may name them. A picture
 * that is laid over one of the same name is used from the next build on. The beta carries a small cover and small leaders.
 */
const FOUND: Record<string, string> = import.meta.env.MODE === 'beta'
  ? import.meta.glob<string>('../../../assets/shell/beta/*.webp', { eager: true, query: '?url', import: 'default' })
  : import.meta.glob<string>('../../../assets/shell/*.webp', { eager: true, query: '?url', import: 'default' });

/** The leaders of the four sides (assets/leaders/): the plate, what is behind the figure, and the maps that give it depth. */
const LEADERS: Record<string, string> = import.meta.env.MODE === 'beta' ? {} : import.meta.glob<string>('../../../assets/leaders/*.webp', { eager: true, query: '?url', import: 'default' });

/** The cards of the second stages (assets/branches/): a wide picture of each path, and what becomes of its unit. Small enough to go into the beta as well. */
const PATHS: Record<string, string> = import.meta.glob<string>('../../../assets/branches/*.webp', { eager: true, query: '?url', import: 'default' });
export const branchBanner = (id: BranchId): string | undefined => PATHS[`../../../assets/branches/${id}.webp`];
export const branchUnit = (id: BranchId): string | undefined => PATHS[`../../../assets/branches/unit-${id}.webp`];

const art = (name: string): string | undefined => Object.entries(FOUND).find(([path]) => path.split('/').at(-1)!.split('.')[0] === name)?.[1];

export const COVER = art('cover');
/** How near every place of the cover is, white being nearest: for the drift. */
export const COVER_FAR = art('cover-far');
/** The end of a match as this side sees it. */
export const ending = (f: FactionId, won: boolean): string | undefined => art(`result-${f}-${won ? 'won' : 'lost'}`);
/** The leader of a side as a picture: the plate, or the small upright one of the beta. */
export const leader = (f: FactionId): string | undefined => LEADERS[`../../../assets/leaders/${f}.webp`] ?? art(`leader-${f}`);
export const plates = (f: FactionId): { plate: string; back: string; maps: string } => { const of = (part: string): string => LEADERS[`../../../assets/leaders/${f}${part}.webp`]; return { plate: of(''), back: of('-back'), maps: of('-maps') }; };
