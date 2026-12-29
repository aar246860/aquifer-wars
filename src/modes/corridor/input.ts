import { FEEL } from './feel';
import type { View } from './gl/view';
import { OPENS, ROSTER, WHO } from './sim/roster';
import { around, WAY } from './sim/steer';
import { KIND } from './sim/units';
import type { World } from './sim/world';

/** Two ways to play with keys. `hands`: WASD walks and the second skill lies on F. `mouse`: the right button walks and Q W E R lie side by side. */
export type Scheme = 'hands' | 'mouse';
export const KEYS: Record<Scheme, readonly [string, string, string, string]> = { hands: ['Q', 'F', 'E', 'R'], mouse: ['Q', 'W', 'E', 'R'] };
const WALK: Record<string, readonly [number, number]> = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0], ArrowUp: [0, -1], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowRight: [1, 0] };

/** Turns keys, mouse and thumbs into the orders of one hero. The touch buttons write into it as well, see Touch.tsx. */
export class Input {
  scheme: Scheme = 'hands';
  /** Thumb of the left hand, length 0-1; and whether the attack button is held. */
  stickX = 0; stickY = 0; strike = false;
  /** Where the mouse is, shares of the window; -1 without one. */
  private mx = -1; private my = -1;
  private readonly down = new Set<string>();
  private walking = false; private goalX = 0; private goalY = 0; private going = false;
  private striking = false;
  /** Skill that is being aimed with a key, and with a thumb. */
  private held = -1; private thumb = -1; private thumbX = 0; private thumbY = 0; private thumbFar = 0;
  onCard: (i: number) => void = () => undefined;
  /** The space bar takes the card that is marked, if there is one. */
  onSpace: () => void = () => undefined;
  onPause: () => void = () => undefined;
  onFirst: () => void = () => undefined;
  /** A skill cannot be used now: `poor` when only energy is missing. */
  onRefused: (slot: number, poor: boolean) => void = () => undefined;
  /** The match stands still: nothing that is pressed now may count later. */
  private still = false;
  private readonly off: (() => void)[] = [];

  constructor(private readonly field: HTMLElement, private readonly view: View, private world: World, private me: number) {
    const on = <K extends keyof WindowEventMap>(k: K, f: (e: WindowEventMap[K]) => void, target: Window | HTMLElement = window, options?: AddEventListenerOptions): void => { target.addEventListener(k, f as EventListener, options); this.off.push(() => target.removeEventListener(k, f as EventListener, options)); };
    on('keydown', (e) => this.key(e)); on('keyup', (e) => { this.down.delete(e.code); this.release(e.code); }); on('blur', () => this.drop());
    on('pointermove', (e) => { if (e.pointerType === 'mouse') this.point(e); });
    on('pointerdown', (e) => { this.onFirst(); if (e.pointerType !== 'mouse') return; this.point(e); if (e.button === 2) { if (this.held >= 0) { this.held = -1; this.view.aim.slot = -1; } else this.walking = true; } else if (e.button === 0) { this.striking = true; this.choose(); } }, field);
    on('pointerup', (e) => { if (e.pointerType !== 'mouse') return; if (e.button === 2) this.walking = false; else if (e.button === 0) this.striking = false; });
    on('contextmenu', (e) => e.preventDefault(), field);
  }
  start(world: World, me: number): void { this.world = world; this.me = me; this.drop(); this.going = false; }
  rest(still: boolean): void { this.still = still; if (still) this.drop(); }
  private drop(): void { this.down.clear(); this.walking = this.striking = this.strike = false; this.held = this.thumb = -1; this.stickX = this.stickY = 0; this.view.aim.slot = -1; }
  private point(e: PointerEvent): void { const r = this.field.getBoundingClientRect(); this.mx = (e.clientX - r.left) / r.width; this.my = (e.clientY - r.top) / r.height; }

