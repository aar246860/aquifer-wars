import { describe, expect, it } from 'vitest';
import { CAST } from '../src/campaign/cast';
import { Director, acts, alive, within } from '../src/campaign/director';
import { AXIOMS, PULSE } from '../src/campaign/missions/axioms';
import * as axiomsScript from '../src/campaign/missions/axioms.script';
import { CONFIDENCE, familiar } from '../src/campaign/missions/confidence';
import * as confidenceScript from '../src/campaign/missions/confidence.script';
import { SHIELD_MISSION } from '../src/campaign/missions/shield';
import * as shieldScript from '../src/campaign/missions/shield.script';
import { UNMAPPED } from '../src/campaign/missions/unmapped';
import * as unmappedScript from '../src/campaign/missions/unmapped.script';
import { UNSTEADY } from '../src/campaign/missions/unsteady';
import * as unsteadyScript from '../src/campaign/missions/unsteady.script';
import type { Choices } from '../src/campaign/progress';
import { missionOf } from '../src/campaign/missions';
import { Campaign } from '../src/campaign/session';
import { run } from './campaignPlay';
import { axioms, confidence, shield, unmapped, unsteady } from './plans';
import { linesOf, printed, screenplay, type Script } from './screenplay';

const SCRIPTS: [string, Script][] = [['shield', shieldScript], ['unmapped', unmappedScript], ['confidence', confidenceScript], ['axiom', axiomsScript], ['unsteady', unsteadyScript]];
const LEVELS = ['easy', 'standard'] as const;
const GAPS = [3, 6, 4, 9, 5, 12, 3.5, 7];

describe.each(SCRIPTS)('the words of %s', (id, script) => {
  const { battle, talk } = linesOf(script), all = [...battle, ...talk];
  it('are short: 24 characters in battle, 40 in the radio room', () => {
    expect(battle.filter((l) => [...l.text].length > 24).map((l) => l.text)).toEqual([]);
    expect(talk.filter((l) => [...l.text].length > 40).map((l) => l.text)).toEqual([]);
  });
  it('need neither dashes nor dots', () => expect(all.map((l) => l.text).join('\n') + Object.values(script.DEBTS ?? {}).join('\n')).not.toMatch(/—|…|\.\.\./));
  it('keep to the voices', () => {
    const of = (who: string): string[] => all.filter((l) => l.who === who).map((l) => l.text);
    expect(of('eos').filter((t) => !t.endsWith('？'))).toEqual([]);
    // One thing the foreman quotes: what was printed on the drawing.
    expect(of('zhou').join().replace('又是一張均質的圖', '')).not.toMatch(/穩態|均質|解析|理論|公式/);
    // Never sure of anything, and never a machine that reads out probabilities; only at the very end somebody speaks who is sure.
    expect(of('mist').filter((t) => /機率|信心 ?[\d.]|一定|確定/.test(t))).toEqual(id === 'unsteady' ? ['這一次，我確定。'] : []);
    expect(of('null').filter((t) => /？|抱歉|對不起/.test(t))).toEqual([]);
  });
  it('name the theory only after the well has shown it', () => {
    const text = all.map((l) => l.text).join('\n');
    if (id === 'shield') expect(text).not.toMatch(/延遲/);
    if (id === 'unmapped') expect(text).toMatch(/延遲理論/);
  });
  it('stand in the bible exactly as they are played', () => printed(id, screenplay(script)));
});

describe('mission 2', () => {
  it.each(LEVELS)('%s: straight on takes the corridor and loses the post', (level) => {
    const c = run(SHIELD_MISSION, level, shield(false), { choices: { report: 'honest' } });
    expect([c.d.outcome, c.d.play.debrief().outcome]).toEqual(['won', { station: 'lost' }]);
  });
  it.each(LEVELS)('%s: back to the west brings the readings home, and still wins', (level) => {
    const c = run(SHIELD_MISSION, level, shield(true), { choices: { report: 'honest' } });
    expect([c.d.outcome, c.d.play.debrief().outcome]).toEqual(['won', { station: 'saved' }]);
  });
  it('reads what the speaker was told: fewer troops, or an overseer', () => {
    const [honest, partial] = (['honest', 'partial'] as const).map((report) => new Director(SHIELD_MISSION, 'standard', false, { report }));
    expect(alive(partial.sim, 0, 'theis').length).toBeGreaterThan(alive(honest.sim, 0, 'theis').length);
    expect([...partial.play.names.values()].some((n) => n.name === '督戰官')).toBe(true);
  });
  it('the corridor sinks sooner the more we pump', () => {
    const at = (probes: number): number => {
      const d = new Director(SHIELD_MISSION, 'easy');
      const step = (): void => { d.sim.step(); d.observe(); d.skipShots(); d.update(1 / 24); };
      step();
      d.sim.destroyBuilding([...d.sim.buildings.values()].find((b) => b.type === 'tokenCache')!);
      alive(d.sim, 0, 'probe').forEach((u, i) => { if (i < probes) d.sim.issue({ c: 'gather', player: 0, units: [u.id], target: d.sim.wells[i].id }); });
      while (d.phase !== 'choice' && d.now < 200) step();
      return d.now;
    };
    expect(at(6)).toBeLessThan(at(0) - 15);
  });
});

