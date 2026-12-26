import { ANALYTICAL_UNITS } from './analyticals';
import { NUMERIC_UNITS } from './numerics';
import type { BuildingDef, UnitDef, UnitType } from './types';

/**
 * Settled rules of the faction. The specification left four points open; they were settled as follows,
 * and tests/agents.test.ts holds the code to them:
 * 1. Distillation pays 2 data for a hit on a unit and 1 compute for a hit on a building (DISTILL).
 * 2. Units are printed in 65 % of the average time of their counterparts in the other two factions (PRINT_FACTOR).
 * 3. A guard ends a runaway at once; buildings only keep one from starting (OOD.endsRunaway).
 * 4. Theft takes what is there and stops at 0; no account ever goes negative (DISTILL.floor).
 */
export const PRINT_FACTOR = 0.65;

/** Seconds to print a unit, from the build times of its two counterparts. */
const printTime = (analytical: UnitType, numeric: UnitType): number => {
  const time = (id: UnitType): number => [...ANALYTICAL_UNITS, ...NUMERIC_UNITS].find((u) => u.id === id)!.buildTime;
  return PRINT_FACTOR * ((time(analytical) + time(numeric)) / 2);
};

export const AGENT_BUILDINGS: readonly BuildingDef[] = [
  {
    id: 'datalake', faction: 'agents', name: '資料湖樞紐', role: 'hall',
    data: 400, compute: 0, buildTime: 60, hp: 1300, shield: 0, bandwidth: 10, w: 4, h: 3, sight: 10,
    produces: ['crawler'], requires: [], calibration: 8, needsField: false, selfBuild: false, hotkey: 'H',
    blurb: '主堡。生產爬蟲代理，提供 10 頻寬與半徑 8 格的校正場。',
  },
  {
    id: 'tokenCache', faction: 'agents', name: 'Token 快取站', role: 'supply',
    data: 100, compute: 0, buildTime: 16, hp: 300, shield: 0, bandwidth: 8, w: 2, h: 2, sight: 8,
    produces: [], requires: [], calibration: 7, needsField: false, selfBuild: false, hotkey: 'T',
    blurb: '提供 8 頻寬與半徑 7 格的 OOD 校正區，可向前線推進。',
  },
  {
    id: 'featureWell', faction: 'agents', name: '特徵擷取井', role: 'extractor',
    data: 75, compute: 0, buildTime: 16, hp: 500, shield: 0, bandwidth: 0, w: 2, h: 2, sight: 6,
    produces: [], requires: [], needsField: false, selfBuild: false, hotkey: 'E',
    blurb: '建於超算節點上，獲取算力經費。',
  },
  {
    id: 'proxyPrinter', faction: 'agents', name: '代理模型列印廠', role: 'barracks',
    data: 150, compute: 0, buildTime: 32, hp: 700, shield: 0, bandwidth: 0, w: 3, h: 3, sight: 8,
    produces: ['blackbox', 'pinn', 'graph'], requires: ['tokenCache'], needsField: false, selfBuild: false, hotkey: 'G',
    blurb: '兵營。快速列印黑盒代理機與物理守恆守衛。',
  },
  {
    id: 'orchestrator', faction: 'agents', name: '多代理編排中樞', role: 'ultimate',
    data: 250, compute: 200, buildTime: 45, hp: 750, shield: 0, bandwidth: 0, w: 3, h: 3, sight: 8,
    produces: [], requires: ['proxyPrinter'], calibration: 8, needsField: false, selfBuild: false, hotkey: 'C',
    blurb: '終極建築，限建 1 座。解鎖王牌「神經算子零樣本編排」，並帶半徑 8 格校正場。',
  },
];

