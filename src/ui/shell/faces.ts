import { SCRIPTS, lineId } from '../../comms/lines';
import type { Rank } from '../../comms/machine';
import type { FactionId, UnitType } from '../../data';
import { t } from '../../i18n';

/**
 * Who stands for a side: the unit, what it is called on the stage, and what makes the side different. `says` is the recorded line of that
 * unit, by rank and number, with which it answers when it is chosen.
 */
export const FACE: Record<FactionId, { unit: UnitType; who: string; says: readonly [Rank, number]; text: string }> = {
  analyticals: { unit: 'theis', who: t('Theis 尖兵'), says: ['line', 1], text: t('護盾會自行回充，工兵放下建築就能離開；建築須在邊界條件塔力場內。') },
  numerics: { unit: 'mesh', who: t('重裝鑽機組'), says: ['tactical', 1], text: t('架設後的攻城車射程極遠，但連續開火會過熱癱瘓；工兵可現場修復。') },
  agents: { unit: 'blackbox', who: t('黑盒代理機'), says: ['line', 2], text: t('黑盒代理機便宜又快，命中還能蒸餾資源；離開校正區久戰會幻覺失控。') },
  stochastics: { unit: 'lurker', who: t('克利金潛伏者'), says: ['tactical', 1], text: t('湧群一次孵化兩隻，傷害隨機；潛伏者潛地隱形伏擊。種子體突變成建築。') },
};

export function answer(f: FactionId): { id: string; text: string } {
  const [rank, n] = FACE[f].says;
  return { id: lineId(rank, 'ready', n - 1), text: SCRIPTS[f][rank].ready[n - 1] };
}
