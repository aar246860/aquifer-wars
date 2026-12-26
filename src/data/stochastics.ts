import type { BuildingDef, UnitDef } from './types';

/**
 * Settled rules of the faction, where the specification left something open; tests/stochastics.test.ts
 * holds the code to them:
 * 1. Mutation takes money and worker when the building starts. It is no loss; cancelling gives the worker back.
 * 2. Every attack rolls its variance once, whatever it hits. Workers do not vary.
 * 3. Dodging helps against beams, bullets and shells only, and only where a field of one's own lies.
 * 4. Detection counts from edge to edge, like the range of a weapon. Otherwise a burrowed lurker at the
 *    end of its reach would still stand outside the six tiles of the hall it is taking apart.
 * 5. EnKF looks through wells that were scouted and hold water at the moment it is cast; it detects nothing.
 */
export const STOCHASTIC_BUILDINGS: readonly BuildingDef[] = [
  {
    id: 'prior', faction: 'stochastics', name: '先驗母巢', role: 'hall',
    data: 350, compute: 0, buildTime: 60, hp: 1400, shield: 0, bandwidth: 10, w: 4, h: 3, sight: 10,
    produces: ['seed'], requires: [], field: 8, needsField: false, selfBuild: true, mutation: true, hotkey: 'H',
    blurb: '主堡。生產隨機種子體，提供 10 頻寬與半徑 8 格的空間相關場。',
  },
  {
    id: 'variogram', faction: 'stochastics', name: '變異圖節點', role: 'supply',
    data: 75, compute: 0, buildTime: 16, hp: 260, shield: 0, bandwidth: 8, w: 2, h: 2, sight: 8,
    produces: [], requires: [], field: 6, needsField: true, selfBuild: true, mutation: true, hotkey: 'T',
    blurb: '提供 8 頻寬與半徑 6 格的空間相關場；我軍在場內移速 +15%，並有 15% 機率閃避遠距單體攻擊。',
  },
  {
    id: 'sampler', faction: 'stochastics', name: '隨機採樣井', role: 'extractor',
    data: 50, compute: 0, buildTime: 16, hp: 500, shield: 0, bandwidth: 0, w: 2, h: 2, sight: 6,
    produces: [], requires: [], needsField: false, selfBuild: true, mutation: true, hotkey: 'E',
    blurb: '建於超算節點上，獲取算力經費。',
  },
  {
    id: 'spawner', faction: 'stochastics', name: '蒙地卡羅孵化池', role: 'barracks',
    data: 125, compute: 0, buildTime: 32, hp: 650, shield: 0, bandwidth: 0, w: 3, h: 3, sight: 8,
    produces: ['swarm', 'lurker', 'braid'], requires: ['variogram'], needsField: true, selfBuild: true, mutation: true, hotkey: 'G',
    blurb: '兵營。孵化蒙地卡羅湧群與克利金潛伏者。',
  },
  {
    id: 'assimilator', faction: 'stochastics', name: '貝氏同化核心', role: 'ultimate',
    data: 250, compute: 200, buildTime: 45, hp: 750, shield: 0, bandwidth: 0, w: 3, h: 3, sight: 8,
    produces: [], requires: ['spawner'], needsField: true, selfBuild: true, mutation: true, hotkey: 'C',
    blurb: '終極建築，限建 1 座。解鎖王牌「EnKF 全域資料同化」。',
  },
];

