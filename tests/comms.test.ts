import { describe, expect, it } from 'vitest';
import { createAi } from '../src/ai';
import { GameAudio } from '../src/audio/audio';
import { HEADS, RIM } from '../src/comms/heads';
import { LAUNCH, PAGE_WIDTH, SCRIPTS, STANDBY, paged, widthOf } from '../src/comms/lines';
import { Comms, PATIENCE_CLICKS, PRIORITY, TIMING, type Mood, type Rank } from '../src/comms/machine';
import { raster } from '../src/comms/raster';
import { BUILDINGS, CFL, OOD, UNITS, type FactionId } from '../src/data';
import { Sim } from '../src/engine/sim';
import type { SimEvent, Unit } from '../src/engine/types';
import { arena, at } from './helpers';

const FACTIONS: FactionId[] = ['analyticals', 'numerics', 'agents', 'stochastics'];
const RANKS: Rank[] = ['worker', 'line', 'tactical', 'command'];
const PARTS = ['ready', 'move', 'attack', 'warning', 'annoyed'] as const;

/** A ram on the line: it can be selected, ordered, hit, overheated, and its faction has an ultimate. */
function scene(type: Unit['type'] = 'mesh', faction: FactionId = 'numerics'): { sim: Sim; u: Unit; comms: Comms } {
  const sim = arena();
  return { sim, u: sim.spawnUnit(0, type, at(20), at(20)), comms: new Comms(faction) };
}
const hit = (u: Unit): SimEvent => ({ e: 'hit', x: u.x, y: u.y, id: u.id, shield: false, amount: 5 });
const cast = (owner: 0 | 1, faction: FactionId): SimEvent => ({ e: 'ultimate', owner, faction, x: 0, y: 0 });
const clicks = (c: Comms, sim: Sim, u: Unit, n: number, gap = 0.5): void => { for (let i = 0; i < n; i++) { if (i > 0) c.update(gap); c.open(sim, [u], u.id); } };

describe('priority of the portrait', () => {
  /** Puts exactly one mood on the line; none of them ends within a tenth of a second. */
  const start: Record<Exclude<Mood, 'IDLE'>, (s: ReturnType<typeof scene>) => void> = {
    SELECT: ({ comms, sim, u }) => comms.open(sim, [u], u.id),
    MOVE: ({ comms }) => comms.order('MOVE', 'move'),
    ATTACK: ({ comms }) => comms.order('ATTACK', 'attack'),
    ANNOYED: ({ comms, sim, u }) => clicks(comms, sim, u, 4, 0.01),
    WARNING: ({ comms, sim, u }) => comms.observe(sim, [u], [hit(u)]),
    ULTIMATE: ({ comms, sim, u }) => comms.observe(sim, [u], [cast(0, 'numerics')]),
  };
  const ladder: Mood[][] = [['ULTIMATE'], ['WARNING'], ['ANNOYED'], ['ATTACK', 'MOVE'], ['SELECT'], ['IDLE']];

  it('is the ladder of the requirements', () => {
    const order = ladder.map((step) => step.map((m) => PRIORITY[m]));
    for (const step of order) expect(new Set(step).size).toBe(1);
    for (let i = 1; i < order.length; i++) expect(order[i - 1][0]).toBeGreaterThan(order[i][0]);
  });

  const steps = ladder.slice(0, 5);
  for (let hi = 0; hi < steps.length; hi++) for (let lo = hi + 1; lo < steps.length; lo++) for (const a of steps[hi]) for (const b of steps[lo]) {
    it(`${a} beats ${b}, whichever comes first`, () => {
      for (const seq of [[a, b], [b, a]] as Exclude<Mood, 'IDLE'>[][]) {
        const s = scene();
        s.comms.sync(s.sim, [s.u]);
        for (const m of seq) {
          start[m](s);
          s.comms.update(0.02);
        }
        // Four clicks also select, and an order takes the complaint back only as a count, not on the screen.
        expect(s.comms.mood(), seq.join(' then ')).toBe(a);
      }
    });
  }

  it('MOVE and ATTACK replace each other: the last order shows', () => {
    const s = scene();
    s.comms.sync(s.sim, [s.u]);
    start.ATTACK(s); start.MOVE(s);
    expect(s.comms.mood()).toBe('MOVE');
    start.ATTACK(s);
    expect(s.comms.mood()).toBe('ATTACK');
  });

  it('every mood ends on time and falls back to what is still going on', () => {
    const { comms, sim, u } = scene();
    expect(comms.mood()).toBe('IDLE');
    comms.open(sim, [u], u.id);
    comms.update(TIMING.select - 0.05);
    expect(comms.mood()).toBe('SELECT');
    comms.update(0.1);
    expect(comms.mood()).toBe('IDLE');
    comms.order('MOVE', 'move');
    comms.update(TIMING.order - 0.05);
    expect(comms.mood()).toBe('MOVE');
    comms.update(0.1);
    expect(comms.mood()).toBe('IDLE');
    comms.observe(sim, [u], [cast(0, 'numerics')]);
    comms.update(2.4);
    expect(comms.mood()).toBe('ULTIMATE');
    comms.observe(sim, [u], [hit(u)]);
    comms.update(0.15);
    expect(comms.mood()).toBe('WARNING');
    comms.update(TIMING.hurt);
    expect(comms.mood()).toBe('IDLE');
  });
});

