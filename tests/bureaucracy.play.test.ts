import { describe, expect, it } from 'vitest';
import { ArcBook } from '../src/campaign/bureaucracy/book';
import type { ArcPlay } from '../src/campaign/bureaucracy/stage';
import { FRESH, Narrator, parseMemory, type Memory } from '../src/campaign/bureaucracy/narrator';
import { trace } from '../src/campaign/bureaucracy/optics';
import { STANDS } from '../src/campaign/bureaucracy/missions/boomerang';
import { alive } from '../src/campaign/director';
import { backbonePlan, boomerangPlan, exemptionPlan, levyPlan, memoryStore, playArc, type ArcPlan, type Played } from './arcPlay';

/** The four chapters, played by bots that give commands only: both routes on both levels, and what must not go wrong on the way. */
const memory = (r: Played) => r.arc.view().arc.memory, times = (r: Played, event: string): number => r.play.stage.chart.moves.filter((m) => m.event === event).length;
const clean = (r: Played): void => { for (const s of [...r.said, ...r.notices]) expect(s).not.toMatch(/[<>{}]|undefined|NaN/); };

for (const level of ['easy', 'standard'] as const) describe(`the two routes, ${level}`, () => {
  it('ending B: the post, the three recordings, the light sent back, the books opened', () => {
    const book = new ArcBook(memoryStore());
    const one = playArc('levy', level, levyPlan(true), { records: book });
    expect(one.d.outcome, one.d.reason).toBe('won');
    expect(memory(one).registry_access).toBe(true);
    const two = playArc('exemption', level, exemptionPlan(), { records: book });
    expect(two.d.outcome, two.d.reason).toBe('won');
    expect(memory(two)).toMatchObject({ audit_logs_collected: 3, registry_access: true });
    const three = playArc('boomerang', level, boomerangPlan(), { records: book });
    expect(three.d.outcome, three.d.reason).toBe('won');
    expect(memory(three)).toMatchObject({ audit_logs_collected: 3, boomerang_triggered: true });
    expect(three.notices.filter((n) => n.includes('[系統仲裁：既往不咎，異常已自動歸檔]'))).toHaveLength(1);
    const four = playArc('backbone', level, backbonePlan({ publish: true }), { records: book });
    expect(four.d.outcome, four.d.reason).toBe('won');
    expect(four.arc.view().arc.ending).toBe('b');
    expect(book.now.endings.b).toBe(true);
    [one, two, three, four].forEach(clean);
  }, 120000);
  it('ending A: everything is carried, nothing is proved', () => {
    const book = new ArcBook(memoryStore());
    for (const [id, plan] of [['levy', levyPlan(true)], ['exemption', exemptionPlan({ tap: false })], ['boomerang', boomerangPlan({ dodge: true })]] as const) { const r = playArc(id, level, plan, { records: book }); expect(r.d.outcome, `${id} ${r.d.reason}`).toBe('won'); clean(r); }
    expect(book.memory).toMatchObject({ audit_logs_collected: 0, boomerang_triggered: false });
    // Wants to publish, and cannot.
    const four = playArc('backbone', level, backbonePlan({ publish: true }), { records: book });
    expect(four.d.outcome, four.d.reason).toBe('won');
    expect(four.arc.view().arc.ending).toBe('a');
    clean(four);
  }, 120000);
  it('whoever does not answer loses, for the reason that is on the screen', () => {
    expect(playArc('boomerang', level, boomerangPlan({ bend: false })).d).toMatchObject({ outcome: 'lost', reason: '評語過多，認證駁回。' });
    expect(playArc('levy', level, levyPlan(false)).d).toMatchObject({ outcome: 'lost', reason: '供水評鑑低於紅線太久。' });
    expect(playArc('backbone', level, backbonePlan({ idle: true })).d).toMatchObject({ outcome: 'lost', reason: '全域承載低於紅線太久。' });
  }, 60000);
  it('the lever alone turns the light too', () => expect(memory(playArc('boomerang', level, boomerangPlan({ lever: true }))).boomerang_triggered).toBe(true), 60000);
});

