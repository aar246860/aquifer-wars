import { FLOOD } from '../data';
import { MAP_H, MAP_W, TICK_RATE, TILE } from '../engine/constants';
import { FLOOD_HALF, crestAt } from '../engine/ground';
import type { Flood } from '../engine/types';
import type { Rect } from '../map/mapData';
import { HALF_WIDTH, channel } from '../map/layouts/river';
import { DANGER } from './subsidence';

type G = CanvasRenderingContext2D;
const INK = '#040302', clamp = (v: number): number => Math.max(0, Math.min(1, v));
const frac = (v: number): number => v - Math.floor(v);
/** Middle of the channel at a row, both px. */
export const midOf = (y: number): number => (MAP_W / 2 + channel(y / TILE - MAP_H / 2)) * TILE;
/** Row of a place that lies `way` tiles behind the edge where the crest comes in, px. */
const rowOf = (f: Flood, way: number): number => (f.dir > 0 ? way : MAP_H - way) * TILE;
/** Row of the crest, px; null while there is none on the map. */
export function crestRow(f: Flood, now: number): number | null { const c = crestAt(f, now); return c < 0 || c > MAP_H + 1 ? null : rowOf(f, c); }

/** Breadth of the high water at a row, in tiles from the middle: it leaps up behind the crest and runs off at the end. */
function breadth(f: Flood, now: number, y: number): number {
  const behind = crestAt(f, now) - (f.dir > 0 ? y / TILE : MAP_H - y / TILE);
  if (behind < 0 || behind > FLOOD.length + 5) return 0;
  const rise = clamp(behind / 1.4), fall = clamp((FLOOD.length + 5 - behind) / 7);
  return (HALF_WIDTH - 0.25 + (FLOOD_HALF - HALF_WIDTH + 0.25) * rise ** 0.5) * (fall < 1 ? 0.55 + 0.45 * fall : 1);
}

/** Band along the channel between two rows; `half` gives the way to each bank in tiles. */
function band(y0: number, y1: number, half: (y: number, side: 1 | -1) => number): Path2D | null {
  if (y1 - y0 < 8) return null;
  const p = new Path2D(), n = Math.ceil((y1 - y0) / 10), at = (i: number): number => y0 + ((y1 - y0) * i) / n;
  for (let i = 0; i <= n; i++) { const y = at(i), x = midOf(y) - half(y, -1) * TILE; if (i) p.lineTo(x, y); else p.moveTo(x, y); }
  for (let i = n; i >= 0; i--) { const y = at(i); p.lineTo(midOf(y) + half(y, 1) * TILE, y); }
  p.closePath();
  return p;
}
/** A line that runs with the channel, `off` tiles from its middle. */
function along(y0: number, y1: number, off: (y: number) => number): Path2D {
  const p = new Path2D(), n = Math.max(2, Math.ceil(Math.abs(y1 - y0) / 12));
  for (let i = 0; i <= n; i++) { const y = y0 + ((y1 - y0) * i) / n, x = midOf(y) + off(y) * TILE; if (i) p.lineTo(x, y); else p.moveTo(x, y); }
  return p;
}

