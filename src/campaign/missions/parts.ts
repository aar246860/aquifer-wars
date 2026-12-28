import type { UnitType } from '../../data';
import { TILE } from '../../engine/constants';
import type { Sim } from '../../engine/sim';
import type { Building, Unit } from '../../engine/types';
import { alive, raise, squad } from '../director';
import { t } from '../../i18n';

/** What several missions of the campaign set up in the same way. */

export type Names = Map<number, { name: string; text?: string }>;

export interface Base { hall: Building; gate: Building; probes: Unit[] }
/** The base of the council in one of the two corners: hall, two towers, a gate and an extractor. */
export function base(sim: Sim, corner: 0 | 1, probes: number): Base {
  const { tx, ty } = sim.layout.starts[corner], way = corner === 0 ? 1 : -1, hall = sim.spawnBuilding(0, 'axiom', tx, ty, true);
  const towers = [raise(sim, 0, 'boundary', tx + (way > 0 ? 5 : -3), ty - way), raise(sim, 0, 'boundary', tx + (way > 0 ? 5 : -3), ty + 4 * way)];
  // Two more behind the hall: room for an army of a dozen beside the workers.
  for (const i of [0, 2]) raise(sim, 0, 'boundary', tx + (way > 0 ? -4 : 6), ty + i * way);
  const gate = raise(sim, 0, 'darcy', towers[1].tx + way, towers[1].ty + 2 * way), node = sim.layout.resources.find((r) => r.res === 'compute' && Math.hypot(r.tx - tx, r.ty - ty) < 10);
  if (node) sim.spawnBuilding(0, 'analyticExtractor', node.tx, node.ty, true);
  sim.fog[0].reveal(hall.x, hall.y, 13);
  return { hall, gate, probes: Array.from({ length: probes }, (_, i) => sim.spawnUnit(0, 'probe', hall.x + (i - (probes - 1) / 2) * 26, hall.y - way * (hall.h * TILE * 0.5 + 38))) };
}

/** The survey car of the observer: whoever loses it has lost the mission. */
export function surveyCar(sim: Sim, names: Names, tx: number, ty: number): Unit {
  const car = squad(sim, 0, ['mirror'], tx, ty)[0];
  Object.assign(car, { hp: 220, maxHp: 220, shield: 120, maxShield: 120 });
  names.set(car.id, { name: t('基準觀測車') });
  return car;
}

/** Our own that fight. */
export const army = (sim: Sim): Unit[] => alive(sim, 0).filter((u) => u.type !== 'probe' && u.type !== 'rover');
/** Workers of ours that draw water. */
export const pumping = (sim: Sim): number => alive(sim, 0).filter((u) => u.orders[0]?.t === 'gather' && sim.resources.get((u.orders[0] as { target: number }).target)?.res === 'data').length;
export const many = <T extends UnitType>(n: number, type: T): T[] => Array<T>(n).fill(type);
/** What is left of it, in percent. */
export const share = (u: { hp: number; maxHp: number }): number => Math.round((100 * u.hp) / u.maxHp);
