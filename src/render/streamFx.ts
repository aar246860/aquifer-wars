import { BRAID, TIDE, UNITS } from '../data';
import { TILE, secs } from '../engine/constants';
import type { Arm, Strike } from '../engine/types';
import type { FogMap } from '../map/fog';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2, OURS = '#A8E8FF', THEIRS = '#FF2A20', INK = '#040302';
const clamp = (v: number): number => Math.max(0, Math.min(1, v));
export const TIDE_R = UNITS.tide.skill!.radius * TILE, TIDE_FAR = TIDE_R + TIDE.grab * TILE;

/** Share of the step of a strike that is over. */
export const stepOf = (s: Strike, now: number): number => clamp((now - s.at) / Math.max(1, s.due - s.at));

/** A line with a dark one under it, so it shows on every ground. */
function edged(g: G, path: Path2D, color: string, w: number, alpha: number): void {
  g.globalAlpha = alpha * 0.7; g.strokeStyle = INK; g.lineWidth = w + 3; g.stroke(path);
  g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = w; g.stroke(path);
}
const circle = (r: number): Path2D => { const p = new Path2D(); p.arc(0, 0, Math.max(0, r), 0, TAU); return p; };
/** Arrow heads on a circle; `way` 1 points out of it, -1 into it. */
function heads(n: number, r: number, way: 1 | -1, size: number): Path2D {
  const p = new Path2D();
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU, c = Math.cos(a), s = Math.sin(a), at = (d: number, side: number): [number, number] => [c * (r + d * way) - s * side, s * (r + d * way) + c * side];
    p.moveTo(...at(0, -size)); p.lineTo(...at(size, 0)); p.lineTo(...at(0, size));
  }
  return p;
}

/** Rise and ebb: arrows out while it gathers, a circle that runs out while the water is away, arrows in when it comes back. */
export function drawTide(g: G, s: Strike, now: number, ours: boolean, fog: FogMap | null): void {
  if (fog && !fog.visibleAt(s.x, s.y)) return;
  const k = stepOf(s, now), color = ours ? OURS : THEIRS, fill = ours ? '#1C8FB0' : '#A01810';
  g.save();
  g.translate(s.x, s.y);
  g.lineJoin = g.lineCap = 'round';
  if (s.gen === 0) {
    g.globalAlpha = 0.16 + 0.2 * k; g.fillStyle = fill; g.fill(circle(TIDE_R));
    g.globalAlpha = 0.3; g.fill(circle(TIDE_R * k));
    edged(g, circle(TIDE_R), color, 3.5, 1);
    edged(g, heads(8, TIDE_R * (0.35 + 0.4 * k), 1, 9), color, 3.5, 0.95);
  } else if (s.gen === 1) {
    // Wet ground where the water has been, darkest at the rim.
    const out = clamp((now - s.at) / secs(TIDE.pushTime)), wet = TIDE_FAR * (0.3 + 0.7 * out);
    g.fillStyle = '#04161D';
    for (const q of [1, 0.86, 0.7]) { g.globalAlpha = 0.24; g.fill(circle(wet * q)); }
    if (out < 1) { edged(g, circle(wet), '#DFFBFF', 7 * (1 - out) + 2, 1); return void g.restore(); }
    // What is left of the ring is the time to get out.
    const left = new Path2D();
    left.arc(0, 0, TIDE_FAR, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k));
    g.setLineDash([6, 9]); edged(g, circle(TIDE_FAR), color, 1.5, 0.7); g.setLineDash([]);
    edged(g, left, color, 4.5, 1);
    for (let i = 0; i < 3; i++) { const t = (now * 0.045 + i / 3) % 1; edged(g, heads(8, TIDE_FAR * (0.94 - 0.62 * t), -1, 11), color, 4, Math.min(1, Math.sin(t * Math.PI) * (0.6 + 0.8 * k))); }
  } else {
    for (const q of [0.9, 0.72, 0.52]) { g.globalAlpha = 0.18; g.fillStyle = '#1C8FB0'; g.fill(circle(TIDE_FAR * q * (1 - k * 0.7))); }
    for (let i = 0; i < 4; i++) { const r = TIDE_FAR * (1 - clamp(k * 1.25 - i * 0.09)); if (r > 6) edged(g, circle(r), i ? '#DFFBFF' : color, 4.5 - i * 0.8, 1 - i * 0.2); }
  }
  g.restore();
}

/** Bed of an arm at the level it is on, px. */
const BED = [26, 21, 17, 15] as const;
const bow = (s: Strike, i: number): number => (((Math.sin(s.id * 12.9 + i * 78.2) * 43758.5) % 1) * 12);
/** A point on an arm; the arms bend a little. */
export function armAt(s: Strike, i: number, t: number): [number, number] {
  const a = s.way![i], dx = a.x1 - a.x0, dy = a.y1 - a.y0, l = Math.hypot(dx, dy) || 1, b = bow(s, i) * Math.sin(t * Math.PI) + 3 * Math.sin(t * Math.PI * 3);
  return [a.x0 + dx * t - (dy / l) * b, a.y0 + dy * t + (dx / l) * b];
}
/** Share of an arm that the water has run through. */
export function filled(s: Strike, a: Arm, now: number): number {
  if (a.level < s.gen) return 1;
  return a.level > s.gen ? 0 : clamp(1 - (s.due - now) / secs(BRAID.step));
}

