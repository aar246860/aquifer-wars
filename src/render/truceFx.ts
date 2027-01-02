import { TICK_RATE, TILE } from '../engine/constants';
import { Prng } from '../engine/prng';
import type { Sim } from '../engine/sim';

type G = CanvasRenderingContext2D;
type Box = { x: number; y: number; w: number; h: number };
/** Gets the places that shine on the ground. */
type Shine = (x: number, y: number, late: boolean, power: number) => void;
/** Width of the barrier, and the length after which its pattern begins again, px of the world. */
const WIDE = 2 * TILE, REPEAT = 256;
const LAPIS = '#3F8CFF', TEAL = '#63F0E6', AMBER = '#FFC46B', PALE = '#FFF0CF', INK = '#0D1013';
/** The same as light on the ground. */
export const TRUCE_GLOW = { calm: [0.1, 0.5, 0.95], late: [1, 0.55, 0.16] } as const;
/** Seconds before the end in which it warns, seconds of the collapse, and seconds the break takes from the middle to the ends. */
export const LATE = 10;
const FALL = 1.9, BREAK = 0.5;
/** Tiles between two posts, and pieces per line when it breaks. */
const POST = 5, PIECES = 110;

function strip(body: string, core: string, seed: number): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: WIDE, height: REPEAT }), g = c.getContext('2d')!, rng = new Prng(seed);
  const across = g.createLinearGradient(0, 0, WIDE, 0);
  for (const [k, a] of [[0, 0], [0.1, 0.16], [0.34, 0.3], [0.5, 0.42], [0.66, 0.3], [0.9, 0.16], [1, 0]]) across.addColorStop(k, `${body}${Math.round(a * 255).toString(16).padStart(2, '0')}`);
  g.fillStyle = across; g.fillRect(0, 0, WIDE, REPEAT);
  // Lines of equal head, steepest in the middle: the water stands on both sides and cannot pass.
  g.lineJoin = 'round';
  for (let i = 0; i < 9; i++) {
    const k = (i - 4) / 4, x = WIDE / 2 + Math.sign(k) * Math.abs(k) ** 1.5 * (WIDE / 2 - 5), sway = 2.5 + rng.next() * 2.5, phase = rng.next() * 6.28, turns = 1 + Math.floor(rng.next() * 3);
    g.beginPath();
    for (let y = -4; y <= REPEAT + 4; y += 4) g.lineTo(x + Math.sin((y / REPEAT) * Math.PI * 2 * turns + phase) * sway * (0.3 + Math.abs(k)), y);
    g.globalAlpha = i === 4 ? 0.95 : 0.55 - 0.3 * Math.abs(k); g.strokeStyle = i === 4 ? core : body; g.lineWidth = i === 4 ? 2.5 : 1.3; g.stroke();
  }
  return c;
}

/** Pieces of the broken barrier: where along the line, which way, how fast, how large, how they turn. */
const pieces = ((): Float32Array => { const rng = new Prng(771), a = new Float32Array(PIECES * 6); for (let i = 0; i < a.length; i++) a[i] = rng.next(); return a; })();

/** The hydraulic barrier of a ceasefire, its last seconds, and how it comes down. It reads the match and keeps only the clock of the collapse. */
export class TruceFx {
  private sheets: { calm: HTMLCanvasElement; late: HTMLCanvasElement } | null = null;
  /** Seconds since it broke; below zero: nothing is falling. */
  private since = -1;
  private across = false;

  consume(sim: Sim): void {
    for (const ev of sim.events) if (ev.e === 'truce') { this.since = 0; this.across = ev.across; }
  }

  draw(g: G, sim: Sim, now: number, time: number, dt: number, view: Box, calm: boolean, shine: Shine | null): void {
    const { truce } = sim;
    if (this.since >= 0 && (this.since += dt) > FALL) this.since = -1;
    if (!truce && this.since < 0) return;
    const { w, h } = sim.layout, left = truce ? Math.max(0, (truce.until - now) / TICK_RATE) : 0;
    // 0 while there is time, 1 at the very end; in between it beats on every second.
    const late = truce ? Math.max(0, 1 - left / LATE) : 1, beat = truce && left < LATE && !calm ? 1 - ((LATE - left) % 1) : 0, clock = calm ? 0 : time;
    this.line(g, (w / 2) * TILE, h * TILE, false, late, beat, clock, view, calm, shine);
    if (truce ? truce.across : this.across) this.line(g, (h / 2) * TILE, w * TILE, true, late, beat, clock, view, calm, shine);
  }

  /** One line of length `to` from north to south at `at`, or `flat`: from west to east. */
  private line(g: G, at: number, to: number, flat: boolean, late: number, beat: number, time: number, view: Box, calm: boolean, shine: Shine | null): void {
    const a = Math.max(0, flat ? view.x : view.y), b = Math.min(to, flat ? view.x + view.w : view.y + view.h), side = flat ? view.y : view.x, span = flat ? view.h : view.w;
    if (b <= a || at < side - 340 || at > side + span + 340) return;
    const { since } = this, falling = since >= 0, mid = to / 2, gone = falling ? (since / BREAK) * mid : 0, step = POST * TILE;
    g.save();
    // From here on the line runs along y and lies at x = 0.
    if (flat) g.transform(0, 1, 1, 0, 0, at); else g.translate(at, 0);
    if (!falling) this.band(g, a, b, late, beat, time);
    else {
      if (mid - gone > a) this.band(g, a, Math.min(b, mid - gone), 1, 1, time);
      if (mid + gone < b) this.band(g, Math.max(a, mid + gone), b, 1, 1, time);
      if (!calm) this.collapse(g, a, b, to, since, gone);
    }
    g.restore();
    if (shine) for (let t = Math.ceil(a / step) * step; t <= b; t += step) {
      const off = Math.abs(t - mid), broken = falling && off < gone, power = broken ? 2.4 * Math.max(0, 1 - (since - (off / mid) * BREAK) / 0.7) : 0.62 + 0.9 * beat * late;
      if (power > 0.02) shine(flat ? t : at, flat ? at : t, late > 0 && (falling || Math.floor(t / step) % 2 === 0), power);
    }
  }

