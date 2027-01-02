import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from 'react';
import type { Game } from './game';
import { AceSlot } from './AceSlot';
import { BranchPicker, BranchSlot } from './BranchPicker';
import { CommsPortrait } from './CommsPortrait';
import { CrowdBar, Outlived, TruceClock } from './Crowd';
import { Curtain } from './Curtain';
import { GuideStrip } from './GuideStrip';
import { CommandCard, Minimap, SelectionPanel, TopBar } from './Hud';
import { BuildLine, ReportButton } from './ReportButton';
import { clock } from './report';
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
import { SiteButtons, Sounds, Squads, Sure, TempoFrame, TouchCard, TouchMap, TouchRail, TouchSelection, TouchTop, TurnPlease } from './touch/TouchHud';
import { t } from '../i18n';
import type { Worn } from '../render/quality';

/** How much the device has to draw. Only where there is something to spare. */
const Quality = ({ game, light }: { game: Game; light: boolean }): ReactElement => <button className="secondary" data-testid="quality" aria-pressed={!light} onClick={() => game.toggleQuality()}>{t('畫質：')}{light ? t('標準') : t('高')}</button>;
/** The finish of buildings and armor. Only where the lit picture is. */
const Metal = ({ game, metal }: { game: Game; metal: Worn | null }): ReactElement | null => metal === null ? null : <button className="secondary" data-testid="metal" aria-pressed={metal !== 'plain'} onClick={() => game.toggleMetal()}>{t('金屬材質：')}{metal === 'plain' ? t('原版') : metal === 'whole' ? t('精細') : metal === 'light' ? t('精簡') : t('自動精簡')}</button>;

