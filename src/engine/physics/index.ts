import type { Sim } from '../sim';
import type { AquiferPhysicsEngine, PhysicsMode } from './engine';
import { LEGACY } from './legacy';

export * from './engine';

export function createPhysics(mode: PhysicsMode, _sim: Sim): AquiferPhysicsEngine {
  if (mode === 'pde2d') throw new Error('pde2d: not built yet');
  return LEGACY;
}
