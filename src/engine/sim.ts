import {
  AQUIFER, BUILDINGS, ECONOMY, ENKF, SHIELD, SQUAD, SUBSIDENCE, THM, UNITS, buildingFor, orderBandwidth, unitFor,
  type BuildingDef, type BuildingType, type FactionId, type UnitDef, type UnitType, type WeaponDef,
} from '../data';
import { COLLAPSE_PER_TICK, REBUILD, TURBO, USUAL, type MatchRuleset } from '../data/ruleset';
import { FogMap } from '../map/fog';
import { createLayout, type MapId, type MapLayout } from '../map/mapData';
import { NavGrid, type TileRect } from '../map/navGrid';
import { FlowField } from '../map/pathfinding';
import { SpatialHash } from '../map/spatialHash';
import { interference, rechargeOf, touchesClay } from './aquifer';
import { updateUnit } from './behavior';
import { applyCommand } from './commands';
import { kill, stepProjectiles } from './combat';
import { DT, TILE, Terrain, secs, speedPerTick } from './constants';
import { updateBuilding } from './economy';
import { gatesOf, stepGround, type Gate } from './ground';
import { stepMovement } from './movement';
import { createPhysics, type AquiferPhysicsEngine, type PhysicsMode } from './physics';
import { stepStrikes } from './skills';
import { Prng } from './prng';
import { raiseBarrier, stepTruce, beyond, type Truce } from './ruleset';
import { stepDetection, swiftness } from './stochastics';
import { Traits } from './traits';
import { compacted, stepUltimates } from './ultimates';
import type {
  Building, Command, Crack, Entity, Flood, Notice, PlayerId, PlayerState, Projectile, Resource, SimEvent, Sink, Strike, Ultimate, Unit, Wall,
} from './types';
import { rooted } from './types';

export interface SimOptions {
  seed: number;
  /** One for every player: two, or as many as the map has starts. */
  factions?: readonly FactionId[];
  map?: MapId;
  /** Leave out bases and workers; tests and scenarios place their own. */
  empty?: boolean;
  /** Does the land live: clay that hollows out at the gates, and floods on the river? Otherwise only in a match with bases. */
  restless?: boolean;
  /** How the ground water is calculated. */
  physics?: PhysicsMode;
  /** Relaxation time of the ground-water flux in days, for `pde2d`. */
  tauQ?: number;
  /** Can every side choose one of its two branches? */
  branches?: boolean;
  /** Rules on top of the standard ones. */
  rules?: MatchRuleset;
}

const freshStats = () => ({
  mined: 0, trained: 0, built: 0, unitsLost: 0, buildingsLost: 0, unitsKilled: 0, buildingsRazed: 0, damage: 0, distilled: 0, ultimates: 0,
});

/** Which way the units of each player look when they come out. */
const FACING = [0.6, 0.6 + Math.PI, Math.PI - 0.6, -0.6] as const;

/** The complete game state. It changes only inside `step()`, and only commands steer it. */
export class Sim {
  tick = 0;
  readonly rng: Prng;
  readonly layout: MapLayout;
  readonly nav: NavGrid;
  readonly units = new Map<number, Unit>();
  readonly buildings = new Map<number, Building>();
  readonly resources = new Map<number, Resource>();
  /** Data wells of the map, dry ones included, and who takes water from whom. */
  readonly wells: readonly Resource[];
  readonly interference: ReadonlyMap<number, { well: Resource; weight: number }[]>;
  readonly physics: AquiferPhysicsEngine;
  sinks: Sink[] = [];
  cracks: Crack[] = [];
  flood: Flood | null = null;
  readonly restless: boolean;
  /** Clay at the exits of the bases, and the tick from which each base can crack again. */
  readonly gates: readonly Gate[];
  readonly gateAt: number[];
  readonly walls: Wall[] = [];
  projectiles: Projectile[] = [];
  ultimates: Ultimate[] = [];
  strikes: Strike[] = [];
  /** Second stage of the factions; null in a match without it. */
  readonly traits: Traits | null;
  readonly players: readonly PlayerState[];
  /** Side of every player. */
  readonly teams: readonly number[];
  /** For every player the bits (1 << id) of all others that are not on its side. */
  readonly foeBits: readonly number[];
  /** What each player has seen. Players of one side share the same map. */
  readonly fog: readonly FogMap[];
  readonly hash: SpatialHash<Unit>;
  /** Rules on top of the standard ones, or null. */
  readonly rules: MatchRuleset | null;
  /** How much quicker everything goes; all 1 by the standard rules. */
  readonly rush: { readonly [K in keyof typeof USUAL]: number };
  readonly maxBandwidth: number;
  /** The barrier between the sides while a ceasefire lasts. */
  truce: Truce | null = null;
  /** The last call of each player to an ally. Only computers read it. */
  readonly calls: ({ x: number; y: number; tick: number } | undefined)[] = [];
  events: SimEvent[] = [];
  winner: PlayerId | 'draw' | null = null;
  private queue: Command[] = [];
  private nextId = 1;
  private readonly fields = new Map<number, FlowField>();

