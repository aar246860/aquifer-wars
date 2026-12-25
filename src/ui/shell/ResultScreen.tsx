import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { FACTION_NAME, type FactionId } from '../../data';
import type { Game, HudState } from '../game';
import { BuildLine, ReportButton } from '../ReportButton';
import { clock, statRows } from '../report';
import { SIDE } from '../spectate';
import { ending } from './art';
import { Painted } from './parts';

const TRIUMPH: Record<FactionId, string> = { analyticals: '解析解成立', numerics: '數值解收斂', agents: '模型泛化成功', stochastics: '後驗分布收斂' };
const SHORT: Record<FactionId, string> = { analyticals: '解析派', numerics: '數值派', agents: 'AI 派', stochastics: '序率派' };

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
  const { watch } = hud, first = !watch || hud.winner !== 1, [us, them] = first ? hud.factions : [hud.factions[1], hud.factions[0]];
  const won = watch ? hud.winner !== 'draw' : hud.winner === 0, [a, n] = hud.stats, { hydro } = hud, [broken, breaks] = useState(false), picture = broken ? undefined : ending(us, won);
  const paint = useCallback((g: CanvasRenderingContext2D, w: number, h: number, t: number) => air(g, w, h, t, won, SPARKS[us]), [won, us]);
  const next = useRef<HTMLButtonElement>(null);
  // Ready for Enter, but where the sheet is longer than the window it still opens at its head.
  useEffect(() => next.current?.focus({ preventScroll: true }), []);
  const water: [string, string, string, string][] = [
    ['最低水位', 'Lowest Head', `${Math.floor(hydro.lowest)}%`, ''],
    ['含水層總抽水量（雙方合計）', 'Total Aquifer Extraction (Combined)', Math.round(hydro.drawn).toLocaleString('en-US'), '無因次水量'],
    ['地層下陷', 'Subsidence Events', String(hydro.sunk), '次'],
  ];
  return (
    <div className={`ending ${us} ${won ? 'won' : 'lost'}`} data-testid="ending" data-picture={!!picture}>
      {picture && <img className="ending-plate" src={picture} alt="" onError={() => breaks(true)} />}
      <Painted className="ending-air" paint={paint} />
      <div className={won ? 'result won' : 'result lost'} data-testid="result">
        <header>
          <h1>{hud.winner === 'draw' ? '同歸於盡' : watch && typeof hud.winner === 'number' ? `${SIDE[hud.winner]} 勝利` : TRIUMPH[won ? us : them]}</h1>
          <p>{hud.winner === 'draw' ? '雙方建築同時全毀。' : watch ? `${TRIUMPH[us]}：${FACTION_NAME[us]}摧毀了${FACTION_NAME[them]}的所有建築。` : won ? `勝利：${FACTION_NAME[them]}${hud.gaveUp ? '認輸' : '的建築已全數摧毀'}。` : `戰敗：我方${hud.gaveUp ? '認輸' : '建築已全數失守'}。`}{watch ? ' ' : '　'}歷時 {clock(hud.seconds)}</p>
        </header>
        <dl className="water" data-testid="water">
          {water.map(([name, english, value, unit]) => <div key={name}><dt>{name}<small lang="en">{english}</small></dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}
        </dl>
        <table>
          <thead><tr><th>戰報</th>{hud.factions.map((f, i) => <th key={f}>{watch && `${SIDE[i]}・`}{SHORT[f]}</th>)}</tr></thead>
          <tbody>{statRows(a, n).map(([k, x, y]) => <tr key={k}><th>{k}</th><td>{x}</td><td>{y}</td></tr>)}</tbody>
        </table>
        <div className="actions">
          <button className="primary" data-testid="again" ref={next} onClick={() => game.restart()}>{watch ? '再看一場' : '再戰一局'}</button>
          <button className="secondary" data-testid="change" onClick={() => game.changeSetup()}>{watch ? '更換對戰組合' : '更換陣營'}</button>
          <ReportButton game={game} />
        </div>
        <BuildLine game={game} />
      </div>
    </div>
  );
}
