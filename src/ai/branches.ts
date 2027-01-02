import { BUILDINGS, UNITS, type BuildingDef, type FactionId } from '../data';
import { BRANCHES, branchPair, type BranchId, type MorphSpec, type PowerKind } from '../data/branches';
import { TILE, Terrain } from '../engine/constants';
import { hypot } from '../engine/exact';
import { Prng } from '../engine/prng';
import type { Sim } from '../engine/sim';
import { rooted, type Building, type Command, type Entity, type PlayerId, type Unit } from '../engine/types';

type Pt = { x: number; y: number };
const far = (a: Pt, b: Pt): number => hypot(a.x - b.x, a.y - b.y) / TILE;
const isUnit = (e: Entity): e is Unit => e.kind === 'unit';
/** Seconds before a computer player spends anything on its second stage. A swarm that saves up any earlier has no numbers for the first clash. */
export const FROM: Record<FactionId, number> = { analyticals: 200, numerics: 225, agents: 262, stochastics: 260 };

/** What a computer player can know when it chooses: the map, the other side and its choice, and whom it has seen. */
interface Look { foe: string; foeBranch: BranchId | null; rough: number; shooters: number; big: number; many: number }

/** How much speaks for a branch. Only the difference between the two of a pair counts. */
const APPEAL: Record<BranchId, (l: Look) => number> = {
  lagging: (l) => 0.8 + l.big - (l.foeBranch === 'fdm' || l.foeBranch === 'ensemble' ? 0.4 : 0),
  metamaterial: (l) => 0.4 + l.shooters + (l.foeBranch === 'meshless' ? 0.5 : 0) - (l.foeBranch === 'kriging' ? 0.8 : 0),
  fdm: (l) => 0.8 + l.many * 0.6 - l.rough * 2 + (l.foeBranch === 'lagging' ? 0.5 : 0) - (l.foeBranch === 'metamaterial' ? 0.3 : 0),
  meshless: (l) => 0.4 + l.big * 0.8 + l.rough * 2 + (l.foeBranch === 'kriging' ? 0.5 : 0) - (l.foeBranch === 'metamaterial' ? 0.3 : 0),
  attention: (l) => 0.5 + l.many + (l.foeBranch === 'metamaterial' ? 0.3 : 0),
  pinn: (l) => 0.5 + l.big + (l.foe === 'stochastics' ? 0.3 : 0) + (l.foeBranch === 'ensemble' ? 0.4 : 0),
  kriging: (l) => 0.6 + l.shooters * 0.4 + (l.foeBranch === 'metamaterial' ? 0.7 : 0) - (l.foeBranch === 'meshless' ? 0.4 : 0),
  ensemble: (l) => 0.7 + l.big * 0.6 + (l.foeBranch === 'lagging' ? 0.5 : 0) - (l.foeBranch === 'pinn' ? 0.5 : 0),
};

/** How often a computer takes the branch that less speaks for. Without it most pairings would show the same choice in every match. */
export const WHIM = 0.28;

/** The second stage of a computer player: which branch, when, and how to play it. It sees no more than the fog lets it. */
export class Pilot {
  private readonly rng: Prng;
  private readonly seen = new Map<number, { shoots: boolean; big: boolean }>();
  private lean = 0;
  /** In this match it goes the other way. */
  private whim = false;
  /** Seconds before it spends anything on the second stage, where the rules of the match set them. */
  from: number | null = null;
  /** Whom it is up against. */
  foe: PlayerId;

  constructor(private readonly me: PlayerId, seed: number, private readonly forced?: BranchId) {
    this.foe = me === 0 ? 1 : 0;
    this.rng = new Prng((seed ^ 0xb4a9c) >>> 0);
    // Two computers of the same mind would always play the same match.
    this.lean = this.rng.range(-0.35, 0.35);
    this.whim = this.rng.next() < WHIM;
  }

  /** The branch it has, or the one it is heading for. */
  goal(sim: Sim): BranchId {
    const { branch } = sim.traits!.stages[this.me];
    if (branch) return branch;
    const [a, b] = branchPair(sim.players[this.me].faction);
    if (this.forced === a.id || this.forced === b.id) return this.forced;
    const l = this.look(sim);
    return (APPEAL[a.id](l) + this.lean >= APPEAL[b.id](l)) !== this.whim ? a.id : b.id;
  }
  has(sim: Sim, id: BranchId): boolean { return sim.traits?.branch(this.me)?.id === id; }

  private look(sim: Sim): Look {
    const { foe } = this, all = [...this.seen.values()], n = Math.max(1, all.length), home = sim.layout.starts[this.me];
    let rough = 0, tiles = 0;
    for (let ty = home.ty - 10; ty <= home.ty + 12; ty += 2) for (let tx = home.tx - 10; tx <= home.tx + 13; tx += 2) {
      const g = sim.nav.terrainAt(tx * TILE, ty * TILE);
      tiles++;
      if (g === Terrain.CLAY || g === Terrain.FAULT) rough++;
    }
    return {
      foe: sim.players[foe].faction, foeBranch: sim.traits!.stages[foe].branch, rough: rough / tiles + (sim.layout.id === 'fault' ? 0.2 : 0),
      shooters: all.filter((s) => s.shoots).length / n, big: all.filter((s) => s.big).length / n, many: Math.min(1, all.length / 20),
    };
  }

