import { describe, expect, it } from 'vitest';
import { initialTransition, transition, type AnyMachineSnapshot, type AnyStateMachine, type AnyStateNode } from 'xstate';
import { Chart, type Limit } from '../src/campaign/bureaucracy/chart';
import { backboneChart } from '../src/campaign/bureaucracy/charts/backbone';
import { boomerangChart } from '../src/campaign/bureaucracy/charts/boomerang';
import { LISTED, exemptionChart } from '../src/campaign/bureaucracy/charts/exemption';
import { levyChart } from '../src/campaign/bureaucracy/charts/levy';

/** The four statecharts of the arc as pure functions: every state that can be reached, with every event that there is. */
interface Case { machine: AnyStateMachine; input?: unknown; /** What of the context decides about the way on. */ key(c: Record<string, number>): unknown; stop?(c: Record<string, number>): boolean; /** What happens by itself, without the player and whoever attacks: clocks aside. */ world: string[] }
const CASES: Record<string, Case> = {
  levy: { machine: levyChart, key: () => 0, world: [] },
  exemption: { machine: exemptionChart, input: { favours: 1, compliance: 60 }, key: (c) => [c.tasks, c.logs, c.favours, c.compliance < LISTED ? 0 : c.compliance < LISTED + 15 ? 1 : c.compliance < LISTED + 30 ? 2 : 3], world: [] },
  boomerang: { machine: boomerangChart, key: (c) => Math.min(c.sweeps, 1), stop: (c) => c.sweeps > 1, world: ['CERTIFIED', 'REJECTED'] },
  backbone: { machine: backboneChart, input: { holds: true }, key: (c) => c.sending, stop: (c) => c.trips > 1, world: ['CAR_AWAY', 'HUB_DOWN'] },
  'backbone, no proof': { machine: backboneChart, input: { holds: false }, key: (c) => c.sending, stop: (c) => c.trips > 1, world: [] },
};
type Snap = AnyMachineSnapshot;
const limits = (s: Snap): Limit[] => Object.values(s.getMeta() as Record<string, Partial<Limit> | undefined>).filter((m): m is Limit => !!m?.limit);
const seenTell = (acts: readonly { type: string; params?: unknown }[]): string[] => acts.flatMap((a) => (a.type === 'tell' ? [(a.params as { knot: string }).knot] : []));

function explore({ machine, input, key, stop }: Case) {
  const id = (s: Snap): string => JSON.stringify([s.value, key(s.context)]), first = initialTransition(machine, input as never)[0] as Snap;
  const all = new Map<string, Snap>([[id(first), first]]), next = new Map<string, Map<string, string>>(), todo = [first], events = machine.events.filter((e) => !e.startsWith('xstate.')), taken = new Set<unknown>();
  for (let s = todo.pop(); s; s = todo.pop()) {
    const ways = new Map<string, string>();
    next.set(id(s), ways);
    if (s.status === 'done' || stop?.(s.context)) continue;
    for (const type of events) {
      for (const t of machine.getTransitionData(s as never, { type } as never)) taken.add(t);
      const to = transition(machine, s as never, { type } as never)[0] as Snap, k = id(to);
      ways.set(type, k);
      if (!all.has(k)) { all.set(k, to); todo.push(to); }
    }
  }
  return { all, next, taken };
}

