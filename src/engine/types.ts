import type { BuildingType, FactionId, SkillDef, UnitType } from '../data';
import type { BranchId } from '../data/branches';
import type { TileRect } from '../map/navGrid';

export type PlayerId = 0 | 1 | 2 | 3;
export type ResKind = 'data' | 'compute';

export type Order =
  | { t: 'move'; x: number; y: number; group?: { x: number; y: number } }
  | { t: 'amove'; x: number; y: number; group?: { x: number; y: number } }
  | { t: 'patrol'; pts: { x: number; y: number }[]; i: number }
  | { t: 'attack'; target: number }
  | { t: 'hold' }
  | { t: 'gather'; target: number; phase: 'go' | 'mine' | 'return'; timer: number }
  | { t: 'build'; type: BuildingType; tx: number; ty: number; grace: number }
  | { t: 'construct'; target: number }
  | { t: 'repair'; target: number; owed: number }
  | { t: 'cast'; x: number; y: number }
  | { t: 'skill'; x: number; y: number };

export type UnitMode = 'normal' | 'implicit' | 'siege' | 'deploying' | 'undeploying' | 'burrowing' | 'burrowed' | 'surfacing';

/** Fixed to the spot until it changes its mode again. */
export const rooted = (u: { mode: UnitMode }): boolean => u.mode === 'siege' || u.mode === 'burrowed';

/** The route a unit is following. */
export interface Route {
  gx: number; gy: number;
  pts: number[];
  i: number;
  reached: boolean;
  version: number;
  madeAt: number;
}

export interface Unit {
  kind: 'unit';
  id: number; owner: PlayerId; type: UnitType;
  x: number; y: number;
  /** State at the previous tick, for interpolation only. */
  px: number; py: number; pfacing: number; pturret: number;
  facing: number; turret: number;
  r: number;
  hp: number; maxHp: number; shield: number; maxShield: number;
  orders: Order[];
  route: Route | null;
  /** Wants to move this tick. */
  want: boolean;
  moving: boolean;
  stuck: number; sampleX: number; sampleY: number;
  /** Gave up on the current destination; the order counts as finished. */
  arrived: boolean;
  target: number;
  anchorX: number; anchorY: number;
  cooldown: number;
  lastCombat: number; lastShot: number;
  energy: number; abilityCd: number;
  heat: number; stun: number;
  /** Hallucination 0-100, and ticks left of a runaway. */
  ood: number; runaway: number;
  distillCd: number;
  mode: UnitMode; modeTimer: number;
  holdFire: boolean;
  /** Damage waiting in the memory buffer of a Darcy field. */
  delayed: number;
  /** Fired during the current implicit solve; ticks left of the reassembly that follows it. */
  solving: boolean; recompile: number;
  /** Member of an airdropped squad: when it dissolves, and the unit that keeps it sane. */
  squad: { until: number; core: number } | null;
  /** Being pushed back: px per tick and ticks left. */
  /** `swept`: carried along by water, so it cannot walk by itself. */
  push: { x: number; y: number; left: number; swept?: boolean } | null;
  /** Ticks until which it fires slower, and until which a swarm has to find itself again. */
  noisyUntil: number; resetUntil: number;
  /** Thrown up: ticks until it is back on the ground. */
  air: number;
  /** Fallen into a hole: ticks until it has climbed out. */
  pit: number;
  /** Marked by the other side: whoever stands near it when it falls is hit as well. `gen` counts how often the mark was handed on. */
  mark: Mark | null;
  /** Burrowed, but found by a detector of the other side. */
  exposed: boolean;
  cargo: { res: ResKind; amount: number } | null;
  /** Resource to go back to after an interrupting build order. */
  lastResource: number;
  dead: boolean;
}

