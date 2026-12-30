/** Screen px a finger may tremble in a tap. */
export const SLOP = 10;
/** ms until a finger that rests is a question instead of an order. */
export const HOLD = 400;
/** ms after which a finger only rests there: it orders nothing any more. */
export const REST = 700;
/** ms and screen px between the two taps of a double one. */
export const TWICE = 320, TWICE_NEAR = 32;
/** ms of the last movement that a throw is measured by. */
const FRESH = 90;

/** What the finger that has just come down would take along. */
export type Grip = 'ground' | 'box' | 'site';

/** The battlefield, as the fingers see it. All places are screen px from its upper left corner. */
export interface Ground {
  grip(x: number, y: number): Grip;
  /** Too close to a button or to the edge of the glass to mean the ground: such a finger may move the picture, and nothing else. */
  blind(x: number, y: number): boolean;
  /** A tap that was not counted: the player should see that. */
  missed(x: number, y: number): void;
  /** The first finger is down: whatever still glides stands still. */
  still(): void;
  tap(x: number, y: number, twice: boolean): void;
  /** True: there was something to ask about, and the finger gives no order any more. */
  hold(x: number, y: number): boolean;
  /** The finger that asked has gone. */
  unhold(): void;
  pan(dx: number, dy: number): void;
  /** px per second */
  fling(vx: number, vy: number): void;
  pinch(factor: number, x: number, y: number): void;
  box(x0: number, y0: number, x1: number, y1: number, done: boolean): void;
  carry(dx: number, dy: number, x: number, y: number, done: boolean): void;
  /** A second finger, or the system, has broken off a box. */
  drop(): void;
}

type State = 'idle' | 'pressed' | 'held' | 'pinch' | Grip;
interface Finger { x: number; y: number }

/**
 * One finger, or two. A tap is an order, a drag moves what lies under the finger, two fingers always move and zoom the ground.
 * Whatever two fingers have begun never ends in a tap, and a third finger is a hand that rests on the glass.
 */
export class Gestures {
  private readonly fingers = new Map<number, Finger>();
  private state: State = 'idle';
  private grip: Grip = 'ground';
  private from = { x: 0, y: 0, at: 0, asked: false, blind: false };
  private trail: { x: number; y: number; at: number }[] = [];
  private lastTap = { x: 0, y: 0, at: -Infinity };

  constructor(private readonly ground: Ground) {}

  get busy(): boolean { return this.fingers.size > 0; }

  down(id: number, x: number, y: number, now: number): void {
    if (this.fingers.size >= 2) return;
    this.fingers.set(id, { x, y });
    if (this.fingers.size === 1) {
      this.ground.still();
      this.state = 'pressed';
      this.from = { x, y, at: now, asked: false, blind: this.ground.blind(x, y) };
      this.trail = [{ x, y, at: now }];
      this.grip = this.ground.grip(x, y);
      return;
    }
    if (this.state === 'held') this.ground.unhold();
    if (this.grip === 'box') this.ground.drop();
    this.state = 'pinch';
  }

  move(id: number, x: number, y: number, now: number): void {
    const f = this.fingers.get(id);
    if (!f) return;
    if (this.state === 'pinch') {
      const a = this.middle();
      f.x = x; f.y = y;
      const b = this.middle();
      this.ground.pan(b.x - a.x, b.y - a.y);
      if (a.far > 0 && b.far > 0) this.ground.pinch(b.far / a.far, b.x, b.y);
      return;
    }
    if (this.state === 'pressed') {
      if (Math.hypot(x - this.from.x, y - this.from.y) <= SLOP) return;
      this.state = this.grip;
    }
    const dx = x - f.x, dy = y - f.y;
    f.x = x; f.y = y;
    switch (this.state) {
      case 'ground': this.ground.pan(dx, dy); this.trail.push({ x, y, at: now }); if (this.trail.length > 12) this.trail.shift(); break;
      case 'box': this.ground.box(this.from.x, this.from.y, x, y, false); break;
      case 'site': this.ground.carry(dx, dy, x, y, false); break;
    }
  }

  up(id: number, x: number, y: number, now: number): void {
    if (!this.fingers.has(id)) return;
    this.move(id, x, y, now);
    this.fingers.delete(id);
    const { state } = this;
    if (state === 'pinch') {
      if (this.fingers.size > 0) { this.state = 'ground'; this.grip = 'ground'; this.trail = []; } else { this.state = 'idle'; this.ground.fling(0, 0); }
      return;
    }
    this.state = 'idle';
    switch (state) {
      case 'pressed': {
        if (this.from.blind || now - this.from.at > REST) { this.ground.missed(x, y); break; }
        const twice = now - this.lastTap.at < TWICE && Math.hypot(x - this.lastTap.x, y - this.lastTap.y) < TWICE_NEAR;
        this.lastTap = { x, y, at: twice ? -Infinity : now };
        this.ground.tap(this.from.x, this.from.y, twice);
        break;
      }
      case 'held': this.ground.unhold(); break;
      case 'ground': {
        const recent = this.trail.filter((p) => now - p.at < FRESH), a = recent[0], b = recent[recent.length - 1];
        if (a && b && b.at - a.at > 8) this.ground.fling(((b.x - a.x) / (b.at - a.at)) * 1000, ((b.y - a.y) / (b.at - a.at)) * 1000); else this.ground.fling(0, 0);
        break;
      }
      case 'box': this.ground.box(this.from.x, this.from.y, x, y, true); break;
      case 'site': this.ground.carry(0, 0, x, y, true); break;
    }
  }

  /** The system has taken the fingers away: nothing they were about to do happens. */
  cancel(): void {
    if (this.state === 'held') this.ground.unhold();
    if (this.fingers.size > 0) { this.ground.drop(); this.ground.fling(0, 0); }
    this.fingers.clear();
    this.state = 'idle';
  }

  /** Every picture: a finger that has rested long enough asks. */
  tick(now: number): void {
    if (this.state !== 'pressed' || this.from.asked || this.from.blind || now - this.from.at < HOLD) return;
    // Asked once; where there is nothing to ask about, it stays a slow tap for a moment longer.
    this.from.asked = true;
    if (this.ground.hold(this.from.x, this.from.y)) this.state = 'held';
  }

  private middle(): { x: number; y: number; far: number } {
    const [a, b = a] = [...this.fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) };
  }
}

/** Leads the fingers on the canvas to the gestures. While `on` says no, the browser and the other listeners have them. */
export function bindGestures(canvas: HTMLCanvasElement, signal: AbortSignal, gestures: Gestures, on: () => boolean): void {
  const at = (e: PointerEvent): [number, number] => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !on()) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* gone already */ }
    gestures.down(e.pointerId, ...at(e), e.timeStamp);
  }, { signal });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') gestures.move(e.pointerId, ...at(e), e.timeStamp); }, { signal });
  canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') gestures.up(e.pointerId, ...at(e), e.timeStamp); }, { signal });
  canvas.addEventListener('pointercancel', (e) => { if (e.pointerType !== 'mouse') gestures.cancel(); }, { signal });
  window.addEventListener('blur', () => gestures.cancel(), { signal });
  // Or the browser sends the same touch once more as a mouse, scrolls, zooms the page or opens its magnifier.
  for (const k of ['touchstart', 'touchmove', 'touchend'] as const) canvas.addEventListener(k, (e) => { if (on() && e.cancelable) e.preventDefault(); }, { signal, passive: false });
}
