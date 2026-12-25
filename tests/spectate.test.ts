import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FactionId } from '../src/data';
import { Sim } from '../src/engine/sim';
import { Camera } from '../src/ui/camera';
import { matchReport } from '../src/ui/report';
import { FACTIONS, choose, parseSetup, type MapId } from '../src/ui/setup';
import { allSeeing, bothPlayers } from '../src/ui/spectate';

const setup = (faction: FactionId, opponent: FactionId, map: MapId = 'standard') => ({ faction, opponent, map, difficulty: 'standard' as const, spectate: true });

describe('address of a watched match', () => {
  it('opens the match of the example, whose sides are written in the singular', () => {
    expect(parseSetup('?mode=spectate&faction=analytical&opponent=numeric&map=standard')).toEqual({ setup: setup('analyticals', 'numerics'), seed: 0, direct: true, notes: [] });
    expect(parseSetup('?mode=spectate&faction=stochastic&opponent=agent&map=fault&seed=7')).toEqual({ setup: setup('stochastics', 'agents', 'fault'), seed: 7, direct: true, notes: [] });
  });
  it('without a side leads to the choice, and an unknown mode is said', () => {
    expect(parseSetup('?mode=spectate')).toMatchObject({ setup: { spectate: true }, direct: false, notes: [] });
    const r = parseSetup('?mode=toString&faction=numerics');
    expect(r.setup.spectate).toBeUndefined();
    expect(r.notes).toEqual(['網址指定的模式不存在，改為親自指揮']);
  });
  it('the mode stays when a side is changed, and the report leads back to the same match', () => {
    expect(choose(setup('analyticals', 'numerics'), { faction: 'numerics' })).toEqual(setup('numerics', 'analyticals'));
    const sim = new Sim({ seed: 5, factions: ['agents', 'numerics'], map: 'river' });
    sim.winner = 1;
    const text = matchReport(sim, 5, false, 'standard', true);
    expect(text).toContain('陣營 A：AI / SciML 派／陣營 B：數值解派');
    expect(text).toContain('結果：陣營 B 勝利');
    expect(text).not.toMatch(/我方|敵方|戰敗/);
    expect(parseSetup(/\?\S+/.exec(text)![0])).toEqual({ setup: setup('agents', 'numerics', 'river'), seed: 5, direct: true, notes: [] });
  });
});

describe('a match between two computers', () => {
  const recorded = readFileSync('balance/matches.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { map: MapId; seed: number; factions: [FactionId, FactionId]; winner: string; seconds: number; sides: { trained: number; lost: number; mined: number; damage: number }[] });
  // One short match on every map, all four sides among them.
  const chosen = (['standard', 'river', 'fault'] as const).map((map, i) => recorded.filter((m) => m.map === map && m.factions[0] === FACTIONS[i] && m.factions[1] === FACTIONS[3 - (i === 2 ? 3 : 0)]).sort((a, b) => a.seconds - b.seconds)[0]);
  it.each(chosen.map((m) => [`${m.factions.join(' : ')}, ${m.map}, seed ${m.seed}`, m] as const))('%s: looking on without fog changes nothing, and ends as in the 864 recorded matches', (_, m) => {
    const sim = new Sim({ seed: m.seed, factions: m.factions, map: m.map }), view = allSeeing(sim), bots = bothPlayers(setup(m.factions[0], m.factions[1], m.map), m.seed);
    let hidden = 0;
    while (sim.winner === null && sim.tick < 24 * 60 * 45) {
      for (const b of bots) b.update(sim);
      sim.step();
      // What the screen does, every tick: it looks everywhere.
      for (const u of view.units.values()) { if (!view.canSee(0, u)) throw new Error('hidden'); if (!sim.canSee(0, u)) hidden++; }
      for (const w of view.wells) if (view.knownHead(0, w) !== w.head || !view.fog[0].rectVisible(w.tx, w.ty, w.w, w.h)) throw new Error('hidden');
    }
    expect(hidden).toBeGreaterThan(0);
    expect(view.tick).toBe(sim.tick);
    expect({ winner: m.factions[sim.winner as 0 | 1], seconds: Math.round(sim.tick / 24), sides: sim.players.map(({ stats: s }) => [s.trained, s.unitsLost, s.mined, Math.round(s.damage)]) })
      .toEqual({ winner: m.winner, seconds: m.seconds, sides: m.sides.map((s) => [s.trained, s.lost, s.mined, s.damage]) });
  }, 120_000);
  it('the view without fog leaves alone what each side knows', () => {
    const sim = new Sim({ seed: 3, factions: ['analyticals', 'numerics'] }), before = sim.fog.map((f) => [...f.state]), foe = [...sim.buildings.values()].find((b) => b.owner === 1)!;
    const view = allSeeing(sim);
    expect([sim.canSee(0, foe), view.canSee(0, foe)]).toEqual([false, true]);
    expect(view.fog[0].state.every((s) => s === 2)).toBe(true);
    expect(view.fog[0].ghosts.size).toBe(0);
    expect(sim.fog.map((f) => [...f.state])).toEqual(before);
  });
});

describe('camera of whoever watches', () => {
  it('goes further out on an upright phone, never past the map, and comes back for a match that is played', () => {
    const c = new Camera();
    c.resize(390, 560, 3);
    expect(c.h).toBeLessThan(960);
    const played = c.furthest;
    c.furthest = 0.34;
    c.overview();
    expect(c.h).toBeCloseTo(1536, 6);
    expect(c.w).toBeLessThan(2048);
    c.furthest = played;
    c.resize(390, 560, 3);
    expect(c.zoom).toBeGreaterThanOrEqual(played);
  });
});
