import { AIRBORNE, BUILDINGS, DETECTION, UNITS, type BuildingType, type UnitType, type WeaponDef } from '../../data';
import { BRANCHES, type BranchDef, type BranchId, type PowerSpec } from '../../data/branches';
import { TILE, secs } from '../constants';
import { drain } from '../combat';
import { cos, sin } from '../exact';
import { Prng } from '../prng';
import { beyond } from '../ruleset';
import type { Sim } from '../sim';
import type { Building, Entity, Notice, PlayerId, Resource, Unit } from '../types';
import { MEMORY, REFRESH, Trails, freshExtra, wipe, type Active, type Extra, type Point, type Trait } from './hooks';
import { morphTrait } from './morphs';
import { POWERS } from './powers';
import { ruleTrait } from './rules';

export type { Active, Extra } from './hooks';

/** The hooks that are asked for by the hundred in every tick, each with the traits that take part in it. */
type Listed = 'born' | 'tick' | 'refresh' | 'pace' | 'fires' | 'misses' | 'deflects' | 'strike' | 'struck' | 'dealt' | 'felt' | 'output';
const LISTED: readonly Listed[] = ['born', 'tick', 'refresh', 'pace', 'fires', 'misses', 'deflects', 'strike', 'struck', 'dealt', 'felt', 'output'];
type Lists = Record<Listed, Trait[]>;
const none = (): Lists => Object.fromEntries(LISTED.map((k) => [k, [] as Trait[]])) as Lists;

/** How far a side is. */
export interface Stage {
  /** Chosen, and with that the other one is locked. */
  branch: BranchId | null;
  /** Ticks of research left; it is in force once `ready`. */
  left: number; ready: boolean; readyAt: number;
  /** Tick from which the power can be called. */
  powerAt: number;
  /** Phantoms that stand right now. */
  phantoms: number;
  traits: Trait[];
}
const freshStage = (): Stage => ({ branch: null, left: 0, ready: false, readyAt: 0, powerAt: 0, phantoms: 0, traits: [] });
const USUAL = { chance: 1, more: 0 } as const, ORDER = [true, false] as const;

/** Everything about the second stage of a match. `Sim.traits` is null in a match without it. */
export class Traits {
  readonly stages: readonly Stage[];
  /** A stream of its own: the one of the match draws the same numbers with and without branches. */
  readonly rng: Prng;
  readonly trails = new Trails();
  powers: Active[] = [];
  /** Neighbours in line, by building. */
  readonly links = new Map<number, number>();
  private readonly extras = new Map<number, Extra>();
  private readonly spare: Extra[] = [];
  private readonly on: Lists[];
  private readonly all: readonly PlayerId[];
  private readonly spot: Point = { x: 0, y: 0 };
  /** What armour leaves of the hit that is being worked out. */
  private soak = 1;

  constructor(readonly sim: Sim, seed: number, players = 2) {
    this.rng = new Prng((seed ^ 0x5bd1e995) >>> 0);
    this.all = Array.from({ length: players }, (_, i) => i as PlayerId);
    this.stages = this.all.map(freshStage);
    this.on = this.all.map(none);
  }

  // ---- the choice ----------------------------------------------------------------------------

  /** The branch in force, or null. */
  branch(p: PlayerId): BranchDef | null { const s = this.stages[p]; return s.ready && s.branch ? BRANCHES[s.branch] : null; }

  /** Why this branch cannot be chosen now, or null when it can. */
  problem(p: PlayerId, id: BranchId): Notice | null {
    const { sim } = this, d = BRANCHES[id], me = sim.players[p];
    if (d.faction !== me.faction || this.stages[p].branch) return 'branchLocked';
    if (!this.hall(p)) return 'needHall';
    if (!sim.rules?.turbo) for (const role of d.requires) if (!this.owns(p, role)) return 'needStage';
    return me.data < d.data ? 'noData' : me.compute < d.compute ? 'noCompute' : null;
  }

  hall(p: PlayerId): Building | null {
    for (const b of this.sim.buildings.values()) if (b.owner === p && b.done && !b.dead && BUILDINGS[b.type].role === 'hall') return b;
    return null;
  }
  private owns(p: PlayerId, role: string): boolean {
    for (const b of this.sim.buildings.values()) if (b.owner === p && b.done && !b.dead && BUILDINGS[b.type].role === role) return true;
    return false;
  }

