import { BUILDINGS, UNITS, type BuildingDef, type FactionId } from '../data';
import { BRANCHES, branchPair, type BranchId, type PowerKind } from '../data/branches';
import { TILE, Terrain } from '../engine/constants';
import { hypot } from '../engine/exact';
import { Prng } from '../engine/prng';
import type { Sim } from '../engine/sim';
import { rooted, type Building, type Command, type Entity, type PlayerId, type Unit } from '../engine/types';

type Pt = { x: number; y: number };
const far = (a: Pt, b: Pt): number => hypot(a.x - b.x, a.y - b.y) / TILE;
const isUnit = (e: Entity): e is Unit => e.kind === 'unit';
/** Seconds before a computer player spends anything on its second stage. A swarm that saves up any earlier has no numbers for the first clash. */
export const FROM: Record<FactionId, number> = { analyticals: 200, numerics: 200, agents: 200, stochastics: 260 };

/** What a computer player can know when it chooses: the map, the other side and its choice, and whom it has seen. */
interface Look { foe: string; foeBranch: BranchId | null; rough: number; shooters: number; big: number; many: number }

/** How much speaks for a branch. Only the difference between the two of a pair counts. */
const APPEAL: Record<BranchId, (l: Look) => number> = {
  lagging: (l) => 0.5 + l.big + (l.foe === 'stochastics' ? 0.6 : 0),
  metamaterial: (l) => 0.4 + l.shooters + (l.foeBranch === 'attention' || l.foeBranch === 'meshless' ? 0.5 : 0) - (l.foeBranch === 'kriging' ? 0.8 : 0),
  fdm: (l) => 0.8 + l.many * 0.6 - l.rough * 2 + (l.foeBranch === 'ensemble' ? 0.5 : 0),
  meshless: (l) => 0.4 + l.big * 0.8 + l.rough * 2 + (l.foeBranch === 'lagging' ? 0.4 : 0),
  attention: (l) => 0.5 + l.many - (l.foeBranch === 'kriging' || l.foeBranch === 'metamaterial' ? 0.5 : 0),
  pinn: (l) => 0.5 + l.big + (l.foe === 'stochastics' ? 0.3 : 0) + (l.foeBranch === 'ensemble' ? 0.6 : 0),
  kriging: (l) => 0.6 + l.shooters * 0.4 + (l.foeBranch === 'metamaterial' || l.foeBranch === 'attention' ? 0.7 : 0),
  ensemble: (l) => 0.7 + l.big * 0.6 - (l.foeBranch === 'pinn' || l.foeBranch === 'fdm' ? 0.7 : 0),
};

/** The second stage of a computer player: which branch, when, and how to play it. It sees no more than the fog lets it. */
export class Pilot {
  private readonly rng: Prng;
  private readonly seen = new Map<number, { shoots: boolean; big: boolean }>();
  private lean = 0;

  constructor(private readonly me: PlayerId, seed: number, private readonly forced?: BranchId) {
    this.rng = new Prng((seed ^ 0xb4a9c) >>> 0);
    // Two computers of the same mind would always play the same match.
    this.lean = this.rng.range(-0.35, 0.35);
  }

  /** The branch it has, or the one it is heading for. */
  goal(sim: Sim): BranchId {
    const { branch } = sim.traits!.stages[this.me];
    if (branch) return branch;
    const [a, b] = branchPair(sim.players[this.me].faction);
    if (this.forced === a.id || this.forced === b.id) return this.forced;
    const l = this.look(sim);
    return APPEAL[a.id](l) + this.lean >= APPEAL[b.id](l) ? a.id : b.id;
  }
  has(sim: Sim, id: BranchId): boolean { return sim.traits?.branch(this.me)?.id === id; }

