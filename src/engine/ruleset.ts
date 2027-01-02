import { TILE } from './constants';
import type { Sim } from './sim';
import { clearRoute } from './movement';
import { rooted, type PlayerId, type Unit } from './types';

/** Part of the field, px. */
export interface Bounds { x0: number; y0: number; x1: number; y1: number }

/** The barrier of a ceasefire while it stands. */
export interface Truce {
  /** Tick at which it comes down. */
  until: number;
  /** Whether it also runs along the middle from west to east, as between four separate sides. */
  across: boolean;
  /** Where each player may go. */
  bounds: readonly Bounds[];
  /** Who has been told to go beyond it waits there and sets out when it falls: unit id and goal. */
  later: Map<number, { t: 'move' | 'amove'; x: number; y: number }>;
}

const halves = (sim: Sim): { cx: number; cy: number } => ({ cx: sim.layout.w / 2, cy: sim.layout.h / 2 });

/** Puts the barrier up: two tiles wide, along the middle of the map. */
export function raiseBarrier(sim: Sim, until: number): Truce {
  const { starts } = sim.layout, { cx, cy } = halves(sim), west = (p: number): boolean => starts[p].tx < cx, north = (p: number): boolean => starts[p].ty < cy;
  const across = sim.players.some((a) => sim.players.some((b) => sim.foes(a.id, b.id) && west(a.id) === west(b.id)));
  const truce: Truce = {
    until, across, later: new Map(),
    bounds: sim.players.map(({ id }) => ({
      x0: west(id) ? 0 : (cx + 1) * TILE, x1: west(id) ? (cx - 1) * TILE : sim.layout.w * TILE,
      y0: !across || north(id) ? 0 : (cy + 1) * TILE, y1: across && north(id) ? (cy - 1) * TILE : sim.layout.h * TILE,
    })),
  };
  shut(sim, across, 1);
  return truce;
}

function shut(sim: Sim, across: boolean, delta: 1 | -1): void {
  const { w, h } = sim.layout, { cx, cy } = halves(sim);
  sim.nav.block(cx - 1, 0, 2, h, delta);
  if (across) sim.nav.block(0, cy - 1, w, 2, delta);
}

/** Once the time is up the barrier falls apart and the whole field is open. */
export function stepTruce(sim: Sim): void {
  const { truce } = sim;
  if (!truce || sim.tick < truce.until) return;
  shut(sim, truce.across, -1);
  sim.truce = null;
  for (const [id, goal] of truce.later) {
    const u = sim.units.get(id);
    if (!u || u.dead || rooted(u)) continue;
    u.orders = [{ ...goal }, ...u.orders.filter((o) => o.t !== 'move' && o.t !== 'amove')];
    u.target = 0;
    clearRoute(u);
  }
  sim.events.push({ e: 'truce', across: truce.across });
}

/** Does this place lie behind the barrier for a player? Always false without one. */
export function beyond(sim: Sim, p: PlayerId, x: number, y: number): boolean {
  const b = sim.truce?.bounds[p];
  return b !== undefined && (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1);
}

/** The closest place on the own side. */
export function within(sim: Sim, p: PlayerId, x: number, y: number): { x: number; y: number } {
  const b = sim.truce?.bounds[p];
  return b ? { x: Math.max(b.x0 + TILE / 2, Math.min(b.x1 - TILE / 2, x)), y: Math.max(b.y0 + TILE / 2, Math.min(b.y1 - TILE / 2, y)) } : { x, y };
}

/** Nobody gets across, whatever pushes them. */
export function confine(sim: Sim, u: Unit): void {
  const b = sim.truce!.bounds[u.owner];
  u.x = Math.max(b.x0 + u.r, Math.min(b.x1 - u.r, u.x));
  u.y = Math.max(b.y0 + u.r, Math.min(b.y1 - u.r, u.y));
}
