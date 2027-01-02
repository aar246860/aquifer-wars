import { describe, expect, it } from 'vitest';
import { createAi } from '../src/ai';
import { REBUILD, TURBO } from '../src/data/ruleset';
import { TICK_RATE, TILE } from '../src/engine/constants';
import { beyond } from '../src/engine/ruleset';
import { Sim, type SimOptions } from '../src/engine/sim';
import type { PlayerId } from '../src/engine/types';
import { slotsOf } from '../src/render/sideMarks';
import { matchReport } from '../src/ui/report';
import { DEFAULT_SETUP, DIFFICULTIES, FACTIONS, PRESETS, applyPreset, choose, difficultyText, digest, lineup, parseSetup, presetOf, rulesOf, type PresetId } from '../src/ui/setup';

const ALL = ['analyticals', 'numerics', 'agents', 'stochastics'] as const;
const play = (o: SimOptions, seconds: number, each?: (sim: Sim) => void): Sim => {
  const sim = new Sim(o), ais = sim.players.map((p) => createAi(p.faction, p.id, 900 + p.id));
  while (sim.tick < seconds * TICK_RATE && sim.winner === null) { for (const ai of ais) ai.update(sim); sim.step(); each?.(sim); }
  return sim;
};

describe('setup of the longer matches', () => {
  it('a standard match gives the simulation no rules at all', () => {
    expect(rulesOf(DEFAULT_SETUP)).toBeUndefined();
    expect(presetOf(DEFAULT_SETUP)).toBe('standard');
    expect(new Sim({ seed: 1 }).rules).toBeNull();
  });

  it('every preset is recognised again, keeps the school and the difficulty, and goes back to the standard without a trace', () => {
    const own = choose(DEFAULT_SETUP, { faction: 'agents', difficulty: 'easy' });
    for (const id of Object.keys(PRESETS) as PresetId[]) {
      const s = applyPreset(own, id);
      expect(presetOf(s)).toBe(id);
      expect(s).toMatchObject({ faction: 'agents', difficulty: 'easy' });
      expect(s.map === 'basin').toBe(!!s.format);
      expect(applyPreset(s, 'standard')).toEqual(own);
    }
  });

  it('four players are always four schools, whatever is chosen', () => {
    for (const faction of FACTIONS) for (const ally of FACTIONS) for (const format of ['teams', 'ffa'] as const) {
      if (ally === faction) continue;
      const s = choose(choose(DEFAULT_SETUP, { faction }), { format, ally }), all = lineup(s);
      expect(new Set(all).size).toBe(4);
      expect(all[0]).toBe(faction);
      if (format === 'teams') expect(all[3]).toBe(ally); else expect(s.ally).toBeUndefined();
    }
  });

  it('map, number of players and watching follow each other', () => {
    expect(choose(DEFAULT_SETUP, { map: 'basin' })).toMatchObject({ format: 'teams', map: 'basin' });
    const ffa = choose(DEFAULT_SETUP, { format: 'ffa' });
    expect(choose(ffa, { map: 'river' })).toEqual({ ...DEFAULT_SETUP, map: 'river' });
    expect(choose(ffa, { format: undefined })).toEqual(DEFAULT_SETUP);
    expect(choose(ffa, { spectate: true })).toEqual({ ...DEFAULT_SETUP, spectate: true });
    expect(choose(DEFAULT_SETUP, { turbo: true }).branches).toBe(true);
  });

  it('reads them from the address and writes them into the report', () => {
    const { setup, notes } = parseSetup('?faction=agents&format=teams&ally=numerics&ceasefire=8&turbo=1');
    expect(notes).toEqual([]);
    expect(setup).toMatchObject({ faction: 'agents', ally: 'numerics', format: 'teams', map: 'basin', ceasefire: 480, turbo: true });
    const sim = new Sim({ seed: 3, factions: lineup(setup), map: setup.map, branches: setup.branches, rules: rulesOf(setup) });
    sim.winner = 3;
    const text = matchReport(sim, 3, false);
    for (const q of ['format=teams', 'ally=numerics', 'ceasefire=8', 'turbo=1', '2 對 2', '8 分鐘']) expect(text).toContain(q);
    expect(parseSetup('?faction=agents&format=five').notes).toHaveLength(1);
    expect(parseSetup('?faction=agents&ceasefire=6').notes).toHaveLength(1);
    expect(parseSetup('?faction=agents&format=ffa&map=river').notes).toHaveLength(1);
  });
});

