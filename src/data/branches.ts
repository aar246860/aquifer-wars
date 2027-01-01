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
  /** Shots at whoever stands in a boundary field, or within `escort` of a unit of the kind `by`: `perTile` more of them go astray for every tile they fly, up to `most`. `masks`: tiles around the hall in which nobody else reads the heads. */
  | { trait: 'HydraulicCloakDeflect'; perTile: number; most: number; by: UnitType; escort: number; masks: number }
  /** Buildings in line with a neighbour at most `gap` tiles away. Units are covered within `cover` of them, and within `patch` of a unit of the kind `by`. */
  | { trait: 'OrthogonalGridCFLBonus'; gap: number; armour: readonly number[]; output: number; most: number; cover: number; shelter: number; by: UnitType; patch: number }
  | { trait: 'IgnoreSubsidencePenalty'; price: number }
  /** Kernel support of units that keep apart: own ones between `near` and `far`, at most `most` of them. One in the implicit stance counts as `anchor`. */
  | { trait: 'KernelSupportShare'; near: number; far: number; most: number; fire: number; shared: number; passed: number; spacing: number; /** damage to force walls */ walls: number; anchor: number }
  /** For every enemy in view, up to `most`. On ground seen for the first time, or where the head is below `dry`, shots miss. */
  | { trait: 'AttentionFocusStack'; reach: number; most: number; fire: number; tempo: number; dry: number; wells: number; miss: number; /** the same in a zone of the other side */ jam: number; /** in sight, to be misled */ phantoms: number; drift: number }
  /** `keep`: what is left of every slowdown and disturbance. A single hit counts in full up to `cap`, beyond it only by `beyond`. */
  | { trait: 'PinnResidualImmunity'; keep: number; drift: number; tempo: number; taken: number; cap: number; beyond: number }
  /** Around every observation node. `pierce`: factor on hits against whoever stands in the zone. */
  | { trait: 'KrigingVarianceReveal'; radius: number; /** around a lurker in the ground */ own: number; sight: number; pierce: number; pace: number }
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
  /** What the key E does with it. Without `first` it is no lasting mode, but done once each time. */
  stance?: { first?: StanceWords; second: StanceWords; weapon?: Partial<WeaponDef> };
}
export interface StanceWords { name: string; text: string; icon: 'deploy' | 'fire' | 'burrow' | 'surface' | 'implicit' | 'wall' }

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
  /** Only at a place that somebody of the own side sees. */
  sight?: boolean;
  with: Readonly<Record<string, number>>;
}