  constructor(opts: SimOptions) {
    this.rng = new Prng(opts.seed);
    const factions = opts.factions ?? ['analyticals', 'numerics'], turbo = opts.rules?.turbo ? TURBO : null;
    this.rules = opts.rules ?? null;
    this.rush = turbo ?? USUAL;
    this.maxBandwidth = opts.rules?.bandwidth ?? ECONOMY.maxBandwidth;
    this.teams = factions.map((_, i) => opts.rules?.teams?.[i] ?? i);
    this.foeBits = this.teams.map((a) => this.teams.reduce((bits, b, i) => (a === b ? bits : bits | (1 << i)), 0));
    this.gateAt = factions.map(() => 0);
    this.traits = opts.branches ? new Traits(this, opts.seed, factions.length) : null;
    this.layout = createLayout(opts.map);
    const { w, h, starts } = this.layout;
    if (factions.length > starts.length) throw new Error(`${this.layout.id} has room for ${starts.length}`);
    this.nav = new NavGrid(this.layout.terrain, w, h);
    this.hash = new SpatialHash<Unit>(w * TILE, h * TILE);
    const maps: FogMap[] = [];
    this.fog = this.teams.map((side, i) => { const first = this.teams.indexOf(side); maps.push(first < i ? maps[first] : new FogMap(w, h)); return maps[i]; });
    const player = (id: PlayerId, faction: FactionId): PlayerState => ({
      id, faction, data: turbo?.data ?? ECONOMY.startData, compute: turbo?.compute ?? ECONOMY.startCompute, charge: 0, ultimateAt: 0, stats: freshStats(),
    });
    this.players = factions.map((f, i) => player(i as PlayerId, f));

    for (const s of this.layout.resources) {
      const id = this.newId();
      const max = s.res === 'data' ? ECONOMY.dataReserve : ECONOMY.computeReserve;
      this.resources.set(id, {
        kind: 'resource', id, res: s.res, tx: s.tx, ty: s.ty, w: s.w, h: s.h,
        x: (s.tx + s.w / 2) * TILE, y: (s.ty + s.h / 2) * TILE,
        amount: max, max, rich: s.rich, user: 0, extractor: 0,
        head: AQUIFER.full, recharge: rechargeOf(this.layout, s), drain: 0, clay: touchesClay(this.layout, s), settled: false,
      });
      this.nav.block(s.tx, s.ty, s.w, s.h, 1);
    }
    this.wells = [...this.resources.values()].filter((r) => r.res === 'data');
    this.interference = interference(this.wells);
    // The computed aquifer has sunken ground and a river of its own: what the rules let happen would not fit its balance of water.
    this.restless = opts.restless ?? (!opts.empty && (opts.physics ?? 'legacy') === 'legacy');
    this.gates = gatesOf(this);
    this.physics = createPhysics(opts.physics ?? 'legacy', this, opts.tauQ);
    if (opts.rules?.ceasefire) this.truce = raiseBarrier(this, secs(opts.rules.ceasefire));
    if (!opts.empty) {
      const crew = turbo?.workers ?? ECONOMY.startWorkers;
      for (const p of this.players) {
        const at = this.layout.starts[p.id];
        const hall = this.spawnBuilding(p.id, buildingFor(p.faction, 'hall').id, at.tx, at.ty, true);
        const toward = at.ty < h / 2 ? -1 : 1;
        for (let i = 0; i < crew; i++) {
          this.spawnUnit(p.id, unitFor(p.faction, 'worker').id,
            hall.x + (i - (crew - 1) / 2) * 26, hall.y + toward * (hall.h * TILE * 0.5 + 38));
        }
      }
    }
    this.hash.rebuild(this.units.values());
    this.updateFog();
  }