describe('what the setup says', () => {
  it('names the opponents, the extras, and when the first attack comes', () => {
    const teams = digest(parseSetup('?faction=analyticals&format=teams&ally=agents&ceasefire=5&turbo=1').setup);
    for (const q of ['2 對 2', '對手：', '停火 5 分鐘', '超頻']) expect(teams.says).toContain(q);
    expect(teams.rules.join()).toContain('45 秒');
    expect(teams.rules.join()).toContain('44');
    expect(difficultyText(DEFAULT_SETUP, 'standard')).toBe(DIFFICULTIES.standard.text);
    expect(difficultyText({ ...DEFAULT_SETUP, turbo: true }, 'standard')).toContain('2.5');
    expect(difficultyText({ ...DEFAULT_SETUP, turbo: true }, 'easy')).toContain('5');
    expect(difficultyText({ ...DEFAULT_SETUP, ceasefire: 300 }, 'standard')).toContain('停火結束');
  });
});

describe('geological ceasefire', () => {
  it.each([['a duel', { seed: 11, factions: ['numerics', 'stochastics'], branches: true, rules: { ceasefire: 60 } }], ['four players', { seed: 12, factions: [...ALL], map: 'basin', branches: true, rules: { ceasefire: 60, bandwidth: 44 } }]] as [string, SimOptions][])('in %s nobody crosses and nobody is hurt until it ends', (_, o) => {
    let crossed = 0, over = 0;
    const sim = play(o, 75, (s) => {
      if (s.truce) { for (const u of s.units.values()) if (beyond(s, u.owner, u.x, u.y)) crossed++; for (const p of s.players) expect(p.stats.damage).toBe(0); }
      for (const ev of s.events) if (ev.e === 'truce') over++;
    });
    expect(crossed).toBe(0);
    expect(over).toBe(1);
    expect(sim.truce).toBeNull();
  });

  it('turns an order across the barrier down and says why', () => {
    const sim = new Sim({ seed: 5, rules: { ceasefire: 300 } }), u = [...sim.units.values()].find((x) => x.owner === 0)!;
    sim.issue({ c: 'move', player: 0, units: [u.id], x: (sim.layout.w - 4) * TILE, y: (sim.layout.h - 4) * TILE });
    sim.step();
    expect(sim.events.some((e) => e.e === 'notice' && e.code === 'waits')).toBe(true);
    for (let i = 0; i < 60 * TICK_RATE; i++) sim.step();
    expect(beyond(sim, 0, u.x, u.y)).toBe(false);
  });

  it('whoever was sent across waits at the barrier and sets out when it falls, unless told otherwise', () => {
    const sim = new Sim({ seed: 5, rules: { ceasefire: 40 } }), [u, v] = [...sim.units.values()].filter((x) => x.owner === 0), goal = { x: (sim.layout.w - 12) * TILE, y: (sim.layout.h / 2) * TILE };
    sim.issue({ c: 'move', player: 0, units: [u.id, v.id], ...goal });
    sim.step();
    sim.issue({ c: 'stop', player: 0, units: [v.id] });
    for (let i = 0; i < 39 * TICK_RATE; i++) sim.step();
    expect(sim.truce).not.toBeNull();
    expect(u.orders).toHaveLength(0);
    for (let i = 0; i < 2 * TICK_RATE; i++) sim.step();
    expect(sim.truce).toBeNull();
    expect(u.orders[0]).toMatchObject({ t: 'move', ...goal });
    expect(v.orders).toHaveLength(0);
  });

  it('lasting effects of a stage do not reach through the barrier', () => {
    const sim = new Sim({ seed: 5, factions: ['stochastics', 'numerics'], branches: true, rules: { ceasefire: 300 } }), middle = (sim.layout.w / 2) * TILE;
    sim.traits!.stages[0].branch = 'kriging';
    const at = { x: middle - TILE, y: 20 * TILE, owner: 0 } as Parameters<NonNullable<Sim['traits']>['inside']>[0];
    expect(sim.traits!.inside(at, middle - 2 * TILE, 20 * TILE)).toBe(true);
    expect(sim.traits!.inside(at, middle + TILE, 20 * TILE)).toBe(false);
    sim.truce = null;
    expect(sim.traits!.inside(at, middle + TILE, 20 * TILE)).toBe(true);
  });

  it('a long one gives more bandwidth, and the army is not full long before the end', () => {
    expect(rulesOf({ ...DEFAULT_SETUP, ceasefire: 480 })!.bandwidth).toBe(76);
    expect(rulesOf({ ...DEFAULT_SETUP, ceasefire: 300 })!.bandwidth).toBeUndefined();
  });
});

