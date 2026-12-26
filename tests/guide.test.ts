import { describe, expect, it } from 'vitest';
import { BUILDINGS, buildingFor, unitFor, type FactionId } from '../src/data';
import { MAP_H, MAP_W, TICK_RATE, TILE } from '../src/engine/constants';
import { Sim } from '../src/engine/sim';
import type { Command, Unit } from '../src/engine/types';
import { Guide, SQUAD_SIZE, computeAdvice, type Advice } from '../src/ui/guide';
import { MAPS, type MapId } from '../src/ui/setup';

const ALL: FactionId[] = ['analyticals', 'numerics', 'agents', 'stochastics'];
const foe = (f: FactionId): FactionId => (f === 'numerics' ? 'analyticals' : 'numerics');

/** Somebody who knows nothing and does only what the strip says, one order at a time, with three seconds to read every new sentence. */
function follow(faction: FactionId, map: MapId, minutes = 9) {
  const sim = new Sim({ seed: 5, factions: [faction, foe(faction)], map }), guide = new Guide(0), said: string[] = [], passed: number[] = [];
  const order = (c: Record<string, unknown>): void => sim.issue({ player: 0, ...c } as unknown as Command);
  const crew = (): Unit[] => [...sim.units.values()].filter((u) => u.owner === 0 && u.type === unitFor(faction, 'worker').id);
  /** The building is placed at the mark, or, where there is none, at the first free place around the hall. */
  const place = (type: string, m: Advice['mark']): void => {
    const d = BUILDINGS[type as keyof typeof BUILDINGS], u = crew().find((w) => w.orders[0]?.t !== 'build' && w.orders[0]?.t !== 'construct')!;
    if (m) { order({ c: 'build', units: [u.id], type, tx: Math.round(m.x / TILE - d.w / 2), ty: Math.round(m.y / TILE - d.h / 2) }); return; }
    const hall = [...sim.buildings.values()].find((b) => b.owner === 0)!;
    for (let r = 4; r < 16; r++) for (let ty = hall.ty - r; ty <= hall.ty + r; ty++) for (let tx = hall.tx - r; tx <= hall.tx + r; tx++) {
      if (tx < 0 || ty < 0 || tx + d.w > MAP_W || ty + d.h > MAP_H || sim.siteProblem(0, d.id, tx, ty)) continue;
      order({ c: 'build', units: [u.id], type, tx, ty }); return;
    }
  };
  let heard = '', since = 0;
  while (!guide.finished && sim.tick < minutes * 60 * TICK_RATE) {
    sim.step(); sim.events.length = 0; guide.observe(sim);
    const view = guide.view(sim, 'A'), n = view.steps.filter((s) => s.state === 'done').length;
    while (passed.length < n) passed.push(sim.tick / TICK_RATE);
    const a = guide.advice(sim), key = a?.text.replace(/（.*?）/g, '') ?? '';
    if (key !== heard) { heard = key; since = sim.tick; said.push(key); }
    if (!a || sim.tick - since < 3 * TICK_RATE || (sim.tick - since) % TICK_RATE) continue;
    const build = a.glow.find((g) => g.startsWith('build-'))?.slice(6), { data } = sim.players[0];
    if (build) { if (data >= BUILDINGS[build as keyof typeof BUILDINGS].data) place(build, a.mark); }
    else if (a.glow.includes('gather')) order({ c: 'gather', units: crew().map((u) => u.id), target: sim.wells.find((w) => w.x === a.mark!.x && w.y === a.mark!.y)!.id });
    else if (a.go && 'workers' in a.go) order({ c: 'gather', units: crew().slice(0, a.go.workers).map((u) => u.id), target: [...sim.resources.values()].find((r) => r.x === a.mark!.x && r.y === a.mark!.y)!.id });
    else if (a.go && 'building' in a.go) order({ c: 'train', building: a.go.building, type: unitFor(faction, 'line').id });
    else if (a.glow.includes('attack')) order({ c: 'amove', units: [...sim.units.values()].filter((u) => u.owner === 0 && u.type === unitFor(faction, 'line').id).map((u) => u.id), x: 40 * TILE, y: 30 * TILE });
  }
  return { sim, guide, said, passed };
}

