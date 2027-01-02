import { BUILDINGS, UNITS, buildingFor, type BuildingDef } from '../data';
import { calibration } from '../engine/agents';
import { TILE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { Building, Entity, Unit } from '../engine/types';
import { AiPlayer, crowd, dist, sec, strength, type Plan, type Site } from './ai';

type Pt = { x: number; y: number };
const CACHE = buildingFor('agents', 'supply');

/** Caches carry the calibration this share of the way to the enemy, one step at a time. */
const FORWARD = { limit: 0.55, after: 100, step: 9 };
/** Where nothing fits within one step, as at a river, the longest one that leaves no gap between the two fields. */
const LEAP = 2 * CACHE.calibration! - 1;
/** The early harassment: a few black boxes against the workers of the other side. */
const RAID = { first: 120, gap: 60, size: 4, longest: 40, most: 3 };
/** Single units break off to cool above `hot`; a whole squad pulls back above `squad`. */
const DRIFT = { hot: 72, squad: 60, sane: 12 };

interface Raid { ids: number[]; state: 'go' | 'cool'; until: number }

/**
 * Rushes with black boxes, pushes token caches ahead of the front so they stay calibrated,
 * then marches with guards whose rings the black boxes never leave for long.
 */
export class AgentsAI extends AiPlayer {
  protected readonly heavy = 'pinn';
  protected override readonly special = 'graph';
  protected override readonly screen = 5;
  protected override readonly moreBarracks = 1;
  raids = 0;
  private raid: Raid | null = null;
  private nextRaid = 0;

  protected override begin(sim: Sim): void { super.begin(sim); this.nextRaid = Math.max(this.when(this.style.raidFrom ?? RAID.first), sim.truce?.until ?? 0); }
  private readonly cooling = new Set<number>();

  // ---- caches ------------------------------------------------------------------------------

  private posts(buildings: Building[], halls: Building[]): Building[] {
    return [...buildings.filter((b) => b.type === CACHE.id), ...halls.slice(0, 1)];
  }

  /** The next post towards the enemy; it may lie across a river that a normal step does not span. */
  private nextPost(sim: Sim, def: BuildingDef, buildings: Building[], halls: Building[]): Site | null {
    const posts = this.posts(buildings, halls);
    return this.forwardSite(sim, def, posts, FORWARD.step, FORWARD.limit) ?? this.forwardSite(sim, def, posts, LEAP, FORWARD.limit);
  }

  protected override supplySite(sim: Sim, def: BuildingDef, buildings: Building[], halls: Building[]): Site | null {
    const ready = buildings.some((b) => BUILDINGS[b.type].role === 'barracks');
    return (ready ? this.nextPost(sim, def, buildings, halls) : null) ?? this.findSite(sim, def, halls);
  }

  protected override extraPlans(sim: Sim, buildings: Building[], halls: Building[]): Plan[] {
    const caches = buildings.filter((b) => b.type === CACHE.id);
    return [{
      def: CACHE, site: () => this.nextPost(sim, CACHE, buildings, halls),
      when: caches.every((b) => b.done) && buildings.some((b) => BUILDINGS[b.type].role === 'extractor') && sim.tick > this.when(FORWARD.after)
        && this.phase !== 'defend' && (this.frontOf(sim, this.posts(buildings, halls))?.share ?? 1) < FORWARD.limit - 0.08,
    }];
  }

  /** The army waits at the foremost cache, under calibration. */
  protected override rallyPoint(sim: Sim, home: Building): Pt {
    const caches = [...sim.buildings.values()].filter((b) => b.owner === this.me && b.type === CACHE.id && b.done);
    const front = this.frontOf(sim, caches);
    if (!front || front.share <= 0.1) return super.rallyPoint(sim, home);
    const { post } = front, side = this.down(sim);
    return { x: post.x, y: post.y + side * 2 * TILE };
  }

  // ---- raids -------------------------------------------------------------------------------

  /** Crawlers never hallucinate, so one of them makes the ground familiar before the black boxes cross it. */
  protected override pickScout(workers: Unit[], soldiers: Unit[]): Unit | undefined {
    return workers.length >= 7 ? workers.find((w) => !w.cargo && w.orders[0]?.t === 'gather') : super.pickScout(workers, soldiers);
  }

  protected override isDetached(u: Unit): boolean { return this.raid?.ids.includes(u.id) ?? false; }

  protected override detach(sim: Sim, soldiers: Unit[], buildings: Building[]): void {
    const boxes = soldiers.filter((u) => UNITS[u.type].ood);
    if (!this.raid) {
      if (this.raids >= RAID.most || sim.tick < this.nextRaid || boxes.length < RAID.size || this.phase === 'attack' || this.phase === 'defend') return;
      this.raid = { ids: boxes.slice(0, RAID.size).map((u) => u.id), state: 'go', until: sim.tick + sec(RAID.longest) };
      this.raids++;
    }
    const { raid } = this;
    const squad = boxes.filter((u) => raid.ids.includes(u.id));
    const middle = squad.reduce((m, u) => ({ x: m.x + u.x / squad.length, y: m.y + u.y / squad.length }), { x: 0, y: 0 });
    const guards = [...sim.units.values()].filter((e) => sim.foes(e.owner, this.me) && UNITS[e.type].role !== 'worker' && sim.canSee(this.me, e) && dist(e, middle) < 9 * TILE);
    if (squad.length <= raid.ids.length / 2 || strength(sim, guards) > 0.7 * strength(sim, squad) || sim.tick > raid.until) {
      this.raid = null;
      this.nextRaid = sim.tick + sec(RAID.gap);
      if (squad.length > 0) {
        const home = this.shelter(sim, middle, buildings);
        this.issue(sim, { c: 'move', player: this.me, units: squad.map((u) => u.id), x: home.x, y: home.y });
      }
      return;
    }
    const mean = squad.reduce((s, u) => s + u.ood, 0) / squad.length;
    if (raid.state === 'go' && mean > DRIFT.squad) raid.state = 'cool';
    else if (raid.state === 'cool' && mean < DRIFT.sane) raid.state = 'go';
    if (raid.state === 'cool') {
      const home = this.shelter(sim, middle, buildings);
      const away = squad.filter((u) => u.orders[0]?.t !== 'move' && dist(u, home) > 4 * TILE);
      if (away.length > 0) this.issue(sim, { c: 'move', player: this.me, units: away.map((u) => u.id), x: home.x, y: home.y });
      return;
    }
    const goal = this.prey(sim, middle);
    const movers = squad.filter((u) => !u.target && !this.headedTo(u, goal));
    if (movers.length > 0) this.issue(sim, { c: 'amove', player: this.me, units: movers.map((u) => u.id), x: goal.x, y: goal.y });
  }

  // ---- calibration -------------------------------------------------------------------------

  /** The closest place that keeps a black box in distribution: a guard, a cache or the hall. */
  private shelter(sim: Sim, from: Pt, buildings: Building[]): Pt {
    let best: Pt = from, d = Infinity;
    const consider = (e: Pt): void => { const k = dist(e, from); if (k < d) { d = k; best = e; } };
    for (const b of buildings) if (b.done && BUILDINGS[b.type].calibration) consider(b);
    for (const u of sim.units.values()) if (u.owner === this.me && UNITS[u.type].calibration && !u.squad) consider(u);
    return { x: best.x, y: best.y };
  }

  /** Guards lead; black boxes stay with the guard in front instead of running ahead of its ring. */
  protected override march(sim: Sim, party: Unit[], goal: Pt): void {
    const guards = party.filter((u) => UNITS[u.type].calibration), boxes = party.filter((u) => !UNITS[u.type].calibration);
    if (guards.length === 0) { super.march(sim, party, goal); return; }
    super.march(sim, guards, goal);
    const lead = guards.reduce((a, b) => (dist(b, goal) < dist(a, goal) ? b : a));
    const l = dist(lead, goal) || 1, ahead = Math.min(2.5 * TILE, l);
    const spot = { x: lead.x + ((goal.x - lead.x) / l) * ahead, y: lead.y + ((goal.y - lead.y) / l) * ahead };
    const stray = boxes.filter((u) => !u.target && dist(u, spot) > 2.5 * TILE && !(u.orders[0]?.t === 'amove' && dist(u.orders[0].group ?? u.orders[0], spot) < 2 * TILE));
    if (stray.length > 0) this.issue(sim, { c: 'amove', player: this.me, units: stray.map((u) => u.id), ...spot });
  }

  /** Caches can be rebuilt, squads fed in one by one cannot: far from home only a fight worth taking is taken. */
  protected override accepts(sim: Sim, free: Unit[], threats: Entity[], at: Entity, home: Building): boolean {
    return dist(at, home) < 11 * TILE || strength(sim, free) > 0.9 * strength(sim, threats);
  }

  /** Without a guard the wave melts down in the field: go home unless it is already winning. */
  protected override broken(sim: Sim, party: Unit[]): boolean {
    if (party.some((u) => UNITS[u.type].calibration)) return false;
    const foes = [...sim.units.values()].filter((e) => sim.foes(e.owner, this.me) && UNITS[e.type].role !== 'worker' && sim.canSee(this.me, e) && party.some((u) => dist(e, u) < 9 * TILE));
    return foes.length * 2 > party.length;
  }

  // ---- ultimate ----------------------------------------------------------------------------

  /** Behind the lines: enemy workers in sight, or else the rams and guards of an army that is busy with ours. */
  protected aimUltimate(sim: Sim, soldiers: Unit[], foes: Entity[]): Pt | null {
    const workers = [...sim.units.values()].filter((e) => sim.foes(e.owner, this.me) && UNITS[e.type].role === 'worker' && sim.canSee(this.me, e));
    const line = crowd(workers, 5);
    if (line && line.sum >= 2) return line.at;
    if (this.fighting(sim, soldiers).length < 4) return null;
    const spot = crowd(foes.filter((e) => e.kind === 'unit'), 4, (e) => (e.kind === 'unit' && UNITS[e.type].role !== 'line' ? 2 : 1));
    return spot && spot.sum >= 4 ? spot.at : null;
  }

  /** Whoever has nothing to shoot at goes for the closest worker in sight, then for the enemy wells. */
  protected override lead(sim: Sim, squad: Unit[]): void {
    for (const u of squad) {
      if (u.target || u.runaway > 0) continue;
      const goal = this.prey(sim, u);
      if (!this.headedTo(u, goal)) this.issue(sim, { c: 'amove', player: this.me, units: [u.id], x: goal.x, y: goal.y });
    }
  }

  protected micro(sim: Sim, soldiers: Unit[], _foes: Entity[]): void {
    const buildings = [...sim.buildings.values()].filter((b) => b.owner === this.me);
    for (const id of this.cooling) if (!sim.units.has(id)) this.cooling.delete(id);
    for (const u of soldiers) {
      if (!UNITS[u.type].ood || u.runaway > 0) continue;
      if (u.ood >= DRIFT.hot && !calibration(sim, u)) this.cooling.add(u.id);
      else if (u.ood <= DRIFT.sane) this.cooling.delete(u.id);
      if (!this.cooling.has(u.id) || calibration(sim, u)) continue;
      // A few steps back towards the next shelter: out of the fight, not out of the war.
      const to = this.shelter(sim, u, buildings), l = dist(to, u) || 1, k = Math.min(1, (5 * TILE) / l);
      this.issue(sim, { c: 'move', player: this.me, units: [u.id], x: u.x + (to.x - u.x) * k, y: u.y + (to.y - u.y) * k });
    }
  }

  protected override waveSize(wave: number): number { return super.waveSize(wave) + 2; }
}