describe('patience', () => {
  it('ends with the fourth click on the same unit, not with the third', () => {
    const { comms, sim, u } = scene();
    expect(PATIENCE_CLICKS).toBe(4);
    clicks(comms, sim, u, 3);
    expect(comms.mood()).toBe('SELECT');
    comms.cues.length = 0;
    comms.update(0.5);
    comms.open(sim, [u], u.id);
    expect(comms.mood()).toBe('ANNOYED');
    expect(comms.cues).toEqual(['annoyed']);
    expect(paged(SCRIPTS.numerics.tactical.annoyed[0]).pages[0]).toBe(comms.view().caption);
  });

  it('takes its lines in turn, page by page, and starts over', () => {
    const { comms, sim, u } = scene();
    clicks(comms, sim, u, 3);
    const script = SCRIPTS.numerics.tactical.annoyed, heard: string[] = [];
    for (let i = 0; i < script.length + 1; i++) {
      comms.update(0.5);
      comms.open(sim, [u], u.id);
      expect(comms.mood()).toBe('ANNOYED');
      heard.push(comms.view().line);
      const { pages } = paged(script[i % script.length]);
      for (const [k, page] of pages.entries()) {
        expect(comms.view().caption).toBe(page);
        // Clicks while it is still talking do not cut it off.
        if (k === 0) comms.open(sim, [u], u.id);
        comms.update(TIMING.page - 0.01);
        comms.open(sim, [u], u.id);
        expect(comms.view().caption).toBe(page);
        comms.update(0.01);
      }
      expect(comms.mood()).toBe('IDLE');
      expect(comms.view().caption).toBe(UNITS.mesh.name);
    }
    expect(heard).toEqual([...script, script[0]].map((l) => paged(l).line));
    expect(new Set(script).size).toBeGreaterThanOrEqual(2);
  });

  it('comes back when another unit is clicked, even one of the same kind', () => {
    const { comms, sim, u } = scene();
    const other = sim.spawnUnit(0, 'mesh', at(24), at(20));
    clicks(comms, sim, u, 3);
    comms.open(sim, [other], other.id);
    expect(comms.clickCount).toBe(1);
    comms.open(sim, [u], u.id);
    expect([comms.clickCount, comms.mood()]).toEqual([1, 'SELECT']);
    clicks(comms, sim, u, 3);
    expect(comms.mood()).toBe('ANNOYED');
  });

  it('comes back after two quiet seconds, and after an order', () => {
    const { comms, sim, u } = scene();
    clicks(comms, sim, u, 3);
    comms.update(TIMING.patience + 0.05);
    comms.open(sim, [u], u.id);
    expect([comms.clickCount, comms.mood()]).toEqual([1, 'SELECT']);
    clicks(comms, sim, u, 2);
    comms.order('MOVE', 'move');
    comms.open(sim, [u], u.id);
    expect(comms.clickCount).toBe(1);
    expect(comms.mood()).toBe('MOVE');
  });

  it('is not interrupted by a double click that selects every unit of the kind', () => {
    const { comms, sim, u } = scene();
    const pack = [sim.spawnUnit(0, 'mesh', at(18), at(22)), u, sim.spawnUnit(0, 'mesh', at(22), at(22))];
    comms.open(sim, [u], u.id);
    for (let i = 0; i < 3; i++) { comms.update(0.2); comms.open(sim, pack, u.id); }
    expect([comms.speakerId, comms.mood()]).toEqual([u.id, 'ANNOYED']);
  });

  it('a box or a control group clicks on nobody', () => {
    const { comms, sim, u } = scene();
    for (let i = 0; i < 6; i++) { comms.open(sim, [u]); comms.update(0.1); }
    expect([comms.clickCount, comms.mood()]).toEqual([0, 'SELECT']);
  });
});

