import { ANALYTICAL_BUILDINGS, ANALYTICAL_UNITS } from './analyticals';
import { AGENT_BUILDINGS, AGENT_UNITS } from './agents';
import { NUMERIC_BUILDINGS, NUMERIC_UNITS } from './numerics';
import { STOCHASTIC_BUILDINGS, STOCHASTIC_UNITS } from './stochastics';
import type { BuildingDef, BuildingType, FactionId, UnitDef, UnitType } from './types';

export * from './types';
export * from './aquifer';
export * from './skills';
export * from './armorMatrix';
export * from './ultimates';
export { CFL, REPAIR } from './numerics';
export { DISTILL, OOD, PRINT_FACTOR } from './agents';
export { CORRELATION, DETECTION, ENKF, NOISE, VARIANCE } from './stochastics';

const byId = <K extends string, T extends { id: K }>(list: readonly T[]): Record<K, T> =>
  Object.fromEntries(list.map((d) => [d.id, d])) as Record<K, T>;

export const UNITS: Record<UnitType, UnitDef> = byId<UnitType, UnitDef>([...ANALYTICAL_UNITS, ...NUMERIC_UNITS, ...AGENT_UNITS, ...STOCHASTIC_UNITS]);
export const BUILDINGS: Record<BuildingType, BuildingDef> = byId<BuildingType, BuildingDef>([
  ...ANALYTICAL_BUILDINGS, ...NUMERIC_BUILDINGS, ...AGENT_BUILDINGS, ...STOCHASTIC_BUILDINGS,
]);

export const buildingFor = (faction: FactionId, role: BuildingDef['role']): BuildingDef =>
  Object.values(BUILDINGS).find((b) => b.faction === faction && b.role === role)!;
export const unitFor = (faction: FactionId, role: 'worker' | 'line'): UnitDef =>
  Object.values(UNITS).find((u) => u.faction === faction && u.role === role)!;

/** Bandwidth taken by one order. */
export const orderBandwidth = (u: UnitDef): number => u.bandwidth * (u.batch ?? 1);

export const ECONOMY = {
  startData: 150,
  startCompute: 0,
  startWorkers: 5,
  maxBandwidth: 60,
  carry: 8,
  /** The central fault field pays more per trip. */
  richCarry: 12,
  dataReserve: 1500,
  computeReserve: 2000,
  /** seconds a worker spends at the source per trip */
  mineTime: 2.8,
  computeTime: 2.0,
  queueLimit: 5,
  cancelBuildRefund: 0.75,
  /** Halls stay this many tiles away from observation wells. */
  hallResourceGap: 3,
  /** Seconds friendly units have to clear a building site. */
  placementGrace: 0.5,
} as const;

export const FACTION_NAME: Record<FactionId, string> = {
  analyticals: '理論解析解派',
  numerics: '數值解派',
  agents: 'AI / SciML 派',
  stochastics: '序率隨機派',
};
/** What the construction field is called, for the factions that need one. */
export const FIELD_NAME: Record<FactionId, string> = { analyticals: '邊界條件塔力場', numerics: '', agents: '', stochastics: '空間相關場' };
