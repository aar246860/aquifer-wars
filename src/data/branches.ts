import type { BuildingDef, FactionId, UnitType, WeaponDef } from './types';

/**
 * The second stage of every faction: a pair of branches, of which one can be had and the other is then locked for good.
 * Declarations only. A trait is named here together with its numbers; what it does is in src/engine/traits/.
 */
export type BranchId = 'lagging' | 'metamaterial' | 'fdm' | 'meshless' | 'attention' | 'pinn' | 'kriging' | 'ensemble';

/** Rules that a branch rewrites. Seconds, tiles and shares, unless it says otherwise. */
export type RuleSpec =
  /** Hits above `over` points: the share `held` is put off and paid over `seconds`, and only `settled` of it. Whoever we hit fires at `rate` for `lag` seconds and does not recharge. */
  | { trait: 'PhaseLagDamageBuffer'; over: number; held: number; settled: number; seconds: number; lag: number; rate: number }
  /** Shots at whoever stands in a boundary field, or within `escort` of a unit of the kind `by`: `perTile` more of them go astray for every tile they fly, up to `most`. */
  | { trait: 'HydraulicCloakDeflect'; perTile: number; most: number; by: UnitType; escort: number }
  /** Buildings in line with a neighbour at most `gap` tiles away. Units are covered within `cover` of them, and within `patch` of a unit of the kind `by`. */
  | { trait: 'OrthogonalGridCFLBonus'; gap: number; armour: readonly number[]; output: number; most: number; cover: number; shelter: number; by: UnitType; patch: number }
  | { trait: 'IgnoreSubsidencePenalty'; price: number }
  /** Kernel support of units that keep apart: own ones between `near` and `far`, at most `most` of them. */
  | { trait: 'KernelSupportShare'; near: number; far: number; most: number; fire: number; shared: number; passed: number; spacing: number }
  /** For every enemy in view, up to `most`. On ground seen for the first time, or where the head is below `dry`, shots miss. */
  | { trait: 'AttentionFocusStack'; reach: number; most: number; fire: number; tempo: number; dry: number; wells: number; miss: number; drift: number }
  /** `keep`: what is left of every slowdown and disturbance. A single hit counts in full up to `cap`, beyond it only by `beyond`. */
  | { trait: 'PinnResidualImmunity'; keep: number; drift: number; tempo: number; taken: number; cap: number; beyond: number }
  /** Around every observation node. `pierce`: factor on hits against whoever stands in the zone. */
  | { trait: 'KrigingVarianceReveal'; radius: number; sight: number; pierce: number; pace: number }
  /** `cap`: phantoms of one side at a time. */
  | { trait: 'StochasticEnsembleSplit'; chance: number; cap: number; seconds: number; body: number; fire: number; spread: number };

/** What becomes of one kind of unit. `weapon` replaces parts of its own. */
export interface MorphSpec {
  unit: UnitType;
  trait: 'ChargedCannon' | 'PrismModes' | 'FrontalArmour' | 'MeshlessSkirmisher' | 'MultiHeadSniper' | 'ConservingGuard' | 'ConditionalAmbush' | 'EnsembleSwarm';
  name: string;
  text: string;
  hp: number;
  weapon?: Partial<WeaponDef>;
  /** The numbers of the trait. */
  with: Readonly<Record<string, number>>;
}

export type PowerKind = 'inversion' | 'refraction' | 'gridfire' | 'reassembly' | 'focus' | 'converge' | 'blockade' | 'storm';
export interface PowerSpec {
  kind: PowerKind;
  name: string;
  /** For places with room for eight characters. */
  short: string;
  text: string;
  compute: number;
  cooldown: number;
  radius: number;
  /** Seconds until it begins, and for how long it goes on. */
  warn: number;
  lasts: number;
  with: Readonly<Record<string, number>>;
}

export interface BranchDef {
  id: BranchId;
  faction: FactionId;
  /** The other half of the pair. */
  excludes: BranchId;
  name: string;
  short: string;
  /** Finished buildings that it takes, besides a hall. */
  requires: readonly BuildingDef['role'][];
  data: number;
  compute: number;
  seconds: number;
  rule: { name: string; text: string };
  rules: readonly RuleSpec[];
  morph: MorphSpec;
  power: PowerSpec;
  /** What beats it, in one line. */
  weakness: string;
  /** The hydrology behind it, in one line. */
  science: string;
}

