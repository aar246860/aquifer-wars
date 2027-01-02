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
/** A finger: s until a throw has lost most of its speed, s until a pulled edge is back, and how far in screen px the edge gives way at most. */
const GLIDE = 0.26, SPRING = 0.09, GIVE = 44;
/** Closeness in which somebody with a small screen in the hands starts. */
const IN_HAND = 0.85;

const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/**
 * What part of the world is in sight. It keeps the centre and not a corner, so a window that changes its size
 * goes on looking at the same place. "Screen" is CSS px from the upper left corner of the battlefield.
 */
export class Camera {
  /** Where it was told to look. What it looks at stays inside the map; see `cx`. */
  private x = 0;
  private y = 0;
  /** Size of the map, px of the world. */
  private world = { w: WORLD_W, h: WORLD_H };
  map(w: number, h: number): void { this.world = { w, h }; this.now = this.goal; }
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
  /** A finger holds the ground, or has thrown it (screen px per second). `pullX`, `pullY`: screen px beyond the edge of the map. */
  private grip = false;
  private throwX = 0;
  private throwY = 0;
  private pullX = 0;
  private pullY = 0;
  /** The screen is small and near the eyes: it starts closer than a window of that width would. */
  inHand = false;
  /** Screen px along each side that something else covers. The edges of the map can be moved out from under them. */
  private covered = { left: 0, top: 0, right: 0, bottom: 0 };

  /** Zoom at which the map just fills the window, or the furthest one. */
  private get least(): number { return Math.max(this.furthest, this.width / this.world.w, this.height / this.world.h); }
  /** On a dense display the same picture may use fewer CSS px. */
  private get standard(): number { return clamp(Math.max(1 / Math.max(1, this.ratio), this.width / STANDARD_WIDTH, this.inHand ? IN_HAND : 0), this.least, this.most); }
  private get most(): number { return Math.max(CLOSEST, (1.5 * this.width) / STANDARD_WIDTH, this.least); }
  private get goal(): number { return clamp(this.standard * this.chosen, this.least, this.most); }

  /** Screen px per world px. */
  get zoom(): number { return this.now; }
  /** Size of the view, world px. */
  get w(): number { return this.width / this.now; }
  get h(): number { return this.height / this.now; }
  private get cx(): number { const { left, right } = this.covered; return clamp(this.x, (this.width / 2 - left) / this.now, this.world.w - (this.width / 2 - right) / this.now); }
  private get cy(): number { const { top, bottom } = this.covered; return clamp(this.y, (this.height / 2 - top) / this.now, this.world.h - (this.height / 2 - bottom) / this.now); }
  get left(): number { return this.cx - this.w / 2 + give(this.pullX) / this.now; }
  get top(): number { return this.cy - this.h / 2 + give(this.pullY) / this.now; }

  toWorld(sx: number, sy: number): { x: number; y: number } { return { x: this.left + sx / this.now, y: this.top + sy / this.now }; }

  resize(width: number, height: number, ratio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.ratio = ratio;
    this.now = this.goal;
  }

  /** The middle of what nothing covers, on the screen. */
  get middle(): { x: number; y: number } { const { left, top, right, bottom } = this.covered; return { x: (this.width + left - right) / 2, y: (this.height + top - bottom) / 2 }; }

  /** Something else covers the screen now. What it was told to look at moves into the middle of the rest. */
  cover(left: number, top: number, right: number, bottom: number): void {
    const { covered: c, middle, now } = this;
    if (c.left === left && c.top === top && c.right === right && c.bottom === bottom) return;
    const x = this.x - (this.width / 2 - middle.x) / now, y = this.y - (this.height / 2 - middle.y) / now;
    this.covered = { left, top, right, bottom };
    this.centerOn(x, y);
  }

  centerOn(x: number, y: number): void { const { middle, now } = this; this.x = x + (this.width / 2 - middle.x) / now; this.y = y + (this.height / 2 - middle.y) / now; this.throwX = this.throwY = this.pullX = this.pullY = 0; }