export interface Building {
  kind: 'building';
  id: number; owner: PlayerId; type: BuildingType;
  tx: number; ty: number; w: number; h: number;
  /** centre, px */
  x: number; y: number;
  hp: number; maxHp: number; shield: number; maxShield: number;
  progress: number; done: boolean;
  /** Last tick on which a worker advanced construction. */
  workedAt: number;
  queue: { type: UnitType; left: number; total: number; /** Terms of the order, where a branch can change them later: price, units, bandwidth. */ terms?: { data: number; compute: number; count: number; size: number } }[];
  rally: { x: number; y: number; resource: number } | null;
  /** For extractors: the compute node underneath. */
  node: number;
  lastCombat: number;
  dead: boolean;
}

export interface Resource {
  kind: 'resource';
  id: number; res: ResKind;
  tx: number; ty: number; w: number; h: number;
  x: number; y: number;
  amount: number; max: number;
  rich: boolean;
  /** Worker currently mining here. */
  user: number;
  /** Extractor built on top. */
  extractor: number;
  /** Wells: head 0-100, its recharge per second and the current loss to pumping per second. */
  head: number; recharge: number; drain: number;
  /** Stands on or beside clay. */
  clay: boolean;
  /** The ground here has given way and the head has not recovered since. */
  settled: boolean;
}

/** Ground that has cracked and will give way at tick `due`. `id` is the one of the hole it becomes. */
export interface Crack { id: number; x: number; y: number; at: number; due: number }
/** High water on its way: from the northern edge down, or (`dir` -1) up from the southern one. `at` is the tick at which its crest enters the map. */
export interface Flood { dir: 1 | -1; at: number; hit: number[]; wells: number[] }

/** Ground that has given way around an overpumped well. */
export interface Sink { id: number; x: number; y: number; until: number }

export interface Wall {
  id: number; owner: PlayerId;
  x: number; y: number;
  tiles: { tx: number; ty: number }[];
  hp: number; maxHp: number;
  until: number;
}

/** An ultimate at work. A Darcy field ends in a wave; a drop ends in a squad. `at` is the tick it began. */
export type Ultimate = { id: number; owner: PlayerId; x: number; y: number; at: number } & (
  | { k: 'darcy'; until: number; pool: number }
  | { k: 'wave'; damage: number; hit: number[] }
  | { k: 'thm'; until: number }
  | { k: 'drop'; until: number }
  /** Covers the whole map; `wells` are the ones it looks through. */
  | { k: 'enkf'; until: number; wells: number[] });

export interface Mark { owner: PlayerId; by: number; until: number; gen: number }

/** Something on its way under the ground: aimed at tick `at`, breaks out at tick `due`. Or a mark that lost its bearer and is about to discharge. */
/** Stretch of a stream that splits; `tip`: it ends there. */
export interface Arm { x0: number; y0: number; x1: number; y1: number; level: number; tip: boolean }
export interface Strike { k: 'karst' | 'graph' | 'tide' | 'braid'; /** Link of a chain, or the step that comes next. */ gen: number; way?: Arm[]; hit?: number[]; id: number; owner: PlayerId; by: number; x0: number; y0: number; x: number; y: number; at: number; due: number }

export interface Projectile {
  id: number; owner: PlayerId;
  kind: 'bullet' | 'shell' | 'arty';
  source: number; target: number;
  x: number; y: number; px: number; py: number;
  sx: number; sy: number; tx: number; ty: number;
  /** ticks flown / total ticks, for artillery arcs */
  age: number; life: number;
}

export type Entity = Unit | Building;
export type AnyEntity = Unit | Building | Resource;

export interface Stats {
  mined: number; trained: number; built: number;
  unitsLost: number; buildingsLost: number; unitsKilled: number; buildingsRazed: number;
  damage: number;
  /** Data and compute gained by distillation. */
  distilled: number;
  /** Ultimates cast. */
  ultimates: number;
}

