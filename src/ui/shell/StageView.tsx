import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import { shelf } from '../../comms/bust/shelf';
import type { FactionId } from '../../data';
import { portrait } from '../../render/sprites';
import { FACTIONS } from '../setup';
import { handheld } from '../spectate';
import { standing } from './art';
import { FACE } from './faces';
import { still } from './parts';
import type { StageRenderer } from './stage/renderer';

declare global { interface Window { __STAGE__?: StageRenderer | null } }

/**
 * The four sides on their rings. Pictures stand there first; as soon as the figures are on the graphics card they take over.
 * Without a card, in the beta or with a broken file the pictures stay. Everything on the card goes when this closes.
 */
export function StageView({ chosen, hovered }: { chosen: FactionId; hovered: RefObject<FactionId | null> }): ReactElement {
  const box = useRef<HTMLDivElement>(null), wanted = useRef(chosen), [live, setLive] = useState(false);
  wanted.current = chosen;
  useEffect(() => {
    if (import.meta.env.MODE === 'beta' || shelf.off || !shelf.able() || handheld()) return;
    const place = box.current!, end = new AbortController();
    let stage: StageRenderer | null = null, raf = 0;
    const close = (): void => { cancelAnimationFrame(raf); end.abort(); stage?.close(); stage = null; window.__STAGE__ = null; };
    void (async () => {
      const { StageRenderer } = await import('./stage/renderer');
      if (end.signal.aborted) return;
      const made = stage = new StageRenderer(), measure = (): void => made.resize(place.clientWidth, place.clientHeight, devicePixelRatio);
      made.canvas.className = 'stage-live'; made.canvas.dataset.testid = 'stage-live';
      made.calm = still(); made.chosen = wanted.current;
      place.append(made.canvas);
      window.addEventListener('pointermove', (e) => { const r = place.getBoundingClientRect(), k = (v: number): number => Math.max(-1, Math.min(1, v * 2 - 1)); made.gaze = [k((e.clientX - r.left) / r.width), k((e.clientY - r.top) / r.height)]; }, { signal: end.signal });
      await Promise.all(FACTIONS.map((f) => made.add(f)));
      if (end.signal.aborted) return;
      const size = new ResizeObserver(measure);
      size.observe(place); end.signal.addEventListener('abort', () => size.disconnect());
      measure();
      window.__STAGE__ = made;
      const draw = (now: number): void => {
        if (made.lost) { close(); setLive(false); return; }
        raf = requestAnimationFrame(draw);
        made.choose(wanted.current); made.hovered = hovered.current;
        made.frame(now);
      };
      raf = requestAnimationFrame(draw);
      setLive(true);
    })().catch(close);
    return close;
  }, [hovered]);
  return (
    <div ref={box} className={live ? 'stage-hall live' : 'stage-hall'} data-testid="stage" data-live={live} aria-hidden="true">
      <div className="stage-still">
        {FACTIONS.map((f) => { const url = standing(f); return <div key={f} className={`stand ${f}${f === chosen ? ' on' : ''}`}><i />{url ? <img src={url} alt="" /> : <img className="drawn" src={portrait(FACE[f].unit, 144)} alt="" />}</div>; })}
      </div>
    </div>
  );
}
