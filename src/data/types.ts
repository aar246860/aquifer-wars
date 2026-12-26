export type FactionId = 'analyticals' | 'numerics' | 'agents' | 'stochastics';
export type DamageType = 'normal' | 'siege';
export type ArmorType = 'light' | 'heavy' | 'building';

export type UnitType = 'probe' | 'theis' | 'mirror' | 'rover' | 'upwind' | 'mesh' | 'crawler' | 'blackbox' | 'pinn' | 'seed' | 'swarm' | 'lurker' | 'karst' | 'graph' | 'tide' | 'braid';
export type BuildingType =
  | 'axiom' | 'boundary' | 'analyticExtractor' | 'darcy' | 'sanctum'
  | 'command' | 'server' | 'refinery' | 'fvm' | 'thmFoundry'
  | 'datalake' | 'tokenCache' | 'featureWell' | 'proxyPrinter' | 'orchestrator'
  | 'prior' | 'variogram' | 'sampler' | 'spawner' | 'assimilator';

/** How damage travels. Every delivery except `tool` can be stopped by a boundary wall. A `spike` runs through the ground, an `arc` jumps from one to the next. */
export type Delivery = 'tool' | 'beam' | 'bullet' | 'shell' | 'arty' | 'spike' | 'arc';

export interface WeaponDef {
  damage: number;
  type: DamageType;
  /** tiles */
  range: number;
  /** seconds */
  cooldown: number;
  delivery: Delivery;
  /** Rings of splash, inner to outer: radius in tiles and share of the damage. */
  splash?: readonly { radius: number; share: number }[];
  /** Jumps of an arc: tiles from one to the next at most, and the share of the damage for each that it reaches. */
  chain?: { reach: number; shares: readonly number[] };
  /** CFL heat added by each shot. */
  heat?: number;
  /** Factor on damage to the shields of one faction, above or below 1; what spills over to the hull is not scaled. */
  shieldBonus?: { faction: FactionId; factor: number };
}

/** An aimed ability of the new units. The ground shows it before it happens. */
export interface SkillDef {
  kind: 'karst' | 'graph' | 'tide' | 'braid';
  name: string;
  text: string;
  /** seconds */
  cooldown: number;
  /** tiles */
  range: number;
  radius: number;
  damage: number;
}

export interface UnitDef {
  id: UnitType;
  faction: FactionId;
  name: string;
  role: 'worker' | 'line' | 'tactical' | 'siege';
  /** Price of one order. */
  data: number;
  compute: number;
  /** Of a single unit. */
  bandwidth: number;
  /** Units per order, when it is more than one. */
  batch?: number;
  /** seconds */
  buildTime: number;
  hp: number;
  shield: number;
  armor: ArmorType;
  /** Share of splash damage it takes, when that is not all of it. */
  splashTaken?: number;
  weapon: WeaponDef;
  speed: number;
  /** tiles */
  sight: number;
  /** collision radius, px */
  radius: number;
  /** radians per tick */
  turretRate: number;
  /** Can be repaired by a rover. */
  mechanical: boolean;
  hotkey: string;
  requires: readonly BuildingType[];
  blurb: string;
  counter: string;
  /** Black box: hallucinates out of distribution. */
  ood?: boolean;
  /** Radius (tiles) of the calibration ring this unit carries. */
  calibration?: number;
  /** Steals compute from enemy buildings within this many tiles. */
  siphon?: number;
  /** Uncovers burrowed enemies within this many tiles. */
  detect?: number;
  /** Damage varies from attack to attack. */
  variance?: boolean;
  /** Hits leave noise on the target. */
  noise?: boolean;
  /** Can hide in the ground; seconds to get in or out. */
  burrow?: number;
  /** Senses enemy units this many tiles beyond its sight. */
  kriging?: number;
  skill?: SkillDef;
  /** What a unit is modelled on: a real paper, and what it says in one plain sentence. */
  research?: { cite: string; doi: string; plain: string };
  implicit?: { speedFactor: number; damageFactor: number };
  siege?: { weapon: WeaponDef; transformTime: number };
  wall?: {
    energy: number; maxEnergy: number; startEnergy: number; regen: number;
    tiles: number; duration: number; cooldown: number; hp: number; castRange: number;
  };
}

export interface BuildingDef {
  id: BuildingType;
  faction: FactionId;
  name: string;
  /** `ultimate`: one per player at a time, sites included. */
  role: 'hall' | 'supply' | 'extractor' | 'barracks' | 'ultimate';
  data: number;
  compute: number;
  /** seconds */
  buildTime: number;
  hp: number;
  shield: number;
  bandwidth: number;
  /** footprint, tiles */
  w: number;
  h: number;
  sight: number;
  produces: readonly UnitType[];
  requires: readonly BuildingType[];
  /** Radius (tiles) of the construction field this building projects. */
  field?: number;
  /** Radius (tiles) in which friendly black boxes stay in distribution. */
  calibration?: number;
  needsField: boolean;
  /** True: finishes by itself. False: a worker has to stay on site. */
  selfBuild: boolean;
  /** The worker turns into the building. */
  mutation?: boolean;
  hotkey: string;
  blurb: string;
}
