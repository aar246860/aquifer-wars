import type { Sim } from '../engine/sim';
import type { Building, Resource } from '../engine/types';
import { BUILDING_MODELS } from './models';

/** Is a worker drawing from this resource right now? */
export function isMined(sim: Sim, r: Resource): boolean {
  const o = r.user ? sim.units.get(r.user)?.orders[0] : undefined;
  return o?.t === 'gather' && o.phase === 'mine' && o.target === r.id;
}

/** Whether the moving part of a building should run. */
export function isRunning(sim: Sim, b: Building): boolean {
  const when = BUILDING_MODELS[b.type].moving?.when;
  if (when === 'mined') { const r = sim.resources.get(b.node); return !!r && isMined(sim, r); }
  if (when === 'producing') return b.queue.length > 0;
  return true;
}

/** Animation frame of a building; a part at rest shows frame 0. */
export function buildingFrame(type: Building['type'], time: number, running: boolean): number {
  const m = BUILDING_MODELS[type].moving;
  return m && running ? Math.floor(time * m.fps) % m.frames : 0;
}
