import { describe, expect, it } from 'vitest';
import { HYDRO } from '../src/data/hydrogeology';
import { TICK_RATE } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import { contours } from '../src/render/headLayer';
import { HydroLog } from '../src/ui/hydroLog';
import { matchReport } from '../src/ui/report';
import { DEFAULT_SETUP, choose, parseSetup } from '../src/ui/setup';

const W = 24, H = 20;
const field = (f: (x: number, y: number) => number): number[] => Array.from({ length: W * H }, (_, k) => f((k % W) + 0.5, Math.floor(k / W) + 0.5));

describe('lines of equal head', () => {
  it('run round a cone at the radius that belongs to them', () => {
    const lines = contours(field((x, y) => 10 - Math.hypot(x - 12, y - 10)), W, H, 4);
    expect(lines).toHaveLength(1);
    expect(lines[0].closed).toBe(true);
    // Between the middles of the tiles the cone is taken as straight; that costs less than a tenth of a tile here.
    for (let i = 0; i < lines[0].pts.length; i += 2) expect(Math.abs(Math.hypot(lines[0].pts[i] - 12, lines[0].pts[i + 1] - 10) - 6)).toBeLessThan(0.1);
  });
  it('are exact on a slope, reach both edges, and do not close there', () => {
    const lines = contours(field((x, y) => x + 0.25 * y), W, H, 11.3);
    expect(lines).toHaveLength(1);
    const [{ pts, closed }] = lines;
    expect(closed).toBe(false);
    for (let i = 0; i < pts.length; i += 2) expect(pts[i] + 0.25 * pts[i + 1]).toBeCloseTo(11.3, 9);
    expect([pts[1], pts[pts.length - 1]].sort((a, b) => a - b)).toEqual([0.5, H - 0.5]);
  });
  it('keep two cones apart, pass a saddle without crossing, and stop where nothing is known', () => {
    const two = (x: number, y: number): number => Math.max(5 - Math.hypot(x - 6, y - 10), 5 - Math.hypot(x - 18, y - 10));
    expect(contours(field(two), W, H, 2).map((c) => c.closed)).toEqual([true, true]);
    const saddle = contours([1, 0, 0, 1], 2, 2, 0.6);
    expect(saddle).toHaveLength(2);
    for (const c of saddle) expect(c.pts).toHaveLength(4);
    const half = contours(field((x, y) => (x < 12 ? 10 - Math.hypot(x - 12, y - 10) : NaN)), W, H, 4);
    expect(half).toHaveLength(1);
    expect(half[0].closed).toBe(false);
    for (let i = 0; i < half[0].pts.length; i += 2) expect(half[0].pts[i]).toBeLessThan(12);
  });
  it('draw nothing over ground at rest', () => { expect(contours(field(() => 0), W, H, 1)).toEqual([]); });
});

const match = (physics?: 'pde2d', tauQ = 0): Sim => new Sim({ seed: 5, factions: ['numerics', 'analyticals'], map: 'river', physics, tauQ });
/** Everybody to the nearest well, for so many seconds. */
function pump(sim: Sim, seconds: number, log: HydroLog | null): void {
  for (const p of [0, 1] as const) {
    const mine = [...sim.units.values()].filter((u) => u.owner === p), near = [...sim.wells].sort((a, b) => Math.hypot(a.x - mine[0].x, a.y - mine[0].y) - Math.hypot(b.x - mine[0].x, b.y - mine[0].y));
    mine.forEach((u, i) => sim.issue({ c: 'gather', player: p, units: [u.id], target: near[i % 3].id, queued: false }));
  }
  for (let i = 0; i < seconds * TICK_RATE; i++) { sim.step(); log?.observe(); }
}

