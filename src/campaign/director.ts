import { BUILDINGS, SUBSIDENCE, type BuildingType, type UnitType } from '../data';
import type { Difficulty } from '../ai';
import { TICK_RATE, TILE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { Building, PlayerId, Sink, Unit } from '../engine/types';
import type { MapId } from '../map/mapData';
import type { Line } from './cast';
import type { Choices } from './progress';
import { Radio, filled } from './radio';
import { Storylets, type Fact, type Facts, type Storylet } from './storylets';

export interface Goal { id: string; text: string; side?: boolean; /** Struck off when the story turned; it does not count in the end. */ past?: boolean; state: 'open' | 'done' | 'failed'; /** A figure that moves. */ live?: string }
export interface Beacon { x: number; y: number; r: number; kind: 'strike' | 'hold' | 'go'; label: string }
/** A reading with a line that must not be crossed, or, with `reach`, one that has to be. `note` says what it means. */
export interface Gauge { label: string; value: number; max: number; line: number; reach?: boolean; note?: string; /** Seconds left below the line; null above it. */ grace: number | null; /** What is said below it, where it is not the ground that gives way. */ warn?: string }
/** Something of this mission alone that the player can do at any time: a button on its panel, with a key. */
export interface Lever { id: string; label: string; hint: string; ready: boolean; run(): void }
/** A few seconds in which the battle holds its breath and the camera shows a place. */
export interface Shot { x: number; y: number; lines: readonly Line[] }

/** One picture of the briefing room. */
export interface Frame { place: string; note?: string; lines: readonly Line[]; /** Marks on the map, in tiles. */ marks?: readonly { x: number; y: number; label: string }[]; /** Readings over the map, oldest first, with their line. */ record?: { points: readonly { label: string; value: number }[]; line: number } }
/** A picture that is shown only when earlier choices call for it; `label` says when, for the bible. */
export interface Act extends Frame { only?: { label: string; when: (c: Choices) => boolean } }
/** Lines of the battle with their stage direction. */
export interface Scene { cue: string; lines: readonly Line[] }
export interface Choice { id: string; label: string; lines: readonly Line[]; outcome: Choices }
export interface Debrief { frames: readonly Frame[]; choices: readonly Choice[]; /** What is still open. */ debts: readonly string[]; outcome: Choices }

/** A mission that is being played: the match, its rules and what the player has to know. */
export interface Play {
  sim: Sim;
  /** px */
  view: { x: number; y: number };
  storylets: readonly Storylet[];
  tick(): void;
  goals(): Goal[];
  beacons(): Beacon[];
  gauge(): Gauge | null;
  /** Seconds left, while a clock is running. */
  countdown(): { label: string; seconds: number } | null;
  facts(): Record<string, Fact>;
  /** Names for things of this mission that are not called by the name of their type. */
  names: ReadonlyMap<number, { name: string; text?: string }>;
  levers?(): Lever[];
  /** Both sides look alike: the picture tells friend from foe. */
  alike?: boolean;
  debrief(): Debrief;
  /** Units on our side that do not take orders: the shell keeps them out of the selection. */
  apart?: ReadonlySet<number>;
  /** Things that are chosen one at a time: a box around others, or all of a kind, leaves them out. */
  alone?: { has(id: number): boolean };
  /** What the alert button says about a place, when it is not an attack. */
  alarm?(x: number, y: number): string | undefined;
  /** Drawn over the ground of the battle, in world pixels. */
  paint?(g: CanvasRenderingContext2D, now: number, calm: boolean): void;
}
export interface Mission {
  id: string; title: string; subtitle: string; map: MapId;
  briefing(c: Choices): readonly Frame[];
  /** Goals as they are announced before the start. */
  orders(c: Choices): readonly { text: string; side?: boolean }[];
  /** Headline of the evening. */
  victory: string;
  /** Not to be had in this mission. */
  without: readonly (BuildingType | UnitType)[];
  build(d: Director, level: Difficulty, fromTurn: boolean, choices: Choices): Play;
}

/**
 * Runs a mission on top of the simulation. It is called after every tick, sees what happened, and steers through
 * commands, reinforcements and the state of its own match; the rules of the game itself stay as they are.
 * All it decides depends on ticks alone, so the same orders always lead to the same mission.
 */
export class Director {
  readonly radio = new Radio();
  readonly play: Play;
  outcome: 'running' | 'won' | 'lost' = 'running';
  reason = '';
  phase = '';
  /** Set when the turning point is reached. */
  turned = false;
  private since = 0;
  private readonly shots: Shot[] = [];
  private readonly later: { at: number; run: () => void }[] = [];
  private readonly sunken: Sink[] = [];
  private readonly remarks: Storylets;

  constructor(readonly mission: Mission, readonly level: Difficulty, readonly fromTurn = false, readonly choices: Choices = {}) {
    this.play = mission.build(this, level, fromTurn, choices);
    this.remarks = new Storylets(this.play.storylets);
  }

  get sim(): Sim { return this.play.sim; }
  /** Seconds of battle so far, and since the phase began. */
  get now(): number { return this.sim.tick / TICK_RATE; }
  get inPhase(): number { return this.now - this.since; }
  /** The place that is being shown; the battle waits for it. */
  get shot(): Shot | null { return this.shots[0] ?? null; }

  // ---- for the rules of a mission -----------------------------------------------------------

  enter(phase: string, now = this.now): void { this.phase = phase; this.since = now; }
  /** Runs something so many seconds of battle from now. */
  after(seconds: number, run: () => void): void { this.later.push({ at: this.now + seconds, run }); }
  say(lines: readonly Line[], cutIn = false): void { this.radio.say(this.fill(lines), cutIn); }
  show(...shots: Shot[]): void {
    const first = this.shots.length === 0;
    this.shots.push(...shots.map((s) => ({ ...s, lines: this.fill(s.lines) })));
    if (first) this.radio.say(this.shots[0].lines, true);
  }
  win(): void { if (this.outcome === 'running') this.outcome = 'won'; }
  lose(reason: string, lines: readonly Line[] = []): void {
    if (this.outcome !== 'running') return;
    this.outcome = 'lost'; this.reason = reason;
    this.say(lines, true);
  }
  /** Something happened that somebody may have an opinion about. They keep it to themselves while others talk. */
  remark(event: string, more: Facts = {}): void {
    if (this.radio.busy || this.outcome !== 'running') return;
    const facts = { ...this.facts(), ...more, event }, r = this.remarks.match(facts, this.now);
    if (!r) return;
    this.remarks.say(r, this.now);
    this.radio.say(r.lines.map((l) => ({ ...l, text: filled(l.text, facts) })));
  }

  /** The ground gives way here and stays down until the mission is over. */
  sag(x: number, y: number): void {
    const s: Sink = { id: this.sim.newId(), x, y, until: this.sim.tick + SUBSIDENCE.duration * TICK_RATE };
    this.sunken.push(s);
    this.sim.sinks.push(s);
    this.sim.events.push({ e: 'subside', x, y });
  }

  // ---- for the shell ------------------------------------------------------------------------

  /** After every tick. */
  observe(): void {
    if (this.outcome !== 'running') return;
    for (let i = 0; i < this.later.length;) {
      if (this.later[i].at > this.now) { i++; continue; }
      this.later.splice(i, 1)[0].run();
    }
    this.play.tick();
    if (this.sunken.length > 0) {
      for (const s of this.sunken) s.until = Math.max(s.until, this.sim.tick + (SUBSIDENCE.duration * TICK_RATE) / 2);
      // The simulation takes them away in the order of their ends.
      this.sim.sinks.sort((p, q) => p.until - q.until);
    }
    if (this.sim.tick % TICK_RATE === 0) this.remark('second');
  }

  /** Every picture, with the time that has passed for the player. */
  update(dt: number): void {
    this.radio.update(dt);
    if (this.shots.length > 0 && !this.radio.busy) this.nextShot();
  }

  /** A click or key during a shot: the next line, and after the last one back to the battle. */
  hurry(): void {
    if (!this.shot) return;
    this.radio.next();
    if (!this.radio.busy) this.nextShot();
  }
  skipShots(): void { this.shots.length = 0; this.radio.say([], true); }

  private nextShot(): void { this.shots.shift(); if (this.shot) this.radio.say(this.shot.lines, true); }
  private facts(): Record<string, Fact> { return { ...this.play.facts(), phase: this.phase, inPhase: Math.floor(this.inPhase) }; }
  private fill(lines: readonly Line[]): Line[] {
    // While a mission is being set up it has no facts yet.
    const facts = this.play ? this.facts() : {};
    return lines.map((l) => ({ ...l, text: filled(l.text, facts) }));
  }
}

// ---- parts that every mission can use ------------------------------------------------------------

/** The pictures that belong to these choices, with the figures put in. */
export const acts = (all: readonly Act[], c: Choices, facts: Facts = {}): Frame[] =>
  all.filter((a) => !a.only || a.only.when(c)).map(({ only: _, ...f }) => ({ ...f, lines: f.lines.map((l) => ({ ...l, text: filled(l.text, { ...c, ...facts }) })) }));

/** px of the middle of a tile. */
export const at = (t: number): number => (t + 0.5) * TILE;
export const within = (u: { x: number; y: number }, p: { x: number; y: number }, tiles: number): boolean => (u.x - p.x) ** 2 + (u.y - p.y) ** 2 <= (tiles * TILE) ** 2;
export const alive = (sim: Sim, owner: PlayerId, type?: UnitType): Unit[] => [...sim.units.values()].filter((u) => !u.dead && u.owner === owner && (!type || u.type === type));

/** A squad around a tile, in rows of three. Nobody ends up inside a rock. */
export function squad(sim: Sim, owner: PlayerId, types: readonly UnitType[], tx: number, ty: number, facing = 0): Unit[] {
  return types.map((type, i) => {
    const x = tx + (i % 3) - 1, y = ty + Math.floor(i / 3), free = sim.nav.isBlocked(x, y) ? sim.nav.nearestFree(x, y) ?? { tx: x, ty: y } : { tx: x, ty: y };
    const u = sim.spawnUnit(owner, type, at(free.tx), at(free.ty));
    u.facing = u.turret = u.pfacing = u.pturret = facing;
    return u;
  });
}

/** The nearest place around a tile where a building fits. */
export function site(sim: Sim, type: BuildingType, tx: number, ty: number): { tx: number; ty: number } {
  const { w, h } = BUILDINGS[type];
  const fits = (x: number, y: number): boolean => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (sim.nav.isBlocked(i, j)) return false; return true; };
  return sim.nav.nearestFree(tx, ty, fits) ?? { tx, ty };
}
export const raise = (sim: Sim, owner: PlayerId, type: BuildingType, tx: number, ty: number): Building => { const p = site(sim, type, tx, ty); return sim.spawnBuilding(owner, type, p.tx, p.ty, true); };