export interface PlayerState {
  id: PlayerId; faction: FactionId;
  data: number; compute: number;
  /** Distillation charge 0-100, and the tick from which the ultimate is off cooldown. */
  charge: number; ultimateAt: number;
  stats: Stats;
  /** With more than two players: the tick on which this one fell. */
  out?: number;
  /** With more than two players: the tick by which a new hall has to stand, since the last one is gone. */
  rebuild?: number;
}

type Base = { player: PlayerId };
type Group = Base & { units: number[]; queued?: boolean };
export type Command =
  | (Group & { c: 'move' | 'amove' | 'patrol'; x: number; y: number })
  | (Group & { c: 'attack' | 'gather' | 'construct' | 'repair'; target: number })
  | (Group & { c: 'return' })
  | (Base & { units: number[]; c: 'stop' | 'hold' | 'toggleMode' })
  | (Base & { units: number[]; c: 'holdFire'; on: boolean })
  | (Group & { c: 'build'; type: BuildingType; tx: number; ty: number })
  | (Group & { c: 'cast' | 'skill'; x: number; y: number })
  | (Base & { c: 'train'; building: number; type: UnitType })
  | (Base & { c: 'cancelTrain'; building: number; index: number })
  | (Base & { c: 'cancelBuild'; building: number })
  | (Base & { c: 'rally'; building: number; x: number; y: number; resource?: number })
  | (Base & { c: 'ultimate' | 'power'; x: number; y: number })
  | (Base & { c: 'branch'; branch: BranchId })
  | (Base & { c: 'resign' })
  /** Among allies: come here. And what a computer says to it. */
  | (Base & { c: 'call'; x: number; y: number })
  | (Base & { c: 'answer'; yes: boolean });

export type Notice =
  | 'noData' | 'noCompute' | 'noBandwidth' | 'queueFull' | 'badSite' | 'needField'
  | 'needNode' | 'enemyOnSite' | 'tooCloseToWells' | 'needTech' | 'noEnergy' | 'onCooldown'
  | 'deployed' | 'burrowed' | 'noSeed' | 'unexplored' | 'runaway' | 'onlyOne' | 'needUltimate' | 'noCharge' | 'noTarget'
  | 'unseen' | 'ceasefire' | 'waits' | 'busy' | 'branchLocked' | 'needHall' | 'needStage' | 'needBranch';

