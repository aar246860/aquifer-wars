import { BUILDINGS, type FactionId } from '../../data';
import { TILE } from '../../engine/constants';
import type { Sim } from '../../engine/sim';
import type { Building, PlayerId } from '../../engine/types';
import { agents } from './agents';
import { analytical } from './analytical';
import { Scene, Site, type Cut, type Host } from './kit';
import { numerical } from './numerical';
import { stochastic } from './stochastic';

const PLAY: Readonly<Record<FactionId, (scene: Scene, s: Site, cuts: readonly Cut[]) => void>> = { analyticals: analytical, numerics: numerical, agents, stochastics: stochastic };
/** Seconds a building still belongs to its site after it was finished, and what is left of one that was given up. */
export const AFTER = 1.5, REMAINS = 1;

/** Buildings that were not finished yet at the last tick: once one is gone from the match nothing else tells whether it was. */
export class Unfinished {
  private readonly ids = new Set<number>();
  has(id: number): boolean { return this.ids.has(id); }
  /** After the events of a tick have been read. */
  observe(sim: Sim): void { this.ids.clear(); for (const b of sim.buildings.values()) if (!b.done) this.ids.add(b.id); }
}

/** Every building site in sight, from the first stone to the moment after the last. Only pictures: the match knows nothing of it. */
export class Sites {
  private readonly all = new Map<number, Site>();
  readonly scene: Scene;
  constructor(host: Host, private readonly calm: () => boolean) { this.scene = new Scene(host); }

  begin(): void { this.scene.floor.clear(); this.scene.body.clear(); }

  /** Draws the building if it is under construction or has only just been finished; false for all others. `hand`: where somebody builds it. */
  draw(b: Building, time: number, cuts: readonly Cut[], hand: readonly [number, number] | null): boolean {
    let s = this.all.get(b.id);
    if (!s) {
      if (b.done || cuts.length === 0) return false;
      this.all.set(b.id, s = new Site(b.id, b.type, BUILDINGS[b.type].faction, b.x, b.y, b.w * TILE, b.h * TILE));
      s.time = time;
    }
    // Nobody was looking for a while: it goes on from where the work is now, and nothing is made up for.
    if (time - s.time > 0.4) { if (b.done && s.done < 0) { this.all.delete(b.id); return false; } s.resume(); }
    s.dt = Math.max(0, Math.min(0.1, time - s.time)); s.time = time; s.progress = b.progress; s.hand = hand; s.calm = this.calm();
    if (b.done) s.done = s.done < 0 ? 0 : s.done + s.dt;
    if (s.done > AFTER) { this.all.delete(b.id); return false; }
    PLAY[s.faction](this.scene, s, cuts);
    s.settle();
    return true;
  }

  /** What was given up or shot down before it was finished falls apart in its own way. */
  remains(sim: Sim, viewer: PlayerId, all: boolean, time: number, cuts: (s: Site) => readonly Cut[], each: () => void = () => undefined): void {
    for (const [id, s] of this.all) {
      if (sim.buildings.has(id)) { if (time - s.time > 2) this.all.delete(id); continue; }
      if (s.done >= 0 || s.gone > REMAINS || time < s.time || (!all && !sim.fog[viewer].visibleAt(s.x, s.y))) { this.all.delete(id); continue; }
      s.dt = Math.min(0.1, time - s.time); s.time = time; s.hand = null; s.gone = s.gone < 0 ? 0 : s.gone + s.dt;
      PLAY[s.faction](this.scene, s, cuts(s));
      each();
    }
  }
}