function Paused({ game, lesson, scrollKeys, guide, touch, light, metal, sounds }: { game: Game; lesson: boolean; scrollKeys: boolean; guide: boolean; touch: boolean; light: boolean; metal: Worn | null; sounds: ReactNode }): ReactElement {
  if (lesson) {
    return (
      <div className="overlay">
        <div className="sheet small">
          <h2>{t('已暫停')}</h2>
          <button className="primary" autoFocus onClick={() => game.togglePause()}>{t('繼續教學')}</button>
          {touch ? <Quality game={game} light={light} /> : <button className="secondary" onClick={() => game.restart()}>{t('重來本章')}</button>}
          <Metal game={game} metal={metal} />
          {sounds}
          {touch && <Sure touch onSure={() => game.restart()}>{t('重來本章')}</Sure>}
          <Sure touch={touch} id="leave-lesson" onSure={() => game.leaveLesson()}>{t('離開教學')}</Sure>
        </div>
      </div>
    );
  }
  return (
    <div className="overlay">
      <div className="sheet small">
        <h2>{t('已暫停')}</h2>
        <button className="primary" autoFocus onClick={() => game.togglePause()}>{t('繼續對戰')}</button>
        {!touch && <button className="secondary" onClick={() => game.restart()}>{t('重新開始')}</button>}
        {touch ? <Quality game={game} light={light} /> : <><button className="secondary" data-testid="scroll-keys" aria-pressed={scrollKeys} onClick={() => game.toggleScrollKeys()}>{t('WASD 專用捲動：')}{scrollKeys ? t('開') : t('關')}</button>
        <p className="build">{scrollKeys ? t('攻擊移動改用 Q、停止 X、架設 Z') : t('開啟後，攻擊移動改用 Q、停止 X、架設 Z')}</p></>}
        <Metal game={game} metal={metal} />
        <button className="secondary" data-testid="guide-toggle" aria-pressed={guide} onClick={() => game.setGuide(!guide)}>{t('開局指引：')}{guide ? t('開') : t('關')}</button>
        <ReportButton game={game} />
        {sounds}
        {touch && <Sure touch id="again" onSure={() => game.restart()}>{t('重新開始')}</Sure>}
        <Sure touch={touch} id="resign" onSure={() => game.resign()}>{t('認輸')}</Sure>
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
  const { watch } = hud, layout = watch ? 'desk' : hud.layout, touch = layout !== 'desk', phone = layout === 'phone' || layout === 'upright';
  const sounds = phone && <Sounds game={game} hud={hud} />;
  const Screens = hud.campaign?.skin?.Screens ?? CampaignScreens, Field = hud.campaign?.skin?.Field ?? FieldPanel;
  const shot = !!hud.campaign?.shot, fighting = hud.phase === 'playing' && !hud.paused, hands = touch && fighting && !hud.loading && !shot && layout !== 'upright';
  return (
    <div className={watch ? 'shell watching' : 'shell'} data-layout={touch ? layout : undefined} data-shot={touch && shot ? true : undefined} data-side={hud.phase === 'menu' && !hud.campaign ? hud.setup.faction : hud.factions[watch && hud.winner === 1 ? 1 : 0]}>
      {watch ? <WatchBar hud={hud} watch={watch} /> : phone ? null : <TopBar game={game} hud={hud} />}
      <main className="field">
        <canvas ref={canvas} data-testid="field" aria-label={t('戰場')} />
        <span className="veil warm" aria-hidden="true" />
        {hud.phase === 'playing' && (!hud.paused || watch) && (
          <div className="messages" aria-live="polite">
            {hud.cast && <div className={`msg cast ${hud.cast.faction}`} data-testid="cast">{hud.cast.text}</div>}
            {hud.alert && <div className="msg alert" data-testid="alert">{touch ? <button type="button" className="t-go" onClick={() => game.toAlert()}>{hud.alert}</button> : <>{hud.alert}<kbd>{t('空白鍵')}</kbd></>}</div>}
            {hud.notice && <div className="msg notice" data-testid="notice">{hud.notice}{hud.noticeGo && <button type="button" className="plate small lit" data-testid="notice-go" onClick={() => game.followAdvice()}>{hud.noticeGo}</button>}</div>}
            {hud.hint && !hud.notice && <div className="msg hint">{hud.hint}{touch && <button type="button" className="plate small" data-testid="hint-no" onClick={() => game.dropSite()}>{t('取消')}</button>}</div>}
          </div>
        )}
        {hud.phase === 'playing' && !hud.loading && hud.crowd && <CrowdBar game={game} crowd={hud.crowd} calling={hud.calling} />}
        {hud.phase === 'playing' && !hud.loading && hud.outlived && <Outlived game={game} />}
        {hud.phase === 'playing' && !hud.loading && hud.truce !== null && <TruceClock left={hud.truce} />}
        {hud.phase === 'playing' && !hud.paused && !hud.loading && !hud.picking && hud.guide && <GuideStrip game={game} guide={hud.guide} small={phone} />}
        {hud.phase === 'playing' && !hud.paused && hud.lesson && <TutorialPanel game={game} lesson={hud.lesson} />}
        {hud.phase === 'playing' && !hud.paused && hud.campaign && <Field game={game} view={hud.campaign} touch={touch} folds={layout === 'phone'} />}
        {watch && <ZoomButtons game={game} />}
        {hud.phase === 'playing' && !hud.loading && hud.water && <WaterPanel game={game} water={hud.water} on={hud.headLines} />}
        {hands && <>
          <TempoFrame hud={hud} />
          {phone && <TouchTop game={game} hud={hud} />}
          {phone && <TouchMap game={game} />}
          <TouchRail game={game} hud={hud} />
          <Squads game={game} hud={hud} />
          {phone && <TouchSelection game={game} hud={hud} />}
          {phone && <TouchCard game={game} hud={hud} />}
          <SiteButtons key={layout} game={game} hud={hud} />
        </>}
      </main>
      {watch ? <WatchDeck game={game} hud={hud} watch={watch} /> : phone ? null : <footer className="console">
        <Minimap game={game} />
        <CommsPortrait game={game} hud={hud} />
        <SelectionPanel game={game} hud={hud} />
        {!touch && hud.hasAce && (hud.branch ? <div className="aces"><BranchSlot game={game} hud={hud} state={hud.branch} /><AceSlot game={game} hud={hud} /></div> : <AceSlot game={game} hud={hud} />)}
        {touch ? <TouchCard game={game} hud={hud} /> : <CommandCard game={game} hud={hud} />}
      </footer>}
      {hud.phase === 'playing' && !hud.paused && !watch && (hud.picking || hud.loading) && hud.branch && <BranchPicker key={hud.loading ? 'unseen' : 'gate'} unseen={hud.loading} game={game} state={hud.branch} touch={touch} stock={phone ? { data: hud.data, compute: hud.compute, clock: clock(hud.seconds) } : undefined} />}
      {hud.campaign && hud.phase !== 'playing' && <Screens game={game} view={hud.campaign} />}
      {hud.phase === 'menu' && !hud.campaign && (hud.page === 'title' ? <TitleScreen game={game} hud={hud} onPainted={painted} onFilm={() => show('asked')} /> : <VersusScreen game={game} hud={hud} />)}
      {hud.phase === 'playing' && hud.paused && !watch && (hud.campaign ? <CampaignPaused game={game} touch={touch} extra={<>{touch && <Quality game={game} light={hud.light} />}<Metal game={game} metal={hud.metal} />{touch && sounds}</>} /> : <Paused game={game} lesson={hud.lesson !== null} scrollKeys={hud.scrollKeys} guide={hud.guideOn} touch={touch} light={hud.light} metal={hud.metal} sounds={sounds} />)}
      {hud.phase === 'playing' && layout === 'upright' && !hud.loading && <TurnPlease game={game} />}
      {hud.phase === 'over' && !hud.campaign && <ResultScreen game={game} hud={hud} />}
      {hud.phase === 'playing' && <Curtain hud={hud} />}
      {film && <Intro loud={film === 'asked' && !hud.muted} onEnd={() => show(null)} />}
    </div>
  );
}
