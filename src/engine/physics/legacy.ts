import { onSunkenGround, stepAquifer } from '../aquifer';
import type { AquiferPhysicsEngine } from './engine';

/** The rules the game was balanced with, unchanged: they live in ../aquifer.ts, and this only gives them the common face. */
export const LEGACY: AquiferPhysicsEngine = {
  mode: 'legacy',
  step: stepAquifer,
  sunken: (sim, x, y) => sim.sinks.length > 0 && onSunkenGround(sim, x, y),
  trace: () => undefined,
  field: null,
};