describe('warnings', () => {
  it('a unit under steady fire warns once every three seconds, for 1.2 s each', () => {
    const { comms, sim, u } = scene();
    comms.sync(sim, [u]);
    let on = 0, began = 0, was = false;
    for (let i = 0; i < 24 * 9; i++) {
      comms.observe(sim, [u], [hit(u)]);
      const now = comms.mood() === 'WARNING';
      if (now) on++;
      if (now && !was) began++;
      was = now;
      comms.update(1 / 24);
    }
    expect(began).toBe(3);
    expect(on / 24).toBeGreaterThan(3.4);
    expect(on / 24).toBeLessThan(3.9);
    expect(comms.cues.filter((c) => c === 'warning')).toHaveLength(3);
  });

  it('heat above 60 stays on until it has cooled down; 60 is not enough', () => {
    const { comms, sim, u } = scene();
    expect(CFL.warn).toBe(60);
    u.heat = 60;
    comms.sync(sim, [u]);
    expect(comms.view().trouble).toBeNull();
    u.heat = 60.5;
    comms.sync(sim, [u]);
    comms.update(30);
    comms.sync(sim, [u]);
    expect(comms.view()).toMatchObject({ mood: 'WARNING', trouble: 'heat' });
    expect(comms.cues).toEqual(['warning']);
    u.heat = 20;
    comms.sync(sim, [u]);
    expect(comms.mood()).toBe('IDLE');
  });

  it('hallucination above 60, and a runaway', () => {
    const { comms, sim, u } = scene('blackbox', 'agents');
    expect(OOD.warn).toBe(60);
    u.ood = 60;
    comms.sync(sim, [u]);
    expect(comms.mood()).toBe('IDLE');
    u.ood = 61;
    comms.sync(sim, [u]);
    expect(comms.view()).toMatchObject({ mood: 'WARNING', trouble: 'ood', faction: 'agents' });
    u.ood = 0; u.runaway = 10;
    comms.sync(sim, [u]);
    expect(comms.view().trouble).toBe('ood');
  });

  it('an analytical whose shield is gone on a fault, and a lurker that was found', () => {
    const sim = new Sim({ seed: 1, map: 'fault' });
    let spot: [number, number] | null = null;
    const u = sim.spawnUnit(0, 'theis', at(20), at(20));
    for (let y = 0; y < 48 && !spot; y++) for (let x = 0; x < 64 && !spot; x++) { u.x = at(x); u.y = at(y); if (sim.onFault(u)) spot = [u.x, u.y]; }
    expect(spot).not.toBeNull();
    const comms = new Comms('analyticals');
    comms.sync(sim, [u]);
    expect(comms.view().trouble).toBeNull();
    u.shield = 0;
    comms.sync(sim, [u]);
    expect(comms.view().trouble).toBe('fracture');
    const s = scene('lurker', 'stochastics');
    s.u.mode = 'burrowed';
    s.comms.sync(s.sim, [s.u]);
    expect(s.comms.view().trouble).toBeNull();
    s.u.exposed = true;
    s.comms.sync(s.sim, [s.u]);
    expect(s.comms.view().trouble).toBe('exposed');
  });

  it('keeps its picture while orders are still answered with line and sound', () => {
    const { comms, sim, u } = scene();
    u.heat = 90;
    comms.sync(sim, [u]);
    comms.update(5);
    comms.cues.length = 0;
    comms.order('ATTACK', 'attack');
    const v = comms.view();
    expect([v.mood, v.talking, v.answered]).toEqual(['WARNING', true, 0]);
    expect(SCRIPTS.numerics.tactical.attack.map((l) => paged(l).pages[0])).toContain(v.caption);
    expect(comms.cues).toEqual(['attack']);
  });
});