describe('the first three steps', () => {
  it.each(ALL.flatMap((f) => (Object.keys(MAPS) as MapId[]).map((m) => [f, m] as const)))('%s on %s: doing what the strip says leads to compute, a barracks and the first group', (f, m) => {
    const { sim, guide, said, passed } = follow(f, m);
    expect(guide.finished, said.join(' → ')).toBe(true);
    expect(passed).toHaveLength(3);
    // The first attack of the computer comes after about four minutes.
    expect(passed[1], said.join(' → ')).toBeLessThan(240);
    expect([...sim.buildings.values()].filter((b) => b.owner === 0 && b.done).map((b) => BUILDINGS[b.type].role)).toEqual(expect.arrayContaining(['hall', 'extractor', 'supply', 'barracks']));
    expect([...sim.units.values()].filter((u) => u.owner === 0 && u.type === unitFor(f, 'line').id).length).toBeGreaterThanOrEqual(SQUAD_SIZE);
  });

  it('only looks: a match with the guide runs exactly like one without', () => {
    const [a, b] = [0, 1].map(() => new Sim({ seed: 9, factions: ['analyticals', 'numerics'] })), guide = new Guide(0);
    for (let i = 0; i < 600; i++) { a.step(); b.step(); guide.observe(b); guide.view(b, 'A'); computeAdvice(b, 0); }
    expect(b.fingerprint()).toBe(a.fingerprint());
  });

  it('passes in any order, and stays passed when the building falls', () => {
    const sim = new Sim({ seed: 5, factions: ['numerics', 'analyticals'] }), guide = new Guide(0), states = (): string[] => guide.view(sim, 'A').steps.map((s) => s.state);
    expect(states()).toEqual(['now', 'next', 'next']);
    const b = sim.spawnBuilding(0, 'fvm', 14, 14, true);
    guide.observe(sim);
    expect(states()).toEqual(['now', 'done', 'next']);
    sim.buildings.delete(b.id);
    sim.players[0].compute = 8;
    sim.issue({ c: 'gather', player: 0, units: [...sim.units.values()].filter((u) => u.owner === 0).map((u) => u.id), target: sim.wells[0].id });
    sim.step();
    guide.observe(sim);
    expect(states()).toEqual(['done', 'done', 'now']);
    expect(guide.view(sim, 'A').hint).toContain('分散式伺服器');
  });
});

describe('where compute comes from', () => {
  it.each(ALL)('%s: no extractor, nobody at it, or all is well', (f) => {
    const sim = new Sim({ seed: 5, factions: [f, foe(f)] }), ex = buildingFor(f, 'extractor'), first = computeAdvice(sim, 0)!;
    // The analyticals may only build there inside a field.
    expect(first.glow).toEqual(['build', `build-${buildingFor(f, f === 'analyticals' ? 'supply' : 'extractor').id}`]);
    expect(first.mark).not.toBeNull();
    const node = [...sim.resources.values()].filter((r) => r.res === 'compute').sort((a, b) => a.x + a.y - b.x - b.y)[0], b = sim.spawnBuilding(0, ex.id, node.tx, node.ty, true);
    b.node = node.id; node.extractor = b.id;
    const second = computeAdvice(sim, 0)!;
    expect(second.text).toContain(`右鍵點${ex.name}採集算力`);
    expect(second.go).toEqual({ workers: 2, page: false });
    sim.issue({ c: 'gather', player: 0, units: [[...sim.units.values()].find((u) => u.owner === 0)!.id], target: node.id });
    sim.step();
    expect(computeAdvice(sim, 0)).toBeNull();
  });
});
