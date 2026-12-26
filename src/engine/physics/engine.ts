import type { Sim } from '../sim';
import type { AquiferField } from './field';

/** `legacy`: one level per well, after the rules of the game. `pde2d`: the head field of the whole map, from the groundwater flow equation. */
export type PhysicsMode = 'legacy' | 'pde2d';
export const PHYSICS_MODES: readonly PhysicsMode[] = ['legacy', 'pde2d'];

/**
 * What the match asks of the ground water. It is stepped once per tick, after the workers and before anything moves, and it owns
 * `head` and `drain` of the wells: 0-100 in either mode, so that yield, computer players and gauges need not know which one runs.
 */
export interface AquiferPhysicsEngine {
  readonly mode: PhysicsMode;
  step(sim: Sim): void;
  /** Has the ground given way under this point (px)? */
  sunken(sim: Sim, x: number, y: number): boolean;
  /** State beyond the wells, exact to the last bit, for the fingerprint of the match. The legacy engine has none. */
  trace(): unknown;
  /** The computed field, for whoever draws, measures or exports it. */
  readonly field: AquiferField | null;
}
