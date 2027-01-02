import type { CursorMode } from './game';

/** The shapes of the pointer; cursors.css draws them. `pan` is the seventh, for a hand that moves the ground. */
export type Pointer = 'default' | 'ally' | 'attack' | 'move' | 'ability' | 'invalid' | 'pan';

export interface Scene {
  panning: boolean; watching: boolean;
  /** A shot of the story is on, or the match stands still: a click gives no order. */
  still: boolean;
  mode: CursorMode['m'];
  /** `own` also stands for an ally: nobody shoots at either. */
  over: 'ground' | 'own' | 'foe' | 'resource';
  /** Units of the player are selected, and there are workers among them. */
  armed: boolean; workers: boolean;
  /** The armed command would be refused here. */
  barred: boolean;
}

/** Which one stands for what a click at this place would do: the left button for an armed command, else the right one. */
export function pointerFor(s: Scene): Pointer {
  if (s.panning) return 'pan';
  if (s.watching) return s.over === 'ground' ? 'pan' : 'ally';
  if (s.still) return 'default';
  if (s.barred) return 'invalid';
  switch (s.mode) {
    case 'amove': return 'attack';
    case 'build': case 'cast': case 'skill': case 'ultimate': case 'power': return 'ability';
    case 'move': case 'patrol': case 'gather': case 'repair': case 'rally': return 'move';
    case 'none':
  }
  if (s.over === 'foe') return s.armed ? 'attack' : 'default';
  if (s.over === 'resource') return s.workers ? 'move' : 'default';
  return s.over === 'own' ? 'ally' : 'default';
}
