import { DARCY, SQUAD, THM, ULTIMATES } from '../data';
import { TICK_RATE, TILE } from '../engine/constants';
import { Prng } from '../engine/prng';
import type { Ultimate } from '../engine/types';
import type { FogMap } from '../map/fog';
import type { Box } from './fieldLayer';
import { cased } from './groundFx';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const TEAL = '#2FE0D0', GOLD = '#FFC93C', EMBER = '#FF5A2A', HOT = '#FFB054', LIME = '#84CC16', LIME_HI = '#C6F26A';

/** Every ultimate but the one that covers the whole map. */
export type LocalUltimate = Exclude<Ultimate, { k: 'enkf' }>;
export const isLocal = (f: Ultimate): f is LocalUltimate => f.k !== 'enkf';

/** Radius on the ground, px. */
export function reachOf(f: LocalUltimate): number {
  const tiles = f.k === 'darcy' ? ULTIMATES.analyticals.radius : f.k === 'wave' ? DARCY.waveRadius : f.k === 'thm' ? ULTIMATES.numerics.radius : ULTIMATES.agents.radius;
  return tiles * TILE;
}

export function ultimateArea(f: LocalUltimate): Box {
  const r = reachOf(f) + 14;
  return { x0: f.x - r, y0: f.y - r, x1: f.x + r, y1: f.y + r };
}

/** Everything here is painted on the sheet of `FieldLayer`: on the ground, and thinned out around every unit. */
export function drawUltimate(g: G, f: LocalUltimate, now: number, time: number): void {
  const age = (now - f.at) / TICK_RATE;
  if (f.k === 'darcy') resonance(g, f.x, f.y, age, time);
  else if (f.k === 'wave') wave(g, f.x, f.y, Math.max(0, Math.min(1, age / DARCY.waveTime)));
  else if (f.k === 'thm') compaction(g, f.x, f.y, f.id, age, time);
  else tensorGrid(g, f.x, f.y, Math.max(0, Math.min(1, age / SQUAD.telegraph)), time);
}

/** Restricts the brush to the tiles a player sees, so an enemy effect gives nothing away through the fog. */
export function clipToSight(g: G, f: LocalUltimate, fog: FogMap): void {
  const { x0, y0, x1, y1 } = ultimateArea(f);
  g.beginPath();
  for (let ty = Math.floor(y0 / TILE); ty <= y1 / TILE; ty++) {
    for (let tx = Math.floor(x0 / TILE); tx <= x1 / TILE; tx++) if (fog.at(tx, ty) === 2) g.rect(tx * TILE, ty * TILE, TILE, TILE);
  }
  g.clip();
}

/** Circle whose radius swings with the angle. */
function wavy(x: number, y: number, r: number, amp: number, lobes: number, phase: number): Path2D {
  const p = new Path2D(), n = 72;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, k = r + Math.sin(a * lobes + phase) * amp;
    if (i) p.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); else p.moveTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  return p;
}

/** Rim with the time that is left, running back clockwise. */
function rim(g: G, x: number, y: number, r: number, left: number, color: string, dull: string): void {
  const all = new Path2D(), rest = new Path2D();
  all.arc(x, y, r, 0, TAU);
  rest.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, Math.min(1, left)));
  cased(g, all, dull, 1.5, 0.75);
  cased(g, rest, color, 3.5, 0.95);
}

// ---- lagging Darcy field -------------------------------------------------------------------------

