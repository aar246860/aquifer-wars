import type { Sim } from '../engine/sim';
import { DT } from '../engine/constants';

export interface HydroView {
  /** Lowest head any well has had, 0-100. */
  lowest: number;
  /** Head pumped from all wells together, by both sides: the simulation keeps one sum per well and does not say whose it is. */
  drawn: number;
  /** Times the ground gave way. */
  sunk: number;
}

/** Keeps count of the water of one match. It only looks at the simulation, after each tick, and never changes it. */
export class Hydro {
  private lowest = 100; private drawn = 0; private sunk = 0;
  observe(sim: Sim): void {
    for (const w of sim.wells) { this.lowest = Math.min(this.lowest, w.head); if (w.amount > 0) this.drawn += w.drain * DT; }
    for (const e of sim.events) if (e.e === 'subside') this.sunk++;
  }
  get view(): HydroView { return { lowest: this.lowest, drawn: this.drawn, sunk: this.sunk }; }
}
