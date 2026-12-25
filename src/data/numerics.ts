import type { BuildingDef, UnitDef } from './types';

export const NUMERIC_BUILDINGS: readonly BuildingDef[] = [
  {
    id: 'command', faction: 'numerics', name: '指揮總站', role: 'hall',
    data: 400, compute: 0, buildTime: 60, hp: 1500, shield: 0, bandwidth: 10, w: 4, h: 3, sight: 10,
    produces: ['rover'], requires: [], needsField: false, selfBuild: false, hotkey: 'H',
    blurb: '主堡。回收資源、生產網格裝甲車，提供 10 頻寬。',
  },
  {
    id: 'server', faction: 'numerics', name: '分散式伺服器', role: 'supply',
    data: 100, compute: 0, buildTime: 16, hp: 400, shield: 0, bandwidth: 8, w: 2, h: 2, sight: 7,
    produces: [], requires: [], needsField: false, selfBuild: false, hotkey: 'T',
    blurb: '提供 8 頻寬。',
  },
  {
    id: 'refinery', faction: 'numerics', name: '超算精煉站', role: 'extractor',
    data: 75, compute: 0, buildTime: 16, hp: 600, shield: 0, bandwidth: 0, w: 2, h: 2, sight: 6,
    produces: [], requires: [], needsField: false, selfBuild: false, hotkey: 'E',
    blurb: '建於超算節點上，獲取算力經費。',
  },
  {
    id: 'fvm', faction: 'numerics', name: '有限體積重工', role: 'barracks',
    data: 150, compute: 0, buildTime: 32, hp: 800, shield: 0, bandwidth: 0, w: 3, h: 3, sight: 8,
    produces: ['upwind', 'mesh'], requires: ['server'], needsField: false, selfBuild: false, hotkey: 'G',
    blurb: '兵營。生產迎風差分步兵與加密網格攻城車。',
  },
  {
    id: 'thmFoundry', faction: 'numerics', name: '耦合多物理重工', role: 'ultimate',
    data: 250, compute: 200, buildTime: 45, hp: 850, shield: 0, bandwidth: 0, w: 3, h: 3, sight: 8,
    produces: [], requires: ['fvm'], needsField: false, selfBuild: false, hotkey: 'C',
    blurb: '終極建築，限建 1 座。解鎖王牌「全隱式耦合壓密」。',
  },
];

export const NUMERIC_UNITS: readonly UnitDef[] = [
  {
    id: 'rover', faction: 'numerics', name: '網格裝甲車', role: 'worker',
    data: 50, compute: 0, bandwidth: 1, buildTime: 12, hp: 50, shield: 0, armor: 'light',
    weapon: { damage: 5, type: 'normal', range: 1.2, cooldown: 1.0, delivery: 'tool' },
    speed: 2.7, sight: 7, radius: 10, turretRate: 0.6, mechanical: true, hotkey: 'E', requires: [],
    blurb: '採集、留守施工，並可現場修復機械單位與建築。', counter: '不適合作戰',
  },
  {
    id: 'upwind', faction: 'numerics', name: '迎風差分步兵', role: 'line',
    data: 60, compute: 0, bandwidth: 1, buildTime: 15, hp: 65, shield: 0, armor: 'light',
    weapon: { damage: 9, type: 'normal', range: 4.0, cooldown: 0.9, delivery: 'bullet' },
    speed: 2.7, sight: 8, radius: 11, turretRate: 0.8, mechanical: false, hotkey: 'T', requires: [],
    blurb: '隱式穩定模式：移速減半、減傷 35%。', counter: '掩護後方攻城車；單挑不敵 Theis 尖兵',
    implicit: { speedFactor: 0.5, damageFactor: 0.65 },
  },
  {
    id: 'mesh', faction: 'numerics', name: '加密網格攻城車', role: 'siege',
    data: 150, compute: 100, bandwidth: 2, buildTime: 34, hp: 160, shield: 0, armor: 'heavy',
    weapon: { damage: 18, type: 'normal', range: 5.5, cooldown: 1.6, delivery: 'shell', heat: 6 },
    speed: 2.0, sight: 9, radius: 16, turretRate: 0.3, detect: 6, mechanical: true, hotkey: 'C', requires: ['refinery'],
    blurb: '架設後射程 9.5 格並造成濺射，每發 +22 CFL 熱度。', counter: '剋制建築與密集陣形；近身與分散走位可破解',
    siege: {
      transformTime: 1.5,
      weapon: {
        damage: 42, type: 'siege', range: 9.5, cooldown: 2.4, delivery: 'arty', heat: 22,
        splash: [{ radius: 0.6, share: 1 }, { radius: 1.1, share: 0.5 }, { radius: 1.6, share: 0.25 }],
      },
    },
  },
];

export const CFL = {
  max: 100,
  /** The heat bar turns orange-red and blinks above this value. */
  warn: 60,
  /** Seconds without firing before the heat starts to drop; longer than the siege cooldown. An ordered ceasefire skips it. */
  coolDelay: 3,
  /** heat per second */
  coolRate: 16,
  /** seconds of paralysis at 100 heat */
  overheatStun: 3,
  /** Heat left after the paralysis, so overheating never pays off compared with a ceasefire. */
  afterStun: 40,
} as const;

export const REPAIR = { hpPerSecond: 12, hpPerData: 4 } as const;