  private slotOf(code: string): number {
    if (this.scheme === 'mouse') return code === 'KeyQ' ? 0 : code === 'KeyW' ? 1 : code === 'KeyE' ? 2 : code === 'KeyR' ? 3 : -1;
    return code === 'KeyQ' ? 0 : code === 'KeyF' ? 1 : code === 'KeyE' ? 2 : code === 'KeyR' ? 3 : -1;
  }
  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /INPUT|SELECT/.test(e.target.tagName))) return;
    if (this.still) { if (e.code === 'Escape' && !e.repeat) this.onPause(); return; }
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    this.onFirst(); this.down.add(e.code);
    if (e.code === 'Escape') { if (this.held >= 0) { this.held = -1; this.view.aim.slot = -1; } else this.onPause(); return; }
    if (e.code === 'Space') { this.onSpace(); return; }
    if (/^Digit[123]$/.test(e.code)) { this.onCard(Number(e.code[5]) - 1); return; }
    const slot = this.slotOf(e.code); if (slot >= 0) this.press(slot);
  }
  /** Says so when a skill will not be ready within the moment for which an order is kept. */
  private get keep(): number { return FEEL.buffer ? FEEL.keep / 1000 : 0; }
  private refused(slot: number): boolean {
    const u = this.world.units[this.me]; if (this.world.ready(u, slot)) return false;
    const shut = slot === 3 && u.level < OPENS, wait = u.cd[slot] > this.keep, poor = u.energy + 5.2 * this.keep * u.flow < ROSTER[u.who].skills[slot].cost && !(u.who === WHO.null && slot === 1 && u.c > 0);
    if (shut || wait || poor) this.onRefused(slot, !shut && !wait); return shut || wait || poor;
  }
  /** What needs no aim goes off at once; everything else shows where it will land until the key comes up again. */
  private press(slot: number): void {
    const u = this.world.units[this.me]; if (!u.live) return;
    if (this.refused(slot)) return;
    if (ROSTER[u.who].skills[slot].aim === 'self') { this.world.ask(u, slot, this.view.worldX(this.mx), this.view.worldY(this.my), this.keep); return; }
    this.held = slot;
  }
  private release(code: string): void {
    const slot = this.slotOf(code); if (slot < 0 || this.held !== slot) return;
    this.held = -1; this.view.aim.slot = -1; this.world.ask(this.world.units[this.me], slot, this.view.worldX(this.mx), this.view.worldY(this.my), this.keep);
  }

  // ---- thumbs ------------------------------------------------------------------------------

  /** The thumb on a skill button: how far it has been pulled, px, and whether it lies in the place to call it off. */
  drag(slot: number, dx: number, dy: number, cancel: boolean): void { this.thumb = slot; this.thumbX = dx; this.thumbY = dy; this.thumbFar = Math.hypot(dx, dy); this.view.aim.cancel = cancel; }
  /** It lets go. A short tap aims by itself at the nearest enemy. */
  loose(slot: number, cancel: boolean): void {
    if (this.thumb !== slot) return; const u = this.world.units[this.me];
    this.aimThumb(); const { x, y } = this.view.aim; this.thumb = -1; this.view.aim.slot = -1; this.view.aim.cancel = false;
    if (cancel || !u.live || this.refused(slot)) return;
    this.world.ask(u, slot, x, y, this.keep);
  }
  /** A finger on an enemy: strike that one first. */
  tap(clientX: number, clientY: number): void { const r = this.field.getBoundingClientRect(), p = this.nearest(this.view.worldX((clientX - r.left) / r.width), this.view.worldY((clientY - r.top) / r.height), 150); if (p >= 0) this.world.units[this.me].want = p; }
  private aimThumb(): void {
    const u = this.world.units[this.me], s = ROSTER[u.who].skills[this.thumb], { aim } = this.view; aim.slot = this.thumb;
    if (this.thumbFar < 14) {
      const p = this.nearest(u.x, u.y, Math.max(260, s.range * 1.15)); if (p >= 0) { const q = this.world.units[p]; aim.x = q.x + (q.x - q.px) * 14; aim.y = q.y + (q.y - q.py) * 14; } else { aim.x = u.x + Math.cos(u.face) * Math.max(60, s.range * 0.8); aim.y = u.y + Math.sin(u.face) * Math.max(60, s.range * 0.8); }
      return;
    }
    // The pull of the thumb stands for the whole reach of the skill.
    const far = Math.min(1, (this.thumbFar - 10) / 62) * Math.max(80, Math.min(600, s.range)); aim.x = u.x + (this.thumbX / this.thumbFar) * far; aim.y = u.y + (this.thumbY / this.thumbFar) * far;
  }

  private nearest(x: number, y: number, far: number): number {
    const { units } = this.world, u = units[this.me]; let best = -1, near = far;
    for (let i = 0; i < units.length; i++) { const p = units[i]; if (p.team === u.team || !this.world.shown(p, u.team) || !this.world.open(p)) continue; const d = Math.hypot(p.x - x, p.y - y) + (p.kind === KIND.hero ? 0 : p.kind < KIND.tower ? 90 : 130); if (d < near) { near = d; best = i; } }
    return best;
  }
  /** The enemy under the pointer, or nearest to it. */
  private choose(): void { const u = this.world.units[this.me], p = this.nearest(this.view.worldX(this.mx), this.view.worldY(this.my), 190); if (p >= 0) u.want = p; }

  /** Once before each step of the match. */
  step(): void {
    const { world: w, view } = this, u = w.units[this.me]; if (!u.live) { u.mx = u.my = 0; this.going = false; return; }
    let x = this.stickX, y = this.stickY;
    if (this.scheme === 'hands') { for (const c of this.down) { const v = WALK[c]; if (v) { x += v[0]; y += v[1]; } } } else for (const c of this.down) { const v = c.startsWith('Arrow') ? WALK[c] : undefined; if (v) { x += v[0]; y += v[1]; } }
    if (this.walking && this.mx >= 0) { this.goalX = view.worldX(this.mx); this.goalY = view.worldY(this.my); this.going = true; }
    if (x !== 0 || y !== 0) this.going = false;
    if (this.going) { const dx = this.goalX - u.x, dy = this.goalY - u.y, d = Math.hypot(dx, dy); if (d < 7) this.going = false; else { x = (dx / d) * Math.min(1, d / 18); y = (dy / d) * Math.min(1, d / 18); } }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (l > 0.05) { around(w, u, x, y); x = WAY[0]; y = WAY[1]; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } }
    if (this.striking && u.want < 0) this.choose();
    if (this.strike) { const p = this.nearest(u.x, u.y, u.reach + 150); if (p >= 0) u.want = p; }
    // Holding the attack walks up to the target, unless the player walks somewhere else.
    if ((this.striking || this.strike) && u.want >= 0 && l <= 0.05) {
      const p = w.units[u.want]; if (p.live && w.shown(p, u.team) && w.gap(u, p) > u.reach - 6) { const d = Math.hypot(p.x - u.x, p.y - u.y) || 1; around(w, u, (p.x - u.x) / d, (p.y - u.y) / d); x = WAY[0]; y = WAY[1]; }
    }
    u.mx = x; u.my = y;
  }
  /** Once for each picture: where the player looks, and what is being aimed. */
  look(): void {
    const { view } = this;
    if (this.down.has('Space') || this.mx < 0 || this.stickX !== 0 || this.stickY !== 0) { view.leanX = this.stickX * 0.5; view.leanY = this.stickY * 0.4; } else { view.leanX = Math.max(-1, Math.min(1, (this.mx - 0.5) * 2)); view.leanY = Math.max(-1, Math.min(1, (this.my - 0.5) * 2)); }
    if (this.thumb >= 0) this.aimThumb(); else if (this.held >= 0) { view.aim.slot = this.held; view.aim.cancel = false; view.aim.x = view.worldX(this.mx); view.aim.y = view.worldY(this.my); }
  }
  close(): void { for (const f of this.off) f(); }
}
