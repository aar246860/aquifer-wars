import { KARST, TIDE, UNITS, type SkillDef } from '../data';
import { DT, TILE } from '../engine/constants';
import type { FogMap } from '../map/fog';
import { Prng } from '../engine/prng';
import { crackAt } from '../engine/skills';
import type { Strike } from '../engine/types';
import { fan } from './streamFx';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2, OURS = '#A8E8FF', THEIRS = '#FF2A20', INK = '#040302';
/** Way of a crack in short straight pieces, its side branches, and the star that opens over the spring. */
interface Crack { pts: [number, number][]; twigs: { at: number; pts: [number, number][] }[]; star: Path2D }
const cache = new Map<number, Crack>();

function crackOf(s: Strike): Crack {
  const hit = cache.get(s.id);
  if (hit) return hit;
  const rng = new Prng(s.id * 7919 + 3), dx = s.x - s.x0, dy = s.y - s.y0, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, n = Math.max(2, Math.round(l / 8)), pts: [number, number][] = [], twigs: Crack['twigs'] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, off = i === 0 || i === n ? 0 : (rng.next() - 0.5) * 8;
    pts.push([s.x0 + dx * t - uy * off, s.y0 + dy * t + ux * off]);
    if (i > 0 && i < n && rng.next() < 0.5) {
      const [x, y] = pts[i], side = twigs.length % 2 ? 1 : -1, a = Math.atan2(uy, ux) + side * (0.5 + rng.next() * 0.6), m = 9 + rng.next() * 13;
      twigs.push({ at: t, pts: [[x, y], [x + Math.cos(a) * m * 0.5, y + Math.sin(a) * m * 0.5], [x + Math.cos(a + side * 0.4) * m, y + Math.sin(a + side * 0.4) * m]] });
    }
  }
  const star = new Path2D(), R = UNITS.karst.skill!.radius * TILE;
  for (let i = 0; i < 9; i++) {
    let a = ((i + rng.next() * 0.6) / 9) * TAU, r = 3;
    star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    while (r < R * 0.92) { r += 7 + rng.next() * 8; a += (rng.next() - 0.5) * 0.5; star.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  }
  if (cache.size > 40) cache.clear();
  const made = { pts, twigs, star };
  cache.set(s.id, made);
  return made;
}

/** Front of the crack at this moment. */
export function headOf(s: Strike, now: number): [number, number] {
  const { pts } = crackOf(s), k = crackAt(s, now) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(k)), f = k - i;
  return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
}
/** How far the ground over the spring has swollen, 0-1. */
export const swellOf = (s: Strike, now: number): number => Math.max(0, Math.min(1, 1 - ((s.due - now) * DT) / KARST.swell));

/** The warning: a crack that runs along the ground with water in it, and the place where it will break out, in the colour of the side. */
export function drawStrike(g: G, s: Strike, now: number, ours: boolean, fog: FogMap | null): void {
  const { pts, twigs, star } = crackOf(s), k = crackAt(s, now), swell = swellOf(s, now), R = UNITS.karst.skill!.radius * TILE, color = ours ? OURS : THEIRS, line = new Path2D(), side = new Path2D(), full = k * (pts.length - 1);
  line.moveTo(...pts[0]);
  for (let i = 1; i <= Math.floor(full); i++) line.lineTo(...pts[i]);
  line.lineTo(...headOf(s, now));
  for (const t of twigs) if (t.at < k) { side.moveTo(...t.pts[0]); side.lineTo(...t.pts[1]); side.lineTo(...t.pts[2]); }
  g.save();
  g.lineJoin = g.lineCap = 'round';
  if (!fog || fog.visibleAt(s.x0, s.y0) || fog.visibleAt(...headOf(s, now))) {
    // Earth turned up on the side of the sun, the dark split, and water that glints at the bottom of it.
    g.lineCap = 'butt';
    g.translate(-1.5, -3); g.strokeStyle = '#C79A62'; g.globalAlpha = 0.8; g.lineWidth = 12; g.stroke(line); g.lineWidth = 4.5; g.stroke(side); g.translate(1.5, 3);
    g.strokeStyle = INK; g.globalAlpha = 1; g.lineWidth = 12; g.stroke(line); g.lineWidth = 3.5; g.stroke(side);
    g.translate(0, 1.5); g.strokeStyle = '#0A4F8C'; g.lineWidth = 5; g.stroke(line);
    g.setLineDash([3, 5, 9, 14]); g.lineDashOffset = -now * 6; g.strokeStyle = '#BFEFFF'; g.lineWidth = 1.6; g.stroke(line); g.setLineDash([]); g.translate(0, -1.5);
  }
  if (fog && !fog.visibleAt(s.x, s.y)) { g.restore(); return; }
  g.translate(s.x, s.y);
  // A ring closes in on the edge of what will be hit: it is there when the water is.
  const wait = Math.max(0, (s.due - now) / Math.max(1, s.due - s.at));
  g.globalAlpha = 0.34 + 0.3 * swell; g.fillStyle = ours ? '#1E78C8' : '#A01810'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  for (const [r, w, a] of [[R, 4, 1], [R * (1 + 0.9 * wait), 2.5, 0.85]] as const) {
    g.beginPath(); g.arc(0, 0, r, 0, TAU);
    g.globalAlpha = a * 0.7; g.strokeStyle = INK; g.lineWidth = w + 3; g.stroke();
    g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = w; g.stroke();
  }
  if (!ours) {
    // Four arrows point the way out: this one is meant for you.
    g.globalAlpha = 0.95;
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * (TAU / 4), r = R + 11 + 5 * Math.sin(now * 0.7), way = new Path2D();
      way.moveTo(Math.cos(a - 0.13) * r, Math.sin(a - 0.13) * r); way.lineTo(Math.cos(a) * (r + 9), Math.sin(a) * (r + 9)); way.lineTo(Math.cos(a + 0.13) * r, Math.sin(a + 0.13) * r);
      for (const [c, w] of [[INK, 7], ['#FFD24A', 3.5]] as const) { g.strokeStyle = c; g.lineWidth = w; g.stroke(way); }
    }
  }
  if (swell > 0) {
    // Discs, not a gradient: the card would stop for its first one.
    g.fillStyle = '#4FBEFF';
    for (const k of [0.8, 0.6, 0.42, 0.26]) { g.globalAlpha = swell * 0.4; g.beginPath(); g.arc(0, 0, R * k * (0.5 + 0.5 * swell), 0, TAU); g.fill(); }
    g.scale(0.25 + 0.75 * swell, 0.25 + 0.75 * swell);
    for (const [c, w] of [[INK, 6], ['#CFF4FF', 2.4]] as const) { g.globalAlpha = 1; g.strokeStyle = c; g.lineWidth = w; g.stroke(star); }
  }
  g.restore();
}

