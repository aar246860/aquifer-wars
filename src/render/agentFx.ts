import { TILE } from '../engine/constants';
import type { Unit } from '../engine/types';
import type { Sprite } from './mesh';
import { TAG, type PlacedTag, type Rect } from './statusTags';
import { silhouette } from './sprites';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#0D1013', LIME = '#84CC16', LIME_HI = '#C6F26A', AMBER = '#F59E0B', WILD = '#FF6B1A';
const noise = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

function stroke(g: G, path: Path2D, color: string, width: number, alpha: number): void {
  g.globalAlpha = alpha * 0.5;
  g.strokeStyle = INK;
  g.lineWidth = width + 2;
  g.stroke(path);
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(path);
  g.globalAlpha = 1;
}

/** Ring of dashes with graduations, turned by `turn`. */
function gauge(x: number, y: number, r: number, turn: number, dashes: number, share: number, tick: number): { arcs: Path2D; ticks: Path2D } {
  const arcs = new Path2D(), ticks = new Path2D();
  for (let i = 0; i < dashes; i++) {
    const a = turn + (i / dashes) * TAU;
    arcs.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    arcs.arc(x, y, r, a, a + (TAU / dashes) * share);
    const l = i % 6 === 0 ? tick * 1.9 : tick;
    ticks.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ticks.lineTo(x + Math.cos(a) * (r - l), y + Math.sin(a) * (r - l));
  }
  return { arcs, ticks };
}

/** The conservation ring of a guard: two graduated circles turning against each other, `r` the true radius of the effect. */
export function calibrationRing(g: G, x: number, y: number, r: number, time: number): void {
  g.globalAlpha = 0.07;
  g.fillStyle = LIME;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  const outer = gauge(x, y, r, time * 0.22, 36, 0.72, 7), inner = gauge(x, y, r * 0.8, -time * 0.34, 24, 0.55, -6);
  stroke(g, outer.arcs, LIME, 2.4, 0.9);
  stroke(g, outer.ticks, LIME_HI, 1.2, 0.8);
  stroke(g, inner.arcs, LIME_HI, 1.6, 0.8);
  stroke(g, inner.ticks, LIME, 1.2, 0.7);
}

/** The same for a group: one quiet outline around all of them, or their circles would bury the units inside. */
export function calibrationRings(g: G, rings: readonly { x: number; y: number; r: number }[], time: number): void {
  if (rings.length === 0) return;
  const area = new Path2D(), edge = new Path2D(), n = 60;
  for (const c of rings) {
    area.moveTo(c.x + c.r, c.y);
    area.arc(c.x, c.y, c.r, 0, TAU);
    for (let i = 0; i < n; i++) {
      const a = time * 0.1 + (i / n) * TAU, m = a + TAU / n / 3, x = c.x + Math.cos(m) * c.r, y = c.y + Math.sin(m) * c.r;
      if (rings.some((o) => o !== c && Math.hypot(o.x - x, o.y - y) < o.r)) continue;
      edge.moveTo(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r);
      edge.arc(c.x, c.y, c.r, a, a + (TAU / n) * 0.66);
    }
  }
  g.globalAlpha = 0.045; g.fillStyle = LIME; g.fill(area);
  stroke(g, edge, LIME, 1.6, 0.5);
}

/** Reach of a building's calibration field, shown while it matters. */
export function calibrationZone(g: G, x: number, y: number, tiles: number): void {
  const p = new Path2D();
  p.arc(x, y, tiles * TILE, 0, TAU);
  g.globalAlpha = 0.06;
  g.fillStyle = LIME;
  g.fill(p);
  g.setLineDash([10, 8]);
  stroke(g, p, LIME, 1.8, 0.8);
  g.setLineDash([]);
}

