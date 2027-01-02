import { AQUIFER, BUILDINGS, ULTIMATES, UNITS, buildingFor, unitFor, type BuildingDef, type BuildingType, type UnitType } from '../data';
import { TILE } from '../engine/constants';
import { Prng } from '../engine/prng';
import type { Sim } from '../engine/sim';
import { skillReady } from '../engine/skills';
import { rooted, type Building, type Command, type Entity, type PlayerId, type Resource, type Unit } from '../engine/types';
import { ultimateProblem } from '../engine/ultimates';
import { hypot } from '../engine/exact';
import type { BranchId } from '../data/branches';
import { Pilot } from './branches';
import { beyond, within } from '../engine/ruleset';
import { scheduleOf, type Schedule } from './schedule';

export type AiPhase = 'opening' | 'barracks' | 'scout' | 'mass' | 'attack' | 'defend';

export const THINK_EVERY = 12;
/** Seconds without any work for the workers before they take up arms. */
const LAST_STAND = 30;
/** Fewer soldiers than this turn back at once from a late wave. */
const REMNANT = 8;
/** Seconds a wave that is due waits for its full size. On a drained map that size never comes, and two armies would sit at home for good. */
const PATIENCE = 150;
/** Tiles between the places of the search grid; every unit sees further than half of that diagonal. */
const GRID = 6;
/** Seconds before the end of a cooldown from which it saves for the next cast. */
const SAVE_AHEAD = 15;
/** Ticks between the thoughts of two neighbours where more than two play: never two of them in the same step. */
const STAGGER = 3;
/** The last seconds of a ceasefire, in which the army lines up; tiles it keeps from the barrier; bandwidth it makes do with early on. */
const MUSTER = { last: 45, back: 4, lull: 8 };
/**
 * How the army stands there: tiles that the heavy ones keep behind the line, tiles between its two halves, tiles by which the place may lie
 * beside the straight way, and the share that stays at home.
 */
const ARRAY = { depth: 4, wide: 9, aside: 9, guard: 0.17 };
/** Among four: share of the way that posts may cover before the first wave, and bandwidth of intruders up to which the army stays where it is. */
const NEIGHBOURS = { posts: 0.25, scouts: 2 };
/** Bandwidth of plain line units beyond those that carry a heavy one; in peace the rest of the army is heavy. Seconds before the end from which anything goes. */
const PLAIN = { most: 14, until: 80 };
/** Seconds after which a worker looks at the place for an early second hall. */
const PROSPECT = 40;
/** How many soldiers it takes to help an ally, and how much of the strength of the attackers they need. */
const HELP = { least: 4, share: 0.4 };
/** Head below which a worker looks for another well. */
const DRY = 45;
/** Unseen attackers: seconds they are remembered, tiles from which detectors are called, tiles their spikes reach. */
const AMBUSH = { memory: 10, call: 30, reach: 7 };
const WELL_REACH = 10 * TILE;
/** How much bandwidth of enemies has to stand together before it uses one. */
const WORTH = 4;
export const sec = (s: number): number => s * 24;
const box = (e: { tx: number; ty: number; w: number; h: number }): [number, number, number, number] => [e.tx - 1, e.ty - 1, e.tx + e.w, e.ty + e.h];
const base2px = (b: { tx: number; ty: number; w: number; h: number }): { x: number; y: number } =>
  ({ x: (b.tx + b.w / 2) * TILE, y: (b.ty + b.h / 2) * TILE });
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => hypot(a.x - b.x, a.y - b.y);

/** Fighting strength of a group: staying power times firepower, so twice the units count four times. */
export function strength(sim: Sim, units: Iterable<Entity>): number {
  let body = 0, fire = 0;
  for (const u of units) {
    if (u.kind !== 'unit') continue;
    const w = sim.weapon(u);
    body += u.hp + u.shield;
    fire += w.damage / w.cooldown;
  }
  return body * fire;
}

export interface AiStyle {
  /** seconds */
  firstWave?: number;
  /** Smallest army that marches out; overrides the growing wave sizes. */
  massBefore?: number;
  maxBarracks?: number;
  maxWorkers?: number;
  /** seconds */
  expandAt?: number;
  /** ticks between two looks at the match */
  thinkEvery?: number;
  /** seconds from the end of one wave to the next */
  waveGap?: number;
  /** Units in the first wave, and more in each one after it. */
  waves?: readonly [first: number, more: number];
  /** Seconds before the first raid on the workers of the other side. */
  raidFrom?: number;
  /** seconds */
  ultimateFrom?: number;
  /** Bandwidth the army may take up: at the start, and more per minute. Without it the bank sets the limit. */
  army?: readonly [base: number, perMinute: number];
  /** Takes this branch, whatever speaks for the other one. For trials. */
  branch?: BranchId;
}

/** The place around which most points count, tried at every one of them. */
export function crowd<T extends { x: number; y: number }>(spots: readonly T[], tiles: number, weight: (e: T) => number = () => 1): { at: T; sum: number } | null {
  let best: { at: T; sum: number } | null = null;
  for (const at of spots) {
    let sum = 0;
    for (const e of spots) if (dist(at, e) <= tiles * TILE) sum += weight(e);
    if (!best || sum > best.sum) best = { at, sum };
  }
  return best;
}

export interface Site { tx: number; ty: number }
/** Something to build. Plans are tried in order; the first one that applies waits for its money. */
export interface Plan { def: BuildingDef; when: boolean; site?: () => Site | null }

/** The opponent in a normal match: sound play, but it leaves room for a player who scouts and focuses fire. */
export const STANDARD_AI: AiStyle = { maxBarracks: 2, maxWorkers: 16, expandAt: 420 };
/** The same play at the same prices, only slower and with a small army: a late first wave alone just lets it hoard. */
export const EASY_AI: AiStyle = { maxBarracks: 2, maxWorkers: 14, expandAt: 600, firstWave: 330, waveGap: 90, waves: [4, 2], thinkEvery: 24, raidFrom: 360, ultimateFrom: 540, army: [6, 1] };

/**
 * What the four computer opponents share: economy, construction, waves and defence.
 * They play by the player's rules: commands go through the same queue at the same prices,
 * and they only know about enemies their own fog of war has revealed.
 */
export abstract class AiPlayer {
  phase: AiPhase = 'opening';
  wave = 0;
  protected readonly rng: Prng;
  protected readonly me: PlayerId;
  private army: number[] = [];
  private scout = 0;
  private scouted = false;
  private attackTarget: { x: number; y: number } | null = null;
  private searchIndex = 0;
  /** A grid over the whole map and when each place was last in sight. */
  private readonly lookouts: { x: number; y: number; seen: number }[] = [];
  private nextWaveAt = 0;
  /** When it does what; set with the first look at the match. */
  protected plan!: Schedule;
  /** Whom it goes for. In a duel there is only one. */
  protected foe: PlayerId;
  /** Who hurt it last, where there are several. */
  private grudge: PlayerId | null = null;
  /** Tick of the last call of an ally that it has answered. */
  private heard = -1;
  /** How far beside the straight way its army lines up, tiles; who stays at home when the barrier falls. */
  private aside = 0;
  private readonly guard = new Set<number>();
  /** The barrier has just come down: everybody goes at once. */
  private assault = false;
  /** Data kept aside for the next building. */
  private saving = 0;
  /** Is there no room left for the ultimate building? */
  private cramped = false;
  /** Has somebody gone to look at the place for the next hall? */
  private prospected = false;
  protected readonly style: AiStyle;
  /** The unit that turns the infantry screen into an army. */
  protected abstract readonly heavy: UnitType;
  /** The unit with an aimed skill, one for every heavy one and never more than a few. */
  protected readonly special: UnitType | null = null;
  /** How many of those it keeps, and line orders for each of them. */
  protected readonly specials: number = 2;
  protected readonly linePerSpecial: number = 4;
  /** Line units that stand before the first heavy one is saved up for. */
  protected readonly screen: number = 3;
  /** Orders of line units for every heavy one. */
  protected readonly linePerHeavy: number = 3;
  /** Orders of line units behind which the special unit comes even before the first heavy one. */
  protected readonly specialFrom: number = Infinity;
  /** Most heavy units that are worth their price against what it has seen of the other side. */
  protected heavyLimit(): number { return Infinity; }
  /** Whether a wave waits a while for its first heavy unit. */
  protected readonly needsHeavy: boolean = true;
  /** Barracks beyond what the style allows. */
  protected readonly moreBarracks: number = 0;
  /** Data in the bank before a third barracks goes up. */
  protected readonly spareBank: number = 450;
  /** Spikes that came out of the ground: attacker, where from and when. Their origin shows, the attacker need not. */
  private readonly ambushes = new Map<number, { x: number; y: number; tick: number }>();
  /** Detectors on their way to one of those places. */
  protected readonly hunters = new Set<number>();
  /** Do not send another builder for the same thing before the first one had time to arrive. */
  private buildAt = new Map<BuildingType, number>();
  /** Second stage; idle in a match without it. */
  protected readonly pilot: Pilot;
  /** Since when no worker has had anything to do. */
  private idleSince = -1;

