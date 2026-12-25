import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameAudio } from '../src/audio/audio';
import { Clips } from '../src/audio/clips';
import { Music } from '../src/audio/music';
import { Voices } from '../src/audio/voices';
import { Crowd, MAX_SOURCES, MAX_WRECKS, WRECKS, buildingWreck, seconds, unitWreck, type Sounding } from '../src/audio/wreck';
import { BUILDINGS, UNITS, type BuildingType, type FactionId, type UnitType } from '../src/data';
import type { SimEvent } from '../src/engine/types';
import { Sim } from '../src/engine/sim';

const SIZES = ['light', 'heavy', 'building', 'hall'] as const;

describe('wreck sounds', () => {
  it('sixteen different sounds: every faction and size has its own, of the length it should have', () => {
    const all = Object.values(WRECKS).flatMap((f) => SIZES.map((s) => f[s]));
    expect(new Set(all.map((p) => JSON.stringify(p))).size).toBe(16);
    const longest = { light: 0.25, heavy: 0.5, building: 1.2, hall: 2 };
    for (const f of Object.values(WRECKS)) for (const s of SIZES) {
      expect(seconds(f[s])).toBeLessThanOrEqual(longest[s] + 1e-9);
      expect(seconds(f[s])).toBeGreaterThan(longest[s] * 0.9);
      expect(f[s].length).toBeLessThanOrEqual(8);
      // The synthesiser slides exponentially, so nothing may reach zero.
      for (const p of f[s]) expect(Math.min(p.from, p.to, p.dur, p.gain)).toBeGreaterThan(0);
    }
  });

  it('every unit and building falls apart like its own faction', () => {
    for (const [id, d] of Object.entries(UNITS)) expect(unitWreck(id as UnitType)).toEqual({ faction: d.faction, size: d.armor });
    for (const [id, d] of Object.entries(BUILDINGS)) expect(buildingWreck(id as BuildingType)).toEqual({ faction: d.faction, size: d.role === 'hall' ? 'hall' : 'building' });
  });
});

describe('crowd', () => {
  const it_ = (loud: number, more: Partial<Sounding> = {}): Sounding => ({ loud, sources: 3, until: 1, wreck: false, keep: false, ...more });

  it('lets the quietest go for a louder one, and turns a quieter one away', () => {
    const c = new Crowd(), quiet = it_(0.2);
    expect(c.admit(quiet, 0)).toEqual([]);
    for (let i = 1; i < 8; i++) expect(c.admit(it_(0.5), 0)).toEqual([]);
    expect(c.admit(it_(0.1), 0)).toBeNull();
    expect(c.admit(it_(0.6), 0)).toEqual([quiet]);
    expect(c.admit(it_(0.5), 0)).toBeNull();
    expect(c.admit(it_(0.1), 2)).toEqual([]); // by then the others have faded
  });

  it('holds four wrecks at most, among which only wrecks make room for wrecks', () => {
    const c = new Crowd(), shot = it_(0.05, { sources: 1 }), far = it_(0.3, { wreck: true });
    c.admit(shot, 0); c.admit(far, 0);
    for (let i = 1; i < MAX_WRECKS; i++) c.admit(it_(0.5, { wreck: true }), 0);
    expect(c.admit(it_(0.2, { wreck: true }), 0)).toBeNull();
    expect(c.admit(it_(0.7, { wreck: true }), 0)).toEqual([far]);
  });

  it('a hall is always heard, and never cut off by anything', () => {
    const c = new Crowd(), hall = it_(0.1, { sources: 8, wreck: true, keep: true });
    for (let i = 0; i < 8; i++) c.admit(it_(0.9, { wreck: i < 4 }), 0);
    expect(c.admit(hall, 0)?.length).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) expect(c.admit(it_(1, { wreck: i % 2 === 0 }), 0) ?? []).not.toContain(hall);
  });
});

