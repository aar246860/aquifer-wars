import { version } from '../../package.json';
import { BRANCHES, FACTION_NAME } from '../i18n/names';
import type { Sim } from '../engine/sim';
import type { Stats } from '../engine/types';
import { SIDE } from './spectate';
import { DIFFICULTIES, MAPS, PHYSICS, type Difficulty } from './setup';
import { SAYS, english, t } from '../i18n';

export const VERSION = version;

export const clock = (s: number): string => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Own figure first, then the computer's. */
export const statRows = (a: Stats, b: Stats): [string, number, number][] => [
  [t('採集資源'), a.mined, b.mined], [t('生產單位'), a.trained, b.trained], [t('完成建築'), a.built, b.built],
  [t('擊毀單位'), a.unitsKilled, b.unitsKilled], [t('摧毀建築'), a.buildingsRazed, b.buildingsRazed],
  [t('損失單位'), a.unitsLost, b.unitsLost], [t('造成傷害'), Math.round(a.damage), Math.round(b.damage)], [t('施放王牌'), a.ultimates, b.ultimates],
];

/** What a tester pastes into a message: facts of this match only, nothing about the person or the machine. */
export function matchReport(sim: Sim, seed: number, staged: boolean, difficulty: Difficulty = 'standard', watched = false): string {
  const [me, foe] = sim.players, { winner } = sim;
  const result = winner === null ? t('進行中') : winner === 'draw' ? t('同歸於盡') : watched ? t('{0} 勝利', SIDE[winner]) : winner === 0 ? t('勝利') : t('戰敗');
  const { mode, field } = sim.physics, lag = field ? Number((field.solver.tauQ * 24).toFixed(4)) : 0, water = field ? `&physics=${mode}${lag > 0 ? `&tau=${lag}` : ''}` : '';
  return [
    t('AQUIFER WARS 戰報（版本 {0}）', VERSION),
    watched ? t('電腦觀戰（{0}）　{1}：{2}／{3}：{4}', DIFFICULTIES[difficulty].name, SIDE[0], FACTION_NAME[me.faction], SIDE[1], FACTION_NAME[foe.faction]) : t('我方：{0}／電腦：{1}{2}', FACTION_NAME[me.faction], FACTION_NAME[foe.faction], staged ? '' : t('（{0}）', DIFFICULTIES[difficulty].name)),
    t('地圖：{0}', MAPS[sim.layout.id].name),
    ...(field ? [t('地下水：{0}', PHYSICS[mode].name)] : []),
    ...(sim.traits ? [t('分支：{0}／{1}', ...sim.traits.stages.map((s) => (s.branch ? BRANCHES[s.branch].name : t('未選'))))] : []),
    t('結果：{0}，歷時 {1}', result, clock(Math.floor(sim.tick / 24))),
    ...statRows(me.stats, foe.stats).map(([k, x, y]) => `${k}${SAYS}${x}${english ? ' / ' : '／'}${y}`),
    staged ? t('示範場面，不是完整對局') : t('同一局設定：?{0}faction={1}&opponent={2}&map={3}{4}&seed={5}', watched ? 'mode=spectate&' : '', me.faction, foe.faction, sim.layout.id, `${difficulty === 'standard' ? '' : `&difficulty=${difficulty}`}${water}${sim.traits ? '&branches=1' : ''}`, seed),
    t('心得或問題：'),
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
