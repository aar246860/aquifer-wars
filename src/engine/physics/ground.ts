import { CORE_HALF_WIDTH, FAULT_TRACES, HYDRO } from '../../data/hydrogeology';
import type { MapLayout, ResourceSpot } from '../../map/mapData';
import { DT, MAP_H, MAP_W, Terrain } from '../constants';
import type { SolverSpec } from './solver';
import { cos, sin } from '../exact';

/** Is this tile part of the tight core of a fault? */
export function onCore(layout: MapLayout, k: number): boolean {
  if (layout.terrain[k] !== Terrain.FAULT && layout.terrain[k] !== Terrain.ROCK) return false;
  const { w, h } = layout, dx = (k % w) + 0.5 - w / 2, dy = Math.floor(k / w) + 0.5 - h / 2;
  return FAULT_TRACES[layout.id].some(({ angle, reach }) => {
    const c = cos(angle), s = sin(angle);
    return Math.abs(dy * c - dx * s) <= CORE_HALF_WIDTH && Math.abs(dx * c + dy * s) <= reach;
  });
}

/**
 * The cell that takes the water of a well. A well stands on two tiles, right on the line between them; of the two it is the one nearer to the
 * middle of the map, so that the wells of both sides stay each other's reflection.
 */
export function wellCell(s: Pick<ResourceSpot, 'tx' | 'ty'>, w: number = MAP_W, h: number = MAP_H): number {
  const x = s.tx + 1, y = s.ty + 0.5, left = x > w / 2 || (x === w / 2 && y > h / 2);
  return s.ty * w + (left ? s.tx : s.tx + 1);
}

/** Turns the ground of a map into coefficients of the flow equation. */
export function groundOf(layout: MapLayout, wells: readonly Pick<ResourceSpot, 'tx' | 'ty'>[], tauQ: number = HYDRO.tauQ): SolverSpec {
  const { w, h } = layout, N = w * h, { cell, rest, T: K, clay } = HYDRO, field = (): Float64Array => new Float64Array(N);
  const T = field(), S = field().fill(HYDRO.S), leak = field(), rim = field(), ske = field(), skv = field(), hc = field().fill(rest - clay.preloaded);
  for (let k = 0; k < N; k++) {
    const t = layout.terrain[k], x = k % w, y = Math.floor(k / w);
    T[k] = onCore(layout, k) ? K.core : t === Terrain.FAULT ? K.damage : t === Terrain.CLAY ? K.clay : t === Terrain.ROCK ? K.rock : K.gravel;
    if (t === Terrain.WATER || t === Terrain.BRIDGE) leak[k] = HYDRO.riverbed;
    if (t === Terrain.CLAY) { ske[k] = clay.elastic; skv[k] = clay.virgin; }
    const open = (x === 0 ? 1 : 0) + (x === w - 1 ? 1 : 0) + (y === 0 ? 1 : 0) + (y === h - 1 ? 1 : 0);
    // Flow through the outer aquifer: its transmissivity times width over length.
    rim[k] = (open * T[k] * cell) / HYDRO.rimDistance;
  }
  return {
    nx: w, ny: h, dx: cell, dt: DT * HYDRO.dayPerSecond, T, S, h0: rest, tauQ, leak, river: rest, rim, outer: rest, ske, skv, hc,
    wells: wells.map((s) => ({ cell: wellCell(s, w, h), radius: HYDRO.wellRadius, intake: rest - HYDRO.available })),
  };
}