  /** What the barracks leave alone while it saves up for the choice or for the next call. */
  keep(sim: Sim, kept: { data: number; compute: number }): { data: number; compute: number } {
    const t = sim.traits!, s = t.stages[this.me], d = BRANCHES[this.goal(sim)];
    if (!s.branch) {
      const why = sim.tick > (this.from ?? FROM[sim.players[this.me].faction]) * 24 ? t.problem(this.me, d.id) : 'needStage';
      return why === null || why === 'noData' || why === 'noCompute' ? { data: Math.max(kept.data, sim.players[this.me].compute >= d.compute ? d.data : 0), compute: Math.max(kept.compute, d.compute) } : kept;
    }
    return s.ready && s.powerAt - sim.tick < 10 * 24 ? { data: kept.data, compute: Math.max(kept.compute, d.power.compute) } : kept;
  }

  update(sim: Sim, soldiers: Unit[], foes: Entity[], issue: (c: Command) => void): void {
    const t = sim.traits!;
    for (const e of foes) if (isUnit(e) && !e.squad) { const w = sim.weapon(e); this.seen.set(e.id, { shoots: w.delivery !== 'tool', big: w.damage > 12 || !!UNITS[e.type].siege }); }
    if (!t.stages[this.me].branch) {
      const id = this.goal(sim);
      if (sim.tick > (this.from ?? FROM[sim.players[this.me].faction]) * 24 && t.problem(this.me, id) === null) issue({ c: 'branch', player: this.me, branch: id });
      return;
    }
    const d = t.branch(this.me);
    if (!d) return;
    const wants = STANCE[d.morph.trait];
    if (wants) {
      const turn = soldiers.filter((u) => u.type === d.morph.unit && wants(sim, u, soldiers, foes, t.second(u)) !== t.second(u));
      if (turn.length > 0) issue({ c: 'toggleMode', player: this.me, units: turn.map((u) => u.id) });
    }
    if (d.id === 'lagging') this.cannons(sim, soldiers, foes, issue);
    if (t.powerProblem(this.me) !== null) return;
    const at = AIM[d.power.kind](sim, this.me, soldiers, foes, d.power.radius);
    if (at) issue({ c: 'power', player: this.me, x: at.x, y: at.y });
  }

  /** A cannon with somebody at its throat steps back towards its friends. */
  private cannons(sim: Sim, soldiers: Unit[], foes: Entity[], issue: (c: Command) => void): void {
    const home = sim.traits!.hall(this.me);
    for (const u of soldiers) {
      if (u.type !== 'tide' || u.orders[0]?.t === 'move' || u.orders[0]?.t === 'skill') continue;
      const foe = foes.find((e) => isUnit(e) && far(e, u) < 2.6);
      if (!foe || !home || soldiers.filter((o) => o !== u && far(o, u) < 6).length < 3) continue;
      const l = far(home, u) || 1, k = Math.min(1, 3 / l);
      issue({ c: 'move', player: this.me, units: [u.id], x: u.x + (home.x - u.x) * k, y: u.y + (home.y - u.y) * k });
    }
  }

  /** What lines a building up with the others is worth to whoever lives by the grid. */
  siteBonus(sim: Sim, def: BuildingDef, tx: number, ty: number, own: readonly Building[]): number {
    if (this.goal(sim) !== 'fdm') return 0;
    let n = 0;
    for (const b of own) {
      const beside = Math.max(b.tx - (tx + def.w), tx - (b.tx + b.w)), below = Math.max(b.ty - (ty + def.h), ty - (b.ty + b.h));
      if ((beside === 1 && (ty === b.ty || ty + def.h === b.ty + b.h)) || (below === 1 && (tx === b.tx || tx + def.w === b.tx + b.w))) n++;
    }
    return Math.min(3, n) * 5;
  }
}