/** Sprite torn into bands with red, green and blue ghosts standing beside it. `k` is the strength, 0-1. */
export function glitch(g: G, parts: readonly Sprite[], x: number, y: number, time: number, k: number): void {
  const beat = Math.floor(time * 12), off = 2 + k * 4;
  const cx = Math.round(x), cy = Math.round(y);
  g.globalAlpha = 0.55 + k * 0.2;
  for (const [color, dx, dy] of [['#FF2E2E', -off, 0], ['#2E6BFF', off, 1], ['#35E05A', 0, -off * 0.8]] as const) {
    const jx = Math.round(dx + (noise(beat, dx) - 0.5) * 3 * k), jy = Math.round(dy);
    for (const s of parts) g.drawImage(silhouette(s.image, color), cx - s.half + jx, cy - s.half + jy);
  }
  g.globalAlpha = 1;
  for (const s of parts) {
    const n = s.half * 2, band = 7;
    for (let v = 0; v < n; v += band) {
      const q = noise(v + beat * 3, 5);
      const slip = q > 1 - 0.45 * k ? Math.round((noise(v, beat) - 0.5) * 12 * k) : 0;
      g.drawImage(s.image, 0, v, n, Math.min(band, n - v), cx - s.half + slip, cy - s.half + v, n, Math.min(band, n - v));
    }
  }
}

/** 4x5 pixel letters, two pixels to the dot. */
const GLYPH = { O: [6, 9, 9, 9, 6], D: [14, 9, 9, 9, 14] } as const;
/** The `OOD` label. It belongs to a layer above all units, see `layoutTags`. */
export function oodTag(g: G, { x, y, wild }: Pick<PlacedTag, 'x' | 'y' | 'wild'>): void {
  g.fillStyle = wild ? WILD : AMBER;
  g.fillRect(x, y, TAG.w, TAG.h);
  g.fillStyle = INK;
  (['O', 'O', 'D'] as const).forEach((c, i) => GLYPH[c].forEach((row, j) => {
    for (let b = 0; b < 4; b++) if (row & (8 >> b)) g.fillRect(x + 3 + i * 10 + b * 2, y + 2 + j * 2, 2, 2);
  }));
}

export function oodBoxRect(u: Pick<Unit, 'r'>, x: number, y: number): Rect {
  const w = u.r * 2 + 22, h = u.r * 2 + 26;
  return { x: Math.round(x - w / 2), y: Math.round(y - h / 2) - 9, w, h };
}

/** Prediction box around a unit that has left its distribution. It blinks, and shakes once the unit runs away. */
export function oodBox(g: G, u: Pick<Unit, 'id' | 'r'>, x: number, y: number, time: number, wild: boolean): void {
  const beat = Math.floor(time * 10);
  const jx = wild ? Math.round((noise(beat, u.id) - 0.5) * 8) : 0, jy = wild ? Math.round((noise(u.id, beat) - 0.5) * 6) : 0;
  const box = oodBoxRect(u, x, y);
  const p = new Path2D();
  p.rect(box.x + jx + 0.5, box.y + jy + 0.5, box.w, box.h);
  g.setLineDash([5, 4]);
  g.lineDashOffset = -beat;
  stroke(g, p, wild ? WILD : AMBER, 2, beat % 4 === 0 && !wild ? 0.45 : 1);
  g.setLineDash([]);
  g.lineDashOffset = 0;
}

/** Selection of the faction: a bounding box, dashed between solid corners. */
export function boundingBox(g: G, x: number, y: number, w: number, h: number, color: string, alpha: number): void {
  const x0 = Math.round(x) + 0.5, y0 = Math.round(y) + 0.5, l = Math.min(8, w / 4);
  const edge = new Path2D(), corner = new Path2D();
  edge.rect(x0, y0, w, h);
  for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x0 + w, y0, -1, 1], [x0, y0 + h, 1, -1], [x0 + w, y0 + h, -1, -1]]) {
    corner.moveTo(cx + sx * l, cy); corner.lineTo(cx, cy); corner.lineTo(cx, cy + sy * l);
  }
  g.setLineDash([3, 4]);
  stroke(g, edge, color, 1, alpha * 0.8);
  g.setLineDash([]);
  stroke(g, corner, color, 2, alpha);
}
