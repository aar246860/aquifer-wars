import { log } from '../exact';
/**
 * Two-dimensional transient ground-water flow in a (semi-)confined aquifer with leaky boundaries and compressible clay, by finite volumes.
 *
 *   water balance   S dh/dt + dB/dt = -div q - sum Q_i delta(x - x_i) + C (h_river - h)     and the same leakage along the rim
 *   flux law        q + tauQ dq/dt = -T grad h                                               tauQ = 0 is Darcy's law
 *   clay            dB: Ske per metre above the lowest head so far, Skv below it (never given back)
 *
 * Both laws are kept apart instead of being merged into one equation of second order: only then does every cubic metre that leaves
 * a cell arrive in the next, whatever tauQ and however the pumps are switched. Backward Euler in time lets the new flux through a
 * face be written with the new heads alone,
 *
 *   F1 = a K (h_neighbour - h) + (1 - a) F0,   a = dt / (dt + tauQ),
 *
 * so one symmetric positive definite system in the heads remains, for which conjugate gradients with an incomplete Cholesky
 * factor are used. Clay and pump limits are linear piece by piece; the pieces are found by iteration, and the water balance is
 * drawn up with the very pieces that were solved for.
 *
 * Units: metres, days, cubic metres. No randomness, no hashing, fixed order of all loops: the same input gives the same bits.
 */
export interface SolverSpec {
  nx: number; ny: number;
  /** Side of the square cells, m. */
  dx: number;
  /** Length of one step, d. */
  dt: number;
  /** Per cell, row by row: transmissivity m2/d, storage coefficient. */
  T: ArrayLike<number>; S: ArrayLike<number>;
  /** Head everywhere at the start, m above datum. */
  h0: number;
  /** Relaxation time of the flux, d. */
  tauQ?: number;
  /** Leakance of the river bed per cell, 1/d, and the level of the river. */
  leak?: ArrayLike<number>; river?: number;
  /** Conductance of the rim per cell, m2/d, towards an outer aquifer of this head. */
  rim?: ArrayLike<number>; outer?: number;
  /** Clay: elastic and virgin skeletal storage coefficient per cell, and the lowest head it has carried before, m. */
  ske?: ArrayLike<number>; skv?: ArrayLike<number>; hc?: ArrayLike<number>;
  wells?: readonly WellSpec[];
  /** Largest sum of all residuals of a step, m3. */
  tol?: number;
}
export interface WellSpec {
  cell: number;
  /** m */
  radius: number;
  /** The pump cannot draw the level in the well below this head, m. */
  intake?: number;
}

/** Totals since the start, m3. Inflow into the aquifer is positive everywhere but in `pumped`. */
export interface Budget { pumped: number; river: number; rim: number; storage: number; clayElastic: number; clayVirgin: number }

/** Peaceman (1978): radius at which the head of a square cell equals that of radial flow, as a share of its side. */
export const PEACEMAN = 0.2;

const enum Pump { free, limited, dry }
const MAX_PIECES = 40, MAX_ITERATIONS = 2000;

export class AquiferSolver {
  readonly nx: number; readonly ny: number; readonly dx: number; readonly dt: number; readonly h0: number; readonly tauQ: number;
  /** All fields have one row of padding before and after, so that a cell is found at `at(x, y)`. */
  readonly h: Float64Array;
  /** Compaction of the clay that is there for good, m. */
  readonly compaction: Float64Array;
  /** Lowest head so far: the preconsolidation head of the clay. */
  readonly hc: Float64Array;
  readonly T: Float64Array;
  /** Pumping asked for, m3/d; set by the caller before a step. */
  readonly want: Float64Array;
  /** What the pumps really gave during the last step, m3/d, and the level inside the wells after it, m. */
  readonly rate: Float64Array; readonly level: Float64Array;
  readonly budget: Budget = { pumped: 0, river: 0, rim: 0, storage: 0, clayElastic: 0, clayVirgin: 0 };
  steps = 0;
  /** Work of the last step, and steps that ended without having found their pieces or reached the tolerance. */
  iterations = 0; pieces = 0; residual = 0; failures = 0;

