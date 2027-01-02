import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { FactionId } from '../../data';
import { FACTION_NAME } from '../../i18n/names';
import type { Game, HudState } from '../game';
import { BuildLine, ReportButton } from '../ReportButton';
import { ExportButtons, waterRows } from '../WaterPanel';
import { clock, statRows } from '../report';
import { SIDE } from '../spectate';
import { SideMark } from '../Crowd';
import { FACTION_SHORT as SHORT } from '../setup';
import { ending } from './art';
import { Painted } from './parts';
import { OF, english, t } from '../../i18n';

const TRIUMPH: Record<FactionId, string> = { analyticals: t('解析解成立'), numerics: t('數值解收斂'), agents: t('模型泛化成功'), stochastics: t('後驗分布收斂') };

/** Colours of what drifts in the air after a victory, and of the last embers after a defeat. */
const SPARKS: Record<FactionId, [string, string]> = { analyticals: ['#7FEDE0', '#4FB9B0'], numerics: ['#FFC061', '#FF6A35'], agents: ['#B9F05A', '#CFE6F2'], stochastics: ['#C9A2FF', '#5FBF97'] };

/** In front of the picture: sparks that rise after a victory; ash that sinks and the lines of a failing screen after a defeat. */
function air(g: CanvasRenderingContext2D, w: number, h: number, t: number, won: boolean, [spark, ember]: [string, string]): void {
  const chance = (i: number, k: number): number => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < 70; i++) {
    const near = chance(i, 1), speed = (won ? -1 : 0.55) * (0.02 + 0.05 * near), y = (((chance(i, 2) + t * speed) % 1) + 1) % 1, x = (chance(i, 3) + 0.03 * Math.sin(t * (0.4 + near) + i) + 1) % 1, r = 0.6 + near * 1.6;
    g.globalAlpha = Math.sin(y * Math.PI) * (won ? 0.75 * (0.6 + 0.4 * Math.sin(t * 5 + i)) : 0.38);
    g.fillStyle = won ? spark : i % 6 ? '#8E9499' : ember;
    g.fillRect(x * w, y * h, r, r * (won ? 2 : 1));
  }
  g.globalAlpha = 1;
  if (won) return;
  g.fillStyle = 'rgba(0,0,0,.1)';
  for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.fillStyle = 'rgba(170,190,200,.035)'; g.fillRect(0, ((t * 0.09) % 1.2) * h - 60, w, 60);
}

/** The end of a match: the picture of the own side, and beside it what happened to the water and to the armies. */
export function ResultScreen({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  // Whoever has only watched sees the picture of the winner; there is no side of theirs that could have lost.
  const { watch } = hud, first = !watch || hud.winner !== 1, { crowd } = hud, [us, them] = first ? hud.factions : [hud.factions[1], hud.factions[0]];
  const won = watch ? hud.winner !== 'draw' : hud.winner === 0, { hydro } = hud, [broken, breaks] = useState(false), picture = broken ? undefined : ending(us, won);
  const paint = useCallback((g: CanvasRenderingContext2D, w: number, h: number, t: number) => air(g, w, h, t, won, SPARKS[us]), [won, us]);
  const next = useRef<HTMLButtonElement>(null);
  // Ready for Enter, but where the sheet is longer than the window it still opens at its head.
  useEffect(() => next.current?.focus({ preventScroll: true }), []);
  // Among four a defeat may come before anybody has won.
  const standing = crowd?.filter((s) => s.side === 'foe' && s.out === null) ?? [], allied = !!crowd?.some((s) => s.side === 'ally'), left = allied || standing.length === 1 ? standing[0]?.faction : undefined;
  const many = crowd && (hud.winner === 'draw' ? t('各方主堡同時全毀。') : won ? t('勝利：敵方主堡已全數摧毀。') : hud.gaveUp ? t('戰敗：我方認輸。') : allied ? t('戰敗：我方與友軍的主堡皆已失守。') : t('戰敗：我方主堡已全數失守。'));
  const water: [string, string, string, string][] = hud.water ? waterRows(hud.water) : [
    [t('最低水位'), 'Lowest Head', `${Math.floor(hydro.lowest)}%`, ''],
    [crowd ? t('含水層總抽水量（各方合計）') : t('含水層總抽水量（雙方合計）'), 'Total Aquifer Extraction (Combined)', Math.round(hydro.drawn).toLocaleString('en-US'), t('無因次水量')],
    [t('地層下陷'), 'Subsidence Events', String(hydro.sunk), t('次')],
  ];
  return (
    <div className={`ending ${us} ${won ? 'won' : 'lost'}`} data-testid="ending" data-picture={!!picture}>
      {picture && <img className="ending-plate" src={picture} alt="" onError={() => breaks(true)} />}
      <Painted className="ending-air" paint={paint} />
      <div className={won ? 'result won' : 'result lost'} data-testid="result">
        <header>
          <h1>{hud.winner === 'draw' ? t('同歸於盡') : watch && typeof hud.winner === 'number' ? t('{0} 勝利', SIDE[hud.winner]) : crowd && !won && !left ? t('退出戰局') : TRIUMPH[won ? us : left ?? them]}</h1>
          <p>{many || (hud.winner === 'draw' ? t('雙方建築同時全毀。') : watch ? t('{0}：{1}摧毀了{2}的所有建築。', TRIUMPH[us], FACTION_NAME[us], FACTION_NAME[them]) : won ? hud.gaveUp ? t('勝利：{0}認輸。', FACTION_NAME[them]) : t('勝利：{0}的建築已全數摧毀。', FACTION_NAME[them]) : hud.gaveUp ? t('戰敗：我方認輸。') : t('戰敗：我方建築已全數失守。'))}{watch || english ? ' ' : '　'}{t('歷時 {0}', clock(hud.seconds))}</p>
        </header>
        <dl className="water" data-testid="water">
          {water.map(([name, inEnglish, value, unit]) => <div key={name}><dt>{name}{!english && <small lang="en">{inEnglish}</small>}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}
        </dl>
        <table className={crowd ? 'many' : undefined}>
          <thead><tr><th>{t('戰報')}</th>{crowd ? crowd.map((s) => <th key={s.id}><SideMark slot={s.slot} end />{SHORT[s.faction]}</th>) : hud.factions.map((f, i) => <th key={f}>{watch && `${SIDE[i]}${OF}`}{SHORT[f]}</th>)}</tr></thead>
          <tbody>{crowd && <tr><th>{t('淘汰時間')}</th>{crowd.map((s) => <td key={s.id}>{s.out === null ? t('存活') : clock(s.out)}</td>)}</tr>}{statRows(...(crowd ? crowd.map((s) => hud.stats[s.id]) : hud.stats)).map(([k, ...v]) => <tr key={k}><th>{k}</th>{v.map((x, i) => <td key={i}>{x}</td>)}</tr>)}</tbody>
        </table>
        <ExportButtons game={game} hud={hud} />
        <div className="actions">
          <button className="primary" data-testid="again" ref={next} onClick={() => game.restart()}>{watch ? t('再看一場') : t('再戰一局')}</button>
          <button className="secondary" data-testid="change" onClick={() => game.changeSetup()}>{watch ? t('更換對戰組合') : t('更換陣營')}</button>
          <ReportButton game={game} />
        </div>
        <BuildLine game={game} />
      </div>
    </div>
  );
}
