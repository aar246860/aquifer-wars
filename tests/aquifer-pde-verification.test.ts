import { describe, expect, it } from 'vitest';
import { HYDRO } from '../src/data/hydrogeology';
import { MAP_W, Terrain } from '../src/engine/constants';
import { groundOf, onCore, wellCell } from '../src/engine/physics/ground';
import { AquiferSolver, type SolverSpec } from '../src/engine/physics/solver';
import { Prng } from '../src/engine/prng';
import { createLayout, type MapId } from '../src/map/mapData';
import { hantush, laggingTheis, theis } from './analytic';

/** What was measured goes into the log of the tests: a bound that is met says little about how well. */
const report = (line: string): void => console.log(`[pde] ${line}`);
const MAPS: MapId[] = ['standard', 'river', 'fault'];
/** One tick of a match, d. */
const TICK = HYDRO.dayPerSecond / 24;

/** The ground of a map with workers that come and go: every well is switched on and off by chance, up to three workers' worth. */
function battlefield(map: MapId, tauQ = 0): { s: AquiferSolver; toggle: () => void } {
  const layout = createLayout(map), wells = layout.resources.filter((r) => r.res === 'data'), s = new AquiferSolver(groundOf(layout, wells, tauQ)), rng = new Prng(77);
  return { s, toggle: () => { for (let i = 0; i < wells.length; i++) if (rng.next() < 0.02) s.want[i] = rng.next() < 0.45 ? 0 : HYDRO.pumping * (1 + Math.floor(rng.next() * 3)); } };
}
/** Uniform ground, one well in the middle, so large that the rim is not felt. */
function endless(over: Partial<SolverSpec> = {}, n = 121): { s: AquiferSolver; drop: (cells: number) => number } {
  const N = n * n, m = n >> 1, s = new AquiferSolver({ nx: n, ny: n, dx: HYDRO.cell, dt: TICK, T: new Float64Array(N).fill(T), S: new Float64Array(N).fill(S), h0: 40, wells: [{ cell: m * n + m, radius: HYDRO.wellRadius }], ...over });
  return { s, drop: (cells) => s.h0 - s.h[s.at(m + cells, m)] };
}
const T = 300, S = 0.008, Q = 1200;
const run = (s: AquiferSolver, days: number, each?: () => void): void => { const n = Math.round(days / s.dt); for (let k = 0; k < n; k++) { s.step(); each?.(); } };
const rmse = (pairs: [number, number][]): number => Math.sqrt(pairs.reduce((a, [x, y]) => a + (x - y) ** 2, 0) / pairs.length);

describe('1  water balance', () => {
  it.each(MAPS.flatMap((map) => [0, 0.1].map((tau) => [map, tau] as const)))('%s, flux lag %f d: nothing gets lost while pumps switch, run dry and clay gives way', (map, tau) => {
    const { s, toggle } = battlefield(map, tau);
    let worst = 0, dry = 0;
    for (let k = 0; k < 6000; k++) {
      toggle(); s.step();
      if (k > 10) worst = Math.max(worst, s.balanceError);
      for (let i = 0; i < s.want.length; i++) if (s.rate[i] < s.want[i]) dry++;
    }
    const b = s.budget, share = (v: number): string => `${((100 * v) / b.pumped).toFixed(1)} %`;
    report(`balance ${map}, tau ${tau} d: pumped ${b.pumped.toFixed(0)} m3 = storage ${share(b.storage)} + clay ${share(b.clayElastic)} elastic, ${share(b.clayVirgin)} virgin + river ${share(b.river)} + rim ${share(b.rim)}; worst relative error ${worst.toExponential(1)}`);
    expect(worst).toBeLessThan(1e-6);
    expect(s.failures).toBe(0);
    // The hard cases did occur.
    expect(dry).toBeGreaterThan(0);
    expect(b.clayVirgin).toBeGreaterThan(0);
    if (map === 'river') expect(b.river).toBeGreaterThan(0); else expect(b.river).toBe(0);
  });

  it('holds cell by cell as well: what leaves one arrives in the next', () => {
    const { s, toggle } = battlefield('fault', 0.1);
    for (let k = 0; k < 500; k++) { toggle(); s.step(); expect(s.residual).toBeLessThan(1e-7); }
  });
});

