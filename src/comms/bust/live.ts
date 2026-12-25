import type { CommsView } from '../machine';
import { PICTURE, type PortraitRenderer } from '../portraitRenderer';
import { BUST_OF, type BustId } from './cast';
import { Performer, type Voice } from './performer';
import { shelf } from './shelf';

/** Pictures come in whole multiples of the frame of the console, so that few sizes are in use at once. */
export const sizeFor = (width: number): { w: number; h: number } => { const k = Math.max(2, Math.min(4, Math.ceil(width / PICTURE.w - 0.05))); return { w: PICTURE.w * k, h: PICTURE.h * k }; };

/**
 * One face on the page: sculpted wherever that is possible, and otherwise the drawn portrait at its own size. `data-look`
 * on the canvas tells the styles which of the two it is.
 */
export class LivePortrait {
  private readonly play: Performer;
  private count = 0;
  private size = sizeFor(0);
  constructor(private readonly drawn: PortraitRenderer, salt = 1) { this.play = new Performer(salt); }

  /** Whose head it is follows from faction and rank unless `who` says otherwise. True when the sculpture was shown. */
  draw(g: CanvasRenderingContext2D, v: CommsView, voice: Voice | null, calm: boolean, who: BustId = BUST_OF[v.faction][v.rank]): boolean {
    const c = g.canvas, act = this.play.step(v, voice, calm), sculpted = shelf.has(who);
    // Reading the size of an element may cost a layout, so not with every picture.
    if (this.count++ % 30 === 0) this.size = sizeFor(c.clientWidth * devicePixelRatio);
    const { w, h } = sculpted ? this.size : PICTURE;
    if (c.width !== w) { c.width = w; c.height = h; }
    const ok = shelf.draw(g, who, act, w, h);
    if (!ok) {
      if (c.width !== PICTURE.w) { c.width = PICTURE.w; c.height = PICTURE.h; }
      this.drawn.draw(g, v, calm);
    }
    const look = ok ? 'sculpted' : 'drawn';
    if (c.dataset.look !== look) c.dataset.look = look;
    return ok;
  }
}