export interface BranchDef {
  id: BranchId;
  faction: FactionId;
  /** The other half of the pair. */
  excludes: BranchId;
  name: string;
  short: string;
  /** How it is played, in one line. */
  play: string;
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
    id: 'lagging', faction: 'analyticals', excludes: 'metamaterial', name: '延遲理論', short: '延遲理論', play: '站定蓄能，一砲打重；被近身就改連射，拖慢對手。', ...PRICE,
    rule: { name: '相位延遲', text: '重擊的四成延後 4 秒結算，並減去一部分；被我方擊中的敵軍，攻速與技能恢復變慢；殘影被擊中就消散。' },
    rules: [{ trait: 'PhaseLagDamageBuffer', over: 10, held: 0.4, settled: 0.88, seconds: 4, lag: 2, rate: 0.86 }],
    morph: {
      unit: 'tide', trait: 'ChargedCannon', name: '蓄能延遲砲', text: '水頭延遲機射程增為 7.5 格，可切換。蓄能：站定 3 秒才射擊，傷害 3 倍；連射：每 1.4 秒一發。', hp: 1,
      weapon: { damage: 18, range: 7.5, cooldown: 3 }, with: { seconds: 3, gain: 2, breaks: 3 },
      stance: { first: { name: '蓄能', text: '站定 3 秒後才射擊，傷害 3 倍；移動或近身受擊，蓄能歸零。', icon: 'deploy' }, second: { name: '連射', text: '每 1.4 秒一發，不必站定；傷害低，用來拖慢敵軍。', icon: 'fire' }, weapon: { cooldown: 1.4 } },
    },
    power: {
      kind: 'inversion', name: '記憶核反演', short: '記憶核反演', text: '區域內我方單位近幾秒承受的傷害，平分回彈給範圍內敵軍，並免去尚未結算的傷害。',
      compute: 60, cooldown: 60, radius: 5, warn: 0.6, lasts: 0.6, with: { share: 1.15, each: 60, memory: 4 },
    },
    weakness: '近身攻擊會打斷蓄能；連續的小傷害不會延後。',
    science: '通量與水力梯度各有一段延遲，水頭因此晚一步才反應。',
  },
  metamaterial: {
    id: 'metamaterial', faction: 'analyticals', excludes: 'lagging', name: '水力超材料', short: '水力超材料', play: '隱形繞到側面，集中打一個目標。', ...PRICE,
    rule: { name: '水力隱形罩', text: '邊界塔力場內與稜鏡周圍，遠處射來的直射會偏折；敵方看不到我方井群的洩降。' },
    rules: [{ trait: 'HydraulicCloakDeflect', perTile: 0.057, most: 0.34, by: 'mirror', escort: 2.75, masks: 12 }],
    morph: {
      unit: 'mirror', trait: 'PrismModes', name: '導流稜鏡', text: '鏡像井召喚師可切換。隱匿：隱形並加速，消耗能量，不能攻擊；聚焦：連續命中同一目標，傷害逐次提高。', hp: 1,
      weapon: { damage: 15 }, with: { found: 2.5, pace: 1.2, area: 1.35, gain: 0.15, stacks: 5, drain: 6, least: 15, calm: 2 },
      stance: { first: { name: '通量聚焦', text: '恢復攻擊；連續命中同一目標，傷害逐次提高。', icon: 'surface' }, second: { name: '導流隱匿', text: '隱形並加速，每秒消耗 6 點能量；無法攻擊，也不再掩護友軍。交戰中不能使用。', icon: 'burrow' } },
    },
    power: {
      kind: 'refraction', name: '空間轉換結界', short: '轉換結界', text: '8 秒內，射向結界的直射四成會偏折，砲擊與技能落點被推到圈外，圈內敵軍減速。',
      compute: 60, cooldown: 60, radius: 5, warn: 0.4, lasts: 8, with: { deflect: 0.4, pace: 0.75 },
    },
    weakness: '濺射、技能、近戰與無網格法不受偏折；隱匿時怕範圍攻擊。',
    science: '異向性的水力傳導係數能讓水流繞過一塊區域，像沒有那塊區域一樣。',
  },
  fdm: {
    id: 'fdm', faction: 'numerics', excludes: 'meshless', name: '有限差分', short: '有限差分', play: '把建築排成網格，守著網格往前推。', ...PRICE,
    rule: { name: 'CFL 穩定鎖定', text: '建築對齊格點相鄰即鎖定，減傷並加快生產；網格覆蓋區內的單位減傷。' },
    rules: [{ trait: 'OrthogonalGridCFLBonus', gap: 1, armour: [1, 0.8, 0.7, 0.65], output: 10, most: 3, cover: 6, shelter: 0.75, by: 'karst', patch: 3 }],
    morph: {
      unit: 'karst', trait: 'FrontalArmour', name: '網格推進裝甲', text: '湧水鑽機正面大幅減傷，並用一小塊網格掩護附近友軍；轉向慢，後方受傷加重。', hp: 1.17,
      weapon: { damage: 15 }, with: { front: 0.57, rear: 1.3, half: 1.05, turn: 0.06 },
    },
    power: {
      kind: 'gridfire', name: '加密格點砲擊', short: '格點砲擊', text: '在看得見的地方依格點落下砲彈；離我方網格越近，落點越密。',
      compute: 65, cooldown: 60, radius: 3.6, warn: 1, lasts: 1.6, sight: true, with: { damage: 18, burst: 0.85, near: 9, middle: 18 },
    },
    weakness: '黏土與斷層上沒有減傷；繞到裝甲後方，或分頭攻擊。',
    science: '時間步長與格距滿足 CFL 條件，顯式差分才會穩定。',
  },
  meshless: {
    id: 'meshless', faction: 'numerics', excludes: 'fdm', name: '無網格法', short: '無網格法', play: '保持間距散開打，不怕壞地形，受傷就重組。', ...PRICE,
    rule: { name: '核函數支援域', text: '免疫下陷、斷層與地形減速；直射不受偏折，也不會被力場牆反射，拆牆更快。單位保持間距時，互相分攤傷害並增加火力。造價 +8%。' },
    rules: [
      { trait: 'IgnoreSubsidencePenalty', price: 1.08 },
      { trait: 'KernelSupportShare', near: 1.05, far: 4.5, most: 4, fire: 0.037, shared: 0.18, passed: 0.8, spacing: 1.45, walls: 7, anchor: 2 },
    ],
    morph: {
      unit: 'upwind', trait: 'MeshlessSkirmisher', name: '無網格散兵', text: '迎風差分步兵移速 +20%、射程 4.1 格，受到的範圍傷害減一成；隱式穩定時成為支撐節點，給友軍的火力支援加倍。', hp: 0.99,
      weapon: { range: 4.1 }, with: { pace: 1.2, area: 0.9 },
      stance: { first: { name: '機動', text: '恢復移速。', icon: 'surface' }, second: { name: '支撐節點', text: '移速 -50%，受到傷害 -35%；給附近友軍的火力支援加倍。', icon: 'implicit' } },
    },
    power: {
      kind: 'reassembly', name: '粒子重構波', short: '粒子重構', text: '範圍內重傷的我方單位拆散 1 秒後在後方重組，恢復結構，敵軍失去目標。',
      compute: 60, cooldown: 60, radius: 5.5, warn: 0.2, lasts: 1, with: { below: 0.45, heal: 0.35, back: 3 },
    },
    weakness: '擠在一起就沒有支援；造價較高，也怕集火。',
    science: '徑向基底函數只看節點之間的距離，不需要網格。',
  },
  attention: {
    id: 'attention', faction: 'agents', excludes: 'pinn', name: '注意力機制', short: '注意力', play: '先看見、先集火；別踏上剛探到的地面。', ...PRICE,
    rule: { name: '權重集中', text: '視野內敵軍越多，傷害與攻速越高；在剛探到的地面或水頭過低處，三成射擊失準。幻覺也累積得較快。' },
    rules: [{ trait: 'AttentionFocusStack', reach: 8.75, most: 8, fire: 0.012, tempo: 0.033, dry: 30, wells: 5, miss: 0.3, jam: 0.45, phantoms: 2, drift: 1.15 }],
    morph: {
      unit: 'graph', trait: 'MultiHeadSniper', name: '多頭狙擊機', text: '圖神經節點射程增為 8.5 格，射擊較慢，結構較弱；可切換一次打三個目標，或全部火力打一個。', hp: 0.85,
      weapon: { damage: 24, range: 8.5, cooldown: 2.6, chain: { reach: 5, shares: [1, 0.6, 0.6] } }, with: {},
      stance: { first: { name: '多頭鎖定', text: '一次打最多三個目標，相距 5 格以內。', icon: 'fire' }, second: { name: '單頭聚焦', text: '全部火力打一個目標，適合重型單位與建築。', icon: 'deploy' }, weapon: { damage: 41, chain: { reach: 0, shares: [1] } } },
    },
    power: {
      kind: 'focus', name: '全域權重聚焦', short: '權重聚焦', text: '6 秒內，全軍對一個目標的傷害 +50%，附近部隊立刻集火。',
      compute: 60, cooldown: 60, radius: 2.5, warn: 0.3, lasts: 6, with: { unit: 1.5, building: 1.5, call: 12 },
    },
    weakness: '抽乾的井群附近與剛探到的地面會失準；對手的觀測節點與成群的殘影也會誤導它。',
    science: '注意力權重只在訓練資料涵蓋的範圍內可靠。',
  },
  pinn: {
    id: 'pinn', faction: 'agents', excludes: 'attention', name: '物理資訊神經網路', short: '物理資訊網路', play: '架盾穩穩推進，打持久戰。', ...PRICE,
    rule: { name: '守恆硬約束', text: '減速與雜訊只剩三成，幻覺累積減少六成五；單次傷害超過 24 點的部分減半。攻速稍慢。' },
    rules: [{ trait: 'PinnResidualImmunity', keep: 0.3, drift: 0.35, tempo: 0.91, taken: 0.98, cap: 24, beyond: 0.5 }],
    morph: {
      unit: 'pinn', trait: 'ConservingGuard', name: '守恆重盾衛隊', text: '物理守恆守衛結構 +15%，替 3.5 格內的友軍承擔一成傷害；架盾時承擔四成，但不能射擊。', hp: 1.15,
      with: { reach: 3.5, share: 0.1, raised: 0.4, passed: 0.7 },
      stance: { first: { name: '射擊', text: '恢復射擊，替友軍承擔一成傷害。', icon: 'fire' }, second: { name: '架盾', text: '替 3.5 格內的友軍承擔四成傷害；停止射擊。', icon: 'wall' } },
    },
    power: {
      kind: 'converge', name: '殘差強制收斂', short: '殘差收斂', text: '清除區內我軍的異常狀態與敵方殘影，恢復部分結構，3.5 秒內大幅減傷。',
      compute: 60, cooldown: 60, radius: 5.5, warn: 0.2, lasts: 3.5, with: { heal: 0.3, taken: 0.72 },
    },
    weakness: '節奏慢、爆發低；用射程或持續的小傷害消耗它。',
    science: '把質量守恆與達西定律的殘差放進損失函數，外推時仍守住物理。',
  },
  kriging: {
    id: 'kriging', faction: 'stochastics', excludes: 'ensemble', name: '地質統計', short: '地質統計', play: '到處布下節點，在節點圈內開戰。', ...PRICE,
    rule: { name: '低變異數區', text: '變異圖節點可設在已探勘的任何地方；節點近 6 格內與潛地的潛伏者近 5 格內，揭露隱匿單位，我軍加速，並對敵軍破甲。' },
    rules: [{ trait: 'KrigingVarianceReveal', radius: 5.75, own: 4.75, sight: 10, pierce: 2.3, pace: 1.28 }],
    morph: {
      unit: 'lurker', trait: 'ConditionalAmbush', name: '條件模擬伏擊者', text: '克利金潛伏者潛地與鑽出快一倍；對低變異數區內的目標必出重擊，停火 3 秒後的第一擊最重。', hp: 1,
      with: { heavy: 1.9, first: 2.5, rest: 3, top: 60 },
    },
    power: {
      kind: 'blockade', name: '克利金反演封鎖', short: '反演封鎖', text: '鎖住滲透路徑：區內敵軍減速、無法採集與生產，隱匿失效。附近的節點越多，持續越久。',
      compute: 60, cooldown: 60, radius: 5.5, warn: 0.5, lasts: 4.8, with: { pace: 0.62, perNode: 1.2, most: 4, reach: 16 },
    },
    weakness: '節點被拆，加成就消失；離開節點作戰沒有優勢。',
    science: '克利金以觀測點推估整個場，離觀測點越近，變異數越小。',
  },
  ensemble: {
    id: 'ensemble', faction: 'stochastics', excludes: 'kriging', name: '序率分析', short: '序率分析', play: '拿結構換殘影，用數量淹沒對手。', ...PRICE,
    rule: { name: '多實現分裂', text: '攻擊或受擊時可能分裂出短暫的殘影；雜訊會擴散到相鄰敵軍。' },
    rules: [{ trait: 'StochasticEnsembleSplit', chance: 0.047, cap: 12, seconds: 6, body: 0.45, fire: 0.45, spread: 1.4 }],
    morph: {
      unit: 'swarm', trait: 'EnsembleSwarm', name: '系綜湧群', text: '蒙地卡羅湧群每次多孵化 1 隻，並能閃避部分直射；單隻較弱，可耗損結構，立刻分裂出殘影。', hp: 0.65,
      with: { more: 1, dodge: 0.165, fire: 0.68, paid: 0.3, wait: 8 },
      stance: { second: { name: '主動分裂', text: '耗損三成結構，立刻分裂出一個殘影；每 8 秒可用一次。', icon: 'implicit' } },
    },
    power: {
      kind: 'storm', name: '蒙地卡羅風暴', short: '蒙地卡羅風暴', text: '7 秒內，區內分裂機率與殘影上限大增，敵方砲擊與技能落點偏移，部分直射落空。',
      compute: 60, cooldown: 60, radius: 6.5, warn: 0.3, lasts: 7, with: { chance: 4, more: 8, miss: 0.16, shift: 2.6 },
    },
    weakness: '怕濺射、格點砲擊與殘差收斂。',
    science: '一個不確定的含水層有很多可能的實現，要看整群結果才知道機率。',
  },
};

export const BRANCH_IDS = Object.keys(BRANCHES) as BranchId[];
/** The two halves of the pair of a faction, in the order in which they are shown. */
export const branchPair = (faction: FactionId): readonly [BranchDef, BranchDef] => {
  const first = BRANCH_IDS.map((id) => BRANCHES[id]).find((b) => b.faction === faction)!;
  return [first, BRANCHES[first.excludes]];
};