  constructor(me: PlayerId, seed: number, style: AiStyle = {}) {
    this.me = me;
    this.style = style;
    this.rng = new Prng(seed ^ 0x5eed);
    this.foe = me === 0 ? 1 : 0;
    this.pilot = new Pilot(me, seed, style.branch);
  }

  /** The first look at the match. */
  protected begin(sim: Sim): void {
    this.plan = scheduleOf(sim.rules, this.style);
    this.nextWaveAt = sec(this.plan.firstWave);
    if (this.plan.branchFrom !== null) this.pilot.from = this.plan.branchFrom;
    if (sim.truce) { this.aside = (Math.floor(this.rng.next() * 3) - 1) * ARRAY.aside; this.scouted = true; this.assault = true; this.wave = 2; }
    if (sim.players.length > 2) this.pickFoe(sim);
  }

  /** A point in time of the usual match, in ticks, as the rules of this one shift it. */
  protected when(seconds: number): number { return sec(seconds) * this.plan.time; }

  /** Among several: a near one, whoever hurt it last first, and not everybody the same. */
  private pickFoe(sim: Sim): void {
    const { starts } = sim.layout, home = starts[this.me];
    let least = Infinity;
    for (const p of sim.players) {
      if (!sim.foes(p.id, this.me) || p.out !== undefined) continue;
      // The way counts less than chance, and whoever is known to be at the second stage is worth stopping.
      const s = starts[p.id], k = (hypot(s.tx - home.tx, s.ty - home.ty) + 45) * this.rng.range(0.6, 1.4) * (this.grudge === p.id ? 0.7 : 1) * (sim.traits?.stages[p.id].ready ? 0.9 : 1);
      if (k < least) { least = k; this.foe = p.id; }
    }
    this.pilot.foe = this.foe;
  }

  /** 1 for whoever starts in the upper half, -1 below: the way to the middle. */
  protected down(sim: Sim): 1 | -1 { return sim.layout.starts[this.me].ty < sim.layout.h / 2 ? 1 : -1; }

  update(sim: Sim): void {
    for (const ev of sim.events) if (ev.e === 'spike' && ev.deep && sim.foes(ev.owner, this.me) && ev.hits.length > 0) this.ambushes.set(ev.id, { x: ev.x0, y: ev.y0, tick: sim.tick });
    const several = sim.players.length > 2, phase = several ? this.me * STAGGER : 0;
    if (sim.tick % (this.style.thinkEvery ?? THINK_EVERY) !== phase || sim.winner !== null || sim.players[this.me].out !== undefined) return;
    if (!this.plan) {
      if (several && (this.style.thinkEvery ?? THINK_EVERY) % (STAGGER * 4) !== 0) throw new Error('Four computers need a thinkEvery that is a multiple of 12');
      this.begin(sim);
    }
    if (several && sim.players[this.foe].out !== undefined) { this.pickFoe(sim); this.attackTarget = null; this.searchIndex = 0; }
    const units: Unit[] = [], workers: Unit[] = [], soldiers: Unit[] = [], squad: Unit[] = [];
    for (const u of sim.units.values()) if (u.owner === this.me) units.push(u);
    for (const u of units) (u.squad ? squad : UNITS[u.type].role === 'worker' ? workers : soldiers).push(u);
    const buildings = [...sim.buildings.values()].filter((b) => b.owner === this.me);
    const halls = buildings.filter((b) => BUILDINGS[b.type].role === 'hall');

    this.economy(sim, workers, buildings, halls);
    this.construction(sim, workers, buildings, halls);
    this.production(sim, buildings, workers, soldiers);
    this.scouting(sim, workers, soldiers, buildings);
    // Among four nobody sends raiders before the first attack is due: the first to be raided by two neighbours would be out at once.
    if (!sim.truce && !(several && sim.tick < sec(this.plan.firstWave))) this.detach(sim, soldiers, buildings);
    if (!sim.traits || sim.truce || !this.lastStand(sim, workers, soldiers, buildings)) this.strategy(sim, soldiers, workers, buildings, halls);
    this.watch(sim);
    const foes = this.visibleFoes(sim);
    this.hunt(sim, soldiers);
    this.micro(sim, soldiers, foes);
    this.skills(sim, soldiers, foes);
    if (sim.traits) this.pilot.update(sim, soldiers, foes, (c) => this.issue(sim, c));
    if (squad.length > 0) this.lead(sim, squad);
    const at = ultimateProblem(sim, this.me) === null ? this.aimUltimate(sim, soldiers, foes) : null;
    if (at) this.issue(sim, { c: 'ultimate', player: this.me, x: at.x, y: at.y });
  }

  /** Where the ultimate would pay off right now, going by what is in sight; null to keep it. */
  protected abstract aimUltimate(sim: Sim, soldiers: Unit[], foes: Entity[]): { x: number; y: number } | null;
  /** Orders for an airdropped squad; it belongs to no wave. */
  protected lead(_sim: Sim, _squad: Unit[]): void { /* only the agents have one */ }

  /** Own soldiers that are fighting right now. */
  protected fighting(sim: Sim, soldiers: Unit[]): Unit[] { return soldiers.filter((u) => sim.tick - u.lastCombat < sec(2)); }

  private wantsUltimateBuilding(sim: Sim, buildings: Building[]): boolean {
    const ready = (role: BuildingDef['role']): number => buildings.filter((b) => BUILDINGS[b.type].role === role && b.done).length;
    return sim.tick > sec(this.plan.ultimateFrom) && this.phase !== 'defend' && ready('extractor') > 0 && ready('barracks') >= this.plan.barracksFirst
      && !buildings.some((b) => BUILDINGS[b.type].role === 'ultimate');
  }

  /**
   * What the barracks have to leave alone. Heavy units wait while the compute for the ultimate building, and later for
   * the next cast, is saved up; once that is there, everybody waits for the data of the building.
   */
  protected reserve(sim: Sim, buildings: Building[]): { data: number; compute: number } {
    const p = sim.players[this.me], d = ULTIMATES[p.faction], hall = BUILDINGS[d.building];
    if (this.wantsUltimateBuilding(sim, buildings)) return { data: p.compute >= hall.compute ? hall.data : 0, compute: hall.compute };
    return { data: 0, compute: sim.has(this.me, d.building) && p.ultimateAt - sim.tick < sec(SAVE_AHEAD) ? d.compute : 0 };
  }

