import { TILE } from '../engine/constants';
import type { Entity } from '../engine/types';
import { cased } from './groundFx';

/** The first and the second side: on the ground, over the heads, on the small map and in the bar of a watched match. */
export const SIDE_COLOR = ['#5BF0E2', '#FF4438'] as const;
/** Structure and shield of the two sides over the heads of units. Whose it is comes first; how much is left is told by the length. */
export const SIDE_BAR = { hp: ['#3FE0A0', '#FF4438'], shield: ['#8FF3F2', '#FFB4A6'] } as const;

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

/** Under units: a ring for the first side, a lozenge for the second, so that colour is not the only difference. */
function base(p: Path2D, x: number, y: number, r: number, sharp: boolean): void {
  const a = r + 4, b = a * 0.82, cy = y + 3;
  if (!sharp) { p.moveTo(x + a, cy); p.ellipse(x, cy, a, b, 0, 0, Math.PI * 2); return; }
  const k = 1.24;
  p.moveTo(x, cy - b * k); p.lineTo(x + a * k, cy); p.lineTo(x, cy + b * k); p.lineTo(x - a * k, cy); p.closePath();
}

/** Whose is whose, for everybody at once: one tint and one line per side, however many there are. Thinner than the ring of whoever is selected. */
export function sideMarks(g: CanvasRenderingContext2D, all: readonly Marked[], side: 0 | 1, alpha = 0.92): void {
  if (all.length === 0) return;
  const p = new Path2D(), floor = new Path2D(), sharp = side === 1;
  for (const { e, x, y } of all) {
    if (e.kind === 'unit') { base(p, x, y, e.r!, sharp); base(floor, x, y, e.r!, sharp); }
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
/** Under whoever is picked, whatever ring their faction has: the same shape, but outside of everything else, thicker and almost white. */
export function pickedMarks(g: CanvasRenderingContext2D, all: readonly Marked[], side: 0 | 1): void {
  if (all.length === 0) return;
  const p = new Path2D(), floor = new Path2D(), light = side === 0 ? '#DDFFEA' : '#FFD6CF';
  for (const { e, x, y } of all) if (e.kind === 'unit') { base(p, x, y, e.r! + 11, side === 1); base(floor, x, y, e.r! + 11, side === 1); }
  g.lineJoin = 'miter';
  g.globalAlpha = 0.3;
  g.fillStyle = light;
  g.fill(floor);
  cased(g, p, light, 3.5, 1, 0.8);
}