  /** Part `k` of the way to a place, counted from the middle that centerOn() aims at: beside the plates of a phone that is not the middle of the screen. */
  glideTo(x: number, y: number, k: number): void { const { middle: m } = this, at = this.toWorld(m.x, m.y); this.centerOn(at.x + (x - at.x) * k, at.y + (y - at.y) * k); }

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

  /** A finger comes down on the ground: whatever glided stands still. */
  hold(): void { this.throwX = this.throwY = 0; }

  /** The finger takes the ground along (`held`), or its throw does. Beyond the edge of the map it gives way a little, against more and more resistance. */
  pull(sx: number, sy: number, held = false): void {
    if (held) this.grip = true;
    const { cx, cy, now } = this;
    // What lies beyond the edge is walked back first.
    const back = (pull: number, d: number): [number, number] => (pull * d >= 0 ? [pull, d] : Math.abs(d) >= Math.abs(pull) ? [0, d + pull] : [pull + d, 0]);
    const [px, dx] = back(this.pullX, sx), [py, dy] = back(this.pullY, sy);
    this.x = cx + dx / now; this.y = cy + dy / now;
    this.pullX = px + (this.x - this.cx) * now;
    this.pullY = py + (this.y - this.cy) * now;
    this.x = this.cx; this.y = this.cy;
  }

  /** The finger has let go, at this speed in screen px per second. */
  letGo(vx = 0, vy = 0): void {
    this.grip = false;
    this.throwX = this.pullX === 0 ? vx : 0;
    this.throwY = this.pullY === 0 ? vy : 0;
  }

  /** Two fingers: at once and without easing, so the ground stays under them. */
  pinch(factor: number, sx: number, sy: number): void {
    const at = this.toWorld(sx, sy);
    this.chosen = clamp(this.now * factor, this.least, this.most) / this.standard;
    this.now = this.goal;
    this.x = at.x + (this.width / 2 - sx) / this.now;
    this.y = at.y + (this.height / 2 - sy) / this.now;
    this.pullX = this.pullY = 0;
    this.x = this.cx; this.y = this.cy;
  }

  private glide(dt: number, calm: boolean): void {
    if (this.grip) return;
    if (this.throwX !== 0 || this.throwY !== 0) {
      if (calm) this.throwX = this.throwY = 0;
      this.pull(this.throwX * dt, this.throwY * dt);
      const k = Math.exp(-dt / GLIDE), spent = k * 0.5 ** (dt * 60);
      // At the edge the throw is spent, and the edge comes back by itself.
      this.throwX *= this.pullX === 0 ? k : spent;
      this.throwY *= this.pullY === 0 ? k : spent;
      if (Math.hypot(this.throwX, this.throwY) < 12) this.throwX = this.throwY = 0;
    }
    if (this.pullX !== 0 || this.pullY !== 0) {
      const k = calm ? 0 : Math.exp(-dt / SPRING);
      if (this.throwX === 0) this.pullX = Math.abs(this.pullX * k) < 0.5 ? 0 : this.pullX * k;
      if (this.throwY === 0) this.pullY = Math.abs(this.pullY * k) < 0.5 ? 0 : this.pullY * k;
    }
  }

  /** Closer (above 1) or further away; the ground under this point of the screen stays there. */
  zoomBy(factor: number, sx: number, sy: number): void {
    this.chosen = clamp(this.goal * factor, this.least, this.most) / this.standard;
    this.anchor = { x: sx, y: sy };
  }

  /** `dx`, `dy`: direction and strength of scrolling, up to 1 each. `calm` leaves out the easing. */
  update(dt: number, dx: number, dy: number, calm = false): void {
    this.glide(dt, calm);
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

/** Screen px by which an edge gives way when it is pulled this far. */
const give = (pull: number): number => Math.sign(pull) * GIVE * (1 - Math.exp(-Math.abs(pull) / (GIVE * 2.2)));

/** How hard the pointer pushes against an edge of the window: 0 outside the zone, 1 right at the edge. */
export function edgePush(at: number, size: number, zone: number): number {
  const push = (d: number): number => (d >= zone ? 0 : clamp(1 - (d - 4) / zone, 0.25, 1));
  return push(size - 1 - at) - push(at);
}
