import type { ArmorType, DamageType } from './types';

export const ARMOR_MATRIX: Record<DamageType, Record<ArmorType, number>> = {
  normal: { light: 1.0, heavy: 1.0, building: 1.0 },
  siege: { light: 0.65, heavy: 1.25, building: 1.25 },
};

/** Shields take every damage type at 100%. */
export const SHIELD = {
  damageFactor: 1.0,
  /** seconds without dealing or taking damage before recharge starts */
  outOfCombat: 6,
  /** points per second */
  regen: 4,
  /** share of the maximum shield left on a fault zone */
  faultFactor: 0.7,
} as const;
