import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react';
import type { FactionId } from '../../data';
import { FACTIONS } from '../setup';
import { leader, plates } from './art';
import { LOOK, type LeaderStage } from './leaders/renderer';
import { still } from './parts';

declare global { interface Window { __STAGE__?: LeaderStage | null } }

/** How far a panel leans, in pixels of the page. Upright on narrow screens, where the panels stand in rows. */
const slantOf = (h: number, w: number): number => (w < 900 ? 0 : Math.round(h * 0.075));

/**
 * The leaders behind the panels. Their pictures stand in the panels from the start; as soon as the plates are on the graphics card one
 * canvas over all panels takes over and gives them depth. Without a card, in the beta or with a broken file the pictures stay.
 */
export function StageView({ chosen, hovered }: { chosen: FactionId; hovered: RefObject<FactionId | null> }): ReactElement {
  const box = useRef<HTMLDivElement>(null), wanted = useRef(chosen), [live, setLive] = useState(false);
  wanted.current = chosen;
  useEffect(() => {
    if (import.meta.env.MODE === 'beta') return;
    const place = box.current!, end = new AbortController();
    let stage: LeaderStage | null = null, raf = 0;
    const close = (): void => { cancelAnimationFrame(raf); end.abort(); stage?.close(); stage = null; window.__STAGE__ = null; };
    void (async () => {
      const { LeaderStage, onCard } = await import('./leaders/renderer');
      if (end.signal.aborted || !onCard()) return;
      const made = stage = new LeaderStage(), panels = FACTIONS.map((f) => [f, place.parentElement!.querySelector<HTMLElement>(`.ring.${f}`)!] as const);
      made.canvas.className = 'stage-live'; made.canvas.dataset.testid = 'stage-live';
      made.calm = still(); made.chosen = wanted.current;
      place.append(made.canvas);
      window.addEventListener('pointermove', (e) => { const r = place.getBoundingClientRect(), k = (v: number): number => Math.max(-1, Math.min(1, v * 2 - 1)); made.gaze = [k((e.clientX - r.left) / r.width), k((e.clientY - r.top) / r.height)]; }, { signal: end.signal });
      await Promise.all(FACTIONS.map((f) => made.add(f, plates(f))));
      if (end.signal.aborted) return;
      const measure = (): void => made.resize(place.clientWidth, place.clientHeight, devicePixelRatio), size = new ResizeObserver(measure);
      size.observe(place); end.signal.addEventListener('abort', () => size.disconnect());
      measure();
      window.__STAGE__ = made;
      const draw = (now: number): void => {
        if (made.lost) { close(); setLive(false); return; }
        raf = requestAnimationFrame(draw);
        made.choose(wanted.current); made.hovered = hovered.current;
        const o = place.getBoundingClientRect();
        for (const [f, panel] of panels) { const r = panel.getBoundingClientRect(); made.place(f, { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }); }
        made.frame(now, slantOf(place.clientHeight, place.clientWidth));
      };
      raf = requestAnimationFrame(draw);
      setLive(true);
    })().catch(close);
    return close;
  }, [hovered]);
  return <div ref={box} className="stage-hall" data-testid="stage" data-live={live} aria-hidden="true" />;
}

/** The picture of a leader inside a panel, for as long as there is no canvas over it. */
export const Still = ({ faction }: { faction: FactionId }): ReactElement => <img className="ring-still" src={leader(faction)} alt="" style={{ objectPosition: `${LOOK[faction].face[0] * 100}% 12%` }} />;