export const AGENT_UNITS: readonly UnitDef[] = [
  {
    id: 'crawler', faction: 'agents', name: '爬蟲代理', role: 'worker',
    data: 50, compute: 0, bandwidth: 1, buildTime: printTime('probe', 'rover'), hp: 40, shield: 0, armor: 'light',
    weapon: { damage: 4, type: 'normal', range: 1.5, cooldown: 0.9, delivery: 'tool' },
    speed: 3.0, sight: 7, radius: 10, turretRate: 0.6, mechanical: false, hotkey: 'E', requires: [],
    blurb: '採集與施工。靠近敵方建築 4 格內會持續竊取算力。', counter: '不適合作戰',
    siphon: 4,
  },
  {
    id: 'blackbox', faction: 'agents', name: '黑盒代理機', role: 'line',
    data: 75, compute: 15, bandwidth: 1, buildTime: printTime('theis', 'upwind'), hp: 60, shield: 0, armor: 'light',
    weapon: { damage: 13, type: 'normal', range: 4.5, cooldown: 0.85, delivery: 'beam' },
    speed: 3.0, sight: 8, radius: 11, turretRate: 0.9, mechanical: false, hotkey: 'T', requires: [],
    blurb: '廉價高火力。離開校正區開火會累積幻覺，滿 100 失控 2.5 秒。', counter: '以數量壓制；怕濺射與失去校正',
    ood: true,
  },
  {
    id: 'pinn', faction: 'agents', name: '物理守恆守衛', role: 'tactical',
    data: 140, compute: 110, bandwidth: 2, buildTime: printTime('mirror', 'mesh'), hp: 135, shield: 0, armor: 'heavy',
    weapon: { damage: 18, type: 'siege', range: 5.5, cooldown: 1.4, delivery: 'beam', shieldBonus: { faction: 'analyticals', factor: 1.25 } },
    speed: 2.3, sight: 9, radius: 15, turretRate: 0.35, detect: 6, mechanical: false, hotkey: 'C', requires: ['featureWell'],
    blurb: '半徑 5.5 格的校正環清除友軍幻覺；對解析派護盾傷害 +25%。', counter: '黑盒大軍的錨點，優先保護',
    calibration: 5.5,
  },
  {
    id: 'graph', faction: 'agents', name: '圖神經節點', role: 'tactical',
    data: 110, compute: 60, bandwidth: 2, buildTime: 14, hp: 95, shield: 0, armor: 'light',
    weapon: { damage: 17, type: 'normal', range: 5, cooldown: 1.35, delivery: 'arc', chain: { reach: 2.2, shares: [1, 0.7, 0.5, 0.35] } },
    speed: 2.6, sight: 9, radius: 13, turretRate: 0.9, mechanical: false, hotkey: 'F', requires: ['featureWell'],
    blurb: '電光在相鄰的敵軍之間連續命中四次。', counter: '剋制密集陣形；部隊保持距離即可避開',
    skill: { kind: 'graph', name: '連鎖標記', text: '標記一名敵軍；目標被擊毀時，電光命中相鄰敵軍，標記也會延續。', cooldown: 10, range: 7, radius: 2.4, damage: 24 },
    research: { cite: 'Pang, Du & Zheng (2024), Water Resources Research', doi: '10.1029/2023WR035278', plain: '觀測井連成一張圖，神經網路就能推算物質的來源。' },
  },
];

/** Out-of-distribution hallucination of black-box units. */
export const OOD = {
  max: 100,
  /** points per second, in new territory or while firing without calibration */
  gain: 18,
  /** points per second, under calibration or once the unit stops firing */
  cool: 30,
  /** Ground counts as unfamiliar for this many seconds after it was first seen. */
  freshFor: 15,
  /** A unit is "firing" until this many seconds after its last shot; longer than the black box cooldown. */
  firingWindow: 1.25,
  runaway: 2.5,
  /** What ends a runaway before its time. A building cools, but only prevents. */
  endsRunaway: 'guard',
  afterRunaway: 35,
  /** The glitch effect shows above this value. */
  warn: 60,
} as const;

/** What a hit brings home: 2 data from a unit, 1 compute from a building. The cooldown runs per attacking unit. */
export const DISTILL = {
  data: 2, compute: 1, cooldown: 1.5,
  /** Theft never pushes the victim's account below this. */
  floor: 0,
} as const;