/** Counts what sounds, on which bus; time stands still, so everything started is still sounding. */
function listen() {
  const live = new Set<object>(), started: { bus: number; from: number }[] = [], buses: object[] = [];
  class Param { value = 0; first = 0; setValueAtTime(v: number) { this.first ||= v; } exponentialRampToValueAtTime() {} linearRampToValueAtTime() {} setTargetAtTime() {} cancelScheduledValues() {} }
  class Node {
    gain = new Param(); frequency = new Param(); Q = new Param(); pan = new Param(); type = ''; buffer = null; loop = false; into: Node | null = null;
    connect(o: Node): Node { this.into = o; return o; }
    start(): void { let n: Node | null = this; while (n?.into && !buses.includes(n)) n = n.into; started.push({ bus: buses.indexOf(n!), from: this.frequency.first }); live.add(this); }
    stop(at: number): void { if (at <= 0.03) live.delete(this); }
  }
  class Ctx {
    state = 'running'; sampleRate = 10; currentTime = 0; destination = new Node(); private gains = 0;
    createGain(): Node { const n = new Node(); if (++this.gains > 1 && this.gains <= 6) buses.push(n); return n; }
    createDynamicsCompressor = () => new Node(); createStereoPanner = () => new Node(); createBiquadFilter = () => new Node(); createOscillator = () => new Node(); createBufferSource = () => new Node();
    createBuffer = (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) });
  }
  vi.stubGlobal('AudioContext', Ctx);
  const audio = new GameAudio(new Clips(new Map()), new Voices(new Map()), new Music(new Map()));
  audio.unlock();
  return { audio, live, started };
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('losses in a match', () => {
  const sim = new Sim({ seed: 1, factions: ['analyticals', 'numerics'] });
  const [own, enemy] = [0, 1].map((p) => [...sim.buildings.values()].find((b) => b.owner === p)!);
  const consume = (audio: GameAudio, events: SimEvent[], see = true, viewer: 0 | null = 0): void => {
    vi.spyOn(sim.fog[0], 'visibleAt').mockReturnValue(see);
    audio.listenerX = own.x; audio.listenerY = own.y;
    sim.events.splice(0, sim.events.length, ...events);
    audio.consume(sim, viewer);
  };
  const BATTLE = 0, ALARM = 2;

  it('one of a kind sounds like its faction, and nothing is heard of an enemy in the fog', () => {
    for (const id of Object.keys(WRECKS) as FactionId[]) {
      const { audio, started } = listen();
      const type = Object.values(UNITS).find((u) => u.faction === id && u.role === 'line')!.id;
      const death: SimEvent = { e: 'death', x: own.x, y: own.y, id: 999, unit: type, owner: 1 };
      consume(audio, [death], false);
      expect(started).toEqual([]);
      consume(audio, [death]);
      expect(started.map((s) => s.bus)).toEqual(WRECKS[id].light.map(() => BATTLE));
    }
  });

  it('losing a building in a fight rings; calling one off and razing one of the enemy do not', () => {
    const hit = (id: number): SimEvent => ({ e: 'hit', x: own.x, y: own.y, id, shield: false, amount: 9 });
    const death = (owner: 0 | 1): SimEvent => ({ e: 'death', x: own.x, y: own.y, id: 777, building: owner ? 'server' : 'boundary', owner });
    const rings = (events: SimEvent[]): number => { const { audio, started } = listen(); consume(audio, events); return started.filter((s) => s.bus === ALARM).length; };
    expect(rings([hit(777), death(0)])).toBe(4);
    expect(rings([death(0)])).toBe(0);
    expect(rings([hit(777), death(1)])).toBe(0);
  });

  it('whoever watches both sides hears the wreck of either, and no alarm of one of them', () => {
    const fall = (owner: 0 | 1): SimEvent[] => [{ e: 'attacked', owner, x: own.x, y: own.y, building: true }, { e: 'hit', x: own.x, y: own.y, id: 777, shield: false, amount: 9 }, { e: 'death', x: own.x, y: own.y, id: 777, building: 'boundary', owner }, { e: 'trained', id: 1, owner, x: own.x, y: own.y, unit: 'theis' }];
    const buses = ([0, 1] as const).map((owner) => { const { audio, started } = listen(); consume(audio, fall(owner), true, null); return started.map((s) => s.bus); });
    expect(buses[0].length).toBeGreaterThan(0);
    expect(new Set(buses[0])).toEqual(new Set([BATTLE]));
    expect(buses[1]).toEqual(buses[0]);
  });

  it('a hit on the hull of a building is heard, one on a unit is not', () => {
    const unit = [...sim.units.values()][0];
    const heard = (id: number): number => { const { audio, started } = listen(); consume(audio, [{ e: 'hit', x: own.x, y: own.y, id, shield: false, amount: 9 }]); return started.length; };
    expect(heard(enemy.id)).toBe(2);
    expect(heard(unit.id)).toBe(0);
  });

  it('stays within the limit in the worst fight, in which the hall far away is still heard, and the alarm is not counted', () => {
    const { audio, live, started } = listen();
    let now = 1e5;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    let most = 0;
    for (let i = 0; i < 60; i++) {
      now += 100;
      consume(audio, Object.values(UNITS).flatMap((u): SimEvent[] => [
        { e: 'death', x: own.x + i * 9, y: own.y, id: 900, unit: u.id, owner: 1 }, { e: 'splash', x: own.x + 300 - i, y: own.y, hits: [] }, { e: 'beam', x0: own.x, y0: own.y, x1: 0, y1: 0, unit: u.id, blocked: false }]));
      most = Math.max(most, live.size);
    }
    expect(most).toBeGreaterThan(MAX_SOURCES - 5);
    expect(most).toBeLessThanOrEqual(MAX_SOURCES);
    const n = started.length;
    now += 100;
    consume(audio, [{ e: 'death', x: own.x + 5000, y: own.y, id: enemy.id, building: 'command', owner: 1 }]);
    expect(started.slice(n)).toHaveLength(WRECKS.numerics.hall.length);
    expect(live.size).toBeLessThanOrEqual(MAX_SOURCES);
    const m = started.length;
    consume(audio, [{ e: 'attacked', owner: 0, x: own.x, y: own.y, building: true }]);
    expect(started.slice(m).map((s) => s.bus)).toEqual([ALARM, ALARM, ALARM, ALARM, ALARM, ALARM]);
  });
});
