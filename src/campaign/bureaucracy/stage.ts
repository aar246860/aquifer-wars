import type { AnyStateMachine, EventFromLogic } from 'xstate';
import { DT, TILE } from '../../engine/constants';
import type { Sim } from '../../engine/sim';
import type { Unit } from '../../engine/types';
import { alive, within, type Debrief, type Director, type Play } from '../director';
import type { Line } from '../cast';
import { Chart } from './chart';
import type { Desk } from './desk';
import type { Narrator, Value } from './narrator';
import type { Point } from './optics';
import { STATIONS, t, type StationId } from './words';
import { World } from './world';

/** What the council thinks of everybody, side by side. */
export interface Board { title: string; note: string; rows: { id: StationId; name: string; value: string; hot: boolean }[] }
/** Loads and progresses that belong to this chapter alone. */
export interface Meter { id: string; label: string; value: number; text: string; state: 'calm' | 'warn' | 'down' }
export interface Look { camX: number; camY: number; w: number; h: number; scale: number }
export type Paint = (g: CanvasRenderingContext2D, now: number, calm: boolean) => void;

/** A chapter that is being played: a mission like the others, and what the panels of the council need to know. */
export interface ArcPlay extends Play {
  stage: Stage;
  board(): Board;
  meters(): Meter[];
  /** What of this chapter is drawn over the ground. */
  paint: Paint;
}
export interface Room { narrator: Narrator; desk: Desk }
type Handlers = Readonly<Record<string, () => void>>;

/** What all four chapters have in common: the chart, the script, the council and the world they act upon. */
export class Stage {
  readonly world: World;
  readonly chart: Chart<AnyStateMachine>;
  /** What the script may ask for, by name. */
  readings: Readonly<Record<string, () => Value>> = {};
  orders: Readonly<Record<string, (value: Value) => void>> = {};
  jobs: Handlers = {};
  private called: { x: number; y: number; text: string } | null = null;
  private readonly raiders: { units: Unit[]; goals: () => readonly { id: number; x: number; y: number; dead: boolean }[] }[] = [];

  constructor(readonly d: Director, readonly room: Room, readonly sim: Sim, machine: AnyStateMachine, readonly times: Readonly<Record<string, number>>, private readonly reasons: Readonly<Record<string, string>>, input?: unknown) {
    this.world = new World(sim);
    this.chart = new Chart(machine, () => sim.tick * DT, times, (a) => { if (a.type === 'tell') this.tell((a.params as { knot: string }).knot); else this.jobs[a.type]?.(); }, input);
    room.narrator.host = {
      read: (name) => this.readings[name]?.() ?? remembered(room.narrator, name),
      order: (name, value) => {
        if (name === 'levy') this.world.levy = Number(value);
        else if (name === 'tone') room.desk.tone = value as Desk['tone'];
        this.orders[name]?.(value);
      },
    };
  }

  get now(): number { return this.sim.tick * DT; }
  send(type: string): void { this.chart.send({ type } as EventFromLogic<AnyStateMachine>); }

  /** The script speaks: the council on its channel, the crew on the radio. Whoever answers the council lets it finish first. */
  tell(knot: string): void {
    const { d, room } = this, said = room.narrator.tell(knot), crew: Line[] = said.flatMap((s) => (s.by === 'crew' ? [s.line] : [])), first = said.findIndex((s) => s.by === 'crew');
    room.desk.post(said, this.now);
    if (/^m\d_lost/.test(knot)) { d.lose(this.reasons[knot], crew); return; }
    if (/^m\d_won/.test(knot)) { d.say(crew, true); d.win(); return; }
    if (crew.length === 0) return;
    if (first > 0) d.after(Math.min(3, 1.5 * first), () => d.say(crew)); else d.say(crew);
  }
  /** What the crew says while the camera is somewhere else. */
  lines(knot: string): Line[] { const said = this.room.narrator.tell(knot); this.room.desk.post(said, this.now); return said.flatMap((s) => (s.by === 'crew' ? [s.line] : [])); }

  /** Somebody is wanted at a place: the alert button names the matter and jumps there, and the map blinks. */
  call(p: Point, text: string): void { this.called = { x: p.x, y: p.y, text }; this.sim.events.push({ e: 'attacked', owner: 0, x: p.x, y: p.y, building: true }); }
  readonly alarm = (x: number, y: number): string | undefined => (this.called?.x === x && this.called.y === y ? this.called.text : undefined);

  /** Attackers on their way: first to a place, then to whatever is to be defended there. */
  raid(units: Unit[], by: Point, goals: () => readonly { id: number; x: number; y: number; dead: boolean }[]): void {
    this.sim.issue({ c: 'amove', player: 1, units: units.map((u) => u.id), x: by.x, y: by.y });
    this.raiders.push({ units, goals });
  }
  /** After every tick, before the rules of the chapter. */
  begin(free: Parameters<World['collect']>[1] = []): ReturnType<World['collect']> {
    this.world.settle();
    this.room.desk.tick(this.now);
    if (this.sim.tick % 24 === 0) for (const r of this.raiders) {
      const goals = r.goals().filter((g) => !g.dead);
      for (const u of r.units) {
        if (u.dead || u.orders.length > 0 || u.target || goals.length === 0) continue;
        const g = goals.reduce((a, b) => ((b.x - u.x) ** 2 + (b.y - u.y) ** 2 < (a.x - u.x) ** 2 + (a.y - u.y) ** 2 ? b : a)), seen = this.sim.entity(g.id);
        this.sim.issue(within(u, g, 5) && seen && this.sim.canSee(1, seen) ? { c: 'attack', player: 1, units: [u.id], target: g.id } : { c: 'amove', player: 1, units: [u.id], x: g.x, y: g.y });
      }
    }
    return this.world.collect(this.now, free);
  }

  /** Our own that fight and listen to us. */
  troops(): Unit[] { return this.own().filter((u) => u.type !== 'probe'); }
  own(): Unit[] { return alive(this.sim, 0).filter((u) => !this.world.guests.has(u.id) && !this.world.turned.has(u.id)); }
  near(units: readonly Unit[], p: Point, tiles: number): Unit[] { return units.filter((u) => within(u, p, tiles)); }
  /** They leave the picture as people who are off duty. */
  dismiss(units: readonly Unit[]): void { for (const u of units) { this.sim.units.delete(u.id); this.world.guests.delete(u.id); } }
}

/** Figures of earlier chapters, for texts between the battles. */
export function remembered(n: Narrator, name: string): Value {
  if (name === 'evidence') return n.evidence;
  if (name === 'logs') return n.memory.audit_logs_collected;
  if (name === 'objections') return n.memory.objections;
  if (name === 'compliance') return n.memory.overload_compliance;
  return 0;
}
export const board = (title: string, note: string, value: (id: StationId) => string, hot: (id: StationId) => boolean): Board => ({ title, note, rows: STATIONS.map((s) => ({ ...s, value: value(s.id), hot: hot(s.id) })) });
export const nothing: Debrief = { frames: [], choices: [], debts: [], outcome: {} };
export const percent = (u: { hp: number; maxHp: number }): string => `${Math.max(0, Math.round((100 * u.hp) / u.maxHp))}%`;
export const seconds = (s: number | null): string => t('{0} 秒', Math.ceil(s ?? 0));
export const tiles = (n: number): number => n * TILE;
