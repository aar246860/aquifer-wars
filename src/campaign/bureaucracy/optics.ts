import { TILE, Terrain, WORLD_H, WORLD_W } from '../../engine/constants';
import type { Sim } from '../../engine/sim';

/** The path of the light of the audit: straight on, until rock, a wall of force, a mirror or its goal ends it. */
export interface Point { x: number; y: number }
/** A mirror on the ground. `aim`: where it sends the light; without one the light goes through. */
export interface Mirror extends Point { id: number; aim: Point | null }
/** What the light ends at: the plant it was meant for, somebody else's station, rock, a wall, or nothing. */
export type End = 'target' | 'seven' | 'rock' | 'wall' | 'open';
export interface Path { points: Point[]; end: End; /** Mirrors it went over. */ over: number[] }

export const CATCH = 0.85 * TILE;
const STEP = 6, BOUNCES = 4;

export function trace(sim: Pick<Sim, 'nav' | 'walls'>, from: Point, target: Point, mirrors: readonly Mirror[], seven: { x: number; y: number; half: number }): Path {
  const points: Point[] = [from], over: number[] = [];
  let { x, y } = from, dx = target.x - x, dy = target.y - y, last = 0, straight = true, left = Math.sqrt(dx * dx + dy * dy);
  dx /= left; dy /= left;
  const stop = (end: End, at: Point = { x, y }): Path => { points.push(at); return { points, end, over }; };
  for (;;) {
    x += dx * STEP; y += dy * STEP; left -= STEP;
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return stop('open');
    const m = mirrors.find((k) => k.aim && k.id !== last && (k.x - x) ** 2 + (k.y - y) ** 2 < CATCH * CATCH && !over.includes(k.id));
    if (m && over.length < BOUNCES) {
      const ax = m.aim!.x - m.x, ay = m.aim!.y - m.y, d = Math.sqrt(ax * ax + ay * ay);
      points.push({ x: m.x, y: m.y });
      over.push(m.id);
      last = m.id; straight = false;
      ({ x, y } = m);
      if (d < 1) return { points, end: 'open', over };
      dx = ax / d; dy = ay / d;
      continue;
    }
    if (!straight && Math.abs(x - seven.x) < seven.half && Math.abs(y - seven.y) < seven.half) return stop('seven', { x: seven.x, y: seven.y });
    if (straight && left <= STEP) return stop('target', { x: target.x, y: target.y });
    if (sim.nav.terrainAt(x, y) === Terrain.ROCK) return stop('rock');
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (sim.walls.some((w) => w.owner === 0 && w.hp > 0 && w.tiles.some((t) => t.tx === tx && t.ty === ty))) return stop('wall');
  }
}
