import { createRoot } from 'react-dom/client';
import type { Setup } from '../match';
import { HERO_IDS } from '../sim/roster';
import { Corridor } from './Corridor';

/** `?corridor`. With `&debug&picks=eos,zhou,...` it goes straight into that match, for tests and measurements. */
export function openCorridor(root: HTMLElement): void {
  const q = new URLSearchParams(location.search), picks = q.has('debug') ? q.get('picks')?.split(',').map((n) => HERO_IDS.indexOf(n as never)) : undefined;
  const straight: Setup | null = picks?.length === 6 && picks.every((p) => p >= 0) ? { picks, me: Number(q.get('me') ?? 0) || 0, seed: Number(q.get('seed') ?? 7) || 7, wits: [0.8, 0.8] } : null;
  createRoot(root).render(<Corridor straight={straight} />);
}