/** The paths show first, thin and dashed; then the water runs down them, forks, and bursts out at every end. */
export function drawBraid(g: G, s: Strike, now: number, ours: boolean, fog: FogMap | null): void {
  const way = s.way!, levels = way[way.length - 1].level + 1, color = ours ? OURS : THEIRS, dry = s.gen >= levels ? 1 - stepOf({ ...s, at: s.due - secs(BRAID.dry) }, now) : 1;
  const shown = clamp((now - s.at) / secs(BRAID.warn * 0.7)) * levels, seen = (a: Arm): boolean => !fog || fog.visibleAt(a.x0, a.y0) || fog.visibleAt(a.x1, a.y1);
  const line = (i: number, to: number): Path2D => { const p = new Path2D(); p.moveTo(...armAt(s, i, 0)); for (let q = 1; q <= 10; q++) p.lineTo(...armAt(s, i, (q / 10) * to)); return p; };
  const beds: { p: Path2D; w: number }[] = [], runs: { p: Path2D; w: number }[] = [], ends: { x: number; y: number; open: boolean; burst: boolean }[] = [];
  way.forEach((a, i) => {
    if (!seen(a)) return;
    const bed = clamp(shown - a.level), run = filled(s, a, now), w = BED[a.level];
    if (bed > 0) beds.push({ p: line(i, bed), w });
    if (run > 0) runs.push({ p: line(i, run), w });
    if (a.tip) ends.push({ x: a.x1, y: a.y1, open: bed >= 1, burst: run >= 1 });
  });
  g.save();
  g.lineJoin = g.lineCap = 'round';
  const pass = (l: typeof beds, style: string, more: number, k: number, alpha: number): void => { g.strokeStyle = style; g.globalAlpha = alpha * dry; for (const { p, w } of l) { g.lineWidth = Math.max(1, w * k + more); g.stroke(p); } };
  // One outline round the whole river: rims first, then what lies between them.
  pass(beds, INK, 7, 1, 0.75); pass(beds, color, 3, 1, 0.95); pass(beds, ours ? '#0C2A2E' : '#3A0C0A', 0, 1, 1);
  if (runs.length < beds.length || s.gen === 0) { g.setLineDash([5, 11]); g.lineDashOffset = -now * 3; pass(beds, color, 0, 0.12, 0.9); g.setLineDash([]); }
  pass(runs, '#0A5A38', 0, 0.96, 1); pass(runs, '#17A868', 0, 0.7, 0.95); pass(runs, '#46E39A', 0, 0.3, 0.8);
  // Three threads of foam that run at different speeds: water, not a road.
  for (const [i, [dash, v, c]] of ([[[16, 11, 5, 17], 11, '#E9FFF4'], [[8, 19, 13, 9], 14, '#CDB4FF'], [[5, 14, 10, 23], 9, '#BFFFE0']] as const).entries()) {
    g.save(); g.translate((i - 1) * 2.2, (i - 1) * 4.6); g.setLineDash([...dash]); g.lineDashOffset = -now * v; pass(runs, c, 1.5, 0, 0.9); g.restore();
  }
  const R = BRAID.tip * TILE;
  for (const e of ends) {
    if (!e.open) continue;
    g.save(); g.translate(e.x, e.y);
    g.globalAlpha = (e.burst ? 0.5 : 0.28) * dry; g.fillStyle = e.burst ? '#17A868' : ours ? '#1C8FB0' : '#A01810'; g.fill(circle(R));
    edged(g, circle(R), color, 3, dry);
    g.restore();
  }
  g.restore();
}

/** Aim of the stream: the fan in which its arms may lie. */
export function fan(g: G, x: number, y: number, a: number, range: number, color: string): void {
  const p = new Path2D(), [l, m, n] = BRAID.reach.map((r) => r * TILE), ends: [number, number][] = [[x + Math.cos(a) * l, y + Math.sin(a) * l]];
  p.moveTo(x, y); p.lineTo(...ends[0]);
  for (const s of [-1, 1]) {
    const b = a + s * 0.33, bx = ends[0][0] + Math.cos(b) * m, by = ends[0][1] + Math.sin(b) * m;
    p.moveTo(...ends[0]); p.lineTo(bx, by);
    for (const q of [-1, 1]) { const c = b + q * 0.25; p.moveTo(bx, by); p.lineTo(bx + Math.cos(c) * n, by + Math.sin(c) * n); }
  }
  g.save();
  g.lineCap = g.lineJoin = 'round';
  g.globalAlpha = 0.16; g.strokeStyle = color; g.lineWidth = BRAID.width * 2 * TILE; g.stroke(p);
  g.setLineDash([12, 9]); edged(g, p, color, 3, 0.95); g.setLineDash([]);
  g.globalAlpha = 0.5; const edge = new Path2D(); edge.arc(x, y, range, a - 0.62, a + 0.62); g.strokeStyle = color; g.lineWidth = 1.5; g.stroke(edge);
  g.restore();
}
