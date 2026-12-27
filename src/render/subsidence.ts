import { FISSURE, SUBSIDENCE } from '../data';
import { TICK_RATE, TILE } from '../engine/constants';
import { Prng } from '../engine/prng';
import type { Crack, Sink } from '../engine/types';

type G = CanvasRenderingContext2D;
type P = [number, number];
const TAU = Math.PI * 2, R = SUBSIDENCE.radius * TILE, HOLE = FISSURE.radius * TILE, INK = '#040302';
/** The land is nobody's friend: neither the colour of the own side nor that of the other. */
export const DANGER = '#FFC247';
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** A split in the ground: points from the inside out, and how far away from the middle it begins, 0-1. */
interface Split { at: P[]; from: number; wide: number }
interface Shape { splits: Split[]; rim: number[]; slabs: { a: number; r: number; w: number; h: number; turn: number; tone: number }[]; stones: { x: number; y: number; r: number; tone: number }[] }
const shapes = new Map<number, Shape>();

/** Belongs to the place, so it is made once and the hole breaks along the cracks that were there before. */
function shapeOf(id: number): Shape {
  const old = shapes.get(id);
  if (old) return old;
  const rng = new Prng(id * 7919 + 13), roll = (a: number, b: number): number => a + (b - a) * rng.next(), splits: Split[] = [];
  const grow = (x: number, y: number, a: number, from: number, wide: number, forks: number): void => {
    const at: P[] = [[x, y]];
    let d = Math.hypot(x, y);
    while (d < R * roll(0.86, 1)) {
      a += roll(-0.42, 0.42); const l = roll(9, 16);
      x += Math.cos(a) * l; y += Math.sin(a) * l; d = Math.hypot(x, y); at.push([x, y]);
      if (forks > 0 && at.length > 2 && rng.next() < 0.34) { forks--; grow(x, y, a + (rng.next() < 0.5 ? -1 : 1) * roll(0.6, 1), d / R, wide * 0.6, 0); }
      if (at.length > 12) break;
    }
    splits.push({ at, from, wide });
  };
  const first = roll(0, TAU);
  for (let i = 0; i < 7; i++) { const a = first + ((i + roll(-0.25, 0.25)) / 7) * TAU; grow(Math.cos(a) * 5, Math.sin(a) * 5, a, 0, roll(6, 10), 2); }
  const rim = Array.from({ length: 26 }, () => roll(0.87, 1.05));
  const slabs = Array.from({ length: 11 }, (_, i) => ({ a: ((i + roll(-0.3, 0.3)) / 11) * TAU, r: roll(0.88, 1.02), w: roll(17, 31), h: roll(10, 17), turn: roll(-0.35, 0.35), tone: roll(0.8, 1.15) }));
  const stones = Array.from({ length: 26 }, () => { const a = roll(0, TAU), r = Math.sqrt(rng.next()) * 0.55; return { x: Math.cos(a) * r * HOLE, y: Math.sin(a) * r * HOLE * 0.9 + 9, r: roll(1.5, 5), tone: roll(0.6, 1.3) }; });
  const made = { splits, rim, slabs, stones };
  if (shapes.size > 80) shapes.clear();
  shapes.set(id, made);
  return made;
}

/** Tapered body of a split that has run `reach` (0-1) of the way out and stands `open` (0-1) wide. */
function gash(p: Path2D, s: Split, reach: number, open: number): void {
  const left: P[] = [], right: P[] = [], n = s.at.length;
  for (let i = 0; i < n; i++) {
    const [x, y] = s.at[i], d = Math.hypot(x, y) / R;
    if (d > reach && i > 0) break;
    const [u, v] = s.at[Math.min(n - 1, i + 1)], [q, r] = s.at[Math.max(0, i - 1)], l = Math.hypot(u - q, v - r) || 1, w = (s.wide / 2) * open * clamp((reach - d) * 2.4) * (1 - (i / n) * 0.7) + 0.5;
    const jag = i % 2 ? 1.35 : 0.8;
    left.push([x - ((v - r) / l) * w * jag, y + ((u - q) / l) * w * jag]); right.push([x + ((v - r) / l) * w / jag, y - ((u - q) / l) * w / jag]);
  }
  if (left.length < 2) return;
  left.concat(right.reverse()).forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
}

function drawSplits(g: G, shape: Shape, reach: number, open: number): void {
  const p = new Path2D();
  for (const s of shape.splits) if (reach > s.from) gash(p, s, reach, open);
  g.save();
  // The far lip catches the sun, the near one lies in its own shadow.
  g.lineJoin = 'round';
  g.translate(1.5, 2.5); g.strokeStyle = 'rgba(226,190,140,0.75)'; g.lineWidth = 2.5; g.stroke(p);
  g.translate(-3, -4.5); g.strokeStyle = 'rgba(30,18,10,0.55)'; g.lineWidth = 3; g.stroke(p);
  g.translate(1.5, 2); g.fillStyle = '#0B0604'; g.fill(p);
  g.restore();
}

