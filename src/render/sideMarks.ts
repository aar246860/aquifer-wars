import { TILE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { Entity, PlayerId } from '../engine/types';
import { cased } from './groundFx';

/**
 * The sides, by their place in `slotsOf`: on the ground, over the heads, on the small map and in the bars. First whoever plays, then the
 * enemy of a duel. Among four there are also an ally, cold like the player, and two more enemies, warm like the first.
 */
export const SIDE_COLOR = ['#5BF0E2', '#FF4438', '#5C96FF', '#FFBE2E', '#D884FF'] as const;
export const ALLY = 2;

/** Which place in `SIDE_COLOR` every player has in the eyes of one of them. */
export function slotsOf(sim: Pick<Sim, 'players' | 'foes'>, me: PlayerId): readonly number[] {
  let n = 0;
  return sim.players.map(({ id }) => (id === me ? 0 : sim.foes(id, me) ? [1, 3, 4][n++] : ALLY));
}

/** Structure and shield of the sides over the heads of units. Whose it is comes first; how much is left is told by the length. */
export const SIDE_BAR = { hp: ['#3FE0A0', '#FF4438', '#5C96FF', '#FFBE2E', '#D884FF'], shield: ['#8FF3F2', '#FFB4A6', '#C2D8FF', '#FFE7A8', '#F0CCFF'] } as const;

/** The sign of a side, as it stands in the bar of the sides: disc, diamond, ring, triangle, square. For the small map. */
export function badge(g: CanvasRenderingContext2D, side: number, x: number, y: number, r: number): void {
  g.beginPath();
  if (side === 0 || side === ALLY) g.arc(x, y, r * 0.86, 0, Math.PI * 2);
  else if (side === 1) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); }
  else if (side === 3) { g.moveTo(x, y - r); g.lineTo(x + r, y + r * 0.8); g.lineTo(x - r, y + r * 0.8); g.closePath(); }
  else g.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
  g.lineJoin = 'miter';
  g.strokeStyle = '#0B0F12'; g.lineWidth = 4; g.stroke();
  g.fillStyle = side === ALLY ? '#0B0F12' : SIDE_COLOR[side]; g.fill();
  if (side === ALLY) { g.strokeStyle = SIDE_COLOR[side]; g.lineWidth = 2; g.stroke(); }
}

/** Somebody who has not been picked, at the place where they are drawn. `dim`: remembered, not seen. */
export interface Marked { e: Pick<Entity, 'kind'> & Partial<{ r: number; tx: number; ty: number; w: number; h: number }>; x: number; y: number }

/** Corners of a frame around a building: round ones for the first side, cut ones for the second. */
function corners(p: Path2D, x: number, y: number, w: number, h: number, sharp: boolean): void {
  const c = 11, l = 15;
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) {
    p.moveTo(cx, cy + sy * (c + l));
    p.lineTo(cx, cy + sy * c);
    if (sharp) p.lineTo(cx + sx * c, cy); else p.quadraticCurveTo(cx, cy, cx + sx * c, cy);
    p.lineTo(cx + sx * (c + l), cy);
  }
}

/** Under units: a ring, a lozenge, an open ring for an ally, a triangle and a square, so that colour is not the only difference. */
function base(p: Path2D, x: number, y: number, r: number, slot: number, floor = false): void {
  const a = r + 4, b = a * 0.82, cy = y + 3;
  if (slot === ALLY && !floor) { for (const at of [0.35, 2.44, 4.53]) { p.moveTo(x + Math.cos(at) * a, cy + Math.sin(at) * b); p.ellipse(x, cy, a, b, 0, at, at + 1.45); } return; }
  if (slot === 3) { p.moveTo(x, cy - b * 1.5); p.lineTo(x + a * 1.34, cy + b * 0.86); p.lineTo(x - a * 1.34, cy + b * 0.86); p.closePath(); return; }
  if (slot === 4) { p.rect(x - a * 0.95, cy - b * 0.95, a * 1.9, b * 1.9); return; }
  if (slot !== 1) { p.moveTo(x + a, cy); p.ellipse(x, cy, a, b, 0, 0, Math.PI * 2); return; }
  const k = 1.24;
  p.moveTo(x, cy - b * k); p.lineTo(x + a * k, cy); p.lineTo(x, cy + b * k); p.lineTo(x - a * k, cy); p.closePath();
}

/** Whose is whose, for everybody at once: one tint and one line per side, however many there are. Thinner than the ring of whoever is selected. */
export function sideMarks(g: CanvasRenderingContext2D, all: readonly Marked[], side: number, alpha = 0.92): void {
  if (all.length === 0) return;
  const p = new Path2D(), floor = new Path2D(), sharp = side !== 0 && side !== ALLY;
  for (const { e, x, y } of all) {
    if (e.kind === 'unit') { base(p, x, y, e.r!, side); base(floor, x, y, e.r!, side, true); }
    else corners(p, e.tx! * TILE - 3, e.ty! * TILE - 3, e.w! * TILE + 6, e.h! * TILE + 6, sharp);
  }
  g.lineJoin = 'miter';
  // Seen between the units of a crowd, where hardly anything of the lines is left.
  g.globalAlpha = 0.34 * alpha;
  g.fillStyle = SIDE_COLOR[side];
  g.fill(floor);
  cased(g, p, SIDE_COLOR[side], 2.5, alpha, 0.7);
}

/** While somebody is picked, the marks of the others on that side step back this far. */
export const STEP_BACK = 0.5;
const PICKED = ['#DDFFEA', '#FFD6CF', '#DCE7FF', '#FFF0C8', '#F6E0FF'] as const;
/** Under whoever is picked, whatever ring their faction has: the same shape, but outside of everything else, thicker and almost white. */
export function pickedMarks(g: CanvasRenderingContext2D, all: readonly Marked[], side: number): void {
  if (all.length === 0) return;
  const p = new Path2D(), floor = new Path2D(), light = PICKED[side];
  for (const { e, x, y } of all) if (e.kind === 'unit') { base(p, x, y, e.r! + 11, side); base(floor, x, y, e.r! + 11, side, true); }
  g.lineJoin = 'miter';
  g.globalAlpha = 0.3;
  g.fillStyle = light;
  g.fill(floor);
  cased(g, p, light, 3.5, 1, 0.8);
}