  protected issue(sim: Sim, c: Command): void { sim.issue(c); }

  private threats(sim: Sim, buildings: Building[]): Entity[] {
    const out: Entity[] = [];
    if (sim.truce) return out;
    for (const e of sim.units.values()) {
      if (!sim.foes(e.owner, this.me) || !sim.canSee(this.me, e)) continue;
      if (buildings.some((b) => dist(b, e) < 11 * TILE)) out.push(e);
    }
    return out;
  }

  // ---- economy -----------------------------------------------------------------------------

  private economy(sim: Sim, workers: Unit[], buildings: Building[], halls: Building[]): void {
    const extractors = buildings.filter((b) => BUILDINGS[b.type].role === 'extractor' && b.done);
    const load = new Map<number, number>();
    for (const w of workers) {
      const o = w.orders[0];
      if (o?.t === 'gather') load.set(o.target, (load.get(o.target) ?? 0) + 1);
    }
    // Three workers per extractor, taken from the data line.
    for (const ex of extractors) {
      const node = sim.resources.get(ex.node);
      if (!node || node.amount <= 0) continue;
      if ((load.get(node.id) ?? 0) < 3 && workers.length >= 6) {
        const w = workers.find((x) => x.orders[0]?.t === 'gather' && !x.cargo && sim.resources.get(x.orders[0].target)?.res === 'data');
        if (w) this.issue(sim, { c: 'gather', player: this.me, units: [w.id], target: node.id });
      }
    }
    for (const w of workers) {
      if (w.orders.length > 0 || w.id === this.scout) continue;
      const well = this.bestWell(sim, w, halls, load);
      if (well) {
        load.set(well.id, (load.get(well.id) ?? 0) + 1);
        this.issue(sim, { c: 'gather', player: this.me, units: [w.id], target: well.id });
      }
    }
    this.relieve(sim, workers, halls, load);
  }

  /** Overpumped field: one worker per turn moves on to a well that still stands high and that nobody uses. */
  private relieve(sim: Sim, workers: Unit[], halls: Building[], load: Map<number, number>): void {
    const level = (id: number): number => { const r = sim.resources.get(id); return r?.res === 'data' ? sim.knownHead(this.me, r) : AQUIFER.full; };
    let tired: Unit | undefined, low: number = DRY;
    for (const w of workers) {
      const o = w.orders[0];
      if (o?.t !== 'gather' || o.phase !== 'go' || w.cargo) continue;
      const h = level(o.target);
      if (h < low) { low = h; tired = w; }
    }
    if (!tired) return;
    const well = this.bestWell(sim, tired, halls, load);
    if (!well || (load.get(well.id) ?? 0) > 0 || level(well.id) < low + 30) return;
    this.issue(sim, { c: 'gather', player: this.me, units: [tired.id], target: well.id });
  }

  private bestWell(sim: Sim, w: Unit, halls: Building[], load: Map<number, number>): Resource | undefined {
    let best: Resource | undefined, score = Infinity;
    for (const r of sim.resources.values()) {
      if (r.res !== 'data') continue;
      const hall = halls.filter((h) => h.done).reduce((m, h) => Math.min(m, dist(h, r)), Infinity);
      if (hall > 12 * TILE) continue;
      const s = (load.get(r.id) ?? 0) * 400 + (AQUIFER.full - sim.knownHead(this.me, r)) * 5 + hall + dist(w, r) * 0.2;
      if (s < score) { score = s; best = r; }
    }
    return best;
  }

  private kept(sim: Sim, buildings: Building[]): { data: number; compute: number } {
    const keep = sim.traits ? this.pilot.keep(sim, this.reserve(sim, buildings)) : this.reserve(sim, buildings);
    return this.saving > keep.data ? { data: this.saving, compute: keep.compute } : keep;
  }

  private production(sim: Sim, buildings: Building[], workers: Unit[], soldiers: Unit[]): void {
    const p = sim.players[this.me];
    const halls = buildings.filter((b) => BUILDINGS[b.type].role === 'hall' && b.done);
    const wanted = Math.min(this.plan.maxWorkers, halls.length * 14 + (sim.has(this.me, buildingFor(p.faction, 'extractor').id) ? 3 : 0));
    for (const h of halls) {
      if (h.queue.length === 0 && workers.length < wanted) {
        this.issue(sim, { c: 'train', player: this.me, building: h.id, type: unitFor(p.faction, 'worker').id });
      }
    }
    const lineType = unitFor(p.faction, 'line').id, keep = this.kept(sim, buildings), spare = p.compute - keep.compute;
    const { heavy } = this, line0 = UNITS[lineType], gun = UNITS[heavy];
    const guns = soldiers.filter((u) => u.type === heavy).length;
    const odd = soldiers.filter((u) => u.type === this.special).length;
    const line = (soldiers.length - guns - odd) / (line0.batch ?? 1);
    const { army } = this.style, body = (): number => soldiers.reduce((n, u) => n + UNITS[u.type].bandwidth, 0);
    // Nobody can come yet: workers, buildings and research first.
    if (sim.truce && sim.tick < sec(this.plan.lull) && body() >= MUSTER.lull) return;
    if (army && body() >= army[0] + (army[1] * sim.tick) / sec(60)) return;
    // By the extra rules: no orders that are bound to be refused, and in peace no crowd of line units where heavy ones could stand.
    const room = sim.rules ? sim.bandwidthCap(this.me) - sim.bandwidthUsed(this.me) : Infinity;
    const plain = sim.truce && sim.truce.until - sim.tick > sec(PLAIN.until) ? soldiers.reduce((n, u) => n + (UNITS[u.type].role === 'line' ? UNITS[u.type].bandwidth : 0), 0) : 0;
    for (const b of buildings) {
      if (BUILDINGS[b.type].role !== 'barracks' || !b.done || b.queue.length > 0) continue;
      if (room < sim.orderSize(this.me, lineType)) return;
      const wantGun = sim.unlocked(this.me, UNITS[heavy].requires) && ((line >= this.screen && guns * this.linePerHeavy * this.plan.line < line && guns < this.heavyLimit()) || (guns === 0 && this.ambushes.size > 0)) && (keep.compute === 0 || spare >= gun.compute);
      const extra = this.special && UNITS[this.special];
      if (extra && !wantGun && (guns > 0 || line >= this.specialFrom) && odd < this.specials && odd * this.linePerSpecial < line && sim.unlocked(this.me, extra.requires) && spare >= extra.compute && p.data >= keep.data + extra.data) {
        this.issue(sim, { c: 'train', player: this.me, building: b.id, type: extra.id });
        continue;
      }
      if (p.data < keep.data + (wantGun ? gun : line0).data) continue;
      if (wantGun && spare >= gun.compute) this.issue(sim, { c: 'train', player: this.me, building: b.id, type: heavy });
      // Save up for the gun once the infantry screen stands, but never sit on a full bank.
      else if (plain < PLAIN.most && p.compute >= line0.compute && (!wantGun || (p.data >= gun.data + line0.data && (line0.compute === 0 || p.compute >= gun.compute + line0.compute)))) this.issue(sim, { c: 'train', player: this.me, building: b.id, type: lineType });
    }
  }

  // ---- construction ------------------------------------------------------------------------

