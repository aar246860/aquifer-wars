import type { BuildingType, FactionId } from './types';

/**
 * The four ultimates. The specification left some points open; they were settled as follows, and
 * tests/ultimates.test.ts holds the code to them:
 * 1. Hits of the airdropped squad pay double resources but no charge, or one drop would pay for the next.
 * 2. Losing the sanctum settles every buffer in full at once: this can kill, and no wave follows.
 * 3. The wave hurts each enemy unit once, never buildings, by half of all buffered damage up to a cap.
 * 4. Compaction takes shields first, like all other damage.
 * 5. The computer builds and uses all of this too, going only by what its own fog shows.
 */
export interface UltimateDef {
  name: string;
  /** For places with room for eight characters. */
  short?: string;
  building: BuildingType;
  /** seconds; the cooldown belongs to the player and survives the loss of the building */
  cooldown: number;
  compute: number;
  /** Distillation charge needed. */
  charge: number;
  /** tiles; 0 for one that covers the whole map and needs no aim */
  radius: number;
  text: string;
}

export const ULTIMATES: Record<FactionId, UltimateDef> = {
  analyticals: {
    name: '延遲達西共鳴核', building: 'sanctum', cooldown: 75, compute: 75, charge: 0, radius: 5.5,
    text: '5 秒內場中我方單位受到的傷害有 70% 延後結算（斷層上 40%），結束時半數化為波前反震敵軍。',
  },
  numerics: {
    name: '全隱式耦合壓密', building: 'thmFoundry', cooldown: 80, compute: 100, charge: 0, radius: 5,
    text: '8 秒內全軍不積 CFL 熱度、攻城車射速 +20%；目標區敵方建築每秒損失 22 點結構，敵軍移速 -45%。',
  },
  agents: {
    name: '神經算子零樣本編排', short: '零樣本編排', building: 'orchestrator', cooldown: 65, compute: 0, charge: 100, radius: 2,
    text: '1.2 秒後空投 3 台蒸餾體與 1 台校正核心，存在 12 秒，免疫幻覺、蒸餾回饋加倍。',
  },
  stochastics: {
    name: 'EnKF 全域資料同化', short: 'EnKF 資料同化', building: 'assimilator', cooldown: 75, compute: 85, charge: 0, radius: 0,
    text: '9 秒內全軍傷害鎖定 1.5 倍、移速 +20%，並照亮已探明井群周圍 7 格；期間受濺射傷害 +30%，結束後湧群減速 2.5 秒。',
  },
};

export const DARCY = {
  /** seconds */
  duration: 5,
  /** Share of the damage that goes into the memory buffer; the field centre decides whether it stands on a fault. */
  stored: 0.7, storedOnFault: 0.4,
  /** Of the buffer: half becomes the wave, 35 % is settled, the rest is dissipated. */
  released: 0.5, settled: 0.35,
  /** The settlement leaves at least this much structure. */
  floor: 1,
  waveRadius: 6.5, waveTime: 0.6, waveCap: 120,
  /** tiles */
  knockback: 1,
} as const;

export const THM = {
  /** seconds */
  duration: 8,
  /** Rams fire this much faster. */
  rate: 1.2,
  /** per second, to every enemy building in the zone */
  damage: 22,
  speedFactor: 0.55,
  /** Seconds for which a ram that fired during the solve has to reassemble its Jacobian. */
  recompile: 4,
} as const;

export const SQUAD = {
  /** seconds */
  telegraph: 1.2, lifetime: 12,
  /** The last seconds, in which it flickers. */
  dissolve: 2,
  boxes: 3, hpFactor: 0.65,
  /** Speed of the calibration core; an ordinary guard has 2.3. */
  coreSpeed: 3.0,
  distillFactor: 2,
} as const;

/** Charge per distillation, and what a full meter holds. */
export const CHARGE = { perDistill: 4, max: 100 } as const;