describe('mission 3', () => {
  it.each(LEVELS)('%s: with the old wells lit everybody comes home', (level) => {
    const c = run(UNMAPPED, level, unmapped(4), { choices: { station: 'saved' } });
    expect([c.d.outcome, c.d.play.debrief().outcome]).toEqual(['won', { wells: 4, anvil: true }]);
  });
  it('without them it is not enough on standard', () => expect(run(UNMAPPED, 'standard', unmapped(0)).d.outcome).toBe('lost'));
  it('the water goes on falling after the pump has stopped', () => {
    const d = new Director(UNMAPPED, 'easy'), heads: Record<string, number[]> = {};
    d.sim.step(); d.observe();
    const car = d.sim.units.get([...d.play.names].find(([, n]) => n.name === '基準觀測車')![0])!, well = d.play.beacons().find((b) => b.kind === 'strike')!;
    car.x = well.x; car.y = well.y + 30;
    while (!d.turned && d.now < 60) { d.sim.step(); d.observe(); d.update(1 / 24); const g = d.play.gauge(); if (g) (heads[g.note!] ??= []).push(g.value); }
    const stopped = heads['已停抽'];
    expect(stopped[0] - stopped[stopped.length - 1]).toBeGreaterThan(12);
    expect(heads['回升'].at(-1)).toBeGreaterThan(heads['回升'][0]);
  });
  it('a lost post leaves two of the wells unmarked', () => {
    const marks = (station: Choices['station']): number => new Director(UNMAPPED, 'easy', false, { station }).play.beacons().length;
    const d = new Director(UNMAPPED, 'easy', false, { station: 'lost' });
    d.sim.step(); d.observe();
    expect([marks('saved') >= 0, d.play.beacons().filter((b) => b.kind === 'go').length]).toEqual([true, 2]);
  });
});

describe('mission 4', () => {
  it('knows an interval again', () => expect([familiar(5, [5.5]), familiar(5, [8, 3]), familiar(5, [])]).toEqual([true, false, false]));
  it.each(LEVELS)('%s: irregular pumping opens the core, and the town stays wet', (level) => {
    const c = run(CONFIDENCE, level, confidence(GAPS));
    expect([c.d.outcome, c.d.play.debrief().outcome]).toEqual(['won', { dry: false }]);
  });
  it('a rhythm is learned', () => {
    const c = run(CONFIDENCE, 'easy', confidence([5]), { limit: 200 });
    expect([c.d.turned, c.d.play.gauge()!.value > 85]).toEqual([false, true]);
  });
  it('the convoy joins whoever called it over the antenna in mission 1, for others it only stops', () => {
    const rams = (relay: boolean): number => alive(run(CONFIDENCE, 'easy', confidence(GAPS), { choices: { relay } }).d.sim, 0, 'mesh').length;
    expect([rams(true) > 0, rams(false)]).toEqual([true, 0]);
  });
});

