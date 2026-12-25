import { SHIELD, UNITS } from '../src/data';
import { describe, expect, it } from 'vitest';
import { Sim } from '../src/engine/sim';
import { VERSION, matchReport } from '../src/ui/report';
import { FACTIONS, MAPS, choose, parseSetup } from '../src/ui/setup';

describe('match setup from the address', () => {
  it('without parameters shows the menu with the defaults', () => {
    expect(parseSetup('')).toEqual({ setup: { faction: 'analyticals', opponent: 'numerics', map: 'standard', difficulty: 'standard' }, seed: 0, direct: false, notes: [] });
  });

  it('starts directly with a valid faction and picks a sensible opponent', () => {
    expect(parseSetup('?faction=numerics&seed=42')).toEqual({ setup: { faction: 'numerics', opponent: 'analyticals', map: 'standard', difficulty: 'standard' }, seed: 42, direct: true, notes: [] });
    expect(parseSetup('?faction=agents').setup.opponent).toBe('numerics');
    expect(parseSetup('?faction=stochastics').setup.opponent).toBe('numerics');
  });

  it('accepts every pairing of two different factions', () => {
    let n = 0;
    for (const a of FACTIONS) for (const b of FACTIONS) {
      if (a === b) continue;
      n++;
      expect(parseSetup(`?faction=${a}&opponent=${b}&map=standard`)).toMatchObject({ setup: { faction: a, opponent: b }, direct: true, notes: [] });
    }
    expect(n).toBe(12);
  });

  it.each([
    ['?faction=wizards', false, '陣營不存在'],
    ['?faction=agents&opponent=agents', true, '不能同派'],
    ['?faction=agents&opponent=toString', true, '對手不存在'],
    ['?faction=numerics&map=lake', true, '地圖不存在'],
    ['?faction=numerics&map=__proto__', true, '地圖不存在'],
    ['?faction=numerics&difficulty=toString', true, '難度不存在'],
    ['?faction=numerics&seed=-3', true, '種子無效'],
    ['?faction=numerics&seed=1e99', true, '種子無效'],
  ])('%s falls back and says so', (query, direct, text) => {
    const r = parseSetup(query);
    expect(r.direct).toBe(direct);
    expect(r.notes).toHaveLength(1);
    expect(r.notes[0]).toContain(text);
    expect(r.setup.opponent).not.toBe(r.setup.faction);
    expect(Object.keys(MAPS)).toContain(r.setup.map);
    expect(r.seed).toBe(0);
  });

  it.each(['standard', 'river', 'fault'] as const)('opens the map %s from the address', (map) => {
    expect(parseSetup(`?faction=numerics&map=${map}&seed=42`)).toEqual({ setup: { faction: 'numerics', opponent: 'analyticals', map, difficulty: 'standard' }, seed: 42, direct: true, notes: [] });
  });

  it('never leaves both sides with the same faction in the menu', () => {
    for (const a of FACTIONS) for (const b of FACTIONS) {
      const s = choose({ faction: a, opponent: a === 'agents' ? 'numerics' : 'agents', map: 'standard', difficulty: 'standard' }, { faction: b });
      expect(s.faction).toBe(b);
      expect(s.opponent).not.toBe(b);
    }
    // A choice that is still possible stays.
    expect(choose({ faction: 'analyticals', opponent: 'agents', map: 'standard', difficulty: 'standard' }, { faction: 'numerics' }).opponent).toBe('agents');
  });
});

describe('match report', () => {
  it('names version, sides, map, result and figures, and its address leads back to the same setup', () => {
    const sim = new Sim({ seed: 987654321, factions: ['agents', 'analyticals'], map: 'river' });
    Object.assign(sim.players[0].stats, { unitsKilled: 7, damage: 1234.6 });
    sim.tick = 24 * 754;
    const running = matchReport(sim, 987654321, false);
    for (const part of [VERSION, 'AI / SciML 派', '理論解析解派', '進行中，歷時 12:34', '擊毀單位：7／0', '造成傷害：1235／0']) expect(running).toContain(part);
    const link = /\?\S+/.exec(running)![0];
    expect(parseSetup(link)).toEqual({ setup: { faction: 'agents', opponent: 'analyticals', map: 'river', difficulty: 'standard' }, seed: 987654321, direct: true, notes: [] });
    for (const [winner, text] of [[0, '勝利'], [1, '戰敗'], ['draw', '同歸於盡']] as const) { sim.winner = winner; expect(matchReport(sim, 1, false)).toContain(`結果：${text}`); }
    expect(matchReport(sim, 1, true)).not.toContain('seed=');
  });

  it('names the difficulty, and an easy match leads back to an easy match', () => {
    const sim = new Sim({ seed: 5, factions: ['agents', 'analyticals'], map: 'river' }), easy = matchReport(sim, 5, false, 'easy');
    expect(easy).toContain('電腦：理論解析解派（簡單）');
    expect(parseSetup(/\?\S+/.exec(easy)![0]).setup.difficulty).toBe('easy');
    expect(matchReport(sim, 5, false)).toContain('（標準）');
    expect(matchReport(sim, 5, true)).not.toContain('（標準）');
  });

  it('menu and unit card name the numbers the rules use', () => {
    const share = (x: number): string => `${Math.round(x * 100)}%`;
    expect(MAPS.fault.text).toContain(share(SHIELD.faultFactor));
    const { blurb, splashTaken, weapon } = UNITS.swarm;
    expect(blurb).toContain(`受濺射傷害 -${share(1 - splashTaken!)}`);
    expect(blurb).toContain(`解析派護盾傷害 -${share(1 - weapon.shieldBonus!.factor)}`);
  });
});