describe('full-tech turbo', () => {
  it('fills the account, unlocks everything, and keeps the limit of the army', () => {
    const usual = new Sim({ seed: 1, branches: true }), sim = new Sim({ seed: 1, branches: true, rules: { turbo: true } });
    expect(sim.players[0].data).toBeGreaterThanOrEqual(TURBO.data);
    expect(sim.maxBandwidth).toBe(usual.maxBandwidth);
    expect(usual.rush.train).toBe(1);
    expect(sim.rush.train).toBe(TURBO.train);
  });
});

describe('four players on the basin', () => {
  it('has the same ground for everybody and about 1.6 times the area', () => {
    const sim = new Sim({ seed: 1, factions: [...ALL], map: 'basin' }), { w, h, starts } = sim.layout;
    expect((w * h) / (64 * 48)).toBeGreaterThanOrEqual(1.5);
    expect((w * h) / (64 * 48)).toBeLessThanOrEqual(1.8);
    expect(starts).toHaveLength(4);
    // Turned by half a circle, the wells lie on wells.
    const key = (x: number, y: number): string => `${Math.round(x)},${Math.round(y)}`, at = new Set([...sim.resources.values()].map((r) => key(r.x, r.y)));
    for (const r of sim.resources.values()) expect(at.has(key(w * TILE - r.x, h * TILE - r.y))).toBe(true);
  });

  it('allies share what they see, cannot hurt each other, and get a mark of their own', () => {
    const sim = new Sim({ seed: 2, factions: [...ALL], map: 'basin', rules: { teams: [0, 1, 1, 0], bandwidth: 44 } });
    sim.step();
    expect(sim.foes(0, 3)).toBe(false);
    expect(sim.foes(0, 1) && sim.foes(0, 2)).toBe(true);
    expect([...sim.units.values()].filter((u) => u.owner === 3).every((u) => sim.canSee(0, u))).toBe(true);
    expect(slotsOf(sim, 0)).toEqual([0, 1, 3, 2]);
    const ffa = new Sim({ seed: 2, factions: [...ALL], map: 'basin', rules: { bandwidth: 44 } });
    expect(new Set(slotsOf(ffa, 0)).size).toBe(4);
    expect(slotsOf(ffa, 0)).not.toContain(2);
  });

  it('goes on when somebody falls, and ends with the last side', () => {
    const sim = new Sim({ seed: 4, factions: [...ALL], map: 'basin', rules: { bandwidth: 44 } }), ais = sim.players.map((p) => createAi(p.faction, p.id, p.id));
    const run = (s: number): void => { for (let i = 0; i < s * TICK_RATE && sim.winner === null; i++) { for (const ai of ais) ai.update(sim); sim.step(); } };
    run(5);
    sim.issue({ c: 'resign', player: 2 }); run(10);
    expect(sim.players[2].out).toBeDefined();
    expect(sim.winner).toBeNull();
    expect([...sim.buildings.values(), ...sim.units.values()].some((e) => e.owner === 2)).toBe(false);
    sim.issue({ c: 'resign', player: 1 }); run(10);
    expect(sim.winner).toBeNull();
    sim.issue({ c: 'resign', player: 3 }); run(2);
    expect(sim.winner).toBe(0);
  });

  it('a building site is no hall, and whoever has workers gets time for a new one', () => {
    const sim = new Sim({ seed: 4, factions: [...ALL], map: 'basin', rules: { bandwidth: 44 } }), hall = [...sim.buildings.values()].find((b) => b.owner === 1)!, steps = (s: number): void => { for (let i = 0; i < s * TICK_RATE; i++) sim.step(); };
    // Somebody else keeps the match from ending; the hall of player 1 turns into a mere site.
    hall.done = false;
    sim.step();
    expect(sim.players[1].rebuild).toBe(sim.tick - 1 + REBUILD * TICK_RATE + 1);
    expect(sim.events.some((e) => e.e === 'homeless' && e.owner === 1 && e.until !== null)).toBe(true);
    steps(10);
    expect(sim.players[1].out).toBeUndefined();
    hall.done = true;
    sim.step();
    expect(sim.players[1].rebuild).toBeUndefined();
    hall.done = false;
    steps(REBUILD + 1);
    expect(sim.players[1].out).toBeDefined();
    expect(sim.winner).toBeNull();
    // Without workers nobody waits.
    for (const u of sim.units.values()) if (u.owner === 2) u.dead = true;
    for (const b of sim.buildings.values()) if (b.owner === 2) b.done = false;
    steps(1);
    expect(sim.players[2].out).toBeDefined();
  });

  it('a call to the ally is answered, and brings the army when there is one', () => {
    const sim = new Sim({ seed: 8, factions: [...ALL], map: 'basin', branches: true, rules: { turbo: true, teams: [0, 1, 1, 0], bandwidth: 44 } }), ais = [1, 2, 3].map((p) => createAi(ALL[p], p as PlayerId, p));
    const answers: boolean[] = [], run = (s: number): void => { for (let i = 0; i < s * TICK_RATE; i++) { for (const ai of ais) ai.update(sim); sim.step(); for (const e of sim.events) if (e.e === 'answer') { expect(e.owner).toBe(3); answers.push(e.yes); } } };
    const at = { x: 20 * TILE, y: 30 * TILE };
    run(2);
    sim.issue({ c: 'call', player: 0, ...at }); run(1);
    expect(answers).toEqual([false]);
    run(85);
    sim.issue({ c: 'call', player: 0, ...at }); run(1);
    expect(answers).toEqual([false, true]);
    expect([...sim.units.values()].filter((u) => u.owner === 3 && u.orders.some((o) => o.t === 'amove')).length).toBeGreaterThan(3);
  });

  it('no two computers think in the same tick', () => {
    const sim = new Sim({ seed: 6, factions: [...ALL], map: 'basin', rules: { turbo: true, bandwidth: 44 }, branches: true }), ais = sim.players.map((p) => createAi(p.faction, p.id, p.id));
    let most = 0;
    for (let i = 0; i < 90 * TICK_RATE; i++) {
      let busy = 0;
      for (const ai of ais) { const before = (sim as unknown as { queue?: unknown[] }).queue?.length ?? 0; ai.update(sim); if (((sim as unknown as { queue?: unknown[] }).queue?.length ?? 0) > before) busy++; }
      most = Math.max(most, busy);
      sim.step();
    }
    expect(most).toBeLessThanOrEqual(1);
  });

  it('plays the same match twice', () => {
    const o: SimOptions = { seed: 9, factions: [...ALL], map: 'basin', branches: true, rules: { turbo: true, teams: [0, 1, 1, 0], bandwidth: 44 } };
    expect(play(o, 120).fingerprint()).toBe(play(o, 120).fingerprint());
  });
});
