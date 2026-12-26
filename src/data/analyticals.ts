import type { BuildingDef, UnitDef } from './types';

export const ANALYTICAL_BUILDINGS: readonly BuildingDef[] = [
  {
    id: 'axiom', faction: 'analyticals', name: '公理堂', role: 'hall',
    data: 400, compute: 0, buildTime: 60, hp: 750, shield: 750, bandwidth: 10, w: 4, h: 3, sight: 10,
    produces: ['probe'], requires: [], needsField: false, selfBuild: true, hotkey: 'H',
    blurb: '主堡。回收資源、生產微元探針，提供 10 頻寬。',
  },
  {
    id: 'boundary', faction: 'analyticals', name: '邊界條件塔', role: 'supply',
    data: 100, compute: 0, buildTime: 16, hp: 200, shield: 200, bandwidth: 8, w: 2, h: 2, sight: 8,
    produces: [], requires: [], field: 6, needsField: false, selfBuild: true, hotkey: 'T',
    blurb: '提供 8 頻寬與半徑 6 格的建造力場。',
  },
  {
    id: 'analyticExtractor', faction: 'analyticals', name: '算力擷取塔', role: 'extractor',
    data: 75, compute: 0, buildTime: 16, hp: 300, shield: 300, bandwidth: 0, w: 2, h: 2, sight: 6,
    produces: [], requires: [], needsField: true, selfBuild: true, hotkey: 'E',
    blurb: '建於超算節點上，獲取算力經費。',
  },
  {
    id: 'darcy', faction: 'analyticals', name: '達西定律門', role: 'barracks',
    data: 150, compute: 0, buildTime: 32, hp: 400, shield: 400, bandwidth: 0, w: 3, h: 3, sight: 8,
    produces: ['theis', 'mirror', 'tide'], requires: ['boundary'], needsField: true, selfBuild: true, hotkey: 'G',
    blurb: '兵營。生產 Theis 尖兵與鏡像井召喚師。',
  },
  {
    id: 'sanctum', faction: 'analyticals', name: '記憶核聖殿', role: 'ultimate',
    data: 250, compute: 200, buildTime: 45, hp: 400, shield: 400, bandwidth: 0, w: 3, h: 3, sight: 8,
    produces: [], requires: ['darcy'], needsField: true, selfBuild: true, hotkey: 'C',
    blurb: '終極建築，限建 1 座。解鎖王牌「延遲達西共鳴核」。',
  },
];

export const ANALYTICAL_UNITS: readonly UnitDef[] = [
  {
    id: 'probe', faction: 'analyticals', name: '微元探針', role: 'worker',
    data: 50, compute: 0, bandwidth: 1, buildTime: 12, hp: 20, shield: 20, armor: 'light',
    weapon: { damage: 5, type: 'normal', range: 1.2, cooldown: 1.0, delivery: 'tool' },
    speed: 2.8, sight: 7, radius: 9, turretRate: 0.6, mechanical: false, hotkey: 'E', requires: [],
    blurb: '採集資源；放下建築投影後即可離開。', counter: '不適合作戰',
  },
  {
    id: 'theis', faction: 'analyticals', name: 'Theis 尖兵', role: 'line',
    data: 100, compute: 25, bandwidth: 2, buildTime: 18, hp: 80, shield: 60, armor: 'light',
    weapon: { damage: 14, type: 'normal', range: 4.5, cooldown: 1.1, delivery: 'beam' },
    speed: 2.6, sight: 8, radius: 14, turretRate: 0.9, mechanical: false, hotkey: 'T', requires: [],
    blurb: '零延遲瞬發光束，前中期核心。', counter: '剋制迎風差分步兵；避免正面進入架設後的攻城車射程',
  },
  {
    id: 'mirror', faction: 'analyticals', name: '鏡像井召喚師', role: 'tactical',
    data: 125, compute: 100, bandwidth: 2, buildTime: 26, hp: 60, shield: 80, armor: 'light',
    weapon: { damage: 10, type: 'normal', range: 5.5, cooldown: 1.3, delivery: 'beam' },
    speed: 2.4, sight: 9, radius: 14, turretRate: 0.6, detect: 6, mechanical: false, hotkey: 'C', requires: ['analyticExtractor'],
    blurb: '邊界力場牆：阻擋行軍並吸收砲火，四成傷害會反射回去。', counter: '以力場牆切斷敵方步兵與攻城車',
    wall: {
      energy: 50, maxEnergy: 100, startEnergy: 60, regen: 1,
      tiles: 3, duration: 8, cooldown: 14, hp: 240, castRange: 6,
    },
    research: { cite: 'Lin et al. (2025), Advances in Water Resources', doi: '10.1016/j.advwatres.2025.104977', plain: '在邊界的另一側放一口鏡像的井，就能用公式計算地下水。' },
  },
  {
    id: 'tide', faction: 'analyticals', name: '水頭延遲機', role: 'tactical',
    data: 115, compute: 70, bandwidth: 2, buildTime: 24, hp: 80, shield: 70, armor: 'light',
    weapon: { damage: 12, type: 'normal', range: 5, cooldown: 1.2, delivery: 'beam' },
    speed: 2.5, sight: 8, radius: 14, turretRate: 0.6, mechanical: true, hotkey: 'F', requires: ['analyticExtractor'],
    blurb: '推開敵軍，1 秒後再全部吸回中心，適合接上範圍攻擊。', counter: '剋制密集陣形；推開後立即離開範圍即可避開',
    skill: { kind: 'tide', name: '水頭升降', text: '先推開範圍內的敵軍，1 秒後全部吸回中心；吸回的每名敵軍都會增加傷害。', cooldown: 12, range: 7, radius: 2.5, damage: 12 },
    research: { cite: 'Lin & Kurylyk (2026), Journal of Hydrology', doi: '10.1016/j.jhydrol.2026.134913', plain: '水位隨時間升降時，水的前進會比水壓的變化慢一步，水位的升降也因此變小、變慢。' },
  },
];
