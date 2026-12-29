import { ProgressBook } from '../../../campaign/progress';
import type { Scheme } from '../input';
import type { Look } from '../match';
import { WHO } from '../sim/roster';

/** What the corridor remembers on this machine. */
export type Wits = 'easy' | 'even' | 'hard';
export interface Kept { scheme: Scheme; volume: number; music: boolean; wits: Wits; way: 'lot' | 'free'; look: Look }
export const LOOKS: readonly Look[] = ['auto', 'high', 'mid', 'low'];
export const WITS: Record<Wits, readonly [number, number]> = { easy: [0.78, 0.56], even: [0.75, 0.75], hard: [0.62, 1] };
const KEY = 'aquifer_corridor_v1', FIRST: Kept = { scheme: 'hands', volume: 0.7, music: true, wits: 'easy', way: 'lot', look: 'auto' };

export function recall(): Kept {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Kept>;
    return { scheme: k.scheme === 'mouse' ? 'mouse' : 'hands', volume: typeof k.volume === 'number' && k.volume >= 0 && k.volume <= 1 ? k.volume : FIRST.volume, music: k.music !== false, wits: k.wits && Object.hasOwn(WITS, k.wits) ? k.wits : FIRST.wits, way: k.way === 'free' ? 'free' : 'lot', look: LOOKS.find((l) => l === k.look) ?? FIRST.look };
  } catch { return FIRST; }
}
export function keep(k: Kept): void { try { localStorage.setItem(KEY, JSON.stringify(k)); } catch { /* full or forbidden: it holds until the page closes */ } }

/** Who is not to be seen yet: one of the ten would give away how the campaign ends. `&unlock` beside `&debug` opens it for tests. */
export function shutOut(search: string): ReadonlySet<number> {
  const q = new URLSearchParams(search);
  return new Set((q.has('debug') && q.has('unlock')) || new ProgressBook().now.won.includes('unsteady') ? [] : [WHO.shen]);
}