  choose(p: PlayerId, id: BranchId): void {
    const why = this.problem(p, id), d = BRANCHES[id], s = this.stages[p];
    if (why) { this.sim.notice(p, why); return; }
    this.sim.spend(p, d.data, d.compute);
    s.branch = id;
    s.left = secs(d.seconds / this.sim.rush.research);
    this.sim.events.push({ e: 'branch', owner: p, branch: id, ready: false });
  }

  /** For tests, pictures and trials: a branch in force without price and wait. */
  grant(p: PlayerId, id: BranchId): void {
    const s = this.stages[p];
    s.branch = id;
    s.left = 0;
    this.start(p);
  }

  private start(p: PlayerId): void {
    const s = this.stages[p], d = BRANCHES[s.branch!];
    s.ready = true;
    s.readyAt = this.sim.tick;
    s.traits = [...d.rules.map(ruleTrait), morphTrait(d.morph)];
    const lists = none();
    for (const k of LISTED) for (const t of s.traits) if (t[k]) lists[k].push(t);
    this.on[p] = lists;
    for (const u of this.sim.units.values()) if (u.owner === p && !u.dead) for (const t of lists.born) t.born!(this, u, this.of(u));
    this.refresh();
    this.sim.events.push({ e: 'branch', owner: p, branch: d.id, ready: true });
  }

  // ---- state of a unit -----------------------------------------------------------------------

  of(u: { id: number }): Extra {
    let x = this.extras.get(u.id);
    if (!x) { x = this.spare.pop() ?? freshExtra(); this.extras.set(u.id, x); }
    return x;
  }
  born(u: Unit): void { const x = this.of(u); for (const t of this.on[u.owner].born) t.born!(this, u, x); }
  gone(u: Unit): void {
    const x = this.extras.get(u.id);
    if (!x) return;
    if (x.phantom) this.stages[u.owner].phantoms--;
    this.extras.delete(u.id);
    this.spare.push(wipe(x));
  }
  /** A realisation of this unit steps out beside it: weaker, soon gone, and it needs no bandwidth. */
  phantom(u: Unit, seconds: number, body: number): boolean {
    const { sim } = this, a = this.rng.range(0, Math.PI * 2), x = u.x + cos(a) * (u.r * 2 + 4), y = u.y + sin(a) * (u.r * 2 + 4);
    if (sim.nav.isBlockedAt(x, y)) return false;
    const o = sim.spawnUnit(u.owner, u.type, x, y), first = u.orders[0];
    o.maxHp = Math.max(1, Math.round(o.maxHp * body)); o.hp = o.maxHp;
    o.squad = { until: sim.tick + secs(seconds), core: 0 };
    o.facing = o.pfacing = u.facing; o.turret = o.pturret = u.turret;
    o.abilityCd = secs(seconds);
    if (first && (first.t === 'amove' || first.t === 'move')) o.orders = [{ t: 'amove', x: first.x, y: first.y }];
    this.of(o).phantom = true;
    this.stages[u.owner].phantoms++;
    this.trails.add('split', u.owner, sim.tick, u.x, u.y, x, y);
    return true;
  }
  /** What a power does to the splitting of this unit: factor on the chance, and how many phantoms more there may be. */
  splits(u: Unit): { chance: number; more: number } {
    for (const a of this.powers) if (this.works(a)) { const s = POWERS[a.kind].splits?.(this, a, u); if (s) return s; }
    return USUAL;
  }
  /** Splits because it was told to. False when there is no room for one more. */
  split(u: Unit): boolean {
    for (const { phantoms: n } of this.stages[u.owner].traits) {
      if (!n || this.stages[u.owner].phantoms >= n.cap + this.splits(u).more) continue;
      // Beside a rock some sides are taken.
      for (let i = 0; i < 4; i++) if (this.phantom(u, n.seconds, n.body)) return true;
    }
    return false;
  }
  /** A phantom that falls together before its time. */
  vanish(u: Unit): void { u.dead = true; this.sim.events.push({ e: 'collapse', owner: u.owner, id: u.id, x: u.x, y: u.y }); }
  isPhantom(e: Entity): boolean { return e.kind === 'unit' && (this.extras.get(e.id)?.phantom ?? false); }