/** The warning. Where the lit picture does not break the ground itself (`ground`), splits run outwards and open while the rest of the time burns away on the ring. */
export function drawCrack(g: G, c: Crack, now: number, calm: boolean, ground: boolean): void {
  const k = clamp((now - c.at) / (c.due - c.at)), shape = shapeOf(c.id), beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(k * k * 46);
  g.save();
  g.translate(c.x, c.y);
  if (ground) {
    const sag = g.createRadialGradient(0, 0, 4, 0, 0, HOLE);
    sag.addColorStop(0, `rgba(24,13,7,${0.25 + 0.5 * k})`); sag.addColorStop(0.75, `rgba(40,24,14,${0.12 + 0.32 * k})`); sag.addColorStop(1, 'rgba(40,24,14,0)');
    g.fillStyle = sag; g.beginPath(); g.arc(0, 0, HOLE, 0, TAU); g.fill();
    drawSplits(g, shape, clamp(k * 1.9 + 0.12), 0.25 + 0.95 * k);
  }
  // The edge stands from the first moment to the last and grows stronger; the time runs down on a second ring within it.
  const all = new Path2D(), left = new Path2D();
  all.arc(0, 0, HOLE, 0, TAU); left.arc(0, 0, HOLE - 12, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k));
  g.lineCap = 'butt';
  const wide = 4 + 3.5 * k + 2 * k * beat;
  g.globalAlpha = 0.9; g.strokeStyle = INK; g.lineWidth = wide + 4; g.stroke(all); g.globalAlpha = 1; g.strokeStyle = k > 0.8 ? '#FFDC7E' : DANGER; g.lineWidth = wide; g.stroke(all);
  g.globalAlpha = 0.9; g.strokeStyle = INK; g.lineWidth = 9; g.setLineDash([11, 6]); g.stroke(left); g.globalAlpha = 1; g.strokeStyle = '#FFF0C4'; g.lineWidth = 5; g.stroke(left); g.setLineDash([]);
  g.restore();
}

/** Edge of the hole at a share of its size, moved down by `y`. */
function rimPath(shape: Shape, k: number, y: number, flat = 1): Path2D {
  const p = new Path2D(), n = shape.rim.length;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = HOLE * shape.rim[i] * k; if (i) p.lineTo(Math.cos(a) * r, Math.sin(a) * r * flat + y); else p.moveTo(Math.cos(a) * r, Math.sin(a) * r * flat + y); }
  p.closePath();
  return p;
}