  private construction(sim: Sim, workers: Unit[], buildings: Building[], halls: Building[]): void {
    this.saving = 0;
    // A building is paid for when its builder arrives: until then the money stays where it is.
    if (sim.tick < sec(this.plan.saves)) for (const w of workers) for (const o of w.orders) if (o.t === 'build') this.saving += BUILDINGS[o.type].data;
    if (!this.prospected && this.plan.saves > 0 && sim.tick > this.when(PROSPECT)) this.prospect(sim, workers);
    const p = sim.players[this.me];
    const count = (role: BuildingDef['role']): number => buildings.filter((b) => BUILDINGS[b.type].role === role).length;

    // Abandoned sites first.
    for (const b of buildings) {
      if (b.done || workers.some((w) => w.orders.some((o) => o.t === 'construct' && o.target === b.id))) continue;
      const w = this.builder(sim, workers, b);
      if (w) this.issue(sim, { c: 'construct', player: this.me, units: [w.id], target: b.id });
    }

    const cap = sim.bandwidthCap(this.me), used = sim.bandwidthUsed(this.me);
    const supplyDef = buildingFor(p.faction, 'supply');
    const pendingSupply = buildings.filter((b) => b.type === supplyDef.id && !b.done).length;
    const barracks = count('barracks');
    const margin = 2 + barracks * 2;
    const t = sim.tick;

    const plans: Plan[] = [
      { def: buildingFor(p.faction, 'hall'), when: halls.length === 0 },
      { def: supplyDef, when: cap + pendingSupply * supplyDef.bandwidth < Math.min(sim.maxBandwidth, used + margin), site: () => this.supplySite(sim, supplyDef, buildings, halls) },
      { def: buildingFor(p.faction, 'barracks'), when: barracks === 0 },
      ...this.extraPlans(sim, buildings, halls),
      { def: buildingFor(p.faction, 'extractor'), when: count('extractor') === 0 && barracks > 0 && workers.length >= 7 },
      { def: buildingFor(p.faction, 'barracks'), when: barracks === 1 && count('extractor') > 0 && workers.length >= 10 },
      // Under the extra rules the field can fill up before the ultimate building is due: another tower makes room.
      { def: supplyDef, when: this.cramped && supplyDef.field !== undefined && pendingSupply === 0 && this.wantsUltimateBuilding(sim, buildings) },
      { def: buildingFor(p.faction, 'ultimate'), when: this.wantsUltimateBuilding(sim, buildings) },
      { def: buildingFor(p.faction, 'hall'), when: halls.length === 1 && t > sec(this.plan.expandAt) && this.phase !== 'defend' },
      // A long peace fills the bank: a third hall, as long as there is time to profit from it.
      { def: buildingFor(p.faction, 'hall'), when: !!sim.truce && halls.length === 2 && halls.every((h) => h.done) && p.data > 900 && sim.truce.until - t > sec(90) },
      { def: buildingFor(p.faction, 'barracks'), when: barracks >= 2 && barracks < this.plan.maxBarracks + this.moreBarracks && p.data > this.spareBank },
      { def: buildingFor(p.faction, 'extractor'), when: halls.filter((h) => h.done).length > count('extractor') && count('extractor') > 0 },
    ];
    for (const { def, when, site: choose } of plans) {
      if (!when) continue;
      if (t < (this.buildAt.get(def.id) ?? 0)) continue;
      if (!sim.unlocked(this.me, def.requires)) continue;
      // Nothing else on the list costs compute, so saving that up holds up nobody.
      if (p.compute < def.compute) continue;
      // Highest priority first: wait for the money instead of spending it further down the list.
      if (p.data - this.saving < def.data) { if (t < sec(this.plan.saves)) this.saving += def.data; return; }
      const site = choose ? choose() : this.findSite(sim, def, halls);
      if (def.role === 'ultimate' && sim.rules) this.cramped = !site;
      if (!site) continue;
      const w = this.builder(sim, workers, { x: (site.tx + def.w / 2) * TILE, y: (site.ty + def.h / 2) * TILE });
      if (!w) return;
      this.issue(sim, { c: 'build', player: this.me, units: [w.id], type: def.id, ...site });
      if (t < sec(this.plan.saves)) this.saving += def.data;
      this.buildAt.set(def.id, t + this.when(def.role === 'hall' ? 25 : 8));
      return;
    }
  }

  private builder(sim: Sim, workers: Unit[], at: { x: number; y: number }): Unit | undefined {
    let best: Unit | undefined, score = Infinity;
    for (const w of workers) {
      const o = w.orders[0];
      if (w.id === this.scout || (o && o.t !== 'gather' && o.t !== 'move')) continue;
      if (o?.t === 'gather' && sim.resources.get(o.target)?.res === 'compute') continue;
      const s = dist(w, at) + (w.cargo ? 120 : 0);
      if (s < score) { score = s; best = w; }
    }
    return best;
  }

  /** Further buildings the faction wants once its barracks are placed. */
  protected extraPlans(_sim: Sim, _buildings: Building[], _halls: Building[]): Plan[] { return []; }

  /** Where the next supply building goes. */
  protected supplySite(sim: Sim, def: BuildingDef, _buildings: Building[], halls: Building[]): Site | null { return this.findSite(sim, def, halls); }

  /** Best free site around a tile centre, with one tile of air on every side. A score of Infinity rules a tile out. */
  protected searchSite(sim: Sim, def: BuildingDef, cx: number, cy: number, reach: number, score: (mx: number, my: number) => number): Site | null {
    let best: Site | null = null, low = Infinity;
    for (let ty = Math.max(1, Math.floor(cy - reach)); ty <= Math.min(sim.nav.h - def.h - 1, cy + reach); ty++) {
      for (let tx = Math.max(1, Math.floor(cx - reach)); tx <= Math.min(sim.nav.w - def.w - 1, cx + reach); tx++) {
        const mx = tx + def.w / 2, my = ty + def.h / 2;
        if (hypot(mx - cx, my - cy) > reach) continue;
        const s = score(mx, my);
        if (s >= low || this.atBridge(sim, mx, my) || sim.siteProblem(this.me, def.id, tx, ty)) continue;
        let bad = false;
        for (let y = ty - 1; y <= ty + def.h && !bad; y++) for (let x = tx - 1; x <= tx + def.w && !bad; x++) bad = sim.nav.isBlocked(x, y);
        if (!bad) { low = s; best = { tx, ty }; }
      }
    }
    return best;
  }

  /** Building at the head of a bridge would lock in the own army. */
  private atBridge(sim: Sim, mx: number, my: number): boolean {
    return sim.layout.bridges.some(([x, y, w, h]) => mx > x - 4 && mx < x + w + 4 && my > y - 2 && my < y + h + 2);
  }

