import { useEffect, useRef, useState, type ReactElement } from 'react';
import { MISSIONS } from '../../campaign/missions';
import { ProgressBook } from '../../campaign/progress';
import type { Game, HudState } from '../game';
import { COVER, COVER_FAR } from './art';
import { openCover } from './cover';
import { FILM } from './film';
import { About, Tools, still } from './parts';
import { english, t } from '../../i18n';

/** How far the story has come, for the button that leads to it. */
export function chapterOf(won: readonly string[]): string {
  const next = MISSIONS.findIndex((m) => !won.includes(m.id));
  if (next < 0) return t('六關都已完成，可重玩任一關');
  return won.length > 0 ? t('繼續第 {0} 關：{1}', next + 1, MISSIONS[next].title) : t('六關，從一口水位降不停的井開始');
}

/** What one sees first: the cover and the three ways into the game. */
export function TitleScreen({ game, hud, onPainted, onFilm }: { game: Game; hud: HudState; /** The cover has arrived, or never will. */ onPainted: () => void; onFilm: () => void }): ReactElement {
  const live = useRef<HTMLCanvasElement>(null), [moving, setMoving] = useState(false), [chapter] = useState(() => chapterOf(new ProgressBook().now.won));
  useEffect(() => {
    if (!COVER || !COVER_FAR || still()) return;
    let end: (() => void) | null = null, gone = false;
    void openCover(live.current!, COVER, COVER_FAR).then((stop) => { if (gone) stop?.(); else { end = stop; setMoving(!!stop); } });
    return () => { gone = true; end?.(); };
  }, []);
  return (
    <div className="title" data-testid="title" data-moving={moving}>
      {COVER && <img className="title-plate" src={COVER} alt="" onLoad={onPainted} onError={onPainted} />}
      <canvas ref={live} className="title-plate live" aria-hidden="true" />
      <Tools game={game} hud={hud} language />
      <About />
      <div className="title-block">
        <h1>AQUIFER WARS</h1>
        <p>{t('含水層只有一座，解法有四派。')}</p>
        <p className="wants-mouse" data-testid="wants-mouse">{t('親自指揮需要滑鼠與鍵盤；手機可由「自由對戰」選「電腦觀戰」。')}</p>
        <nav className="title-ways" aria-label={t('主選單')}>
          <button type="button" className="plate" data-testid="campaign" onClick={() => game.openCampaign()}><b>{t('劇情戰役')}</b><span>{chapter}</span></button>
          <button type="button" className="plate lit" data-testid="versus" onClick={() => game.openVersus()}><b>{t('自由對戰')}</b><span>{t('選陣營、對手與地圖')}</span></button>
          <button type="button" className="plate" data-testid="tutorial" onClick={() => game.openLesson(0)}><b>{t('互動教學')}</b><span>{t('四章，約 5 分鐘')}</span></button>
          {import.meta.env.MODE !== 'beta' && <button type="button" className="plate" data-testid="corridor" onClick={() => { location.search = `?corridor${english ? '&lang=en' : ''}`; }}><b>{t('主廊亂鬥')}</b><span>{t('操作一名英雄，3 對 3，可用觸控')}</span></button>}
        </nav>
        {FILM.length > 0 && <button type="button" className="plate small title-film" data-testid="film" onClick={onFilm}>{t('觀看 3D 開場')}</button>}
      </div>
    </div>
  );
}
