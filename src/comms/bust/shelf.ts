import { loadBust } from './assets';
import { type BustId } from './cast';
import type { Act } from './performer';
import type { BustRenderer } from './renderer';

/** So many figures stay on the graphics card. Whoever has not been shown for the longest time makes room. */
export const KEEP = 4;
/** Milliseconds for which somebody counts as being on the screen: those stay even if there are more than KEEP of them, up to MOST. */
const PRESENT = 1500, MOST = 6;
/** Drawn by the processor a picture would take seconds. */
export const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;

/** Whether this machine can draw the sculpted portraits while a battle is running. */
function fit(): boolean {
  if (import.meta.env.MODE === 'beta') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }), info = gl?.getExtension('WEBGL_debug_renderer_info');
    const ok = !!gl && !(info && SOFTWARE.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return ok;
  } catch { return false; }
}

/**
 * The sculpted portraits of the whole page, on one context: the console, the radio of the campaign and its briefing room
 * all draw from here. A figure is fetched when it is first wanted; until it is there, and wherever it cannot be drawn,
 * `draw` says no and the caller shows the drawn portrait.
 */
export class Shelf {
  renderer: BustRenderer | null = null;
  /** Why there are none; empty while everything is well. */
  problem = '';
  private opening: Promise<void> | null = null;
  /** Newest last. */
  private readonly shown: BustId[] = [];
  private readonly seen = new Map<BustId, number>();
  /** Drawn portraits only, by wish: ?portraits=drawn. */
  off = false;
  private readonly coming = new Map<BustId, Promise<void>>();
  /** Files that are missing or broken are not asked for again. */
  private readonly broken = new Set<BustId>();

  /** `force`: also where it is slow, for the preview. */
  constructor(private readonly force = false, private readonly measured = false) {}

  private known: boolean | null = null;
  /** Whether anything sculpted can be drawn here at all. */
  able(): boolean { return this.force || (this.known ??= fit()); }

  open(): Promise<void> {
    return (this.opening ??= (async () => {
      // The bundler drops everything behind this line from the single page.
      if (import.meta.env.MODE === 'beta') return;
      if (!this.able()) { this.problem = '這台裝置未啟用硬體圖形加速（WebGL2）'; return; }
      try { const { BustRenderer } = await import('./renderer'); this.renderer = new BustRenderer(this.measured); } catch (e) { this.problem = String(e); }
    })());
  }

  has(id: BustId): boolean { return !this.off && !!this.renderer?.has(id) && !this.renderer.lost; }
  /** Figures that are on the card. */
  get held(): readonly BustId[] { return this.shown; }

  /** Nobody is on the line any more: the card gets everything back that belongs to a figure. */
  rest(): void { for (const id of this.shown.splice(0)) this.renderer?.drop(id); this.seen.clear(); }

  /** Has a figure fetched ahead of time; done when it can be drawn, or never will be. */
  want(id: BustId): Promise<void> {
    let job = this.coming.get(id);
    if (!job) this.coming.set(id, job = this.fetch(id).finally(() => this.coming.delete(id)));
    return job;
  }
  private async fetch(id: BustId): Promise<void> {
    await this.open();
    const { renderer, broken } = this;
    if (!renderer || this.off || renderer.lost || renderer.has(id) || broken.has(id)) return;
    try {
      const { data } = await loadBust(id);
      await renderer.add(id, data);
      if (renderer.has(id)) { this.shown.unshift(id); this.seen.set(id, performance.now()); this.tidy(id); }
    } catch (e) { broken.add(id); this.problem = String(e); }
  }

  draw(g: CanvasRenderingContext2D, id: BustId, act: Act, w: number, h: number): boolean {
    if (!this.has(id)) { void this.want(id); return false; }
    const at = this.shown.indexOf(id);
    if (at !== this.shown.length - 1) { this.shown.splice(at, 1); this.shown.push(id); }
    this.seen.set(id, performance.now());
    if (this.shown.length > KEEP) this.tidy(id);
    return this.renderer!.draw(g, id, act, w, h);
  }

  /** The newcomer stands first in the row, as if shown long ago, but is not the one to go. */
  private tidy(fresh: BustId): void {
    const now = performance.now(), idle = (q: BustId): boolean => q !== fresh && now - (this.seen.get(q) ?? -Infinity) > PRESENT;
    while (this.shown.length > KEEP) {
      let at = this.shown.findIndex(idle);
      if (at < 0) { if (this.shown.length <= MOST) return; at = this.shown[0] === fresh ? 1 : 0; }
      const [gone] = this.shown.splice(at, 1);
      this.seen.delete(gone);
      this.renderer!.drop(gone);
    }
  }
}

/** The one of this page. */
export const shelf = new Shelf();