  private look(sim: Sim): Look {
    const foe: PlayerId = this.me === 0 ? 1 : 0, all = [...this.seen.values()], n = Math.max(1, all.length), home = sim.layout.starts[this.me];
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
      const why = sim.tick > FROM[sim.players[this.me].faction] * 24 ? t.problem(this.me, d.id) : 'needStage';
      return why === null || why === 'noData' || why === 'noCompute' ? { data: Math.max(kept.data, sim.players[this.me].compute >= d.compute ? d.data : 0), compute: Math.max(kept.compute, d.compute) } : kept;
    }
    return s.ready && s.powerAt - sim.tick < 10 * 24 ? { data: kept.data, compute: Math.max(kept.compute, d.power.compute) } : kept;
  }

  update(sim: Sim, soldiers: Unit[], foes: Entity[], issue: (c: Command) => void): void {
    const t = sim.traits!;
    for (const e of foes) if (isUnit(e) && !e.squad) { const w = sim.weapon(e); this.seen.set(e.id, { shoots: w.delivery !== 'tool', big: w.damage > 12 || !!UNITS[e.type].siege }); }
    if (!t.stages[this.me].branch) {
      const id = this.goal(sim);
      if (sim.tick > FROM[sim.players[this.me].faction] * 24 && t.problem(this.me, id) === null) issue({ c: 'branch', player: this.me, branch: id });
      return;
    }
    const d = t.branch(this.me);
    if (!d) return;
    if (d.id === 'metamaterial') this.prisms(sim, soldiers, foes, issue);
    if (d.id === 'lagging') this.cannons(sim, soldiers, foes, issue);
    if (t.powerProblem(this.me) !== null) return;
    const at = AIM[d.power.kind](sim, this.me, soldiers, foes, d.power.radius);
    if (at) issue({ c: 'power', player: this.me, x: at.x, y: at.y });
  }

  /** Under the cloak on the way, in focus as soon as somebody is in reach. */
  private prisms(sim: Sim, soldiers: Unit[], foes: Entity[], issue: (c: Command) => void): void {
    const turn = soldiers.filter((u) => {
      if (u.type !== 'mirror') return false;
      const near = foes.reduce((m, e) => Math.min(m, sim.gap(u, e)), Infinity) / TILE, { hidden } = sim.traits!.of(u);
      return hidden ? near < 6.2 || sim.tick - u.lastCombat < 24 : near > 10 && u.moving;
    });
    if (turn.length > 0) issue({ c: 'toggleMode', player: this.me, units: turn.map((u) => u.id) });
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
    const t = sim.traits!, at = thick(busy(sim, soldiers), radius, 100, (e) => t.remembered(t.of(e)));
    return at && near(foes, at, radius).length >= 3 ? at : null;
  },
  refraction(sim, _me, soldiers, foes, radius) {
    const at = thick(busy(sim, soldiers), radius, 6, heft);
    return at && near(foes, at, 10).filter((e) => isUnit(e) && sim.weapon(e).delivery !== 'tool').length >= 4 ? at : null;
  },
  gridfire(sim, me, soldiers, foes, radius) {
    const own = [...sim.buildings.values()].filter((b) => b.owner === me && b.done);
    // Far from home the grid is coarse: then only for a real crowd.
    const at = thick(foes.filter(isUnit), radius * 0.8, 5, heft);
    return at && (own.some((b) => far(b, at) < 18) || soldiers.length < 8 || near(foes, at, radius).length >= 6) ? at : null;
  },
  reassembly(sim, _me, soldiers, _foes, radius) { return thick(busy(sim, soldiers).filter((u) => u.hp < u.maxHp * 0.7), radius, 4, heft); },
  focus(sim, _me, soldiers, foes) {
    const men = busy(sim, soldiers);
    if (men.length < 5) return null;
    const worth = (e: Entity): number => (men.filter((u) => far(u, e) < 9).length < 5 ? 0 : isUnit(e) ? (e.squad ? 0 : e.hp + e.shield) : BUILDINGS[e.type].role === 'hall' ? 400 : 100);
    const best = foes.reduce<Entity | null>((a, e) => (worth(e) > (a ? worth(a) : 110) ? e : a), null);
    return best && { x: best.x, y: best.y };
  },
  converge(sim, _me, soldiers, _foes, radius) { return thick(busy(sim, soldiers), radius, 3, (e) => (isUnit(e) ? UNITS[e.type].bandwidth * (1 - e.hp / e.maxHp) * 1.6 : 0)); },
  blockade(sim, _me, soldiers, foes, radius) {
    if (busy(sim, soldiers).length < 4) return null;
    return thick(foes.filter(isUnit), radius, 6, heft);
  },
  storm(sim, _me, soldiers, foes, radius) {
    const at = thick(busy(sim, soldiers).filter((u) => !rooted(u)), radius, 5, heft);
    return at && near(foes, at, 9).length >= 4 ? at : null;
  },
};
