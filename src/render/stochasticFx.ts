import { BUILDINGS, ENKF, UNITS } from '../data';
import { TICK_RATE, TILE } from '../engine/constants';
import { Prng } from '../engine/prng';
import type { Sim } from '../engine/sim';
import type { PlayerId, Ultimate, Unit } from '../engine/types';
import { cased } from './groundFx';
import type { Rect } from './statusTags';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const AMETHYST = '#A873D6', EM = '#10B981', EMH = '#6EE7B7', FOG = '#A7F3D0', INK = '#0D1013';

// ---- correlation field ---------------------------------------------------------------------------

/** World pixels per pixel of the sheet. */
const STEP = 2;
const FILL = [66, 34, 96] as const, VEIN = [16, 185, 129] as const, LINE = [167, 243, 208] as const;
/** Opacity of the ground, of its veins and of its contour lines. */
export const FIELD_ALPHA = { fill: 0.24, vein: 0.28, line: 0.3 } as const;

/** Smooth random field: a cheap stand-in for a correlated one. */
const wander = (x: number, y: number, f: number): number =>
  Math.sin(x * f + 1.7 * Math.sin(y * f * 0.7 + 0.6)) * 0.5 + Math.sin(y * f * 1.3 - 1.4 * Math.sin(x * f * 0.9 + 2.1)) * 0.5;

/**
 * The ground under the influence of one player: one sheet for all of its nodes, so overlapping circles never add up.
 * It is painted again only when the set of nodes changes.
 */
export class CorrelationLayer {
  private readonly sheets: ({ key: string; canvas: HTMLCanvasElement } | null)[] = [null, null, null, null];

  private sheet(sim: Sim, p: PlayerId): HTMLCanvasElement | null {
    const W = (sim.layout.w * TILE) / STEP, H = (sim.layout.h * TILE) / STEP;
    const nodes = [...sim.buildings.values()].filter((b) => b.owner === p && b.done && !b.dead && BUILDINGS[b.type].field);
    if (nodes.length === 0) return null;
    const key = nodes.map((b) => b.id).join(), old = this.sheets[p];
    if (old?.key === key) return old.canvas;
    const canvas = old?.canvas ?? document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d')!, near = new Float32Array(W * H).fill(2);
    for (const b of nodes) {
      const r = (BUILDINGS[b.type].field! * TILE) / STEP, cx = b.x / STEP, cy = b.y / STEP;
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x++) {
        const d = Math.hypot(x - cx, y - cy) / r, i = y * W + x;
        if (d < near[i]) near[i] = d;
      }
    }
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = near[y * W + x];
      if (d > 1) continue;
      // The rim frays into single points instead of ending in a drawn circle.
      if (d > 0.965 && (x * 7 + y * 13) % 5 > (1 - d) * 90) continue;
      const v = d * 4.2 + wander(x, y, 0.045) * 0.55, level = Math.abs(v - Math.round(v)), vein = Math.abs(wander(x + 90, y - 40, 0.075) + 0.35 * wander(x, y, 0.21));
      const [rgb, a] = level < 0.035 && v > 0.6 ? [LINE, FIELD_ALPHA.line] as const : vein < 0.035 ? [VEIN, FIELD_ALPHA.vein] as const : [FILL, FIELD_ALPHA.fill] as const;
      const i = (y * W + x) * 4;
      [img.data[i], img.data[i + 1], img.data[i + 2]] = rgb;
      img.data[i + 3] = Math.round(a * 255);
    }
    g.putImageData(img, 0, 0);
    this.sheets[p] = { key, canvas };
    return canvas;
  }

  /** Lies on the terrain, under everything else. Enemy ground shows where the viewer looks right now. */
  draw(g: G, sim: Sim, viewer: PlayerId, camX: number, camY: number, w: number, h: number, scale: number): void {
    // Whole screen pixels, or fine seams would show between two strips.
    const snap = (tiles: number): number => Math.round(tiles * TILE * scale) / scale;
    for (const { id: p, faction } of sim.players) {
      if (faction !== 'stochastics') continue;
      const s = this.sheet(sim, p);
      if (!s) continue;
      const x0 = Math.max(0, Math.floor(camX / TILE)), x1 = Math.min(sim.layout.w, Math.ceil((camX + w) / TILE));
      const y0 = Math.max(0, Math.floor(camY / TILE)), y1 = Math.min(sim.layout.h, Math.ceil((camY + h) / TILE)), k = TILE / STEP;
      const strip = (tx: number, ty: number, n: number, m: number): void => { g.drawImage(s, tx * k, ty * k, n * k, m * k, snap(tx), snap(ty), snap(tx + n) - snap(tx), snap(ty + m) - snap(ty)); };
      if (!sim.foes(p, viewer)) { if (x1 > x0 && y1 > y0) strip(x0, y0, x1 - x0, y1 - y0); continue; }
      const fog = sim.fog[viewer];
      for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
        const from = tx;
        while (tx < x1 && fog.at(tx, ty) === 2) tx++;
        if (tx > from) strip(from, ty, tx - from, 1);
      }
    }
  }
}