  // ---- sides -------------------------------------------------------------------------------

  /** Are these two on different sides? */
  foes(a: number, b: number): boolean { return this.teams[a] !== this.teams[b]; }
  /** Whom something counts for that nobody did: in a duel the other one, among more of them the one it happened to. */
  rival(p: PlayerId): PlayerId { return this.players.length > 2 ? p : p === 0 ? 1 : 0; }
  /** Has a player everything this needs? */
  unlocked(p: PlayerId, requires: readonly BuildingType[]): boolean { return this.rules?.turbo === true || requires.every((r) => this.has(p, r)); }

  // ---- setup -------------------------------------------------------------------------------

  newId(): number { return this.nextId++; }

  spawnUnit(owner: PlayerId, type: UnitType, x: number, y: number): Unit {
    const d = UNITS[type];
    const facing = FACING[owner];
    const u: Unit = {
      kind: 'unit', id: this.newId(), owner, type, x, y, px: x, py: y,
      facing, turret: facing, pfacing: facing, pturret: facing, r: d.radius,
      hp: d.hp, maxHp: d.hp, shield: d.shield, maxShield: d.shield,
      orders: [], route: null, want: false, moving: false, stuck: 0, sampleX: x, sampleY: y, arrived: false,
      target: 0, anchorX: x, anchorY: y, cooldown: 0, lastCombat: -100000, lastShot: -100000,
      energy: d.wall?.startEnergy ?? 0, abilityCd: 0, heat: 0, stun: 0, ood: 0, runaway: 0, distillCd: 0, mode: 'normal', modeTimer: 0,
      holdFire: false, delayed: 0, solving: false, recompile: 0, squad: null, push: null, noisyUntil: 0, resetUntil: 0, air: 0, mark: null, pit: 0, exposed: false, cargo: null, lastResource: 0, dead: false,
    };
    this.units.set(u.id, u);
    this.traits?.born(u);
    return u;
  }

  spawnBuilding(owner: PlayerId, type: BuildingType, tx: number, ty: number, done: boolean): Building {
    const d = BUILDINGS[type];
    const start = done ? 1 : 0.1;
    const node = d.role === 'extractor' ? this.nodeAt(tx, ty) : undefined;
    const b: Building = {
      kind: 'building', id: this.newId(), owner, type, tx, ty, w: d.w, h: d.h,
      x: (tx + d.w / 2) * TILE, y: (ty + d.h / 2) * TILE,
      hp: d.hp * start, maxHp: d.hp, shield: d.shield * start, maxShield: d.shield,
      progress: done ? 1 : 0, done, workedAt: -1, queue: [], rally: null, node: node?.id ?? 0,
      lastCombat: -100000, dead: false,
    };
    if (node) node.extractor = b.id;
    this.buildings.set(b.id, b);
    this.nav.block(tx, ty, d.w, d.h, 1);
    return b;
  }

  // ---- commands ----------------------------------------------------------------------------

  /** Everything that changes the game goes through this single queue and runs in order. */
  issue(cmd: Command): void { this.queue.push(cmd); }

  step(): void {
    this.events = [];
    if (this.winner !== null) return;
    this.tick++;
    for (const u of this.units.values()) {
      u.px = u.x; u.py = u.y; u.pfacing = u.facing; u.pturret = u.turret;
    }
    const pending = this.queue;
    this.queue = [];
    if (this.truce) stepTruce(this);
    for (const c of pending) applyCommand(this, c);
    this.traits?.step();
    stepUltimates(this);
    stepStrikes(this);

    for (const b of this.buildings.values()) updateBuilding(this, b);
    for (const u of this.units.values()) if (!u.dead) updateUnit(this, u);
    this.physics.step(this);
    stepGround(this);
    stepMovement(this);
    stepProjectiles(this);
    this.stepWalls();
    this.regenShields();
    this.removeDead();
    stepDetection(this);
    this.traits?.detect();
    if (this.tick % 4 === 0) this.updateFog();
    this.checkVictory();
  }