  // ---- time ----------------------------------------------------------------------------------

  step(): void {
    const { sim } = this, { tick } = sim;
    for (const p of this.all) {
      const s = this.stages[p];
      if (s.branch && !s.ready && this.hall(p) && --s.left <= 0) this.start(p);
      for (const t of this.on[p].tick) t.tick!(this, p);
    }
    if (this.powers.length > 0) {
      for (const a of this.powers) {
        const rule = POWERS[a.kind];
        if (tick === a.from) rule.begin?.(this, a);
        if (tick >= a.from && tick < a.until) rule.tick?.(this, a);
        if (tick === a.until) rule.end?.(this, a);
      }
      if (this.powers.some((a) => tick >= a.until)) this.powers = this.powers.filter((a) => tick < a.until);
    }
    if (tick % REFRESH === 0) { this.settle(); this.refresh(); }
  }

  private refresh(): void { for (const first of ORDER) for (const p of this.all) for (const t of this.on[p].refresh) if (!!t.first === first) t.refresh!(this, p); }

  /** Pays what was put off, and holds up the skills of whoever lags. */
  private settle(): void {
    const { tick, units } = this.sim;
    for (const u of units.values()) {
      if (u.dead) continue;
      const x = this.of(u);
      if (x.lagUntil > tick && u.abilityCd > 0) u.abilityCd += Math.round((REFRESH / 2) * (1 - this.relief(u, 0)));
      if (x.owed <= 0) continue;
      const pay = Math.min(x.owed, x.owed * (REFRESH / Math.max(REFRESH, x.owedUntil - tick)));
      x.owed = x.owed - pay < 0.05 ? 0 : x.owed - pay;
      drain(this.sim, u, pay, this.sim.rival(u.owner));
    }
  }

  // ---- the power -----------------------------------------------------------------------------

  powerProblem(p: PlayerId): Notice | null {
    const d = this.branch(p);
    if (!d) return 'needBranch';
    if (!this.hall(p)) return 'needHall';
    if (this.sim.tick < this.stages[p].powerAt) return 'onCooldown';
    return this.sim.players[p].compute < d.power.compute ? 'noCompute' : null;
  }

  /** Why it cannot be called at this place. */
  placeProblem(p: PlayerId, x: number, y: number): Notice | null {
    const fog = this.sim.fog[p];
    if (fog.at(Math.floor(x / TILE), Math.floor(y / TILE)) === 0) return 'unexplored';
    return this.branch(p)?.power.sight && !fog.visibleAt(x, y) ? 'unseen' : null;
  }

  call(p: PlayerId, x: number, y: number): void {
    const { sim } = this, d = this.branch(p)?.power, rule = d && POWERS[d.kind];
    const why = this.powerProblem(p) ?? this.placeProblem(p, x, y);
    if (why || !d || !rule) { sim.notice(p, why ?? 'needBranch'); return; }
    const target = rule.aims ? rule.aims(this, p, x, y) : 0;
    if (rule.aims && !target) { sim.notice(p, 'noTarget'); return; }
    sim.players[p].compute -= d.compute;
    sim.players[p].stats.ultimates++;
    this.stages[p].powerAt = sim.tick + secs(d.cooldown / sim.rush.cooldown);
    const at = this.bend(p, x, y) ?? { x, y }, from = sim.tick + Math.max(1, secs(d.warn));
    this.powers.push({ id: sim.newId(), kind: d.kind, owner: p, x: at.x, y: at.y, at: sim.tick, from, until: from + Math.max(1, secs(d.lasts)), target, done: 0, todo: 0 });
    sim.events.push({ e: 'power', owner: p, branch: this.stages[p].branch!, x: at.x, y: at.y });
  }
  spec(a: Active): PowerSpec { return BRANCHES[this.stages[a.owner].branch!].power; }
  /** Within its reach, and not behind the barrier of a ceasefire. */
  inside(a: Active, x: number, y: number): boolean { return !(this.sim.truce && beyond(this.sim, a.owner, x, y)) && (a.x - x) ** 2 + (a.y - y) ** 2 <= (this.spec(a).radius * TILE) ** 2; }
  private works(a: Active): boolean { return this.sim.tick >= a.from && this.sim.tick < a.until; }