describe('2  against exact solutions', () => {
  it('Theis: drawdown between 94 and 500 m over two days of constant pumping', () => {
    const { s, drop } = endless();
    s.want[0] = Q;
    const cells = [3, 4, 6, 8, 12, 16], pairs: [number, number][] = [];
    let worst = 0, day = 0;
    for (const t of [0.25, 0.5, 1, 2]) {
      run(s, t - day); day = t;
      const row = cells.map((c) => { const pair: [number, number] = [drop(c), theis(Q, T, S, c * HYDRO.cell, t)]; pairs.push(pair); if (pair[1] > 0.02) worst = Math.max(worst, Math.abs(pair[0] / pair[1] - 1)); return `${(c * HYDRO.cell).toFixed(0)} m ${pair[0].toFixed(4)}/${pair[1].toFixed(4)}`; });
      report(`Theis t=${t} d, computed/exact drawdown in m: ${row.join(', ')}`);
    }
    const e = rmse(pairs), top = Math.max(...pairs.map((p) => p[1]));
    report(`Theis: RMSE ${(e * 1000).toFixed(2)} mm, ${((100 * e) / top).toFixed(2)} % of the largest drawdown; largest relative error ${(100 * worst).toFixed(2)} % (where the drawdown exceeds 2 cm)`);
    expect(e / top).toBeLessThan(0.005);
    expect(worst).toBeLessThan(0.03);
  });

  it('Peaceman: the level inside the well follows Theis at the radius of the well, on cells of any size', () => {
    const exact = theis(Q, T, S, HYDRO.wellRadius, 1);
    const out = [[62.5, 81], [31.25, 121], [15.625, 201]].map(([dx, n]) => { const { s, drop } = endless({ dx }, n); s.want[0] = Q; run(s, 1); return { dx, well: s.h0 - s.level[0], cell: drop(0) }; });
    report(`Peaceman, exact ${exact.toFixed(3)} m: ${out.map((o) => `${o.dx} m cells: well ${o.well.toFixed(3)} m, bare cell ${o.cell.toFixed(3)} m`).join('; ')}`);
    for (const o of out) expect(Math.abs(o.well / exact - 1)).toBeLessThan(0.01);
    // Without the correction the answer would hang on the grid.
    expect(out[2].cell / out[0].cell).toBeGreaterThan(1.3);
  });

  it('Hantush and Jacob: the leakage term, over the whole plane', () => {
    const leak = 0.01, { s, drop } = endless({ leak: new Float64Array(121 * 121).fill(leak) });
    s.want[0] = Q; run(s, 2);
    const pairs = [3, 4, 6, 8, 12].map((c): [number, number] => [drop(c), hantush(Q, T, S, leak, c * HYDRO.cell, 2)]), e = rmse(pairs);
    report(`Hantush-Jacob t=2 d: ${pairs.map((p) => p.map((v) => v.toFixed(4)).join('/')).join(', ')}; RMSE ${(e * 1000).toFixed(2)} mm`);
    expect(e / pairs[0][1]).toBeLessThan(0.01);
  });

  it('smaller cells and steps come closer: the error is one of the grid', () => {
    const error = (f: number): number => { const { s, drop } = endless({ dx: HYDRO.cell / f, dt: TICK / f }, 80 * f + 1); s.want[0] = Q; run(s, 0.5); return Math.abs(drop(4 * f) / theis(Q, T, S, 4 * HYDRO.cell, 0.5) - 1); };
    const [coarse, fine] = [error(1), error(2)];
    report(`refinement, 125 m from the well: ${(100 * coarse).toFixed(3)} % -> ${(100 * fine).toFixed(3)} %`);
    expect(fine).toBeLessThan(coarse * 0.5);
  });
});

