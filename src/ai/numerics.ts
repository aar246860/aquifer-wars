import { ULTIMATES, UNITS } from '../data';
import { TILE } from '../engine/constants';
import type { Sim } from '../engine/sim';
import type { Entity, Unit } from '../engine/types';
import { AiPlayer, crowd, dist, sec } from './ai';

/** Infantry screen in the implicit stance, deployed rams behind it, ceasefire just short of divergence. */
export class NumericsAI extends AiPlayer {
  protected readonly heavy = 'mesh';
  protected override readonly special = 'karst';
  /** Its infantry costs no compute, so data piles up behind two barracks. */
  protected override readonly moreBarracks = 1;
  protected override readonly spareBank = 1000;
  private lastSiegeContact = new Map<number, number>();

  /** Where rams are at work: on enemy buildings above all, or on a crowd that is closing in. */
  protected aimUltimate(sim: Sim, soldiers: Unit[], foes: Entity[]): { x: number; y: number } | null {
    const rams = this.fighting(sim, soldiers).filter((u) => UNITS[u.type].siege);
    if (rams.length < 2) return null;
    const near = foes.filter((e) => rams.some((r) => dist(r, e) < 11 * TILE));
    const spot = crowd(near, ULTIMATES.numerics.radius, (e) => (e.kind === 'building' ? 2 : 1));
    return spot && spot.sum >= 4 ? spot.at : null;
  }

  protected override broken(sim: Sim, party: Unit[]): boolean { return this.outmatched(sim, party); }

  protected micro(sim: Sim, soldiers: Unit[], foes: Entity[]): void {
    const toggle = (u: Unit): void => this.issue(sim, { c: 'toggleMode', player: this.me, units: [u.id] });
    for (const u of soldiers) {
      const near = foes.reduce((m, e) => Math.min(m, sim.gap(u, e)), Infinity) / TILE;
      if (UNITS[u.type].siege) {
        if (u.modeTimer > 0 || u.stun > 0 || this.hunters.has(u.id)) continue;
        if (near < 9.5) this.lastSiegeContact.set(u.id, sim.tick);
        if (u.mode === 'normal' && near < 9 && near > 2) toggle(u);
        else if (u.mode === 'siege' && sim.tick - (this.lastSiegeContact.get(u.id) ?? 0) > sec(3)) toggle(u);
        // Ceasefire just short of divergence, resume once the barrel is cool.
        if (!u.holdFire && u.mode === 'siege' && u.heat >= 80) this.issue(sim, { c: 'holdFire', player: this.me, units: [u.id], on: true });
        else if (u.holdFire && u.heat <= 34) this.issue(sim, { c: 'holdFire', player: this.me, units: [u.id], on: false });
      } else if (UNITS[u.type].implicit) {
        // Hold the line in the implicit stance while a deployed gun behind needs cover.
        const cover = soldiers.some((g) => g.mode === 'siege' && dist(g, u) < 8 * TILE);
        const want = cover && near < 4.4;
        if (want !== (u.mode === 'implicit') && (want || near > 6)) toggle(u);
      }
    }
  }
}
