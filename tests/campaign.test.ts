import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAST, faceOf, type Line } from '../src/campaign/cast';
import { Director, alive } from '../src/campaign/director';
import { MISSIONS, missionOf } from '../src/campaign/missions';
import { GRACE, IDEAL, START_HEAD } from '../src/campaign/missions/ideal';
import { ANSWERS, BRIEFING, CAMP, DEBTS, QUESTION, RED_LINE, SCENES, STORYLETS, TOLL } from '../src/campaign/missions/ideal.script';
import { ProgressBook, parseProgress } from '../src/campaign/progress';
import { Radio, filled, secondsFor } from '../src/campaign/radio';
import { Campaign } from '../src/campaign/session';
import { BREATH, Storylets, atLeast, atMost } from '../src/campaign/storylets';
import { voiced } from '../src/comms/speech';
import { play } from './campaignBot';
import { printed } from './screenplay';

const say = (who: Line['who'], text: string): Line => ({ who, text });
/** A store in memory, as the browser has it. */
const box = (text: string | null = null) => ({ text, getItem() { return this.text; }, setItem(_: string, v: string) { this.text = v; }, removeItem() { this.text = null; } });

describe('storylets', () => {
  const rules = new Storylets([
    { id: 'any', when: { event: 'second' }, lines: [say('lin', 'a')], every: 10 },
    { id: 'low', when: { event: 'second', head: atMost(50) }, lines: [say('lin', 'b')] },
    { id: 'lowBusy', when: { event: 'second', head: atMost(50), pumps: atLeast(3) }, lines: [say('zhou', 'c')] },
  ]);
  it('the rule that knows most about the moment speaks, each at its own pace', () => {
    const now = { event: 'second', head: 44, pumps: 5 };
    expect(rules.match(now, 0)?.id).toBe('lowBusy');
    rules.say(rules.match(now, 0)!, 0);
    expect(rules.match(now, BREATH - 1)).toBeNull();
    expect(rules.match(now, BREATH)?.id).toBe('low');
    rules.say(rules.match(now, BREATH)!, BREATH);
    expect(rules.match(now, 20)?.id).toBe('any');
    rules.say(rules.match(now, 20)!, 20);
    expect(rules.match(now, 29)).toBeNull();
    expect(rules.match(now, 30)?.id).toBe('any');
    expect(rules.match({ event: 'wall' }, 99)).toBeNull();
  });
});

describe('radio', () => {
  it('says one line after another, and drops them when somebody cuts in', () => {
    const r = new Radio();
    r.say([say('lin', '一'), say('zhou', '二')]);
    expect(r.onAir?.line.text).toBe('一');
    r.update(secondsFor('一'));
    expect(r.onAir?.line.text).toBe('二');
    const n = r.onAir!.n;
    r.say([say('eos', '三')], true);
    expect([r.onAir?.line.text, r.onAir!.n > n]).toEqual(['三', true]);
    r.next();
    expect(r.busy).toBe(false);
  });
  it('puts figures in and leaves unknown names alone', () => expect(filled('{lowest} 到 {x}', { lowest: 44 })).toBe('44 到 {x}'));
});

describe('progress', () => {
  it('survives a reload and keeps the choices apart', () => {
    const store = box(), book = new ProgressBook(store);
    book.turn('ideal'); book.win('ideal', { losses: 4, relay: true, rigs: 1 }); book.win('ideal', { report: 'partial' }); book.setLevel('easy');
    expect(new ProgressBook(store).now).toEqual({ won: ['ideal'], turned: ['ideal'], level: 'easy', choices: { losses: 4, relay: true, rigs: 1, report: 'partial' } });
  });
  it.each([null, '', '{', '[]', '7', '{"won":7,"choices":{"losses":"x","report":"yes"}}'])('reads %s as a fresh start', (text) => {
    expect(parseProgress(text)).toEqual({ won: [], turned: [], level: 'standard', choices: {} });
  });
  it('goes on when nothing can be stored', () => {
    const no = (): never => { throw new Error('full'); }, book = new ProgressBook({ getItem: no, setItem: no, removeItem: no });
    book.win('ideal', {});
    expect(book.now.won).toEqual(['ideal']);
  });
});

const inBattle = [...Object.values(SCENES).flat(), ...STORYLETS.flatMap((s) => s.lines)] as Line[];
const inTalk = [...BRIEFING.flatMap((f) => f.lines), ...CAMP.lines, ...Object.values(TOLL).flat(), ...QUESTION.lines, ...Object.values(ANSWERS).flatMap((a) => a.lines)] as Line[];