  private readonly n: number; private readonly tol: number;
  private readonly alpha: number;
  /** Coefficients of a whole step, m2: storage, leakage of bed and rim, and the links to the east and south. */
  private readonly sa: Float64Array; private readonly ca: Float64Array; private readonly ga: Float64Array;
  private readonly ke: Float64Array; private readonly ks: Float64Array;
  private readonly se: Float64Array; private readonly sv: Float64Array;
  private readonly river: number; private readonly outer: number;
  /** Flux that entered from the east and from the south during the last step, m3 per step. Only kept when it matters. */
  private readonly fe: Float64Array; private readonly fs: Float64Array;
  private readonly prev: Float64Array; private readonly base: Float64Array; private readonly rhs0: Float64Array;
  private readonly diag: Float64Array; private readonly rhs: Float64Array;
  private readonly r: Float64Array; private readonly z: Float64Array; private readonly p: Float64Array; private readonly q: Float64Array; private readonly inv: Float64Array;
  private readonly clay: Int32Array; private readonly virgin: Uint8Array;
  private readonly cell: Int32Array; private readonly cw: Float64Array; private readonly intake: Float64Array; private readonly pump: Uint8Array;
  private stale = true;

  constructor(spec: SolverSpec) {
    const { nx, ny, dx, dt, h0, tauQ = 0, wells = [] } = spec, n = nx * ny, size = n + 2 * nx, area = dx * dx;
    this.nx = nx; this.ny = ny; this.dx = dx; this.dt = dt; this.h0 = h0; this.tauQ = tauQ; this.n = n;
    this.tol = spec.tol ?? 1e-7;
    this.alpha = dt / (dt + tauQ);
    this.river = spec.river ?? h0; this.outer = spec.outer ?? h0;
    const field = (): Float64Array => new Float64Array(size);
    this.h = field(); this.compaction = field(); this.hc = field(); this.T = field();
    this.sa = field(); this.ca = field(); this.ga = field(); this.ke = field(); this.ks = field(); this.se = field(); this.sv = field();
    this.fe = field(); this.fs = field(); this.prev = field(); this.base = field(); this.rhs0 = field(); this.diag = field(); this.rhs = field();
    this.r = field(); this.z = field(); this.p = field(); this.q = field(); this.inv = field();
    const clay: number[] = [];
    for (let k = 0; k < n; k++) {
      const i = k + nx;
      this.T[i] = spec.T[k];
      this.h[i] = this.prev[i] = h0;
      this.sa[i] = spec.S[k] * area;
      this.ca[i] = dt * area * (spec.leak?.[k] ?? 0);
      this.ga[i] = dt * (spec.rim?.[k] ?? 0);
      this.hc[i] = spec.hc?.[k] ?? -Infinity;
      if ((spec.skv?.[k] ?? 0) > 0) { clay.push(i); this.se[i] = (spec.ske?.[k] ?? 0) * area; this.sv[i] = spec.skv![k] * area; }
    }
    // Harmonic mean of both cells: a thin tight layer stays tight, however permeable its neighbour is.
    const link = (a: number, b: number): number => (a > 0 && b > 0 ? (2 * a * b) / (a + b) : 0);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = this.at(x, y);
      if (x + 1 < nx) this.ke[i] = dt * this.alpha * link(this.T[i], this.T[i + 1]);
      if (y + 1 < ny) this.ks[i] = dt * this.alpha * link(this.T[i], this.T[i + nx]);
    }
    this.clay = Int32Array.from(clay); this.virgin = new Uint8Array(clay.length);
    this.cell = Int32Array.from(wells, (w) => w.cell + nx);
    this.cw = Float64Array.from(wells, (w, i) => (2 * Math.PI * this.T[this.cell[i]]) / log((PEACEMAN * dx) / w.radius));
    this.intake = Float64Array.from(wells, (w) => w.intake ?? -Infinity);
    this.pump = new Uint8Array(wells.length); this.want = new Float64Array(wells.length); this.rate = new Float64Array(wells.length);
    this.level = new Float64Array(wells.length).fill(h0);
  }

  at(x: number, y: number): number { return (y + 1) * this.nx + x; }

  /** One step of `dt`. */
  step(): void {
    const { nx, n, h, prev, base, rhs0, sa, ca, ga, ke, ks, fe, fs, river, outer, tauQ } = this, end = nx + n;
    // Known part of the balance: old storage, leakage towards the outer heads, and what is left of the old flux.
    const keep = 1 - this.alpha;
    for (let i = nx; i < end; i++) {
      base[i] = sa[i] + ca[i] + ga[i] + ke[i] + ke[i - 1] + ks[i] + ks[i - nx];
      rhs0[i] = sa[i] * h[i] + ca[i] * river + ga[i] * outer;
    }
    if (tauQ > 0) for (let i = nx; i < end; i++) rhs0[i] += keep * (fe[i] - fe[i - 1] + fs[i] - fs[i - nx]);
    // A first guess that goes on as before saves an iteration or two.
    for (let i = nx; i < end; i++) { const now = h[i]; h[i] = now + (now - prev[i]); prev[i] = now; }

    this.iterations = 0; this.pieces = 0;
    let settled = false;
    while (!settled && this.pieces < MAX_PIECES) {
      this.pieces++;
      this.assemble();
      this.iterate();
      settled = !this.review();
    }
    if (!settled || this.residual > this.tol) this.failures++;
    this.book();
    this.steps++;
  }

  /** Puts clay and pumps, as they are taken to be, into the matrix and the right side. */
  private assemble(): void {
    const { diag, rhs, base, rhs0, prev, hc, se, sv, clay, virgin, cell, cw, intake, pump, want, dt } = this;
    diag.set(base); rhs.set(rhs0);
    for (let k = 0; k < clay.length; k++) {
      const i = clay[k];
      if (virgin[k]) { diag[i] += sv[i]; rhs[i] += se[i] * (prev[i] - hc[i]) + sv[i] * hc[i]; } else { diag[i] += se[i]; rhs[i] += se[i] * prev[i]; }
    }
    for (let k = 0; k < cell.length; k++) {
      if (want[k] <= 0 || pump[k] === Pump.dry) continue;
      const i = cell[k];
      if (pump[k] === Pump.limited) { diag[i] += dt * cw[k]; rhs[i] += dt * cw[k] * intake[k]; } else rhs[i] -= dt * want[k];
    }
    // The factor of the last matrix would still do, but a fresh one costs less than the extra iterations.
    this.stale = true;
  }

  /** Did the heads that came out leave the pieces they were calculated with? */
  private review(): boolean {
    const { h, hc, clay, virgin, cell, cw, intake, pump, want } = this;
    let changed = false;
    for (let k = 0; k < clay.length; k++) {
      const i = clay[k], v = h[i] < hc[i] ? 1 : 0;
      if (v !== virgin[k]) { virgin[k] = v; changed = true; }
    }
    for (let k = 0; k < cell.length; k++) {
      const could = cw[k] * (h[cell[k]] - intake[k]), state = want[k] <= 0 || could >= want[k] ? Pump.free : could > 0 ? Pump.limited : Pump.dry;
      if (state !== pump[k]) { pump[k] = state; if (want[k] > 0) changed = true; }
    }
    return changed;
  }

  /** r = rhs - A h; returns the sum of its absolute values. */
  private residue(): number {
    const { nx, n, h, r, rhs, diag, ke, ks } = this, end = nx + n;
    let sum = 0;
    for (let i = nx; i < end; i++) {
      const v = rhs[i] - diag[i] * h[i] + ke[i] * h[i + 1] + ke[i - 1] * h[i - 1] + ks[i] * h[i + nx] + ks[i - nx] * h[i - nx];
      r[i] = v;
      sum += v < 0 ? -v : v;
    }
    return sum;
  }

  /** Conjugate gradients with an incomplete Cholesky factor, until the true residual, not the recursive one, is small enough. */
  private iterate(): void {
    const { nx, n, h, r, z, p, q, inv, diag, ke, ks, tol } = this, end = nx + n;
    if (this.stale) {
      for (let i = nx; i < end; i++) inv[i] = 1 / (diag[i] - ke[i - 1] * ke[i - 1] * inv[i - 1] - ks[i - nx] * ks[i - nx] * inv[i - nx]);
      this.stale = false;
    }
    for (let round = 0; round < 4; round++) {
      this.residual = this.residue();
      if (this.residual <= tol) return;
      let rho = 0;
      for (let it = 0; it < MAX_ITERATIONS; it++) {
        for (let i = nx; i < end; i++) z[i] = (r[i] + ke[i - 1] * z[i - 1] + ks[i - nx] * z[i - nx]) * inv[i];
        let next = 0;
        for (let i = end - 1; i >= nx; i--) { z[i] += (ke[i] * z[i + 1] + ks[i] * z[i + nx]) * inv[i]; next += r[i] * z[i]; }
        const beta = it === 0 ? 0 : next / rho;
        rho = next;
        for (let i = nx; i < end; i++) p[i] = z[i] + beta * p[i];
        let pq = 0;
        for (let i = nx; i < end; i++) {
          const v = diag[i] * p[i] - ke[i] * p[i + 1] - ke[i - 1] * p[i - 1] - ks[i] * p[i + nx] - ks[i - nx] * p[i - nx];
          q[i] = v; pq += v * p[i];
        }
        this.iterations++;
        if (!(pq > 0)) break;
        const a = rho / pq;
        let sum = 0;
        for (let i = nx; i < end; i++) { h[i] += a * p[i]; const v = r[i] - a * q[i]; r[i] = v; sum += v < 0 ? -v : v; }
        if (sum <= tol * 0.5) break;
      }
    }
    this.residual = this.residue();
  }

  /** Draws up the balance of the step from the new heads, with the pieces that were solved for, and lets the clay remember. */
  private book(): void {
    const { nx, n, h, prev, sa, ca, ga, ke, ks, fe, fs, hc, se, sv, clay, virgin, compaction, cell, cw, intake, pump, want, rate, level, budget, dt, river, outer } = this, end = nx + n, area = this.dx * this.dx;
    let storage = 0, bed = 0, rim = 0;
    for (let i = nx; i < end; i++) { storage += sa[i] * (prev[i] - h[i]); bed += ca[i] * (river - h[i]); rim += ga[i] * (outer - h[i]); }
    let elastic = 0, plastic = 0;
    for (let k = 0; k < clay.length; k++) {
      const i = clay[k];
      if (virgin[k]) {
        const lost = sv[i] * (hc[i] - h[i]);
        elastic += se[i] * (prev[i] - hc[i]); plastic += lost;
        if (lost > 0) { compaction[i] += lost / area; hc[i] = h[i]; }
      } else elastic += se[i] * (prev[i] - h[i]);
    }
    let pumped = 0;
    for (let k = 0; k < cell.length; k++) {
      const i = cell[k], q = want[k] <= 0 || pump[k] === Pump.dry ? 0 : pump[k] === Pump.limited ? cw[k] * (h[i] - intake[k]) : want[k];
      rate[k] = q; level[k] = h[i] - q / cw[k];
      pumped += dt * q;
    }
    if (this.tauQ > 0) {
      const keep = 1 - this.alpha;
      for (let i = nx; i < end; i++) { fe[i] = ke[i] * (h[i + 1] - h[i]) + keep * fe[i]; fs[i] = ks[i] * (h[i + nx] - h[i]) + keep * fs[i]; }
    }
    budget.storage += storage; budget.river += bed; budget.rim += rim; budget.clayElastic += elastic; budget.clayVirgin += plastic; budget.pumped += pumped;
  }

  /** Water that the balance cannot account for, m3. */
  get missing(): number { const b = this.budget; return b.storage + b.clayElastic + b.clayVirgin + b.river + b.rim - b.pumped; }
  /** The same as a share of what was pumped. */
  get balanceError(): number { return this.budget.pumped > 0 ? Math.abs(this.missing) / this.budget.pumped : 0; }
}
