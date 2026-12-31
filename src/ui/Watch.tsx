import type { ReactElement } from 'react';
import { FACTION_NAME } from '../i18n/names';
import type { Game, HudState, SideView, WatchView } from './game';
import { Minimap, SelectionPanel } from './Hud';
import { ComputeMark, DataMark } from './icons';
import { clock } from './report';
import { SIDE, SPEEDS } from './spectate';
import './watch.css';
import { SAYS, t } from '../i18n';

function Side({ side, n }: { side: SideView; n: 0 | 1 }): ReactElement {
  const { ace, branch } = side;
  return (
    <section className={`watch-side ${side.faction}`} data-side={n} data-testid={`watch-${n}`} aria-label={SIDE[n]}>
      <h2><b>{SIDE[n]}</b><span>{FACTION_NAME[side.faction]}</span></h2>
      <dl>
        <div title={t('現地數據')}><dt><DataMark />{t('數據')}</dt><dd data-testid={`watch-data-${n}`}>{side.data}</dd></div>
        <div title={t('算力經費')}><dt><ComputeMark />{t('算力')}</dt><dd data-testid={`watch-compute-${n}`}>{side.compute}</dd></div>
        <div title={t('其中工兵 {0}', side.workers)}><dt>{t('單位')}</dt><dd data-testid={`watch-units-${n}`}>{side.units}</dd></div>
        <div className={`watch-ace ${ace.stage}`} title={`${ace.name}${ace.why ? `${SAYS}${ace.why}` : ''}`}>
          <dt>{t('王牌')}</dt><dd data-testid={`watch-ace-${n}`}>{ace.label}</dd>
          <span className="watch-track"><span style={{ width: `${Math.round(ace.progress * 100)}%` }} /></span>
        </div>
        {branch && <div className={`watch-ace ${branch.step === 'ready' ? 'ready' : 'waiting'}`} title={branch.chosen ? `${branch.chosen.name}${SAYS}${branch.chosen.weakness}` : branch.label}>
          <dt>{t('分支')}</dt><dd data-testid={`watch-branch-${n}`}>{branch.chosen?.short ?? t('未選')}</dd>
          <span className="watch-track"><span style={{ width: `${Math.round(branch.progress * 100)}%` }} /></span>
        </div>}
      </dl>
    </section>
  );
}

/** Both sides beside each other, and between them the water they share. */
export function WatchBar({ hud, watch }: { hud: HudState; watch: WatchView }): ReactElement {
  const { lowest, sunk } = hud.hydro;
  return (
    <header className="watch-bar" data-testid="watch-bar">
      <Side side={watch.sides[0]} n={0} />
      <section className="watch-water" aria-label={t('含水層')}>
        <div className="clock" data-testid="clock">{clock(hud.seconds)}</div>
        <dl>
          <div><dt>{t('全場最低水位')}</dt><dd data-testid="watch-head">{Math.floor(lowest)}%</dd></div>
          <div><dt>{t('地層下陷')}</dt><dd data-testid="watch-sunk">{sunk}<small>{t(' 次')}</small></dd></div>
        </dl>
      </section>
      <Side side={watch.sides[1]} n={1} />
    </header>
  );
}

export function ZoomButtons({ game }: { game: Game }): ReactElement {
  return (
    <div className="watch-zoom">
      <button type="button" data-testid="zoom-in" aria-label={t('放大畫面')} onClick={() => game.zoomStep(true)}>＋</button>
      <button type="button" data-testid="zoom-out" aria-label={t('縮小畫面')} onClick={() => game.zoomStep(false)}>－</button>
    </div>
  );
}

/** Small map, whatever was picked, and the running of the match. Nothing here gives an order. */
export function WatchDeck({ game, hud, watch }: { game: Game; hud: HudState; watch: WatchView }): ReactElement {
  return (
    <footer className="watch-deck">
      <Minimap game={game} />
      <SelectionPanel game={game} hud={hud} />
      <section className="panel watch-controls" aria-label={t('播放控制')}>
        <button type="button" className="watch-button lit" data-testid="watch-pause" aria-pressed={hud.paused} onClick={() => game.togglePause()}>{hud.paused ? t('繼續') : t('暫停')}</button>
        <div className="watch-speeds" role="group" aria-label={t('播放速度')}>
          {SPEEDS.map((s) => <button key={s} type="button" className="watch-button" data-testid={`speed-${s}`} aria-pressed={watch.speed === s} onClick={() => game.setSpeed(s)}>{s}x</button>)}
        </div>
        <button type="button" className="watch-button watch-mute" data-testid="watch-mute" aria-pressed={hud.muted} onClick={() => game.toggleMute()}>{hud.muted ? t('開啟聲音') : t('靜音')}</button>
        <button type="button" className="watch-button watch-scene" data-testid="to-scene" disabled={!watch.scene} onClick={() => game.toScene()}>{t('跳至最新交戰／警報點')}</button>
        <button type="button" className="watch-button" data-testid="watch-again" onClick={() => game.restart()}>{t('重新開局')}</button>
        <button type="button" className="watch-button" data-testid="watch-leave" onClick={() => game.changeSetup()}>{t('返回選角')}</button>
      </section>
    </footer>
  );
}
