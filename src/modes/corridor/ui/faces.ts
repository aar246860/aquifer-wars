import type { HeroId } from '../sim/roster';
const FILES: Record<string, string> = import.meta.env.MODE === 'beta' ? {} : import.meta.glob('../../../../assets/heroes/faces/*.webp', { eager: true, import: 'default', query: '?url' });
/** The small picture of a hero. */
export const faceOf = (id: HeroId): string => FILES[`../../../../assets/heroes/faces/${id}.webp`] ?? '';