  // ---- what the engine asks -----------------------------------------------------------------

  weapon(u: Unit): WeaponDef | null {
    for (const t of this.stages[u.owner].traits) { const w = t.weapon?.(this, u); if (w) return w; }
    return null;
  }

  private relief(u: Unit, factor: number): number {
    for (const t of this.stages[u.owner].traits) if (t.relief) factor = t.relief(factor);
    return factor;
  }

  /** Factor on the speed; `slow` is what the ground makes of it. */
  pace(u: Unit, slow: number): number {
    if (this.footloose(u)) slow = 1;
    // Whatever a power does to the water holds up everybody.
    for (const a of this.powers) if (this.works(a)) { const f = POWERS[a.kind].pace; if (f) slow *= f(this, a, u); }
    let k = slow < 1 ? this.relief(u, slow) : slow;
    const x = this.of(u);
    for (const t of this.on[u.owner].pace) k *= t.pace!(this, u, x);
    return k;
  }

  /** Factor on the rate of fire of the shot that leaves now. */
  fires(u: Unit, noise: number): number {
    const x = this.of(u);
    let k = this.relief(u, noise);
    if (x.lagUntil > this.sim.tick) k *= this.relief(u, x.lagRate);
    for (const t of this.on[u.owner].fires) k *= t.fires!(this, u, x);
    return k;
  }

  footloose(u: Unit): boolean { for (const t of this.stages[u.owner].traits) if (t.footloose?.(u)) return true; return false; }
  /** Shots of this side go straight: nothing deflects them and no wall throws them back. */
  walls(p: PlayerId): number { let k = 1; for (const t of this.stages[p].traits) k *= t.walls ?? 1; return k; }
  unbent(p: PlayerId): boolean { for (const t of this.stages[p].traits) if (t.unbent) return true; return false; }
  turnRate(u: Unit, usual: number): number { for (const t of this.stages[u.owner].traits) if (t.turnRate) usual = Math.min(usual, t.turnRate(u)); return usual; }
  drift(u: Unit): number { let k = 1; for (const t of this.stages[u.owner].traits) if (t.drift) k *= t.drift(u); return k; }
  haste(u: Unit): number { let k = 1; for (const t of this.stages[u.owner].traits) if (t.haste) k *= t.haste(u); return k; }
  toggle(u: Unit): boolean { for (const t of this.stages[u.owner].traits) if (t.toggle?.(this, u, this.of(u))) return true; return false; }

  /** Is it in the second of its two stances? */
  second(u: Unit): boolean { return u.mode === 'implicit' || (this.extras.get(u.id)?.alt ?? false); }

  /** Stands in a zone of the other side that takes its attention away. */
  jammed(u: Unit, x: Extra): boolean {
    const from = x.zones & this.sim.foeBits[u.owner];
    if (from === 0) return false;
    for (const foe of this.all) if (from & (1 << foe)) for (const t of this.stages[foe].traits) if (t.jams) return true;
    return false;
  }

  /** Nobody can see or hit it. */
  apart(u: Unit): boolean { return (this.extras.get(u.id)?.apart ?? 0) > this.sim.tick; }
  /** Does not shoot now. */
  quiet(u: Unit): boolean { const x = this.extras.get(u.id); return !!x && (x.hidden || x.waits); }
  /** Hides, and looks for nobody: it would walk into their arms. */
  lurks(u: Unit): boolean { return this.extras.get(u.id)?.hidden ?? false; }
  /** Does something that everybody can see. */
  unveil(u: Unit): void { const x = this.extras.get(u.id); if (x?.hidden) { x.hidden = x.alt = false; x.turnedAt = this.sim.tick; this.sim.events.push({ e: 'mode', id: u.id, x: u.x, y: u.y, mode: u.mode }); } }
  hides(u: Unit): boolean {
    const x = this.extras.get(u.id);
    return !!x && (x.apart > this.sim.tick || (x.hidden && !x.found));
  }
  idles(u: Unit): boolean {
    if (this.apart(u)) return true;
    for (const a of this.powers) if (this.works(a) && POWERS[a.kind].idles?.(this, a, u)) return true;
    return false;
  }

