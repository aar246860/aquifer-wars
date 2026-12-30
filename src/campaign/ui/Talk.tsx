import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { MAP_H, MAP_W } from '../../engine/constants';
import { english, t } from '../../i18n';
import type { Game } from '../../ui/game';
import { hand } from '../../ui/touch/device';
import { personOf, type Who } from '../cast';
import type { Frame } from '../director';
import { TYPING } from '../radio';
import { Face } from './Face';

/** Four screens in the radio room: whoever has something to say in this talk, in a fixed order, and empty channels for the rest. */
const ORDER: readonly Who[] = ['lin', 'eos', 'zhou', 'mist', 'null'];
function channels(frames: readonly Frame[]): Who[] {
  const talking = new Set(frames.flatMap((f) => f.lines.map((l) => l.who))), idle = ORDER.filter((w) => !talking.has(w));
  return ORDER.filter((w) => talking.has(w) || idle.indexOf(w) < 4 - talking.size && idle.includes(w));
}

function MapScreen({ game, frame }: { game: Game; frame: Frame }): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { game.paintTerrain(ref.current!); }, [game]);
  return (
    <figure className="room-map">
      <canvas ref={ref} width={512} height={384} aria-hidden="true" />
      {frame.marks?.map((m) => <span key={m.label} className="room-mark" style={{ left: `${(m.x / MAP_W) * 100}%`, top: `${(m.y / MAP_H) * 100}%` }}>{m.label}</span>)}
      {frame.record && <Record {...frame.record} />}
      <figcaption><b>{frame.place}</b>{frame.note && <span>{frame.note}</span>}</figcaption>
    </figure>
  );
}

/** Water of the last seasons. The scale begins at zero, so that the red line stands where it belongs. */
function Record({ points, line }: NonNullable<Frame['record']>): ReactElement {
  const x = (i: number): number => 70 + (i * 340) / (points.length - 1), y = (v: number): number => 246 - v * 2.1;
  return (
    <svg className="room-record" viewBox="0 0 512 300" role="img" aria-label={points.map((p) => `${p.label} ${p.value}`).join(english ? ', ' : '，')}>
      <line x1="40" x2="472" y1={y(0)} y2={y(0)} className="axis" />
      <line x1="40" x2="472" y1={y(line)} y2={y(line)} className="limit" />
      <text x="472" y={y(line) - 8} textAnchor="end" className="limit-text">{t('紅線 {0}', line)}</text>
      <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
      {points.map((p, i) => <g key={p.label}><circle cx={x(i)} cy={y(p.value)} r="5" /><text x={x(i)} y={y(p.value) - 14} textAnchor="middle">{p.value}</text><text x={x(i)} y={y(0) + 20} textAnchor="middle" className="season">{p.label}</text></g>)}
    </svg>
  );
}

interface TalkProps {
  game: Game; title: string; frames: readonly Frame[];
  /** What the button says on the last line. */
  end: string;
  onDone: () => void;
  /** Stands in place of the buttons once the last line has been said. */
  foot?: ReactNode;
}

/** The radio room: frame after frame, line after line. Space, Enter or a click first completes a line, then goes on. */
export function Talk({ game, title, frames, end, onDone, foot }: TalkProps): ReactElement {
  const [at, setAt] = useState({ frame: 0, line: 0 });
  const [shown, setShown] = useState(0);
  const began = useRef(performance.now());
  const frame = frames[at.frame], line = frame.lines[at.line], letters = [...line.text], length = letters.length, typed = shown >= length;
  const last = at.frame === frames.length - 1 && at.line === frame.lines.length - 1, ended = last && typed && foot !== undefined;

  useEffect(() => {
    began.current = performance.now();
    setShown(0);
    game.broadcast(line);
    const timer = setInterval(() => {
      const n = Math.floor(((performance.now() - began.current) / 1000) * TYPING);
      setShown(n);
      if (n >= length) clearInterval(timer);
    }, 40);
    return () => clearInterval(timer);
  }, [game, line, length]);
  useEffect(() => () => game.broadcast(null), [game]);

  const next = useCallback((): void => {
    if (!typed) { began.current = performance.now() - (length / TYPING) * 1000; setShown(length); return; }
    if (ended) return;
    if (last) onDone();
    else setAt(at.line + 1 < frame.lines.length ? { frame: at.frame, line: at.line + 1 } : { frame: at.frame + 1, line: 0 });
  }, [typed, ended, last, length, at, frame, onDone]);
  const skip = (): void => { if (foot === undefined) onDone(); else setAt({ frame: frames.length - 1, line: frames[frames.length - 1].lines.length - 1 }); };
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      // A button in focus answers to the same keys by itself.
      if (e.repeat || e.target instanceof HTMLButtonElement || (e.code !== 'Space' && e.code !== 'Enter')) return;
      e.preventDefault();
      next();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [next]);

  const [screens] = useState(() => channels(frames)), known = frames.slice(0, at.frame + 1).some((f, i) => f.lines.slice(0, i < at.frame ? undefined : at.line + 1).some((l) => l.known)), speaker = personOf(line.who, known), present = new Set(frame.lines.map((l) => l.who));
  const air = (): { line: typeof line; age: number } => ({ line, age: (performance.now() - began.current) / 1000 });
  return (
    <div className="room" data-testid="talk" data-frame={at.frame} data-line={at.line}>
      <header className="room-head"><h1>{title}</h1><span>{t('{0}／{1}', at.frame + 1, frames.length)}</span></header>
      <MapScreen game={game} frame={frame} />
      <div className={screens.length > 4 ? 'room-screens many' : 'room-screens'}>
        {screens.map((who) => {
          const on = present.has(who), speaking = on && line.who === who, c = personOf(who, known);
          return (
            <section key={who} className={`room-screen${on ? '' : ' dead'}`} style={{ borderColor: speaking ? c.light : undefined }} data-testid={`screen-${who}`} data-on={on}>
              <Face who={on ? who : null} known={known} air={air} hear={() => game.audio.hear()} />
              <p>{on ? <><b>{c.callsign}</b><span>{c.title}</span></> : <span>{who === 'mist' ? t('146.5 背景雜訊') : t('未連線')}</span>}</p>
            </section>
          );
        })}
      </div>
      <div className="room-text" onClick={next}>
        <h2 style={{ color: speaker.light }}>{speaker.name}<small>{speaker.title}</small></h2>
        <p data-testid="talk-text" data-full={line.text}>{letters.slice(0, shown).join('')}<i>{letters.slice(shown).join('')}</i></p>
      </div>
      <div className="room-buttons">
        {ended ? foot : (
          <>
            <button className="primary" data-testid="talk-next" autoFocus onClick={next}>{!typed ? t('顯示整句') : last ? end : t('下一句')}{!hand.finger && <kbd>{t('空白鍵')}</kbd>}</button>
            {!last && <button className="secondary" data-testid="talk-skip" onClick={skip}>{t('跳過')}</button>}
          </>
        )}
      </div>
    </div>
  );
}
