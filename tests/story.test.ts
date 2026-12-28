import { afterAll, describe, expect, it, vi } from 'vitest';
import type { Choices } from '../src/campaign/progress';

/** The story in English: the same battles, tick for tick, and no word of Chinese on the way. */
const HAN = /[　-〿㐀-鿿＀-￯]/, GAPS = [3, 6, 4, 9, 5, 12, 3.5, 7];
const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : x instanceof Map ? [...x.values()].flatMap(strings) : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);

/** Loads the campaign anew in a language, and plays missions 2 to 6 by the plans of the other tests. */
async function play(lang: 'zh' | 'en') {
  vi.resetModules();
  vi.stubGlobal('location', { search: `?lang=${lang}` });
  const { missionOf } = await import('../src/campaign/missions'), { run } = await import('./campaignPlay'), plans = await import('./plans'), { Director } = await import('../src/campaign/director'), seen = new Set<string>();
  const todo = { shield: plans.shield(true), unmapped: plans.unmapped(4), confidence: plans.confidence(GAPS), axiom: plans.axioms(true), unsteady: plans.unsteady() };
  let choices: Choices = { report: 'honest', losses: 2, relay: true, rigs: 2 };
  const ends: unknown[] = [];
  for (const [id, plan] of Object.entries(todo)) {
    const { d, seconds, spoken } = run(missionOf(id)!, 'standard', (e, sim, h) => {
      const p = e.play;
      for (const s of strings([p.goals(), p.beacons(), p.gauge(), p.countdown(), p.levers?.() ?? [], p.names, e.reason])) seen.add(s);
      plan(e, sim, h);
    }, { choices });
    const e = d.play.debrief();
    spoken.forEach((s) => seen.add(s));
    strings([e.frames, e.choices, e.debts, d.play.goals()]).forEach((s) => seen.add(s));
    ends.push([id, d.outcome, seconds, d.sim.players.map((q) => q.stats), [...d.sim.units.values()].map((u) => [u.id, u.type, u.owner, u.x, u.y, u.hp])]);
    choices = { ...choices, ...e.outcome };
  }
  // What is said before and after, whatever was decided.
  for (const id of ['ideal', ...Object.keys(todo)]) {
    const m = missionOf(id)!, d = new Director(m, 'standard');
    strings([m.title, m.subtitle, m.victory, d.play.goals(), d.play.names, d.play.debrief()]).forEach((s) => seen.add(s));
    for (const c of [{}, { losses: 3, station: 'lost', anvil: false, dry: true, spared: false, report: 'partial' }] as Choices[]) strings([m.briefing(c).map(({ place, note, marks, lines }) => ({ place, note, marks, lines })), m.orders(c)]).forEach((s) => seen.add(s));
  }
  return { ends, seen: [...seen] };
}

describe('the story in English', () => {
  afterAll(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  it('is played like the Chinese one, and leaves neither Chinese nor open braces', async () => {
    const zh = await play('zh'), en = await play('en');
    expect(en.ends).toEqual(zh.ends);
    expect(zh.seen.some((s) => HAN.test(s))).toBe(true);
    expect(en.seen.length).toBeGreaterThan(300);
    expect(en.seen.filter((s) => HAN.test(s) || /[{}]/.test(s))).toEqual([]);
  }, 120_000);
  it('keeps to the voices, and to lines that can be read in time', async () => {
    vi.resetModules();
    vi.stubGlobal('location', { search: '?lang=en' });
    const { linesOf } = await import('./screenplay'), names = ['shield', 'unmapped', 'confidence', 'axioms', 'unsteady'], first = await import('../src/campaign/missions/ideal.script');
    const scripts = await Promise.all(names.map((n) => import(`../src/campaign/missions/${n}.script.ts`)));
    const battle = [...Object.values(first.SCENES).flat(), ...first.STORYLETS.flatMap((s) => s.lines), ...scripts.flatMap((s) => linesOf(s).battle)];
    const talk = [...first.BRIEFING.flatMap((f) => f.lines), ...first.CAMP.lines, ...Object.values(first.TOLL).flat(), ...first.QUESTION.lines, ...Object.values(first.ANSWERS).flatMap((a) => a.lines), ...scripts.flatMap((s) => linesOf(s).talk)], all = [...battle, ...talk];
    const of = (who: string): string[] => all.filter((l) => l.who === who).map((l) => l.text);
    expect(battle.filter((l) => l.text.length > 105).map((l) => l.text)).toEqual([]);
    expect(talk.filter((l) => l.text.length > 150).map((l) => l.text)).toEqual([]);
    expect(of('eos').filter((s) => !s.endsWith('?'))).toEqual([]);
    expect(of('null').filter((s) => /\?|sorry|apolog/i.test(s))).toEqual([]);
    expect(of('zhou').join().replace('Another homogeneous map', '')).not.toMatch(/steady.state|homogeneous|analytical|theory|formula/i);
    // The first "I" of the voice in the fog, and the only time it is certain, come at the very end.
    expect(of('mist').filter((s) => /\b(I|me|my|certain|probability)\b/.test(s))).toEqual(['The year Well 7 was sealed, 4 names went missing from the roster. I am the 5th.', 'This time, I am certain.']);
  });
});