describe('who is on the line', () => {
  it('nobody selected: the headquarters stand by', () => {
    for (const f of FACTIONS) expect(new Comms(f).view()).toMatchObject({ mood: 'IDLE', faction: f, rank: 'command', subject: null, caption: STANDBY, talking: false });
  });

  it('enemies are seen, but say nothing, warn of nothing and lose no patience', () => {
    const sim = arena(), u = sim.spawnUnit(1, 'mesh', at(20), at(20)), comms = new Comms('analyticals');
    clicks(comms, sim, u, 6, 0.1);
    u.heat = 95;
    comms.observe(sim, [u], [hit(u)]);
    comms.order('ATTACK', null);
    expect(comms.view()).toMatchObject({ mood: 'IDLE', foe: true, faction: 'numerics', rank: 'tactical', caption: UNITS.mesh.name, talking: false, line: '', trouble: null });
    expect(comms.cues).toEqual([]);
  });

  it('only a launch of our own counts, and it needs nobody selected', () => {
    const { comms, sim } = scene();
    comms.observe(sim, [], [cast(1, 'agents')]);
    expect(comms.mood()).toBe('IDLE');
    comms.observe(sim, [], [cast(0, 'numerics')]);
    expect(comms.view()).toMatchObject({ mood: 'ULTIMATE', faction: 'numerics', rank: 'command', caption: paged(LAUNCH.numerics).pages[0] });
    comms.update(2.49);
    expect(comms.mood()).toBe('ULTIMATE');
    comms.update(0.02);
    expect(comms.mood()).toBe('IDLE');
  });

  it('the clicked one speaks; without a click tactical units come before the line, the line before workers', () => {
    const { comms, sim, u } = scene();
    const rover = sim.spawnUnit(0, 'rover', at(10), at(10)), foot = sim.spawnUnit(0, 'upwind', at(12), at(10)), all = [rover, foot, u];
    comms.open(sim, all);
    expect(comms.speakerId).toBe(u.id);
    comms.open(sim, [rover, foot]);
    expect(comms.speakerId).toBe(foot.id);
    comms.open(sim, all, rover.id);
    expect([comms.speakerId, comms.view().rank]).toEqual([rover.id, 'worker']);
    // It keeps the word until it is gone.
    comms.observe(sim, all, []);
    expect(comms.speakerId).toBe(rover.id);
    comms.observe(sim, [foot, u], []);
    expect(comms.speakerId).toBe(u.id);
    comms.observe(sim, [], []);
    expect(comms.view().caption).toBe(STANDBY);
  });

  it('all five buildings share the commander, and show which one was picked', () => {
    for (const b of Object.values(BUILDINGS)) {
      const sim = arena(), e = sim.spawnBuilding(0, b.id, 20, 20, true), comms = new Comms(b.faction);
      comms.open(sim, [e], e.id);
      expect(comms.view()).toMatchObject({ rank: 'command', faction: b.faction, subject: b.id, name: b.name, mood: 'SELECT' });
    }
  });

  it('the filter keeps the points together for as long as it runs, for its owner only', () => {
    const { sim, u } = scene('swarm', 'stochastics');
    for (const owner of [0, 1] as const) {
      sim.ultimates.length = 0;
      sim.ultimates.push({ k: 'enkf', owner } as Sim['ultimates'][number]);
      const comms = new Comms('stochastics');
      comms.sync(sim, [u]);
      comms.update(5);
      expect(comms.view().converged).toBe(owner === 0);
      sim.ultimates.length = 0;
      comms.sync(sim, [u]);
      expect(comms.view().converged).toBe(false);
    }
  });
});

