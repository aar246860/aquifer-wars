import { BUILDINGS, UNITS, buildingFor, type BuildingDef } from '../data';
import { TILE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { Building, Entity, Unit } from '../engine/types';
import { AiPlayer, dist, sec, strength, type Plan, type Site } from './ai';

type Pt = { x: number; y: number };
const NODE = buildingFor('stochastics', 'supply'), POOL = buildingFor('stochastics', 'barracks');

/** Nodes carry the field this share of the way to the enemy, one step at a time. */
const FORWARD = { limit: 0.3, after: 270, step: 6 };
/** With kriging every node is a front of its own: further out, and more of them. */
const SURVEY = { limit: 0.5, step: 8 };
/** Melee has to get there first: how much stronger the swarm wants to be before it meets an enemy away from home. */
const ODDS = 1;
/** Smallest swarm that charges when it is shelled. */
const CHARGE = 12;
/** A pool spends less a second than any other barracks: seconds from which there is a second, a third and a fourth one. */
const POOLS = [50, 100, 170];
/** Swarms that go for the workers while the army keeps everybody else busy. */
const RAID = { first: 250, gap: 60, size: 8, longest: 45, most: 9 };

/** Spreads the field towards the enemy, bites at the workers from several sides and hides lurkers where the enemy will come through. */
export class StochasticsAI extends AiPlayer {
  protected readonly heavy = 'lurker';
  protected override readonly special = 'braid';
  protected override readonly specials = 4;
  protected override readonly linePerSpecial = 3;
  protected override readonly specialFrom = 12;
  protected override readonly screen = 16;
  protected override readonly linePerHeavy = 4;
  protected override readonly moreBarracks = 3;
  protected override readonly needsHeavy = false;
  raids = 0;
  private raid: { ids: number[]; until: number } | null = null;
  private nextRaid = 0;

  protected override begin(sim: Sim): void { super.begin(sim); this.nextRaid = Math.max(this.when(this.style.raidFrom ?? RAID.first), sim.truce?.until ?? 0); }
  private readonly lastContact = new Map<number, number>();

  // ---- field -------------------------------------------------------------------------------

  private posts(buildings: Building[], halls: Building[]): Building[] {
    return [...buildings.filter((b) => b.type === NODE.id), ...halls.slice(0, 1)];
  }

  private nextNode(sim: Sim, buildings: Building[], halls: Building[]): Site | null {
    const { step, limit } = this.reach(sim);
    return this.forwardSite(sim, NODE, this.posts(buildings, halls), step, limit);
  }
  private reach(sim: Sim): { limit: number; step: number } { return this.pilot.has(sim, 'kriging') ? SURVEY : FORWARD; }

  protected override supplySite(sim: Sim, def: BuildingDef, buildings: Building[], halls: Building[]): Site | null {
    const ready = buildings.some((b) => BUILDINGS[b.type].role === 'barracks');
    return (ready ? this.nextNode(sim, buildings, halls) : null) ?? this.findSite(sim, def, halls);
  }

  protected override extraPlans(sim: Sim, buildings: Building[], halls: Building[]): Plan[] {
    const nodes = buildings.filter((b) => b.type === NODE.id), pools = buildings.filter((b) => b.type === POOL.id).length;
    return [{
      // The pool needs one, so the first does not wait until bandwidth runs short.
      def: NODE, site: () => this.findSite(sim, NODE, halls), when: nodes.length === 0,
    }, {
      def: POOL, when: pools > 0 && POOLS.some((t, n) => pools <= n + 1 && sim.tick > this.when(t)) && this.phase !== 'attack',
    }, {
      def: NODE, site: () => this.nextNode(sim, buildings, halls),
      when: nodes.every((b) => b.done) && buildings.filter((b) => BUILDINGS[b.type].role === 'barracks').length > 1 && buildings.some((b) => BUILDINGS[b.type].role === 'extractor')
        && sim.tick > this.when(FORWARD.after) && this.phase !== 'defend' && (this.frontOf(sim, this.posts(buildings, halls))?.share ?? 1) < this.reach(sim).limit - 0.08,
    }];
  }

  /** The army waits inside the foremost field, where it is hard to hit. */
  protected override rallyPoint(sim: Sim, home: Building): Pt {
    const nodes = [...sim.buildings.values()].filter((b) => b.owner === this.me && b.type === NODE.id && b.done);
    const front = this.frontOf(sim, nodes);
    if (!front || front.share <= 0.1) return super.rallyPoint(sim, home);
    return { x: front.post.x, y: front.post.y + 2 * this.down(sim) * TILE };
  }

  // ---- raids -------------------------------------------------------------------------------

  protected override isDetached(u: Unit): boolean { return this.raid?.ids.includes(u.id) ?? false; }

  protected override detach(sim: Sim, soldiers: Unit[]): void {
    const swarm = soldiers.filter((u) => UNITS[u.type].role === 'line');
    if (!this.raid) {
      // Fresh swarms that are not on the march; they are the second front of an attack.
      if (this.raids >= RAID.most || sim.tick < this.nextRaid || this.phase !== 'attack') return;
      const free = swarm.filter((u) => u.orders.length === 0);
      if (free.length < RAID.size) return;
      this.raid = { ids: free.slice(-RAID.size).map((u) => u.id), until: sim.tick + sec(RAID.longest) };
      this.raids++;
    }
    const { raid } = this, squad = swarm.filter((u) => raid.ids.includes(u.id)), n = squad.length;
    const middle = squad.reduce((m, u) => ({ x: m.x + u.x / n, y: m.y + u.y / n }), { x: 0, y: 0 });
    const guards = [...sim.units.values()].filter((e) => sim.foes(e.owner, this.me) && UNITS[e.type].role !== 'worker' && sim.canSee(this.me, e) && dist(e, middle) < 8 * TILE);
    if (n <= raid.ids.length / 2 || strength(sim, guards) > 0.4 * strength(sim, squad) || sim.tick > raid.until) {
      this.raid = null;
      this.nextRaid = sim.tick + sec(RAID.gap);
      const home = [...sim.buildings.values()].find((b) => b.owner === this.me);
      if (n > 0 && home) this.issue(sim, { c: 'move', player: this.me, units: squad.map((u) => u.id), ...this.rallyPoint(sim, home) });
      return;
    }
    const goal = this.prey(sim, middle), movers = squad.filter((u) => !u.target && !this.headedTo(u, goal));
    if (movers.length > 0) this.issue(sim, { c: 'amove', player: this.me, units: movers.map((u) => u.id), x: goal.x, y: goal.y });
  }

  // ---- ultimate ----------------------------------------------------------------------------

  /** At the height of a fight: enough of the swarm in contact, and something in sight that is worth it. */
  protected aimUltimate(sim: Sim, soldiers: Unit[], foes: Entity[]): Pt | null {
    const busy = this.fighting(sim, soldiers);
    if (busy.length < 6) return null;
    const near = foes.filter((e) => busy.some((u) => dist(u, e) < 7 * TILE));
    const worth = near.reduce((s, e) => s + (e.kind === 'building' ? 2 : 1), 0);
    return worth >= 4 ? { x: near[0].x, y: near[0].y } : null;
  }

  // ---- lurkers -----------------------------------------------------------------------------

  protected micro(sim: Sim, soldiers: Unit[], foes: Entity[]): void {
    for (const id of this.lastContact.keys()) if (!sim.units.has(id)) this.lastContact.delete(id);
    const waiting = this.phase !== 'attack' && this.phase !== 'defend';
    for (const u of soldiers) {
      if (!UNITS[u.type].burrow || u.modeTimer > 0) continue;
      const near = foes.reduce((m, e) => Math.min(m, sim.gap(u, e)), Infinity) / TILE;
      if (near < 6) this.lastContact.set(u.id, sim.tick);
      // Between waves it lies in ambush wherever it was posted.
      const posted = waiting && u.orders.length === 0 && !u.moving;
      const down = u.mode === 'burrowed';
      const want = near <= 5.2 || posted || (down && sim.tick - (this.lastContact.get(u.id) ?? -Infinity) < sec(3));
      if (want !== down) this.issue(sim, { c: 'toggleMode', player: this.me, units: [u.id] });
    }
  }

  /** Few of them die for nothing: far from home the swarm fights with enough of its kind or not at all. */
  protected override accepts(sim: Sim, free: Unit[], threats: Entity[], at: Entity, home: Building): boolean {
    return dist(at, home) < 10 * TILE || strength(sim, free) > ODDS * strength(sim, threats);
  }

  /** Shells from beyond its sight: standing there is the worst answer, and going home the second worst. */
  protected override eager(sim: Sim, free: Unit[]): boolean {
    const shelled = free.filter((u) => !u.target && u.orders.length === 0 && sim.tick - u.lastCombat < sec(1.5));
    return shelled.length >= 2 && free.length >= CHARGE;
  }

  protected override broken(sim: Sim, party: Unit[]): boolean { return this.outmatched(sim, party); }

  protected override waveSize(wave: number): number { return Math.round(super.waveSize(wave) * 5); }
}