describe('record of the water', () => {
  it('exists only where the water is computed', () => {
    expect(HydroLog.of(match())).toBeNull();
    expect(HydroLog.of(match('pde2d'))).not.toBeNull();
  });
  it('changes nothing in the match', () => {
    const a = match('pde2d'), b = match('pde2d');
    pump(a, 40, HydroLog.of(a)); pump(b, 40, null);
    expect(a.fingerprint()).toBe(b.fingerprint());
  });
  it('has one line a second, and its columns balance the water', () => {
    const sim = match('pde2d'), log = HydroLog.of(sim)!;
    pump(sim, 60, log);
    const [head, ...rows] = log.csv().trim().split('\n').map((l) => l.split(','));
    expect(rows).toHaveLength(60);
    for (const r of rows) { expect(r).toHaveLength(head.length); for (const v of r) expect(Number.isFinite(Number(v))).toBe(true); }
    expect(head).toHaveLength(14 + 3 * sim.wells.length);
    const get = (r: string[], name: string): number => Number(r[head.indexOf(name)]);
    let pumped = 0;
    for (const r of rows) {
      // What was drawn came from storage, from the clay, from the river and through the rim.
      const sources = ['storage_release_m3', 'clay_elastic_m3', 'clay_virgin_m3', 'river_inflow_m3', 'rim_inflow_m3'].reduce((s, n) => s + get(r, n), 0);
      expect(Math.abs(sources - get(r, 'pumped_m3'))).toBeLessThan(1e-6 * Math.max(1, get(r, 'pumped_m3')));
      pumped += get(r, 'pumping_m3_per_d') * HYDRO.dayPerSecond;
      const wells = sim.wells.reduce((s, _, i) => s + get(r, `W${String(i + 1).padStart(2, '0')}_pumping_m3_per_d`), 0);
      expect(wells).toBeCloseTo(get(r, 'pumping_m3_per_d'), 0);
      expect(pumped).toBeCloseTo(get(r, 'pumped_m3'), 3);
    }
    expect(pumped).toBeGreaterThan(100);
    expect(log.view.deepest).toBeGreaterThan(1);
    expect(log.view.error).toBeLessThan(1e-4);
  });
  it('goes with everything that is needed to draw it', () => {
    const sim = match('pde2d', 2 / 24), log = HydroLog.of(sim)!;
    pump(sim, 5, log);
    const d = JSON.parse(log.json({ seed: 5 })) as { physics: string; match: { seed: number }; parameters: { tauQ: number }; wells: { id: string }[]; columns: string[]; rows: number[][]; final: { head_m: number[] }; transmissivity_m2_per_d: number[] };
    expect(d.physics).toBe('pde2d');
    expect(d.match.seed).toBe(5);
    expect(d.parameters.tauQ).toBeCloseTo(2 / 24, 12);
    expect(d.wells).toHaveLength(sim.wells.length);
    expect(d.rows).toHaveLength(5);
    expect(d.rows[0]).toHaveLength(d.columns.length);
    expect(d.final.head_m).toHaveLength(64 * 48);
    // Above rest as well: short bursts ring on the grid when the flux lags.
    expect(d.final.head_m.every((h) => h > HYDRO.rest - HYDRO.available && h < HYDRO.rest + 5)).toBe(true);
    expect(d.transmissivity_m2_per_d.every((t) => t > 0)).toBe(true);
  });
});

describe('choice of the ground water', () => {
  it('comes from the address, and is the standard one without it', () => {
    expect(parseSetup('').setup.physics).toBeUndefined();
    expect(parseSetup('?physics=legacy')).toMatchObject({ notes: [] });
    expect(parseSetup('?physics=legacy').setup.physics).toBeUndefined();
    expect(parseSetup('?mode=spectate&faction=agent&physics=pde2d')).toMatchObject({ setup: { spectate: true, physics: 'pde2d', faction: 'agents' }, direct: true, notes: [] });
    expect(parseSetup('?physics=pde2d&tau=2.5').setup).toMatchObject({ physics: 'pde2d', lag: 2.5 });
    expect(parseSetup('?physics=pde2d&tau=0').setup.lag).toBeUndefined();
  });
  it('says what it could not give', () => {
    expect(parseSetup('?physics=modflow').notes).toEqual(['網址指定的水文模式不存在，改用標準模式']);
    for (const q of ['?tau=2', '?physics=pde2d&tau=-1', '?physics=pde2d&tau=40', '?physics=pde2d&tau=abc']) { const r = parseSetup(q); expect(r.notes, q).toHaveLength(1); expect(r.setup.lag, q).toBeUndefined(); }
  });
  it('stays when something else is chosen', () => { expect(choose({ ...DEFAULT_SETUP, physics: 'pde2d' }, { map: 'fault' }).physics).toBe('pde2d'); });
  it('is told in the report, whose address opens the same match', () => {
    const plain = matchReport(match(), 5, false), text = matchReport(match('pde2d', 2.5 / 24), 5, false, 'easy', true);
    expect(plain).not.toMatch(/physics|地下水/);
    expect(text).toContain('地下水：真實 PDE 水文模式');
    const address = /\?\S+/.exec(text)![0];
    expect(parseSetup(address)).toMatchObject({ seed: 5, notes: [], setup: { physics: 'pde2d', lag: 2.5, difficulty: 'easy', map: 'river', spectate: true } });
  });
});