  /** Marching distance in tiles from a footprint to the enemy start. */
  protected wayToFoe(sim: Sim, e: { tx: number; ty: number; w: number; h: number }): number {
    const foe = sim.layout.starts[this.foe], at = sim.truce ? this.gate(sim) : null, { w, h } = sim.nav;
    const goal = at ? sim.nav.nearestFree(Math.floor(at.x / TILE), Math.floor(at.y / TILE)) : sim.nav.nearestFree(foe.tx + 2, foe.ty + 4);
    if (!goal) return Infinity;
    const { dist: way } = sim.field(goal.tx, goal.ty), [x0, y0, x1, y1] = box(e);
    let d = Infinity;
    for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) d = Math.min(d, way[y * w + x]);
    return d;
  }

  /** The building closest to the enemy, and how much of the way from home it has covered. */
  protected frontOf(sim: Sim, posts: Building[]): { post: Building; share: number } | null {
    const s = sim.layout.starts[this.me], total = this.wayToFoe(sim, { ...s, w: 4, h: 3 });
    let post: Building | null = null, d = Infinity;
    for (const b of posts) { const k = this.wayToFoe(sim, b); if (k < d) { d = k; post = b; } }
    return post && { post, share: 1 - d / total };
  }

  /** A site one step further along the way to the enemy than the foremost post, no further than `limit` of the way. */
  protected forwardSite(sim: Sim, def: BuildingDef, posts: Building[], step: number, limit: number): Site | null {
    const front = this.frontOf(sim, posts);
    // Among four the neighbours are close: posts that meet before the first wave would start the war right there.
    if (sim.players.length > 2 && sim.tick < sec(this.plan.firstWave)) limit = Math.min(limit, NEIGHBOURS.posts);
    if (!front || front.share >= limit) return null;
    const total = this.wayToFoe(sim, { ...sim.layout.starts[this.me], w: 4, h: 3 }), from = this.wayToFoe(sim, front.post);
    return this.searchSite(sim, def, front.post.x / TILE, front.post.y / TILE, step, (mx, my) => {
      const d = this.wayToFoe(sim, { tx: mx - def.w / 2, ty: my - def.h / 2, w: def.w, h: def.h });
      return d > from - 2 || d < total * (1 - limit) - 2 ? Infinity : d;
    });
  }

  protected findSite(sim: Sim, def: BuildingDef, halls: Building[]): { tx: number; ty: number } | null {
    if (def.role === 'extractor') {
      for (const h of halls) {
        if (!h.done) continue;
        for (const r of sim.resources.values()) {
          if (r.res === 'compute' && !r.extractor && dist(r, h) < 11 * TILE && !sim.siteProblem(this.me, def.id, r.tx, r.ty)) return { tx: r.tx, ty: r.ty };
        }
      }
      return null;
    }
    const start = sim.layout.starts[this.me];
    if (def.role === 'hall') {
      const spots = [start, ...sim.layout.naturals]
        .sort((a, b) => hypot(a.tx - start.tx, a.ty - start.ty) - hypot(b.tx - start.tx, b.ty - start.ty));
      for (const s of spots) {
        if (sim.truce && beyond(sim, this.me, s.tx * TILE, s.ty * TILE)) continue;
        const problem = sim.siteProblem(this.me, def.id, s.tx, s.ty);
        if (!problem) return s;
        if (problem === 'unexplored') { this.sendExplorer(sim, s); return null; }
      }
      return null;
    }
    // Ring search around the base; one tile of air on every side keeps units moving.
    const base = halls[0] ?? { tx: start.tx, ty: start.ty, w: 4, h: 3 };
    const cx = base.tx + 2, cy = base.ty + 1;
    // Where extractors need a field, a tower also has to power the next one: reach for a compute node nobody covers yet.
    const node = def.field === undefined || !buildingFor(def.faction, 'extractor').needsField ? undefined : [...sim.resources.values()].find((r) =>
      r.res === 'compute' && !r.extractor && dist(r, base2px(base)) < 12 * TILE && !sim.inField(this.me, r.tx, r.ty, r.w, r.h));
    const own = sim.traits ? [...sim.buildings.values()].filter((b) => b.owner === this.me) : [];
    let best: { tx: number; ty: number } | null = null, score = Infinity;
    for (let ty = cy - 12; ty <= cy + 12; ty++) {
      for (let tx = cx - 14; tx <= cx + 14; tx++) {
        if (tx < 1 || ty < 1 || tx + def.w >= sim.nav.w || ty + def.h >= sim.nav.h) continue;
        const mx = tx + def.w / 2, my = ty + def.h / 2;
        const d = hypot(mx - cx, my - cy);
        if (d < 5 || this.atBridge(sim, mx, my)) continue;
        let bad = false;
        for (let y = ty - 1; y <= ty + def.h && !bad; y++) for (let x = tx - 1; x <= tx + def.w && !bad; x++) bad = sim.nav.isBlocked(x, y);
        if (bad || sim.siteProblem(this.me, def.id, tx, ty)) continue;
        // Keep the lane between hall and wells free, and lean towards the map centre.
        let mining = 0;
        for (const r of sim.resources.values()) if (hypot(r.tx + 1 - mx, r.ty + 0.5 - my) < 5) mining += 6;
        if (node) mining += Math.max(0, hypot(node.tx + 1 - mx, node.ty + 1 - my) - 5.5) * 8;
        const front = hypot(mx - sim.nav.w / 2, my - sim.nav.h / 2);
        const s = d + mining + front * (def.role === 'barracks' ? 0.35 : 0.1) + this.rng.next() * 0.5;
        const k = sim.traits ? s - this.pilot.siteBonus(sim, def, tx, ty, own) : s;
        if (k < score) { score = k; best = { tx, ty }; }
      }
    }
    return best;
  }

  /** Where an early expansion is planned, a worker has a look at the place first: nobody can build on unknown ground. */
  private prospect(sim: Sim, workers: Unit[]): void {
    this.prospected = true;
    const start = sim.layout.starts[this.me], far = (s: { tx: number; ty: number }): number => hypot(s.tx - start.tx, s.ty - start.ty);
    const site = sim.layout.naturals.reduce((a, b) => (far(b) < far(a) ? b : a)), at = { x: (site.tx + 2) * TILE, y: (site.ty + 1.5) * TILE };
    const w = sim.fog[this.me].at(site.tx, site.ty) === 0 ? this.builder(sim, workers, at) : undefined;
    if (w) this.issue(sim, { c: 'move', player: this.me, units: [w.id], ...at });
  }

  private sendExplorer(sim: Sim, s: { tx: number; ty: number }): void {
    const u = [...sim.units.values()].find((x) => x.owner === this.me && UNITS[x.type].role === 'line' && x.orders.length === 0);
    if (u) this.issue(sim, { c: 'move', player: this.me, units: [u.id], x: (s.tx + 2) * TILE, y: (s.ty + 1.5) * TILE });
  }

  // ---- army --------------------------------------------------------------------------------

  private scouting(sim: Sim, workers: Unit[], soldiers: Unit[], buildings: Building[]): void {
    if (this.scouted) {
      const s = sim.units.get(this.scout);
      if (!s) this.scout = 0;
      else if (s.orders.length === 0) this.scout = 0;
      return;
    }
    if (!buildings.some((b) => BUILDINGS[b.type].role === 'barracks' && b.done)) return;
    const s = this.pickScout(workers, soldiers);
    if (!s) return;
    this.scouted = true;
    this.scout = s.id;
    if (sim.players.length > 2) {
      const a = sim.layout.starts[this.foe], b = sim.layout.starts[this.me];
      for (const [i, p] of [{ tx: sim.nav.w / 2 - 2, ty: sim.nav.h / 2 - 4 }, { tx: a.tx, ty: a.ty + 6 * (a.ty < sim.nav.h / 2 ? 1 : -1) }, b].entries()) {
        this.issue(sim, { c: 'move', player: this.me, units: [s.id], x: (p.tx + 2) * TILE, y: (p.ty + 4) * TILE, queued: i > 0 });
      }
      return;
    }
    // Written for the lower right start; the upper left one walks the point reflection of the same route.
    const [foe, home] = sim.layout.starts, nat = sim.layout.naturals[0];
    const go = (tx: number, ty: number, queued: boolean): void => {
      const [x, y] = this.me === 1 ? [tx, ty] : [sim.nav.w - tx, sim.nav.h - ty];
      this.issue(sim, { c: 'move', player: this.me, units: [s.id], x: x * TILE, y: y * TILE, queued });
    };
    go(nat.tx + 2, nat.ty + 4, false);
    go(foe.tx + 2, foe.ty + 6, true);
    go(home.tx + 2, home.ty - 3, true);
  }

  protected pickScout(workers: Unit[], soldiers: Unit[]): Unit | undefined {
    return soldiers[0] ?? (workers.length >= 9 ? workers.find((w) => !w.cargo) : undefined);
  }

  /** Lets a faction send a squad off on its own; its members are then left out of waves and defence. */
  protected detach(_sim: Sim, _soldiers: Unit[], _buildings: Building[]): void { /* nobody by default */ }
  protected isDetached(_u: Unit): boolean { return false; }

  /** Keeps an attacking army on its way. */
  protected march(sim: Sim, party: Unit[], goal: { x: number; y: number }): void {
    const movers = party.filter((u) => !u.target && !rooted(u) && u.modeTimer === 0 && !this.headedTo(u, goal));
    if (movers.length > 0) this.issue(sim, { c: 'amove', player: this.me, units: movers.map((u) => u.id), x: goal.x, y: goal.y });
  }
  /** Whether the defenders take the fight or wait for more of them. */
  protected accepts(_sim: Sim, _free: Unit[], _threats: Entity[], _at: Entity, _home: Building): boolean { return true; }
  /** Reasons to march at once, however large the army is. */
  protected eager(_sim: Sim, _free: Unit[]): boolean { return false; }
  /** An army that should turn back although it still has numbers. */
  protected broken(_sim: Sim, _party: Unit[]): boolean { return false; }
  /** Whether the enemies around the party are more than twice as strong. */
  protected outmatched(sim: Sim, party: Unit[]): boolean {
    const foes = [...sim.units.values()].filter((e) => sim.foes(e.owner, this.me) && UNITS[e.type].role !== 'worker' && sim.canSee(this.me, e) && party.some((u) => dist(e, u) < 9 * TILE));
    return strength(sim, foes) > 2 * strength(sim, party);
  }

  /** The place before the barrier halfway to the one it goes for: who goes for it in turn waits on the other side. */
  private gate(sim: Sim): { x: number; y: number } {
    const { starts } = sim.layout, a = starts[this.me], b = starts[this.foe];
    // Beside the straight way: along the line from north to south where the other one is across it, else along the one from west to east.
    const facing = (a.tx < sim.layout.w / 2) !== (b.tx < sim.layout.w / 2);
    return within(sim, this.me, ((a.tx + b.tx) / 2 + 2 + (facing ? 0 : this.aside)) * TILE, ((a.ty + b.ty) / 2 + 1.5 + (facing ? this.aside : 0)) * TILE);
  }

  /** Where the army gathers between waves. */
  protected rallyPoint(sim: Sim, home: Building): { x: number; y: number } {
    const cx = (sim.nav.w / 2) * TILE, cy = (sim.nav.h / 2) * TILE, d = dist(home, { x: cx, y: cy });
    return { x: home.x + ((cx - home.x) / d) * 9 * TILE, y: home.y + ((cy - home.y) / d) * 9 * TILE };
  }

  private strategy(sim: Sim, soldiers: Unit[], workers: Unit[], buildings: Building[], halls: Building[]): void {
    const free = soldiers.filter((u) => u.id !== this.scout && !this.isDetached(u));
    const threats = this.threats(sim, buildings);
    // A scout is shot at by whoever stands there. Running after it would lead the army into the camp of a neighbour.
    if (sim.players.length > 2 && threats.reduce((n, e) => n + (e.kind === 'unit' ? UNITS[e.type].bandwidth : 0), 0) <= NEIGHBOURS.scouts) threats.length = 0;
    if (sim.players.length > 2 && threats.length === 0 && !sim.truce && free.length >= HELP.least) {
      const allies = this.allied(sim), theirs = allies.length > 0 ? this.threats(sim, allies) : threats;
      if (strength(sim, free) >= HELP.share * strength(sim, theirs)) threats.push(...theirs);
    }
    const home = halls[0] ?? buildings[0];
    if (!home) return;

    if (sim.players.length > 2 && this.heed(sim, free)) return;
    if (sim.truce) { this.wait(sim, free, workers, buildings, home); return; }
    if (this.assault) {
      this.assault = false;
      this.nextWaveAt = sim.tick;
      const party = free.filter((u) => !this.guard.has(u.id));
      if (party.length > 2) { this.launch(sim, party); return; }
    }
    if (threats.length > 0 && sim.players.length > 2 && sim.foes(threats[0].owner, this.me)) this.grudge = threats[0].owner;

    if (threats.length > 0 && this.phase !== 'attack') {
      this.phase = 'defend';
      const at = threats.reduce((a, b) => (dist(b, home) < dist(a, home) ? b : a));
      if (!this.accepts(sim, free, threats, at, home)) { this.regroup(sim, free, home, true); this.repair(sim, workers, free, home); return; }
      const ready = free.filter((u) => !u.target && !rooted(u) && !this.headedTo(u, at));
      if (ready.length > 0) this.issue(sim, { c: 'amove', player: this.me, units: ready.map((u) => u.id), x: at.x, y: at.y });
      if (free.length < 2 && dist(at, home) < 8 * TILE) {
        const militia = workers.filter((w) => w.orders[0]?.t !== 'attack' && w.orders[0]?.t !== 'construct').slice(0, 5);
        const already = workers.filter((w) => w.orders[0]?.t === 'attack').length;
        if (already < 5 && militia.length > 0) this.issue(sim, { c: 'attack', player: this.me, units: militia.map((w) => w.id), target: at.id });
      }
      this.repair(sim, workers, free, home);
      return;
    }

    if (this.phase === 'attack' && sim.rules && this.recall(sim, free, threats, home)) return;
    if (this.phase === 'attack') {
      const members = new Set(this.army);
      const party = free.filter((u) => members.has(u.id));
      this.army = party.map((u) => u.id);
      if (party.length < Math.max(2, Math.ceil(this.waveSize(this.wave - 1) * 0.25)) || this.broken(sim, party)) {
        this.phase = 'mass';
        this.nextWaveAt = sim.tick + sec(this.plan.waveGap);
        if (sim.players.length > 2) this.pickFoe(sim);
        this.attackTarget = null;
        this.regroup(sim, party, home);
        return;
      }
      if (!this.attackTarget || this.cleared(sim, party, this.attackTarget)) {
        this.attackTarget = this.nextTarget(sim, party[0]);
      }
      this.march(sim, party, this.attackTarget);
      return;
    }

    const barracksUp = buildings.some((b) => BUILDINGS[b.type].role === 'barracks' && b.done);
    this.phase = !barracksUp ? (buildings.some((b) => BUILDINGS[b.type].role === 'barracks') ? 'barracks' : 'opening')
      : this.scout ? 'scout' : 'mass';
    if (!barracksUp) return;
    this.repair(sim, workers, free, home);
    this.regroup(sim, free, home);
    const size = this.waveSize(this.wave);
    const full = sim.bandwidthUsed(this.me) >= sim.maxBandwidth - 2;
    const now = !(sim.players.length > 2 && sim.tick < sec(this.plan.firstWave)) && this.eager(sim, free);
    const patient = sim.tick < this.nextWaveAt + sec(PATIENCE) || free.length < 3;
    if (!now && (sim.tick < this.nextWaveAt || (free.length < size && !full && patient))) return;
    // Early waves are small and leave a garrison; each one brings another gun.
    const line = free.filter((u) => UNITS[u.type].role === 'line');
    const heavies = free.filter((u) => UNITS[u.type].role !== 'line').slice(0, full ? 99 : 1 + this.wave);
    if (this.needsHeavy && heavies.length === 0 && sim.tick < this.nextWaveAt + sec(90)) return;
    this.launch(sim, [...heavies, ...line.slice(0, full || now ? 99 : size - heavies.length)]);
  }

  private launch(sim: Sim, party: Unit[], to?: { x: number; y: number }): void {
    this.phase = 'attack';
    this.wave++;
    this.army = party.map((u) => u.id);
    this.attackTarget = to ?? this.nextTarget(sim, party[0]);
    for (const u of party) if (rooted(u) || u.mode === 'implicit') this.issue(sim, { c: 'toggleMode', player: this.me, units: [u.id] });
    this.issue(sim, { c: 'amove', player: this.me, units: this.army, ...this.attackTarget });
  }

  /** Somebody is at the own base while the army is still on its way: back, instead of trading one base for the other. */
  private recall(sim: Sim, free: Unit[], threats: Entity[], home: Building): boolean {
    const party = free.filter((u) => this.army.includes(u.id)), goal = this.attackTarget;
    if (!goal || party.length === 0 || strength(sim, threats) < 0.35 * strength(sim, party)) return false;
    const mean = (to: { x: number; y: number }): number => party.reduce((n, u) => n + dist(u, to), 0) / party.length;
    if (mean(home) > mean(goal) * 1.2) return false;
    this.phase = 'mass';
    this.army = [];
    this.attackTarget = null;
    this.nextWaveAt = sim.tick + sec(this.plan.waveGap / 2);
    return true;
  }

  /** A ceasefire: build, and in its last seconds line up behind the barrier. Nobody walks into it. */
  private wait(sim: Sim, free: Unit[], workers: Unit[], buildings: Building[], home: Building): void {
    this.phase = buildings.some((b) => BUILDINGS[b.type].role === 'barracks' && b.done) ? 'mass' : 'barracks';
    this.repair(sim, workers, free, home);
    if (sim.truce!.until - sim.tick > sec(MUSTER.last)) { this.regroup(sim, free, home); return; }
    // Some stay at home. The others stand in two halves beside each other, the line in front and the heavy ones behind it.
    const line = free.filter((u) => UNITS[u.type].role === 'line');
    if (this.guard.size === 0) for (const u of line.slice(0, Math.floor(free.length * ARRAY.guard))) this.guard.add(u.id);
    this.regroup(sim, free.filter((u) => this.guard.has(u.id)), home);
    const at = this.gate(sim), d = dist(home, at) || 1, x = (home.x - at.x) / d, y = (home.y - at.y) / d;
    for (const [half, side] of [-1, 1].entries()) for (const front of [true, false]) {
      const back = Math.min(d, (MUSTER.back + (front ? 0 : ARRAY.depth)) * TILE), off = (side * ARRAY.wide * TILE) / 2;
      const group = free.filter((u) => !this.guard.has(u.id) && u.id % 2 === half && (UNITS[u.type].role === 'line') === front);
      const goal = within(sim, this.me, at.x + x * back - y * off, at.y + y * back + x * off);
      if (group.length > 0) this.gather(sim, group, goal, false, 4);
    }
  }

  /** An ally has called: whoever is free goes there at once, and it says whether anybody comes. */
  private heed(sim: Sim, free: Unit[]): boolean {
    for (const p of sim.players) {
      const call = sim.calls[p.id];
      if (!call || p.id === this.me || sim.foes(p.id, this.me) || call.tick <= this.heard) continue;
      this.heard = call.tick;
      const yes = !sim.truce && free.length >= Math.max(HELP.least, Math.ceil(this.waveSize(this.wave) * 0.25));
      this.issue(sim, { c: 'answer', player: this.me, yes });
      if (!yes) continue;
      this.launch(sim, free, { x: call.x, y: call.y });
      return true;
    }
    return false;
  }

  /** What the allies have built. */
  private allied(sim: Sim): Building[] {
    return [...sim.buildings.values()].filter((b) => b.owner !== this.me && !sim.foes(b.owner, this.me));
  }

  /**
   * Every well in reach is empty and there is no army left to speak of, or nothing is left that could train or build anybody:
   * whoever can walk goes for the other side, or the match would never end.
   */
  private lastStand(sim: Sim, workers: Unit[], soldiers: Unit[], buildings: Building[]): boolean {
    // Something is in the making, or can be paid for: a worker from the hall, a soldier from the barracks.
    const p = sim.players[this.me], pays = (role: 'worker' | 'line'): boolean => { const d = unitFor(p.faction, role); return p.data >= sim.cost(this.me, d.data) && p.compute >= sim.cost(this.me, d.compute); };
    const cutOff = workers.length === 0 && !buildings.some((b) => b.queue.length > 0 || b.done && (BUILDINGS[b.type].role === 'hall' && pays('worker') || BUILDINGS[b.type].role === 'barracks' && pays('line')));
    if (!cutOff && (soldiers.length >= REMNANT || workers.length === 0) || workers.some((w) => w.orders.length > 0 && w.orders[0].t !== 'amove' && w.orders[0].t !== 'attack')) { this.idleSince = -1; return false; }
    if (this.idleSince < 0) this.idleSince = sim.tick;
    if (sim.tick - this.idleSince < sec(LAST_STAND)) return false;
    for (const u of soldiers) if (rooted(u) && u.modeTimer === 0 && !u.target) this.issue(sim, { c: 'toggleMode', player: this.me, units: [u.id] });
    const all = [...workers, ...soldiers.filter((u) => !rooted(u))], idle = all.filter((u) => u.orders.length === 0 && !u.target);
    // Workers strike only at what they are told to strike at.
    const near = (u: Unit): Entity | undefined => {
      let best: Entity | undefined, d = 10 * TILE;
      for (const list of [sim.units, sim.buildings]) for (const e of list.values()) if (sim.foes(e.owner, this.me) && dist(e, u) < d && sim.canSee(this.me, e)) { best = e; d = dist(e, u); }
      return best;
    };
    for (const u of all) {
      if (u.orders[0]?.t === 'attack') continue;
      const foe = near(u);
      if (foe) this.issue(sim, { c: 'attack', player: this.me, units: [u.id], target: foe.id });
    }
    if (idle.length > 0 && idle.length * 2 >= all.length) this.issue(sim, { c: 'amove', player: this.me, units: idle.filter((u) => !near(u)).map((u) => u.id), ...this.nextTarget(sim, idle[0]) });
    return true;
  }

  protected waveSize(wave: number): number { const [first, more] = this.style.waves ?? [7, 5]; return this.style.massBefore ?? Math.min(26, first + wave * more); }

  protected headedTo(u: Unit, goal: { x: number; y: number }): boolean {
    const o = u.orders[0];
    if (o?.t !== 'amove') return false;
    const g = o.group ?? o;
    return dist(g, goal) < 5 * TILE;
  }

  private cleared(sim: Sim, party: Unit[], at: { x: number; y: number }): boolean {
    return party.some((u) => dist(u, at) < 5 * TILE) && ![...sim.buildings.values()].some((b) => sim.foes(b.owner, this.me) && dist(b, at) < 6 * TILE && sim.canSee(this.me, b));
  }

  private watch(sim: Sim): void {
    if (this.lookouts.length === 0) {
      for (let ty = GRID / 2; ty < sim.nav.h; ty += GRID) for (let tx = GRID / 2; tx < sim.nav.w; tx += GRID) {
        const free = sim.nav.nearestFree(tx, ty);
        if (free) this.lookouts.push({ x: (free.tx + 0.5) * TILE, y: (free.ty + 0.5) * TILE, seen: 0 });
      }
    }
    if (sim.tick % 24 >= THINK_EVERY) return;
    for (const l of this.lookouts) if (sim.fog[this.me].visibleAt(l.x, l.y)) l.seen = sim.tick;
  }

  /** Remembered enemy buildings, then the enemy start, then the likely places, then whatever has been out of sight the longest. */
  private nextTarget(sim: Sim, from: Unit): { x: number; y: number } {
    let best: { x: number; y: number } | null = null, d = Infinity;
    const several = sim.players.length > 2;
    for (const g of sim.fog[this.me].ghosts.values()) {
      if (several && sim.players[g.owner].out !== undefined) continue;
      const at = { x: (g.tx + g.w / 2) * TILE, y: (g.ty + g.h / 2) * TILE };
      const s = dist(at, from) - (BUILDINGS[g.type].role === 'hall' ? 120 : 0) - (several && g.owner === this.foe ? 20 * TILE : 0);
      if (s < d) { d = s; best = at; }
    }
    if (best) return best;
    const foe = sim.layout.starts[this.foe];
    // Extractors sit in corners a passing army does not see, so every compute node gets a visit of its own.
    const nodes = sim.layout.resources.filter((r) => r.res === 'compute');
    const spots = [foe, ...nodes, ...sim.layout.naturals, ...sim.layout.sweep];
    if (this.searchIndex >= spots.length && this.lookouts.length > 0) {
      const next = this.lookouts.reduce((a, b) => (b.seen < a.seen || (b.seen === a.seen && dist(b, from) < dist(a, from)) ? b : a));
      next.seen = sim.tick;
      return { x: next.x, y: next.y };
    }
    const s = spots[this.searchIndex++ % spots.length];
    return { x: (s.tx + 2) * TILE, y: (s.ty + 1.5) * TILE };
  }

  private regroup(sim: Sim, units: Unit[], home: Building, fallBack = false): void { this.gather(sim, units, fallBack ? home : this.rallyPoint(sim, home), fallBack); }
  private gather(sim: Sim, units: Unit[], at: { x: number; y: number }, fallBack = false, loose = 6): void {
    const free = sim.nav.nearestFree(Math.floor(at.x / TILE), Math.floor(at.y / TILE));
    if (!free) return;
    const rally = { x: (free.tx + 0.5) * TILE, y: (free.ty + 0.5) * TILE };
    const away = units.filter((u) => (fallBack ? u.orders[0]?.t !== 'move' : u.orders.length === 0 && !u.target) && u.modeTimer === 0 && dist(u, rally) > loose * TILE);
    for (const u of away) if (rooted(u)) this.issue(sim, { c: 'toggleMode', player: this.me, units: [u.id] });
    const go = away.filter((u) => !rooted(u));
    if (go.length > 0) this.issue(sim, { c: fallBack ? 'move' : 'amove', player: this.me, units: go.map((u) => u.id), ...rally });
  }

  private repair(sim: Sim, workers: Unit[], soldiers: Unit[], home: Building): void {
    const hurt = soldiers.find((u) => UNITS[u.type].mechanical && u.hp < u.maxHp * 0.8 && dist(u, home) < 16 * TILE);
    if (!hurt || sim.players[this.me].data < 60) return;
    if (workers.filter((w) => w.orders[0]?.t === 'repair').length >= 2) return;
    const w = this.builder(sim, workers, hurt);
    if (w) this.issue(sim, { c: 'repair', player: this.me, units: [w.id], target: hurt.id });
  }

  // ---- micro -------------------------------------------------------------------------------

  private visibleFoes(sim: Sim): Entity[] {
    const foes: Entity[] = [];
    if (sim.truce) return foes;
    for (const e of sim.units.values()) if (sim.foes(e.owner, this.me) && UNITS[e.type].role !== 'worker' && sim.canSee(this.me, e)) foes.push(e);
    for (const b of sim.buildings.values()) if (sim.foes(b.owner, this.me) && sim.canSee(this.me, b)) foes.push(b);
    return foes;
  }

  /**
   * Under fire from something nobody sees: the closest detectors go and look, everybody else gets out of its reach
   * meanwhile. Once it is uncovered, whoever is near attacks.
   */
  private hunt(sim: Sim, soldiers: Unit[]): void {
    this.hunters.clear();
    const detectors = soldiers.filter((u) => UNITS[u.type].detect);
    for (const [id, a] of this.ambushes) {
      const foe = sim.entity(id), seen = foe !== undefined && sim.canSee(this.me, foe);
      // Long ago, or a detector stands there and finds nothing.
      if (sim.tick - a.tick > sec(AMBUSH.memory) || (!seen && detectors.some((u) => dist(u, a) < 4 * TILE))) { this.ambushes.delete(id); continue; }
      const free = soldiers.filter((u) => !u.target && !rooted(u) && u.modeTimer === 0 && u.runaway === 0);
      if (seen) {
        const join = free.filter((u) => dist(u, a) < 10 * TILE && !this.headedTo(u, a));
        if (join.length > 0) this.issue(sim, { c: 'amove', player: this.me, units: join.map((u) => u.id), x: a.x, y: a.y });
        continue;
      }
      const sent = detectors.filter((u) => !this.hunters.has(u.id) && dist(u, a) < AMBUSH.call * TILE).sort((p, q) => dist(p, a) - dist(q, a) || p.id - q.id).slice(0, 2);
      for (const u of sent) {
        this.hunters.add(u.id);
        if (u.modeTimer > 0) continue;
        if (rooted(u)) this.issue(sim, { c: 'toggleMode', player: this.me, units: [u.id] });
        else if (!u.target && !this.headedTo(u, a)) this.issue(sim, { c: 'amove', player: this.me, units: [u.id], x: a.x, y: a.y });
      }
      // An attack without a detector presses on instead of waiting for one that will not come.
      if (sent.length === 0 && this.phase === 'attack') continue;
      for (const u of free) {
        const d = dist(u, a);
        if (UNITS[u.type].detect || d > AMBUSH.reach * TILE) continue;
        const k = (AMBUSH.reach + 1.5) * TILE / (d || 1);
        const at = sim.nav.nearestFree(Math.floor((a.x + (u.x - a.x) * k) / TILE), Math.floor((a.y + (u.y - a.y) * k) / TILE));
        if (at) this.issue(sim, { c: 'move', player: this.me, units: [u.id], x: (at.tx + 0.5) * TILE, y: (at.ty + 0.5) * TILE });
      }
    }
  }

  /** The closest enemy worker in sight, or else the wells beside the enemy start. */
  protected prey(sim: Sim, from: { x: number; y: number }): { x: number; y: number } {
    let best: { x: number; y: number } | null = null, d = Infinity;
    for (const e of sim.units.values()) {
      if (!sim.foes(e.owner, this.me) || UNITS[e.type].role !== 'worker' || !sim.canSee(this.me, e)) continue;
      const k = dist(e, from);
      if (k < d) { d = k; best = e; }
    }
    if (best) return { x: best.x, y: best.y };
    const s = sim.layout.starts[this.foe], hall = { x: (s.tx + 2) * TILE, y: (s.ty + 1.5) * TILE };
    const wells = [...sim.resources.values()].filter((r) => r.res === 'data' && dist(r, hall) < WELL_REACH);
    const well = wells.reduce<{ x: number; y: number }>((a, b) => (dist(b, from) < dist(a, from) ? b : a), wells[0] ?? hall);
    return { x: (well.x + hall.x) / 2, y: (well.y + hall.y) / 2 };
  }

  /** Aimed skills go where most enemies stand together, one at a time, and never onto a spot that is taken already. */
  private skills(sim: Sim, soldiers: Unit[], foes: Entity[]): void {
    const taken: { x: number; y: number }[] = sim.strikes.filter((s) => s.owner === this.me);
    for (const u of soldiers) {
      const s = UNITS[u.type].skill;
      if (!s || !skillReady(u) || u.runaway > 0 || u.orders[0]?.t === 'skill') continue;
      const near = foes.filter((e) => e.kind === 'unit' && dist(e, u) < (s.range - 0.5) * TILE && !taken.some((t) => dist(t, e) < s.radius * TILE));
      const spot = crowd(near, s.radius, (e) => (e.kind === 'unit' ? UNITS[e.type].bandwidth : 0));
      if (!spot || spot.sum < WORTH) continue;
      this.issue(sim, { c: 'skill', player: this.me, units: [u.id], x: spot.at.x, y: spot.at.y });
      taken.push(spot.at);
    }
  }

  /** Stances and abilities of the faction, unit by unit. */
  protected abstract micro(sim: Sim, soldiers: Unit[], foes: Entity[]): void;
}
