import { BUILDINGS, ULTIMATES, UNITS, buildingFor, type BuildingDef } from '../data';
import { TILE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { Building, Entity, Resource, Unit } from '../engine/types';
import { AiPlayer, crowd, dist, strength, type Plan, type Site } from './ai';
import { hypot } from '../engine/exact';

const TOWER = buildingFor('analyticals', 'supply');
/** Forward towers carry the field this share of the way to the enemy, starting after this many seconds. */
const FORWARD = { limit: 0.38, after: 170, step: 7 };
/** Few and dear: this many more than usual march together, or a swarm eats them one squad at a time. */
const ESCORT = 5;
/** Away from home it meets an enemy only when it is this much stronger. */
const ODDS = 1.1;
/** Mirror wells against an enemy that mostly bites: a wall stops what is shot, never what bites. The one left finds whoever hides. */
const AGAINST_BITES = 1;

/** Towers first, everything else inside their field; walls once the fighting starts. */
export class AnalyticalAI extends AiPlayer {
  protected readonly heavy = 'mirror';
  protected override readonly special = 'tide';
  /** Every enemy soldier it has seen so far: the bandwidth, and whether it shoots. */
  private readonly seen = new Map<number, { bandwidth: number; shoots: boolean }>();

  protected override heavyLimit(): number {
    let shot = 0, all = 0;
    for (const { bandwidth, shoots } of this.seen.values()) { all += bandwidth; if (shoots) shot += bandwidth; }
    return shot * 2 < all ? AGAINST_BITES : Infinity;
  }

  // ---- field -------------------------------------------------------------------------------

  /** A compute node beside one of the halls that no tower reaches: without it there is no compute, and without compute no army. */
  private darkNode(sim: Sim, halls: Building[]): Resource | undefined {
    return [...sim.resources.values()].find((r) => r.res === 'compute' && !r.extractor && r.amount > 0
      && halls.some((h) => h.done && dist(h, r) < 11 * TILE) && !sim.inField(this.me, r.tx, r.ty, r.w, r.h));
  }

  private towerBeside(sim: Sim, def: BuildingDef, node: Resource, halls: Building[]): Site | null {
    const hall = halls.reduce((a, b) => (dist(b, node) < dist(a, node) ? b : a));
    return this.searchSite(sim, def, node.x / TILE, node.y / TILE, def.field! - 0.2, (mx, my) => {
      const d = hypot(mx - hall.x / TILE, my - hall.y / TILE);
      if (d < 4.5) return Infinity;
      // The lane between hall and wells stays free.
      let crowd = 0;
      for (const r of sim.resources.values()) if (hypot(r.x / TILE - mx, r.y / TILE - my) < 4) crowd += 4;
      return d + crowd;
    });
  }

  protected override supplySite(sim: Sim, def: BuildingDef, buildings: Building[], halls: Building[]): Site | null {
    const node = this.darkNode(sim, halls);
    const beside = node && !buildings.some((b) => b.type === def.id && !b.done) ? this.towerBeside(sim, def, node, halls) : null;
    return beside ?? this.findSite(sim, def, halls);
  }

  protected override extraPlans(sim: Sim, buildings: Building[], halls: Building[]): Plan[] {
    const has = (role: BuildingDef['role']): boolean => buildings.some((b) => BUILDINGS[b.type].role === role);
    const towers = buildings.filter((b) => b.type === TOWER.id), settled = towers.every((b) => b.done);
    const node = settled && has('barracks') ? this.darkNode(sim, halls) : undefined;
    return [
      // Where nothing else has to wait for a tower, the barracks still need its field.
      { def: TOWER, when: sim.rules?.turbo === true && towers.length === 0 },
      { def: TOWER, when: !!node, site: () => this.towerBeside(sim, TOWER, node!, halls) },
      {
        def: TOWER, site: () => this.forwardSite(sim, TOWER, [...towers, ...halls.slice(0, 1)], FORWARD.step, FORWARD.limit),
        when: settled && has('extractor') && sim.tick > this.when(FORWARD.after) && this.phase !== 'defend' && (this.frontOf(sim, [...towers, ...halls])?.share ?? 1) < FORWARD.limit,
      },
    ];
  }

  // ---- ultimate ----------------------------------------------------------------------------

  /** Over the thickest of the fight: enough own soldiers to store damage, enough enemies for the wave. */
  protected aimUltimate(sim: Sim, soldiers: Unit[], foes: Entity[]): { x: number; y: number } | null {
    const { radius } = ULTIMATES.analyticals, spot = crowd(this.fighting(sim, soldiers), radius);
    if (!spot || spot.sum < 4) return null;
    return foes.filter((e) => e.kind === 'unit' && dist(e, spot.at) < (radius + 2) * TILE).length >= 4 ? spot.at : null;
  }

  // ---- army --------------------------------------------------------------------------------

  protected override waveSize(wave: number): number { return Math.min(26, super.waveSize(wave) + ESCORT); }

  protected override accepts(sim: Sim, free: Unit[], threats: Entity[], at: Entity, home: Building): boolean {
    return dist(at, home) < 11 * TILE || strength(sim, free) > ODDS * strength(sim, threats);
  }

  protected override broken(sim: Sim, party: Unit[]): boolean { return this.outmatched(sim, party); }

  // ---- walls -------------------------------------------------------------------------------

  protected micro(sim: Sim, soldiers: Unit[], foes: Entity[]): void {
    for (const e of foes) if (e.kind === 'unit' && !e.squad) this.seen.set(e.id, { bandwidth: UNITS[e.type].bandwidth, shoots: UNITS[e.type].weapon.delivery !== 'tool' });
    let standing = sim.walls.filter((w) => w.owner === this.me).length;
    for (const u of soldiers) {
      const w = UNITS[u.type].wall;
      if (!w || standing > 1) continue;
      if (u.energy < w.energy || u.abilityCd > 0 || u.orders[0]?.t === 'cast') continue;
      // A deployed gun outranges everybody: put the wall into its line of fire. Otherwise stop soldiers that close in.
      const gun = foes.find((e) => e.kind === 'unit' && e.mode === 'siege' && dist(e, u) < 10.5 * TILE);
      const foe = gun ?? foes.find((e) => e.kind === 'unit' && dist(e, u) < 6.5 * TILE && dist(e, u) > 3 * TILE);
      if (!foe) continue;
      const k = Math.min(0.6, (4 * TILE) / dist(foe, u));
      this.issue(sim, { c: 'cast', player: this.me, units: [u.id], x: u.x + (foe.x - u.x) * k, y: u.y + (foe.y - u.y) * k });
      standing++;
    }
  }
}
