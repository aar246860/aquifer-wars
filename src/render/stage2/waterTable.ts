import { AQUIFER } from '../../data';
import { MAP_H, MAP_W, TILE } from '../../engine/constants';
import type { Sim } from '../../engine/sim';
import type { PlayerId } from '../../engine/types';
import type { HeadLayer } from '../headLayer';

const N = MAP_W * MAP_H, EVERY = 6;
/** Where the water is not computed: fall beside a dry well in m, and tiles within which it is down to a third. */
const CONE = { deep: 7, wide: 2.2, far: 8 } as const;

/** The ground water as the ground shows it. A player sees what is known: a place keeps the state in which it was last in sight. */
export class WaterTable {
  /** Four numbers for every tile, see `Frame.water`. They follow the match smoothly. */
  readonly now = new Float32Array(N * 4);
  private readonly fall = new Float32Array(N);
  private readonly broken = new Float32Array(N);
  private at = -1;
  private first = true;

  update(sim: Sim, player: PlayerId, all: boolean, heads: HeadLayer, lines: boolean, dt: number): Float32Array {
    if (!heads.read(sim, player, all, this.fall, this.broken) && (this.at < 0 || sim.tick >= this.at + EVERY || sim.tick < this.at)) { this.at = sim.tick; this.cones(sim, player, all); }
    const k = this.first ? 1 : 1 - Math.exp(-dt * 2.5), { now, fall, broken } = this;
    this.first = false;
    for (let i = 0; i < N; i++) {
      now[i * 4] += (fall[i] - now[i * 4]) * k;
      now[i * 4 + 1] += (broken[i] - now[i * 4 + 1]) * k;
      now[i * 4 + 2] += ((lines ? 1 : 0) - now[i * 4 + 2]) * k;
    }
    return now;
  }

  /** Every well draws a cone, and cones add up, as they do in the ground. */
  private cones(sim: Sim, player: PlayerId, all: boolean): void {
    this.fall.fill(0);
    for (const w of sim.wells) {
      const s = CONE.deep * (1 - (all ? w.head : sim.knownHead(player, w)) / AQUIFER.full), cx = w.x / TILE, cy = w.y / TILE;
      if (!(s > 0.05)) continue;
      for (let y = Math.max(0, Math.floor(cy - CONE.far)); y < Math.min(MAP_H, cy + CONE.far); y++) for (let x = Math.max(0, Math.floor(cx - CONE.far)); x < Math.min(MAP_W, cx + CONE.far); x++) {
        const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (r < CONE.far) this.fall[y * MAP_W + x] += s * Math.exp(-r / CONE.wide) * (1 - (r / CONE.far) ** 2);
      }
    }
  }
}