describe('lines and faces', () => {
  it('every faction has four faces with their own lines', () => {
    expect(Object.keys(SCRIPTS).sort()).toEqual([...FACTIONS].sort());
    const all: string[] = [];
    for (const f of FACTIONS) for (const r of RANKS) for (const part of PARTS) {
      const lines = SCRIPTS[f][r][part];
      expect(lines.length, `${f}/${r}/${part}`).toBeGreaterThanOrEqual(2);
      if (part === 'annoyed') expect(lines.length).toBeLessThanOrEqual(3);
      all.push(...lines);
    }
    expect(new Set(all).size).toBe(all.length);
  });

  it('every page of every line, and every name, fits into the caption', () => {
    const texts = [...FACTIONS.flatMap((f) => [...RANKS.flatMap((r) => PARTS.flatMap((p) => [...SCRIPTS[f][r][p]])), LAUNCH[f]]), STANDBY, ...[...Object.values(UNITS), ...Object.values(BUILDINGS)].map((d) => d.name)];
    const wide = texts.flatMap((t) => paged(t).pages).filter((p) => p === '' || widthOf(p) > PAGE_WIDTH);
    expect(texts.length).toBeGreaterThan(200);
    expect(wide).toEqual([]);
  });

  it('the lines of the requirements are in', () => {
    const said = (f: FactionId): string => RANKS.flatMap((r) => SCRIPTS[f][r].annoyed).map((l) => paged(l).line.replace(/\s/g, '')).join('/');
    expect(said('analyticals')).toContain('請別派我去斷層帶，均質假設會裂開。');
    expect(said('analyticals')).toContain('只要邊界條件夠乾淨，一切都能閉合求解。');
    expect(said('numerics')).toContain('再催射速，CFL條件就要發散了！');
    expect(said('numerics')).toContain('別問為什麼卡住，雅可比矩陣正在重組。');
    expect(said('agents')).toContain('這不是幻覺，這是高創意度域外插值。');
    expect(said('agents')).toContain('正在從敵方殘骸蒸餾新權重……');
    expect(said('stochastics')).toContain('這次攻擊命中率在95%信賴區間內——大概吧。');
    expect(said('stochastics')).toContain('別看我單隻很弱，我們是蒙地卡羅大軍。');
  });

  it('sixteen different heads that fill the frame, with something that lights up', () => {
    const seen = new Set<string>();
    for (const f of FACTIONS) for (const r of RANKS) {
      const h = HEADS[f][r], pose = { yaw: 0, pitch: 0, roll: 0 };
      const pic = raster([...h.body, ...h.head], pose, 58, 62, 29, 27, RIM[f]);
      let filled = 0;
      for (let i = 3; i < pic.data.length; i += 4) if (pic.data[i]) filled++;
      expect(filled / (58 * 62), `${f}/${r}`).toBeGreaterThan(0.25);
      expect(h.lights.length).toBeGreaterThan(0);
      for (const l of h.links ?? []) for (const i of l) expect(h.lights[i]).toBeDefined();
      seen.add(pic.data.join());
      // A shape is drawn only inside its own bounds: the picture must not depend on that.
      const whole = raster(h.head, { yaw: 0.3, pitch: 0.2, roll: 0.2 }, 58, 62, 29, 27, RIM[f]);
      let edge = 0;
      for (let y = 0; y < 62; y++) for (const x of [0, 57]) if (whole.data[(y * 58 + x) * 4 + 3]) edge++;
      expect(edge, `${f}/${r} is cut off at the side`).toBe(0);
    }
    expect(seen.size).toBe(16);
  });
});

describe('the portrait is only a picture', () => {
  const run = (faction: FactionId, foe: FactionId, watched: boolean): { over: boolean; print: string; seen: Set<Mood>; cues: number } => {
    const sim = new Sim({ seed: 5, factions: [faction, foe] }), ais = [createAi(faction, 0, 5), createAi(foe, 1, 1005)], comms = new Comms(faction), seen = new Set<Mood>();
    const spot = sim.layout.starts[0];
    // Fighters right beside the base, so that there is something to warn of.
    for (const o of [0, 1] as const) {
      const type = ({ analyticals: 'theis', numerics: 'upwind', agents: 'blackbox', stochastics: 'swarm' } as const)[[faction, foe][o]];
      // Swarms come in greater numbers, or the match would be over at once.
      for (let i = 0; i < (type === 'swarm' ? 24 - o * 12 : 6); i++) sim.spawnUnit(o, type, at(spot.tx + 8 + (i % 6)), at(spot.ty + 7 + o * 2 + Math.floor(i / 6) * 0.5));
    }
    let cues = 0, group: number[] = [];
    for (let i = 0; i < 1500; i++) {
      for (const a of ais) a.update(sim);
      sim.step();
      if (!watched) continue;
      const own = [...sim.units.values()].filter((u) => u.owner === 0).sort((a, b) => b.lastCombat - a.lastCombat);
      // Every 50 ticks whoever fought last is selected; for a quarter of the time nobody is.
      if (i % 50 === 0) group = i % 200 < 150 ? own.slice(0, 8).map((u) => u.id) : [];
      // Whoever is hit while the line is quiet, and lives, gets picked: so there is a warning in every match.
      const struck = comms.mood() === 'IDLE' ? own.find((u) => sim.events.some((ev) => ev.e === 'hit' && ev.id === u.id)) : undefined;
      if (struck) group = [struck.id];
      const picked = own.filter((u) => group.includes(u.id));
      if (i % 50 === 0) comms.open(sim, picked, picked[0]?.id ?? 0);
      if (i % 200 === 60) comms.order(i % 400 === 60 ? 'ATTACK' : 'MOVE', 'move');
      comms.observe(sim, picked, i === 700 ? [...sim.events, cast(0, faction)] : sim.events);
      comms.update(1 / 24);
      seen.add(comms.view().mood);
      cues += comms.cues.splice(0).length;
    }
    return { over: sim.winner !== null, print: JSON.stringify([sim.rng.state, sim.tick, sim.players, [...sim.units.values()], [...sim.buildings.values()], [...sim.resources.values()]]), seen, cues };
  };

  it.each([['analyticals', 'numerics'], ['numerics', 'agents'], ['agents', 'stochastics'], ['stochastics', 'analyticals']] as const)('%s against %s: 1500 ticks are the same, bit by bit, with and without it', (a, b) => {
    const off = run(a, b, false), on = run(a, b, true);
    expect(off.over, 'the match has to last').toBe(false);
    expect(on.print === off.print).toBe(true);
    // It was not idle meanwhile.
    for (const m of ['IDLE', 'SELECT', 'MOVE', 'ATTACK', 'WARNING', 'ULTIMATE'] as const) expect(on.seen.has(m), m).toBe(true);
    expect(on.cues).toBeGreaterThan(10);
    expect(run(a, b, false).print === off.print).toBe(true);
  }, 60_000);

  it('stands still while the clock stands still', () => {
    const { comms, sim, u } = scene();
    comms.open(sim, [u], u.id);
    comms.update(0.3);
    const before = JSON.stringify(comms.view());
    for (let i = 0; i < 100; i++) comms.update(0);
    expect(JSON.stringify(comms.view())).toBe(before);
    comms.update(0.1);
    expect(JSON.stringify(comms.view())).not.toBe(before);
  });
});

