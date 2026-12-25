import { AQUIFER, SUBSIDENCE } from '../data';
import type { MapLayout, ResourceSpot } from '../map/mapData';
import { DT, MAP_H, MAP_W, TILE, Terrain, secs } from './constants';
import type { Sim } from './sim';
import type { Resource } from './types';

/** Influence of pumping at one well on the head of another. */
export function influence(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const d = Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) / TILE;
  return d <= AQUIFER.influence ? 1 / (1 + d / AQUIFER.spacing) : 0;
}

/** Is there a tile of this terrain within `reach` tiles of the footprint, edge to edge? */
function near(terrain: Uint8Array, s: ResourceSpot, id: number, reach: number): boolean {
  const m = Math.ceil(reach);
  for (let ty = Math.max(0, s.ty - m); ty < Math.min(MAP_H, s.ty + s.h + m); ty++) {
    for (let tx = Math.max(0, s.tx - m); tx < Math.min(MAP_W, s.tx + s.w + m); tx++) {
      if (terrain[ty * MAP_W + tx] !== id) continue;
      const dx = Math.max(s.tx - tx - 1, 0, tx - s.tx - s.w), dy = Math.max(s.ty - ty - 1, 0, ty - s.ty - s.h);
      if (dx * dx + dy * dy <= reach * reach) return true;
    }
  }
  return false;
}

export const rechargeOf = (layout: MapLayout, s: ResourceSpot): number =>
  AQUIFER.recharge * (near(layout.terrain, s, Terrain.WATER, AQUIFER.riverReach) ? AQUIFER.riverFactor : 1);

/** On clay, or right beside it. */
export const touchesClay = (layout: MapLayout, s: ResourceSpot): boolean => near(layout.terrain, s, Terrain.CLAY, 0);

/** Wells that lose head when somebody pumps at a given one, itself included, with the weight of the loss. */
export function interference(wells: readonly Resource[]): Map<number, { well: Resource; weight: number }[]> {
  return new Map(wells.map((a) => [a.id, wells.map((well) => ({ well, weight: influence(a, well) })).filter((k) => k.weight > 0)]));
}

/** Superposition of all pumping workers, of either side, then recharge. */
export function stepAquifer(sim: Sim): void {
  for (const w of sim.wells) w.drain = 0;
  for (const u of sim.units.values()) {
    const o = u.orders[0];
    if (u.dead || o?.t !== 'gather' || o.phase !== 'mine') continue;
    const hit = sim.interference.get(o.target);
    if (hit) for (const { well, weight } of hit) well.drain += AQUIFER.pumping * weight;
  }
  for (const w of sim.wells) {
    if (w.amount <= 0) continue;
    w.head = Math.max(0, Math.min(AQUIFER.full, w.head + (w.recharge - w.drain) * DT));
    if (w.head >= SUBSIDENCE.rearm) w.settled = false;
    else if (w.head < SUBSIDENCE.below && w.clay && !w.settled) {
      w.settled = true;
      sim.sinks.push({ id: w.id, x: w.x, y: w.y, until: sim.tick + secs(SUBSIDENCE.duration) });
      sim.events.push({ e: 'subside', x: w.x, y: w.y });
    }
  }
  if (sim.sinks.length > 0 && sim.tick >= sim.sinks[0].until) sim.sinks = sim.sinks.filter((s) => sim.tick < s.until);
}

/** Several sunken areas on the same spot count once. */
export function onSunkenGround(sim: Sim, x: number, y: number): boolean {
  const r = SUBSIDENCE.radius * TILE;
  return sim.sinks.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 <= r * r);
}
