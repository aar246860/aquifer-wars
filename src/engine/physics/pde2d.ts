import { AQUIFER, SUBSIDENCE } from '../../data';
import { HYDRO } from '../../data/hydrogeology';
import { TILE } from '../constants';
import type { Sim } from '../sim';
import type { AquiferPhysicsEngine } from './engine';
import { groundOf } from './ground';
import { AquiferSolver } from './solver';

/** The computed ground water of a match, in SI units, for whoever draws, measures or exports it. */
export class AquiferField {
  /** Tiles whose ground has given way for good. */
  readonly sunk: Uint8Array;
  /** Goes up whenever another tile gives way. */
  version = 0;
  constructor(readonly solver: AquiferSolver, readonly w: number, readonly h: number) { this.sunk = new Uint8Array(w * h); }
  /** Drawdown below a tile, m. */
  drawdown(k: number): number { return this.solver.h0 - this.solver.h[k + this.w]; }
  /** Ground lost for good below a tile, m. */
  compaction(k: number): number { return this.solver.compaction[k + this.w]; }
  /** Days since the start. */
  get days(): number { return this.solver.steps * this.solver.dt; }
}

/** The ground water of the whole map from the flow equation; one step per tick. */
export class Pde2d implements AquiferPhysicsEngine {
  readonly mode = 'pde2d';
  readonly field: AquiferField;
  /** Place of each well in the list of the solver, by id. */
  private readonly index: ReadonlyMap<number, number>;
  private readonly clay: readonly number[];

  constructor(sim: Sim, tauQ?: number) {
    const spec = groundOf(sim.layout, sim.wells, tauQ);
    this.field = new AquiferField(new AquiferSolver(spec), sim.layout.w, sim.layout.h);
    this.index = new Map(sim.wells.map((w, i) => [w.id, i]));
    this.clay = Array.from({ length: spec.nx * spec.ny }, (_, k) => k).filter((k) => spec.skv![k] > 0);
  }

  step(sim: Sim): void {
    const { field, index } = this, { solver, sunk, w: wide, h: high } = field;
    solver.want.fill(0);
    for (const u of sim.units.values()) {
      const o = u.orders[0];
      if (u.dead || o?.t !== 'gather' || o.phase !== 'mine') continue;
      const i = index.get(o.target);
      if (i !== undefined) solver.want[i] += HYDRO.pumping;
    }
    solver.step();
    sim.wells.forEach((w, i) => { w.head = Math.max(0, Math.min(AQUIFER.full, AQUIFER.full * (1 - (solver.h0 - solver.level[i]) / HYDRO.available))); });
    for (const k of this.clay) {
      if (sunk[k] || field.compaction(k) < HYDRO.sunken) continue;
      const tx = k % wide, ty = Math.floor(k / wide);
      // One alarm for a place, not one for every tile that follows.
      let known = false;
      for (let y = Math.max(0, ty - SUBSIDENCE.radius); y <= Math.min(high - 1, ty + SUBSIDENCE.radius); y++) for (let x = Math.max(0, tx - SUBSIDENCE.radius); x <= Math.min(wide - 1, tx + SUBSIDENCE.radius); x++) known ||= sunk[y * wide + x] === 1;
      sunk[k] = 1;
      field.version++;
      if (!known) sim.events.push({ e: 'subside', x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });
    }
  }

  sunken(_: Sim, x: number, y: number): boolean {
    const { sunk, w, h } = this.field;
    return sunk[Math.max(0, Math.min(h - 1, Math.floor(y / TILE))) * w + Math.max(0, Math.min(w - 1, Math.floor(x / TILE)))] === 1;
  }

  trace(): unknown {
    const { solver } = this.field;
    return [[...solver.h], [...solver.compaction], solver.budget];
  }
}