export const STOCHASTIC_UNITS: readonly UnitDef[] = [
  {
    id: 'seed', faction: 'stochastics', name: '隨機種子體', role: 'worker',
    data: 50, compute: 0, bandwidth: 1, buildTime: 12, hp: 35, shield: 0, armor: 'light',
    weapon: { damage: 4, type: 'normal', range: 1.2, cooldown: 1.0, delivery: 'tool' },
    speed: 2.9, sight: 7, radius: 10, turretRate: 0.6, mechanical: false, hotkey: 'E', requires: [],
    blurb: '採集數據。建造時消耗自身，直接突變成建築。', counter: '不適合作戰',
  },
  {
    id: 'swarm', faction: 'stochastics', name: '蒙地卡羅湧群', role: 'line',
    data: 70, compute: 0, bandwidth: 0.5, batch: 2, buildTime: 16, hp: 42, shield: 0, armor: 'light', splashTaken: 0.7,
    weapon: { damage: 8, type: 'normal', range: 1.2, cooldown: 0.75, delivery: 'tool', shieldBonus: { faction: 'analyticals', factor: 0.65 } },
    speed: 3.3, sight: 7, radius: 8, turretRate: 0.9, mechanical: false, hotkey: 'T', requires: [],
    blurb: '一次孵化 2 隻的高速近戰蜂群。命中附帶雜訊霧：目標攻速 -15%，2 秒。受濺射傷害 -30%；對解析派護盾傷害 -35%。', counter: '以數量包圍；怕濺射與堵口',
    variance: true, noise: true,
  },
  {
    id: 'lurker', faction: 'stochastics', name: '克利金潛伏者', role: 'tactical',
    data: 120, compute: 90, bandwidth: 2, buildTime: 28, hp: 115, shield: 0, armor: 'heavy',
    weapon: { damage: 16, type: 'siege', range: 5.5, cooldown: 1.45, delivery: 'spike' },
    speed: 2.4, sight: 9, radius: 14, turretRate: 0.35, mechanical: false, hotkey: 'C', requires: ['sampler'],
    blurb: '潛地後隱形、無法移動，尖刺貫穿直線上所有敵人。視野外 4 格的敵軍顯示為熱區光點。', counter: '伏擊步兵；怕偵測單位與攻城車',
    variance: true, burrow: 1, kriging: 4,
  },
  {
    id: 'braid', faction: 'stochastics', name: '分水體', role: 'tactical',
    data: 100, compute: 40, bandwidth: 2, buildTime: 20, hp: 150, shield: 0, armor: 'light',
    weapon: { damage: 13, type: 'normal', range: 4.5, cooldown: 1.1, delivery: 'bullet' },
    speed: 2.6, sight: 8, radius: 13, turretRate: 0.7, mechanical: false, hotkey: 'F', requires: ['sampler'],
    blurb: '水從地下分路前進，擊中路徑上的整群敵軍。', counter: '剋制密集陣形；站在路徑之間即可避開',
    variance: true,
    skill: { kind: 'braid', name: '多路分水', text: '地面先出現路徑，水再分成兩路、四路前進，擊中路徑上的敵軍。', cooldown: 9, range: 8, radius: 2, damage: 40 },
    research: { cite: 'Dagan & Edery (2024), Advances in Water Resources', doi: '10.1016/j.advwatres.2024.104622', plain: '地下水會不斷分路前進，也留下水從未到過的地方。' },
  },
];

/** Spatial correlation field, for own units that stand in it. */
export const CORRELATION = { speed: 1.15, dodge: 0.15 } as const;

/** Bounds of the factor every attack of a combat unit is multiplied by. */
export const VARIANCE = { min: 0.65, max: 1.35 } as const;

/** Left on whatever a swarm hits: slower fire for a while. Does not stack. */
export const NOISE = { rate: 0.85, duration: 2 } as const;

/** Tiles, edge to edge, within which finished enemy buildings uncover a burrowed unit. Units say so themselves. */
export const DETECTION = { hall: 6, building: 4 } as const;

export const ENKF = {
  /** seconds */
  duration: 9,
  damage: 1.5, speed: 1.2,
  /** tiles around every scouted well */
  reveal: 7,
  /** Splash damage taken while everybody thinks alike. */
  splash: 1.3,
  /** The swarm afterwards: seconds, and its speed. */
  reset: 2.5, resetSpeed: 0.75,
} as const;