/** Flux rings in teal and, half a period behind them, the gradient that follows in gold. */
function resonance(g: G, x: number, y: number, age: number, time: number): void {
  const full = reachOf({ k: 'darcy' } as LocalUltimate), open = Math.min(1, 0.2 + age * 3.2), r = full * open;
  const glow = g.createRadialGradient(x, y, r * 0.1, x, y, r);
  glow.addColorStop(0, 'rgba(255,201,60,0.16)');
  glow.addColorStop(0.55, 'rgba(47,224,208,0.13)');
  glow.addColorStop(1, 'rgba(20,86,92,0.30)');
  g.fillStyle = glow;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  const RINGS = 5;
  for (let i = 0; i < RINGS; i++) {
    const flux = (time * 0.32 + i / RINGS) % 1, lag = (flux + 1 - 0.5 / RINGS) % 1;
    const fade = (k: number): number => Math.min(1, k * 5) * Math.min(1, (1 - k) * 5);
    cased(g, wavy(x, y, r * lag, 5, 8, -time * 2.2), GOLD, 1.6, 0.7 * fade(lag), 0.35);
    cased(g, wavy(x, y, r * flux, 5, 8, time * 2.2), TEAL, 2.4, 0.9 * fade(flux), 0.35);
  }
  rim(g, x, y, r, 1 - age / DARCY.duration, GOLD, TEAL);
}

function wave(g: G, x: number, y: number, k: number): void {
  const r = reachOf({ k: 'wave' } as LocalUltimate) * k, a = Math.min(1, (1 - k) * 2.5 + 0.15);
  cased(g, wavy(x, y, r * 0.72, 4, 12, k * 9), GOLD, 3, a * 0.7);
  cased(g, wavy(x, y, r * 0.86, 5, 12, k * 7), GOLD, 5, a * 0.85);
  cased(g, wavy(x, y, r, 6, 12, k * 5), TEAL, 9, a);
  cased(g, wavy(x, y, r, 6, 12, k * 5), '#EFFFFD', 2.5, a, 0);
}

// ---- compaction ----------------------------------------------------------------------------------

const crackCache = new Map<number, Path2D>();
function cracks(id: number): Path2D {
  const hit = crackCache.get(id);
  if (hit) return hit;
  const p = new Path2D(), rng = new Prng(id * 6271 + 5), R = ULTIMATES.numerics.radius * TILE;
  for (let i = 0; i < 11; i++) {
    let a = ((i + rng.next() * 0.7) / 11) * TAU, r = 10 + rng.next() * 14;
    p.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    while (r < R * (0.7 + rng.next() * 0.3)) {
      r += 9 + rng.next() * 9;
      a += (rng.next() - 0.5) * 0.3;
      p.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  if (crackCache.size > 24) crackCache.clear();
  crackCache.set(id, p);
  return p;
}

/** A computational mesh that is drawn together and down towards the middle, load step by load step. */
function compaction(g: G, x: number, y: number, id: number, age: number, time: number): void {
  const R = reachOf({ k: 'thm' } as LocalUltimate), CELL = 20, N = Math.ceil(R / CELL);
  const sunk = Math.min(1, age / (THM.duration * 0.8)), beat = 1 - ((time * 1.5) % 1);
  g.save();
  g.translate(x, y);
  g.beginPath(); g.arc(0, 0, R * Math.min(1, 0.2 + age * 3), 0, TAU); g.clip();
  const bowl = g.createRadialGradient(0, 0, 0, 0, 0, R);
  bowl.addColorStop(0, `rgba(58,14,6,${0.35 + 0.35 * sunk})`);
  bowl.addColorStop(0.7, 'rgba(120,34,12,0.32)');
  bowl.addColorStop(1, 'rgba(160,52,18,0.18)');
  g.fillStyle = bowl;
  g.fillRect(-R, -R, R * 2, R * 2);
  cased(g, cracks(id), '#2A0E07', 2.5, 0.35 + 0.6 * sunk, 0);
  const node = (i: number, j: number): [number, number] => {
    const px = i * CELL, py = j * CELL, d = Math.min(1, Math.hypot(px, py) / R), pull = 1 - (0.12 + 0.3 * sunk) * (1 - d * d) - 0.03 * beat * (1 - d);
    return [px * pull, py * pull + 7 * sunk * (1 - d)];
  };
  const mesh = new Path2D();
  const line = (at: (j: number) => [number, number]): void => { for (let j = -N; j <= N; j++) { const [a, b] = at(j); if (j === -N) mesh.moveTo(a, b); else mesh.lineTo(a, b); } };
  for (let i = -N; i <= N; i++) { line((j) => node(i, j)); line((j) => node(j, i)); }
  cased(g, mesh, EMBER, 1.6, 0.85, 0.4);
  // The residual jumps from node to node and dies out from the rim inwards.
  for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
    const d = Math.hypot(i, j) / N;
    if (d > 1 || (i + j) % 2 || Math.abs(d - beat) > 0.16) continue;
    const [a, b] = node(i, j);
    g.fillStyle = d < 0.4 ? '#FFE9C4' : HOT;
    g.fillRect(Math.round(a) - 2, Math.round(b) - 2, 5, 5);
  }
  g.restore();
  rim(g, x, y, R, 1 - age / THM.duration, HOT, EMBER);
}

/** Under every ram while the implicit solver runs: a square that keeps turning, whatever the step size. */
export function solverMark(g: G, x: number, y: number, r: number, time: number): void {
  const p = new Path2D(), s = r + 13;
  for (let i = 0; i <= 4; i++) {
    const a = time * 1.4 + (i / 4) * TAU;
    if (i) p.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); else p.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
  }
  cased(g, p, HOT, 2, 0.9);
}