describe('the statecharts of the arc', () => {
  const report: string[] = [];
  for (const [name, c] of Object.entries(CASES)) it(`${name}: no state is a dead end, and every way is used`, () => {
    const { all, next, taken } = explore(c), done = new Set([...all].filter(([, s]) => s.status === 'done').map(([k]) => k));
    // Backwards from the ends: with the clocks and the world alone each state comes to one of them.
    for (let more = true; more;) {
      more = false;
      for (const [k, s] of all) {
        if (done.has(k) || (c.stop?.(s.context) ?? false)) continue;
        if ([...limits(s).map((l) => l.then), ...c.world].some((e) => done.has(next.get(k)!.get(e)!))) { done.add(k); more = true; }
      }
    }
    expect([...all].filter(([k, s]) => !done.has(k) && !c.stop?.(s.context)).map(([k]) => k)).toEqual([]);
    const nodes = (n: AnyStateNode): AnyStateNode[] => [n, ...Object.values(n.states).flatMap(nodes)], ways = nodes(c.machine.root).flatMap((n) => [...n.transitions.values()].flat()), unused = ways.filter((t) => !taken.has(t)).map((t) => `${t.source.id} ${t.eventType}`);
    // Without proof nothing about publishing can happen, and that is the point.
    if (name === 'backbone, no proof') expect(unused.length).toBeGreaterThan(5); else expect(unused).toEqual([]);
    report.push(`${name}: ${all.size} states, ${taken.size}/${ways.length} transitions`);
    if (Object.keys(report).length === Object.keys(CASES).length) console.log(report.join('\n'));
  });
  it('without proof the second ending is out of reach', () => {
    const values = [...explore(CASES['backbone, no proof']).all.values()].map((s) => s.value);
    expect(values).toContain('won_a');
    expect(values).not.toContain('won_b');
  });
  it('an end is final, and whatever happens afterwards says nothing', () => {
    for (const c of Object.values(CASES)) for (const s of explore(c).all.values()) if (s.status === 'done') for (const type of c.machine.events) {
      const [to, acts] = transition(c.machine, s as never, { type } as never);
      expect((to as Snap).value).toEqual(s.value);
      expect(acts).toEqual([]);
    }
  });
});

