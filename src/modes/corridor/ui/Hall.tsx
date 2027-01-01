import { useEffect, useRef, type ReactElement } from 'react';
import { drawObserver } from '../../../campaign/ui/veil';
import { LivePortrait } from '../../../comms/bust/live';
import type { BustId } from '../../../comms/bust/cast';
import { shelf } from '../../../comms/bust/shelf';
import { PICTURE, PortraitRenderer } from '../../../comms/portraitRenderer';
import type { FactionId } from '../../../data';
import { plates } from '../../../ui/shell/art';
import type { LeaderStage } from '../../../ui/shell/leaders/renderer';
import { still } from '../../../ui/shell/parts';
import { HERO_IDS, ROSTER, type HeroId } from '../sim/roster';
import { faceOf } from './faces';

/** Four heroes lead their schools and have plates with depth; five have a sculpted head. */
const LEADS: Partial<Record<HeroId, FactionId>> = { eos: 'analyticals', zhou: 'numerics', null: 'agents', mist: 'stochastics' };
const BUST: Partial<Record<HeroId, BustId>> = { lin: 'theis', mesh: 'mesh', pinn: 'pinn', lurker: 'lurker', tide: 'tide' };
const drawn = new PortraitRenderer();

/** The chosen hero, large. The small picture stands until the large one is there, and for good where there is no graphics card. */
export function Hall({ id }: { id: HeroId }): ReactElement {
  const box = useRef<HTMLDivElement>(null), bust = useRef<HTMLCanvasElement>(null), wanted = useRef(id);
  wanted.current = id;
  useEffect(() => {
    const place = box.current!, g = bust.current!.getContext('2d')!, calm = still(), end = new AbortController(), born = performance.now(), live = new LivePortrait(drawn, 5), had = new Set<FactionId>();
    let stage: LeaderStage | null = null, raf = 0, last = -Infinity, off = false;
    window.addEventListener('pointermove', (e) => { if (!stage) return; const r = place.getBoundingClientRect(), k = (v: number): number => Math.max(-1, Math.min(1, v * 2 - 1)); stage.gaze = [k((e.clientX - r.left) / r.width), k((e.clientY - r.top) / r.height)]; }, { signal: end.signal });
    const measure = (): boolean => stage?.resize(place.clientWidth, place.clientHeight, devicePixelRatio) ?? false;
    const paint = (lead: FactionId, now: number): void => { for (const f of had) stage!.place(f, { x: 0, y: 0, w: f === lead ? place.clientWidth : 0, h: place.clientHeight }); stage!.choose(lead); stage!.frame(now, 0); };
    // Another size empties the canvas: the same moment is drawn again at once.
    const size = new ResizeObserver(() => { const lead = LEADS[wanted.current]; if (measure() && lead && place.dataset.shows === 'plates') paint(lead, last); }); size.observe(place);
    void import('../../../ui/shell/leaders/renderer').then(({ LeaderStage: Made, onCard }) => { if (end.signal.aborted || !onCard()) { off = true; return; } stage = new Made(); stage.canvas.className = 'cw-plates'; stage.calm = calm; place.append(stage.canvas); measure(); }).catch(() => { off = true; });
    const show = (kind: string): void => { if (place.dataset.shows !== kind) place.dataset.shows = kind; };
    const draw = (now: number): void => {
      raf = requestAnimationFrame(draw); if (now - last < 15) return; last = now;
      const hero = wanted.current, lead = LEADS[hero];
      if (lead) {
        if (!stage || stage.lost || off) { show('small'); return; }
        if (!had.has(lead)) { had.add(lead); void stage.add(lead, plates(lead)).then(() => { place.dataset[lead] = 'here'; }).catch(() => { off = true; }); }
        if (!place.dataset[lead]) { show('small'); return; }
        if (devicePixelRatio !== stage.density) measure();
        paint(lead, now); show('plates'); return;
      }
      const c = g.canvas, seconds = calm ? 4 : (now - born) / 1000;
      if (hero === 'shen') { if (c.width !== PICTURE.w * 4) { c.width = PICTURE.w * 4; c.height = PICTURE.h * 4; } drawObserver(g, seconds, false); show('bust'); return; }
      const who = BUST[hero]!, view = { mood: 'IDLE', faction: ROSTER[HERO_IDS.indexOf(hero)].faction, rank: 'line', subject: who, foe: false, trouble: null, caption: '', line: '', name: '', talking: false, time: seconds, age: seconds, answered: 9, opened: 9 + seconds, converged: false } as const;
      if (!shelf.has(who)) { void shelf.want(who); show('small'); return; }
      const ok = live.draw(g, view, null, calm, who);
      // The observer is one person among those who wear this helmet: her lamp has the light of the readings.
      if (ok && hero === 'lin') { const l = g.createLinearGradient(0, 0, c.width, c.height); l.addColorStop(0, '#5BF0E2'); l.addColorStop(0.55, '#000000'); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.22; g.fillStyle = l; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
      show(ok ? 'bust' : 'small');
    };
    raf = requestAnimationFrame(draw);
    // Nothing of it stays on the card while the match runs.
    return () => { cancelAnimationFrame(raf); end.abort(); size.disconnect(); stage?.close(); shelf.rest(); };
  }, []);
  return <div ref={box} className="cw-hall" data-shows="small" aria-hidden="true"><img src={faceOf(id)} alt="" /><canvas ref={bust} className="cw-bust" /></div>;
}