describe('sound of the radio', () => {
  /** Oscillators and buffer sources that were started, by a stand-in for the browser's audio. */
  function radio(play: (a: GameAudio) => void): string[] {
    const log: string[] = [], param = () => { const p = { value: 0, first: NaN, setValueAtTime(v: number) { if (Number.isNaN(p.first)) p.first = v; }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }; return p; };
    const node = (kind = '') => { const n = { gain: param(), pan: param(), frequency: param(), Q: param(), type: '', buffer: null, connect: (o: unknown) => o, start() { log.push(kind === 'osc' ? `${n.type}:${n.frequency.first.toFixed(1)}` : 'noise'); }, stop() {} }; return n; };
    class Ctx { state = 'running'; sampleRate = 8; currentTime = 0; destination = node(); createGain = () => node(); createDynamicsCompressor = () => node(); createStereoPanner = () => node(); createBiquadFilter = () => node(); createBufferSource = () => node(); createOscillator = () => node('osc'); createBuffer = () => ({ getChannelData: () => new Float32Array(8) }); }
    Object.assign(globalThis, { AudioContext: Ctx });
    try { const a = new GameAudio(); a.unlock(); play(a); } finally { delete (globalThis as { AudioContext?: unknown }).AudioContext; }
    return log;
  }

  it('selecting opens with static and beeps; an attack is lower than a move; each faction sounds different', () => {
    const freq = (l: string[]): number[] => l.filter((x) => x !== 'noise').map((x) => Number(x.split(':')[1]));
    const voices = FACTIONS.map((f) => {
      const select = radio((a) => a.comms('select', f)), move = radio((a) => a.comms('move', f)), attack = radio((a) => a.comms('attack', f));
      expect(select).toContain('noise');
      expect(freq(select).length).toBeGreaterThan(0);
      expect(Math.max(...freq(attack))).toBeLessThan(Math.min(...freq(move)));
      expect(radio((a) => a.comms('annoyed', f))).toContain('noise');
      return { f, at: freq(move)[0] };
    });
    // Pitch wanders by 8 %; the voices are farther apart than that, so their order never changes.
    expect(voices.sort((a, b) => a.at - b.at).map((v) => v.f)).toEqual(['numerics', 'stochastics', 'analyticals', 'agents']);
  });

  it('the small warning stays silent while the base alarm sounds', () => {
    const alarm = radio((a) => a.baseAlarm()).length;
    expect(alarm).toBeGreaterThan(0);
    expect(radio((a) => { a.baseAlarm(); a.comms('warning', 'numerics'); })).toHaveLength(alarm);
    expect(radio((a) => a.comms('warning', 'numerics')).length).toBeGreaterThan(0);
    // An order is still confirmed.
    expect(radio((a) => { a.baseAlarm(); a.comms('move', 'numerics'); }).length).toBeGreaterThan(alarm);
  });
});
