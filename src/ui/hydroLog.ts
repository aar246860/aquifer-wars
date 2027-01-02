import { version } from '../../package.json';
import { HYDRO } from '../data/hydrogeology';
import { TICK_RATE } from '../engine/constants';
import type { AquiferField } from '../engine/physics';
import { wellCell } from '../engine/physics/ground';
import type { Sim } from '../engine/sim';

/** The water of a match in SI units, as the screens show it. */
export interface WaterView {
  /** Deepest drawdown inside a well, now and at any time, m. */
  drawdown: number; deepest: number;
  /** All pumps together, m3/d, smoothed over a few seconds because workers come and go; and all water drawn so far, m3. */
  rate: number; pumped: number;
  /** Largest compaction, cm, and the ground that has given way, m2. */
  compaction: number; sunken: number;
  /** Came in from the river and through the rim, m3. */
  river: number; rim: number;
  /** Water the balance cannot account for, %. */
  error: number;
  /** Relaxation time of the flux, h. */
  lag: number;
}

const COLUMNS = ['time_s', 'time_d', 'pumped_m3', 'pumping_m3_per_d', 'storage_release_m3', 'clay_elastic_m3', 'clay_virgin_m3', 'river_inflow_m3', 'rim_inflow_m3', 'balance_error_m3', 'balance_error_percent', 'max_well_drawdown_m', 'max_compaction_cm', 'sunken_area_m2'] as const;
/** Ticks between two lines of the record: one second of the match, one hour of the aquifer. */
const EVERY = TICK_RATE;
/** Share of a new value per tick in the pumping rate on the screen: about four seconds. */
const EASE = 0.01;
const AREA = HYDRO.cell ** 2;
const round = (v: number, digits: number): number => Number(v.toFixed(digits));

/** Writes down what the solver does, once a second. It only looks at the simulation, after each tick, and never changes it. */
export class HydroLog {
  private readonly rows: number[][] = [];
  private readonly drawn: Float64Array;
  private smooth = 0;
  private deepest = 0;
  private last = 0;

  private constructor(private readonly sim: Sim, private readonly field: AquiferField) { this.drawn = new Float64Array(sim.wells.length); }

  /** Null for a match without a computed field. */
  static of(sim: Sim): HydroLog | null { return sim.physics.field ? new HydroLog(sim, sim.physics.field) : null; }

  observe(): void {
    const { solver } = this.field;
    let all = 0;
    for (let i = 0; i < this.drawn.length; i++) {
      this.drawn[i] += solver.rate[i];
      all += solver.rate[i];
      this.deepest = Math.max(this.deepest, solver.h0 - solver.level[i]);
    }
    this.smooth += (all - this.smooth) * EASE;
    if (this.sim.tick % EVERY === 0) this.write();
  }

  private write(): void {
    const { field, sim, view } = this, { solver } = field, b = solver.budget, n = Math.max(1, sim.tick - this.last);
    let total = 0;
    for (const q of this.drawn) total += q;
    const row = [sim.tick / TICK_RATE, field.days, b.pumped, total / n, b.storage, b.clayElastic, b.clayVirgin, b.river, b.rim, solver.missing, view.error, view.drawdown, view.compaction, view.sunken];
    for (let i = 0; i < this.drawn.length; i++) row.push(round(solver.level[i], 4), round(solver.h[solver.nx + wellCell(sim.wells[i], sim.layout.w, sim.layout.h)], 4), round(this.drawn[i] / n, 2));
    this.rows.push(row);
    this.drawn.fill(0);
    this.last = sim.tick;
  }

  get view(): WaterView {
    const { solver, sunk } = this.field, b = solver.budget;
    let drawdown = 0, compaction = 0, tiles = 0;
    for (const v of solver.level) drawdown = Math.max(drawdown, solver.h0 - v);
    for (const v of solver.compaction) compaction = Math.max(compaction, v);
    for (const v of sunk) tiles += v;
    return { drawdown, deepest: this.deepest, rate: this.smooth, pumped: b.pumped, compaction: compaction * 100, sunken: tiles * AREA, river: b.river, rim: b.rim, error: solver.balanceError * 100, lag: solver.tauQ * 24 };
  }

  private get names(): string[] { return this.sim.wells.map((_, i) => `W${String(i + 1).padStart(2, '0')}`); }
  private get columns(): string[] { return [...COLUMNS, ...this.names.flatMap((w) => [`${w}_well_level_m`, `${w}_aquifer_head_m`, `${w}_pumping_m3_per_d`])]; }

  /** One line per second of the match; the units stand in the names of the columns. */
  csv(): string { return `${[this.columns, ...this.rows].map((r) => r.join(',')).join('\n')}\n`; }

  /** The same series, with everything that is needed to draw it: scales, ground, place of the wells and the fields at the end. */
  json(match: Record<string, unknown>): string {
    const { field, sim } = this, { solver } = field, { w: across, h: down } = sim.layout, cells = Array.from({ length: across * down }, (_, k) => k);
    return JSON.stringify({
      game: 'AQUIFER WARS', version, physics: 'pde2d', match,
      note: `Simulated aquifer of a game map; it describes no real site. Heads in m above datum. One second of the match is one hour of the aquifer.${solver.tauQ > 0 ? ' With a lagging flux, bursts of a few hours ring on this grid: heads near a well may oscillate and even rise above rest.' : ''}`,
      grid: { nx: across, ny: down, cell_m: HYDRO.cell, order: 'row by row from the north-west corner', step_d: solver.dt },
      parameters: { ...HYDRO, tauQ: solver.tauQ },
      wells: sim.wells.map((w, i) => {
        const k = wellCell(w, across, down), column = k % across, row = Math.floor(k / across);
        return { id: this.names[i], column, row, x_m: (column + 0.5) * HYDRO.cell, y_m: (row + 0.5) * HYDRO.cell };
      }),
      columns: this.columns, rows: this.rows,
      transmissivity_m2_per_d: cells.map((k) => solver.T[k + across]),
      final: { head_m: cells.map((k) => round(solver.h0 - field.drawdown(k), 4)), virgin_compaction_m: cells.map((k) => round(field.compaction(k), 6)) },
    });
  }
}

/** Hands a text to the browser as a file. */
export function saveText(name: string, type: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type })), a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