// ---- marks around units --------------------------------------------------------------------------

/** Selection ring of the faction: a contour line, closed but never round. */
export function contourRing(g: G, x: number, y: number, r: number, color: string, alpha: number, seed: number): void {
  const p = new Path2D(), n = r > 60 ? 48 : 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, k = r * (1 + 0.08 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 5 - seed * 2));
    if (i) p.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); else p.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  p.closePath();
  cased(g, p, color, 2, alpha, 0.7);
}

/** Specks around the feet of whatever a swarm has hit lately. */
export function noiseFog(g: G, u: Unit, x: number, y: number, time: number): void {
  for (let i = 0; i < 9; i++) {
    const beat = Math.floor(time * 7 + i * 0.37), a = i * 2.4 + beat * 1.9, r = u.r * (0.8 + ((beat * 13 + i * 7) % 10) / 14);
    g.fillStyle = i % 3 ? 'rgba(167,243,208,0.55)' : 'rgba(168,115,214,0.7)';
    g.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y + 3 + Math.sin(a) * r * 0.75) - 1, 3, 3);
  }
}

const outlines = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/** Sharp luminous contour around a sprite, for the time in which nothing is uncertain any more. */
export function outline(src: HTMLCanvasElement): HTMLCanvasElement {
  const hit = outlines.get(src);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const g = c.getContext('2d')!;
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [-1, 1], [1, -1]]) g.drawImage(src, dx, dy);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = EMH;
  g.fillRect(0, 0, c.width, c.height);
  outlines.set(src, c);
  return c;
}

// ---- kriging -------------------------------------------------------------------------------------