  /** Does this shot at a single target miss? */
  misses(target: Entity, source: number): boolean {
    const from = this.sim.units.get(source);
    if (from && from.owner !== target.owner) for (const t of this.on[from.owner].misses) if (t.misses!(this, from, this.of(from))) return true;
    if (target.kind !== 'unit' || (from && this.unbent(from.owner))) return false;
    const x = this.of(target);
    for (const t of this.on[target.owner].deflects) if (t.deflects!(this, target, x, from)) return true;
    for (const a of this.powers) if (this.works(a) && POWERS[a.kind].deflects?.(this, a, target, from)) return true;
    return false;
  }

  /** What a hit is worth once both sides have had their say. */
  damage(to: Entity, raw: number, source: number, by: PlayerId, area: boolean, soak = 1): number {
    this.soak = soak;
    if (to.kind === 'unit' && this.apart(to)) return 0;
    const from = this.sim.units.get(source);
    let d = raw;
    if (by !== to.owner) {
      for (const t of this.on[by].strike) d = t.strike!(this, by, from, to, d, area);
      for (const a of this.powers) if (a.owner === by && this.works(a)) d = POWERS[a.kind].strike?.(this, a, by, to, d) ?? d;
    }
    for (const a of this.powers) if (a.owner === to.owner && this.works(a)) d = POWERS[a.kind].struck?.(this, a, to, d) ?? d;
    for (const t of this.on[to.owner].struck) d = t.struck!(this, to, from, d, area);
    return d;
  }

  /** What a point of this hit would cost its target. Whatever is put off or handed on is counted after armour, as it is paid without. */
  worth(to: Unit): number {
    const d = UNITS[to.type];
    return (to.shield > 0 ? 1 : this.soak) * (to.air > 0 ? AIRBORNE.bonus : 1) * (to.mode === 'implicit' && d.implicit ? d.implicit.damageFactor : 1);
  }

  /** After the hit, with what it has really taken. */
  after(to: Entity, source: number, by: PlayerId, amount: number, area: boolean): void {
    if (amount <= 0 || by === to.owner) return;
    const from = this.sim.units.get(source);
    if (to.kind === 'unit') {
      const x = this.of(to);
      this.remember(x, amount);
      for (const t of this.on[to.owner].felt) t.felt!(this, to, x, from, amount, area);
    }
    if (from) for (const t of this.on[by].dealt) t.dealt!(this, from, to, amount, area);
  }

  private remember(x: Extra, amount: number): void {
    this.forget(x);
    x.memory[x.memoryAt % MEMORY] += amount;
  }
  /** Drops the seconds that are over. */
  private forget(x: Extra): void {
    const now = Math.floor(this.sim.tick / secs(1));
    if (now - x.memoryAt >= MEMORY) x.memory.fill(0);
    else for (let s = x.memoryAt + 1; s <= now; s++) x.memory[s % MEMORY] = 0;
    x.memoryAt = now;
  }
  remembered(x: Extra): number { this.forget(x); let sum = 0; for (const m of x.memory) sum += m; return sum; }

  /** Takes over damage that was meant for somebody else, as long as that does not kill. True if it did. */
  carry(u: Unit | undefined, amount: number): boolean {
    if (!u || u.dead || amount <= 0 || this.apart(u) || u.hp + u.shield <= amount + 1) return false;
    drain(this.sim, u, amount, this.sim.rival(u.owner));
    return true;
  }

  /** Where something ends up that this side aims at a place; null if nothing moves it. */
  bend(p: PlayerId, x: number, y: number): Point | null {
    if (this.powers.length === 0) return null;
    const at = this.spot;
    at.x = x; at.y = y;
    for (const a of this.powers) if (this.sim.foes(a.owner, p) && this.works(a)) POWERS[a.kind].bend?.(this, a, p, at);
    return at.x === x && at.y === y ? null : at;
  }