/** Aim of a skill: how far it reaches, which way the crack will run, and what it will hit. */
export interface Aim { kind: SkillDef['kind']; from: { x: number; y: number }; x: number; y: number; range: number; radius: number; ready: boolean }
export function aimPreview(g: G, a: Aim): void {
  const near = Math.hypot(a.x - a.from.x, a.y - a.from.y) <= a.range, color = !a.ready ? '#98A2A8' : near ? OURS : '#F1D27A';
  g.save();
  const circle = (x: number, y: number, r: number, w: number, dash: number[]): void => { g.setLineDash(dash); g.beginPath(); g.arc(x, y, r, 0, TAU); g.globalAlpha = 0.5; g.strokeStyle = '#0D1013'; g.lineWidth = w + 2; g.stroke(); g.globalAlpha = 0.95; g.strokeStyle = color; g.lineWidth = w; g.stroke(); };
  circle(a.from.x, a.from.y, a.range, 1.5, [10, 8]);
  if (a.kind === 'braid') { g.restore(); fan(g, a.from.x, a.from.y, Math.atan2(a.y - a.from.y, a.x - a.from.x), a.range, color); return; }
  if (a.kind === 'tide') circle(a.x, a.y, a.radius + TIDE.grab * TILE, 1.5, [6, 8]);
  g.setLineDash([12, 7]); g.beginPath(); g.moveTo(a.from.x, a.from.y); g.lineTo(a.x, a.y);
  g.globalAlpha = 0.5; g.strokeStyle = '#0D1013'; g.lineWidth = 6; g.stroke(); g.globalAlpha = 0.95; g.strokeStyle = color; g.lineWidth = 3; g.stroke();
  g.setLineDash([]); g.globalAlpha = 0.2; g.fillStyle = color; g.beginPath(); g.arc(a.x, a.y, a.radius, 0, TAU); g.fill();
  circle(a.x, a.y, a.radius, 2.5, []);
  g.restore();
}

/** What is left of a fountain: soaked ground without an edge, dark in the middle, that shrinks and pales as it dries. */
export function drawPool(g: G, x: number, y: number, r: number, age: number, seed: number): void {
  const rng = new Prng(Math.floor(seed * 1000) + 1), grow = Math.min(1, age * 14), wet = Math.min(1, (1 - age) * 1.4), n = 11, rough = Array.from({ length: n }, () => 0.68 + 0.6 * rng.next());
  const blot = (k: number): void => {
    const at = (i: number): [number, number] => { const q = (i / n) * TAU, d = r * grow * k * rough[i % n]; return [x + Math.cos(q) * d, y + Math.sin(q) * d * 0.8]; }, mid = (i: number): [number, number] => { const [a, b] = at(i), [c, d] = at(i + 1); return [(a + c) / 2, (b + d) / 2]; };
    g.beginPath(); g.moveTo(...mid(0));
    for (let i = 1; i <= n; i++) g.quadraticCurveTo(...at(i), ...mid(i));
    g.fill();
  };
  g.save();
  g.fillStyle = '#0B0A08';
  for (let i = 0; i < 9; i++) { g.globalAlpha = 0.17 * wet; blot((1.35 - i * 0.1) * (0.7 + 0.3 * wet)); }
  g.fillStyle = '#16303F';
  for (let i = 0; i < 5; i++) { g.globalAlpha = 0.2 * wet * wet; blot((0.62 - i * 0.1) * (0.4 + 0.6 * wet)); }
  g.restore();
}