const REQUIRES = ['barracks', 'extractor'] as const;
const PRICE = { requires: REQUIRES, data: 125, compute: 75, seconds: 30 } as const;

export const BRANCHES: Record<BranchId, BranchDef> = {
  lagging: {
    id: 'lagging', faction: 'analyticals', excludes: 'metamaterial', name: '延遲理論', short: '延遲理論', ...PRICE,
    rule: { name: '相位延遲', text: '重擊的四成延後 4 秒結算；被我方擊中的敵軍，攻速與技能恢復都會變慢。' },
    rules: [{ trait: 'PhaseLagDamageBuffer', over: 10, held: 0.4, settled: 0.78, seconds: 4, lag: 2, rate: 0.82 }],
    morph: {
      unit: 'tide', trait: 'ChargedCannon', name: '蓄能延遲砲', text: '水頭延遲機射程增為 7.5 格；靜止蓄能 3 秒，傷害最高 3.6 倍。', hp: 1,
      weapon: { damage: 16.5, range: 7.5, cooldown: 3 }, with: { seconds: 3, gain: 2.6, breaks: 3 },
    },
    power: {
      kind: 'inversion', name: '記憶核反演', short: '記憶核反演', text: '區域內我方單位近幾秒承受的傷害，按比例回彈給範圍內敵軍。',
      compute: 60, cooldown: 60, radius: 5, warn: 0.6, lasts: 0.6, with: { share: 1.3, each: 60, memory: 4 },
    },
    weakness: '近身攻擊會打斷蓄能；連續的小傷害不會延後。',
    science: '通量與水力梯度各有一段延遲，水頭因此晚一步才反應。',
  },
  metamaterial: {
    id: 'metamaterial', faction: 'analyticals', excludes: 'lagging', name: '水力超材料', short: '水力超材料', ...PRICE,
    rule: { name: '水力隱形罩', text: '邊界塔力場內與稜鏡周圍，遠處射來的直射會偏折；敵方看不到我方井群的洩降。' },
    rules: [{ trait: 'HydraulicCloakDeflect', perTile: 0.055, most: 0.33, by: 'mirror', escort: 3.5 }],
    morph: {
      unit: 'mirror', trait: 'PrismModes', name: '導流稜鏡', text: '鏡像井召喚師可切換：隱匿時加速且隱形，聚焦時連續命中同一目標，傷害逐次提高。', hp: 1,
      weapon: { damage: 10 }, with: { found: 2.5, pace: 1.2, area: 1.35, gain: 0.15, stacks: 5 },
    },
    power: {
      kind: 'refraction', name: '空間轉換結界', short: '轉換結界', text: '8 秒內，射向結界的直射大多偏折，砲擊與技能落點被推到圈外，圈內敵軍減速。',
      compute: 60, cooldown: 60, radius: 5, warn: 0.4, lasts: 8, with: { deflect: 0.62, pace: 0.75 },
    },
    weakness: '濺射、技能、近戰與無網格法不受偏折；隱匿時受到的傷害加重。',
    science: '異向性的水力傳導係數能讓水流繞過一塊區域，像沒有那塊區域一樣。',
  },
  fdm: {
    id: 'fdm', faction: 'numerics', excludes: 'meshless', name: '有限差分', short: '有限差分', ...PRICE,
    rule: { name: 'CFL 穩定鎖定', text: '建築對齊格點相鄰即鎖定，減傷並加快生產；網格覆蓋區內的單位減傷。' },
    rules: [{ trait: 'OrthogonalGridCFLBonus', gap: 1, armour: [1, 0.8, 0.7, 0.65], output: 10, most: 3, cover: 6, shelter: 0.68, by: 'karst', patch: 3 }],
    morph: {
      unit: 'karst', trait: 'FrontalArmour', name: '網格推進裝甲', text: '湧水鑽機正面大幅減傷，並帶著一小塊網格前進；轉向慢，背面受傷加重。', hp: 1.2,
      weapon: { damage: 16.5 }, with: { front: 0.68, rear: 1.3, half: 1.05, turn: 0.06 },
    },
    power: {
      kind: 'gridfire', name: '加密格點砲擊', short: '格點砲擊', text: '砲彈依格點落下；目標離我方網格愈近，落點愈密。',
      compute: 65, cooldown: 60, radius: 3.6, warn: 1, lasts: 1.6, with: { damage: 23, burst: 0.85, near: 9, middle: 18 },
    },
    weakness: '黏土與斷層上沒有減傷；繞到裝甲背後，或分頭攻擊。',
    science: '時間步長與格距滿足 CFL 條件，顯式差分才會穩定。',
  },
  meshless: {
    id: 'meshless', faction: 'numerics', excludes: 'fdm', name: '無網格法', short: '無網格法', ...PRICE,
    rule: { name: '核函數支援域', text: '免疫下陷、裂縫與地形減速，直射不受偏折；單位保持間距時，互相分攤傷害並增加火力。造價 +5%。' },
    rules: [
      { trait: 'IgnoreSubsidencePenalty', price: 1.05 },
      { trait: 'KernelSupportShare', near: 1.05, far: 4.5, most: 4, fire: 0.04, shared: 0.2, passed: 0.8, spacing: 1.45 },
    ],
    morph: {
      unit: 'upwind', trait: 'MeshlessSkirmisher', name: '無網格散兵', text: '迎風差分步兵移速 +20%、射程 4.5 格，受到的範圍傷害減三成。', hp: 1,
      weapon: { range: 4.5 }, with: { pace: 1.2, area: 0.7 },
    },
    power: {
      kind: 'reassembly', name: '粒子重構波', short: '粒子重構', text: '範圍內重傷的我方單位拆散 1 秒後在後方重組，恢復結構，敵軍失去目標。',
      compute: 60, cooldown: 60, radius: 5.5, warn: 0.2, lasts: 1, with: { below: 0.45, heal: 0.35, back: 3 },
    },
    weakness: '擠在一起就沒有支援；正面硬拚不如有限差分。',
    science: '徑向基底函數只看節點之間的距離，不需要網格。',
  },
  attention: {
    id: 'attention', faction: 'agents', excludes: 'pinn', name: '注意力機制', short: '注意力', ...PRICE,
    rule: { name: '權重集中', text: '視野內敵軍愈多，傷害與攻速愈高；在陌生地面或水頭過低處會外推失準。' },
    rules: [{ trait: 'AttentionFocusStack', reach: 9, most: 8, fire: 0.016, tempo: 0.016, dry: 30, wells: 5, miss: 0.3, drift: 1.15 }],
    morph: {
      unit: 'graph', trait: 'MultiHeadSniper', name: '多頭狙擊機', text: '圖神經節點射程增為 8.5 格，一次鎖定最多三個相距很遠的目標；結構較弱。', hp: 0.85,
      weapon: { damage: 22, range: 8.5, cooldown: 2.6, chain: { reach: 5, shares: [1, 0.6, 0.6] } }, with: {},
    },
    power: {
      kind: 'focus', name: '全域權重聚焦', short: '權重聚焦', text: '6 秒內，全軍對一個目標的傷害 +35%，附近部隊立刻集火。',
      compute: 60, cooldown: 60, radius: 2.5, warn: 0.3, lasts: 6, with: { unit: 1.35, building: 1.35, call: 12 },
    },
    weakness: '抽乾的井群附近與剛探到的地面會失準；對手的觀測節點周圍沒有加成。',
    science: '注意力權重只在訓練資料涵蓋的範圍內可靠。',
  },
  pinn: {
    id: 'pinn', faction: 'agents', excludes: 'attention', name: '物理資訊神經網路', short: '物理資訊網路', ...PRICE,
    rule: { name: '守恆硬約束', text: '減速、雜訊與幻覺只剩三成，單次重擊有上限；攻速稍慢。' },
    rules: [{ trait: 'PinnResidualImmunity', keep: 0.3, drift: 0.35, tempo: 0.96, taken: 0.98, cap: 24, beyond: 0.5 }],
    morph: {
      unit: 'pinn', trait: 'ConservingGuard', name: '守恆重盾衛隊', text: '物理守恆守衛結構 +15%，替 3.5 格內的友軍承擔兩成傷害。', hp: 1.15,
      with: { reach: 3.5, share: 0.2, passed: 0.75 },
    },
    power: {
      kind: 'converge', name: '殘差強制收斂', short: '殘差收斂', text: '清除區內我軍的異常狀態與敵方殘影，恢復部分結構，3.5 秒內大幅減傷。',
      compute: 60, cooldown: 60, radius: 5.5, warn: 0.2, lasts: 3.5, with: { heal: 0.35, taken: 0.65 },
    },
    weakness: '節奏慢、爆發低；用射程或持續的小傷害消耗它。',
    science: '把質量守恆與達西定律的殘差寫進損失函數，外推時仍守住物理。',
  },
  kriging: {
    id: 'kriging', faction: 'stochastics', excludes: 'ensemble', name: '地質統計', short: '地質統計', ...PRICE,
    rule: { name: '低變異數區', text: '變異圖節點可設在已探勘的任何地方；周圍揭露隱匿單位，我軍加速，並對區內敵軍破甲。' },
    rules: [{ trait: 'KrigingVarianceReveal', radius: 11.5, sight: 10, pierce: 1.5, pace: 1.08 }],
    morph: {
      unit: 'lurker', trait: 'ConditionalAmbush', name: '條件模擬伏擊者', text: '克利金潛伏者潛地與鑽出快一倍；對低變異數區內的目標必出重擊。', hp: 1,
      with: { heavy: 1.35, first: 2.6, rest: 3 },
    },
    power: {
      kind: 'blockade', name: '克利金反演封鎖', short: '反演封鎖', text: '鎖住滲透路徑：區內敵軍減速、無法採集與生產，隱匿失效。附近的節點愈多，持續愈久。',
      compute: 60, cooldown: 60, radius: 5.5, warn: 0.5, lasts: 4.8, with: { pace: 0.5, perNode: 1.2, most: 4, reach: 16 },
    },
    weakness: '節點被拆，加成就消失；離開節點作戰沒有優勢。',
    science: '克利金以觀測點推估整個場，離觀測點愈近，變異數愈小。',
  },
  ensemble: {
    id: 'ensemble', faction: 'stochastics', excludes: 'kriging', name: '序率分析', short: '序率分析', ...PRICE,
    rule: { name: '多實現分裂', text: '攻擊或受擊時可能分裂出短暫的殘影；雜訊會擴散到相鄰敵軍。' },
    rules: [{ trait: 'StochasticEnsembleSplit', chance: 0.035, cap: 12, seconds: 6, body: 0.45, fire: 0.45, spread: 1.4 }],
    morph: {
      unit: 'swarm', trait: 'EnsembleSwarm', name: '系綜湧群', text: '蒙地卡羅湧群每批多孵化 1 隻，並能閃避部分直射；單隻較弱。', hp: 0.72,
      with: { more: 1, dodge: 0.12, fire: 0.94 },
    },
    power: {
      kind: 'storm', name: '蒙地卡羅風暴', short: '蒙地卡羅風暴', text: '7 秒內，區內分裂機率與殘影上限大增，敵方砲擊與技能落點偏移，部分直射落空。',
      compute: 60, cooldown: 60, radius: 6.5, warn: 0.3, lasts: 7, with: { chance: 3, more: 8, miss: 0.15, shift: 2.6 },
    },
    weakness: '怕濺射、格點砲擊與殘差收斂。',
    science: '一個不確定的含水層有許多可能的實現，要看整群結果才知道機率。',
  },
};

export const BRANCH_IDS = Object.keys(BRANCHES) as BranchId[];
/** The two halves of the pair of a faction, in the order in which they are shown. */
export const branchPair = (faction: FactionId): readonly [BranchDef, BranchDef] => {
  const first = BRANCH_IDS.map((id) => BRANCHES[id]).find((b) => b.faction === faction)!;
  return [first, BRANCHES[first.excludes]];
};