describe('mission 5', () => {
  it.each(LEVELS)('%s: the pulse opens the arrays, and the colleague gets away', (level) => {
    const c = run(AXIOMS, level, axioms(true));
    expect([c.d.outcome, c.d.play.debrief().outcome]).toEqual(['won', { spared: true }]);
  });
  it('fire alone breaks none of them', () => expect(run(AXIOMS, 'easy', axioms(false), { limit: 260 }).d.play.goals()[0].live).toBe('0／3'));
  it('only a pulse that arrives right before the refill counts', () => {
    const open = (press: number): boolean => {
      const d = new Director(AXIOMS, 'standard', true), clock = (): number => Number(d.play.beacons()[0].label.match(/\d+$/)![0]);
      const car = d.sim.units.get([...d.play.names].find(([, n]) => n.name === '基準觀測車')![0])!, step = (): void => { d.sim.step(); d.observe(); d.skipShots(); d.update(1 / 24); };
      for (const u of alive(d.sim, 1)) d.sim.units.delete(u.id);
      while (d.now < 3) step();
      car.x = d.play.beacons()[0].x + 150; car.y = d.play.beacons()[0].y;
      step();
      while (clock() !== press) step();
      expect(d.play.levers!()[0].ready).toBe(true);
      d.play.levers!()[0].run();
      for (let i = 0; i < 24 * PULSE.delay + 2; i++) step();
      return d.play.beacons()[0].label.startsWith('護盾失效');
    };
    expect([open(9), open(5), open(4), open(2)]).toEqual([false, true, true, false]);
  });
  it('tells friend from foe', () => expect([new Director(AXIOMS, 'easy').play.alike, new Director(UNSTEADY, 'easy').play.alike]).toEqual([true, undefined]));
});

describe('mission 6', () => {
  it.each(LEVELS)('%s: three posts, three waves, and then all four at the well', (level) => {
    const c = run(UNSTEADY, level, unsteady());
    expect([c.d.outcome, c.d.play.goals().map((g) => g.state)]).toEqual(['won', ['done', 'done', 'done', 'done']]);
    expect(c.d.play.debrief().choices.map((q) => q.outcome)).toEqual([{ signed: true }]);
  });
  it('is lost without the core, and by whoever wants the well for themself', () => {
    expect(run(UNSTEADY, 'standard', unsteady(false)).d.reason).toMatch(/井壁/);
    expect(run(UNSTEADY, 'standard', unsteady(true, false)).d.reason).toMatch(/倒數歸零/);
  });
  it('brings the colleague whose car was spared', () => {
    const has = (spared: boolean): boolean => run(UNSTEADY, 'easy', unsteady(), { choices: { spared } }).spoken.some((t) => t.includes('基準二'));
    expect([has(true), has(false)]).toEqual([true, false]);
  });
});

describe('the whole campaign', () => {
  it('goes from one mission to the next, and each reads the ones before', () => {
    const c = new Campaign(), plans = { shield: shield(true), unmapped: unmapped(4), confidence: confidence(GAPS), axiom: axioms(true), unsteady: unsteady() };
    let choices: Choices = { report: 'honest', losses: 2, relay: true, rigs: 2 };
    for (const [id, plan] of Object.entries(plans)) {
      const { d } = run(missionOf(id)!, 'standard', plan, { choices });
      expect([id, d.outcome]).toEqual([id, 'won']);
      const e = d.play.debrief();
      choices = { ...choices, ...e.outcome, ...e.choices[0]?.outcome };
      for (const f of e.frames) for (const l of f.lines) expect(l.text).not.toMatch(/[{}]/);
    }
    expect(choices).toEqual({ report: 'honest', losses: 2, relay: true, rigs: 2, station: 'saved', wells: 4, anvil: true, dry: false, spared: true, signed: true });
    expect(c.screen).toBeDefined();
  });
  it('every briefing fits whatever was decided before', () => {
    for (const [, s] of SCRIPTS) for (const c of [{}, { losses: 3, station: 'lost', anvil: false, dry: true, spared: false, report: 'partial' } as Choices]) {
      const frames = [...acts(s.BRIEFING, c), ...acts(s.EVENING, c)];
      expect(frames.length).toBeGreaterThan(5);
      for (const f of frames) { expect(f.lines.every((l) => CAST[l.who] && !/[{}]/.test(l.text))).toBe(true); expect(new Set(f.lines.map((l) => l.who)).size).toBeLessThanOrEqual(4); }
    }
  });
  it('runs the same way every time', () => {
    const [a, b] = [0, 1].map(() => run(SHIELD_MISSION, 'standard', shield(true), { choices: { report: 'honest' } }));
    expect([a.seconds, a.trace, a.spoken]).toEqual([b.seconds, b.trace, b.spoken]);
  });
  it('can be picked up at every turning point', () => {
    for (const [id] of SCRIPTS) {
      const d = new Director(missionOf(id)!, 'standard', true);
      for (let i = 0; i < 24 * 12; i++) { d.sim.step(); d.observe(); d.skipShots(); d.update(1 / 24); }
      expect([id, d.turned, d.outcome]).toEqual([id, true, 'running']);
      expect(d.play.goals().length).toBeGreaterThan(1);
    }
    expect(within({ x: 0, y: 0 }, { x: 32, y: 0 }, 1)).toBe(true);
  });
});
