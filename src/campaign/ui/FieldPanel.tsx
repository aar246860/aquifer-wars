import { useEffect, useState, type ReactElement } from 'react';
import { GAP, t } from '../../i18n';
import type { Game } from '../../ui/game';
import { CAST } from '../cast';
import type { OnAir } from '../radio';
import type { CampaignView } from '../session';
import { Face } from './Face';

/** Who is on the radio during a battle. The line stands there at once: in a fight nobody waits for letters. */
function RadioPanel({ game, shot }: { game: Game; shot: boolean }): ReactElement | null {
  const [now, setNow] = useState<OnAir | null>(null);
  useEffect(() => {
    let raf = 0;
    const look = (): void => { raf = requestAnimationFrame(look); setNow(game.campaign?.director?.radio.onAir ?? null); };
    raf = requestAnimationFrame(look);
    return () => cancelAnimationFrame(raf);
  }, [game]);
  if (!now) return null;
  const { line } = now, c = CAST[line.who];
  return (
    <aside className={shot ? 'radio shot' : 'radio'} data-testid="radio" data-who={line.who} aria-live="polite">
      <div className="radio-face" style={{ borderColor: c.light }}><Face key={line.who} who={line.who} air={() => game.campaign?.director?.radio.onAir ?? null} hear={() => game.audio.hear()} /></div>
      <div className="radio-text">
        <h3 style={{ color: c.light }}>{c.name}<small>{c.callsign}</small></h3>
        <p data-testid="radio-text">{line.text}</p>
      </div>
      {shot && <p className="radio-keys"><kbd>{t('空白鍵')}</kbd>{GAP}{t('下一句')}{GAP}<kbd>Esc</kbd>{GAP}{t('跳過')}</p>}
    </aside>
  );
}

/** Goals, the water and the clock of a mission. */
export function FieldPanel({ game, view }: { game: Game; view: CampaignView }): ReactElement {
  const { goals, gauge, countdown, shot, mission, levers } = view;
  return (
    <>
      {shot && <div className="letterbox" data-testid="shot" />}
      <aside className={shot ? 'mission shot' : 'mission'} aria-label={t('任務目標')} data-testid="mission">
        <header>
          <h2>{mission?.title}</h2>
          {countdown && !shot && <b className="mission-clock" data-testid="countdown">{countdown.label}{GAP}{Math.floor(countdown.seconds / 60)}:{String(countdown.seconds % 60).padStart(2, '0')}</b>}
        </header>
        {gauge && (
          <div className={`gauge${gauge.grace !== null ? ' under' : ''}${gauge.reach ? ' reach' : ''}`} data-testid="gauge">
            <span>{gauge.label}</span><b>{Math.floor(gauge.value)}</b>
            <div className="gauge-track"><span style={{ width: `${(gauge.value / gauge.max) * 100}%` }} /><i style={{ left: `${(gauge.line / gauge.max) * 100}%` }} /></div>
            <small>{gauge.grace !== null ? t('低於紅線，再 {0} 秒就會壓密', Math.ceil(gauge.grace)) : gauge.note ?? t('紅線 {0}', gauge.line)}</small>
          </div>
        )}
        {!shot && <ul>
          {goals.map((o) => (
            <li key={o.id} className={`${o.state}${o.side ? ' side' : ''}`} data-testid={`goal-${o.id}`} data-state={o.state}>
              <span>{o.side && <em>{t('次要')}</em>}{o.text}</span>{o.live && <b>{o.live}</b>}
            </li>
          ))}
        </ul>}
        {!shot && levers.map((l, i) => (
          <button key={l.id} type="button" className="lever" disabled={!l.ready} data-testid={`lever-${l.id}`} onClick={(e) => { e.currentTarget.blur(); game.pullLever(l.id); }}>
            <b>{l.label}{i === 0 && <kbd>V</kbd>}</b><span>{l.hint}</span>
          </button>
        ))}
      </aside>
      <RadioPanel game={game} shot={shot} />
    </>
  );
}
