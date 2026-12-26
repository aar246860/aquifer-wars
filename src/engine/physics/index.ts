import type { Sim } from '../sim';
import type { AquiferPhysicsEngine, PhysicsMode } from './engine';
import { LEGACY } from './legacy';
import { Pde2d } from './pde2d';

export * from './engine';
export type { AquiferField } from './pde2d';

/** `tauQ`: relaxation time of the flux in days, for `pde2d` only. */
export const createPhysics = (mode: PhysicsMode, sim: Sim, tauQ?: number): AquiferPhysicsEngine => (mode === 'pde2d' ? new Pde2d(sim, tauQ) : LEGACY);