  // ---- queries -----------------------------------------------------------------------------

  entity(id: number): Entity | undefined {
    const e = this.units.get(id) ?? this.buildings.get(id);
    return e && !e.dead ? e : undefined;
  }

  def(u: Unit): UnitDef { return UNITS[u.type]; }
  bdef(b: Building): BuildingDef { return BUILDINGS[b.type]; }

  weapon(u: Unit): WeaponDef {
    const changed = this.traits?.weapon(u);
    if (changed) return changed;
    const d = UNITS[u.type];
    return u.mode === 'siege' && d.siege ? d.siege.weapon : d.weapon;
  }

  onFault(u: Unit): boolean {
    return this.players[u.owner].faction === 'analyticals' && this.nav.terrainAt(u.x, u.y) === Terrain.FAULT;
  }

  /** Where the shield of this unit comes to rest where it stands. */
  shieldCap(u: Unit): number { return this.onFault(u) ? u.maxShield * SHIELD.faultFactor : u.maxShield; }

  /** px per tick, after terrain and stance. */
  speed(u: Unit): number {
    const d = UNITS[u.type];
    if (rooted(u) || u.modeTimer > 0 || u.stun > 0 || u.runaway > 0 || u.air > 0 || u.pit > 0 || u.push?.swept) return 0;
    let s = speedPerTick(u.squad?.core === u.id ? SQUAD.coreSpeed : d.speed);
    if (u.mode === 'implicit' && d.implicit) s *= d.implicit.speedFactor;
    const clay = d.armor === 'heavy' && this.nav.terrainAt(u.x, u.y) === Terrain.CLAY ? 0.7 : 1;
    // Sunken and compacted ground do not add up: the slower one counts.
    const sunken = this.physics.sunken(this, u.x, u.y) ? SUBSIDENCE.speedFactor : 1;
    const soft = compacted(this, u) ? Math.min(sunken, THM.speedFactor) : sunken;
    if (this.traits) return s * this.traits.pace(u, clay * soft) * swiftness(this, u);
    return s * clay * soft * swiftness(this, u);
  }

  /** Distance from a point to the edge of an entity, px. */
  edgeDistance(x: number, y: number, e: Entity | Resource): number {
    if (e.kind === 'unit') return Math.sqrt((e.x - x) ** 2 + (e.y - y) ** 2) - e.r;
    const dx = Math.max(e.tx * TILE - x, 0, x - (e.tx + e.w) * TILE);
    const dy = Math.max(e.ty * TILE - y, 0, y - (e.ty + e.h) * TILE);
    return Math.sqrt(dx * dx + dy * dy);
  }

  /** Edge-to-edge gap between a unit and something else, px. */
  gap(u: Unit, e: Entity | Resource): number { return this.edgeDistance(u.x, u.y, e) - u.r; }

  canSee(player: PlayerId, e: Entity): boolean {
    return !this.foes(player, e.owner) || (e.kind === 'unit'
      ? this.fog[player].visibleAt(e.x, e.y) && (e.mode !== 'burrowed' || e.exposed) && !this.traits?.hides(e)
      : this.fog[player].rectVisible(e.tx, e.ty, e.w, e.h));
  }

  /** Head of a well as far as a player knows: the last value seen, or a full well. */
  knownHead(p: PlayerId, r: Resource): number {
    if (this.traits?.masked(p, r)) return AQUIFER.full;
    return this.fog[p].rectVisible(r.tx, r.ty, r.w, r.h) ? r.head : this.fog[p].heads.get(r.id) ?? AQUIFER.full;
  }

  bandwidthCap(p: PlayerId): number {
    let cap: number = this.rush.bandwidth;
    for (const b of this.buildings.values()) if (b.owner === p && b.done) cap += this.bdef(b).bandwidth;
    return Math.min(cap, this.maxBandwidth);
  }