describe('3  fault, river and clay', () => {
  it('a tight fault holds the water back: a step in the head on the line, and little drawdown behind it', () => {
    const n = 61, N = n * n, wall = new Float64Array(N).fill(T), make = (t: Float64Array): AquiferSolver => new AquiferSolver({ nx: n, ny: n, dx: HYDRO.cell, dt: TICK, T: t, S: new Float64Array(N).fill(S), h0: 40, wells: [{ cell: 30 * n + 25, radius: HYDRO.wellRadius }] });
    for (let y = 0; y < n; y++) wall[y * n + 30] = HYDRO.T.core;
    const [open, shut] = [make(new Float64Array(N).fill(T)), make(wall)];
    for (const s of [open, shut]) { s.want[0] = Q; run(s, 1); }
    const at = (s: AquiferSolver, x: number): number => s.h0 - s.h[s.at(x, 30)], step = (s: AquiferSolver): number => at(s, 29) - at(s, 31);
    report(`fault: drawdown before/behind the core ${at(shut, 29).toFixed(3)}/${at(shut, 31).toFixed(3)} m, the same places without it ${at(open, 29).toFixed(3)}/${at(open, 31).toFixed(3)} m`);
    // Nearly the whole drawdown stays on the side of the well.
    expect(step(shut) / at(shut, 29)).toBeGreaterThan(0.95);
    expect(step(open) / at(open, 29)).toBeLessThan(0.5);
    expect(at(shut, 31)).toBeLessThan(at(open, 31) * 0.1);
    expect(at(shut, 29)).toBeGreaterThan(at(open, 29));
  });

  it('the cores on the maps let no water through between two cells, and no well stands on one', () => {
    for (const map of ['standard', 'fault'] as const) {
      const layout = createLayout(map), core = Array.from(layout.terrain, (_, k) => onCore(layout, k));
      expect(core.filter(Boolean).length).toBeGreaterThan(30);
      for (const r of layout.resources) if (r.res === 'data') expect(core[wellCell(r)]).toBe(false);
      // Both sides have the same ground.
      const g = groundOf(layout, []);
      for (let k = 0; k < core.length; k++) for (const f of [g.T, g.rim!, g.skv!]) expect(f[k]).toBe(f[core.length - 1 - k]);
    }
    expect(createLayout('river').terrain.some((_, k) => onCore(createLayout('river'), k))).toBe(false);
  });

  it('a river feeds the wells beside it and spares their level', () => {
    const layout = createLayout('river'), wells = layout.resources.filter((r) => r.res === 'data'), spec = groundOf(layout, wells), i = wells.findIndex((w) => w.tx === 26 && w.ty === 20);
    const [wet, none] = [new AquiferSolver(spec), new AquiferSolver({ ...spec, leak: undefined })];
    for (const s of [wet, none]) { s.want[i] = 3 * HYDRO.pumping; run(s, 4); }
    const drop = (s: AquiferSolver): number => s.h0 - s.level[i];
    report(`river, a bank well after 4 d: drawdown ${drop(wet).toFixed(2)} m, ${drop(none).toFixed(2)} m without the river; it brings ${((100 * wet.budget.river) / wet.budget.pumped).toFixed(1)} % of the water`);
    expect(drop(wet)).toBeLessThan(drop(none) - 0.5);
    expect(wet.budget.river).toBeGreaterThan(0.5 * wet.budget.pumped);
    expect(none.budget.river).toBe(0);
  });

  it('clay: the level comes back when the pumps stop, the lost ground does not', () => {
    const layout = createLayout('standard'), wells = layout.resources.filter((r) => r.res === 'data'), s = new AquiferSolver(groundOf(layout, wells)), i = wells.findIndex((w) => w.tx === 3 && w.ty === 42), k = s.at(wellCell(wells[i]) % MAP_W, wells[i].ty);
    expect(layout.terrain[wellCell(wells[i])]).toBe(Terrain.CLAY);
    s.want[i] = HYDRO.pumping; run(s, 6);
    const low = s.h[k], lost = s.compaction[k];
    s.want[i] = 0;
    let before = lost;
    run(s, 20, () => { expect(s.compaction[k]).toBeGreaterThanOrEqual(before); before = s.compaction[k]; });
    report(`clay: head ${low.toFixed(2)} m while pumping, ${s.h[k].toFixed(2)} m twenty days after; compaction ${(lost * 100).toFixed(2)} cm, then ${(s.compaction[k] * 100).toFixed(2)} cm`);
    expect(lost).toBeGreaterThan(HYDRO.sunken);
    expect(s.h[k]).toBeGreaterThan(low + 5);
    expect(s.compaction[k]).toBeGreaterThanOrEqual(lost);
    // Pumping again to the same depth costs nothing more: that far the clay is preloaded by now.
    const after = s.compaction[k];
    s.want[i] = HYDRO.pumping; run(s, 1);
    expect(s.h[k]).toBeGreaterThan(low);
    expect(s.compaction[k]).toBe(after);
  });
});

