import { GRAPH, UNITS } from '../data';
import { TICK_RATE, TILE } from '../engine/constants';
import { linked } from '../engine/skills';
import type { Sim } from '../engine/sim';
import type { PlayerId, Unit } from '../engine/types';

type G = CanvasRenderingContext2D;
type At = (o: Unit) => [number, number];
const TAU = Math.PI * 2, OURS = '#B8F53A', THEIRS = '#FF3B2A', INK = '#050604';

/** Who a mark on `u` would hit, as far as the viewer may know: nobody hidden is given away. */
export const targets = (sim: Sim, u: Unit, owner: PlayerId, seen: (o: Unit) => boolean): Unit[] => linked(sim, owner, u.x, u.y, u.id).filter(seen);

/**
 * The bearer of a mark, at its own feet, so that there is no doubt who it is: a bright disc, and a heavy ring that runs out with the time left.
 * `left` is the share of it, or 1 for somebody who is only aimed at. The ones it would hit get a thin ring and a dark bed for the thread that leads to them.
 */
export function drawMark(g: G, u: Unit, near: readonly Unit[], at: At, left: number, ours: boolean, time: number): void {
  const color = ours ? OURS : THEIRS, [x, y] = at(u), r = u.r + 11 + Math.sin(time * 8) * 1.5;
  g.save();
  g.lineCap = 'round';
  for (const o of near) {
    const [ox, oy] = at(o);
    g.globalAlpha = 0.6; g.strokeStyle = INK; g.lineWidth = 13; g.beginPath(); g.moveTo(x, y); g.lineTo(ox, oy); g.stroke();
    g.globalAlpha = 0.75; g.strokeStyle = color; g.lineWidth = 1.5; g.beginPath(); g.ellipse(ox, oy + 4, o.r + 4, (o.r + 4) * 0.8, 0, 0, TAU); g.stroke();
  }
  // Discs instead of a gradient: the first gradient of a session stops the picture for eight frames.
  g.fillStyle = color; g.globalAlpha = 0.13;
  for (const k of [9, 5, 1, -3]) { g.beginPath(); g.arc(x, y, r + k, 0, TAU); g.fill(); }
  g.globalAlpha = 0.8; g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
  g.globalAlpha = 1; g.strokeStyle = color; g.lineWidth = 4.5; g.beginPath(); g.arc(x, y, r, -TAU / 4, -TAU / 4 + TAU * left); g.stroke();
  g.restore();
}

/** Share of its time that a mark still has. */
export const markLeft = (u: Unit, tick: number): number => (u.mark ? Math.max(0, Math.min(1, (u.mark.until - tick) / TICK_RATE / GRAPH.lasts)) : 1);

/** The threads without the lit stage, which has light for them. */
export function drawLinks(g: G, u: Unit, near: readonly Unit[], at: At, ours: boolean, time: number): void {
  const [x, y] = at(u);
  g.save();
  g.lineCap = 'round';
  for (const o of near) {
    const [ox, oy] = at(o);
    g.setLineDash([]); g.strokeStyle = ours ? OURS : THEIRS; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(ox, oy - 8); g.stroke();
    g.setLineDash([4, 16]); g.lineDashOffset = -time * 80; g.strokeStyle = '#FFFFFF'; g.stroke();
  }
  g.restore();
}

/** Radius that the preview shows around the one aimed at, px. */
export const MARK_REACH = UNITS.graph.skill!.radius * TILE;