const LONG = 24 * 2;
const close = (sim: Sim, u: Unit, foes: readonly Entity[]): number => foes.reduce((m, e) => (isUnit(e) ? Math.min(m, sim.gap(u, e)) : m), Infinity) / TILE;
/** Which of its two stances suits a unit now: true for the second. Whoever has only a trick says when to do it. */
export const STANCE: Partial<Record<MorphSpec['trait'], (sim: Sim, u: Unit, soldiers: Unit[], foes: Entity[], second: boolean) => boolean>> = {
  /** Heavy shots from behind the others; somebody at its throat, or on the move under fire, and it fires as fast as it can. */
  ChargedCannon(sim, u, _soldiers, foes, second) {
    const d = close(sim, u, foes);
    return second ? d < 4.5 : d < 3;
  },
  /** Under the cloak on the way, in focus as soon as somebody is in reach. */
  PrismModes(sim, u, _soldiers, foes, second) {
    const near = foes.reduce((m, e) => Math.min(m, sim.gap(u, e)), Infinity) / TILE;
    if (second) return near >= 5 && sim.tick - u.lastCombat >= 24;
    return near > 8 && near < 16 && u.moving && u.energy > 80 && sim.tick - u.lastCombat > LONG;
  },
  /** All heads on one for buildings and whoever is big, several at once against a crowd. */
  MultiHeadSniper(sim, u, _soldiers, foes, second) {
    const at = u.target ? sim.entity(u.target) : undefined;
    if (!at) return second;
    const crowd = foes.filter((e) => isUnit(e) && e.id !== at.id && far(e, at) < 4).length;
    return crowd === 0 || (isUnit(at) && at.hp + at.shield > 110 && crowd < 2);
  },
  /** The shield goes up while friends behind it are being shot at and it can bear it. */
  ConservingGuard(sim, u, soldiers, _foes, second) {
    if (u.hp < u.maxHp * (second ? 0.35 : 0.5)) return false;
    let hurt = 0;
    for (const o of soldiers) if (o.type !== u.type && far(o, u) < 3.5 && sim.tick - o.lastCombat < 24 && o.hp < o.maxHp * 0.85) hurt++;
    return hurt >= (second ? 2 : 4);
  },
  /** One more body while there is room for it and somebody to fight. */
  EnsembleSwarm: (sim, u, _soldiers, foes) => !u.squad && u.hp > u.maxHp * 0.6 && sim.tick - sim.traits!.of(u).turnedAt > 24 * 8 && close(sim, u, foes) < 3,
};

/** The place with the most around it, or null when that is less than `least`. */
function thick(spots: readonly Entity[], tiles: number, least: number, weight: (e: Entity) => number): Pt | null {
  let best: Entity | null = null, most = least - 1e-9;
  for (const at of spots) {
    let sum = 0;
    for (const e of spots) if (far(at, e) <= tiles) sum += weight(e);
    if (sum > most) { most = sum; best = at; }
  }
  return best && { x: best.x, y: best.y };
}
const heft = (e: Entity): number => (isUnit(e) ? (e.squad ? 0.3 : UNITS[e.type].bandwidth) : 0);
const busy = (sim: Sim, soldiers: Unit[]): Unit[] => soldiers.filter((u) => sim.tick - u.lastCombat < 48);
const near = (list: readonly Entity[], at: Pt, tiles: number): Entity[] => list.filter((e) => isUnit(e) && far(e, at) <= tiles);

/** Where a power pays off right now, or null to keep it. */
const AIM: Record<PowerKind, (sim: Sim, me: PlayerId, soldiers: Unit[], foes: Entity[], radius: number) => Pt | null> = {
  inversion(sim, _me, soldiers, foes, radius) {
    const t = sim.traits!, at = thick(busy(sim, soldiers), radius, 50, (e) => t.remembered(t.of(e)));
    return at && near(foes, at, radius).length >= 3 ? at : null;
  },
  refraction(sim, _me, soldiers, foes, radius) {
    const at = thick(busy(sim, soldiers), radius, 3, heft);
    // Against those who fight hand to hand the slow ground alone is not worth the price.
    return at && near(foes, at, 10).filter((e) => isUnit(e) && sim.weapon(e).delivery !== 'tool').length >= 4 ? at : null;
  },
  gridfire(sim, me, soldiers, foes, radius) {
    const own = [...sim.buildings.values()].filter((b) => b.owner === me && b.done);
    // Far from home the grid is coarse: then only for a real crowd.
    const at = thick(foes.filter(isUnit), radius * 0.8, 3, heft);
    return at && (own.some((b) => far(b, at) < 18) || soldiers.length < 8 || near(foes, at, radius).length >= 6) ? at : null;
  },
  reassembly(sim, _me, soldiers, _foes, radius) { return thick(busy(sim, soldiers).filter((u) => u.hp < u.maxHp * 0.45), radius, 2, heft); },
  focus(sim, _me, soldiers, foes) {
    const men = busy(sim, soldiers);
    if (men.length < 3) return null;
    const worth = (e: Entity): number => (men.filter((u) => far(u, e) < 9).length < 3 ? 0 : isUnit(e) ? (e.squad ? 0 : e.hp + e.shield) : BUILDINGS[e.type].role === 'hall' ? 400 : 100);
    const best = foes.reduce<Entity | null>((a, e) => (worth(e) > (a ? worth(a) : 110) ? e : a), null);
    return best && { x: best.x, y: best.y };
  },
  converge(sim, _me, soldiers, _foes, radius) { return thick(busy(sim, soldiers), radius, 1.8, (e) => (isUnit(e) ? UNITS[e.type].bandwidth * (1 - e.hp / e.maxHp) * 1.6 : 0)); },
  blockade(sim, _me, soldiers, foes, radius) {
    if (busy(sim, soldiers).length < 4) return null;
    return thick(foes.filter(isUnit), radius, 3, heft);
  },
  storm(sim, _me, soldiers, foes, radius) {
    const at = thick(busy(sim, soldiers).filter((u) => !rooted(u)), radius, 2.5, heft);
    return at && near(foes, at, 9).length >= 4 ? at : null;
  },
};