  output(b: Building): number {
    for (const a of this.powers) if (this.works(a) && POWERS[a.kind].halts?.(this, a, b)) return -1;
    let n = 0;
    for (const t of this.on[b.owner].output) n += t.output!(this, b);
    return n;
  }

  /** The terms of an order as they are now. They hold until it is delivered or taken back. */
  terms(p: PlayerId, type: UnitType): { data: number; compute: number; count: number; size: number } {
    const d = UNITS[type];
    return { data: this.cost(p, d.data), compute: this.cost(p, d.compute), count: (d.batch ?? 1) + this.brood(p, type), size: this.sim.orderSize(p, type) };
  }
  cost(p: PlayerId, points: number): number { for (const t of this.stages[p].traits) if (t.price) points = Math.round(points * t.price); return points; }
  brood(p: PlayerId, type: UnitType): number { let n = 0; for (const t of this.stages[p].traits) n += t.brood?.(type) ?? 0; return n; }
  siteFree(p: PlayerId, type: BuildingType): boolean { return this.stages[p].traits.some((t) => t.siteFree?.(type)); }
  lookout(p: PlayerId, type: BuildingType, sight: number): number { for (const t of this.stages[p].traits) if (t.lookout) sight = Math.max(sight, t.lookout(type)); return sight; }
  spacing(p: PlayerId): number { let gap = 0; for (const t of this.stages[p].traits) gap = Math.max(gap, (t.spacing ?? 0) * TILE); return gap; }

  /** Is the head of this well kept from player p? Those around the buildings of the other side. */
  masked(p: PlayerId, r: Resource): boolean {
    for (const foe of this.all) {
      if (!this.sim.foes(foe, p)) continue;
      let far = 0;
      for (const t of this.stages[foe].traits) far = Math.max(far, t.masks ?? 0);
      if (far === 0) continue;
      for (const b of this.sim.buildings.values()) if (b.owner === foe && b.done && BUILDINGS[b.type].role === 'hall' && (b.x - r.x) ** 2 + (b.y - r.y) ** 2 < (far * TILE) ** 2) return true;
    }
    return false;
  }

  /** Whom the other side has found: by detectors, by nodes, or by a power. Runs after the detection of the engine. */
  detect(): void {
    const { sim } = this;
    for (const u of sim.units.values()) {
      const x = this.of(u);
      if (!x.hidden && u.mode !== 'burrowed') continue;
      let found = (x.zones & sim.foeBits[u.owner]) !== 0;
      for (const a of this.powers) if (!found && this.works(a) && POWERS[a.kind].reveals?.(this, a, u)) found = true;
      if (u.mode === 'burrowed') { u.exposed ||= found; continue; }
      x.found = found || this.spotted(u);
    }
  }
  private spotted(u: Unit): boolean {
    let near = 0, found = false;
    for (const t of this.stages[u.owner].traits) near = Math.max(near, t.betrayed ?? 0);
    this.sim.hash.forEachNear(u.x, u.y, 7 * TILE, (o) => {
      if (this.sim.foes(o.owner, u.owner) && !o.dead && this.sim.gap(u, o) <= Math.max(near, UNITS[o.type].detect ?? 0) * TILE) found = true;
    });
    if (found) return true;
    for (const b of this.sim.buildings.values()) if (this.sim.foes(b.owner, u.owner) && b.done && !b.dead && this.sim.gap(u, b) <= DETECTION[BUILDINGS[b.type].role === 'hall' ? 'hall' : 'building'] * TILE) return true;
    return false;
  }

  /** For the fingerprint of the match. */
  trace(): unknown {
    return {
      rng: this.rng.state, powers: this.powers, links: [...this.links],
      stages: this.stages.map((s) => [s.branch, s.left, s.ready, s.powerAt, s.phantoms]),
      extras: [...this.sim.units.values()].map((u) => { const x = this.of(u); return [u.id, x.owed, x.owedUntil, x.lagUntil, x.charge, x.shot, x.alt, x.waits, x.turnedAt, x.hidden, x.found, x.stackOn, x.stack, x.cloaked, x.covered, x.support, x.mates, x.partners, x.seen, x.unsure, x.guard, x.zones, x.phantom, x.apart, x.memory]; }),
    };
  }
}
