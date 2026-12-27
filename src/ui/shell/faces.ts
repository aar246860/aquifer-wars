import { SCRIPTS, lineId, type Script } from '../../comms/lines';
import type { Rank } from '../../comms/machine';
import type { FactionId } from '../../data';
import { t } from '../../i18n';

/**
 * Who leads a side: name and office as in the story (src/campaign/cast.ts), and what makes the side different. `says` is a recorded line
 * of the side's headquarters, by rank, occasion and number, with which the leader answers when chosen.
 */
export const FACE: Record<FactionId, { who: string; office: string; says: readonly [Rank, keyof Script, number]; text: string }> = {
  analyticals: { who: t('艾歐斯'), office: t('議長'), says: ['command', 'ready', 2], text: t('護盾會自行回充，工兵放下建築就能離開；建築須在邊界條件塔力場內。') },
  numerics: { who: t('老周'), office: t('工頭'), says: ['command', 'ready', 3], text: t('架設後的攻城車射程極遠，但連續開火會過熱癱瘓；工兵可現場修復。') },
  agents: { who: t('零度'), office: t('首席架構師'), says: ['command', 'annoyed', 1], text: t('黑盒代理機便宜又快，命中還能蒸餾資源；離開校正區久戰會幻覺失控。') },
  stochastics: { who: t('灰霧'), office: t('無署名的訊號'), says: ['command', 'ready', 1], text: t('湧群一次孵化兩隻，傷害隨機；潛伏者潛地隱形伏擊。種子體突變成建築。') },
};

export function answer(f: FactionId): { id: string; text: string } {
  const [rank, part, n] = FACE[f].says;
  return { id: lineId(rank, part, n - 1), text: SCRIPTS[f][rank][part][n - 1] };
}
