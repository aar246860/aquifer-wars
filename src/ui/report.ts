import { version } from '../../package.json';
import { FACTION_NAME } from '../data';
import type { Sim } from '../engine/sim';
import type { Stats } from '../engine/types';
import { SIDE } from './spectate';
import { DIFFICULTIES, MAPS, type Difficulty } from './setup';

export const VERSION = version;

export const clock = (s: number): string => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Own figure first, then the computer's. */
export const statRows = (a: Stats, b: Stats): [string, number, number][] => [
  ['採集資源', a.mined, b.mined], ['生產單位', a.trained, b.trained], ['完成建築', a.built, b.built],
  ['擊毀單位', a.unitsKilled, b.unitsKilled], ['摧毀建築', a.buildingsRazed, b.buildingsRazed],
  ['損失單位', a.unitsLost, b.unitsLost], ['造成傷害', Math.round(a.damage), Math.round(b.damage)], ['施放王牌', a.ultimates, b.ultimates],
];

/** What a tester pastes into a message: facts of this match only, nothing about the person or the machine. */
export function matchReport(sim: Sim, seed: number, staged: boolean, difficulty: Difficulty = 'standard', watched = false): string {
  const [me, foe] = sim.players, { winner } = sim;
  const result = winner === null ? '進行中' : winner === 'draw' ? '同歸於盡' : watched ? `${SIDE[winner]} 勝利` : winner === 0 ? '勝利' : '戰敗';
  return [
    `AQUIFER WARS 戰報（版本 ${VERSION}）`,
    watched ? `電腦觀戰（${DIFFICULTIES[difficulty].name}）　${SIDE[0]}：${FACTION_NAME[me.faction]}／${SIDE[1]}：${FACTION_NAME[foe.faction]}` : `我方：${FACTION_NAME[me.faction]}／電腦：${FACTION_NAME[foe.faction]}${staged ? '' : `（${DIFFICULTIES[difficulty].name}）`}`,
    `地圖：${MAPS[sim.layout.id].name}`,
    `結果：${result}，歷時 ${clock(Math.floor(sim.tick / 24))}`,
    ...statRows(me.stats, foe.stats).map(([k, x, y]) => `${k}：${x}／${y}`),
    staged ? '示範場面，不是完整對局' : `同一局設定：?${watched ? 'mode=spectate&' : ''}faction=${me.faction}&opponent=${foe.faction}&map=${sim.layout.id}${difficulty === 'standard' ? '' : `&difficulty=${difficulty}`}&seed=${seed}`,
    '心得或問題：',
  ].join('\n');
}

/** Copies from a click. The older way also works inside a frame that is not allowed to use the clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const done = document.execCommand('copy');
    area.remove();
    return done;
  }
}

/** Buildings each side has razed with its own hand. Only a resignation does that. */
export const selfRazed = (sim: Sim): [number, number] => { const [a, b] = sim.players.map((p) => p.stats); return [a.buildingsLost - b.buildingsRazed, b.buildingsLost - a.buildingsRazed]; };