  /** Includes units still in production, so a queue can never overshoot the cap. An airdropped squad needs none. */
  bandwidthUsed(p: PlayerId): number {
    let used = 0;
    for (const u of this.units.values()) if (u.owner === p && !u.squad) used += this.def(u).bandwidth;
    for (const b of this.buildings.values()) {
      if (b.owner === p) for (const q of b.queue) used += q.terms?.size ?? orderBandwidth(UNITS[q.type]);
    }
    return used;
  }

  /** Bandwidth and price of one order, as the side has it. */
  orderSize(p: PlayerId, type: UnitType): number {
    const d = UNITS[type];
    return this.traits ? orderBandwidth(d) + d.bandwidth * this.traits.brood(p, type) : orderBandwidth(d);
  }
  cost(p: PlayerId, points: number): number { return this.traits ? this.traits.cost(p, points) : points; }

  has(p: PlayerId, type: BuildingType): boolean {
    for (const b of this.buildings.values()) if (b.owner === p && b.type === type && b.done) return true;
    return false;
  }

  nodeAt(tx: number, ty: number): Resource | undefined {
    for (const r of this.resources.values()) if (r.res === 'compute' && r.tx === tx && r.ty === ty) return r;
    return undefined;
  }

  /** Is the middle of this rectangle inside a construction field of the player? */
  inField(p: PlayerId, tx: number, ty: number, w: number, h: number): boolean {
    return this.inFieldAt(p, (tx + w / 2) * TILE, (ty + h / 2) * TILE);
  }

  inFieldAt(p: PlayerId, cx: number, cy: number): boolean {
    for (const b of this.buildings.values()) {
      const field = this.bdef(b).field;
      if (b.owner !== p || !b.done || !field) continue;
      if ((b.x - cx) ** 2 + (b.y - cy) ** 2 <= (field * TILE) ** 2) return true;
    }
    return false;
  }

  /** Why a building cannot go here, or null when it can. Units on the site are handled at placement. */
  siteProblem(p: PlayerId, type: BuildingType, tx: number, ty: number): Notice | null {
    const d = BUILDINGS[type];
    if (!this.unlocked(p, d.requires)) return 'needTech';
    if (this.truce && beyond(this, p, (tx + d.w / 2) * TILE, (ty + d.h / 2) * TILE)) return 'ceasefire';
    if (d.role === 'ultimate') for (const b of this.buildings.values()) if (b.owner === p && b.type === type && !b.dead) return 'onlyOne';
    if (d.role === 'extractor') {
      const node = this.nodeAt(tx, ty);
      if (!node || node.extractor) return 'needNode';
    } else {
      for (let y = ty; y < ty + d.h; y++) {
        for (let x = tx; x < tx + d.w; x++) if (this.nav.isBlocked(x, y) || this.nav.terrain[y * this.nav.w + x] === Terrain.BRIDGE) return 'badSite';
      }
    }
    for (let y = ty; y < ty + d.h; y++) {
      for (let x = tx; x < tx + d.w; x++) if (this.fog[p].at(x, y) === 0) return 'unexplored';
    }
    if (d.role === 'hall') {
      const m = ECONOMY.hallResourceGap;
      for (const r of this.resources.values()) {
        if (r.tx < tx + d.w + m && r.tx + r.w > tx - m && r.ty < ty + d.h + m && r.ty + r.h > ty - m) return 'tooCloseToWells';
      }
    }
    if (d.needsField && !this.inField(p, tx, ty, d.w, d.h) && !this.traits?.siteFree(p, type)) return 'needField';
    return null;
  }

  // ---- mutation helpers --------------------------------------------------------------------

  notice(owner: PlayerId, code: Notice): void { this.events.push({ e: 'notice', owner, code }); }

  /** Takes the full price or nothing. */
  spend(p: PlayerId, data: number, compute: number): boolean {
    const s = this.players[p];
    if (s.data < data) { this.notice(p, 'noData'); return false; }
    if (s.compute < compute) { this.notice(p, 'noCompute'); return false; }
    s.data -= data;
    s.compute -= compute;
    return true;
  }