/** Warnings and, where the lit picture does not do it (`water`), the high water itself. */
export function drawFlood(g: G, f: Flood, bridges: readonly Rect[], now: number, time: number, camY: number, h: number, calm: boolean, water: boolean): void {
  const top = Math.max(0, camY - 40), bottom = Math.min(MAP_H * TILE, camY + h + 40), t = (now - f.at) / TICK_RATE;
  g.save();
  g.lineJoin = g.lineCap = 'round';
  // Until its last water has gone by, a line on either side says how far it will come.
  const crest = crestAt(f, now), tail = rowOf(f, Math.max(0, crest - FLOOD.length)), a = f.dir > 0 ? Math.max(top, tail) : top, b = f.dir > 0 ? bottom : Math.min(bottom, tail), come = clamp((t + FLOOD.warn) / 0.5);
  if (b - a > 10) {
    const ahead = band(a, b, () => FLOOD_HALF);
    g.globalAlpha = (t < 0 ? 0.1 + (calm ? 0.05 : 0.07 * Math.sin(time * 9)) * clamp((t + FLOOD.warn) / FLOOD.warn) : 0.1) * come; g.fillStyle = DANGER; if (ahead) g.fill(ahead);
    for (const side of [-1, 1]) {
      // Teeth point away from the water: that is the way to go.
      const line = along(a, b, () => side * FLOOD_HALF), teeth = new Path2D(), step = 40;
      for (let y = Math.ceil(a / step) * step; y < b; y += step) { const x = midOf(y) + side * FLOOD_HALF * TILE; teeth.moveTo(x + side * 2, y - 8); teeth.lineTo(x + side * 13, y); teeth.lineTo(x + side * 2, y + 8); teeth.closePath(); }
      g.globalAlpha = 0.85 * come; g.strokeStyle = INK; g.lineWidth = 5; g.stroke(line); g.lineWidth = 4; g.stroke(teeth); g.strokeStyle = g.fillStyle = DANGER; g.lineWidth = 2; g.stroke(line); g.fill(teeth);
    }
  }
  if (t < 0) {
    // Everything here lies on the water, so not on a bridge.
    const wet = new Path2D(); wet.rect(-99, -99, MAP_W * TILE + 198, MAP_H * TILE + 198); for (const [x, y, w, q] of bridges) wet.rect(x * TILE - 12, y * TILE - 4, w * TILE + 24, q * TILE + 8);
    g.clip(wet, 'evenodd');
    // The river shines and swells, and arrows run the way the water is going to come.
    const k = clamp((t + FLOOD.warn) / FLOOD.warn), shine = band(top, bottom, (y, side) => HALF_WIDTH - 0.3 + 0.24 * k + 0.07 * Math.sin(y * 0.05 + side + time * 5));
    g.globalAlpha = (0.22 + 0.3 * k) * (calm ? 1 : 0.8 + 0.2 * Math.sin(time * 8)); g.fillStyle = '#3FE3FF'; if (water && shine) g.fill(shine);
    const gap = 5.2 * TILE, move = frac((time * 5.5) / 5.2) * gap;
    for (let i = Math.floor(top / gap) - 1; i * gap < bottom + gap; i++) {
      const y = i * gap + (f.dir > 0 ? move : gap - move), p = new Path2D();
      for (const d of [0, 15]) { const q = y - d * f.dir, x = midOf(q); p.moveTo(x - 25, q - 14 * f.dir); p.lineTo(x, q + 9 * f.dir); p.lineTo(x + 25, q - 14 * f.dir); }
      g.globalAlpha = 0.75; g.strokeStyle = INK; g.lineWidth = 9; g.stroke(p); g.globalAlpha = 1; g.strokeStyle = '#EAFDFF'; g.lineWidth = 5; g.stroke(p);
    }
    g.restore();
    return;
  }
  if (!water) { g.restore(); return; }
  const front = rowOf(f, Math.min(MAP_H, crest)), end = rowOf(f, Math.max(0, crest - FLOOD.length - 5)), y0 = Math.max(top, Math.min(front, end)), y1 = Math.min(bottom, Math.max(front, end));
  if (y1 - y0 > 8) {
    const torn = (y: number, side: number): number => 0.1 * Math.sin(y * 0.045 + side * 2 - time * 7 * f.dir) + 0.06 * Math.sin(y * 0.13 + side + time * 11);
    const wide = (k: number, more: number) => (y: number, side: 1 | -1): number => { const w = breadth(f, now, y); return w <= 0 ? 0 : Math.max(0, w * k + more + torn(y, side)); };
    const fill = (k: number, more: number, color: string, alpha: number): void => { const p = band(y0, y1, wide(k, more)); if (!p) return; g.globalAlpha = alpha; g.fillStyle = color; g.fill(p); };
    fill(1, 0.22, '#060D12', 0.6);
    fill(1, 0.02, '#CFF3FA', 0.95);
    fill(1, -0.13, '#11516F', 1);
    fill(0.84, 0, '#1A749B', 1);
    fill(0.5, 0, '#2C97C0', 0.9);
    // Foam that shoots along with it, long and pointed.
    for (let i = 0; i < 74; i++) {
      const r = frac(Math.sin(i * 12.9) * 43758.5), lane = (frac(Math.sin(i * 78.2) * 9631.7) - 0.5) * 1.84, len = (1.3 + 3.2 * r) * TILE, span = bottom - top + 300, q = frac(r * 7.3 + (time * (8.5 + 4 * r) * TILE) / span), head = f.dir > 0 ? top - 150 + q * span : bottom + 150 - q * span;
      const back = head - len * f.dir, lo = Math.max(y0, Math.min(head, back)), hi = Math.min(y1, Math.max(head, back));
      if (hi - lo < 14) continue;
      const sway = (y: number): number => lane * breadth(f, now, y) * 0.9 + 0.09 * Math.sin(y * 0.03 + i + time * 3), p = new Path2D(), n = 6, w = 1.6 + 3.2 * frac(r * 5.1);
      const pts = Array.from({ length: n + 1 }, (_, j) => { const u = j / n, y = f.dir > 0 ? lo + (hi - lo) * u : hi - (hi - lo) * u; return [midOf(y) + sway(y) * TILE, y, w * Math.sin(Math.PI * u ** 1.8)] as const; });
      pts.forEach(([x, y, d], j) => (j ? p.lineTo(x - d, y) : p.moveTo(x - d, y))); [...pts].reverse().forEach(([x, y, d]) => p.lineTo(x + d, y)); p.closePath();
      g.globalAlpha = 0.35 + 0.5 * r; g.fillStyle = i % 3 ? '#8FDDF2' : '#F2FEFF'; g.fill(p);
    }
  }
  g.restore();
}