  private layer(g: G, image: HTMLCanvasElement, alpha: number, shift: number, a: number, b: number): void {
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    shift = ((shift % REPEAT) + REPEAT) % REPEAT;
    for (let y = Math.floor((a - shift) / REPEAT) * REPEAT + shift; y < b; y += REPEAT) {
      const y0 = Math.max(a, y), y1 = Math.min(b, y + REPEAT);
      if (y1 > y0) g.drawImage(image, 0, y0 - y, WIDE, y1 - y0, -WIDE / 2, y0, WIDE, y1 - y0);
    }
  }

  private band(g: G, a: number, b: number, late: number, beat: number, time: number): void {
    const { calm, late: hot } = this.sheets ??= { calm: strip(LAPIS, TEAL, 5), late: strip(AMBER, PALE, 5) };
    this.layer(g, calm, 1 - 0.55 * late, time * 16, a, b);
    this.layer(g, calm, 0.5, time * -27, a, b);
    this.layer(g, hot, late > 0 ? 0.25 + 0.45 * late + 0.3 * beat : 0, time * 22, a, b);
    // Both banks have a dark line beside the bright one, so that they are seen on bright and on dark ground.
    g.globalAlpha = 0.5; g.fillStyle = INK; g.fillRect(-WIDE / 2 - 1, a, 4, b - a); g.fillRect(WIDE / 2 - 3, a, 4, b - a);
    g.globalAlpha = 0.9; g.fillStyle = TEAL; g.fillRect(-WIDE / 2, a, 2, b - a); g.fillRect(WIDE / 2 - 2, a, 2, b - a);
    // Posts hold it; a point of light beats in each of them.
    const step = POST * TILE, r = 6.5 + 2 * beat * late;
    for (let y = Math.ceil(a / step) * step; y <= b; y += step) for (let s = -1; s < 2; s += 2) {
      const x = s * (WIDE / 2 - 1);
      g.globalAlpha = 1;
      g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
      g.fillStyle = INK; g.fill(); g.lineWidth = 2; g.strokeStyle = late > 0 ? AMBER : TEAL; g.stroke();
      g.globalAlpha = 0.55 + 0.45 * Math.sin(time * 2.2 + y * 0.01 + s); g.fillStyle = late > 0 ? PALE : '#DFFFFB'; g.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
  }

  /** Two fronts run away from the line, and what it was made of flies apart behind the break. */
  private collapse(g: G, a: number, b: number, to: number, since: number, gone: number): void {
    const mid = to / 2;
    // Each front is a curve: where the line broke first it has come furthest. Short slopes with a shared edge, so that it has no steps.
    const age = (y: number): number => (since - ((Math.hypot(y - mid, 110) - 110) / mid) * BREAK) / 0.9, reach = (k: number): number => WIDE / 2 + 300 * (1 - (1 - Math.max(0, k)) ** 2);
    for (let y = Math.floor(a / 32) * 32; y < b; y += 32) {
      const k0 = age(y), k1 = age(y + 32), k = (k0 + k1) / 2;
      if (k <= 0 || k >= 1) continue;
      const x0 = reach(k0), x1 = reach(k1);
      g.fillStyle = k < 0.3 ? PALE : TEAL;
      // A bright crest, and the swell behind it.
      for (let ring = 0; ring < 2; ring++) {
        const wide = (ring ? 46 : 9) * (1 - k) + 2, back = ring ? wide : 0;
        g.globalAlpha = (ring ? 0.16 : 0.75) * (1 - k) ** 1.5;
        for (let s = -1; s < 2; s += 2) { g.beginPath(); g.moveTo(s * (x0 - back), y); g.lineTo(s * (x0 - back + wide), y); g.lineTo(s * (x1 - back + wide), y + 32); g.lineTo(s * (x1 - back), y + 32); g.closePath(); g.fill(); }
      }
    }
    for (let i = 0; i < PIECES; i++) {
      const o = i * 6, y = pieces[o] * to, off = Math.abs(y - mid);
      if (off > gone || y < a - 60 || y > b + 60) continue;
      const k = (since - (off / mid) * BREAK) / 1.25;
      if (k >= 1) continue;
      const s = pieces[o + 1] < 0.5 ? -1 : 1, run = (40 + 170 * pieces[o + 2]) * (1 - (1 - k) ** 2), x = s * (pieces[o + 5] * WIDE * 0.5 + run), r = (5 + 12 * pieces[o + 3]) * (1 - 0.6 * k);
      const turn = pieces[o + 4] * 6.28 + k * 5 * s, c = Math.cos(turn) * r, e = Math.sin(turn) * r, along = y + (pieces[o + 4] - 0.5) * 70 * k;
      g.globalAlpha = (1 - k) ** 1.2;
      g.beginPath(); g.moveTo(x + c, along + e); g.lineTo(x - e * 0.5, along + c * 0.5); g.lineTo(x - c, along - e); g.lineTo(x + e * 0.35, along - c * 0.35); g.closePath();
      g.fillStyle = i % 3 === 0 ? AMBER : i % 3 === 1 ? TEAL : LAPIS; g.fill();
    }
  }
}
