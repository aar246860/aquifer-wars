import { WORLD_H, WORLD_W } from '../engine/constants';

/** The furthest and the closest view; very wide windows may go closer. Further out than the map is never allowed, so no black bars appear. */
export const FURTHEST = 0.6;
const CLOSEST = 2;
/** Width of the battlefield, in world px, that a wide window starts with. */
const STANDARD_WIDTH = 1500;
/** One notch of the wheel. */
export const NOTCH = 1.15;
/** Time constants in seconds: a zoom step has settled after about three of them. */
const ZOOM_EASE = 0.04, SCROLL_EASE = 0.05;
/** Screen px per second. */
export const SCROLL_SPEED = 900;

const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/**
 * What part of the world is in sight. It keeps the centre and not a corner, so a window that changes its size
 * goes on looking at the same place. "Screen" is CSS px from the upper left corner of the battlefield.
 */
export class Camera {
  /** Where it was told to look. What it looks at stays inside the map; see `cx`. */
  private x = 0;
  private y = 0;
  /** CSS px */
  width = 1280;
  height = 576;
  private ratio = 1;
  /** Closeness chosen by the player, as a multiple of `standard`. */
  private chosen = 1;
  /** The furthest view of this match. Whoever only watches on a narrow screen may go further out. */
  furthest = FURTHEST;
  private now = 1;
  private anchor = { x: 0, y: 0 };
  private vx = 0;
  private vy = 0;

  /** Zoom at which the map just fills the window, or the furthest one. */
  private get least(): number { return Math.max(this.furthest, this.width / WORLD_W, this.height / WORLD_H); }
  /** On a dense display the same picture may use fewer CSS px. */
  private get standard(): number { return clamp(Math.max(1 / Math.max(1, this.ratio), this.width / STANDARD_WIDTH), this.least, this.most); }
  private get most(): number { return Math.max(CLOSEST, (1.5 * this.width) / STANDARD_WIDTH, this.least); }
  private get goal(): number { return clamp(this.standard * this.chosen, this.least, this.most); }

  /** Screen px per world px. */
  get zoom(): number { return this.now; }
  /** Size of the view, world px. */
  get w(): number { return this.width / this.now; }
  get h(): number { return this.height / this.now; }
  private get cx(): number { return clamp(this.x, this.w / 2, WORLD_W - this.w / 2); }
  private get cy(): number { return clamp(this.y, this.h / 2, WORLD_H - this.h / 2); }
  get left(): number { return this.cx - this.w / 2; }
  get top(): number { return this.cy - this.h / 2; }

  toWorld(sx: number, sy: number): { x: number; y: number } { return { x: this.left + sx / this.now, y: this.top + sy / this.now }; }

  resize(width: number, height: number, ratio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.ratio = ratio;
    this.now = this.goal;
  }

  centerOn(x: number, y: number): void { this.x = x; this.y = y; }

  /** As much of the map as there is room for, at once. */
  overview(): void { this.chosen = this.least / this.standard; this.now = this.goal; }

  /** By a distance on the screen. */
  moveBy(sx: number, sy: number): void {
    // From where it really looks: a wish outside the map would first have to be walked back.
    this.x = this.cx + sx / this.now;
    this.y = this.cy + sy / this.now;
    this.x = this.cx;
    this.y = this.cy;
  }

  /** Closer (above 1) or further away; the ground under this point of the screen stays there. */
  zoomBy(factor: number, sx: number, sy: number): void {
    this.chosen = clamp(this.goal * factor, this.least, this.most) / this.standard;
    this.anchor = { x: sx, y: sy };
  }

  /** `dx`, `dy`: direction and strength of scrolling, up to 1 each. `calm` leaves out the easing. */
  update(dt: number, dx: number, dy: number, calm = false): void {
    if (this.now !== this.goal) {
      const { goal, anchor } = this, at = this.toWorld(anchor.x, anchor.y);
      this.now *= (goal / this.now) ** (calm ? 1 : 1 - Math.exp(-dt / ZOOM_EASE));
      if (Math.abs(goal / this.now - 1) < 0.001) this.now = goal;
      this.x = at.x + (this.width / 2 - anchor.x) / this.now;
      this.y = at.y + (this.height / 2 - anchor.y) / this.now;
      this.x = this.cx;
      this.y = this.cy;
    }
    // A diagonal is no faster than a straight line.
    const long = Math.max(1, Math.hypot(dx, dy)), k = calm ? 1 : 1 - Math.exp(-dt / SCROLL_EASE);
    this.vx += ((dx / long) * SCROLL_SPEED - this.vx) * k;
    this.vy += ((dy / long) * SCROLL_SPEED - this.vy) * k;
    if (dx === 0 && Math.abs(this.vx) < 8) this.vx = 0;
    if (dy === 0 && Math.abs(this.vy) < 8) this.vy = 0;
    if (this.vx !== 0 || this.vy !== 0) this.moveBy(this.vx * dt, this.vy * dt);
  }
}

/** How hard the pointer pushes against an edge of the window: 0 outside the zone, 1 right at the edge. */
export function edgePush(at: number, size: number, zone: number): number {
  const push = (d: number): number => (d >= zone ? 0 : clamp(1 - (d - 4) / zone, 0.25, 1));
  return push(size - 1 - at) - push(at);
}