/** A chart with a clock that is turned by hand. */
function drive(machine: AnyStateMachine, times: Record<string, number>, input?: unknown) {
  let now = 0;
  const said: string[] = [], jobs: string[] = [], chart = new Chart(machine, () => now, times, (a) => { said.push(...seenTell([a])); if (a.type !== 'tell') jobs.push(a.type); }, input);
  return { chart, said, jobs, send: (...e: string[]) => e.forEach((type) => chart.send({ type } as never)), wait: (s: number) => { for (let i = 0; i < s * 24; i++) { now += 1 / 24; chart.tick(); } } };
}
describe('at the edges', () => {
  const M3 = { lock: 5, sweep: 14, rest: 6 }, M2 = { shift: 375, first: 30, every: 90, task: 60, lent: 34 }, M4 = { together: 24, farewell: 1, courtesy: 10, redline: 210, grace: 20, broken: 12, recast: 220 };
  it('chapter 3: the light comes back at once or after minutes, and the ruling is said once', () => {
    for (const minutes of [0, 4]) {
      const { chart, said, jobs, send, wait } = drive(boomerangChart, M3);
      wait(minutes * 60);
      while (!chart.in('running.audit.sweeping')) wait(0.1);
      send('TOWER_ON', 'BENT', 'EXPOSE', 'EXPOSED', 'EXPOSED', 'DIRECT', 'EXPOSE', 'EXPOSED');
      wait(300);
      expect(chart.in('running.audit.halted')).toBe(true);
      expect(said.filter((k) => k === 'm3_halted')).toHaveLength(1);
      expect(jobs.filter((k) => k === 'halt')).toHaveLength(1);
      send('CERTIFIED', 'HALL_LOST');
      expect(chart.in('won')).toBe(true);
    }
  });
  it('chapter 3: nothing is exposed between two sweeps', () => {
    const { chart, send, wait } = drive(boomerangChart, M3);
    send('EXPOSED'); expect(chart.in('running.audit.locking')).toBe(true);
    wait(19.5); expect(chart.in('running.audit.resting')).toBe(true);
    send('EXPOSED'); expect(chart.in('running.audit.halted')).toBe(false);
  });
  it('chapter 2: a lost recorder keeps what it has, on the way as well as at work', () => {
    const { chart, said, send } = drive(exemptionChart, M2, { favours: 1, compliance: 60 }), logs = (): number => (chart.context as { logs: number }).logs;
    send('START', 'LOGGED', 'START', 'DISTURB', 'SCOUT_DOWN');
    expect(chart.in('running.tap.idle')).toBe(true);
    expect(logs()).toBe(1);
    send('SCOUT_DOWN', 'START', 'LOGGED', 'START', 'LOGGED', 'START', 'LOGGED');
    expect(chart.in('running.tap.complete')).toBe(true);
    expect(logs()).toBe(3);
    expect(said.filter((k) => k === 'm2_scout_down')).toHaveLength(2);
    expect(said.filter((k) => k === 'm2_disturbed')).toHaveLength(1);
  });
  it('chapter 2: four tasks at 30, 120, 210 and 300 seconds, and no favour more than there are', () => {
    const { chart, said, send, wait } = drive(exemptionChart, M2, { favours: 1, compliance: 60 }), c = () => chart.context as Record<string, number>;
    wait(29); expect(c().tasks).toBe(0);
    wait(2); expect(c().tasks).toBe(1);
    send('LEND', 'LEND', 'DONE'); expect(chart.in('running.task.lent')).toBe(true);
    wait(40); expect(c()).toMatchObject({ done: 1, compliance: 70, favours: 0 });
    wait(50); expect(c().tasks).toBe(2);
    send('LEND'); expect(chart.in('running.task.open')).toBe(true);
    wait(300);
    expect(chart.in('won')).toBe(true);
    expect(c()).toMatchObject({ tasks: 4, done: 1, missed: 3, compliance: 25 });
    expect(said.filter((k) => k === 'm2_listed')).toHaveLength(1);
  });
  it('chapter 4: the clock waits for the books, but not for a car that never comes back', () => {
    const { chart, send, wait } = drive(backboneChart, M4, { holds: true });
    wait(36); expect(chart.in('running.chain.ready')).toBe(true);
    wait(200); send('PUBLISH'); wait(30);
    expect(chart.in('running.story.redline')).toBe(true);
    send('CAR_AWAY'); wait(13);
    expect(chart.in('won_a')).toBe(true);
  });
  it('chapter 4: published in the last second is published', () => {
    const { chart, jobs, send, wait } = drive(backboneChart, M4, { holds: true });
    wait(243); send('DIP', 'PUBLISH'); wait(5); send('PUBLIC'); wait(100);
    expect(chart.in('running.story.recast')).toBe(true);
    expect(jobs.filter((j) => j === 'recast').length).toBeGreaterThan(0);
    send('HUB_DOWN'); expect(chart.in('won_b')).toBe(true);
  });
  it('chapter 3: a full file ends it, and a file that has been closed cannot fill up', () => {
    const full = drive(boomerangChart, M3);
    full.wait(6); full.send('DIRECT', 'REJECTED', 'CERTIFIED');
    expect(full.chart.in('lost')).toBe(true);
    expect(full.said.filter((k) => k === 'm3_lost_file')).toHaveLength(1);
  });
  it('chapter 4: no all-clear below the red line, and nothing left is lost at once', () => {
    const { chart, send, wait } = drive(backboneChart, M4, { holds: false });
    wait(36 + 205); send('DIP'); wait(10);
    expect(chart.in('running.story.redline')).toBe(true);
    send('RECOVER'); wait(0.1);
    expect(chart.in('won_a')).toBe(true);
    const late = drive(backboneChart, M4, { holds: false });
    late.wait(36 + 205); late.send('DIP'); late.wait(21);
    expect(late.chart.in('lost')).toBe(true);
    const zero = drive(backboneChart, M4, { holds: false });
    zero.send('EMPTY'); expect(zero.chart.in('running')).toBe(true);
    zero.wait(40); zero.send('EMPTY'); expect(zero.said.at(-1)).toBe('m4_lost_zero');
  });
  it('chapter 4: the hub has power until both relays are down, and is wired up again if nobody comes', () => {
    const { chart, said, send, wait } = drive(backboneChart, M4, { holds: true });
    send('RELAYS_DOWN'); expect(chart.in('running.power.fed')).toBe(true);
    wait(36); send('PUBLISH', 'PUBLIC', 'RELAYS_DOWN', 'RELAYS_DOWN');
    expect(chart.in('running.power.cut')).toBe(true);
    expect(said.filter((k) => k === 'm4_unplugged')).toHaveLength(1);
    wait(221); expect(said.at(-1)).toBe('m4_lost_hub');
  });
  it('chapter 1: the post is taken over once, however often it changes hands', () => {
    const { chart, said, send, wait } = drive(levyChart, { staffed: 120, vacant: 60, visiting: 75, grace: 20 });
    send('COVER'); expect(chart.in('running.post.theirs')).toBe(true);
    wait(121); send('COVER', 'UNCOVER', 'COVER', 'UNCOVER', 'COVER', 'DIP'); wait(10); send('RECOVER'); wait(200);
    expect(chart.in('won')).toBe(true);
    expect(said.filter((k) => k === 'm1_covered')).toHaveLength(1);
  });
});
