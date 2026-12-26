import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement } from 'react';
import type { Game } from './game';
import { AceSlot } from './AceSlot';
import { CommsPortrait } from './CommsPortrait';
import { Curtain } from './Curtain';
import { GuideStrip } from './GuideStrip';
import { CommandCard, Minimap, SelectionPanel, TopBar } from './Hud';
import { BuildLine, ReportButton } from './ReportButton';
import { Intro } from './shell/Intro';
import { ResultScreen } from './shell/ResultScreen';
import { TitleScreen } from './shell/TitleScreen';
import { VersusScreen } from './shell/VersusScreen';
import './shell/shell.css';
import { WatchBar, WatchDeck, ZoomButtons } from './Watch';
import { WaterPanel } from './WaterPanel';
import { TutorialPanel } from './TutorialPanel';
import { CampaignPaused, CampaignScreens } from '../campaign/ui/Campaign';
import { FieldPanel } from '../campaign/ui/FieldPanel';
import { t } from '../i18n';

function Paused({ game, lesson, scrollKeys, guide }: { game: Game; lesson: boolean; scrollKeys: boolean; guide: boolean }): ReactElement {
  if (lesson) {
    return (
      <div className="overlay">
        <div className="sheet small">
          <h2>{t('已暫停')}</h2>
          <button className="primary" autoFocus onClick={() => game.togglePause()}>{t('繼續教學')}</button>
          <button className="secondary" onClick={() => game.restart()}>{t('重來本章')}</button>
          <button className="secondary danger" data-testid="leave-lesson" onClick={() => game.leaveLesson()}>{t('離開教學')}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="overlay">
      <div className="sheet small">
        <h2>{t('已暫停')}</h2>
        <button className="primary" autoFocus onClick={() => game.togglePause()}>{t('繼續對戰')}</button>
        <button className="secondary" onClick={() => game.restart()}>{t('重新開始')}</button>
        <button className="secondary" data-testid="scroll-keys" aria-pressed={scrollKeys} onClick={() => game.toggleScrollKeys()}>{t('WASD 專用捲動：')}{scrollKeys ? t('開') : t('關')}</button>
        <p className="build">{scrollKeys ? t('攻擊移動改用 Q、停止 X、架設 Z') : t('開啟後，攻擊移動改用 Q、停止 X、架設 Z')}</p>
        <button className="secondary" data-testid="guide-toggle" aria-pressed={guide} onClick={() => game.setGuide(!guide)}>{t('開局指引：')}{guide ? t('開') : t('關')}</button>
        <ReportButton game={game} />
        <button className="secondary danger" data-testid="resign" onClick={() => game.resign()}>{t('認輸')}</button>
        <BuildLine game={game} />
      </div>
    </div>
  );
}

/** `film`: the opening film plays by itself, once the cover stands. */
export function App({ game, film: due }: { game: Game; film: boolean }): ReactElement {
  const hud = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => game.attach(canvas.current!), [game]);
  const [film, setFilm] = useState<'itself' | 'asked' | null>(null), waiting = useRef(due);
  const show = (how: 'itself' | 'asked' | null): void => { game.screening = how !== null; setFilm(how); };
  const painted = (): void => {
    if (!waiting.current) return;
    waiting.current = false;
    // Two pictures later the cover has been seen. Whoever has gone on or is reading by then is left alone.
    requestAnimationFrame(() => requestAnimationFrame(() => { const now = game.getSnapshot(); if (now.phase === 'menu' && now.page === 'title' && !now.campaign && !document.querySelector('dialog[open]')) show('itself'); }));
  };
  const { watch } = hud;
  return (
    <div className={watch ? 'shell watching' : 'shell'} data-side={hud.phase === 'menu' && !hud.campaign ? hud.setup.faction : hud.factions[watch && hud.winner === 1 ? 1 : 0]}>
      {watch ? <WatchBar hud={hud} watch={watch} /> : <TopBar game={game} hud={hud} />}
      <main className="field">
        <canvas ref={canvas} data-testid="field" aria-label={t('戰場')} />
        {hud.phase === 'playing' && (!hud.paused || watch) && (
          <div className="messages" aria-live="polite">
            {hud.cast && <div className={`msg cast ${hud.cast.faction}`} data-testid="cast">{hud.cast.text}</div>}
            {hud.alert && <div className="msg alert" data-testid="alert">{hud.alert}<kbd>{t('空白鍵')}</kbd></div>}
            {hud.notice && <div className="msg notice" data-testid="notice">{hud.notice}{hud.noticeGo && <button type="button" className="plate small lit" data-testid="notice-go" onClick={() => game.followAdvice()}>{hud.noticeGo}</button>}</div>}
            {hud.hint && !hud.notice && <div className="msg hint">{hud.hint}</div>}
          </div>
        )}
        {hud.phase === 'playing' && !hud.paused && !hud.loading && hud.guide && <GuideStrip game={game} guide={hud.guide} />}
        {hud.phase === 'playing' && !hud.paused && hud.lesson && <TutorialPanel game={game} lesson={hud.lesson} />}
        {hud.phase === 'playing' && !hud.paused && hud.campaign && <FieldPanel game={game} view={hud.campaign} />}
        {watch && <ZoomButtons game={game} />}
        {hud.phase === 'playing' && !hud.loading && hud.water && <WaterPanel game={game} water={hud.water} on={hud.headLines} />}
      </main>
      {watch ? <WatchDeck game={game} hud={hud} watch={watch} /> : <footer className="console">
        <Minimap game={game} />
        <CommsPortrait game={game} hud={hud} />
        <SelectionPanel game={game} hud={hud} />
        {hud.hasAce && <AceSlot game={game} hud={hud} />}
        <CommandCard game={game} hud={hud} />
      </footer>}
      {hud.campaign && hud.phase !== 'playing' && <CampaignScreens game={game} view={hud.campaign} />}
      {hud.phase === 'menu' && !hud.campaign && (hud.page === 'title' ? <TitleScreen game={game} hud={hud} onPainted={painted} onFilm={() => show('asked')} /> : <VersusScreen game={game} hud={hud} />)}
      {hud.phase === 'playing' && hud.paused && !watch && (hud.campaign ? <CampaignPaused game={game} /> : <Paused game={game} lesson={hud.lesson !== null} scrollKeys={hud.scrollKeys} guide={hud.guideOn} />)}
      {hud.phase === 'over' && !hud.campaign && <ResultScreen game={game} hud={hud} />}
      {hud.phase === 'playing' && <Curtain hud={hud} />}
      {film && <Intro loud={film === 'asked' && !hud.muted} onEnd={() => show(null)} />}
    </div>
  );
}