/** Sends those who have nothing to do at whatever is nearest of the goals. */
export function hunt(sim: Sim, owner: PlayerId, units: readonly Unit[], goals: readonly { id: number; x: number; y: number; dead: boolean }[]): void {
  const left = goals.filter((g) => !g.dead);
  if (left.length === 0) return;
  for (const u of units) {
    if (u.dead || u.orders.length > 0 || u.target) continue;
    const g = left.reduce((a, b) => ((b.x - u.x) ** 2 + (b.y - u.y) ** 2 < (a.x - u.x) ** 2 + (a.y - u.y) ** 2 ? b : a));
    sim.issue(within(u, g, 5) && sim.canSee(owner, sim.entity(g.id) ?? u) && sim.entity(g.id) ? { c: 'attack', player: owner, units: [u.id], target: g.id } : { c: 'amove', player: owner, units: [u.id], x: g.x, y: g.y });
  }
}
/** Whoever is not to fight any more: nobody shoots, nobody is shot at. */
export function truce(sim: Sim, owner: PlayerId, units: readonly Unit[]): void {
  for (const u of units) { u.holdFire = true; u.target = 0; }
  sim.issue({ c: 'stop', player: owner, units: units.map((u) => u.id) });
}
/** Lines with their stage direction. */
export const scene = (cue: string, ...lines: Line[]): Scene => ({ cue, lines });
