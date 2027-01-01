import { UNITS } from '../../data';
import { TILE } from '../../engine/constants';
import type { Sim } from '../../engine/sim';
import type { Building, Command, Unit } from '../../engine/types';
import type { Point } from './optics';

/** One row of the tables of the council. */
export interface Station { id: string; name: string; ours?: boolean; seven?: boolean }
/** A figure that rises from the ground and fades. */
export interface Float { x: number; y: number; text: string; color: string; at: number }

/**
 * What the arc changes about a match, and all of it from outside: the engine runs as it is, and this lies around one of its matches.
 * Tax is taken after a load has come in. A station that is exempt cannot be seen by the other side, so nobody shoots at it.
 * Friends fight by themselves and do not listen to the player.
 */
export class World {
  readonly exempt = new Set<number>();
  readonly guests = new Set<number>();
  /** Things that stand where they are; the order to go somewhere turns them. */
  readonly turned = new Map<number, (to: Point) => void>();
  /** Halls that are not ours to give orders to. */
  readonly closed = new Set<number>();
  readonly floats: Float[] = [];
  /** Percent. */
  levy = 0;
  taxed = 0;
  /** Loads that came in without a tax. */
  free = 0;
  private owed = { data: 0, compute: 0 };
  private readonly raw: (cmd: Command) => void;

  constructor(readonly sim: Sim) {
    this.raw = sim.issue.bind(sim);
    const see = sim.canSee.bind(sim), used = sim.bandwidthUsed.bind(sim);
    sim.canSee = (p, e) => (this.exempt.has(e.id) ? e.owner === p : see(p, e));
    sim.issue = (cmd) => { const c = this.allowed(cmd); if (c) this.raw(c); };
    // Friends live on their own supplies.
    sim.bandwidthUsed = (p) => used(p) - (p === 0 ? [...this.guests, ...this.turned.keys()].reduce((n, id) => { const u = sim.units.get(id); return u && !u.squad && !u.dead ? n + UNITS[u.type].bandwidth : n; }, 0) : 0);
  }

  /** Orders of the player reach neither friends nor anything that is fixed to its place. */
  private allowed(cmd: Command): Command | null {
    if (cmd.player === 0 && 'building' in cmd && this.closed.has(cmd.building)) return null;
    if (cmd.player !== 0 || !('units' in cmd)) return cmd;
    if (cmd.c === 'move' || cmd.c === 'amove' || cmd.c === 'patrol') for (const id of cmd.units) this.turned.get(id)?.({ x: cmd.x, y: cmd.y });
    if (cmd.c === 'attack' || cmd.c === 'gather') { const at = this.sim.entity(cmd.target) ?? this.sim.resources.get(cmd.target); if (at) for (const id of cmd.units) this.turned.get(id)?.(at); }
    const units = cmd.units.filter((id) => !this.guests.has(id) && !this.turned.has(id));
    return units.length > 0 ? { ...cmd, units } : null;
  }
  /** Orders to friends. */
  direct(cmd: Command): void { this.raw(cmd); }
  invite(units: readonly Unit[]): Unit[] { for (const u of units) this.guests.add(u.id); return [...units]; }
  /** They are ours from now on. */
  release(units: readonly Unit[]): void { for (const u of units) this.guests.delete(u.id); }

  /** Loads of this tick. `free`: halls at which nothing is taken. */
  collect(now: number, free: readonly Building[] = []): { taxed: number; free: number } {
    const { sim } = this, seen = { taxed: 0, free: 0 };
    for (const ev of sim.events) {
      if (ev.e !== 'deposit' || ev.owner !== 0) continue;
      if (free.some((b) => sim.edgeDistance(ev.x, ev.y, b) < 2 * TILE)) {
        seen.free++; this.free++;
        this.float(ev.x, ev.y, `+${ev.amount}　0%`, '#8CF0B0', now);
        continue;
      }
      if (this.levy <= 0) continue;
      const share = (ev.amount * this.levy) / 100, me = sim.players[0];
      seen.taxed++;
      this.taxed += share;
      this.owed[ev.res] += share;
      const whole = Math.floor(this.owed[ev.res]);
      this.owed[ev.res] -= whole;
      me[ev.res] = Math.max(0, me[ev.res] - whole);
      this.float(ev.x, ev.y, `−${share.toFixed(1)}`, '#FF8A7D', now);
    }
    while (this.floats[0] && now - this.floats[0].at > 1.6) this.floats.shift();
    return seen;
  }
  float(x: number, y: number, text: string, color: string, at: number): void { this.floats.push({ x, y, text, color, at }); }

  /** The council helps itself: never below zero. */
  seize(amount: number): number { const me = this.sim.players[0], n = Math.min(Math.floor(me.data), amount); me.data -= n; return n; }
  /** A gift of the council. */
  grant(amount: number): void { this.sim.players[0].data += amount; }

  /** Whoever may not fall or be pushed away stands as on the first day. */
  settle(): void { for (const id of this.exempt) { const b = this.sim.entity(id); if (b) { b.hp = b.maxHp; b.shield = b.maxShield; } } }
}