/** The script as a screenplay, for the bible. */
function screenplay(): string {
  const lines = (ls: readonly Line[]): string => ls.map((l) => `- **${CAST[l.who].name}**：${l.text}`).join('\n');
  const when: Record<string, string> = {
    opening: '開場，基地上空', march: '第五名尖兵走出達西定律門', downward: '尖兵第一次看清楚鑽塔', pressure: '第一座塔的結構剩不到 62%', first: '塔倒了。地面下陷，水位開始往下掉',
    turn: '劇情反轉。戰鬥暫停，鏡頭轉到水位最低的井', charge: '鏡頭轉到還沒倒的塔', relayBegin: '觀測車開到倒掉的塔旁邊', relayHalf: '停留時間過了一半', relayDone: '停滿 45 秒，車隊掉頭離開',
    rigLost: '失去一座回灌塔', anvil: '時間到，沒有人叫車隊停下來。鐵砧號開到兩邊中間', handover: '時間到，車隊早就停了。鐵砧號開到塔旁邊', calm: '接著，雙方停火', signal: '頻道出現無署名訊號', lostCar: '失敗：觀測車被擊毀', lostWater: '失敗：水位太低', lostRigs: '失敗：兩座塔都倒了',
  };
  const cond = (c: unknown): string => (Array.isArray(c) ? (c[0] === -Infinity ? `≤${c[1]}` : c[1] === Infinity ? `≥${c[0]}` : `${c[0]} 到 ${c[1]}`) : String(c));
  return [
    '### 簡報', ...BRIEFING.map((f, i) => `〔第 ${i + 1} 格。${f.place}${f.note ? `，${f.note}` : ''}〕\n\n${lines(f.lines)}`),
    '### 戰場', ...Object.entries(SCENES).map(([k, ls]) => `〔${when[k]}〕\n\n${lines(ls)}`),
    '### 局內插話', '| 觸發條件 | 台詞 |\n|---|---|\n' + STORYLETS.map((s) => `| ${Object.entries(s.when).map(([k, c]) => `\`${k}\` ${cond(c)}`).join('、')} | ${s.lines.map((l) => `${CAST[l.who].name}：${l.text}`).join('<br>')} |`).join('\n'),
    '### 戰後', `〔${CAMP.place}〕\n\n${lines(CAMP.lines)}`, `〔工班沒有傷亡〕\n\n${lines(TOLL.none)}`, `〔傷亡 9 人以內〕\n\n${lines(TOLL.some)}`, `〔傷亡超過 9 人〕\n\n${lines(TOLL.many)}`,
    `〔${QUESTION.place}〕\n\n${lines(QUESTION.lines)}`, ...Object.values(ANSWERS).map((a) => `〔玩家選「${a.label}」〕\n\n${lines(a.lines)}`),
    '### 未結事項', Object.values(DEBTS).map((t) => `- ${t}`).join('\n'),
  ].join('\n\n');
}

describe('the words of mission 1', () => {
  it('are short: 24 characters in battle, 40 in the radio room', () => {
    expect(inBattle.filter((l) => [...l.text].length > 24).map((l) => l.text)).toEqual([]);
    expect(inTalk.filter((l) => [...l.text].length > 40).map((l) => l.text)).toEqual([]);
  });
  it('need neither dashes nor dots, and call the theory by its name', () => {
    const all = [...inBattle, ...inTalk].map((l) => l.text).join('\n') + Object.values(DEBTS).join('\n');
    expect(all).not.toMatch(/—|…|\.\.\.|如你所知|眾所周知/);
    expect(all + readFileSync('docs/NARRATIVE_BIBLE.md', 'utf8')).not.toMatch(/delayed darcy|darxy/i);
  });
  it('keep to the voices: the speaker of the council asks, the foreman never does the theory', () => {
    const of = (who: Line['who']): string[] => [...inBattle, ...inTalk].filter((l) => l.who === who).map((l) => l.text);
    expect(of('eos').filter((t) => !t.endsWith('？'))).toEqual([]);
    expect(of('zhou').join()).not.toMatch(/穩態|均質|解析|理論|公式/);
    expect(of('mist').filter((t) => /機率|信心 ?[\d.]|一定|確定/.test(t))).toEqual([]);
  });
  it('name recordings that exist', () => {
    for (const l of [...inBattle, ...inTalk]) if (l.voice) expect(voiced(CAST[l.who].faction).map((v) => v.id)).toContain(l.voice);
  });
  it('stand in the bible exactly as they are played', () => {
    printed('ideal', screenplay());
  });
});

describe('mission 1', () => {
  it('is the first of six, and starts with its goals', () => {
    expect(MISSIONS.map((m) => m.mission?.id)).toEqual(['ideal', 'shield', 'unmapped', 'confidence', 'axiom', 'unsteady']);
    expect([missionOf('ideal'), missionOf('nothing')]).toEqual([IDEAL, undefined]);
    const d = new Director(IDEAL, 'standard');
    expect(d.play.goals().map((g) => g.id)).toEqual(['troops', 'rigs', 'line']);
    expect(d.play.gauge()).toMatchObject({ value: START_HEAD, line: RED_LINE, grace: null });
  });
  it.each(['easy', 'standard'] as const)('is won on %s by whoever stops pumping and mans the rigs', (level) => {
    const c = play(level, { pumps: 4 });
    expect([c.d.outcome, c.d.phase, c.d.play.goals().find((g) => g.id === 'keep')!.state]).toEqual(['won', 'finale', 'done']);
    expect(c.lowest).toBeGreaterThanOrEqual(RED_LINE);
    expect(c.seconds).toBeLessThan(420);
  });
  it.each([1, 2])('turns whichever rig falls first (%i)', (first) => expect(play('easy', { pumps: 3, first }).d.outcome).toBe('won'));
  it('the car at the broken mast calls the column off and saves a minute', () => {
    const quick = play('standard', { pumps: 4, relays: true }), slow = play('standard', { pumps: 4 });
    expect(quick.d.play.debrief().outcome).toMatchObject({ relay: true });
    expect(quick.d.outcome).toBe('won');
    expect(slow.seconds - quick.seconds).toBeGreaterThan(50);
  });
  it.each([['pumps on all the time', { pumps: 4, keepsPumping: true }], ['leaves the rigs alone', { pumps: 4, neverMans: true }], ['crowds one well', { pumps: 5, crowds: true }]])('is lost by whoever %s', (_, habits) => {
    const c = play('standard', habits);
    expect([c.d.outcome, c.d.reason]).toEqual(['lost', `水位低於 ${RED_LINE} 過久，北緣井群壓密。`]);
  });
  it('can be played again from the turning point', () => {
    const c = play('standard', { pumps: 4 }, true);
    expect([c.d.outcome, c.turnedAt < 6]).toEqual(['won', true]);
  });
  it('tells nothing before the story has turned', () => {
    const d = new Director(IDEAL, 'standard'), goals = () => d.play.goals().map((g) => g.id).join();
    const run = (n: number): void => { for (let i = 0; i < n; i++) { d.sim.step(); d.observe(); d.update(1 / 24); } };
    run(24);
    const before = goals();
    d.sim.destroyBuilding([...d.sim.buildings.values()].find((b) => b.type === 'refinery')!);
    run(48);
    expect([d.phase, goals()]).toEqual(['shock', before]);
    run(72);
    expect([d.phase, d.shot !== null, goals() !== before]).toEqual(['rescue', true, true]);
    d.skipShots();
    expect([d.shot, d.radio.busy]).toEqual([null, false]);
  });
  it('ends when the car is lost, or both rigs', () => {
    const lose = (type: 'car' | 'rigs'): string => {
      const d = new Director(IDEAL, 'standard', true);
      for (let i = 0; i < 24 * 8 && d.outcome === 'running'; i++) {
        d.sim.step(); d.observe(); d.skipShots(); d.update(1 / 24);
        if (i !== 24 * 6) continue;
        if (type === 'car') { const u = alive(d.sim, 0, 'mirror')[0]; u.hp = 0; u.dead = true; } else for (const b of [...d.sim.buildings.values()]) if (b.type === 'refinery') d.sim.destroyBuilding(b);
      }
      return d.reason;
    };
    expect(lose('car')).toBe('基準觀測車損毀，讀數中斷。');
    expect(lose('rigs')).toBe('兩座回灌塔都倒了，水位無法回升。');
  });
  it('runs the same way every time', () => {
    const [a, b] = [play('standard', { pumps: 4 }), play('standard', { pumps: 4 })];
    expect([a.seconds, a.trace, a.spoken]).toEqual([b.seconds, b.trace, b.spoken]);
  });
  it('remarks fit what happens', () => {
    const c = play('standard', { pumps: 5, crowds: true });
    expect(c.spoken.some((t) => /抽水機開太多台了/.test(t))).toBe(true);
    expect(c.spoken.every((t) => !/[{}]/.test(t))).toBe(true);
    expect(GRACE).toBe(15);
  });
});

describe('the session', () => {
  it('goes from the briefing to the field and to the evening, and remembers', () => {
    const c = new Campaign(), d = c.prepare('ideal')!;
    expect([c.screen, c.prepare('nothing')]).toEqual(['briefing', null]);
    c.screen = 'field';
    d.win(); c.close();
    expect([c.screen, c.view().debrief!.choices.map((x) => x.id)]).toEqual(['debrief', ['honest', 'partial']]);
    c.choose('honest');
    expect(c.view().progress).toMatchObject({ won: ['ideal'], choices: { report: 'honest', losses: 0 } });
    c.prepare('ideal', true); c.director!.lose('x'); c.close();
    expect([c.screen, c.view().reason]).toEqual(['lost', 'x']);
  });
  it('lights everybody differently', () => {
    expect(new Set(Object.values(CAST).map((c) => c.light)).size).toBe(5);
    expect(faceOf('zhou', { who: 'zhou', text: 'x', mood: 'WARNING' }, 1, 1, true)).toMatchObject({ faction: 'numerics', rank: 'command', mood: 'WARNING', trouble: 'hurt', talking: true });
  });
});