describe('4  flux that lags behind the gradient', () => {
  it('follows the exact solution once the front has passed', () => {
    const tau = 0.05, { s, drop } = endless({ tauQ: tau });
    s.want[0] = Q;
    const pairs: [number, number][] = [];
    let day = 0;
    for (const t of [0.5, 1, 2]) { run(s, t - day); day = t; for (const c of [4, 6, 8, 12]) if (t > (1.5 * c * HYDRO.cell) / Math.sqrt(T / (S * tau))) pairs.push([drop(c), laggingTheis(Q, T, S, tau, c * HYDRO.cell, t)]); }
    const e = rmse(pairs), top = Math.max(...pairs.map((p) => p[1]));
    report(`lagging flux, tau ${tau} d, against the inverted Laplace solution: RMSE ${(e * 1000).toFixed(2)} mm, ${((100 * e) / top).toFixed(2)} % of the largest drawdown (${pairs.length} points)`);
    expect(pairs.length).toBeGreaterThan(8);
    expect(e / top).toBeLessThan(0.01);
    // With no lag the exact solution is that of Theis, and so is the solver's.
    expect(laggingTheis(Q, T, S, 0, 200, 1)).toBeCloseTo(theis(Q, T, S, 200, 1), 6);
  });

  /** Half a day of pumping, then the stop: how long the drawdown goes on growing at two distances, h, and by how much, mm. `f`: finer cells and steps. */
  const stop = (tauQ: number, f = 1): { delay: number; extra: number }[] => {
    const { s, drop } = endless({ tauQ, dx: HYDRO.cell / f, dt: TICK / f }, 96 * f + 1), cells = [4 * f, 8 * f];
    s.want[0] = Q; run(s, 0.5);
    const at = cells.map(drop), out = cells.map(() => ({ delay: 0, extra: 0 }));
    s.want[0] = 0;
    let k = 0;
    run(s, 0.6, () => { k++; cells.forEach((c, i) => { const more = (drop(c) - at[i]) * 1000; if (more > out[i].extra) out[i] = { delay: k * s.dt * 24, extra: more }; }); });
    return out;
  };

  it('drawdown goes on after the pump has stopped: near the well for longer, and everywhere further than with Darcy flow', () => {
    const taus = [0, 0.05, 0.1], all = taus.map((tau) => stop(tau));
    report(`after the stop: ${all.map(([near, far], i) => `tau ${taus[i]} d: 125 m for ${near.delay.toFixed(2)} h by ${near.extra.toFixed(1)} mm, 250 m for ${far.delay.toFixed(2)} h by ${far.extra.toFixed(1)} mm`).join('; ')}`);
    for (const i of [1, 2]) {
      // Diffusion alone takes its time as well. The lag comes on top of it; far away, where diffusion is slow, only the amount tells.
      expect(all[i][0].delay).toBeGreaterThan(all[i - 1][0].delay + 0.4);
      for (const at of [0, 1]) expect(all[i][at].extra).toBeGreaterThan(all[i - 1][at].extra * 1.1);
    }
  });

  it('after the stop, too, it follows the exact solution', () => {
    // The front itself is a spike that no grid can hold: cells of finite size blur it, so that its arrival shows early and its height low.
    const tau = 0.05, exact = [18, 24].map((h) => laggingTheis(Q, T, S, tau, 250, h / 24) - laggingTheis(Q, T, S, tau, 250, h / 24 - 0.25));
    const { s, drop } = endless({ tauQ: tau }), off: number[] = [];
    s.want[0] = Q; run(s, 0.25); s.want[0] = 0;
    [0.5, 0.25].forEach((d, i) => { run(s, d); off.push(drop(8) - exact[i]); });
    report(`250 m, 12 and 18 h after the stop, tau ${tau} d: exact ${exact.map((v) => v.toFixed(4)).join(' and ')} m, off by ${off.map((v) => `${(v * 1000).toFixed(2)} mm`).join(' and ')}`);
    exact.forEach((v, i) => expect(Math.abs(off[i])).toBeLessThan(v * 0.01));
  });

  it('LIMIT: short bursts ring on the grid when the flux lags; finer cells ring less, and Darcy flow does not', () => {
    // Two hours of pumping, seen 125 m away 8, 10 and 12 h after its start. The exact solution falls smoothly and never below zero.
    const error = (tau: number, f: number): number => {
      const { s, drop } = endless({ tauQ: tau, dx: HYDRO.cell / f, dt: TICK / f }, 80 * f + 1), off: [number, number][] = [];
      const exact = (h: number): number => (tau ? laggingTheis(Q, T, S, tau, 125, h / 24) - laggingTheis(Q, T, S, tau, 125, (h - 2) / 24) : theis(Q, T, S, 125, h / 24) - theis(Q, T, S, 125, (h - 2) / 24));
      s.want[0] = Q; run(s, 2 / 24); s.want[0] = 0; run(s, 4 / 24);
      for (const h of [8, 10, 12]) { run(s, 2 / 24); off.push([drop(4 * f), exact(h)]); }
      return rmse(off) / rmse(off.map(([, e]) => [e, 0]));
    };
    const darcy = error(0, 1), coarse = error(2 / 24, 1), fine = error(2 / 24, 2);
    report(`two-hour burst at 125 m, relative RMSE: Darcy ${(darcy * 100).toFixed(1)} %; tau 2 h ${(coarse * 100).toFixed(1)} %, on cells of half the size ${(fine * 100).toFixed(1)} %`);
    expect(darcy).toBeLessThan(0.03);
    expect(coarse).toBeGreaterThan(0.1);
    expect(fine).toBeLessThan(coarse * 0.8);
  });
});