/** A save on which the first three chapters are won, with this on record. */
const told = (m: Partial<Memory>): ArcBook => { const b = new ArcBook(memoryStore()); ['levy', 'exemption', 'boomerang'].forEach((id, i) => b.win(id, i, { ink: '', memory: { ...FRESH, ...m } })); return b; };
const V: ArcPlan = ({ play }) => { const l = play.levers!()[0]; if (l?.ready) l.run(); };
describe('what was done before counts', () => {
  const PROOF = { audit_logs_collected: 3, boomerang_triggered: true, registry_access: true };
  it('one key is not enough for the second ending', () => { for (const level of ['easy', 'standard'] as const) expect(playArc('backbone', level, V, { records: told(PROOF) }).d.outcome, level).toBe('lost'); }, 60000);
  it('good behaviour is worth something in chapter 3, and bad behaviour costs', () => {
    const cert = (n: number): [number, number] => { const { play } = playArc('boomerang', 'easy', () => undefined, { records: told({ overload_compliance: n }), limit: 1 }); return [Math.floor(play.gauge()!.value), play.stage.world.levy]; };
    expect([cert(0), cert(100)]).toEqual([[0, 20], [20, 15]]);
  }, 60000);
  it('whoever was treated well stays', () => {
    const left = (n: number): number => { let k = 0; playArc('backbone', 'easy', () => undefined, { records: told({ ally_trust: n }), limit: 40, each: (d) => { k = [...d.play.names.values()].filter((x) => x.name === '自願留守').length; } }); return k; };
    expect([0, 1, 3].map(left)).toEqual([0, 1, 3]);
  }, 60000);
  it('trust never falls below nothing, and stays there after loading', () => {
    const n = new Narrator({ ink: '', memory: { ...FRESH, ally_trust: 1 } });
    n.tell('m2_lend'); n.tell('m2_lend'); n.tell('m2_lend');
    expect(n.memory.ally_trust).toBe(0);
    expect(parseMemory(JSON.parse(JSON.stringify(n.memory))).ally_trust).toBe(0);
  });
});

describe('out of order', () => {
  it('chapter 3: every enemy first, the light afterwards', () => {
    const r = playArc('boomerang', 'easy', boomerangPlan({ after: 70 }), { each: (d) => { if (d.now > 30 && d.now < 70) for (const u of alive(d.sim, 1)) u.hp = 0.01; } });
    expect(r.d.outcome, r.d.reason).toBe('won');
    expect(memory(r).boomerang_triggered).toBe(true);
    expect([times(r, 'EXPOSED'), times(r, 'CERTIFIED')]).toEqual([1, 1]);
  }, 60000);
  it('chapter 3: the light meets the first tower whatever it is meant for, no single tower reaches the station, and either relay does', () => {
    playArc('boomerang', 'easy', () => undefined, { limit: 0.1, each: (d) => {
      const all = [...d.sim.buildings.values()], b = all.find((q) => q.type === 'thmFoundry')!, seven = { x: b.x, y: b.y, half: 48 }, from = { x: 34 * 32, y: 9 * 32 }, first = (aim: { x: number; y: number }) => ({ id: 1, ...STANDS[0], aim });
      const goals = [all.find((q) => q.type === 'axiom')!, all.find((q) => q.type === 'darcy')!, all.find((q) => q.type === 'boundary' && q.tx === 13 && q.ty === 12)!];
      for (const goal of goals) {
        expect(trace(d.sim, from, goal, [], seven).end).toBe('target');
        for (const i of [1, 2]) expect(trace(d.sim, from, goal, [first(STANDS[i]), { id: 2, ...STANDS[i], aim: seven }], seven)).toMatchObject({ end: 'seven', over: [1, 2] });
        for (let a = 0; a < 360; a++) expect(trace(d.sim, from, goal, [first({ x: STANDS[0].x + 500 * Math.cos((a * Math.PI) / 180), y: STANDS[0].y + 500 * Math.sin((a * Math.PI) / 180) })], seven).end).not.toBe('seven');
      }
    } });
  });
  it('chapter 2: the car is lost twice, on the way and at work, and another one finishes', () => {
    let lost = 0;
    const r = playArc('exemption', 'easy', exemptionPlan(), { each: (d) => {
      const car = [...d.sim.units.values()].find((u) => u.type === 'mirror' && u.owner === 0 && !u.dead), rec = (d.play as ArcPlay).stage.chart.in('running.tap.recording');
      if (car && ((lost === 0 && d.now > 12) || (lost === 1 && rec))) { car.hp = 0; car.dead = true; d.sim.units.delete(car.id); lost++; }
    } });
    expect(lost).toBe(2);
    expect(r.d.outcome, r.d.reason).toBe('won');
    expect(memory(r).audit_logs_collected).toBeGreaterThanOrEqual(1);
  }, 60000);
  it('chapter 4: the station that nobody may touch carries nothing until the books are open', () => {
    const book = new ArcBook(memoryStore()), loads = new Set<string>();
    book.win('boomerang', 2, { ink: '', memory: { ...book.memory, boomerang_triggered: true, audit_logs_collected: 3 } });
    const r = playArc('backbone', 'easy', backbonePlan({ publish: true }), { records: book, each: (d) => { const s = (d.play as ArcPlay).stage; if (d.outcome === 'running') loads.add(`${s.chart.in('running.story.recast')} ${(d.play as ArcPlay).board().rows.find((x) => x.id === 'seven')!.value}`); } });
    expect(r.arc.view().arc.ending).toBe('b');
    expect([...loads].filter((l) => l.startsWith('false'))).toEqual(['false 0']);
    expect([...loads].some((l) => l.startsWith('true') && !l.endsWith(' 0'))).toBe(true);
  }, 60000);
});

it('the same orders give the same battle', () => {
  const [a, b] = [1, 2].map(() => playArc('boomerang', 'standard', boomerangPlan()));
  expect([a.seconds, a.trace, a.said, a.notices, a.play.stage.chart.moves]).toEqual([b.seconds, b.trace, b.said, b.notices, b.play.stage.chart.moves]);
}, 60000);
