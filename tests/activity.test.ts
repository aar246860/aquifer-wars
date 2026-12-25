import { describe, expect, it } from 'vitest';
import { BUILDINGS, type BuildingType } from '../src/data';
import { buildingFrame, isMined, isRunning } from '../src/render/activity';
import { BUILDING_MODELS } from '../src/render/models';
import { Sim } from '../src/engine/sim';
import { arena, runUntil } from './helpers';

describe('moving parts of buildings', () => {
  it('only the well a worker is drawing from counts as mined', () => {
    const sim = new Sim({ seed: 3 });
    const wells = [...sim.resources.values()].filter((r) => r.res === 'data');
    expect(wells.some((r) => isMined(sim, r))).toBe(false);
    const worker = [...sim.units.values()].find((u) => u.owner === 0)!;
    const near = wells.sort((a, b) => Math.hypot(a.x - worker.x, a.y - worker.y) - Math.hypot(b.x - worker.x, b.y - worker.y))[0];
    sim.issue({ c: 'gather', player: 0, units: [worker.id], target: near.id });
    runUntil(sim, () => isMined(sim, near), 600, 'worker starts mining');
    expect(wells.filter((r) => isMined(sim, r)).map((r) => r.id)).toEqual([near.id]);
    // It stops as soon as the load is on its way home.
    runUntil(sim, () => !isMined(sim, near), 600, 'worker leaves the well');
    expect(worker.cargo).not.toBeNull();
  });

  it('the gantry runs only while a unit is in production', () => {
    const sim = arena();
    const works = sim.spawnBuilding(1, 'fvm', 30, 20, true);
    expect(isRunning(sim, works)).toBe(false);
    works.queue.push({ type: 'upwind' } as never);
    expect(isRunning(sim, works)).toBe(true);
  });

  it('extractors rest until their node is mined; the datum tower never rests', () => {
    const sim = arena();
    expect(isRunning(sim, sim.spawnBuilding(0, 'analyticExtractor', 20, 20, true))).toBe(false);
    expect(isRunning(sim, sim.spawnBuilding(1, 'refinery', 40, 20, true))).toBe(false);
    expect(isRunning(sim, sim.spawnBuilding(0, 'boundary', 30, 30, true))).toBe(true);
  });

  it('each redrawn building steps through all its frames and shows frame 0 at rest', () => {
    const redrawn: BuildingType[] = ['boundary', 'analyticExtractor', 'darcy', 'server', 'refinery', 'fvm'];
    for (const type of redrawn) {
      const m = BUILDING_MODELS[type].moving!;
      expect(m, BUILDINGS[type].name).toBeDefined();
      const seen = new Set(Array.from({ length: 2000 }, (_, i) => buildingFrame(type, i * 0.01, true)));
      expect([...seen].sort((a, b) => a - b), type).toEqual(Array.from({ length: m.frames }, (_, i) => i));
      expect(buildingFrame(type, 0.77, false)).toBe(0);
      // Consecutive frames differ, so the part really moves.
      for (let f = 1; f < m.frames; f++) expect(JSON.stringify(m.solids(f)), `${type} ${f}`).not.toBe(JSON.stringify(m.solids(f - 1)));
    }
  });
});