// ---- airdrop -------------------------------------------------------------------------------------

/** Where the squad will stand: the core first. */
export const landingSpots = (x: number, y: number): [number, number][] => [[x, y], ...Array.from({ length: SQUAD.boxes }, (_, i): [number, number] => {
  const a = (i / SQUAD.boxes) * TAU - Math.PI / 2;
  return [x + Math.cos(a) * 1.2 * TILE, y + Math.sin(a) * 1.2 * TILE];
})];

/** Telegraph: a tensor grid unfolds cell by cell and closes in on the four landing spots. */
function tensorGrid(g: G, x: number, y: number, k: number, time: number): void {
  const N = 8, S = (reachOf({ k: 'drop' } as LocalUltimate) * 2) / N, half = (N * S) / 2;
  g.fillStyle = 'rgba(16,24,8,0.34)';
  g.fillRect(x - half, y - half, half * 2, half * 2);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    // Rank of a cell: from the corners inwards, scrambled like the entries of a matrix that fills up.
    const rank = ((i * 5 + j * 11) % 16) / 16 * 0.5 + (1 - Math.hypot(i - 3.5, j - 3.5) / 5) * 0.4;
    if (rank > k) continue;
    const fresh = k - rank < 0.12;
    g.globalAlpha = fresh ? 0.85 : 0.2 + 0.12 * Math.sin(time * 14 + i * 2 + j * 3);
    g.fillStyle = fresh ? LIME_HI : LIME;
    g.fillRect(x - half + i * S + 1, y - half + j * S + 1, S - 2, S - 2);
  }
  g.globalAlpha = 1;
  const grid = new Path2D();
  for (let i = 0; i <= N; i++) {
    const at = -half + i * S, l = half * Math.min(1, 0.2 + k * 2.5);
    grid.moveTo(x + at, y - l); grid.lineTo(x + at, y + l);
    grid.moveTo(x - l, y + at); grid.lineTo(x + l, y + at);
  }
  cased(g, grid, LIME, 1.2, 0.75, 0.35);
  const frames = new Path2D();
  for (const [sx, sy] of landingSpots(x, y)) { const s = 12 + 26 * (1 - k); frames.rect(sx - s, sy - s, s * 2, s * 2); }
  cased(g, frames, LIME_HI, 2, 0.95);
  const edge = new Path2D();
  edge.rect(x - half - 5, y - half - 5, half * 2 + 10, half * 2 + 10);
  g.setLineDash([12, 8]);
  g.lineDashOffset = -time * 40;
  cased(g, edge, LIME, 3, 0.95);
  g.setLineDash([]);
  g.lineDashOffset = 0;
}