  field(tx: number, ty: number): FlowField {
    const key = ty * this.nav.w + tx;
    let f = this.fields.get(key);
    if (!f || f.version !== this.nav.version) {
      if (this.fields.size > 24) this.fields.clear();
      f = new FlowField(this.nav, tx, ty);
      this.fields.set(key, f);
    }
    return f;
  }

  static rectOf(e: { tx: number; ty: number; w: number; h: number }, margin = 0): TileRect {
    return { x0: e.tx - margin, y0: e.ty - margin, x1: e.tx + e.w - 1 + margin, y1: e.ty + e.h - 1 + margin };
  }

  destroyBuilding(b: Building): void {
    b.dead = true;
    this.nav.block(b.tx, b.ty, b.w, b.h, -1);
    const node = this.resources.get(b.node);
    if (node) node.extractor = 0;
  }

  removeResource(r: Resource): void {
    this.resources.delete(r.id);
    this.nav.block(r.tx, r.ty, r.w, r.h, -1);
  }

  // ---- per-tick systems --------------------------------------------------------------------

  private stepWalls(): void {
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      if (w.hp > 0 && this.tick < w.until) continue;
      for (const t of w.tiles) this.nav.block(t.tx, t.ty, 1, 1, -1);
      this.walls.splice(i, 1);
      this.events.push({ e: 'wallDown', x: w.x, y: w.y });
    }
  }

  private regenShields(): void {
    const quiet = secs(SHIELD.outOfCombat);
    const step = SHIELD.regen * DT;
    for (const u of this.units.values()) {
      if (u.maxShield === 0) continue;
      const cap = this.shieldCap(u);
      if (u.shield > cap) u.shield = Math.max(cap, u.shield - SHIELD.faultLeak * u.maxShield * DT);
      else if (this.tick - u.lastCombat >= quiet) u.shield = Math.min(cap, u.shield + step);
    }
    for (const b of this.buildings.values()) {
      if (b.maxShield > 0 && b.done && this.tick - b.lastCombat >= quiet) b.shield = Math.min(b.maxShield, b.shield + step);
    }
  }

  private removeDead(): void {
    for (const u of this.units.values()) if (u.dead) { this.units.delete(u.id); this.traits?.gone(u); }
    for (const b of this.buildings.values()) if (b.dead) this.buildings.delete(b.id);
  }

  private updateFog(): void {
    for (const { id: p } of this.players) {
      const fog = this.fog[p];
      // One map for a whole side.
      if (this.fog.indexOf(fog) < p) continue;
      if (this.tick > 0) fog.now = this.tick;
      fog.beginUpdate();
      for (const u of this.units.values()) if (!this.foes(u.owner, p)) fog.reveal(u.x, u.y, this.def(u).sight);
      for (const b of this.buildings.values()) if (!this.foes(b.owner, p)) fog.reveal(b.x, b.y, b.done ? this.traits?.lookout(b.owner, b.type, this.bdef(b).sight) ?? this.bdef(b).sight : 3);
      for (const f of this.ultimates) {
        if (f.k !== 'enkf' || this.foes(f.owner, p)) continue;
        for (const w of this.wells) if (f.wells.includes(w.id)) fog.reveal(w.x, w.y, ENKF.reveal);
      }
      for (const g of fog.ghosts.values()) {
        if (fog.rectVisible(g.tx, g.ty, g.w, g.h)) fog.ghosts.delete(g.id);
      }
      for (const w of this.wells) if (fog.rectVisible(w.tx, w.ty, w.w, w.h)) fog.heads.set(w.id, w.head);
      for (const b of this.buildings.values()) {
        if (this.foes(b.owner, p) && fog.rectVisible(b.tx, b.ty, b.w, b.h)) {
          fog.ghosts.set(b.id, { id: b.id, type: b.type, owner: b.owner, tx: b.tx, ty: b.ty, w: b.w, h: b.h, progress: b.progress });
        }
      }
    }
  }

  private checkVictory(): void {
    if (this.players.length > 2) { this.checkSides(); return; }
    const alive = [false, false];
    for (const b of this.buildings.values()) alive[b.owner] = true;
    if (alive[0] && alive[1]) return;
    this.winner = alive[0] ? 0 : alive[1] ? 1 : 'draw';
  }

  /**
   * With more than two players whoever has no finished hall left is out, unless workers put up another one in time. The match goes
   * on until one side is left.
   */
  private checkSides(): void {
    let halls = 0;
    for (const b of this.buildings.values()) if (b.done && this.bdef(b).role === 'hall') halls |= 1 << b.owner;
    for (const p of this.players) {
      if (p.out !== undefined) { this.crumble(p.id); continue; }
      const has = (halls & (1 << p.id)) !== 0;
      if (has && p.rebuild === undefined) continue;
      if (has && p.rebuild !== -1) { p.rebuild = undefined; this.events.push({ e: 'homeless', owner: p.id, until: null }); continue; }
      if (p.rebuild === undefined) { p.rebuild = this.tick + secs(REBUILD / this.rush.build); this.events.push({ e: 'homeless', owner: p.id, until: p.rebuild }); }
      if (this.tick < p.rebuild && this.hasWorker(p.id)) continue;
      p.out = this.tick;
      let at: { x: number; y: number } | null = null;
      for (const b of this.buildings.values()) if (b.owner === p.id) at ??= b;
      const s = this.layout.starts[p.id];
      for (const u of this.units.values()) if (u.owner === p.id) { u.orders = []; u.route = null; u.target = 0; u.holdFire = true; }
      for (const b of this.buildings.values()) if (b.owner === p.id) b.queue = [];
      this.events.push({ e: 'fallen', owner: p.id, x: at?.x ?? (s.tx + 2) * TILE, y: at?.y ?? (s.ty + 1.5) * TILE });
    }
    let first: PlayerId | null = null;
    for (const p of this.players) { if (p.out !== undefined) continue; if (first === null) first = p.id; else if (this.foes(p.id, first)) return; }
    this.winner = first ?? 'draw';
  }
  private hasWorker(p: PlayerId): boolean { for (const u of this.units.values()) if (u.owner === p && !u.dead && this.def(u).role === 'worker') return true; return false; }

  /** What is left of a fallen player goes down piece by piece. */
  private crumble(p: PlayerId): void {
    let n = COLLAPSE_PER_TICK;
    for (const list of [this.units, this.buildings]) for (const e of list.values()) {
      if (e.owner !== p || e.dead) continue;
      kill(this, e, p);
      if (--n === 0) return;
    }
  }

  /** Exact fingerprint of the state: JSON keeps every bit of a double. */
  fingerprint(): string {
    return JSON.stringify({
      tick: this.tick, rng: this.rng.state, winner: this.winner,
      players: this.players.map((p) => [p.data, p.compute, p.charge, p.ultimateAt, p.stats]),
      units: [...this.units.values()].map((u) => [u.id, u.type, u.x, u.y, u.facing, u.turret, u.hp, u.shield, u.heat, u.energy, u.ood, u.runaway, u.distillCd, u.mode, u.modeTimer, u.cooldown, u.stun, u.holdFire, u.delayed, u.solving, u.recompile, u.squad, u.push, u.orders, u.noisyUntil, u.resetUntil, u.exposed, u.air, u.pit, u.mark, u.abilityCd]),
      buildings: [...this.buildings.values()].map((b) => [b.id, b.type, b.tx, b.ty, b.hp, b.shield, b.progress, b.queue]),
      resources: [...this.resources.values()].map((r) => [r.id, r.amount, r.head, r.settled]),
      sinks: this.sinks, cracks: this.cracks, flood: this.flood, gateAt: this.gateAt, ultimates: this.ultimates, strikes: this.strikes,
      // Left out where there is nothing to tell.
      physics: this.physics.trace(),
      traits: this.traits?.trace(),
      ...(this.rules && { truce: this.truce?.until ?? null, out: this.players.map((p) => p.out ?? null), teams: this.teams }),
      walls: this.walls.map((w) => [w.id, w.x, w.y, w.hp, w.until]),
      projectiles: this.projectiles.map((p) => [p.id, p.x, p.y, p.age]),
    });
  }
}