/** The hole: walls of soil in layers, rubble at the bottom, plates of the old ground that hang over its edge. `well`: one stands in its middle. */
export function drawSink(g: G, s: Sink, now: number, well: boolean): void {
  const left = (s.until - now) / TICK_RATE, age = SUBSIDENCE.duration - left, shape = shapeOf(s.id), fall = clamp(age / 0.22), size = 0.45 + 0.55 * (1 - (1 - fall) ** 3);
  g.save();
  g.translate(s.x, s.y);
  g.globalAlpha = clamp(left / 1.4);
  drawSplits(g, shape, 1, 1.05);
  const wall = g.createLinearGradient(0, -HOLE, 0, HOLE);
  wall.addColorStop(0, '#8A6240'); wall.addColorStop(0.3, '#5C3E27'); wall.addColorStop(0.62, '#24160D'); wall.addColorStop(1, '#0D0704');
  const edge = rimPath(shape, size, 0);
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(10,6,3,0.55)'; g.lineWidth = 9; g.stroke(edge);
  g.fillStyle = wall; g.fill(edge);
  g.save(); g.clip(edge);
  // Layers of the soil, one under the other.
  for (const [k, y, color, w] of [[0.95, 5, '#A9794E', 3], [0.88, 9, '#3A2415', 4], [0.82, 13, '#7D5635', 2.5], [0.75, 16, '#22140B', 5]] as const) { g.strokeStyle = color; g.lineWidth = w; g.stroke(rimPath(shape, size * k, y, 0.96)); }
  const floor = g.createRadialGradient(0, 16, 6, 0, 16, HOLE * 0.72);
  floor.addColorStop(0, '#2B1B10'); floor.addColorStop(0.7, '#150C07'); floor.addColorStop(1, '#080403');
  g.fillStyle = floor; g.fill(rimPath(shape, size * 0.7, 16, 0.94));
  for (const o of shape.stones) { const v = (c: number): number => Math.round(c * o.tone); g.fillStyle = INK; g.beginPath(); g.arc(o.x * size, o.y * size + 8, o.r + 1.2, 0, TAU); g.fill(); g.fillStyle = `rgb(${v(120)},${v(88)},${v(58)})`; g.beginPath(); g.arc(o.x * size - 0.5, o.y * size + 7, o.r, 0, TAU); g.fill(); }
  g.restore();
  g.strokeStyle = 'rgba(232,196,146,0.8)'; g.lineWidth = 2; g.stroke(edge);
  for (const b of shape.slabs) {
    const v = (c: number): number => Math.round(c * b.tone), r = HOLE * b.r * size;
    g.save(); g.translate(Math.cos(b.a) * r, Math.sin(b.a) * r); g.rotate(b.a + Math.PI / 2 + b.turn);
    const plate = new Path2D(); plate.moveTo(-b.w / 2, -b.h * 0.4); plate.lineTo(b.w * 0.42, -b.h / 2); plate.lineTo(b.w / 2, b.h * 0.3); plate.lineTo(b.w * 0.1, b.h / 2); plate.lineTo(-b.w * 0.44, b.h * 0.36); plate.closePath();
    g.save(); g.rotate(-(b.a + Math.PI / 2 + b.turn)); g.translate(1, 5); g.rotate(b.a + Math.PI / 2 + b.turn); g.fillStyle = '#160D07'; g.fill(plate); g.restore();
    g.fillStyle = `rgb(${v(141)},${v(108)},${v(74)})`; g.fill(plate); g.strokeStyle = 'rgba(22,13,7,0.9)'; g.lineWidth = 1.5; g.stroke(plate);
    g.restore();
  }
  if (well) {
    // The casing holds on to a pillar of ground.
    g.fillStyle = '#1B1009'; g.beginPath(); g.ellipse(0, 16, 48, 30, 0, 0, TAU); g.fill();
    g.fillStyle = '#7F6142'; g.beginPath(); g.ellipse(0, 6, 46, 26, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(232,196,146,0.6)'; g.lineWidth = 1.5; g.stroke();
  }
  g.restore();
}

/** How far the wells of a base have gone down towards the point where its clay is hollow, 0-1. */
export function dryness(heads: number[]): number {
  const third = heads.sort((a, b) => a - b)[FISSURE.dry - 1] ?? 100;
  return clamp((SUBSIDENCE.below + 20 - third) / 20);
}

const nets = new Map<string, HTMLCanvasElement>();
/** Dry net over clay that has lost its water: it can crack under a crowd. `k` 0-1. */
export function drawHollow(g: G, [cx, cy, rx, ry]: readonly [number, number, number, number], k: number): void {
  if (k <= 0) return;
  const key = `${cx},${cy}`, w = Math.ceil(rx * 2 * TILE), h = Math.ceil(ry * 2 * TILE);
  let c = nets.get(key);
  if (!c) {
    c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const n = c.getContext('2d')!, rng = new Prng(Math.round(cx * 97 + cy * 131)), step = 27, cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1;
    // Corners of plates, pushed off a grid. Plates meet at three, not at four.
    const at = (i: number, j: number): P => pts[j * (cols + 1) + i], pts: P[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) pts.push([(i + (j % 2) * 0.5 + (rng.next() - 0.5) * 0.55) * step - step / 2, (j + (rng.next() - 0.5) * 0.5) * step - step / 2]);
    const p = new Path2D();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const [x, y] = at(i, j), ends = [at(i + 1, j), at(j % 2 ? i + 1 : i, j + 1)];
      for (const [u, v] of ends) {
        if (rng.next() < 0.16) continue;
        const mx = (x + u) / 2 + (rng.next() - 0.5) * 7, my = (y + v) / 2 + (rng.next() - 0.5) * 7;
        if ((((mx - w / 2) / (w / 2)) ** 2 + ((my - h / 2) / (h / 2)) ** 2) > 0.92 - rng.next() * 0.16) continue;
        p.moveTo(x, y); p.lineTo(mx, my); p.lineTo(u, v);
      }
    }
    n.lineJoin = n.lineCap = 'round';
    n.translate(1, 1.5); n.strokeStyle = 'rgba(224,188,140,0.55)'; n.lineWidth = 2; n.stroke(p);
    n.translate(-1, -1.5); n.strokeStyle = 'rgba(28,17,10,0.9)'; n.lineWidth = 2; n.stroke(p);
    nets.set(key, c);
  }
  g.globalAlpha = 0.72 * k;
  g.drawImage(c, Math.round((cx - rx) * TILE), Math.round((cy - ry) * TILE));
  g.globalAlpha = 1;
}