/** What happened during a tick. Audio and particles read these; the simulation never does. */
export type SimEvent =
  | { e: 'beam'; x0: number; y0: number; x1: number; y1: number; unit: UnitType; blocked: boolean }
  | { e: 'shot'; x: number; y: number; angle: number; kind: 'bullet' | 'shell' | 'arty' | 'tool'; id: number }
  | { e: 'hit'; x: number; y: number; id: number; shield: boolean; amount: number; air?: boolean }
  | { e: 'splash'; x: number; y: number; hits: number[] }
  | { e: 'death'; x: number; y: number; id: number; unit?: UnitType; building?: BuildingType; owner: PlayerId }
  | { e: 'placed'; id: number; owner: PlayerId }
  | { e: 'complete'; id: number; owner: PlayerId; x: number; y: number }
  | { e: 'trained'; id: number; owner: PlayerId; x: number; y: number; unit: UnitType }
  | { e: 'deposit'; owner: PlayerId; x: number; y: number; res: ResKind; amount: number }
  | { e: 'weld'; x: number; y: number }
  | { e: 'crack'; x: number; y: number; id: number }
  /** `ids`: those who fell in. */
  | { e: 'subside'; x: number; y: number; ids?: number[]; /** Whose they were: the dead cannot be asked any more. */ owners?: PlayerId[] }
  /** The river begins to shine; later its crest comes in, sweeps somebody away, and fills a well. */
  | { e: 'flood'; phase: 'warn' | 'crest'; dir: 1 | -1 }
  | { e: 'swept'; x: number; y: number; ids: number[]; owners: PlayerId[] }
  | { e: 'refill'; x: number; y: number; id: number }
  | { e: 'mine'; owner: PlayerId; x: number; y: number }
  | { e: 'attacked'; owner: PlayerId; x: number; y: number; building: boolean }
  | { e: 'overheat'; id: number; x: number; y: number }
  | { e: 'mode'; id: number; x: number; y: number; mode: UnitMode }
  | { e: 'wall'; x: number; y: number; id: number }
  | { e: 'wallHit'; x: number; y: number }
  | { e: 'reflect'; x: number; y: number; tx: number; ty: number; id: number }
  /** An arc and everybody it went through, the one who sent it first. */
  | { e: 'arc'; x: number; y: number; id: number; owner: PlayerId; to: { id: number; x: number; y: number }[]; blocked: boolean }
  | { e: 'mark'; x: number; y: number; id: number; owner: PlayerId; gen: number }
  | { e: 'chain'; x: number; y: number; owner: PlayerId; gen: number; to: { id: number; x: number; y: number }[] }
  | { e: 'wallDown'; x: number; y: number }
  | { e: 'runaway'; id: number; x: number; y: number }
  | { e: 'misfire'; id: number; x0: number; y0: number; x1: number; y1: number }
  | { e: 'distill'; owner: PlayerId; id: number; x: number; y: number; fx: number; fy: number; res: ResKind; amount: number }
  | { e: 'ultimate'; owner: PlayerId; faction: FactionId; x: number; y: number }
  /** A side has chosen its branch, or it is in force now. Both sides hear of it. */
  | { e: 'branch'; owner: PlayerId; branch: BranchId; ready: boolean }
  | { e: 'power'; owner: PlayerId; branch: BranchId; x: number; y: number }
  /** Damage put off, and damage settled later (`full` without mercy). */
  | { e: 'delayed'; id: number; x: number; y: number; amount: number }
  | { e: 'settled'; id: number; x: number; y: number; amount: number; full: boolean }
  | { e: 'wave'; owner: PlayerId; x: number; y: number; damage: number }
  | { e: 'waveHit'; id: number; x: number; y: number }
  | { e: 'compact'; x: number; y: number; owner: PlayerId }
  | { e: 'recompile'; id: number; x: number; y: number }
  | { e: 'landed'; owner: PlayerId; x: number; y: number; ids: number[] }
  | { e: 'collapse'; owner: PlayerId; id: number; x: number; y: number }
  | { e: 'spike'; owner: PlayerId; id: number; x0: number; y0: number; x1: number; y1: number; hits: number[]; deep: boolean }
  | { e: 'miss'; id: number; x: number; y: number }
  | { e: 'mutate'; owner: PlayerId; x: number; y: number }
  | { e: 'skill'; owner: PlayerId; id: number; kind: SkillDef['kind']; x: number; y: number; tx: number; ty: number }
  | { e: 'erupt'; owner: PlayerId; x: number; y: number; hits: number; up: number[] }
  /** The water rises and pushes, runs back and takes them along, and meets in the middle. */
  | { e: 'tide'; owner: PlayerId; x: number; y: number; phase: 'rise' | 'ebb' | 'clash'; ids: number[] }
  /** A stream has run through all arms of one level. */
  | { e: 'stream'; owner: PlayerId; level: number; rare: boolean; arms: Arm[]; ids: number[] }
  | { e: 'land'; id: number; x: number; y: number; heavy: boolean }
  /** The barrier of a ceasefire has come down. `across`: it also ran from west to east. */
  | { e: 'truce'; across: boolean }
  /** One of more than two players has lost the last hall. */
  | { e: 'fallen'; owner: PlayerId; x: number; y: number }
  /** One of four has lost the last hall and can still build another until tick `until`, or has just finished it (null). */
  | { e: 'homeless'; owner: PlayerId; until: number | null }
  | { e: 'call'; owner: PlayerId; x: number; y: number }
  | { e: 'answer'; owner: PlayerId; yes: boolean }
  | { e: 'notice'; owner: PlayerId; code: Notice };

export type { TileRect };