/** Pale hot spots above the fog, one per tile. A spot that would lie on a bar or a label is left out. */
export function drawHotspots(g: G, spots: readonly { tx: number; ty: number }[], taken: readonly Rect[], time: number): void {
  for (const { tx, ty } of spots) {
    const x = (tx + 0.5) * TILE, y = (ty + 0.5) * TILE, beat = 0.5 + 0.5 * Math.sin(time * 4 + tx * 1.3 + ty * 2.1);
    if (taken.some((r) => r.x < x + 13 && r.x + r.w > x - 13 && r.y < y + 13 && r.y + r.h > y - 13)) continue;
    for (const [r, a] of [[12, 0.16], [8, 0.26], [4, 0.6]] as const) {
      g.globalAlpha = a * (0.7 + 0.3 * beat);
      g.fillStyle = r > 4 ? '#B79AE0' : '#E4D6FA';
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  }
  g.globalAlpha = 1;
}

// ---- spikes --------------------------------------------------------------------------------------

export interface Spike { x0: number; y0: number; x1: number; y1: number; life: number; max: number; seed: number }

/** A row of splinters that breaks out of the ground one after the other. Drawn under the units. */
export function drawSpike(g: G, s: Spike): void {
  const dx = s.x1 - s.x0, dy = s.y1 - s.y0, l = Math.hypot(dx, dy) || 1, t = 1 - s.life / s.max, rng = new Prng(s.seed + 1);
  const crack = new Path2D();
  crack.moveTo(s.x0, s.y0);
  for (let d = 12; d < l; d += 12) crack.lineTo(s.x0 + (dx * d) / l + rng.range(-3, 3), s.y0 + (dy * d) / l + rng.range(-3, 3));
  crack.lineTo(s.x1, s.y1);
  cased(g, crack, EM, 2.5, Math.min(1, (1 - t) * 1.6), 0.8);
  for (let d = 18, i = 0; d <= l; d += 11, i++) {
    const k = Math.max(0, Math.min(1, (t * 2.6 - d / l) * 4)) * Math.min(1, (1 - t) * 3), side = rng.range(-4, 4), h = (12 + rng.range(0, 9)) * k, lean = rng.range(-4, 4);
    if (h < 2) continue;
    const x = Math.round(s.x0 + (dx * d) / l - (dy / l) * side), y = Math.round(s.y0 + (dy * d) / l + (dx / l) * side);
    for (const [grow, color] of [[1.5, INK], [0, i % 2 ? EMH : AMETHYST]] as const) {
      g.fillStyle = color;
      g.beginPath(); g.moveTo(x - 4 - grow, y + grow); g.lineTo(x + lean, y - h - grow * 1.6); g.lineTo(x + 4 + grow, y + grow); g.closePath(); g.fill();
    }
  }
}

// ---- ensemble Kalman filter ----------------------------------------------------------------------

type Enkf = Extract<Ultimate, { k: 'enkf' }>;
interface Line { x0: number; y0: number; x1: number; y1: number }

/** From every well it looks through to the hall, and to the middle of the fighting. */
function dataLines(sim: Sim, f: Enkf): Line[] {
  const out: Line[] = [];
  let sx = 0, sy = 0, n = 0;
  for (const u of sim.units.values()) if (u.owner === f.owner && UNITS[u.type].role !== 'worker' && sim.tick - u.lastCombat < TICK_RATE * 2) { sx += u.x; sy += u.y; n++; }
  let hall: { x: number; y: number } = f;
  for (const b of sim.buildings.values()) if (b.owner === f.owner && BUILDINGS[b.type].role === 'hall') { hall = b; break; }
  for (const w of sim.wells) {
    if (!f.wells.includes(w.id)) continue;
    out.push({ x0: w.x, y0: w.y, x1: hall.x, y1: hall.y });
    if (n > 0) out.push({ x0: w.x, y0: w.y, x1: sx / n, y1: sy / n });
  }
  return out;
}

/** Data lines and the contours that push the fog back, on the ground. */
export function drawAssimilation(g: G, sim: Sim, f: Enkf, now: number, time: number, camX: number, camY: number, w: number, h: number): void {
  const age = (now - f.at) / TICK_RATE, open = Math.max(0, Math.min(1, age / 0.5)), rest = Math.max(0, Math.min(1, (ENKF.duration - age) / 0.6)), strong = Math.max(0.35, 1 - age / 2.5) * rest;
  const all = new Path2D(), dots: [number, number][] = [];
  for (const { x0, y0, x1, y1 } of dataLines(sim, f)) {
    if (Math.max(x0, x1) < camX || Math.min(x0, x1) > camX + w || Math.max(y0, y1) < camY || Math.min(y0, y1) > camY + h) continue;
    all.moveTo(x0, y0); all.lineTo(x0 + (x1 - x0) * open, y0 + (y1 - y0) * open);
    const l = Math.hypot(x1 - x0, y1 - y0) || 1, n = Math.min(8, Math.ceil(l / 120));
    for (let i = 0; i < n; i++) { const k = ((time * 260) / l + i / n) % 1; if (k < open) dots.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]); }
  }
  cased(g, all, EM, 1.4, 0.85 * strong, 0.4);
  g.globalAlpha = Math.min(1, strong * 1.6);
  for (const [x, y] of dots) { g.fillStyle = INK; g.fillRect(Math.round(x) - 3, Math.round(y) - 3, 6, 6); g.fillStyle = FOG; g.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4); }
  g.globalAlpha = 1;
  const R = ENKF.reveal * TILE;
  for (const well of sim.wells) {
    if (!f.wells.includes(well.id) || well.x + R < camX || well.x - R > camX + w || well.y + R < camY || well.y - R > camY + h) continue;
    for (let i = 0; i < 3; i++) {
      const k = (time * 0.4 + i / 3) % 1;
      contourRing(g, well.x, well.y, R * (0.12 + 0.8 * k), i === 1 ? AMETHYST : EM, 0.55 * Math.sin(k * Math.PI) * rest, well.id + i);
    }
  }
}
