import { useEffect, useState, type ReactElement } from 'react';
import { GAP, t } from '../../i18n';
import type { Game } from '../../ui/game';
import { CAST, type Character, type Line } from '../cast';
import type { OnAir } from '../radio';
import type { CampaignView } from '../session';
import { Face } from './Face';

/** Who is on the radio during a battle. The line stands there at once: in a fight nobody waits for letters. */
type Person = (line: Line) => Character;
const listed: Person = (line) => CAST[line.who];
function RadioPanel({ game, shot, touch, person }: { game: Game; shot: boolean; touch: boolean; person: Person }): ReactElement | null {
  const [now, setNow] = useState<OnAir | null>(null);
  useEffect(() => {
    let raf = 0;
    const look = (): void => { raf = requestAnimationFrame(look); setNow(game.campaign?.director?.radio.onAir ?? null); };
    raf = requestAnimationFrame(look);
    return () => cancelAnimationFrame(raf);
  }, [game]);
  if (!now) return null;
  const { line } = now, c = person(line);
  return (
    <aside className={shot ? 'radio shot' : 'radio'} data-testid="radio" data-who={line.who} aria-live="polite">
      <div className="radio-face" style={{ borderColor: c.light }}><Face key={line.who} who={line.who} air={() => game.campaign?.director?.radio.onAir ?? null} hear={() => game.audio.hear()} /></div>
      <div className="radio-text">
        <h3 style={{ color: c.light }}>{c.name}<small>{c.callsign}</small></h3>
        <p data-testid="radio-text">{line.text}</p>
      </div>
      {shot && touch && <p className="radio-keys">{t('點一下繼續')}{GAP}<button type="button" className="plate small" data-testid="shot-skip" onClick={() => game.campaign?.director?.skipShots()}>{t('跳過')}</button></p>}
      {shot && !touch && <p className="radio-keys"><kbd>{t('空白鍵')}</kbd>{GAP}{t('下一句')}{GAP}<kbd>Esc</kbd>{GAP}{t('跳過')}</p>}
    </aside>
  );
}

const READ = 8000;
/** Goals, the water and the clock of a mission. `folds`: on a small screen the goals fold away under their heading. */
export function FieldPanel({ game, view, touch = false, folds = false, person = listed }: { game: Game; view: CampaignView; touch?: boolean; folds?: boolean; /** Under which name somebody is on the radio here. */ person?: Person }): ReactElement {
  const [open, setOpen] = useState(true), closed = folds && !open;
  const { goals, gauge, countdown, shot, mission, levers } = view;
  // On a small screen the goals are read once and then make room.
  useEffect(() => { if (!folds || shot) return; const w = window.setTimeout(() => setOpen(false), READ); return () => clearTimeout(w); }, [folds, shot]);
  return (
    <>
      {shot && <div className="letterbox" data-testid="shot" />}
      <aside className={shot ? 'mission shot' : closed ? 'mission folded' : 'mission'} aria-label={t('任務目標')} data-testid="mission">
        <header>
          {folds && !shot ? <button type="button" className="mission-fold" data-testid="mission-fold" aria-expanded={open} onClick={() => setOpen(!open)}>{mission?.title}</button> : <h2>{mission?.title}</h2>}
          {countdown && !shot && <b className="mission-clock" data-testid="countdown">{countdown.label}{GAP}{Math.floor(countdown.seconds / 60)}:{String(countdown.seconds % 60).padStart(2, '0')}</b>}
        </header>
        {gauge && (
          <div className={`gauge${gauge.grace !== null ? ' under' : ''}${gauge.reach ? ' reach' : ''}`} data-testid="gauge">
            <span>{gauge.label}</span><b>{Math.floor(gauge.value)}</b>
            <div className="gauge-track"><span style={{ width: `${(gauge.value / gauge.max) * 100}%` }} /><i style={{ left: `${(gauge.line / gauge.max) * 100}%` }} /></div>
            <small>{gauge.grace !== null ? gauge.warn ?? t('低於紅線，再 {0} 秒就會壓密', Math.ceil(gauge.grace)) : gauge.note ?? t('紅線 {0}', gauge.line)}</small>
          </div>
        )}
        {!shot && !closed && <ul>
          {goals.map((o) => (
            <li key={o.id} className={`${o.state}${o.side ? ' side' : ''}`} data-testid={`goal-${o.id}`} data-state={o.state}>
              <span>{o.side && <em>{t('次要')}</em>}{o.text}</span>{o.live && <b>{o.live}</b>}
            </li>
          ))}
        </ul>}
        {!shot && levers.map((l, i) => (
          <button key={l.id} type="button" className="lever" disabled={!l.ready} data-testid={`lever-${l.id}`} onClick={(e) => { e.currentTarget.blur(); game.pullLever(l.id); }}>
            <b>{l.label}{i === 0 && !touch && <kbd>V</kbd>}</b>{!closed && <span>{l.hint}</span>}
          </button>
        ))}
      </aside>
      <RadioPanel game={game} shot={shot} touch={touch} person={person} />
    </>
  );
}
