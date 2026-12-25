import { useEffect, useRef, type ReactElement } from 'react';
import { LivePortrait } from '../../comms/bust/live';
import type { Voice } from '../../comms/bust/performer';
import { PICTURE, PortraitRenderer } from '../../comms/portraitRenderer';
import { CAST, faceOf, type Line, type Who } from '../cast';
import { TYPING } from '../radio';
import { drawObserver, drawSignal } from './veil';

/** ms between two pictures */
const EVERY = 33;
const heads = new PortraitRenderer();
const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Somebody on the screen of the radio; `who` null shows a dead channel. `air` tells what is being said right now.
 * `hear` is what the recording of a line sounds like, for the mouth. All faces of the campaign come from here.
 * `known`: the voice in the fog has given its name.
 */
export function Face({ who, known = false, air, hear }: { who: Who | null; known?: boolean; air: () => { line: Line; age: number } | null; hear: () => Voice | null }): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null), latest = useRef({ air, hear });
  latest.current = { air, hear };
  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    // The channel crackles when somebody comes on, not with every line.
    const born = performance.now(), live = new LivePortrait(heads, who ? Object.keys(CAST).indexOf(who) + 1 : 1);
    let raf = 0, last = -Infinity;
    const draw = (now: number): void => {
      raf = requestAnimationFrame(draw);
      if (now - last < EVERY) return;
      last = now;
      if (!who) {
        if (g.canvas.width !== PICTURE.w) { g.canvas.width = PICTURE.w; g.canvas.height = PICTURE.h; }
        delete g.canvas.dataset.look;
        snow(g, calm() ? 0 : Math.floor(now / 90));
        return;
      }
      const said = latest.current.air(), mine = said?.line.who === who ? said : null;
      if (who === 'mist') {
        const size = known ? 3 : 1, t = calm() ? 1 : now / 1000, talks = !!mine && mine.age * TYPING < [...mine.line.text].length + 3;
        if (g.canvas.width !== PICTURE.w * size) { g.canvas.width = PICTURE.w * size; g.canvas.height = PICTURE.h * size; }
        g.canvas.dataset.look = known ? 'person' : 'signal';
        if (known) drawObserver(g, t, talks); else drawSignal(g, t, talks ? 1 : mine ? 0.12 : 0);
        return;
      }
      const view = faceOf(who, mine?.line ?? null, mine?.age ?? 0, now / 1000, !!mine && mine.age * TYPING < [...mine.line.text].length + 3);
      const { bust } = CAST[who], sculpted = live.draw(g, { ...view, subject: bust ?? null, opened: (now - born) / 1000 }, mine?.line.voice ? latest.current.hear() : null, calm(), bust ?? undefined), { width: w, height: h } = g.canvas;
      // The light on the person: the same head as an ordinary unit, but never mistaken for one.
      const light = g.createLinearGradient(0, 0, w, h);
      light.addColorStop(0, CAST[who].light); light.addColorStop(0.55, '#000000');
      g.globalCompositeOperation = 'screen'; g.globalAlpha = (mine ? 0.3 : 0.12) * (sculpted ? 0.5 : 1); g.fillStyle = light; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = mine ? 0 : 0.42; g.fillStyle = '#0D1013'; g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [who, known]);
  return <canvas ref={ref} width={PICTURE.w} height={PICTURE.h} aria-hidden="true" />;
}

/** Noise of an empty channel, in blocks of two. */
function snow(g: CanvasRenderingContext2D, beat: number): void {
  g.fillStyle = '#0F1417'; g.fillRect(0, 0, PICTURE.w, PICTURE.h);
  let s = (beat * 7919 + 17) >>> 0;
  for (let y = 0; y < PICTURE.h; y += 2) {
    for (let x = 0; x < PICTURE.w; x += 2) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const v = s >>> 24;
      if (v < 170) continue;
      g.fillStyle = v > 246 ? '#5C6A72' : v > 220 ? '#36424A' : '#222B31';
      g.fillRect(x, y, 2, 2);
    }
  }
}