describe('5  repeatability and speed', () => {
  it('two runs give the same bits', () => {
    const play = (): string => { const { s, toggle } = battlefield('fault', 0.05); for (let k = 0; k < 2000; k++) { toggle(); s.step(); } return JSON.stringify([[...s.h], [...s.compaction], [...s.level], s.budget]); };
    expect(play()).toBe(play());
  });

  it.each(MAPS)('%s: a step stays below two milliseconds', (map) => {
    const { s, toggle } = battlefield(map), ms: number[] = [];
    let iterations = 0, pieces = 0;
    for (let k = 0; k < 300; k++) { toggle(); s.step(); }
    for (let k = 0; k < 1000; k++) { toggle(); const at = performance.now(); s.step(); ms.push(performance.now() - at); iterations += s.iterations; pieces += s.pieces; }
    ms.sort((a, b) => a - b);
    const mean = ms.reduce((a, b) => a + b) / ms.length, p99 = ms[989];
    report(`speed ${map}, 64 x 48 cells, 1000 steps: mean ${mean.toFixed(3)} ms, P99 ${p99.toFixed(3)} ms, longest ${ms[999].toFixed(3)} ms; ${(iterations / 1000).toFixed(1)} iterations and ${(pieces / 1000).toFixed(2)} passes per step`);
    expect(mean).toBeLessThan(2);
    expect(p99).toBeLessThan(2);
  });
});
