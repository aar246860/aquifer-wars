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
    if (out < 1) { edged(g, circle(wet), ours ? '#DFFBFF' : THEIRS, 7 * (1 - out) + 2, 1); return void g.restore(); }
    // What is left of the ring is the time to get out.
    const left = new Path2D();
    left.arc(0, 0, TIDE_FAR, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k));
    g.setLineDash([6, 9]); edged(g, circle(TIDE_FAR), color, 1.5, 0.7); g.setLineDash([]);
    edged(g, left, color, 4.5, 1);
    for (let i = 0; i < 3; i++) { const t = (now * 0.045 + i / 3) % 1; edged(g, heads(8, TIDE_FAR * (0.94 - 0.62 * t), -1, 11), color, 4, Math.min(1, Math.sin(t * Math.PI) * (0.6 + 0.8 * k))); }
  } else {
    for (const q of [0.9, 0.72, 0.52]) { g.globalAlpha = 0.18; g.fillStyle = fill; g.fill(circle(TIDE_FAR * q * (1 - k * 0.7))); }
    // The edge of the danger holds until it is over; the foam that runs in is torn, never a clean ring.
    edged(g, circle(TIDE_FAR), color, 3, ours ? 0.6 : 1);
    for (let i = 0; i < 3; i++) { const r = TIDE_FAR * (1 - clamp(k * 1.25 - i * 0.1)); if (r > 6) { g.setLineDash([9 + i * 5, 6, 17, 12 + i * 4]); g.lineDashOffset = i * 23 + now * 2; g.globalAlpha = 0.8 - i * 0.2; g.strokeStyle = '#DFFBFF'; g.lineWidth = 3.5 - i * 0.7; g.stroke(circle(r)); } }
    g.setLineDash([]);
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

/** A stretch of the river: its banks are never straight and wander while it runs. `k` is the share of its breadth, `to` how far it reaches. */
function reachOf(s: Strike, i: number, w: number, to: number, k: number, more: number, now: number): Path2D {
  const p = new Path2D(), n = 14, left: [number, number][] = [], right: [number, number][] = [];
  for (let q = 0; q <= n; q++) {
    const t = (q / n) * to, [x, y] = armAt(s, i, t), [u, v] = armAt(s, i, t + 0.02), l = Math.hypot(u - x, v - y) || 1, nx = -(v - y) / l, ny = (u - x) / l;
    const wave = (side: number): number => (w / 2) * k * (1 + 0.2 * Math.sin(t * 9 + s.id + i * 2.1 + side * 1.7 - now * 0.35) + 0.12 * Math.sin(t * 21 + side * 4 + i)) + more;
    const a = wave(1), b = wave(-1);
    left.push([x + nx * a, y + ny * a]); right.push([x - nx * b, y - ny * b]);
  }
  const [hx, hy] = armAt(s, i, to), [sx, sy] = armAt(s, i, 0), r = Math.max(0.5, (w / 2) * k + more);
  left.concat(right.reverse()).forEach(([x, y], q) => (q ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  p.moveTo(hx + r, hy); p.arc(hx, hy, r, 0, TAU, true); p.moveTo(sx + r, sy); p.arc(sx, sy, r, 0, TAU, true);
  return p;
}
/** A line that keeps its distance from the middle of an arm, for foam. */
function beside(s: Strike, i: number, to: number, off: number, now: number): Path2D {
  const p = new Path2D();
  for (let q = 0; q <= 14; q++) {
    const t = (q / 14) * to, [x, y] = armAt(s, i, t), [u, v] = armAt(s, i, t + 0.02), l = Math.hypot(u - x, v - y) || 1, o = off * (1 + 0.2 * Math.sin(t * 9 + s.id + i * 2.1 + (off > 0 ? 1.7 : -1.7) - now * 0.35));
    const at = [x - ((v - y) / l) * o, y + ((u - x) / l) * o] as const;
    if (q) p.lineTo(...at); else p.moveTo(...at);
  }
  return p;
}

/** The paths show first, thin and dashed; then the water runs down them, forks, and bursts out at every end. */
export function drawBraid(g: G, s: Strike, now: number, ours: boolean, fog: FogMap | null): void {
  const way = s.way!, levels = way[way.length - 1].level + 1, color = ours ? OURS : THEIRS, dry = s.gen >= levels ? 1 - stepOf({ ...s, at: s.due - secs(BRAID.dry) }, now) : 1;
  const shown = clamp((now - s.at) / secs(BRAID.warn * 0.7)) * levels, seen = (a: Arm): boolean => !fog || fog.visibleAt(a.x0, a.y0) || fog.visibleAt(a.x1, a.y1);
  const beds: { i: number; w: number; to: number }[] = [], runs: typeof beds = [], ends: { x: number; y: number; open: boolean; burst: boolean }[] = [];
  way.forEach((a, i) => {
    if (!seen(a)) return;
    const bed = clamp(shown - a.level), run = filled(s, a, now), w = BED[a.level];
    if (bed > 0) beds.push({ i, w, to: bed });
    if (run > 0) runs.push({ i, w, to: run });
    if (a.tip) ends.push({ x: a.x1, y: a.y1, open: bed >= 1, burst: run >= 1 });
  });
  g.save();
  g.lineJoin = g.lineCap = 'round';
  // Its water sinks into the ground from the banks inwards.
  const low = 0.45 + 0.55 * dry, fill = (l: typeof beds, style: string, k: number, more: number, alpha: number): void => { g.fillStyle = style; g.globalAlpha = alpha; for (const { i, w, to } of l) g.fill(reachOf(s, i, w, to, k, more, now)); };
  // The banks stay in the colour of the side, also while it runs.
  const [bank, deep, mid, high] = ours ? ['#D9FFF0', '#052E2C', '#0B5F52', '#1C9C7A'] : ['#FF3A28', '#00262E', '#00646E', '#0FA3A3'], water = s.gen > 0, waits = runs.length < beds.length || !water;
  fill(beds, INK, 1, 4.5, 0.8 * dry); fill(beds, color, 1, 2, (waits ? 0.95 : 0.55) * dry); fill(beds, ours ? '#0B1D20' : '#2C0A08', 1, 0, dry);
  if (waits) {
    g.setLineDash([5, 11]); g.lineDashOffset = -now * 3; g.strokeStyle = color; g.lineWidth = 2.4; g.globalAlpha = 0.9 * dry;
    for (const { i, to } of beds) g.stroke(beside(s, i, to, 0, now));
    g.setLineDash([]);
  }
  fill(runs, bank, low, ours ? 0 : 3, 0.95 * dry); if (!ours) fill(runs, '#BFF3EA', low * 0.93, 0, 0.9 * dry);
  fill(runs, deep, low * 0.86, 0, dry); fill(runs, mid, low * 0.66, 0, 0.9 * dry); fill(runs, high, low * 0.34, 0, 0.75 * dry);
  // Light on the current: streaks that thin out at both ends, no two of them alike. Dashes along the banks would make it a road.
  const chance = (a: number, b: number): number => { const h = Math.sin(s.id * 7.3 + a * 127.1 + b * 311.7) * 43758.5; return h - Math.floor(h); };
  for (const { i, w, to } of runs) for (let q = 0; q < 9; q++) {
    const long = 0.1 + 0.24 * chance(i, q), t0 = ((chance(i, q + 20) + now * (0.012 + 0.014 * chance(i, q + 40))) % 1) * (1 + long) - long, off = (chance(i, q + 60) - 0.5) * 0.6 * w * low, thick = 0.7 + 1.5 * chance(i, q + 80), l: [number, number][] = [], r: [number, number][] = [];
    if (t0 >= to || t0 + long <= 0) continue;
    for (let n = 0; n <= 8; n++) {
      const t = Math.max(0, Math.min(to, t0 + (long * n) / 8)), [x, y] = armAt(s, i, t), [u, v] = armAt(s, i, t + 0.02), d = Math.hypot(u - x, v - y) || 1, nx = -(v - y) / d, ny = (u - x) / d, o = off + Math.sin(t * 17 + q * 2.1 + now * 0.2) * w * 0.05, h = thick * Math.sin((n / 8) * Math.PI);
      l.push([x + nx * (o + h), y + ny * (o + h)]); r.push([x + nx * (o - h), y + ny * (o - h)]);
    }
    const p = new Path2D(); l.concat(r.reverse()).forEach(([x, y], n) => (n ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath();
    g.globalAlpha = 0.85 * dry; g.fillStyle = q % 4 === 3 && ours ? '#CDB4FF' : q % 2 ? '#8FF0DC' : '#E6FFF8'; g.fill(p);
  }
  // Its head: lumps of foam that tumble over each other, not a ball.
  for (const r of runs) {
    if (r.to >= 1) continue;
    const [hx, hy] = armAt(s, r.i, r.to), [bx, by] = armAt(s, r.i, Math.max(0, r.to - 0.06)), a = Math.atan2(hy - by, hx - bx);
    for (const [c, k, off] of [[mid, 1.25, 0], ['#8FD9C4', 1, 0], ['#F4FFFB', 0.62, 1.5]] as const) {
      const p = new Path2D();
      for (let q = 0; q < 7; q++) { const b = a + (q - 3) * 0.44, d = r.w * (0.3 + 0.16 * Math.sin(now * 0.9 + q * 2.3)), l = r.w * k * (0.2 + 0.07 * Math.sin(now * 1.3 + q * 4.1)), x = hx + Math.cos(b) * (d + off), y = hy + Math.sin(b) * (d + off); p.moveTo(x + l, y); p.arc(x, y, l, 0, TAU); }
      g.globalAlpha = 0.95 * dry; g.fillStyle = c; g.fill(p);
    }
  }
  // The ends share one outline where they overlap, and the ground stays in sight below the water.
  const R = BRAID.tip * TILE, open = ends.filter((e) => e.open);
  const rough = (e: (typeof ends)[number], r: number): Path2D => { const p = new Path2D(); for (let q = 0; q < 28; q++) { const a = (q / 28) * TAU, l = e.burst ? r * (0.98 + 0.07 * Math.sin(a * 3 + e.x) + 0.05 * Math.sin(a * 5 + e.y + now * 0.3)) : r; if (q) p.lineTo(e.x + Math.cos(a) * l, e.y + Math.sin(a) * l); else p.moveTo(e.x + l, e.y); } p.closePath(); return p; };
  for (const e of open) {
    g.save();
    for (const o of open) if (o !== e && Math.hypot(o.x - e.x, o.y - e.y) < R * 2.2) { const p = new Path2D(); p.rect(e.x - R * 3, e.y - R * 3, R * 6, R * 6); p.addPath(rough(o, R)); g.clip(p, 'evenodd'); }
    edged(g, rough(e, R), color, ours ? 3 : 4.5, dry);
    g.restore();
    g.fillStyle = e.burst ? (ours ? '#0F7A66' : '#8E1A10') : ours ? '#1C8FB0' : '#A01810'; g.globalAlpha = (e.burst ? 0.32 : 0.24) * dry; g.fill(rough(e, R));
    if (!e.burst) continue;
    // Broken foam that drifts outwards and thins.
    for (let i = 0; i < 9; i++) {
      const h = Math.sin(e.x * 3.1 + e.y * 1.7 + i * 12.9) * 43758.5, u = h - Math.floor(h), t = (u * 7) % 1, a = i * 0.698 + u * 0.6, r = R * (0.28 + 0.58 * t + 0.25 * (1 - dry)), p = new Path2D();
      p.ellipse(e.x, e.y, r, r * 0.92, 0, a, a + 0.25 + 0.5 * u);
      g.globalAlpha = 0.85 * dry; g.strokeStyle = '#EAFFF7'; g.lineWidth = 1.4 + 2.2 * u * dry; g.stroke(p);
    }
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
