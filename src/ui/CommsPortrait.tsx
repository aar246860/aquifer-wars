import { useEffect, useRef, type ReactElement } from 'react';
import { PICTURE } from '../comms/portraitRenderer';
import type { Game, HudState } from './game';

/** The face of whoever is on the line, and what it says. */
export function CommsPortrait({ game, hud }: { game: Game; hud: HudState }): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { game.attachPortrait(ref.current); return () => game.attachPortrait(null); }, [game]);
  const v = hud.comms;
  return (
    <section
      className={`comms ${v.faction}${v.trouble ? ` trouble ${v.trouble}` : ''}`} aria-label="通訊頭像" data-testid="comms"
      data-mood={v.mood} data-rank={v.rank} data-trouble={v.trouble ?? ''} data-foe={v.foe} title={v.line ? `${v.name}：${v.line}` : v.name}
    >
      <canvas ref={ref} width={PICTURE.w} height={PICTURE.h} data-testid="portrait" />
      <p className={v.talking ? 'caption talking' : 'caption'} data-testid="caption">{v.caption}</p>
    </section>
  );
}
