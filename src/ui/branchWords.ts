import type { BranchId } from '../data/branches';
import { t } from '../i18n';

/** One line for each thing on a card: what it comes to, without numbers. The whole text stands in the data and opens on the card. */
export interface BranchWords { rule: string; unit: string; power: string; weak: string }
export const WORDS: Readonly<Record<BranchId, BranchWords>> = {
  lagging: { rule: t('重擊延後結算並減輕'), unit: t('站定蓄能，一砲重擊'), power: t('近期傷害回彈給敵軍'), weak: t('近身會打斷蓄能；連續的小傷害擋不住') },
  metamaterial: { rule: t('遠處直射遭到偏折'), unit: t('隱匿繞側，聚焦攻擊'), power: t('來襲砲火轉向圈外'), weak: t('濺射、技能、近戰與無網格法都能命中') },
  fdm: { rule: t('相鄰建築鎖定並減傷'), unit: t('正面重甲，掩護友軍'), power: t('沿格點密集落彈'), weak: t('後方怕打，側面不減傷；黏土與斷層上失效') },
  meshless: { rule: t('無視壞地形，分攤傷害'), unit: t('機動散兵，少受濺射傷害'), power: t('重傷單位後撤重組'), weak: t('擠在一起就沒有支援；正面不如有限差分') },
  attention: { rule: t('看見越多，火力越強'), unit: t('超遠射程，三頭鎖定'), power: t('全軍集火單一目標'), weak: t('剛探到的地面與抽乾的井群附近會失準') },
  pinn: { rule: t('減速、雜訊、重擊大減'), unit: t('架盾替友軍擋傷害'), power: t('清除異常並短暫減傷'), weak: t('節奏慢、爆發低；怕長射程與連續小傷害') },
  kriging: { rule: t('節點圈內加速並破甲'), unit: t('節點圈內伏擊更重'), power: t('封鎖採集與生產'), weak: t('節點被拆，加成就消失') },
  ensemble: { rule: t('交戰時分裂出殘影'), unit: t('成群孵化，隨時分裂'), power: t('殘影暴增，敵火落空'), weak: t('怕濺射、格點砲擊與殘差收斂') },
};
